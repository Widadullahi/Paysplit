// Transactional email layouts from Figma (file DvxHliCjEOVmx2OUY8MNCG):
//   12025:10256 verification code, 12028:6208 disbursement receipt, 12028:6270 "You're verified".
// Every other PaySplit email uses the same shell (brand header, white card, eyebrow, title, footer).
// Email clients ignore most CSS, so this is table markup with inline styles only.

const C = { bg: "#ebf6fe", border: "#d6edfd", eyebrow: "#1f6493", ink: "#0f324a", body: "#475467", green: "#eef5f0", btn: "#1f6493" };
const SANS = "Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const DISPLAY = "'DM Sans',Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export interface Email { subject: string; html: string; text: string }

/** Vertical gap between card blocks: Figma uses 24px. */
const gap = (px = 24) => `<tr><td style="height:${px}px;line-height:${px}px;font-size:0">&nbsp;</td></tr>`;
const row = (inner: string) => `<tr><td>${inner}</td></tr>`;

export const divider = () => row(`<div style="height:1px;line-height:1px;font-size:0;background:${C.border}">&nbsp;</div>`);
export const para = (text: string, size: 14 | 16 = 14) =>
  row(`<p style="margin:0;font-family:${SANS};font-size:${size}px;line-height:${size === 16 ? 24 : 20}px;color:${C.body}">${text}</p>`);

export function codePanel(label: string, code: string) {
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};border:1px solid ${C.border};border-radius:12px">
<tr><td align="center" style="padding:20px 16px">
<p style="margin:0 0 8px;font-family:${SANS};font-size:13px;line-height:20px;font-weight:500;color:${C.eyebrow}">${esc(label)}</p>
<p style="margin:0;font-family:${DISPLAY};font-size:40px;line-height:48px;font-weight:500;letter-spacing:8px;color:${C.ink}">${esc(code)}</p>
</td></tr></table>`);
}

export function amountPanel(label: string, amount: string, currency: string, status: string) {
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};border:1px solid ${C.border};border-radius:12px">
<tr><td style="padding:20px 24px" valign="middle">
<p style="margin:0 0 4px;font-family:${SANS};font-size:13px;line-height:20px;font-weight:500;color:${C.eyebrow}">${esc(label)}</p>
<p style="margin:0;font-family:${DISPLAY};font-size:40px;line-height:48px;font-weight:500;letter-spacing:-1px;color:${C.ink}">${esc(amount)}<span style="font-family:${SANS};font-size:13px;line-height:20px;font-weight:600;letter-spacing:.8px;color:${C.eyebrow};padding-left:8px">${esc(currency)}</span></p>
</td><td align="right" valign="middle" style="padding:20px 24px 20px 0">
<span style="display:inline-block;background:${C.green};border-radius:4px;padding:4px 6px;font-family:${SANS};font-size:12px;line-height:17px;font-weight:500;color:${C.ink};white-space:nowrap">${esc(status)}</span>
</td></tr></table>`);
}

/** "Transaction details" style list: label left, value right, 1px dividers between rows. */
export function details(title: string | null, rows: [string, string][]) {
  const lines = rows.map(([k, v], i) => `${i ? `<tr><td colspan="2" style="padding:12px 0 0"><div style="height:1px;line-height:1px;font-size:0;background:${C.border}">&nbsp;</div></td></tr>` : ""}
<tr><td style="padding:${i ? 12 : 0}px 16px 0 0;font-family:${SANS};font-size:14px;line-height:20px;color:${C.body}">${esc(k)}</td>
<td align="right" style="padding:${i ? 12 : 0}px 0 0;font-family:${SANS};font-size:14px;line-height:20px;font-weight:500;color:${C.ink}">${esc(v)}</td></tr>`).join("");
  return row(`${title ? `<p style="margin:0 0 12px;font-family:${SANS};font-size:16px;line-height:24px;font-weight:600;color:${C.ink}">${esc(title)}</p>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${lines}</table>`);
}

export function button(label: string, href: string) {
  return row(`<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${C.btn};border-radius:12px">
<a href="${esc(href)}" style="display:inline-block;padding:12px 20px;font-family:${SANS};font-size:14px;line-height:24px;font-weight:600;color:#ffffff;text-decoration:none">${esc(label)}</a>
</td></tr></table>`);
}

const tickBadge = (appUrl: string) => row(`<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${C.bg};border:1px solid ${C.border};border-radius:1000px;padding:12px">
<img src="${appUrl}/email/tick.png" width="24" height="24" alt="" style="display:block;border:0"></td></tr></table>`);

export interface ShellOpts { appUrl: string; eyebrow?: string; title: string; intro?: string; blocks?: string[]; preheader?: string; badge?: boolean; /** blocks carry their own heading */ bare?: boolean }

export function shell(o: ShellOpts) {
  const blocks = o.bare ? (o.blocks ?? []) : [o.badge ? tickBadge(o.appUrl) : "",
    row(`<p style="margin:0 0 12px;font-family:${SANS};font-size:11px;line-height:16px;font-weight:600;letter-spacing:1.55px;text-transform:uppercase;color:${C.eyebrow}">${esc(o.eyebrow ?? "")}</p>
<h1 style="margin:0;font-family:${SANS};font-size:32px;line-height:40px;font-weight:600;letter-spacing:-.9px;color:${C.ink}">${esc(o.title)}</h1>
${o.intro ? `<p style="margin:12px 0 0;font-family:${SANS};font-size:16px;line-height:24px;color:${C.body}">${o.intro}</p>` : ""}`),
    ...(o.blocks ?? [])].filter(Boolean);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only">
<title>${esc(o.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=DM+Sans:opsz,wght@9..40,500&display=swap" rel="stylesheet">
<style>@media (max-width:600px){.ps-pad{padding:24px 16px!important}.ps-card{padding:28px 20px!important}.ps-brand{padding:0 4px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.bg}">
${o.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(o.preheader)}</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg}"><tr><td align="center" class="ps-pad" style="padding:40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td class="ps-brand" style="padding:0 40px 24px">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td valign="middle" style="padding-right:8px"><img src="${o.appUrl}/email/mark.png" width="16" height="16" alt="" style="display:block;border:0"></td>
<td valign="middle" style="font-family:${SANS};font-size:20px;line-height:28px;font-weight:600;letter-spacing:-.4px;color:${C.ink}">PaySplit</td>
</tr></table></td></tr>
<tr><td class="ps-card" style="background:#ffffff;border:1px solid ${C.border};border-radius:20px;padding:40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${blocks.join(gap())}</table>
</td></tr>
<tr><td align="center" style="padding-top:24px;font-family:${SANS};font-size:13px;line-height:20px;color:${C.eyebrow}">This is an automated message from PaySplit.</td></tr>
</table></td></tr></table></body></html>`;
}

// ---------- the three Figma emails ----------

export function verificationCodeEmail(appUrl: string, code: string): Email {
  return {
    subject: `${code} is your PaySplit verification code`,
    text: `Your PaySplit verification code is ${code}. It expires in 10 minutes. Don't share it with anyone. If you didn't request this code, ignore this email.`,
    html: shell({
      appUrl, eyebrow: "Account verification", title: "Verify your email address", preheader: `Your code is ${code}. It expires in 10 minutes.`,
      intro: "Enter this one-time code on the verification screen to finish setting up your PaySplit account.",
      blocks: [codePanel("Verification code", code), para("For your security, don’t share this code with anyone."), divider(),
        para("If you didn’t request this code, you can safely ignore this email.")],
    }),
  };
}

export function emailVerifiedEmail(appUrl: string): Email {
  return {
    subject: "You’re verified",
    text: `Your email address is verified. Return to PaySplit to finish setting up your account: ${appUrl}/dashboard`,
    html: shell({
      appUrl, badge: true, eyebrow: "Account verification", title: "You’re verified",
      intro: "Your email address is verified. You can now return to PaySplit to finish setting up your account.",
      blocks: [button("Continue setup", `${appUrl}/dashboard`), divider(), para("If you didn’t create a PaySplit account, contact PaySplit support.")],
    }),
  };
}

export interface Receipt { destName: string; destType: "wallet" | "beneficiary"; amount: string; currency: string; when: string; reference: string }

export function disbursementReceiptEmail(appUrl: string, r: Receipt): Email {
  const intro = r.destType === "wallet" ? `Your disbursement to the ${esc(r.destName)} wallet is complete.` : `Your disbursement to ${esc(r.destName)} is complete.`;
  return {
    subject: `Receipt: ${r.currency} ${r.amount} to ${r.destName}`,
    text: `${intro.replace(/&[a-z#0-9]+;/g, "")} Amount: ${r.currency} ${r.amount}. Date: ${r.when}. Reference: ${r.reference}.`,
    html: shell({
      appUrl, eyebrow: "Transaction receipt", title: "Disbursement receipt", intro, preheader: `${r.currency} ${r.amount} to ${r.destName}`,
      blocks: [amountPanel("Total disbursed", r.amount, r.currency, "Success"),
        details("Transaction details", [["Destination", r.destName], ["Destination type", r.destType === "wallet" ? "Wallet" : "Beneficiary"], ["Date and time", r.when], ["Settlement reference", r.reference]]),
        divider(), para("Keep this receipt for your records.")],
    }),
  };
}

// ---------- the 13 transactional emails (Figma 12034:6239, handoff 12034:6865) ----------
// Each frame: card blocks 24px apart; the intro group (icon badge, eyebrow, title, intro) is 12px apart.

const PILL = { green: "#eef5f0", yellow: "#f7f7e8", red: "#f7eded", grey: "#f9f9f9", blue: "#edf2fe" } as const;
export type Pill = { label: string; tone: keyof typeof PILL };
const pill = (p: Pill) => `<span style="display:inline-block;background:${PILL[p.tone]};border-radius:4px;padding:4px 6px;font-family:${SANS};font-size:12px;line-height:17px;font-weight:500;color:${C.ink};white-space:nowrap">${esc(p.label)}</span>`;

const topicIcon = (appUrl: string, icon: string) => `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 12px"><tr><td style="background:${C.bg};border:1px solid ${C.border};border-radius:1000px;padding:12px">
<img src="${appUrl}/email/${icon}.png" width="24" height="24" alt="" style="display:block;border:0"></td></tr></table>`;

/** Icon badge + eyebrow + title + intro, 12px apart (Figma "Email introduction"). */
function intro(appUrl: string, icon: string, eyebrow: string, title: string, text: string) {
  return row(`${topicIcon(appUrl, icon)}<p style="margin:0 0 12px;font-family:${SANS};font-size:11px;line-height:16px;font-weight:600;letter-spacing:1.55px;text-transform:uppercase;color:${C.eyebrow}">${esc(eyebrow)}</p>
<h1 style="margin:0 0 12px;font-family:${SANS};font-size:32px;line-height:40px;font-weight:600;letter-spacing:-.9px;color:${C.ink}">${esc(title)}</h1>
<p style="margin:0;font-family:${SANS};font-size:16px;line-height:24px;color:${C.body}">${esc(text)}</p>`);
}

const panelDivider = `<tr><td colspan="2" style="padding:12px 0"><div style="height:1px;line-height:1px;font-size:0;background:${C.border}">&nbsp;</div></td></tr>`;

/** Light-blue summary panel (Figma "Sign-in details", "Transfer details", ...): heading (+ status), then rows or a note. */
function panel(heading: string, opts: { status?: Pill; rows?: [string, string][]; note?: string }) {
  const head = `<tr><td style="font-family:${SANS};font-size:14px;line-height:20px;font-weight:600;color:${C.eyebrow}">${esc(heading)}</td>
<td align="right" style="padding-left:8px">${opts.status ? pill(opts.status) : ""}</td></tr>`;
  const rows = (opts.rows ?? []).map(([k, v], i) => `${i ? panelDivider : ""}<tr>
<td valign="baseline" style="padding-top:${i ? 0 : 12}px;font-family:${SANS};font-size:13px;line-height:20px;color:${C.body}">${esc(k)}</td>
<td valign="baseline" align="right" style="padding:${i ? 0 : 12}px 0 0 12px;font-family:${SANS};font-size:13px;line-height:20px;font-weight:500;color:${C.ink};white-space:nowrap">${esc(v)}</td></tr>`).join("");
  const note = opts.note ? `<tr><td colspan="2" style="padding-top:12px;font-family:${SANS};font-size:14px;line-height:20px;color:${C.body}">${esc(opts.note)}</td></tr>` : "";
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};border:1px solid ${C.border};border-radius:12px">
<tr><td style="padding:16px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${head}${rows}${note}</table></td></tr></table>`);
}

export type Outcome = { destination: string; amount: string; status: Pill };

/** Figma "Transfer outcomes" table: DESTINATION | AMOUNT (112px) | STATUS (76px). */
function outcomes(list: Outcome[]) {
  const th = (t: string, w?: number, align = "left") => `<td${w ? ` width="${w}"` : ""} align="${align}" style="${w ? `width:${w}px;` : ""}padding-left:${align === "left" ? 0 : 12}px;font-family:${SANS};font-size:10px;line-height:16px;font-weight:600;letter-spacing:.6px;text-transform:uppercase;color:${C.eyebrow}">${t}</td>`;
  const line = `<tr><td colspan="3" style="padding:12px 0"><div style="height:1px;line-height:1px;font-size:0;background:${C.border}">&nbsp;</div></td></tr>`;
  const body = list.map((o) => `${line}<tr>
<td valign="middle" style="font-family:${SANS};font-size:13px;line-height:20px;font-weight:500;color:${C.ink}">${esc(o.destination)}</td>
<td valign="middle" width="112" align="right" style="width:112px;padding-left:12px;font-family:${SANS};font-size:13px;line-height:20px;color:${C.ink};white-space:nowrap">${esc(o.amount)}</td>
<td valign="middle" width="76" align="right" style="width:76px;padding-left:12px">${pill(o.status)}</td></tr>`).join("");
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};border:1px solid ${C.border};border-radius:12px">
<tr><td style="padding:16px 20px">
<p style="margin:0 0 12px;font-family:${SANS};font-size:16px;line-height:24px;font-weight:600;color:${C.ink}">Transfer outcomes</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>${th("Destination")}${th("Amount", 112, "right")}${th("Status", 76, "right")}</tr>${body}</table>
</td></tr></table>`);
}

/** Figma "Next step": button, optional 13px caption 8px below. */
function nextStep(label: string, href: string, caption?: string) {
  return row(`<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:${C.btn};border-radius:12px">
<a href="${esc(href)}" style="display:inline-block;padding:12px 20px;font-family:${SANS};font-size:14px;line-height:24px;font-weight:600;color:#ffffff;text-decoration:none">${esc(label)}</a>
</td></tr></table>${caption ? `<p style="margin:8px 0 0;font-family:${SANS};font-size:13px;line-height:20px;color:${C.body}">${esc(caption)}</p>` : ""}`);
}

function card(appUrl: string, title: string, preheader: string, blocks: string[]) {
  return shell({ appUrl, title, preheader, blocks, bare: true });
}
const text = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join("\n");

// Account security

export function newSignInEmail(appUrl: string, d: { when: string; device?: string; location?: string }): Email {
  const rows: [string, string][] = [["Date and time", d.when]];
  if (d.device) rows.push(["Browser and device", d.device]);
  if (d.location) rows.push(["Approximate location", d.location]);
  const guide = "If this was you, no action is needed. If you don’t recognize this sign-in, open PaySplit directly and change your password.";
  return {
    subject: "New sign-in to PaySplit", text: text("A new sign-in to your PaySplit account was detected.", ...rows.map(([k, v]) => `${k}: ${v}`), guide),
    html: card(appUrl, "New sign-in to PaySplit", "A new sign-in to your PaySplit account was detected.", [
      intro(appUrl, "login", "Account security", "New sign-in to PaySplit", "A new sign-in to your PaySplit account was detected."),
      panel("Sign-in details", { rows }), nextStep("Review account security", `${appUrl}/settings`), divider(), para(guide)]),
  };
}

export function passwordChangedEmail(appUrl: string, d: { when: string }): Email {
  const guide = "If you made this change, no action is needed. If not, open PaySplit directly to reset your password and contact support.";
  return {
    subject: "Your password was changed", text: text("The password for your PaySplit account was updated.", `Date and time: ${d.when}`, guide),
    html: card(appUrl, "Your password was changed", "The password for your PaySplit account was updated.", [
      intro(appUrl, "lock", "Account security", "Your password was changed", "The password for your PaySplit account was updated."),
      panel("Change details", { rows: [["Date and time", d.when]] }), divider(), para(guide)]),
  };
}

export function passwordResetEmail(appUrl: string, d: { resetUrl: string }): Email {
  const lead = "We received a request to reset the password for your PaySplit account. Use the button below to choose a new password.";
  const guide = "If you didn’t request a reset, you can ignore this email. Your password won’t change unless you complete the reset.";
  return {
    subject: "Reset your PaySplit password", text: text(lead, `Reset password: ${d.resetUrl}`, "This link expires and can only be used once.", guide),
    html: card(appUrl, "Reset your password", "Use the button in this email to choose a new password.", [
      intro(appUrl, "key", "Account security", "Reset your password", lead),
      nextStep("Reset password", d.resetUrl, "This link expires and can only be used once."), divider(), para(guide)]),
  };
}

// Identity verification

export function kycApprovedEmail(appUrl: string): Email {
  const lead = "Your identity check was approved. This completes the identity verification step for your PaySplit account.";
  const guide = "Check your PaySplit account for the status of any pending splits.";
  return {
    subject: "Your identity is verified", text: text(lead, `Open PaySplit: ${appUrl}/dashboard`, guide),
    html: card(appUrl, "Your identity is verified", lead, [
      intro(appUrl, "shield-tick", "Identity verification", "Your identity is verified", lead),
      panel("Verification status", { status: { label: "Approved", tone: "green" } }), nextStep("Open PaySplit", `${appUrl}/dashboard`), divider(), para(guide)]),
  };
}

export function kycFailedEmail(appUrl: string): Email {
  const lead = "We couldn’t verify your identity. Open PaySplit to review the result and try again.";
  const note = "Check that your details match your official ID. If you’re asked to upload documents, use the secure verification flow in PaySplit.";
  const guide = "Don’t send identity documents by email.";
  return {
    subject: "Identity check failed", text: text(lead, note, `Retry identity check: ${appUrl}/kyc`, guide),
    html: card(appUrl, "Identity check failed", lead, [
      intro(appUrl, "shield-cross", "Identity verification", "Identity check failed", lead),
      panel("Before you try again", { note }), nextStep("Retry identity check", `${appUrl}/kyc`), divider(), para(guide)]),
  };
}

export function kycReviewEmail(appUrl: string): Email {
  const lead = "The name on your PaySplit profile doesn’t match the name on your identity record. We’re reviewing the difference before making a decision.";
  const guide = "You don’t need to submit a new check right now. If we need more information, follow the instructions in PaySplit.";
  return {
    subject: "Verification under review", text: text(lead, `Check verification status: ${appUrl}/kyc`, guide),
    html: card(appUrl, "Verification under review", "We’re reviewing your identity check.", [
      intro(appUrl, "security-time", "Identity verification", "Verification under review", lead),
      panel("Verification status", { status: { label: "Under review", tone: "yellow" } }), nextStep("Check verification status", `${appUrl}/kyc`), divider(), para(guide)]),
  };
}

export function kycRequiredEmail(appUrl: string): Email {
  const lead = "Your split is on hold until your identity check is approved. Complete verification in PaySplit so the split can be released.";
  const guide = "Upload identity documents only through PaySplit, not by replying to this email.";
  return {
    subject: "Verify your identity to release your split", text: text(lead, `Verify my identity: ${appUrl}/kyc`, guide),
    html: card(appUrl, "Verify your identity to release your split", lead, [
      intro(appUrl, "security-user", "Identity verification", "Verify your identity to release your split", lead),
      panel("Split status", { status: { label: "On hold", tone: "yellow" } }), nextStep("Verify my identity", `${appUrl}/kyc`), divider(), para(guide)]),
  };
}

// Splits and transfers

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const word = (n: number) => WORDS[n] ?? String(n);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function splitPartialEmail(appUrl: string, d: { rows: Outcome[] }): Email {
  const sent = d.rows.filter((r) => r.status.label === "Sent").length, failed = d.rows.filter((r) => r.status.label === "Failed").length;
  const lead = `${cap(word(sent))} transfer${sent === 1 ? " was" : "s were"} sent and ${word(failed)} failed. Review the outcomes below before attempting to resend anything.`;
  const guide = `Check the failed transfer${failed === 1 ? "" : "s"} before retrying. Don’t resend transfers already marked Sent.`;
  return {
    subject: "Split ran with some failures", text: text(lead, ...d.rows.map((r) => `${r.destination}: ${r.amount} (${r.status.label})`), guide),
    html: card(appUrl, "Split ran with some failures", lead, [
      intro(appUrl, "warning-2", "Split update", "Split ran with some failures", lead),
      outcomes(d.rows), nextStep("Review split activity", `${appUrl}/transactions`), divider(), para(guide)]),
  };
}

export function insufficientFundsEmail(appUrl: string, d: { available: string; needed: string; shortfall: string }): Email {
  const lead = "The available balance wasn’t enough to cover every rule in your split. Check your split activity to see which rules were applied.";
  const guide = "Before your next split, make sure there’s enough to cover your rules or adjust the amounts in PaySplit.";
  const rows: [string, string][] = [["Available for this split", d.available], ["Needed for all rules", d.needed], ["Shortfall", d.shortfall]];
  return {
    subject: "Not enough funds for all rules", text: text(lead, ...rows.map(([k, v]) => `${k}: ${v}`), guide),
    html: card(appUrl, "Not enough funds for all rules", lead, [
      intro(appUrl, "wallet", "Split update", "Not enough funds for all rules", lead),
      panel("Funding summary", { rows }), nextStep("Review split rules", `${appUrl}/split-rules`), divider(), para(guide)]),
  };
}

export function splitUpcomingEmail(appUrl: string, d: { date: string }): Email {
  const lead = "Your fixed-payday split is scheduled for tomorrow. This is a reminder, not a confirmation that any money has moved.";
  const guide = "Make sure funds are available and your split rules are up to date before payday.";
  return {
    subject: "Your split is scheduled for tomorrow", text: text(lead, `Scheduled date: ${d.date}`, "Schedule type: Fixed payday", guide),
    html: card(appUrl, "Your split is scheduled for tomorrow", lead, [
      intro(appUrl, "calendar-tick", "Payday reminder", "Your split is scheduled for tomorrow", lead),
      panel("Schedule details", { rows: [["Scheduled date", d.date], ["Schedule type", "Fixed payday"]] }), nextStep("Review split schedule", `${appUrl}/settings/profile`), divider(), para(guide)]),
  };
}

export function transferFailedEmail(appUrl: string, d: { destination: string; amount: string; reference?: string }): Email {
  const lead = "We attempted this transfer, but it didn’t complete. Review the transaction in PaySplit before trying again.";
  const guide = "Check the latest status before sending another payment.";
  const rows: [string, string][] = [["Destination", d.destination], ["Amount", d.amount]];
  if (d.reference) rows.push(["Settlement reference", d.reference]);
  return {
    subject: "Transfer failed", text: text(lead, ...rows.map(([k, v]) => `${k}: ${v}`), guide),
    html: card(appUrl, "Transfer failed", lead, [
      intro(appUrl, "close-circle", "Transfer update", "Transfer failed", lead),
      panel("Transfer details", { status: { label: "Failed", tone: "red" }, rows }), nextStep("View transfer details", `${appUrl}/transactions`), divider(), para(guide)]),
  };
}

export function transferNotSentEmail(appUrl: string, d: { destination: string; amount: string }): Email {
  const lead = "This transfer wasn’t initiated. No funds were sent to the destination shown below.";
  const guide = "Review the skipped transfer in PaySplit before deciding whether to send it separately.";
  const rows: [string, string][] = [["Destination", d.destination], ["Planned amount", d.amount]];
  return {
    subject: "Transfer not sent", text: text(lead, ...rows.map(([k, v]) => `${k}: ${v}`), guide),
    html: card(appUrl, "Transfer not sent", lead, [
      intro(appUrl, "minus-circle", "Transfer update", "Transfer not sent", lead),
      panel("Transfer details", { status: { label: "Not sent", tone: "grey" }, rows }), nextStep("Review split activity", `${appUrl}/transactions`), divider(), para(guide)]),
  };
}

export function transferReversedEmail(appUrl: string, d: { destination: string; amount: string; reference: string }): Email {
  const lead = "A previously sent transfer was reversed. Check the transaction in PaySplit to see where the funds were returned.";
  const guide = "Check the reversal details before sending the payment again.";
  const rows: [string, string][] = [["Destination", d.destination], ["Amount reversed", d.amount], ["Settlement reference", d.reference]];
  return {
    subject: "Transfer reversed", text: text(lead, ...rows.map(([k, v]) => `${k}: ${v}`), guide),
    html: card(appUrl, "Transfer reversed", lead, [
      intro(appUrl, "refresh", "Transfer update", "Transfer reversed", lead),
      panel("Reversal details", { status: { label: "Reversed", tone: "blue" }, rows }), nextStep("View reversal details", `${appUrl}/transactions`), divider(), para(guide)]),
  };
}

// Fallback for in-app-only types that have no email design yet (welcome).
export interface GenericOpts { eyebrow: string; title: string; body: string }
export function genericEmail(appUrl: string, o: GenericOpts): Email {
  return { subject: o.title, text: o.body, html: shell({ appUrl, eyebrow: o.eyebrow, title: o.title, intro: esc(o.body), preheader: o.body }) };
}

/** "30,000 NGN" as in the Figma rows. */
export const moneyLabel = (minor: number, currency: string) => `${plainAmount(minor)} ${currency}`;

/** "25 Oct 2026, 09:00 WAT" (24-hour, short zone name). */
export function eventTime(d: Date, timeZone = "Africa/Lagos") {
  const date = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone });
  const time = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone });
  const zone = timeZone === "Africa/Lagos" ? "WAT" : (new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" }).formatToParts(d).find((p) => p.type === "timeZoneName")?.value ?? "UTC");
  return `${date}, ${time} ${zone}`;
}

/** "26 Oct 2026". */
export const dayLabel = (d: Date, timeZone = "Africa/Lagos") => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone });

/** "150,000" / "1,250.50": whole amounts drop the decimals, as in the Figma receipt. */
export const plainAmount = (minor: number) => (minor / 100).toLocaleString("en-US", { minimumFractionDigits: minor % 100 ? 2 : 0, maximumFractionDigits: 2 });

/** "Oct 25, 2026 at 09:00 AM" in the user's time zone. */
export function receiptDate(d: Date, timeZone = "Africa/Lagos") {
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone });
  const time = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone });
  return `${date} at ${time}`;
}
