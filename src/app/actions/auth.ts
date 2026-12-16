"use server";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { audit } from "@/lib/server/audit";
import { sendEmail } from "@/lib/providers/email";
import { issueEmailCode, verifyEmailCode } from "@/lib/server/email-otp";
import { emailVerifiedEmail, eventTime, newSignInEmail, passwordChangedEmail, passwordResetEmail } from "@/lib/server/email-templates";
import { env } from "@/lib/server/env";
import { notify } from "@/lib/server/notify";
import { clientIp, rateLimit } from "@/lib/server/rate-limit";
import { db, hasSupabaseConfig, supabaseServer, verifyPassword } from "@/lib/server/supabase";

export type FormState = { error?: string; ok?: string; id?: string; fields?: Record<string, string> } | undefined;

const email = z.string().trim().toLowerCase().email("Enter a valid email");
const password = z.string().min(8, "Use at least 8 characters").max(72).regex(/[A-Za-z]/, "Include a letter").regex(/\d/, "Include a number");

async function limited(scope: string, id: string) {
  const ip = await clientIp();
  return !(await rateLimit(`${scope}:ip:${ip}`, 20, 600)) || !(await rateLimit(`${scope}:id:${id}`, 5, 600));
}

export async function signIn(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = z.object({ email, password: z.string().min(1, "Enter your password") }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (await limited("login", parsed.data.email)) return { error: "Too many attempts. Try again in 10 minutes." };
  const sb = await supabaseServer();
  const { data, error } = await sb.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    await audit(null, "auth.login_failed", "user", undefined, { reason: error?.message });
    return { error: error?.message === "Email not confirmed" ? "Confirm your email first. Check your inbox." : "Email or password is incorrect." };
  }
  await audit(data.user.id, "auth.login", "user", data.user.id);
  if (data.user.app_metadata?.email_otp) redirect("/verify-email");
  const ctx = await signInContext();
  const when = eventTime(new Date(), await userTimeZone(data.user.id));
  await notify(data.user.id, "security_login", "New sign-in to PaySplit", `A new sign-in${ctx.device ? ` from ${ctx.device}` : ""}${ctx.location ? ` near ${ctx.location}` : ""} at ${when}. If this wasn't you, change your password.`,
    { mail: newSignInEmail(env.appUrl, { when, ...ctx }) });
  redirect(String(fd.get("next") || "/dashboard").startsWith("/") ? String(fd.get("next") || "/dashboard") : "/dashboard");
}

export async function signUp(_: FormState, fd: FormData): Promise<FormState> {
  const fields = { firstName: String(fd.get("firstName") ?? ""), lastName: String(fd.get("lastName") ?? ""), email: String(fd.get("email") ?? "") };
  const parsed = z.object({
    firstName: z.string().trim().min(1, "Enter your first name").max(60),
    lastName: z.string().trim().min(1, "Enter your last name").max(60),
    email, password,
  }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message, fields };
  if (fd.has("confirmPassword") && fd.get("confirmPassword") !== parsed.data.password) return { error: "Passwords don't match", fields };
  if (await limited("signup", parsed.data.email)) return { error: "Too many attempts. Try again later.", fields };
  const sb = await supabaseServer();

  if (hasSupabaseConfig()) {
    // Pre-confirm at Supabase Auth so PaySplit's own 6-digit OTP email and /verify-email modal run
    // reliably even when Supabase's built-in "Confirm email" setting is enabled.
    const { data: created, error } = await db().auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: { first_name: parsed.data.firstName, last_name: parsed.data.lastName },
    });
    if (error) {
      if (error.code === "email_exists" || /already.*(registered|exists)/i.test(error.message)) {
        return { error: "An account with this email already exists. Sign in instead.", fields };
      }
      return { error: error.message, fields };
    }
    if (!created.user) return { error: "Could not create your account. Try again.", fields };
    await audit(created.user.id, "auth.signup", "user", created.user.id);
    await sendCode(created.user.id, parsed.data.email);
    const { data: signed, error: signInErr } = await sb.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    if (signInErr || !signed.session) {
      return { ok: "Account created. Sign in to enter your verification code." };
    }
    redirect("/verify-email");
  }

  const { data, error } = await sb.auth.signUp({
    email: parsed.data.email, password: parsed.data.password,
    options: { emailRedirectTo: `${env.appUrl}/auth/callback?next=/welcome`, data: { first_name: parsed.data.firstName, last_name: parsed.data.lastName } },
  });
  if (error) return { error: error.message, fields };
  // Supabase returns a user with no identities when the email is already registered.
  if (data.user && !data.user.identities?.length) return { error: "An account with this email already exists. Sign in instead.", fields };
  if (data.user) await audit(data.user.id, "auth.signup", "user", data.user.id);
  if (!data.session || !data.user) return { ok: "Check your email to confirm your account, then sign in." };
  await sendCode(data.user.id, parsed.data.email);
  redirect("/verify-email");
}

async function sendCode(userId: string, to: string) {
  const r = await issueEmailCode(userId, to);
  const jar = await cookies();
  if (r.sandboxCode) jar.set("ps_sandbox_code", r.sandboxCode, { httpOnly: true, secure: env.appUrl.startsWith("https://"), sameSite: "lax", maxAge: 600, path: "/verify-email" });
  else jar.delete("ps_sandbox_code");
  return r;
}

export async function confirmEmailCode(_: FormState, fd: FormData): Promise<FormState> {
  const code = String(fd.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) return { error: "Enter the 6-digit code from your email." };
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user) redirect("/login");
  if (!(await rateLimit(`otp:id:${data.user.id}`, 10, 600))) return { error: "Too many attempts. Try again in 10 minutes." };
  const r = await verifyEmailCode(data.user.id, code);
  if ("error" in r) return { error: r.error };
  await audit(data.user.id, "auth.email_verified", "user", data.user.id);
  if (data.user.email) await sendEmail({ to: data.user.email, ...emailVerifiedEmail(env.appUrl) }).catch(() => false);
  (await cookies()).delete("ps_sandbox_code");
  redirect("/welcome");
}

export async function resendEmailCode(): Promise<FormState> {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  if (!data.user?.email) redirect("/login");
  if (!(await rateLimit(`otp-resend:id:${data.user.id}`, 3, 600))) return { error: "You've asked for a few codes already. Wait a few minutes and try again." };
  const r = await sendCode(data.user.id, data.user.email);
  return { ok: r.sent ? `We sent a new code to ${data.user.email}.` : "A new code is ready." };
}

export async function requestPasswordReset(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = email.safeParse(fd.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (await limited("reset", parsed.data)) return { error: "Too many attempts. Try again later." };
  // PaySplit sends the Figma "Reset your password" email itself: Supabase only issues the one-time token.
  // The link goes to /auth/confirm, which verifies the token hash (single use, Supabase expiry) and opens /reset-password.
  // Unknown addresses get the same answer, so the form never reveals whether an account exists.
  const { data, error } = await db().auth.admin.generateLink({ type: "recovery", email: parsed.data });
  const hash = data?.properties?.hashed_token;
  if (hash) {
    const resetUrl = `${env.appUrl}/auth/confirm?token_hash=${encodeURIComponent(hash)}&type=recovery&next=/reset-password`;
    const sent = await sendEmail({ to: parsed.data, ...passwordResetEmail(env.appUrl, { resetUrl }) }).catch(() => false);
    // if our sender is down, fall back to Supabase's own email so the user can still recover
    if (!sent) await (await supabaseServer()).auth.resetPasswordForEmail(parsed.data, { redirectTo: `${env.appUrl}/auth/callback?next=/reset-password` });
  } else if (error && !/not.*found/i.test(error.message)) {
    await (await supabaseServer()).auth.resetPasswordForEmail(parsed.data, { redirectTo: `${env.appUrl}/auth/callback?next=/reset-password` });
  }
  return { ok: "If that email has an account, a reset link is on its way." };
}

export async function updatePassword(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = z.object({ password, confirm: z.string() }).refine((v) => v.password === v.confirm, { message: "Passwords don't match" }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return { error: "Your reset link expired. Request a new one." };
  const { error } = await sb.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: error.message };
  await audit(u.user.id, "auth.password_changed", "user", u.user.id);
  await notifyPasswordChanged(u.user.id);
  return { ok: "Password updated." };
}

/** In-app Change Password (Figma 6389:17022): checks the current password, then sets the new one. */
export async function changePassword(_: FormState, fd: FormData): Promise<FormState> {
  const parsed = z.object({ current: z.string().min(1, "Enter your current password"), password }).safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const sb = await supabaseServer();
  const { data: u } = await sb.auth.getUser();
  if (!u.user?.email) return { error: "Please sign in again." };
  if (await limited("change-password", u.user.id)) return { error: "Too many attempts. Try again in a few minutes." };
  if (parsed.data.current === parsed.data.password) return { error: "Choose a password you haven't used here." };
  // Verify the current password without touching the signed-in session.
  if (!(await verifyPassword(u.user.email, parsed.data.current))) return { error: "Your current password is incorrect." };
  const { error } = await sb.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: error.message };
  await audit(u.user.id, "auth.password_changed", "user", u.user.id);
  await notifyPasswordChanged(u.user.id);
  return { ok: "Password changed." };
}

export async function signOut() {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser();
  await sb.auth.signOut();
  if (data.user) await audit(data.user.id, "auth.logout", "user", data.user.id);
  redirect("/");
}

async function userTimeZone(userId: string) {
  const { data } = await db().from("profiles").select("timezone").eq("id", userId).maybeSingle();
  return (data?.timezone as string | undefined) || "Africa/Lagos";
}

async function notifyPasswordChanged(userId: string) {
  const when = eventTime(new Date(), await userTimeZone(userId));
  await notify(userId, "security_login", "Your password was changed", `Your password was changed at ${when}. If you didn't do this, contact support immediately.`,
    { mail: passwordChangedEmail(env.appUrl, { when }) });
}

/** "Chrome on Windows" and "Lagos, Nigeria" from Cloudflare geo headers. Unknown parts are left out of the email. */
async function signInContext(): Promise<{ device?: string; location?: string }> {
  const h = await headers();
  const ua = h.get("user-agent") ?? "";
  const browser = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : undefined;
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : undefined;
  const device = browser && os ? `${browser} on ${os}` : browser ?? os;
  const city = h.get("cf-ipcity"), cc = h.get("cf-ipcountry");
  let country: string | undefined;
  try { country = cc ? new Intl.DisplayNames(["en"], { type: "region" }).of(cc) : undefined; } catch { country = cc ?? undefined; }
  const location = [city ? decodeURIComponent(city) : undefined, country].filter(Boolean).join(", ") || undefined;
  return { device, location };
}
