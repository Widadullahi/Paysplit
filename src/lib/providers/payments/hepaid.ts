/* eslint-disable @typescript-eslint/no-explicit-any -- untyped vendor JSON is narrowed at this boundary */
import { createHmac, timingSafeEqual } from "node:crypto";
import { env, required } from "@/lib/server/env";
import type { PaymentEvent, PaymentProvider, TransferResult } from "./types";

// HePaid adapter: virtual accounts (collection), single payouts, bank list / name enquiry,
// and webhooks (HMAC-SHA256 of `${t}.${rawBody}` with `HEPAID_WEBHOOK_SECRET`, header `HePaid-Signature`).
// All amounts in HePaid are already integer minor units (kobo for NGN), matching PaySplit's core ledger.

interface HePaidEnvelope<T> {
  success: boolean;
  data: T | null;
  error: { code?: string; message?: string; details?: unknown } | null;
}

async function call<T = any>(path: string, init: RequestInit = {}, idempotencyKey?: string): Promise<T> {
  const key = required(env.hepaid.secretKey, "HEPAID_SECRET_KEY");
  const base = env.hepaid.baseUrl.replace(/\/$/, "");
  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey.slice(0, 255);
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
    signal: AbortSignal.timeout(20_000),
  });
  const j = (await res.json().catch(() => ({}))) as Partial<HePaidEnvelope<T>>;
  if (!res.ok || j.success === false || j.data === undefined || j.data === null) {
    const err = new Error(j.error?.message ?? `HePaid HTTP ${res.status}`) as Error & { code?: string; status?: number };
    err.code = j.error?.code;
    err.status = res.status;
    throw err;
  }
  return j.data;
}

function mapStatus(s: string | undefined): TransferResult["status"] {
  if (s === "Succeeded") return "success";
  if (s === "Failed" || s === "Reversed") return "failed";
  return "pending"; // Pending, Processing
}

export function verifyHePaidSignature(rawBody: string, header: string, secret: string, toleranceSeconds = 300): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((p) => p.trim().split("=", 2)));
  const t = parts.t ?? "";
  const v1 = parts.v1 ?? "";
  if (!/^\d+$/.test(t) || !v1) return false;
  const expected = createHmac("sha256", secret).update(`${t}.`).update(rawBody).digest("hex");
  const matches = v1.length === expected.length && timingSafeEqual(Buffer.from(v1), Buffer.from(expected));
  return matches && Math.abs(Date.now() / 1000 - Number(t)) <= toleranceSeconds;
}

export const hepaidProvider: PaymentProvider = {
  name: "hepaid",
  currency: "NGN",

  async createCollectionAccount({ accountRef, name, email, bvn, nin }) {
    const identity = bvn ? { type: "Bvn", number: bvn } : nin ? { type: "Nin", number: nin } : undefined;
    const va = await call<any>(
      "/virtual-accounts",
      {
        method: "POST",
        body: JSON.stringify({
          reference: accountRef,
          customer: { email, name, externalId: accountRef },
          accountName: `PaySplit - ${name}`.slice(0, 100),
          currency: "NGN",
          ...(identity ? { identity } : {}),
        }),
      },
      `create-va-${accountRef}`,
    );
    const a = va.accounts?.[0];
    if (!a) throw new Error(va.failureReason ?? "HePaid did not return a virtual account number yet.");
    return {
      providerRef: va.id ?? va.reference ?? accountRef,
      accountNumber: a.accountNumber,
      accountName: a.accountName ?? va.accountName ?? name,
      bankName: a.bankName ?? "Partner Bank",
    };
  },

  async transfer(req) {
    try {
      const b = await call<any>(
        "/transfers",
        {
          method: "POST",
          body: JSON.stringify({
            reference: req.reference,
            amount: req.amountMinor,
            currency: "NGN",
            recipient: {
              bankCode: req.destination.bankCode,
              accountNumber: req.destination.accountNumber,
              accountName: req.destination.accountName,
            },
            narration: req.narration.slice(0, 100),
          }),
        },
        req.reference,
      );
      return {
        status: mapStatus(b.status),
        providerRef: b.id ?? b.reference,
        error: b.failureReason ?? undefined,
      };
    } catch (e) {
      const err = e as Error & { code?: string };
      if (err.code === "duplicate_reference" || err.code === "idempotency_in_progress") {
        return { status: "pending", error: err.message };
      }
      return { status: "failed", error: err.message };
    }
  },

  async getTransferStatus(reference) {
    try {
      const b = await call<any>(`/transfers/${encodeURIComponent(reference)}`);
      return {
        found: true,
        status: mapStatus(b.status),
        providerRef: b.id ?? b.reference,
        error: b.failureReason ?? undefined,
      };
    } catch {
      return { found: false, status: "pending" };
    }
  },

  async parseWebhook(rawBody, headers) {
    const sig = headers.get("hepaid-signature") ?? "";
    const secret = required(env.hepaid.webhookSecret, "HEPAID_WEBHOOK_SECRET");
    if (!verifyHePaidSignature(rawBody, sig, secret)) throw new Error("bad signature");

    const j = JSON.parse(rawBody) as { id?: string; type?: string; data?: any };
    const eventId = j.id ?? `${j.type ?? "unknown"}:${Date.now()}`;
    const d = j.data ?? {};

    switch (j.type) {
      case "virtual_account.credited": {
        const txn = d.transaction ?? {};
        const va = d.virtualAccount ?? {};
        return [
          {
            type: "payin",
            eventId,
            providerRef: txn.reference ?? txn.id ?? eventId,
            accountRef: va.reference ?? va.customer?.externalId,
            amountMinor: Number(txn.amountPaid ?? txn.amount ?? 0),
            currency: txn.currency === "USD" ? "USD" : "NGN",
            payerName: txn.sender?.accountName ?? txn.customer?.name ?? undefined,
          } satisfies PaymentEvent,
        ];
      }
      case "transfer.succeeded":
        return [{ type: "transfer", eventId, reference: d.reference, status: "success" }];
      case "transfer.failed":
        return [{ type: "transfer", eventId, reference: d.reference, status: "failed", error: d.failureReason ?? undefined }];
      case "transfer.reversed":
        return [{ type: "transfer", eventId, reference: d.reference, status: "reversed", error: d.failureReason ?? undefined }];
      default:
        return [{ type: "ignored", eventId, raw: j.type ?? "unknown" }];
    }
  },

  async listBanks() {
    const rows = await call<any[]>("/banks?currency=NGN");
    return rows.map((x) => ({ code: String(x.code), name: String(x.name) }));
  },

  async resolveAccount(bankCode, accountNumber) {
    const q = new URLSearchParams({ currency: "NGN", bankCode, accountNumber });
    const b = await call<any>(`/banks/resolve?${q.toString()}`);
    return { accountName: String(b.accountName) };
  },
};
