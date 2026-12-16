import "server-only";
import type { PaymentEvent } from "@/lib/providers/payments/types";
import { errMsg, log } from "./logger";
import { applyTransferStatus, recordPayIn } from "./splits";
import { db, isUniqueViolation } from "./supabase";

/** Store-then-process. A replayed event id is acknowledged and skipped. */
export async function handlePaymentEvents(provider: string, events: PaymentEvent[]) {
  for (const ev of events) {
    const ins = await db().from("webhook_events").insert({ provider, event_id: ev.eventId, event_type: ev.type, payload: ev }).select("id").single();
    if (ins.error) {
      if (isUniqueViolation(ins.error)) {
        const { data } = await db().from("webhook_events").select("processed_at").eq("provider", provider).eq("event_id", ev.eventId).single();
        if (data?.processed_at) continue; // already done; otherwise retry processing below
      } else throw new Error(ins.error.message);
    }
    try {
      if (ev.type === "payin") await recordPayIn({ provider, providerRef: ev.providerRef, accountRef: ev.accountRef, amountMinor: ev.amountMinor, currency: ev.currency, source: ev.payerName });
      if (ev.type === "transfer") await applyTransferStatus(ev.reference, ev.status, ev.error);
      await db().from("webhook_events").update({ processed_at: new Date().toISOString() }).eq("provider", provider).eq("event_id", ev.eventId);
    } catch (e) {
      log.error("webhook.process_failed", { provider, eventId: ev.eventId, error: errMsg(e) });
      throw e; // non-2xx → provider retries
    }
  }
}
