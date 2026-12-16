import { paypalProvider } from "@/lib/providers/payments/paypal";
import { errMsg, log } from "@/lib/server/logger";
import { handlePaymentEvents } from "@/lib/server/webhooks";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const raw = await req.text();
  let events;
  try { events = await paypalProvider.parseWebhook(raw, req.headers); }
  catch (e) { log.warn("webhook.paypal.rejected", { error: errMsg(e) }); return new Response("invalid signature", { status: 401 }); }
  try { await handlePaymentEvents("paypal", events); return Response.json({ received: true }); }
  catch (e) { log.error("webhook.paypal.failed", { error: errMsg(e) }); return new Response("retry", { status: 500 }); }
}
