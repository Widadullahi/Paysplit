import { mkdirSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as T from "@/lib/server/email-templates";

const APP = "https://paysplit.example";
const when = T.eventTime(new Date("2026-10-25T08:00:00Z"));

/** Every email, filled with the sample data from its Figma frame. */
const all = (app: string) => ({
  "verification-code": T.verificationCodeEmail(app, "184269"),
  "email-verified": T.emailVerifiedEmail(app),
  "disbursement-receipt": T.disbursementReceiptEmail(app, { destName: "Emergency Buffer", destType: "wallet", amount: T.plainAmount(15_000_000), currency: "NGN", when: T.receiptDate(new Date("2026-10-25T08:00:00Z")), reference: "PAY-20261025-9901" }),
  "new-sign-in": T.newSignInEmail(app, { when, device: "Chrome on Windows", location: "Lagos, Nigeria" }),
  "password-changed": T.passwordChangedEmail(app, { when: T.eventTime(new Date("2026-10-25T08:15:00Z")) }),
  "password-reset": T.passwordResetEmail(app, { resetUrl: `${app}/auth/confirm?token_hash=x&type=recovery` }),
  "kyc-approved": T.kycApprovedEmail(app),
  "kyc-failed": T.kycFailedEmail(app),
  "kyc-review": T.kycReviewEmail(app),
  "kyc-required": T.kycRequiredEmail(app),
  "split-partial": T.splitPartialEmail(app, { rows: [
    { destination: "Emergency Buffer", amount: "30,000 NGN", status: { label: "Sent", tone: "green" } },
    { destination: "Primary Spend Account", amount: "45,000 NGN", status: { label: "Sent", tone: "green" } },
    { destination: "Rent Wallet", amount: "25,000 NGN", status: { label: "Failed", tone: "red" } }] }),
  "insufficient-funds": T.insufficientFundsEmail(app, { available: T.moneyLabel(8_000_000, "NGN"), needed: T.moneyLabel(10_000_000, "NGN"), shortfall: T.moneyLabel(2_000_000, "NGN") }),
  "split-upcoming": T.splitUpcomingEmail(app, { date: T.dayLabel(new Date("2026-10-26T08:00:00Z")) }),
  "transfer-failed": T.transferFailedEmail(app, { destination: "Rent Wallet", amount: "25,000 NGN", reference: "PAY-20261025-9910" }),
  "transfer-not-sent": T.transferNotSentEmail(app, { destination: "Savings Pocket", amount: "15,000 NGN" }),
  "transfer-reversed": T.transferReversedEmail(app, { destination: "Primary Spend Account", amount: "45,000 NGN", reference: "PAY-20261025-9912" }),
});

describe("email templates", () => {
  it("formats dates and amounts like the Figma frames", () => {
    expect(when).toBe("25 Oct 2026, 09:00 WAT");
    expect(T.moneyLabel(3_000_000, "NGN")).toBe("30,000 NGN");
    expect(T.plainAmount(125_050)).toBe("1,250.50");
    expect(T.dayLabel(new Date("2026-10-26T08:00:00Z"))).toBe("26 Oct 2026");
  });

  it("every email has a subject, plain text, and absolute links and images", () => {
    for (const [name, m] of Object.entries(all(APP))) {
      expect(m.subject, name).toBeTruthy();
      expect(m.text, name).toBeTruthy();
      expect(m.html, name).toContain(`${APP}/email/mark.png`);
      expect(m.html, name).toContain("This is an automated message from PaySplit.");
    }
  });

  it("derives the partial-split summary from the outcomes", () => {
    const m = all(APP)["split-partial"];
    expect(m.html).toContain("Two transfers were sent and one failed.");
    expect(m.html).toContain("Check the failed transfer before retrying.");
  });

  it("escapes user-supplied names and omits unknown sign-in details", () => {
    const m = T.transferFailedEmail(APP, { destination: "Ada <script>", amount: "1 NGN" });
    expect(m.html).not.toContain("<script>");
    expect(m.html).not.toContain("Settlement reference");
    expect(T.newSignInEmail(APP, { when }).html).not.toContain("Approximate location");
  });

  // EMAIL_PREVIEW_DIR=/tmp/x npx vitest run tests/email-templates.test.ts writes the HTML for a visual check
  it.runIf(!!process.env.EMAIL_PREVIEW_DIR)("writes previews", () => {
    const dir = process.env.EMAIL_PREVIEW_DIR!;
    mkdirSync(dir, { recursive: true });
    for (const [k, m] of Object.entries(all(process.env.EMAIL_PREVIEW_APP ?? APP))) writeFileSync(`${dir}/${k}.html`, m.html);
  });
});
