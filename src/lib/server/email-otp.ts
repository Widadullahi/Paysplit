import "server-only";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { sendEmail } from "@/lib/providers/email";
import { verificationCodeEmail } from "./email-templates";
import { env } from "./env";
import { db } from "./supabase";

/**
 * Six-digit email verification for new sign-ups (Figma "Please check your email").
 * The code hash lives in the user's app_metadata, which only the service role can write,
 * so no extra table is needed. A user with `email_otp` set is held on /verify-email.
 */
const TTL_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;

type Pending = { hash: string; exp: number; tries: number };
const hashOf = (userId: string, code: string) => createHash("sha256").update(`${userId}:${code}`).digest("hex");

async function meta(userId: string) {
  const { data, error } = await db().auth.admin.getUserById(userId);
  if (error || !data.user) throw new Error("User not found");
  return data.user.app_metadata ?? {};
}
async function setMeta(userId: string, patch: Record<string, unknown>) {
  const { error } = await db().auth.admin.updateUserById(userId, { app_metadata: { ...(await meta(userId)), ...patch } });
  if (error) throw new Error(error.message);
}

/** Creates a fresh code and emails it. Returns the code only when it could not be emailed and sandbox tools are on. */
export async function issueEmailCode(userId: string, email: string): Promise<{ sent: boolean; sandboxCode?: string }> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await setMeta(userId, { email_otp: { hash: hashOf(userId, code), exp: Date.now() + TTL_MS, tries: 0 } satisfies Pending });
  const sent = await sendEmail({ to: email, ...verificationCodeEmail(env.appUrl, code) });
  return { sent, sandboxCode: !sent && env.sandboxTools ? code : undefined };
}

export async function verifyEmailCode(userId: string, code: string): Promise<{ ok: true } | { error: string }> {
  const m = await meta(userId);
  const p = m.email_otp as Pending | undefined;
  if (!p) return { ok: true };
  if (p.tries >= MAX_ATTEMPTS) return { error: "Too many wrong codes. Request a new one." };
  if (Date.now() > p.exp) return { error: "That code has expired. Request a new one." };
  const a = Buffer.from(hashOf(userId, code)), b = Buffer.from(p.hash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    await setMeta(userId, { email_otp: { ...p, tries: p.tries + 1 } });
    return { error: "That code is incorrect." };
  }
  await setMeta(userId, { email_otp: null, email_verified_at: new Date().toISOString() });
  return { ok: true };
}
