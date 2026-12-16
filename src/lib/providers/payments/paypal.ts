/* eslint-disable @typescript-eslint/no-explicit-any */
import { env, required } from "@/lib/server/env";
import { db } from "@/lib/server/supabase";
import type { PaymentEvent, PaymentProvider, TransferResult, TransferStatus } from "./types";

// Global (non-Nigerian) rail, USD.
// Pay-in: the payer opens the user's PaySplit pay link (/pay/<accountRef>), which creates a PayPal Checkout order with
//   custom_id = accountRef, then captures it on return. The capture (and the PAYMENT.CAPTURE.COMPLETED webhook) becomes
//   a pay-in keyed on the capture id, so either path landing first is fine.
// Payout: PayPal Payouts to the beneficiary's PayPal email. sender_batch_id = sender_item_id = our attempt reference,
//   and PayPal-Request-Id = reference, so a retried request can't pay twice.

const base = () => env.paypal.baseUrl;
let cached: { token: string; exp: number } | null = null;

async function token(): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const basic = Buffer.from(`${required(env.paypal.clientId, "PAYPAL_CLIENT_ID")}:${required(env.paypal.secret, "PAYPAL_CLIENT_SECRET")}`).toString("base64");
  const res = await fetch(`${base()}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new Error(`PayPal auth failed (${res.status})`);
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in ?? 300) * 1000 };
  return cached.token;
}

export async function paypalCall<T = any>(path: string, init: RequestInit & { requestId?: string } = {}): Promise<T> {
  const res = await fetch(`${base()}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json", Authorization: `Bearer ${await token()}`,
      ...(init.requestId ? { "PayPal-Request-Id": init.requestId } : {}), ...(init.headers ?? {}),
    },
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(j.message ?? j.name ?? `PayPal ${res.status}`) as Error & { code?: string; status?: number; details?: any[] };
    e.code = j.name; e.status = res.status; e.details = j.details;
    throw e;
  }
  return j as T;
}

const toMajor = (minor: number) => (minor / 100).toFixed(2);
const toMinor = (major: string | number) => Math.round(Number(major) * 100);
export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);

/** Payout item status → our status. UNCLAIMED (no PayPal account yet) stays pending: PayPal returns it after 30 days. */
function mapItem(s?: string): TransferStatus {
  switch (s) {
    case "SUCCESS": return "success";
    case "FAILED": case "RETURNED": case "BLOCKED": case "REFUNDED": case "REVERSED": case "DENIED": return "failed";
    default: return "pending"; // PENDING, UNCLAIMED, ONHOLD, NEW
  }
}

// ── checkout (pay-in) helpers used by the /pay routes ──
export async function createPayinOrder(input: { accountRef: string; amountMinor: number; payerNote?: string; returnUrl: string; cancelUrl: string }) {
  const o = await paypalCall<any>("/v2/checkout/orders", {
    method: "POST",
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [{ custom_id: input.accountRef, description: (input.payerNote || "Salary payment").slice(0, 120), amount: { currency_code: "USD", value: toMajor(input.amountMinor) } }],
      payment_source: { paypal: { experience_context: { brand_name: "PaySplit", user_action: "PAY_NOW", shipping_preference: "NO_SHIPPING", return_url: input.returnUrl, cancel_url: input.cancelUrl } } },
    }),
  });
  const approve = (o.links ?? []).find((l: any) => l.rel === "payer-action" || l.rel === "approve")?.href;
  if (!approve) throw new Error("PayPal did not return an approval link");
  return { orderId: o.id as string, approveUrl: approve as string };
}

/** Capture an approved order and normalise it into a pay-in event. Safe to call twice (PayPal-Request-Id). */
export async function capturePayinOrder(orderId: string): Promise<PaymentEvent | null> {
  let o: any;
  try {
    o = await paypalCall<any>(`/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, { method: "POST", requestId: `cap-${orderId}` });
  } catch (e) {
    if ((e as { code?: string }).code !== "UNPROCESSABLE_ENTITY") throw e;
    o = await paypalCall<any>(`/v2/checkout/orders/${encodeURIComponent(orderId)}`); // already captured
  }
  const unit = o.purchase_units?.[0];
  const cap = unit?.payments?.captures?.[0];
  if (!cap || cap.status !== "COMPLETED") return null;
  return {
    type: "payin", eventId: `cap:${cap.id}`, providerRef: cap.id, accountRef: unit.custom_id ?? cap.custom_id,
    amountMinor: toMinor(cap.amount.value), currency: "USD",
    payerName: [o.payer?.name?.given_name, o.payer?.name?.surname].filter(Boolean).join(" ") || undefined,
  };
}

export const paypalProvider: PaymentProvider = {
  name: "paypal",
  currency: "USD",
  async createCollectionAccount({ accountRef, name }) {
    // No per-user account numbers on PayPal: the user's "account" is a PaySplit pay link tied to their reference.
    return { providerRef: accountRef, accountNumber: accountRef.slice(0, 8).toUpperCase(), accountName: `PaySplit/${name}`, bankName: "PayPal" };
  },
  async transfer(req): Promise<TransferResult> {
    try {
      const b = await paypalCall<any>("/v1/payments/payouts", {
        method: "POST", requestId: req.reference,
        body: JSON.stringify({
          sender_batch_header: { sender_batch_id: req.reference, email_subject: "You have a payment from PaySplit", email_message: req.narration.slice(0, 1000) },
          items: [{ recipient_type: "EMAIL", receiver: req.destination.accountNumber, sender_item_id: req.reference, note: req.narration.slice(0, 4000),
            amount: { value: toMajor(req.amountMinor), currency: "USD" } }],
        }),
      });
      return { status: "pending", providerRef: b.batch_header?.payout_batch_id };
    } catch (e) {
      const err = e as Error & { code?: string; details?: any[] };
      // Same sender_batch_id again (a retried request): PayPal refuses and links the original batch. Track that one.
      const dup = err.details?.find((d) => d.field === "SENDER_BATCH_ID" && /already exists/i.test(d.issue ?? ""));
      if (dup) {
        const href: string | undefined = dup.link?.find((l: any) => l.rel === "self")?.href;
        return { status: "pending", providerRef: href?.split("/").pop(), error: "duplicate reference" };
      }
      return { status: "failed", error: err.message };
    }
  },
  async getTransferStatus(reference) {
    const { data } = await db().from("transfers").select("provider_ref").eq("reference", reference).maybeSingle();
    const batch = data?.provider_ref;
    if (!batch) return { found: false, status: "pending" };
    try {
      const b = await paypalCall<any>(`/v1/payments/payouts/${encodeURIComponent(batch)}`);
      const item = (b.items ?? []).find((i: any) => i.payout_item?.sender_item_id === reference) ?? b.items?.[0];
      return { found: true, status: mapItem(item?.transaction_status), providerRef: batch, error: item?.errors?.message };
    } catch {
      return { found: false, status: "pending" };
    }
  },
  async parseWebhook(rawBody, headers) {
    const h = (k: string) => headers.get(k) ?? "";
    const event = JSON.parse(rawBody);
    const v = await paypalCall<any>("/v1/notifications/verify-webhook-signature", {
      method: "POST",
      body: JSON.stringify({
        auth_algo: h("paypal-auth-algo"), cert_url: h("paypal-cert-url"), transmission_id: h("paypal-transmission-id"),
        transmission_sig: h("paypal-transmission-sig"), transmission_time: h("paypal-transmission-time"),
        webhook_id: required(env.paypal.webhookId, "PAYPAL_WEBHOOK_ID"), webhook_event: event,
      }),
    });
    if (v.verification_status !== "SUCCESS") throw new Error("bad signature");
    const r = event.resource ?? {};
    switch (event.event_type) {
      case "PAYMENT.CAPTURE.COMPLETED":
        return [{ type: "payin", eventId: `cap:${r.id}`, providerRef: r.id, accountRef: r.custom_id, amountMinor: toMinor(r.amount?.value), currency: "USD" } satisfies PaymentEvent];
      case "PAYMENT.PAYOUTS-ITEM.SUCCEEDED":
      case "PAYMENT.PAYOUTS-ITEM.FAILED":
      case "PAYMENT.PAYOUTS-ITEM.RETURNED":
      case "PAYMENT.PAYOUTS-ITEM.BLOCKED":
      case "PAYMENT.PAYOUTS-ITEM.DENIED":
      case "PAYMENT.PAYOUTS-ITEM.REFUNDED": {
        const ref = r.payout_item?.sender_item_id;
        const st = mapItem(r.transaction_status);
        if (!ref || st === "pending") return [{ type: "ignored", eventId: event.id, raw: event.event_type }];
        const reversed = event.event_type.endsWith("RETURNED") || event.event_type.endsWith("REFUNDED");
        return [{ type: "transfer", eventId: event.id, reference: ref, status: reversed ? "reversed" : st, error: r.errors?.message }];
      }
      default:
        return [{ type: "ignored", eventId: event.id ?? `${event.event_type}:${Date.now()}`, raw: event.event_type }];
    }
  },
  listBanks: async () => [{ code: "PAYPAL", name: "PayPal (email)" }],
  async resolveAccount(_bankCode, email) {
    if (!isEmail(email)) throw new Error("Enter the recipient's PayPal email");
    return { accountName: email.toLowerCase() };
  },
};
