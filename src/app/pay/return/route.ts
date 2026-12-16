import { NextResponse } from "next/server";
import { capturePayinOrder } from "@/lib/providers/payments/paypal";
import { env } from "@/lib/server/env";
import { errMsg, log } from "@/lib/server/logger";
import { handlePaymentEvents } from "@/lib/server/webhooks";
export const dynamic = "force-dynamic";

// PayPal sends the payer back here with ?token=<orderId>. Capture, then record the pay-in through the same
// idempotent path as the PAYMENT.CAPTURE.COMPLETED webhook (whichever lands first wins; the other is a no-op).
export async function GET(req: Request) {
  const u = new URL(req.url);
  const orderId = u.searchParams.get("token") ?? "";
  const ref = u.searchParams.get("ref") ?? "";
  const back = (status: string) => NextResponse.redirect(`${env.appUrl}/pay/${encodeURIComponent(ref)}?status=${status}`);
  if (!/^[A-Z0-9]{8,40}$/.test(orderId) || !/^[0-9a-f-]{36}$/.test(ref)) return back("error");
  try {
    const ev = await capturePayinOrder(orderId);
    if (!ev) return back("pending");
    if (ev.type === "payin" && ev.accountRef !== ref) return back("error");
    await handlePaymentEvents("paypal", [ev]);
    return back("paid");
  } catch (e) {
    log.error("pay.paypal.capture_failed", { orderId, error: errMsg(e) });
    return back("error");
  }
}
