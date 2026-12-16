import { monnifyProvider } from "@/lib/providers/payments/monnify";
import { errMsg, log } from "@/lib/server/logger";
import { handlePaymentEvents } from "@/lib/server/webhooks";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const raw = await req.text();
  let events;
  try { events = await monnifyProvider.parseWebhook(raw, req.headers); }
  catch { log.warn("webhook.monnify.bad_signature"); return new Response("invalid signature", { status: 401 }); }
  try { await handlePaymentEvents("monnify", events); return Response.json({ received: true }); }
  catch (e) { log.error("webhook.monnify.failed", { error: errMsg(e) }); return new Response("retry", { status: 500 }); }
}
