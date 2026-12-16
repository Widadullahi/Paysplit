"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseMajor } from "@/lib/core/money";
import { validateRuleSet } from "@/lib/core/split-engine";
import { kycFor, type IdType } from "@/lib/providers/kyc";
import { paymentsFor } from "@/lib/providers/payments";
import { audit } from "@/lib/server/audit";
import { requireUser } from "@/lib/server/auth";
import { kycApprovedEmail, kycFailedEmail, kycReviewEmail } from "@/lib/server/email-templates";
import { env } from "@/lib/server/env";
import { ensureCollectionAccount } from "@/lib/server/collection";
import { balance, createWalletAccount, ensureLedgerAccounts, move } from "@/lib/server/ledger";
import { errMsg, log } from "@/lib/server/logger";
import { notify } from "@/lib/server/notify";
import { rateLimit } from "@/lib/server/rate-limit";
import { recordPayIn, retryTransfer, runSplit } from "@/lib/server/splits";
import { db, must } from "@/lib/server/supabase";
import type { NotifPrefs, SplitRule } from "@/lib/server/types";
import type { FormState } from "./auth";

const fail = (e: unknown): FormState => ({ error: e instanceof z.ZodError ? e.issues[0].message : errMsg(e) });
const money = z.string().trim().min(1, "Enter an amount").transform((v, ctx) => {
  try { return parseMajor(v); } catch (e) { ctx.addIssue({ code: "custom", message: errMsg(e) }); return z.NEVER; }
});

// ───────── profile / settings ─────────
export async function updateProfile(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await requireUser();
    const v = z.object({
      firstName: z.string().trim().min(1).max(60), lastName: z.string().trim().min(1).max(60),
      phone: z.string().trim().regex(/^\+?\d{7,15}$/, "Enter a valid phone number").or(z.literal("")),
      employer: z.string().trim().max(120).optional().default(""),
      salary: z.string().optional().default("0"),
      payday: z.coerce.number().int().min(1).max(31),
      cycle: z.enum(["each_payin", "fixed_day"]),
    }).parse(Object.fromEntries(fd));
    const salary = v.salary ? parseMajor(v.salary) : 0;
    await db().from("profiles").update({
      first_name: v.firstName, last_name: v.lastName, phone: v.phone || null, employer: v.employer || null,
      monthly_salary_minor: salary, payday_day: v.payday, pay_cycle_mode: v.cycle,
    }).eq("id", me.id);
    await audit(me.id, "profile.update", "profile", me.id, { cycle: v.cycle, payday: v.payday });
    revalidatePath("/", "layout");
    return { ok: "Saved" };
  } catch (e) { return fail(e); }
}

const topicPrefs = z.object({ salary: z.boolean(), receipts: z.boolean(), summaries: z.boolean() }).partial();
export async function updateNotificationPrefs(prefs: NotifPrefs) {
  const me = await requireUser();
  const v = z.object({ email: z.boolean(), push: z.boolean(), sms: z.boolean(), topics: z.object({ email: topicPrefs, push: topicPrefs, sms: topicPrefs }).partial().optional() }).parse(prefs);
  await db().from("profiles").update({ notif_prefs: v }).eq("id", me.id);
  revalidatePath("/settings");
}

export async function markNotificationsRead() {
  const me = await requireUser();
  await db().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).is("read_at", null);
  revalidatePath("/", "layout");
}

// ───────── KYC ─────────
export async function saveProfileBasics(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await requireUser();
    const v = z.object({ country: z.enum(["NG", "GH", "KE", "US", "GB", "ZA"]), phone: z.string().trim().regex(/^\+?\d{7,15}$/, "Enter a valid phone number") }).parse(Object.fromEntries(fd));
    await db().from("profiles").update({ country: v.country, phone: v.phone, currency: v.country === "NG" ? "NGN" : "USD", kyc_status: me.kyc_status === "not_started" ? "pending" : me.kyc_status }).eq("id", me.id);
    await audit(me.id, "kyc.profile_basics", "profile", me.id, { country: v.country });
    revalidatePath("/kyc");
    return { ok: "saved" };
  } catch (e) { return fail(e); }
}

export async function submitIdentity(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await requireUser();
    if (!(await rateLimit(`kyc:${me.id}`, 10, 3600))) return { error: "Too many verification attempts. Try again in an hour." };
    // Figma "Select Verification Region": Nigeria Identity (BVN/NIN number) or International ID (passport / driving licence photo).
    const region = fd.get("region") === "INTL" ? "INTL" : "NG";
    let idType: IdType, idNumber = "", documentBase64: string | undefined;
    if (region === "NG") {
      const v = z.object({ idType: z.enum(["NIN", "BVN"]), idNumber: z.string().trim().regex(/^\d{11}$/, "Your NIN or BVN must be 11 digits") }).parse(Object.fromEntries(fd));
      idType = v.idType; idNumber = v.idNumber;
    } else {
      idType = z.enum(["PASSPORT", "DRIVERS_LICENSE"]).parse(fd.get("idType"));
      const file = fd.get("document");
      if (!(file instanceof File) || file.size === 0) return { error: "Upload a photo of your document." };
      if (!["image/jpeg", "image/png"].includes(file.type)) return { error: "Upload a PNG or JPG image." };
      if (file.size > 2 * 1024 * 1024) return { error: "The image must be 2MB or smaller." };
      documentBase64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    }
    const provider = kycFor(me.country);
    const r = await provider.verifyIdentity({ idType, idNumber, firstName: me.first_name, lastName: me.last_name, country: region === "NG" ? "NG" : me.country, documentBase64 });
    if (!idNumber) idNumber = r.documentNumber ?? "DOCUMENT";
    await db().from("kyc_verifications").insert({
      user_id: me.id, provider: provider.name, track: region === "NG" ? "NG" : "GLOBAL", step: "identity",
      status: r.status, id_type: idType, id_last4: idNumber.slice(-4), provider_ref: r.providerRef, result: { reason: r.reason ?? null },
    });
    await audit(me.id, "kyc.identity", "kyc", undefined, { status: r.status, idType, region });
    if (r.status === "rejected") {
      await db().from("profiles").update({ kyc_status: "rejected" }).eq("id", me.id);
      await notify(me.id, "kyc_rejected", "Identity check failed", r.reason ?? "We couldn't verify that ID.", { mail: kycFailedEmail(env.appUrl) });
      return { error: r.reason ?? "We couldn't verify that ID." };
    }
    // keep the ID only in a short-lived httpOnly cookie for the liveness step (never in the DB)
    const { cookies } = await import("next/headers");
    (await cookies()).set("ps_kyc_id", Buffer.from(JSON.stringify({ t: idType, n: idNumber })).toString("base64url"), { httpOnly: true, secure: env.appUrl.startsWith("https://"), sameSite: "strict", maxAge: 900, path: "/" });
    await db().from("profiles").update({ kyc_status: "in_review", tier: 1 }).eq("id", me.id);
    revalidatePath("/kyc");
    return { ok: r.status };
  } catch (e) { return fail(e); }
}

export async function submitLiveness(selfieDataUrl: string): Promise<FormState> {
  try {
    const me = await requireUser();
    if (!(await rateLimit(`kyc-live:${me.id}`, 10, 3600))) return { error: "Too many attempts. Try again in an hour." };
    const m = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(selfieDataUrl);
    if (!m || m[2].length > 4_000_000) return { error: "Capture a clear photo (JPEG/PNG, under 3MB)." };
    const { cookies } = await import("next/headers");
    const jar = await cookies();
    const raw = jar.get("ps_kyc_id")?.value;
    if (!raw) return { error: "Your session expired. Re-enter your ID number." };
    const id = JSON.parse(Buffer.from(raw, "base64url").toString()) as { t: IdType; n: string };
    const provider = kycFor(me.country);
    const r = await provider.verifyLiveness({ idType: id.t, idNumber: id.n, selfieBase64: m[2] });
    await db().from("kyc_verifications").insert({
      user_id: me.id, provider: provider.name, track: id.t === "NIN" || id.t === "BVN" ? "NG" : "GLOBAL", step: "liveness",
      status: r.status, id_type: id.t, id_last4: id.n.slice(-4), result: { confidence: r.confidence ?? null, reason: r.reason ?? null },
    });
    await audit(me.id, "kyc.liveness", "kyc", undefined, { status: r.status });
    if (r.status !== "approved") {
      await notify(me.id, "kyc_rejected", "Liveness check failed", r.reason ?? "Please try again in good lighting.", { mail: kycFailedEmail(env.appUrl) });
      return { error: r.reason ?? "Liveness check failed. Try again in good lighting." };
    }
    jar.delete("ps_kyc_id");
    // If the identity check flagged a name mismatch, liveness alone can't approve: hold for manual (admin) review.
    const { data: idCheck } = await db().from("kyc_verifications").select("status").eq("user_id", me.id).eq("step", "identity")
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (idCheck?.status === "in_review") {
      await db().from("profiles").update({ kyc_status: "in_review", tier: 1 }).eq("id", me.id);
      await notify(me.id, "kyc_review", "Verification under review", "Your selfie passed. We're reviewing a name mismatch on your ID and will let you know shortly.", { mail: kycReviewEmail(env.appUrl) });
      revalidatePath("/", "layout");
      return { ok: "in_review" };
    }
    await db().from("profiles").update({ kyc_status: "approved", tier: 2 }).eq("id", me.id);
    await notify(me.id, "kyc_approved", "You're verified", "Your identity is verified. Splits and transfers are now enabled.", { mail: kycApprovedEmail(env.appUrl) });
    // provision the dedicated collection account now that we have a verified identity
    try { await ensureCollectionAccount(me.id, id); } catch (e) { log.warn("kyc.collection_account_failed", { error: errMsg(e) }); }
    revalidatePath("/", "layout");
    return { ok: "approved" };
  } catch (e) { return fail(e); }
}

export async function createCollectionAccount(): Promise<FormState> {
  try {
    const me = await requireUser();
    if (me.kyc_status !== "approved") return { error: "Complete KYC first" };
    await ensureCollectionAccount(me.id);
    revalidatePath("/", "layout");
    return { ok: "Account created" };
  } catch (e) { return fail(e); }
}

// ───────── wallets ─────────
export async function saveWallet(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await requireUser();
    const v = z.object({
      id: z.string().uuid().optional().or(z.literal("")),
      name: z.string().trim().min(2, "Name the wallet").max(40),
      category: z.enum(["Savings", "Vacation", "Emergency", "Investment", "Rent", "Education", "Other"]),
      color: z.enum(["green", "orange", "purple", "blue", "pink"]),
      target: z.string().optional(),
    }).parse(Object.fromEntries(fd));
    const target = v.target ? parseMajor(v.target) : null;
    if (v.id) {
      must(await db().from("wallets").update({ name: v.name, category: v.category, color: v.color, target_minor: target }).eq("id", v.id).eq("user_id", me.id).select("id").single(), "wallet update");
      await audit(me.id, "wallet.update", "wallet", v.id);
    } else {
      const acct = await createWalletAccount(me.id, me.currency, v.name);
      const w = must(await db().from("wallets").insert({ user_id: me.id, ledger_account_id: acct, name: v.name, category: v.category, color: v.color, target_minor: target }).select("id").single(), "wallet");
      await audit(me.id, "wallet.create", "wallet", w.id);
      revalidatePath("/", "layout");
      return { ok: "Wallet saved", id: fd.get("then") === "rule" ? `wallet:${w.id}` : undefined };
    }
    revalidatePath("/", "layout");
    return { ok: "Wallet saved" };
  } catch (e) { return fail(e); }
}

export async function archiveWallet(id: string): Promise<FormState> {
  const me = await requireUser();
  const { count } = await db().from("split_rules").select("id", { count: "exact", head: true }).eq("wallet_id", id).eq("active", true);
  if (count) return { error: "Pause or delete the rules that use this wallet first." };
  await db().from("wallets").update({ archived: true }).eq("id", id).eq("user_id", me.id);
  await audit(me.id, "wallet.archive", "wallet", id);
  revalidatePath("/", "layout");
  return { ok: "Wallet archived" };
}

/** Wallet "Move" (Figma Actions 6579:12534): move money from a wallet back to the main salary balance. Internal ledger only. */
export async function moveWalletToSalary(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await requireUser();
    const v = z.object({ id: z.string().uuid(), amount: z.string().min(1, "Enter an amount"), requestId: z.string().uuid() }).parse(Object.fromEntries(fd));
    const amount = parseMajor(v.amount);
    if (!amount || amount <= 0) return { error: "Enter an amount above zero" };
    const w = must(await db().from("wallets").select("id, name, ledger_account_id").eq("id", v.id).eq("user_id", me.id).single(), "wallet") as { id: string; name: string; ledger_account_id: string };
    if (amount > await balance(w.ledger_account_id)) return { error: "That is more than the wallet holds" };
    const { collection } = await ensureLedgerAccounts(me.id, me.currency);
    await move(`wallet-move:${v.requestId}`, "wallet_move", `Moved from ${w.name} to main salary`, w.ledger_account_id, collection, amount, { wallet_id: w.id });
    await audit(me.id, "wallet.move", "wallet", w.id, { amount });
    revalidatePath("/", "layout");
    return { ok: "Moved to your main salary balance" };
  } catch (e) { return fail(e); }
}

// ───────── beneficiaries ─────────
export async function lookupAccount(bankCode: string, accountNumber: string): Promise<{ name?: string; error?: string }> {
  const me = await requireUser();
  if (!(await rateLimit(`resolve:${me.id}`, 30, 600))) return { error: "Too many lookups. Wait a few minutes." };
  try { return { name: (await paymentsFor(me.country).resolveAccount(bankCode, accountNumber)).accountName }; }
  catch (e) { return { error: errMsg(e) }; }
}

export async function saveBeneficiary(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await requireUser();
    const v = z.object({
      name: z.string().trim().max(80).optional(),
      kind: z.enum(["person", "business"]).optional(),
      bankCode: z.string().trim().min(2, "Choose a bank").max(10),
      bankName: z.string().trim().min(2).max(80),
      accountNumber: z.string().trim().max(254),
      category: z.enum(["Family Support", "Food & Drinks", "Bills", "Rent", "Tithe", "Tax", "Business", "Other"]),
      narration: z.string().trim().max(80, "Keep the narration under 80 characters").optional(),
    }).parse(Object.fromEntries(fd));
    if (me.country === "NG" ? !/^\d{10}$/.test(v.accountNumber) : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.accountNumber))
      return { error: me.country === "NG" ? "Account number must be 10 digits" : "Enter the recipient's PayPal email" };
    const resolved = await paymentsFor(me.country).resolveAccount(v.bankCode, v.accountNumber);
    const b = must(await db().from("beneficiaries").insert({ user_id: me.id, name: v.name && v.name.length >= 2 ? v.name : resolved.accountName, kind: v.kind ?? "person", bank_code: v.bankCode, bank_name: v.bankName, account_number: v.accountNumber, account_name: resolved.accountName, category: v.category, narration: v.narration || null }).select("id").single(), "beneficiary");
    await audit(me.id, "beneficiary.create", "beneficiary", b.id, { bank: v.bankCode });
    revalidatePath("/", "layout");
    return { ok: "Beneficiary added", id: fd.get("then") === "rule" ? `beneficiary:${b.id}` : undefined };
  } catch (e) { return fail(e); }
}

export async function archiveBeneficiary(id: string): Promise<FormState> {
  const me = await requireUser();
  const { count } = await db().from("split_rules").select("id", { count: "exact", head: true }).eq("beneficiary_id", id).eq("active", true);
  if (count) return { error: "Pause or delete the rules that pay this beneficiary first." };
  await db().from("beneficiaries").update({ archived: true }).eq("id", id).eq("user_id", me.id);
  await audit(me.id, "beneficiary.archive", "beneficiary", id);
  revalidatePath("/", "layout");
  return { ok: "Beneficiary removed" };
}

// ───────── split rules ─────────
export async function saveRule(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await requireUser();
    const raw = Object.fromEntries(fd);
    const v = z.object({
      id: z.string().uuid().optional().or(z.literal("")),
      name: z.string().trim().min(2, "Name the rule").max(60),
      priority: z.coerce.number().int().min(1, "Priority must be between 1 and 10").max(10, "Priority must be between 1 and 10"),
      destType: z.enum(["wallet", "beneficiary"]),
      destId: z.string().uuid("Choose a destination"),
      method: z.enum(["fixed", "percent"]),
      value: z.string().trim().min(1, "Enter a value"),
    }).parse(raw);
    let value: number;
    if (v.method === "percent") {
      const pct = Number(v.value);
      if (!/^\d+(\.\d{1,2})?$/.test(v.value) || pct <= 0 || pct > 100) return { error: "Percentage must be between 0.01 and 100" };
      value = Math.round(pct * 100);
    } else value = parseMajor(v.value);
    if (value <= 0) return { error: "Value must be more than zero" };
    // destination must belong to this user
    const table = v.destType === "wallet" ? "wallets" : "beneficiaries";
    const { data: dest } = await db().from(table).select("id").eq("id", v.destId).eq("user_id", me.id).eq("archived", false).maybeSingle();
    if (!dest) return { error: "Choose a valid destination" };
    const all = must(await db().from("split_rules").select("*").eq("user_id", me.id), "rules") as SplitRule[];
    const conflict = all.find((r) => r.id !== v.id && (v.destType === "wallet" ? r.wallet_id === v.destId : r.beneficiary_id === v.destId));
    if (conflict) return { error: `This destination already has a split rule ("${conflict.name}"). Reconfigure that rule instead.` };
    const current = all.find((r) => r.id === v.id);
    // New rules start as drafts; only rules that will actually run are checked against the active set.
    const willRun = !!current?.active;
    const others = all.filter((r) => r.active && r.id !== v.id);
    if (!v.id && fd.get("then") === "activate") {
      if (me.kyc_status !== "approved") return { error: "Complete identity and liveness checks before activating a split rule, or save it as a draft." };
      const check = validateRuleSet([...others.map((r) => ({ method: r.method, value: Number(r.value) })), { method: v.method, value }], me.monthly_salary_minor);
      if (!check.ok) return { error: check.errors.join(" ") };
    }
    if (willRun) {
      const check = validateRuleSet([...others.map((r) => ({ method: r.method, value: Number(r.value) })), { method: v.method, value }], me.monthly_salary_minor);
      if (!check.ok) return { error: check.errors.join(" ") };
    }
    const row = { name: v.name, priority: v.priority, dest_type: v.destType, wallet_id: v.destType === "wallet" ? v.destId : null, beneficiary_id: v.destType === "beneficiary" ? v.destId : null, method: v.method, value };
    if (v.id) {
      must(await db().from("split_rules").update(row).eq("id", v.id).eq("user_id", me.id).select("id").single(), "rule update");
      await audit(me.id, "rule.update", "split_rule", v.id, row);
    } else {
      const r = must(await db().from("split_rules").insert({ ...row, user_id: me.id, active: false, draft: true }).select("id").single(), "rule");
      await audit(me.id, "rule.create", "split_rule", r.id, row);
      if (fd.get("then") === "activate") {
        // "Create Rule": save, then activate straight away (same checks as the Activate button).
        const a = await activateRule(r.id);
        if (a?.error) { revalidatePath("/", "layout"); return { error: `Saved as a draft but not activated: ${a.error}` }; }
        return { ok: "Rule created and active" };
      }
      revalidatePath("/", "layout");
      return { ok: "Saved as draft. Activate it when you're ready." };
    }
    revalidatePath("/", "layout");
    return { ok: "Rule saved" };
  } catch (e) { return fail(e); }
}

/** Draft → active. Needs approved KYC and a rule set that still fits the salary. */
export async function activateRule(id: string): Promise<FormState> {
  const me = await requireUser();
  if (!z.string().uuid().safeParse(id).success) return { error: "Bad request" };
  if (me.kyc_status !== "approved") return { error: "Complete identity and liveness checks before activating a split rule." };
  const rules = must(await db().from("split_rules").select("*").eq("user_id", me.id), "rules") as SplitRule[];
  if (!rules.some((r) => r.id === id)) return { error: "Rule not found" };
  const check = validateRuleSet(rules.filter((r) => r.active || r.id === id).map((r) => ({ method: r.method, value: Number(r.value) })), me.monthly_salary_minor);
  if (!check.ok) return { error: check.errors.join(" ") };
  await db().from("split_rules").update({ active: true, draft: false }).eq("id", id).eq("user_id", me.id);
  await audit(me.id, "rule.activate", "split_rule", id);
  revalidatePath("/", "layout");
  return { ok: "Rule activated" };
}

export async function toggleRule(id: string, active: boolean): Promise<FormState> {
  const me = await requireUser();
  if (active) {
    const target = must(await db().from("split_rules").select("draft").eq("id", id).eq("user_id", me.id).single(), "rule") as { draft: boolean };
    if (target.draft) return activateRule(id);
    const rules = must(await db().from("split_rules").select("*").eq("user_id", me.id), "rules") as SplitRule[];
    const next = rules.filter((r) => r.active || r.id === id).map((r) => ({ method: r.method, value: Number(r.value) }));
    const check = validateRuleSet(next, me.monthly_salary_minor);
    if (!check.ok) return { error: check.errors.join(" ") };
  }
  await db().from("split_rules").update({ active }).eq("id", id).eq("user_id", me.id);
  await audit(me.id, active ? "rule.resume" : "rule.pause", "split_rule", id);
  revalidatePath("/", "layout");
  return { ok: active ? "Rule resumed" : "Rule paused" };
}

export async function deleteRule(id: string): Promise<FormState> {
  const me = await requireUser();
  // rules referenced by transfers are kept for history (rule_id is set null on delete)
  await db().from("split_rules").delete().eq("id", id).eq("user_id", me.id);
  await audit(me.id, "rule.delete", "split_rule", id);
  revalidatePath("/", "layout");
  return { ok: "Rule deleted" };
}

// ───────── execution ─────────
export async function runNow(requestId: string): Promise<FormState> {
  const me = await requireUser();
  if (!z.string().uuid().safeParse(requestId).success) return { error: "Bad request" };
  if (!(await rateLimit(`run:${me.id}`, 5, 300))) return { error: "Too many runs. Wait a few minutes." };
  const r = await runSplit(me.id, "manual", `manual:${me.id}:${requestId}`);
  revalidatePath("/", "layout");
  return r.status === "completed" ? { ok: r.message } : r.status === "partial" || r.status === "insufficient_funds" ? { ok: r.message } : { error: r.message };
}

export async function retry(transferId: string): Promise<FormState> {
  const me = await requireUser();
  const r = await retryTransfer(transferId, me.id);
  revalidatePath("/", "layout");
  return r.ok ? { ok: r.message } : { error: r.message };
}

/** Sandbox only: simulate a salary landing in the user's collection account (goes through the same path as the webhook). */
export async function simulateSalary(_: FormState, fd: FormData): Promise<FormState> {
  try {
    if (!env.sandboxTools) return { error: "Sandbox tools are disabled" };
    const me = await requireUser();
    if (!(await rateLimit(`sim:${me.id}`, 10, 600))) return { error: "Slow down a little." };
    const amount = parseMajor(String(fd.get("amount") ?? ""));
    if (amount <= 0 || amount > 100_000_000_00) return { error: "Enter an amount up to 100,000,000" };
    const r = await recordPayIn({ provider: "sandbox", providerRef: `SIM-${crypto.randomUUID()}`, accountRef: me.id, amountMinor: amount, currency: me.currency, source: String(fd.get("source") || "Salary").slice(0, 40) });
    revalidatePath("/", "layout");
    if (r.duplicate) return { error: "Duplicate pay-in" };
    return { ok: r.run ? `Income received. ${r.run.message}` : "Income received. It will split on your pay day." };
  } catch (e) { return fail(e); }
}

export async function savePayday(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await requireUser();
    const v = z.object({ payday: z.coerce.number().int().min(1).max(31), cycle: z.enum(["each_payin", "fixed_day"]) }).parse(Object.fromEntries(fd));
    await db().from("profiles").update({ payday_day: v.payday, pay_cycle_mode: v.cycle }).eq("id", me.id);
    await audit(me.id, "profile.payday", "profile", me.id, v);
    revalidatePath("/", "layout");
    return { ok: "Payday saved" };
  } catch (e) { return fail(e); }
}

export async function saveIncome(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await requireUser();
    const v = z.object({
      employer: z.string().trim().min(1, "Enter your employer").max(120),
      salary: money,
      payday: z.coerce.number().int().min(1).max(31),
      cycle: z.enum(["each_payin", "fixed_day"]),
    }).parse(Object.fromEntries(fd));
    await db().from("profiles").update({ employer: v.employer, monthly_salary_minor: v.salary, payday_day: v.payday, pay_cycle_mode: v.cycle }).eq("id", me.id);
    await audit(me.id, "profile.income", "profile", me.id, { cycle: v.cycle });
    revalidatePath("/", "layout");
    return { ok: "saved" };
  } catch (e) { return fail(e); }
}
