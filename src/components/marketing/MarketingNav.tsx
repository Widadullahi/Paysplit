"use client";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/Logo";
import { cx } from "@/components/ui";

/** Fixed top bar: logo left, site links centred, account actions right.  transparent over the hero, solid once the page scrolls so it never sits on top of content. */
export function MarketingNav() {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className={cx(
      "fixed inset-x-0 top-0 z-30 flex h-[72px] items-center justify-between px-4 transition-[background-color,box-shadow] duration-200 sm:px-[50px]",
      solid ? "bg-white shadow-[0_1px_0_rgba(15,50,74,.08),0_4px_16px_rgba(15,50,74,.06)]" : "bg-transparent",
    )}>
      <Link href="/" className="flex items-center gap-[9px]" aria-label="Paysplit home">
        <LogoMark className="h-[30px] w-[30px]" />
        <span className={cx("text-[16px] font-medium transition-colors", solid ? "text-ink-850" : "text-white")}>Paysplit</span>
      </Link>
      <nav aria-label="Site" className="hidden items-center gap-7 lg:absolute lg:left-1/2 lg:flex lg:-translate-x-1/2">
        {[["/#how", "About PaySplit"], ["/blog", "Blog"], ["/#contact", "Contact"]].map(([href, label]) => (
          <Link key={href} href={href} className={cx("text-[15px] transition-colors", solid ? "text-ink-850 hover:text-brand-600" : "text-white/90 hover:text-white")}>{label}</Link>
        ))}
      </nav>
      <nav aria-label="Account" className="flex items-center gap-4 sm:gap-6">
        <Link href="/login" className={cx("flex items-center gap-2 text-[14px] transition-colors sm:text-[15px]", solid ? "text-ink-850 hover:text-brand-600" : "text-white hover:text-white/80")}>Login <ArrowRight size={16} className="hidden sm:block" /></Link>
        <Link href="/signup" className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-500 px-4 text-[14px] font-medium text-white hover:bg-brand-600 sm:h-12 sm:px-5 sm:text-[15px]">Get Started <ArrowRight size={16} /></Link>
      </nav>
    </header>
  );
}
