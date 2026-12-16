"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createPayinOrder } from "@/lib/providers/payments/paypal";
import { env } from "@/lib/server/env";
import { errMsg, log } from "@/lib/server/logger";
import { clientIp, rateLimit } from "@/lib/server/rate-limit";
import { db } from "@/lib/server/supabase";

export type PayState = { error?: string } | undefined;

/** Public: a payer (e.g. an employer) funds a PaySplit user's USD collection via PayPal Checkout. */
export async function startPayPalPayment(_: PayState, fd: FormData): Promise<PayState> {
  let url: string;
  try {
    const v = z.object({
      ref: z.string().uuid(),
      amount: z.string().trim().regex(/^\d{1,7}(\.\d{1,2})?$/, "Enter an amount like 2500 or 2500.50"),
      note: z.string().trim().max(120).optional(),
    }).parse(Object.fromEntries(fd));
    if (!(await rateLimit(`pay:ip:${await clientIp()}`, 20, 600))) return { error: "Too many attempts. Try again later." };
    const { data: acct } = await db().from("virtual_accounts").select("user_id").eq("user_id", v.ref).eq("provider", "paypal").maybeSingle();
    if (!acct) return { error: "This pay link isn't active." };
    const amountMinor = Math.round(Number(v.amount) * 100);
    if (amountMinor < 100) return { error: "The minimum is $1.00." };
    const o = await createPayinOrder({
      accountRef: v.ref, amountMinor, payerNote: v.note,
      returnUrl: `${env.appUrl}/pay/return?ref=${v.ref}`, cancelUrl: `${env.appUrl}/pay/${v.ref}?status=cancelled`,
    });
    url = o.approveUrl;
  } catch (e) {
    if (e instanceof z.ZodError) return { error: e.issues[0].message };
    log.error("pay.paypal.start_failed", { error: errMsg(e) });
    return { error: "PayPal is unavailable right now. Try again shortly." };
  }
  redirect(url);
}
