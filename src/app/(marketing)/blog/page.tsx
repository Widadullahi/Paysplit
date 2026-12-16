import Link from "next/link";
import { MarketingNav } from "@/components/marketing/MarketingNav";

export const metadata = { title: "Blog" };

const posts = [
  { date: "13 December 2026", title: "How PaySplit splits a salary", body: [
    "Every PaySplit user gets a dedicated salary account. When money lands there, your rules run in the priority order you set. A rule takes either a fixed amount or a percentage of the gross pay-in, rounded down to the kobo, and never more than what is left.",
    "Wallet rules move money between ledger accounts inside PaySplit, so they settle instantly. Beneficiary rules send a bank transfer with your narration. Whatever is left stays in your salary account.",
  ] },
  { date: "12 December 2026", title: "Why we verify identity before moving money", body: [
    "You can set up wallets, beneficiaries and draft rules as soon as you sign up. Rules only go live after a quick identity check (NIN or BVN plus a selfie in Nigeria, or a passport or driver’s licence elsewhere).",
    "This keeps salary accounts tied to a real person, and our payment partner needs a verified BVN or NIN before it opens an account in your name.",
  ] },
];

export default function Blog() {
  return (
    <div className="min-h-dvh bg-white">
      <div className="bg-[#0F324A]"><MarketingNav /><div className="h-[72px]" /></div>
      <main id="main" className="mx-auto max-w-3xl px-6 py-16">
        <h1 className="font-[family-name:var(--font-display)] text-4xl font-semibold text-ink-850">PaySplit Blog</h1>
        <p className="mt-2 text-ink-700">Notes on automating salary partitions.</p>
        <div className="mt-10 flex flex-col gap-10">
          {posts.map((p) => (
            <article key={p.title} className="border-t border-ink-100 pt-8">
              <p className="text-sm text-ink-600">{p.date}</p>
              <h2 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-semibold text-ink-850">{p.title}</h2>
              {p.body.map((b) => <p key={b.slice(0, 20)} className="mt-3 leading-7 text-ink-800">{b}</p>)}
            </article>
          ))}
        </div>
        <Link href="/signup" className="mt-12 inline-flex h-12 items-center rounded-[12px] bg-brand-500 px-5 font-medium text-white hover:bg-brand-600">Get started</Link>
      </main>
    </div>
  );
}
