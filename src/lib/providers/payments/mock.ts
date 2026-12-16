import { createHmac, timingSafeEqual } from "node:crypto";
import type { PaymentEvent, PaymentProvider } from "./types";

// Deterministic local sandbox used until real Monnify keys are configured.
// Account numbers ending in 0000 fail; ending in 1111 stay pending (resolved by reconciliation / webhook).
const BANKS = [
  { code: "058", name: "GTBank" }, { code: "044", name: "Access Bank" }, { code: "057", name: "Zenith Bank" },
  { code: "011", name: "First Bank" }, { code: "033", name: "UBA" }, { code: "50515", name: "Moniepoint MFB" },
  { code: "999992", name: "OPay" }, { code: "100004", name: "Opay Digital" }, { code: "101", name: "Providus Bank" },
];
const store = globalThis as unknown as { __mockTransfers?: Map<string, "pending" | "success" | "failed"> };
store.__mockTransfers ??= new Map();
const secret = () => process.env.MOCK_WEBHOOK_SECRET ?? "mock-secret";

export const mockProvider: PaymentProvider = {
  name: "mock",
  currency: "NGN",
  async createCollectionAccount({ accountRef, name }) {
    const digits = BigInt("0x" + accountRef.replace(/-/g, "").slice(0, 12)) % BigInt(10_000_000_000);
    return { providerRef: `MOCK-${accountRef}`, accountNumber: digits.toString().padStart(10, "9"), accountName: `PaySplit/${name}`, bankName: "Providus Bank (sandbox)" };
  },
  async transfer(req) {
    const n = req.destination.accountNumber;
    const status = n.endsWith("0000") ? "failed" : n.endsWith("1111") ? "pending" : "success";
    store.__mockTransfers!.set(req.reference, status);
    return { status, providerRef: `MOCKTX-${req.reference}`, error: status === "failed" ? "Beneficiary bank unavailable (sandbox)" : undefined };
  },
  async getTransferStatus(reference) {
    // Pending mock transfers settle when reconciled. Serverless instances don't share memory, so an unknown
    // reference is treated as settled (the sandbox always eventually succeeds).
    const s = store.__mockTransfers!.get(reference);
    if (s === "pending") store.__mockTransfers!.set(reference, "success");
    return { found: true, status: s === "failed" ? "failed" : "success" };
  },
  async parseWebhook(rawBody, headers) {
    const sig = headers.get("x-mock-signature") ?? "";
    const expect = createHmac("sha512", secret()).update(rawBody).digest("hex");
    if (sig.length !== expect.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) throw new Error("bad signature");
    return [JSON.parse(rawBody) as PaymentEvent];
  },
  async listBanks() { return BANKS; },
  async resolveAccount(_bank, acct) {
    if (!/^\d{10}$/.test(acct)) throw new Error("Account number must be 10 digits");
    return { accountName: `Sandbox Account ${acct.slice(-4)}` };
  },
};
export const signMock = (body: string) => createHmac("sha512", secret()).update(body).digest("hex");
