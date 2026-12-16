import { ChevronRight } from "lucide-react";
import { ArrowRight2, Bank, DocumentDownload, DocumentText, Logout as LogoutIcon, Notification, PasswordCheck } from "iconsax-reactjs";
import { Fragment, type ReactNode } from "react";
import { MCopy } from "@/components/mobile/Menus";
import { signOut } from "@/app/actions/auth";
import { BackArrow } from "@/components/mobile/Mobile";
import Link from "next/link";
import { CopyButton, CreateAccountButton, NotificationPrefs, ProfileForm } from "@/components/app/SettingsForms";
import { WalletIcon, walletTone } from "@/components/app/WalletBits";
import { Badge, ButtonLink, cx, PageHeader, statusLabel, statusTone } from "@/components/ui";
import { formatMoney } from "@/lib/core/money";
import { env } from "@/lib/server/env";
import { requireUser } from "@/lib/server/auth";
import { getMain, getWallets } from "@/lib/server/queries";

export const metadata = { title: "Profile & Settings" };
export default async function Settings() {
  const me = await requireUser();
  const [main, wallets] = await Promise.all([getMain(me), getWallets(me.id)]);
  const accountId = `USER${me.id.replace(/-/g, "").slice(0, 7).toUpperCase()}`;
  const row = (href: string, title: string, icon: ReactNode, file?: boolean) => {
    const inner = <>{icon}<span className="flex-1 text-left font-[family-name:var(--font-display)] text-[16px] font-medium leading-[1.6] text-[#323232]">{title}</span><ArrowRight2 size={18} color="#8e8e8e" /></>;
    return file ? <a key={href} href={href} className="flex items-center gap-3">{inner}</a> : <Link key={href} href={href} className="flex items-center gap-3">{inner}</Link>;
  };
  const group = (title: string, rows: ReactNode[]) => (
    <section className="flex flex-col gap-3">
      <h2 className="font-[family-name:var(--font-display)] text-[16px] font-medium text-[#323232]">{title}</h2>
      <div className="flex flex-col items-end gap-3 rounded-[16px] bg-white px-3 py-4">
        {rows.map((r, i) => <Fragment key={i}>{i > 0 && <hr className="w-[calc(100%-36px)] border-[#f0f0f0]" />}<div className="w-full">{r}</div></Fragment>)}
      </div>
    </section>
  );
  return (
    <>
    {/* phone: Figma Profile/settings 6385:15867 */}
    <div className="-mx-4 min-h-dvh bg-[#F6F7F9] px-4 pb-32 md:hidden">
      <div className="relative h-[65px]">
        <Link href="/dashboard" aria-label="Back" className="absolute left-0 top-[-9px] flex items-center rounded-[32px] border border-[#d6edfd] p-[10px]"><BackArrow /></Link>
        <h1 className="absolute left-1/2 top-2 -translate-x-1/2 text-[16px] font-medium text-[#171918]">Profile</h1>
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-[10px] rounded-[16px] bg-white px-[10px] py-4">
          <Link href="/settings/profile" className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-[6px]">
              <span aria-hidden className="grid size-[50px] shrink-0 place-items-center rounded-full bg-[#33a7f5] text-[20px] font-medium text-white">{(me.first_name[0] ?? "U").toUpperCase()}{(me.last_name[0] ?? "").toUpperCase()}</span>
              <span className="flex min-w-0 flex-col gap-1 text-[14px]"><span className="truncate font-medium text-black">{me.first_name} {me.last_name}</span><span className="truncate leading-[1.45] text-[#888]">@{me.email.split("@")[0]}</span></span>
            </span>
            <ArrowRight2 size={24} color="#e5e5e5" className="shrink-0" />
          </Link>
          <div className="flex items-center gap-[10px] text-[14px] leading-[1.45]"><span className="text-[#888]">Account ID:</span><span className="flex items-center gap-[7px] text-black">{accountId}<MCopy text={accountId} label="account ID" /></span></div>
        </div>
        {me.kyc_status !== "approved" && <ButtonLink href="/kyc" variant="outline" className="w-full">Complete verification</ButtonLink>}
        <div className="flex flex-col gap-3">
          {group("Main", [
            row("/settings/account", "Account Details", <Bank size={24} color="#33a7f5" />),
            row("/settings/notifications", "Notification Preference", <Notification size={24} color="#33a7f5" />),
          ])}
          {group("Security", [
            row("/settings/password", "Change Password", <PasswordCheck size={24} color="#33a7f5" />),
            row("/api/export/me", "Download My Data", <DocumentDownload size={24} color="#33a7f5" />, true),
            row("/api/export/statement", "Account Statement (CSV)", <DocumentText size={24} color="#33a7f5" />, true),
            row("/api/export/statement?format=pdf", "Account Statement (PDF)", <DocumentText size={24} color="#33a7f5" />, true),
          ])}
          {group("Actions", [
            <form key="out" action={signOut}><button className="flex w-full items-center gap-3 font-[family-name:var(--font-display)] text-[16px] font-medium leading-[1.6] text-[#ff383c]"><LogoutIcon size={24} color="#ff383c" />Logout</button></form>,
          ])}
        </div>
      </div>
    </div>
    <div className="pt-6 max-md:hidden">
      <PageHeader title="Profile & Setting" crumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Profile & Setting" }]} />
      <div className="grid gap-4 rounded-[20px] bg-white elev-1 p-3 lg:grid-cols-[420px_1fr]">
        <div className="flex flex-col gap-3">
          <section className="card-glow rounded-2xl p-5">
            <div className="flex items-center gap-4 border-b border-ink-100 pb-4">
              <span aria-hidden className="grid h-20 w-20 place-items-center rounded-full bg-brand-850 text-2xl text-white">{(me.first_name[0] ?? "U").toUpperCase()}</span>
              <div><p className="text-2xl">{me.first_name} {me.last_name}</p><p className="text-sm text-ink-600">Tier {me.tier} · <Badge tone={statusTone(me.kyc_status)}>{statusLabel(me.kyc_status === "not_started" ? "unverified" : me.kyc_status)}</Badge></p></div>
            </div>
            <dl className="mt-4 flex flex-col gap-3 text-sm">
              <div className="flex justify-between"><dt className="text-ink-600">Account ID:</dt><dd className="flex items-center gap-2">{accountId}<CopyButton text={accountId} label="account ID" /></dd></div>
              <div className="flex justify-between"><dt className="text-ink-600">Member since:</dt><dd>{new Date(me.created_at).toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</dd></div>
            </dl>
            {me.kyc_status !== "approved" && <ButtonLink href="/kyc" variant="outline" className="mt-5 w-full">Complete verification</ButtonLink>}
          </section>
          <section id="account" className="rounded-2xl bg-[#F6F7F9] p-2">
            <h2 className="px-3 py-2">Account Details</h2>
            <div className="rounded-xl border border-ink-100 bg-white p-4">
              {main.account?.bank_name === "PayPal" ? (
                <>
                  <div className="flex items-start justify-between"><p className="text-xs text-ink-600">Your PayPal pay link</p><CopyButton text={`${env.appUrl}/pay/${me.id}`} label="pay link" /></div>
                  <p className="break-all text-sm font-medium">{`${env.appUrl}/pay/${me.id}`}</p>
                  <p className="mt-3 text-xs text-ink-600">Account Name</p><p className="text-sm">{main.account.account_name}</p>
                  <p className="mt-4 text-xs text-ink-600">Share this link with your employer. They pay in USD through PayPal, and the money is split by your rules.</p>
                </>
              ) : main.account ? (
                <>
                  <div className="flex items-start justify-between"><p className="text-xs text-ink-600">Account Number</p><CopyButton text={main.account.account_number} label="account number" /></div>
                  <p className="text-3xl tracking-wide">{main.account.account_number}</p>
                  <p className="mt-3 text-xs text-ink-600">Account Name</p><p className="text-sm">{main.account.account_name}</p>
                  <p className="mt-3 text-xs text-ink-600">Bank Name</p><p className="text-sm">{main.account.bank_name}</p>
                  <p className="mt-4 text-xs text-ink-600">Give these details to your employer. Salary paid here is split by your rules.</p>
                </>
              ) : me.kyc_status === "approved" ? <><p className="mb-3 text-sm text-ink-700">Your dedicated salary account hasn&apos;t been created yet.</p><CreateAccountButton /></>
                : <p className="text-sm text-ink-700">Your dedicated salary account is created after you <Link href="/kyc" className="text-brand-500 underline">verify your identity</Link>.</p>}
            </div>
            <h2 className="mt-2 px-3 py-2">Wallets</h2>
            <ul className="flex flex-col gap-2">
              {wallets.map((w) => <li key={w.id}><Link href={`/destinations/wallets/${w.id}`} className={cx("flex items-center gap-3 rounded-xl p-3", walletTone(w.color).soft)}><WalletIcon w={w} /><span className="flex-1"><b className="block text-sm font-medium">{w.name}</b><span className="text-xs text-ink-700">{w.category}</span></span><span>{formatMoney(w.balance, me.currency)}</span><ChevronRight size={16} /></Link></li>)}
              {!wallets.length && <li className="rounded-xl bg-white p-4 text-sm text-ink-600">No wallets yet.</li>}
            </ul>
            <h2 className="mt-2 px-3 py-2">Here to help</h2>
            <div className="rounded-xl border border-ink-100 bg-white p-4 text-sm text-ink-700">Questions about your account? Our support team is available around the clock.<a href="mailto:support@paysplit.app" className="mt-3 block text-brand-500">Contact support →</a></div>
          </section>
        </div>
        <div className="flex flex-col gap-5 rounded-2xl bg-[#F6F7F9] p-3">
          <ProfileForm p={me} />
          <NotificationPrefs prefs={me.notif_prefs} />
          <section className="flex flex-col gap-2">
            <h2 className="px-2">Security & privacy</h2>
            <div className="flex flex-col divide-y divide-ink-100 rounded-xl border border-ink-100 bg-white">
              <div className="flex items-center justify-between p-4"><span><span className="block text-sm">Password</span><span className="text-xs text-ink-600">Change the password you sign in with</span></span><ButtonLink href="/settings/password" variant="outline" size="sm">Change password</ButtonLink></div>
              <div className="flex items-center justify-between p-4"><span><span className="block text-sm">Download my data</span><span className="text-xs text-ink-600">A JSON export of everything we store about you</span></span><ButtonLink href="/api/export/me" prefetch={false} variant="ghost" size="sm">Export</ButtonLink></div>
              <div className="flex items-center justify-between p-4"><span><span className="block text-sm">Account statement</span><span className="text-xs text-ink-600">All income and splits as CSV or PDF</span></span><div className="flex gap-2"><ButtonLink href="/api/export/statement" prefetch={false} variant="ghost" size="sm">CSV</ButtonLink><ButtonLink href="/api/export/statement?format=pdf" prefetch={false} variant="outline" size="sm">PDF</ButtonLink></div></div>
            </div>
          </section>
        </div>
      </div>
    </div>
    </>
  );
}
