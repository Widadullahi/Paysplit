import { Bell, ChevronRight, Share } from "lucide-react";
import { SetupChecklistButton } from "@/components/app/SetupChecklist";
import { AccountSetupCard } from "@/components/mobile/AccountSetup";
import { MCashFlow, MGauge } from "@/components/mobile/Home";
import { ArrowRight2, ArrowUp, NotificationBing } from "iconsax-reactjs";
import { EditPaydayButton } from "@/components/app/RuleForm";
import { nextRunDate } from "@/lib/core/cycle";
import { paymentsFor } from "@/lib/providers/payments";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { ActivityTable } from "@/components/app/ActivityTable";
import { CreateWalletButton, Masked, RunNowButton, SimulateSalaryButton } from "@/components/app/Actions";
import { CashFlowChart, PartitionRing } from "@/components/app/Charts";
import { WalletIcon, walletTone } from "@/components/app/WalletBits";
import { Alert, ButtonLink, cx } from "@/components/ui";
import { formatMoney } from "@/lib/core/money";
import { requireUser } from "@/lib/server/auth";
import { env } from "@/lib/server/env";
import { getActivity, getDashboard, getNotifications } from "@/lib/server/queries";

export const metadata = { title: "Dashboard" };

const greeting = (tz: string) => {
  const h = Number(new Intl.DateTimeFormat("en", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(new Date()));
  return h < 12 ? "Good Morning" : h < 17 ? "Good Afternoon" : "Good Evening";
};

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ filter?: string; q?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser();
  const [d, notes, activity, banks] = await Promise.all([
    getDashboard(me), getNotifications(me.id, 3),
    getActivity(me.id, { pageSize: 5, filter: sp.filter === "wallets" ? "wallet" : sp.filter === "beneficiaries" ? "beneficiary" : undefined, q: sp.q }),
    paymentsFor(me.country).listBanks().catch(() => []),
  ]);
  const ccy = me.currency;
  const pctOfSalary = d.base ? Math.round((d.allocated / d.base) * 100) : 0;
  const today = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: me.timezone }).formatToParts(new Date());
  const weekday = today.find((p) => p.type === "weekday")?.value;
  const kycOk = me.kyc_status === "approved";
  const steps = [
    { label: "Verify identity", done: kycOk },
    { label: "Salary info", done: !!me.monthly_salary_minor && !!me.employer },
    { label: "Savings wallet", done: d.wallets.length > 0 },
    { label: "Split rule", done: d.rules.length > 0 },
  ];
  const doneCount = steps.filter((x) => x.done).length;
  const checklist = {
    done: [steps[1].done, steps[2].done, d.bens.length > 0 || d.rules.length > 0, steps[3].done],
    income: { employer: me.employer ?? "", salary: me.monthly_salary_minor, payday: me.payday_day, cycle: me.pay_cycle_mode },
    wallets: d.wallets.map((w) => ({ id: w.id, label: `${w.name} (current bal: ${formatMoney(w.balance, ccy)})` })),
    beneficiaries: d.bens.map((b) => ({ id: b.id, label: `${b.name} · ${b.bank_name} ****${b.account_number.slice(-4)}` })),
    banks, currency: ccy, kycApproved: kycOk,
  };
  const nextDate = d.nextRun ?? nextRunDate(new Date(), me.timezone, me.payday_day);
  const hasIncome = d.flow.some((m) => m.inflow > 0) || d.main.main > 0;

  const unread = notes.filter((n) => !n.read_at).length;
  const flow6 = d.flow.slice(-6);
  const thisIn = flow6.at(-1)?.inflow ?? 0, lastIn = flow6.at(-2)?.inflow ?? 0;
  return (
    <>
    {/* phone: Figma Homepage 6291:8909 (with data) / 6699:10460 (new account) */}
    <div className="-mx-4 md:hidden">
      <section className="relative h-[313px] text-white" style={{ backgroundImage: "radial-gradient(121px 394px at 67% 112%, rgba(51,167,245,.23), rgba(51,167,245,.17) 45%, rgba(51,167,245,0)), radial-gradient(144px 409px at 13% 115%, rgba(51,167,245,.31), rgba(51,167,245,0)), linear-gradient(90deg, #000 0%, #121212 100%)" }}>
        <div className="mx-auto flex w-[358px] max-w-[calc(100%-32px)] items-center justify-between pt-3">
          {/* same order as the web header: logo left, bell + profile chip right */}
          <Link href="/dashboard" aria-label="PaySplit home"><Logo light /></Link>
          <div className="flex items-center gap-2">
            <Link href="/notifications" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} className="relative grid size-10 place-items-center rounded-xl bg-[#ffffff14]"><NotificationBing size={20} variant="Bold" color="#fff" />{unread > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-[#e5484d]" />}</Link>
            <Link href="/settings" className="flex h-10 items-center gap-2 rounded-xl bg-[#ffffff14] px-3 text-[14px] text-white">
              <span aria-hidden className="grid size-6 place-items-center rounded-full bg-[#33a7f5] text-[11px] font-semibold">{(me.first_name || "U").slice(0, 1).toUpperCase()}</span>
              <span className="max-w-24 truncate">{me.first_name || "Profile"}</span>
            </Link>
          </div>
        </div>
        <div className="mx-auto mt-10 w-[358px] max-w-[calc(100%-32px)]">
          {/* same type as the web hero greeting */}
          <h1 className="font-[family-name:var(--font-greet)] text-3xl sm:text-[40px]">{greeting(me.timezone)}, {me.first_name || "there"}!</h1>
          <p className="mt-2 text-white/80"><b className="font-semibold text-white">{weekday},</b> {today.filter((p) => p.type !== "weekday").map((p) => p.value).join("").replace(/^,\s*/, "")}</p>
        </div>
      </section>
      <div className="relative z-10 -mt-[69px] flex flex-col items-center gap-5 px-[14px]">
        <div className="flex w-full flex-col items-center gap-[11px]">
          <div className="flex w-[calc(100%+28px)] snap-x snap-mandatory gap-[15px] overflow-x-auto px-[26px] [scrollbar-width:none]" aria-label="Balances">
            <div className="flex w-[336px] max-w-[calc(100vw-54px)] shrink-0 snap-center flex-col gap-5 rounded-[16px] border border-[#d6edfd] bg-white px-3 py-4">
              <p className="text-[14px] text-[#171918]">Salary Account Balance</p>
              <div className="flex flex-col gap-3">
                <p className="font-[family-name:var(--font-greet)] text-[32px] font-bold leading-normal text-[#171918]"><Masked compact value={formatMoney(d.main.main, ccy)} /></p>
                <p className="flex items-center justify-between gap-2 whitespace-nowrap text-[12px]"><b className="truncate font-semibold text-[#555653]">{d.main.account ? `*****${d.main.account.account_number.slice(-4)} ${d.main.account.account_name}` : "Account opens after KYC"}</b><Link href="/settings/account" className="shrink-0 font-medium text-[#33a7f5] underline">View Account Details</Link></p>
              </div>
            </div>
            {[
              { t: "Total In Wallets", v: formatMoney(d.walletTotal, ccy), l: "Active Wallets", r: <span className="text-black">{d.wallets.filter((w) => w.target_minor).length} Target Pockets</span>, href: "/destinations" },
              { t: "Split Allocation", v: formatMoney(d.allocated, ccy), l: `${d.active.length} Splits Running`, r: d.base ? <span className="flex items-center gap-1 text-[#11b01e]"><ArrowUp size={15} color="#11b01e" />{pctOfSalary}% of Salary</span> : <span className="text-black">Set salary</span>, href: "/split-rules" },
              { t: "Next Split Run", v: nextDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }), l: "Fund Status", r: d.fundReady ? <span className="rounded-[20px] bg-[#eef5f0] px-[6px] py-1 text-[12px] font-medium leading-[1.4] text-[#589e67]">Available</span> : <span className="rounded-[20px] bg-[#f7eded] px-[6px] py-1 text-[12px] font-medium leading-[1.4] text-[#af4b4b]">Unavailable</span>, href: "/split-rules" },
            ].map((c) => (
              <Link key={c.t} href={c.href} className="flex w-[297px] max-w-[calc(100vw-80px)] shrink-0 snap-center flex-col gap-5 rounded-[16px] border border-[#d6edfd] px-[10px] py-4" style={{ backgroundImage: "linear-gradient(180deg, #eaf6ff 0%, rgba(234,246,255,0) 100%), linear-gradient(90deg,#fff,#fff)" }}>
                <p className="text-[14px] text-[#171918]">{c.t}</p>
                <div className="flex flex-col gap-3">
                  <p className="whitespace-nowrap font-[family-name:var(--font-greet)] text-[32px] font-bold leading-normal text-[#171918]">{c.v}</p>
                  <p className="flex items-center justify-between gap-2 whitespace-nowrap text-[14px]"><span className="text-[#555653]">{c.l}</span>{c.r}</p>
                </div>
              </Link>
            ))}
          </div>
          <div aria-hidden className="flex gap-[1.5px]"><i className="h-1 w-[30px] rounded-full bg-black" /><i className="h-1 w-3 rounded-full bg-[#0000001a]" /><i className="h-1 w-3 rounded-full bg-[#0000001a]" /><i className="h-1 w-3 rounded-full bg-[#0000001a]" /></div>
        </div>
        {doneCount < steps.length && <AccountSetupCard kycDone={kycOk} setupDone={steps.slice(1).every((x) => x.done)} />}
        <section className="flex w-full flex-col gap-3 overflow-hidden rounded-[16px] bg-white elev-1 px-3 py-4" aria-label="Salary Partition">
          <div className="flex items-center justify-between"><h2 className="text-[16px] text-[#171918]">Salary Partition</h2><Link href="/split-rules" className="flex items-center gap-[6px] text-[14px] font-medium text-[#33a7f5] underline">See Rules<ArrowRight2 size={18} color="#33a7f5" /></Link></div>
          <div className="flex flex-col gap-3 rounded-[16px] bg-[#F6F7F9] p-5">
            <MGauge wallets={d.toWallets} beneficiaries={d.toBens} remaining={d.base ? d.remaining : 0} base={d.base} currency={ccy} />
            <div className="flex justify-center gap-7">
              {[{ v: d.toWallets, l: "Wallets", c: "bg-[#33a7f5]", href: "/destinations" }, { v: d.toBens, l: "Beneficiaries", c: "bg-[#171918]", href: "/destinations?tab=beneficiaries" }].map((x) => (
                <Link key={x.l} href={x.href} className="flex min-w-0 flex-1 items-center gap-2">
                  <i aria-hidden className={cx("h-[38px] w-1 shrink-0 rounded-[2px]", x.c)} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1 whitespace-nowrap"><b className="truncate text-[18px] font-medium text-[#171918]">{formatMoney(x.v, ccy)}</b><span className="text-[12px] text-[#555653]">{x.l}</span></span>
                  <ArrowRight2 size={16} color="#171918" />
                </Link>
              ))}
            </div>
          </div>
        </section>
        <section className="w-full overflow-hidden rounded-[16px] bg-white elev-1 px-3 py-6" aria-label="Salary Allocation and Split Cash Flow">
          {hasIncome ? (
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-3">
                  <h2 className="text-[14px] text-[#171918]">Salary Allocation &amp; Split Cash Flow</h2>
                  <p className="flex items-center gap-[6px] whitespace-nowrap"><span className="text-[24px] font-medium text-[#171918]">{formatMoney(thisIn, ccy)}</span>{lastIn > 0 && <span className="flex gap-[6px] text-[12px]"><span className={thisIn >= lastIn ? "text-[#11b01e]" : "text-[#c65948]"}>{thisIn >= lastIn ? "+" : ""}{Math.round(((thisIn - lastIn) / lastIn) * 100)}%</span><span className="text-[#555653]">from last month</span></span>}</p>
                  <p className="flex gap-[18px] text-[12px] text-[#171918]"><span className="flex items-center gap-1"><i className="size-[7px] rounded-full bg-[#33a7f5]" />Wallets</span><span className="flex items-center gap-1"><i className="size-[7px] rounded-full bg-[#171918]" />Recipient/Beneficiaries</span></p>
                </div>
                <span className="w-fit rounded-[10px] border border-[#e4e4e4] bg-[#faf9f6] p-2 text-[14px] text-[#171918]">{flow6[0]?.label} - {flow6.at(-1)?.label}</span>
              </div>
              <MCashFlow data={flow6} currency={ccy} />
            </div>
          ) : (
            <div className="flex flex-col gap-20">
              <h2 className="text-[14px] text-[#171918]">Salary Allocation &amp; Split Cash Flow</h2>
              <div className="flex flex-col items-center gap-5 pb-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/figma/empty-list.svg" width={103} height={66} alt="" />
                <p className="text-[22px] font-semibold leading-[1.2] text-[#e4e4e4]">No Information Yet</p>
              </div>
            </div>
          )}
        </section>
        <div className="flex w-full flex-wrap gap-2 pb-2" aria-label="Split actions">
          <RunNowButton disabled={!kycOk || d.main.heldCount === 0} reason={!kycOk ? "Complete KYC first" : "No new income to split"} compact />
          {env.sandboxTools && <SimulateSalaryButton defaultAmount={me.monthly_salary_minor || undefined} />}
        </div>
      </div>
    </div>
    <div className="-mx-4 max-md:hidden md:-mx-9">
      {/* hero */}
      <section className="relative overflow-hidden bg-[linear-gradient(115deg,#0b0b0b_0%,#111_45%,#0F324A_100%)] px-4 pb-6 pt-10 text-white sm:px-9 sm:pt-24">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="font-[family-name:var(--font-greet)] text-3xl sm:text-[40px]">{greeting(me.timezone)}, {me.first_name || "there"}!</h1>
            <p className="mt-2 text-white/80"><b className="font-semibold text-white">{weekday},</b> {today.filter((p) => p.type !== "weekday").map((p) => p.value).join("").replace(/^,\s*/, "")}</p>
          </div>
          {notes[0] && (
            <Link href="/notifications" className="hidden w-80 rounded-2xl border border-white/10 bg-gradient-to-b from-brand-850/80 to-black/60 p-5 backdrop-blur lg:block">
              <span className="flex items-center justify-between text-sm"><span className="flex items-center gap-2"><Bell size={14} />Notification</span><span className="flex items-center text-brand-400">View <ChevronRight size={14} /></span></span>
              <p className="mt-4 text-lg leading-snug">{notes[0].title}</p><p className="mt-1 line-clamp-2 text-sm text-white/70">{notes[0].body}</p>
            </Link>
          )}
          <div className="grid w-full grid-cols-2 items-start gap-3 sm:flex sm:w-auto sm:flex-wrap">
            {doneCount < steps.length && <SetupChecklistButton {...checklist} className="w-full whitespace-nowrap !px-3 sm:w-auto sm:!px-6" />}
            <ButtonLink href="/api/export/statement" prefetch={false} variant="dark" size="lg" className="w-full whitespace-nowrap !px-3 sm:w-auto sm:!px-6">Export <Share size={16} /></ButtonLink>
            <RunNowButton disabled={!kycOk || d.main.heldCount === 0} reason={!kycOk ? "Complete KYC first" : "No new income to split"} />
            <CreateWalletButton />
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1440px] px-4 sm:px-9">
        <div className="mt-5 flex flex-col gap-3">
          {doneCount < steps.length && (
            <section aria-label="Complete onboarding" className="flex flex-col items-stretch justify-between gap-4 sm:flex-row sm:items-center rounded-[20px] border border-brand-150 bg-[linear-gradient(90deg,#F3FAFF_0%,#fff_100%)] px-5 py-4">
              <div className="min-w-0 flex-1">
                <p className="font-[family-name:var(--font-display)] font-semibold text-ink-850">Complete Onboarding · {doneCount} of {steps.length} done</p>
                <p className="mt-0.5 text-sm text-ink-700">{me.kyc_status === "rejected" ? "We couldn't verify your identity. Try again to start moving money." : me.kyc_status === "in_review" ? "Your identity check is in progress. Finish the selfie step to start moving money." : "Prepare your account for salary deposits and splits."}</p>
                <div className="mt-3 flex max-w-md gap-1.5" role="img" aria-label={`${doneCount} of ${steps.length} onboarding steps done`}>
                  {steps.map((x) => <span key={x.label} title={x.label} className={cx("h-1.5 flex-1 rounded-full", x.done ? "bg-brand-500" : "bg-ink-100")} />)}
                </div>
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-600">{steps.map((x) => <li key={x.label} className={cx(x.done && "text-ink-850")}>{x.done ? "✓" : "○"} {x.label}</li>)}</ul>
              </div>
              {steps.slice(1).every((x) => x.done)
                ? <ButtonLink href="/kyc" size="lg" className="w-full sm:w-auto">{me.kyc_status === "rejected" ? "Try KYC again" : "Complete KYC"}</ButtonLink>
                : <SetupChecklistButton {...checklist} variant="primary" label="Complete Onboarding" className="w-full sm:w-auto" />}
            </section>
          )}
          {d.main.heldCount > 0 && kycOk && <Alert tone="info">{formatMoney(d.main.heldMinor, ccy)} is waiting to be split{me.pay_cycle_mode === "fixed_day" ? ` on day ${me.payday_day}` : ""}.</Alert>}
        </div>

        {/* stats */}
        <section aria-label="Balances" className="mt-6 grid gap-4 lg:grid-cols-[1.35fr_1fr_1fr_1fr]">
          <div className="flex flex-col justify-center py-4">
            <p className="text-ink-850">Salary Account Balance</p>
            <p className="mt-3 text-4xl font-medium sm:text-5xl"><Masked value={formatMoney(d.main.main, ccy)} /></p>
            <p className="mt-3 text-sm text-ink-700">
              {d.main.account ? <>{"*****" + d.main.account.account_number.slice(-4)} {d.main.account.account_name} · {d.main.account.bank_name} </> : "No collection account yet "}
              <Link href="/settings#account" className="text-brand-500 underline">View Account Details</Link>
            </p>
            {env.sandboxTools && <div className="mt-3"><SimulateSalaryButton defaultAmount={me.monthly_salary_minor || undefined} /></div>}
          </div>
          <StatCard href="/split-rules" title="Split Allocation" value={formatMoney(d.allocated, ccy)} left={`${d.active.length} Split running`} right={d.base ? <span className="text-success">↑ {pctOfSalary}% of Salary</span> : <span className="text-ink-600">Set salary</span>} sub={hasIncome ? undefined : "Planned per month"} />
          <StatCard href="/destinations" title="Total in Wallets" value={formatMoney(d.walletTotal, ccy)} left="Active wallets" right={`${d.wallets.filter((w) => w.target_minor).length} Target wallets`} />
          <div className="card-glow flex flex-col rounded-[20px] p-5">
            <span className="flex items-center justify-between gap-2 text-ink-850">Expected Next Split Run<EditPaydayButton payday={me.payday_day} cycle={me.pay_cycle_mode} className="!h-8 shrink-0 whitespace-nowrap !px-2 text-xs" /></span>
            <span className="mt-6 whitespace-nowrap text-[26px] font-medium">{nextDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}</span>
            <span className="mt-2 flex items-center justify-between text-sm text-ink-700"><span>Fund Status:</span>
              {hasIncome
                ? <span className={cx("rounded-full px-2 py-0.5 text-xs", d.fundReady ? "bg-[#E8F8EC] text-[#1F8A3A]" : "bg-[#FFF4E8] text-[#B54708]")}>{d.fundReady ? "Available" : "Short of planned splits"}</span>
                : <span className="rounded-full border border-ink-150 bg-white px-2 py-0.5 text-xs text-ink-700">Waiting for first salary</span>}
            </span>
          </div>
        </section>

        {/* chart + partition */}
        <section className="mt-4 grid gap-4 rounded-[20px] bg-white elev-1 p-4 lg:grid-cols-[1fr_420px] lg:p-5">
          <div className="p-2">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-ink-850">Salary Allocation & Split Cash Flow</h2>
                <p className="mt-3 text-3xl font-medium">{formatMoney(d.flow.at(-1)?.inflow ?? 0, ccy)} <span className="text-sm font-normal text-ink-700">received this month</span></p>
              </div>
              <div className="flex items-center gap-5 text-sm"><span className="flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-brand-500" />Income</span><span className="flex items-center gap-2"><i className="h-2 w-2 rounded-full bg-black" />Split out</span><Link href="/analytics" className="text-brand-500">Analytics →</Link></div>
            </div>
            <div className="mt-4"><CashFlowChart data={d.flow} currency={ccy} /></div>
          </div>
          <div className="flex flex-col rounded-2xl bg-[#F6F7F9] p-2">
            <div className="flex items-center justify-between px-3 py-2"><h2 className="text-lg">Salary Partition</h2><Link href="/split-rules" className="flex items-center text-brand-500">See rules <ChevronRight size={16} /></Link></div>
            <div className="flex flex-1 flex-col justify-between rounded-xl border border-ink-100 bg-white p-4">
              {d.base ? <PartitionRing remaining={d.remaining} base={d.base} currency={ccy} /> : <p className="py-16 text-center text-sm text-ink-600">Add your monthly salary in <Link href="/settings" className="text-brand-500 underline">settings</Link> to see your partition.</p>}
              <div className="mt-4 grid grid-cols-2 gap-4">
                <Link href="/destinations" className="flex items-center justify-between border-l-4 border-brand-500 pl-3"><span><b className="block text-lg font-medium">{formatMoney(d.toWallets, ccy)}</b><span className="text-xs text-ink-700">Wallets</span></span><ChevronRight size={18} /></Link>
                <Link href="/destinations?tab=beneficiaries" className="flex items-center justify-between border-l-4 border-black pl-3"><span><b className="block text-lg font-medium">{formatMoney(d.toBens, ccy)}</b><span className="text-xs text-ink-700">Beneficiaries</span></span><ChevronRight size={18} /></Link>
              </div>
            </div>
          </div>
        </section>

        {/* activity + wallets */}
        <section className="mt-4 grid gap-4 lg:grid-cols-[1fr_420px]">
          <ActivityTable title="Recent Activity & Splits" rows={activity.rows} total={activity.total} page={1} pageSize={5} basePath="/dashboard" params={{ filter: sp.filter, q: sp.q }} showRef={false} currency={ccy}
            tabs={[{ key: "all", label: "All Transactions" }, { key: "wallets", label: "Wallets" }, { key: "beneficiaries", label: "Beneficiaries" }]}
            footer={<Link href="/transactions" className="flex items-center text-brand-500">View Full Ledger <ChevronRight size={16} /></Link>} />
          <section className="rounded-2xl bg-[#F6F7F9] p-2">
            <div className="flex items-center justify-between px-3 py-2"><h2 className="text-lg">Wallets</h2><Link href="/destinations" aria-label="All wallets"><ChevronRight size={18} /></Link></div>
            <ul className="flex flex-col gap-2">
              {d.wallets.length === 0 && <li className="rounded-xl bg-white p-6 text-center text-sm text-ink-600">No wallets yet. Create one to start saving automatically.</li>}
              {d.wallets.slice(0, 4).map((w) => (
                <li key={w.id}><Link href={`/destinations/wallets/${w.id}`} className={cx("flex items-center gap-3 rounded-xl p-3", walletTone(w.color).soft)}>
                  <WalletIcon w={w} /><span className="flex-1"><b className="block font-medium">{w.name}</b><span className="text-sm text-ink-700">{w.category}</span></span>
                  <span className="text-lg font-medium">{formatMoney(w.balance, ccy)}</span></Link></li>
              ))}
            </ul>
          </section>
        </section>
      </div>
    </div>
    </>
  );
}

function StatCard({ href, title, value, left, right, sub }: { href: string; title: string; value: string; left: React.ReactNode; right: React.ReactNode; sub?: string }) {
  return (
    <Link href={href} className="card-glow flex flex-col rounded-[20px] p-5 transition-shadow hover:shadow-md">
      <span className="flex items-center justify-between text-ink-850">{title}<ChevronRight size={18} /></span>
      <span className="mt-6 text-3xl font-medium">{value}</span>{sub && <span className="text-xs text-ink-600">{sub}</span>}
      <span className="mt-2 flex items-center justify-between text-sm text-ink-700"><span>{left}</span><span>{right}</span></span>
    </Link>
  );
}
