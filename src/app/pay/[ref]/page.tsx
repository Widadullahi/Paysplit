import { notFound } from "next/navigation";
import { Logo } from "@/components/Logo";
import { db } from "@/lib/server/supabase";
import { PayForm } from "./PayForm";

export const metadata = { title: "Pay with PayPal" };
export const dynamic = "force-dynamic";

export default async function PayPage({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<{ status?: string }> }) {
  const { ref } = await params;
  const { status } = await searchParams;
  if (!/^[0-9a-f-]{36}$/.test(ref)) notFound();
  const { data: acct } = await db().from("virtual_accounts").select("account_name").eq("user_id", ref).eq("provider", "paypal").maybeSingle();
  if (!acct) notFound();
  const payee = acct.account_name.replace(/^PaySplit\//, "");
  return (
    <div className="relative min-h-dvh bg-[radial-gradient(ellipse_at_bottom_left,#0F324A_0%,#0b0b0b_60%)]">
      <header className="px-6 py-6 sm:px-12"><Logo light /></header>
      <main id="main" className="grid place-items-center px-4 pb-16 pt-6">
        <div className="w-full max-w-[480px] rounded-3xl bg-white p-8 shadow-2xl sm:p-10">
          <h1 className="text-2xl font-medium text-ink-850">Pay {payee}</h1>
          <p className="mt-1 text-sm text-ink-700">Payments go to {payee}&apos;s PaySplit salary account in US dollars, through PayPal.</p>
          {status === "paid" && <p role="status" className="mt-6 rounded-xl bg-[#E8F8EC] p-4 text-sm text-success">Payment received. Thank you.</p>}
          {status === "pending" && <p role="status" className="mt-6 rounded-xl bg-[#FFF4E8] p-4 text-sm text-warning">PayPal is still processing this payment. It will show up once it clears.</p>}
          {status === "cancelled" && <p role="status" className="mt-6 rounded-xl bg-ink-50 p-4 text-sm text-ink-700">Payment cancelled. Nothing was charged.</p>}
          {status === "error" && <p role="alert" className="mt-6 rounded-xl bg-[#FFEBEB] p-4 text-sm text-danger">We couldn&apos;t confirm that payment. If you were charged, it will appear once PayPal confirms it.</p>}
          {status !== "paid" && <PayForm refId={ref} />}
        </div>
      </main>
    </div>
  );
}
