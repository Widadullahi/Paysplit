/* eslint-disable @typescript-eslint/no-explicit-any -- untyped vendor JSON is narrowed at this boundary */
import { createHmac, timingSafeEqual } from "node:crypto";
import { env, required } from "@/lib/server/env";
import { AWAITING_OTP, type PaymentEvent, type PaymentProvider, type TransferResult } from "./types";

// Monnify adapter: reserved accounts (collection), single disbursements, webhooks (HMAC-SHA512 of raw body with the
// client secret, header `monnify-signature`). Amounts cross this boundary as major units, our core stays in kobo.
let token: { value: string; exp: number } | null = null;

async function auth(): Promise<string> {
  if (token && token.exp > Date.now() + 30_000) return token.value;
  const basic = Buffer.from(`${required(env.monnify.apiKey, "MONNIFY_API_KEY")}:${required(env.monnify.secretKey, "MONNIFY_SECRET_KEY")}`).toString("base64");
  const res = await fetch(`${env.monnify.baseUrl}/api/v1/auth/login`, { method: "POST", headers: { Authorization: `Basic ${basic}` } });
  const j = await res.json();
  if (!j.requestSuccessful) throw new Error(`Monnify auth failed: ${j.responseMessage}`);
  token = { value: j.responseBody.accessToken, exp: Date.now() + j.responseBody.expiresIn * 1000 };
  return token.value;
}

async function call<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${env.monnify.baseUrl}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await auth()}`, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(20_000),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.requestSuccessful === false) {
    const err = new Error(j.responseMessage ?? `Monnify HTTP ${res.status}`) as Error & { code?: string };
    err.code = j.responseCode;
    throw err;
  }
  return j.responseBody as T;
}

const toMajor = (minor: number) => (minor / 100).toFixed(2);
const toMinor = (major: number | string) => Math.round(Number(major) * 100);
function mapStatus(s: string): TransferResult["status"] {
  if (s === "SUCCESS") return "success";
  if (["FAILED", "REVERSED", "EXPIRED"].includes(s)) return "failed";
  return "pending"; // PENDING, PENDING_AUTHORIZATION (OTP), IN_PROGRESS
}

export const monnifyProvider: PaymentProvider = {
  name: "monnify",
  currency: "NGN",
  async createCollectionAccount({ accountRef, name, email, bvn, nin }) {
    const body = await call<any>("/api/v2/bank-transfer/reserved-accounts", {
      method: "POST",
      body: JSON.stringify({
        accountReference: accountRef, accountName: name, currencyCode: "NGN",
        contractCode: required(env.monnify.contractCode, "MONNIFY_CONTRACT_CODE"),
        customerEmail: email, customerName: name, bvn, nin, getAllAvailableBanks: false, preferredBanks: ["035"],
      }),
    });
    const a = body.accounts?.[0];
    return { providerRef: body.reservationReference ?? accountRef, accountNumber: a.accountNumber, accountName: a.accountName, bankName: a.bankName };
  },
  async transfer(req) {
    try {
      const b = await call<any>("/api/v2/disbursements/single", {
        method: "POST",
        body: JSON.stringify({
          amount: toMajor(req.amountMinor), reference: req.reference, narration: req.narration.slice(0, 100),
          destinationBankCode: req.destination.bankCode, destinationAccountNumber: req.destination.accountNumber,
          destinationAccountName: req.destination.accountName, // required by Monnify since 2025
          currency: "NGN", sourceAccountNumber: required(env.monnify.walletAccount, "MONNIFY_WALLET_ACCOUNT_NUMBER"),
        }),
      });
      return { status: mapStatus(b.status), providerRef: b.reference, error: b.status === "PENDING_AUTHORIZATION" ? AWAITING_OTP : undefined };
    } catch (e) {
      const err = e as Error & { code?: string };
      // D05: duplicate reference → the original attempt exists; let reconciliation read its status.
      if (err.code === "D05") return { status: "pending", error: "duplicate reference" };
      return { status: "failed", error: err.message };
    }
  },
  async getTransferStatus(reference) {
    try {
      const b = await call<any>(`/api/v2/disbursements/single/summary?reference=${encodeURIComponent(reference)}`);
      return { found: true, status: mapStatus(b.status), providerRef: b.reference };
    } catch {
      return { found: false, status: "pending" };
    }
  },
  async parseWebhook(rawBody, headers) {
    const sig = headers.get("monnify-signature") ?? "";
    const expect = createHmac("sha512", required(env.monnify.secretKey, "MONNIFY_SECRET_KEY")).update(rawBody).digest("hex");
    if (sig.length !== expect.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) throw new Error("bad signature");
    const j = JSON.parse(rawBody);
    const d = j.eventData ?? {};
    switch (j.eventType) {
      case "SUCCESSFUL_TRANSACTION":
        return [{
          type: "payin", eventId: `txn:${d.transactionReference}`, providerRef: d.transactionReference,
          accountRef: d.product?.reference, amountMinor: toMinor(d.amountPaid), currency: "NGN", payerName: d.customer?.name,
        } satisfies PaymentEvent];
      case "SUCCESSFUL_DISBURSEMENT":
        return [{ type: "transfer", eventId: `dsb:${d.reference}:ok`, reference: d.reference, status: "success" }];
      case "FAILED_DISBURSEMENT":
        return [{ type: "transfer", eventId: `dsb:${d.reference}:fail`, reference: d.reference, status: "failed", error: d.transactionDescription }];
      case "REVERSED_DISBURSEMENT":
        return [{ type: "transfer", eventId: `dsb:${d.reference}:rev`, reference: d.reference, status: "reversed" }];
      default:
        return [{ type: "ignored", eventId: `${j.eventType}:${Date.now()}`, raw: j.eventType }];
    }
  },
  async authorizeTransfer(reference, code) {
    try {
      const b = await call<any>("/api/v2/disbursements/single/validate-otp", { method: "POST", body: JSON.stringify({ reference, authorizationCode: code }) });
      return { status: mapStatus(b.status), providerRef: b.reference };
    } catch (e) {
      // A wrong or expired code leaves the transfer waiting; surface the message without failing it.
      return { status: "pending", error: (e as Error).message };
    }
  },
  async resendAuthorization(reference) {
    await call<any>("/api/v2/disbursements/single/resend-otp", { method: "POST", body: JSON.stringify({ reference }) });
  },
  async listBanks() {
    const b = await call<any[]>("/api/v1/banks");
    return b.map((x) => ({ code: x.code, name: x.name }));
  },
  async resolveAccount(bankCode, accountNumber) {
    const b = await call<any>(`/api/v2/disbursements/account/validate?accountNumber=${accountNumber}&bankCode=${bankCode}`);
    return { accountName: b.accountName };
  },
};
