"use client";
import { ArrowRight, BadgeCheck, Bell, Copy, LogOut, Search, Settings, ShieldCheck, User } from "lucide-react";
import { ArrowSquare, Card, Home2, Story } from "iconsax-reactjs";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { markNotificationsRead } from "@/app/actions/app";
import { signOut } from "@/app/actions/auth";
import { Logo } from "@/components/Logo";
import { cx } from "@/components/ui";

type N = { id: string; title: string; body: string; created_at: string; read_at: string | null };
const userNav = [
  { href: "/dashboard", label: "Dashboard" }, { href: "/transactions", label: "Transactions" },
  { href: "/destinations", label: "Destination" }, { href: "/split-rules", label: "Split Rules" },
];
const tabs = [
  { href: "/dashboard", label: "Home", I: Home2 }, { href: "/transactions", label: "History", I: Story },
  { href: "/destinations", label: "Destination", I: Card }, { href: "/split-rules", label: "Split Rules", I: ArrowSquare },
];
const sections = [
  { href: "/dashboard", label: "Dashboard" }, { href: "/transactions", label: "Transactions" }, { href: "/destinations", label: "Wallets" },
  { href: "/destinations?tab=beneficiaries", label: "Beneficiaries" }, { href: "/split-rules", label: "Split Rules" }, { href: "/analytics", label: "Analytics" },
  { href: "/settings", label: "Settings" }, { href: "/kyc", label: "Verification" },
];
type Account = { account_number: string; account_name: string; bank_name: string } | null;
const adminNav = [{ href: "/admin", label: "Overview" }, { href: "/admin/users", label: "Manage Users" }, { href: "/admin/settings", label: "Settings" }];

function useClickAway(onAway: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onAway(); };
    const k = (e: KeyboardEvent) => e.key === "Escape" && onAway();
    document.addEventListener("mousedown", h); document.addEventListener("keydown", k);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("keydown", k); };
  }, [onAway]);
  return ref;
}

export function AppHeader({ name, fullName, email, kyc, account, notifications, isAdmin, admin = false }: { name: string; fullName?: string; email?: string; kyc?: string; account?: Account; notifications: N[]; isAdmin: boolean; admin?: boolean }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState<"n" | "p" | "s" | null>(null);
  const [q, setQ] = useState("");
  const [, start] = useTransition();
  const ref = useClickAway(() => setOpen(null));
  const unread = notifications.filter((n) => !n.read_at).length;
  const nav = admin ? adminNav : userNav;
  const [copied, setCopied] = useState(false);
  const matches = sections.filter((x) => !q.trim() || x.label.toLowerCase().includes(q.trim().toLowerCase()));
  const go = (href: string) => { setOpen(null); setQ(""); router.push(href); };
  return (
    <>
    <header className={cx("sticky top-0 z-30 elev-header bg-white/90 backdrop-blur-md no-print", !admin && "max-md:hidden")}>
      <div ref={ref} className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 md:px-6 lg:px-9">
        <Link href={admin ? "/admin" : "/dashboard"} aria-label="PaySplit home"><Logo /></Link>
        <nav aria-label="Primary" className="hidden h-full md:block">
          <ul className="flex h-full">
            {nav.map((n) => {
              const active = n.href === "/admin" || n.href === "/dashboard" ? path === n.href : path.startsWith(n.href);
              return (
                <li key={n.href} className="h-full">
                  <Link href={n.href} aria-current={active ? "page" : undefined}
                    className={cx("flex h-full items-center whitespace-nowrap border-b-[3px] px-2 text-sm lg:px-3", active ? "border-brand-500 font-semibold text-ink-850" : "border-transparent text-ink-800 hover:text-brand-600")}>{n.label}</Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="relative flex items-center gap-3">
          <button aria-label="Search" aria-expanded={open === "s"} onClick={() => setOpen(open === "s" ? null : "s")} className="grid h-10 w-10 place-items-center rounded-xl bg-[#F6F7F9] hover:bg-ink-100"><Search size={18} /></button>
          <button aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-expanded={open === "n"} onClick={() => { setOpen(open === "n" ? null : "n"); if (unread) start(() => markNotificationsRead()); }}
            className="relative grid h-10 w-10 place-items-center rounded-xl bg-[#F6F7F9] hover:bg-ink-100">
            <Bell size={18} />{unread > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-danger" />}
          </button>
          <button aria-expanded={open === "p"} onClick={() => setOpen(open === "p" ? null : "p")} className="flex h-10 items-center gap-2 rounded-xl border border-ink-100 px-3 text-sm hover:bg-ink-50">
            <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full bg-brand-850 text-[11px] text-white">{name.slice(0, 1).toUpperCase()}</span>
            <span className="max-w-24 truncate">{name}</span>
          </button>
          {open === "s" && (
            <form role="search" className="absolute right-0 top-12 w-80 max-w-[90vw] rounded-2xl border border-ink-100 bg-white p-3 shadow-xl" onSubmit={(e) => { e.preventDefault(); if (!admin && q.trim() && matches.length === 1 && matches[0].label.toLowerCase() === q.trim().toLowerCase()) go(matches[0].href); else go(`/transactions?q=${encodeURIComponent(q)}`); }}>
              <label htmlFor="global-search" className="sr-only">Search sections or transactions</label>
              <input id="global-search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Jump to a page or search transactions" className="h-11 w-full rounded-[12px] border border-[#D0D5DD] px-3 text-sm" />
              {!admin && matches.length > 0 && (
                <>
                  <p className="mt-3 px-1 text-xs font-medium text-ink-600">Go to</p>
                  <ul className="mt-1">{matches.map((x) => <li key={x.href}><button type="button" onClick={() => go(x.href)} className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-sm hover:bg-ink-50">{x.label}<ArrowRight size={14} className="text-ink-500" /></button></li>)}</ul>
                </>
              )}
              {q.trim() && <button type="submit" className="mt-2 flex w-full items-center gap-2 rounded-lg bg-brand-50 px-2 py-2 text-left text-sm text-brand-700"><Search size={14} />Search transactions for “{q.trim()}”</button>}
            </form>
          )}
          {open === "n" && (
            <div className="absolute right-0 top-12 w-96 max-w-[90vw] rounded-2xl border border-ink-100 bg-white shadow-xl">
              <div className="flex items-center justify-between border-b border-ink-100 px-4 py-3"><p className="font-medium">Notifications</p><Link href="/notifications" className="text-sm text-brand-500" onClick={() => setOpen(null)}>View all</Link></div>
              <ul className="max-h-96 overflow-auto">
                {notifications.length === 0 && <li className="px-4 py-8 text-center text-sm text-ink-600">You&apos;re all caught up.</li>}
                {notifications.slice(0, 8).map((n) => (
                  <li key={n.id} className="border-b border-ink-50 px-4 py-3 last:border-0">
                    <p className="text-sm font-medium text-ink-850">{n.title}</p><p className="text-sm text-ink-700">{n.body}</p>
                    <p className="mt-1 text-xs text-ink-500">{new Date(n.created_at).toLocaleString()}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {open === "p" && (
            <div className="absolute right-0 top-12 w-80 max-w-[90vw] rounded-[20px] border border-ink-100 bg-white p-2 shadow-xl">
              <div className="card-glow rounded-2xl p-4">
                <div className="flex items-center gap-3">
                  <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-850 text-sm text-white">{name.slice(0, 1).toUpperCase()}</span>
                  <span className="min-w-0"><b className="block truncate font-semibold text-ink-850">{fullName ?? name}</b>
                    <span className="flex items-center gap-1 text-xs text-success"><BadgeCheck size={13} />Email verified{kyc === "approved" && " · ID verified"}</span></span>
                </div>
                {!admin && (account ? (
                  <dl className="mt-4 grid gap-2 text-sm">
                    <div className="flex items-center justify-between gap-2"><dt className="text-ink-600">Salary account</dt>
                      <dd className="flex items-center gap-1 font-semibold">{account.account_number}
                        <button type="button" aria-label="Copy account number" onClick={() => { navigator.clipboard?.writeText(account.account_number); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="rounded p-1 text-ink-600 hover:bg-white"><Copy size={13} /></button>
                        {copied && <span role="status" className="text-xs font-normal text-success">Copied</span>}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-ink-600">Account name</dt><dd className="truncate text-right">{account.account_name}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-ink-600">Bank</dt><dd className="text-right">{account.bank_name}</dd></div>
                  </dl>
                ) : <p className="mt-3 text-xs text-ink-700">Your salary account opens after identity verification. <Link href="/kyc" className="text-brand-500 underline" onClick={() => setOpen(null)}>Complete KYC</Link></p>)}
                {email && <p className="mt-3 truncate text-xs text-ink-600">{email}</p>}
              </div>
              <div className="mt-2 flex flex-col">
                <Link href="/analytics" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-ink-50" onClick={() => setOpen(null)}><Settings size={16} />Analytics</Link>
                {isAdmin && <Link href={admin ? "/dashboard" : "/admin"} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-ink-50" onClick={() => setOpen(null)}><ShieldCheck size={16} />{admin ? "User app" : "Admin console"}</Link>}
              </div>
              <div className="mt-1 grid grid-cols-2 gap-2 border-t border-ink-100 pt-2">
                <form action={signOut}><button className="flex h-11 w-full items-center justify-center gap-2 rounded-[12px] border border-ink-100 text-sm text-danger hover:bg-[#FFEBEB]"><LogOut size={16} />Log Out</button></form>
                <Link href="/settings" onClick={() => setOpen(null)} className="flex h-11 items-center justify-center gap-2 rounded-[12px] bg-brand-500 text-sm font-medium text-white hover:bg-brand-600"><User size={16} />View Profile</Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
      {admin ? (
      <nav aria-label="Primary mobile" className="flex overflow-x-auto border-t border-ink-100 md:hidden">
        {nav.map((n) => <Link key={n.href} href={n.href} className={cx("whitespace-nowrap px-4 py-3 text-sm", path.startsWith(n.href) ? "font-semibold text-brand-600" : "text-ink-700")}>{n.label}</Link>)}
      </nav>
    ) : (
      <nav aria-label="Primary mobile" className="no-print fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(18px,env(safe-area-inset-bottom))] md:hidden">
        <ul className="flex w-full max-w-[358px] items-center justify-between rounded-[40px] bg-white/85 p-2 elev-2 ring-1 ring-[#0f324a]/[.04] backdrop-blur-xl backdrop-saturate-150">
          {tabs.map(({ href, label, I }) => {
            const active = href === "/dashboard" ? path === href : path.startsWith(href);
            return (
              <li key={href}><Link href={href} aria-current={active ? "page" : undefined}
                className={cx("flex w-[84px] flex-col items-center gap-2 rounded-[40px] py-2 font-[family-name:var(--font-display)] text-[12px]", active ? "bg-[#EBF6FE] text-[#33a7f5]" : "text-[#6b6b6b] transition-colors active:scale-[0.97]")}>
                <I size={24} variant="Bold" color={active ? "#33a7f5" : "#6b6b6b"} />{label}</Link></li>
            );
          })}
        </ul>
      </nav>
    )}
    </>
  );
}
