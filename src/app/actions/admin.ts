"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/server/audit";
import { requireAdmin } from "@/lib/server/auth";
import { kycApprovedEmail, kycFailedEmail } from "@/lib/server/email-templates";
import { env } from "@/lib/server/env";
import { notify } from "@/lib/server/notify";
import { paymentsFor } from "@/lib/providers/payments";
import { tick } from "@/lib/server/scheduler";
import { applyTransferStatus } from "@/lib/server/splits";
import { db } from "@/lib/server/supabase";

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

// ───────── Monnify 2FA: approve transfers held for the emailed OTP ─────────
async function heldTransfer(transferId: string) {
  z.string().uuid().parse(transferId);
  const { data: t } = await db().from("transfers").select("id, reference, status, user_id, profiles(country)").eq("id", transferId).maybeSingle();
  if (!t || t.status !== "pending") throw new Error("This transfer is no longer waiting for authorization.");
  const country = (t.profiles as unknown as { country: string } | null)?.country ?? "NG";
  return { t, provider: paymentsFor(country) };
}

export async function authorizeHeldTransfer(transferId: string, code: string): Promise<{ ok?: string; error?: string }> {
  const admin = await requireAdmin();
  try {
    if (!/^\d{4,8}$/.test(code.trim())) return { error: "Enter the code from Monnify's email." };
    const { t, provider } = await heldTransfer(transferId);
    if (!provider.authorizeTransfer) return { error: "This provider doesn't use OTP authorization." };
    const r = await provider.authorizeTransfer(t.reference, code.trim());
    await audit(admin.id, "admin.transfer_authorized", "transfer", t.id, { status: r.status });
    if (r.status === "pending") {
      await db().from("transfers").update({ last_error: r.error ?? "Authorized, waiting for the bank" }).eq("id", t.id);
      revalidatePath("/admin", "layout");
      return r.error ? { error: r.error } : { ok: "Authorized. Waiting for the bank to confirm." };
    }
    await applyTransferStatus(t.reference, r.status, r.error);
    revalidatePath("/admin", "layout");
    return r.status === "success" ? { ok: "Transfer completed." } : { error: r.error ?? "Monnify declined the transfer." };
  } catch (e) { return { error: (e as Error).message }; }
}

export async function resendTransferOtp(transferId: string): Promise<{ ok?: string; error?: string }> {
  const admin = await requireAdmin();
  try {
    const { t, provider } = await heldTransfer(transferId);
    if (!provider.resendAuthorization) return { error: "This provider doesn't use OTP authorization." };
    await provider.resendAuthorization(t.reference);
    await audit(admin.id, "admin.transfer_otp_resent", "transfer", t.id);
    return { ok: "A new code was sent to the Monnify account email." };
  } catch (e) { return { error: (e as Error).message }; }
}
