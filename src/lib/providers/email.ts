import { env } from "@/lib/server/env";
import { log } from "@/lib/server/logger";

export interface EmailMessage { to: string; subject: string; html: string; text?: string }

/** Resend when RESEND_API_KEY is set, otherwise logs (never logs the recipient address). */
export async function sendEmail(msg: EmailMessage): Promise<boolean> {
  if (!env.resendKey) {
    log.info("email.skipped_no_provider", { subject: msg.subject });
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.resendKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.emailFrom, to: [msg.to], subject: msg.subject, html: msg.html, text: msg.text }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) log.warn("email.failed", { status: res.status, subject: msg.subject });
  return res.ok;
}
