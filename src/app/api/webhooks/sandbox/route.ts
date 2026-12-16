import { mockProvider } from "@/lib/providers/payments/mock";
import { env } from "@/lib/server/env";
import { handlePaymentEvents } from "@/lib/server/webhooks";
export const dynamic = "force-dynamic";
// Local sandbox webhook (HMAC-signed like Monnify) for testing pay-in / transfer events end to end.
export async function POST(req: Request) {
  if (!env.sandboxTools) return new Response("disabled", { status: 404 });
  const raw = await req.text();
  try { await handlePaymentEvents("mock", await mockProvider.parseWebhook(raw, req.headers)); return Response.json({ received: true }); }
  catch (e) { return new Response((e as Error).message, { status: (e as Error).message === "bad signature" ? 401 : 500 }); }
}
