import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { buildStatementPdf } from "../src/lib/server/pdf";

const TEST_WEBHOOK_SECRET = "whsec_test_secret_123";

vi.mock("@/lib/server/env", () => ({
  env: {
    hepaid: {
      baseUrl: "https://hepaid.example.test/v1",
      secretKey: "hp_test_sk_dummy",
      webhookSecret: TEST_WEBHOOK_SECRET,
    },
  },
  required: <T,>(v: T | undefined, name: string): T => {
    if (!v) throw new Error(`Missing configuration: ${name}`);
    return v;
  },
}));

describe("hepaid webhook verification and parsing", () => {
  it("verifies HMAC-SHA256 signatures and rejects invalid/stale headers", async () => {
    const { verifyHePaidSignature, hepaidProvider } = await import("../src/lib/providers/payments/hepaid");
    const ts = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({
      id: "evt_1",
      type: "virtual_account.credited",
      data: {
        transaction: { id: "tx_1", reference: "HP-IN-1", amountPaid: 25000000, currency: "NGN", sender: { accountName: "Acme Corp" } },
        virtualAccount: { reference: "user-uuid-1" },
      },
    });
    const sig = createHmac("sha256", TEST_WEBHOOK_SECRET).update(`${ts}.${body}`).digest("hex");

    expect(verifyHePaidSignature(body, `t=${ts},v1=${sig}`, TEST_WEBHOOK_SECRET)).toBe(true);
    expect(verifyHePaidSignature(body, `t=${ts},v1=deadbeef`, TEST_WEBHOOK_SECRET)).toBe(false);
    expect(verifyHePaidSignature(body, `t=${ts - 900},v1=${sig}`, TEST_WEBHOOK_SECRET)).toBe(false);

    const events = await hepaidProvider.parseWebhook(body, new Headers({ "hepaid-signature": `t=${ts},v1=${sig}` }));
    expect(events).toEqual([
      {
        type: "payin",
        eventId: "evt_1",
        providerRef: "HP-IN-1",
        accountRef: "user-uuid-1",
        amountMinor: 25000000,
        currency: "NGN",
        payerName: "Acme Corp",
      },
    ]);
  });

  it("parses transfer lifecycle webhooks", async () => {
    const { hepaidProvider } = await import("../src/lib/providers/payments/hepaid");
    const ts = Math.floor(Date.now() / 1000);
    const sign = (payload: object) => {
      const raw = JSON.stringify(payload);
      const sig = createHmac("sha256", TEST_WEBHOOK_SECRET).update(`${ts}.${raw}`).digest("hex");
      return { raw, headers: new Headers({ "hepaid-signature": `t=${ts},v1=${sig}` }) };
    };

    const ok = sign({ id: "evt_2", type: "transfer.succeeded", data: { reference: "PS-1-1" } });
    expect(await hepaidProvider.parseWebhook(ok.raw, ok.headers)).toEqual([
      { type: "transfer", eventId: "evt_2", reference: "PS-1-1", status: "success" },
    ]);

    const fail = sign({ id: "evt_3", type: "transfer.failed", data: { reference: "PS-2-1", failureReason: "Insufficient pool" } });
    expect(await hepaidProvider.parseWebhook(fail.raw, fail.headers)).toEqual([
      { type: "transfer", eventId: "evt_3", reference: "PS-2-1", status: "failed", error: "Insufficient pool" },
    ]);
  });
});

describe("PDF statement generator", () => {
  it("builds a valid multi-page PDF 1.4 document with summary totals", () => {
    const rows = Array.from({ length: 40 }, (_, i) => ({
      date: `2026-04-${String((i % 28) + 1).padStart(2, "0")}T10:00:00Z`,
      reference: `PS-REF-${i + 1}`,
      description: i === 0 ? "Salary Payroll" : `Rent Split ${i}`,
      category: i === 0 ? "Salary" : "Housing",
      status: "success",
      amountMinor: i === 0 ? 50000000 : -1000000,
    }));
    const bytes = buildStatementPdf({
      holderName: "Ada Lovelace",
      email: "ada@example.com",
      currency: "NGN",
      from: "2026-04-01",
      to: "2026-04-30",
      generatedAt: "2026-04-30T12:00:00.000Z",
      rows,
    });
    const text = new TextDecoder().decode(bytes);
    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text).toContain("PaySplit Account Statement");
    expect(text).toContain("Page 1 of 2");
    expect(text).toContain("Page 2 of 2");
    expect(text).toContain("xref\n");
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
  });
});
