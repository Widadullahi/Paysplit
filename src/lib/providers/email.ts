import { env } from "@/lib/server/env";
import { log } from "@/lib/server/logger";

export interface EmailMessage { to: string; subject: string; html: string; text?: string }

function cloudflareFrom(raw: string): string | { email: string; name: string } {
  const m = /^(.*)<([^<>]+)>\s*$/.exec(raw.trim());
  if (!m) return raw.trim();
  const name = m[1].trim().replace(/^"|"$/g, "");
  const email = m[2].trim();
  return name ? { email, name } : email;
}

/** Sends transactional email via Cloudflare Email Service (primary) or ZeptoMail HTTPS API; otherwise logs without PII. */
export async function sendEmail(msg: EmailMessage): Promise<boolean> {
  if (env.cloudflare.accountId && env.cloudflare.apiToken) {
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.cloudflare.accountId)}/email/sending/send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.cloudflare.apiToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: cloudflareFrom(env.emailFrom), to: msg.to, subject: msg.subject, html: msg.html, text: msg.text }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) log.warn("email.cloudflare_failed", { status: res.status, subject: msg.subject });
    return res.ok;
  }

  if (env.zeptomail.token) {
    const sender = cloudflareFrom(env.emailFrom);
    const from = typeof sender === "string" ? { address: sender } : { address: sender.email, name: sender.name };
    const auth = env.zeptomail.token.startsWith("Zoho-enczapikey") ? env.zeptomail.token : `Zoho-enczapikey ${env.zeptomail.token}`;
    const res = await fetch("https://api.zeptomail.com/v1.1/email", {
      method: "POST",
      headers: { Authorization: auth, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        from,
        to: [{ email_address: { address: msg.to } }],
        subject: msg.subject,
        htmlbody: msg.html,
        ...(msg.text ? { textbody: msg.text } : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) log.warn("email.zeptomail_failed", { status: res.status, subject: msg.subject });
    return res.ok;
  }

  log.info("email.skipped_no_provider", { subject: msg.subject });
  return false;
}
