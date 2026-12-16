"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { formatMoney, parseMajor } from "@/lib/core/money";
import { audit } from "@/lib/server/audit";
import { requireAdmin } from "@/lib/server/auth";
import { kycApprovedEmail, kycFailedEmail } from "@/lib/server/email-templates";
import { env } from "@/lib/server/env";
import { notify } from "@/lib/server/notify";
import { tick } from "@/lib/server/scheduler";
import { recordPayIn, runSplit } from "@/lib/server/splits";
import { db } from "@/lib/server/supabase";
import type { Profile } from "@/lib/server/types";
import type { FormState } from "./auth";

export async function reviewKyc(userId: string, decision: "approved" | "rejected") {
  const admin = await requireAdmin();
  z.string().uuid().parse(userId);
  await db().from("profiles").update({ kyc_status: decision, tier: decision === "approved" ? 2 : 0 }).eq("id", userId);
  await audit(admin.id, `admin.kyc_${decision}`, "profile", userId);
  await notify(userId, decision === "approved" ? "kyc_approved" : "kyc_rejected", decision === "approved" ? "You're verified" : "Verification rejected",
    decision === "approved" ? "A reviewer approved your identity. Splits are now enabled." : "A reviewer could not verify your identity. Please try again with a valid ID.",
    { mail: decision === "approved" ? kycApprovedEmail(env.appUrl) : kycFailedEmail(env.appUrl) });
  revalidatePath("/admin", "layout");
}

export async function runSchedulerNow() {
  const admin = await requireAdmin();
  const r = await tick();
  await audit(admin.id, "admin.scheduler_run", "system", undefined, r);
  revalidatePath("/admin", "layout");
  return r;
}

export async function resolveIssue(id: string) {
  const admin = await requireAdmin();
  await db().from("reconciliation_issues").update({ resolved: true }).eq("id", id);
  await audit(admin.id, "admin.issue_resolved", "reconciliation_issue", id);
  revalidatePath("/admin/settings");
}

export interface AdminRunResultItem {
  name: string;
  dest: string;
  priority: number;
  requested: number;
  available: number;
  amount: number;
  status: string;
  reason?: string;
}

export type AdminPayInState = (FormState & {
  runId?: string;
  runStatus?: string;
  currency?: "NGN" | "USD";
  results?: AdminRunResultItem[];
}) | undefined;

export async function initiateAdminPayIn(_: AdminPayInState, fd: FormData): Promise<AdminPayInState> {
  const admin = await requireAdmin();
  try {
    const userId = String(fd.get("userId") ?? "");
    if (!z.string().uuid().safeParse(userId).success) return { error: "Select an eligible user." };

    const amount = parseMajor(String(fd.get("amount") ?? ""));
    if (amount <= 0 || amount > 100_000_000_00) return { error: "Enter an amount between 0.01 and 100,000,000." };

    const source = String(fd.get("source") ?? "").trim().slice(0, 60) || "Employer Payroll (Admin Test)";
    const immediate = fd.get("immediate") === "1";

    const [{ data: profile }, { data: va }] = await Promise.all([
      db().from("profiles").select("*").eq("id", userId).maybeSingle(),
      db().from("virtual_accounts").select("id, account_number, bank_name").eq("user_id", userId).maybeSingle(),
    ]);
    if (!profile) return { error: "User not found." };
    const p = profile as Profile;
    if (p.kyc_status !== "approved") return { error: "User must have approved KYC before receiving an admin test pay-in." };
    if (!va) return { error: "User does not have a provisioned virtual salary account yet." };

    const res = await recordPayIn({
      provider: "admin_test",
      providerRef: `ADM-${crypto.randomUUID()}`,
      accountRef: userId,
      amountMinor: amount,
      currency: p.currency,
      source,
    });
    if (res.duplicate) return { error: "Duplicate pay-in reference." };

    let run = res.run;
    if (!run && immediate) {
      run = await runSplit(userId, "manual", `admin:${res.payInId}`);
    }

    let results: AdminRunResultItem[] | undefined;
    if (run?.runId) {
      const { data: runRow } = await db().from("split_runs").select("summary").eq("id", run.runId).maybeSingle();
      const summary = (runRow?.summary ?? {}) as { results?: AdminRunResultItem[] };
      results = summary.results;
    }

    await audit(admin.id, "admin.payin_initiated", "pay_in", res.payInId, {
      targetUserId: userId,
      amountMinor: amount,
      source,
      runId: run?.runId,
      runStatus: run?.status,
    });
    revalidatePath("/admin", "layout");
    revalidatePath("/", "layout");

    return {
      ok: run
        ? `Credited ${formatMoney(amount, p.currency)} to ${p.first_name} ${p.last_name}. ${run.message}`
        : `Credited ${formatMoney(amount, p.currency)} to ${p.first_name} ${p.last_name} (held for fixed payday).`,
      runId: run?.runId,
      runStatus: run?.status,
      currency: p.currency,
      results,
    };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export async function updateAdminProfile(_: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  try {
    const v = z.object({
      firstName: z.string().trim().min(1, "Enter your first name").max(60),
      lastName: z.string().trim().min(1, "Enter your last name").max(60),
      phone: z.string().trim().regex(/^(\+?[1-9]\d{6,14})?$/, "Invalid phone number").optional().default(""),
    }).parse(Object.fromEntries(fd));

    await db().from("profiles").update({
      first_name: v.firstName,
      last_name: v.lastName,
      phone: v.phone || null,
    }).eq("id", admin.id);

    await audit(admin.id, "admin.profile_update", "profile", admin.id);
    revalidatePath("/admin", "layout");
    return { ok: "Admin profile updated." };
  } catch (e) {
    return { error: e instanceof z.ZodError ? e.issues[0].message : (e as Error).message };
  }
}
