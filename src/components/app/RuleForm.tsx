"use client";
import { Calculator, CalendarDays, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react";
import { Add, ArrowDown2, ArrowRight2, People, Wallet } from "iconsax-reactjs";
import { KebabMenu } from "@/components/mobile/Menus";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { activateRule, deleteRule, savePayday, saveRule, toggleRule } from "@/app/actions/app";
import { Alert, Button, ButtonRow, cx, Field, Input, Select } from "@/components/ui";
import { formatBps, formatMoney, percentOf } from "@/lib/core/money";
import { FormMessage, SubmitButton } from "@/components/ui/FormStatus";
import { Modal } from "@/components/ui/Modal";
import { SuccessSheet } from "@/components/ui/SuccessSheet";

export type DestOpt = { id: string; label: string; name?: string; sub?: string; color?: string; existingRuleId?: string; existingRuleName?: string };
const DOT: Record<string, string> = { green: "#11b01e", orange: "#fc4f24", purple: "#8a38f5", blue: "#33a7f5", pink: "#e5307c", red: "#b3141b" };
export type RuleRow = { id: string; name: string; priority: number; dest_type: "wallet" | "beneficiary"; wallet_id: string | null; beneficiary_id: string | null; method: "fixed" | "percent"; value: number; active: boolean; draft?: boolean };
export type Preset = { destType: "wallet" | "beneficiary"; destId: string };

export function RuleForm({ rule, wallets, beneficiaries, onDone, nextPriority = 1, currency = "NGN", preset, kycApproved = false }: { rule?: RuleRow; wallets: DestOpt[]; beneficiaries: DestOpt[]; onDone: () => void; nextPriority?: number; currency?: "NGN" | "USD"; preset?: Preset; kycApproved?: boolean }) {
  const sym = currency === "USD" ? "$" : "₦";
  const [state, action] = useActionState(saveRule, undefined);
  const [dest, setDest] = useState<"wallet" | "beneficiary">(rule?.dest_type ?? preset?.destType ?? (wallets.length ? "wallet" : "beneficiary"));
  const [method, setMethod] = useState<"fixed" | "percent">(rule?.method ?? "fixed");
  const router = useRouter();
  useEffect(() => { if (state?.ok) { const t = setTimeout(() => { onDone(); router.refresh(); }, 500); return () => clearTimeout(t); } }, [state, onDone, router]);
  const opts = dest === "wallet" ? wallets : beneficiaries;
  const initial = (d: "wallet" | "beneficiary") => {
    const list = d === "wallet" ? wallets : beneficiaries;
    const avail = list.filter((o) => !o.existingRuleId || o.existingRuleId === rule?.id);
    return (d === "wallet" ? rule?.wallet_id : rule?.beneficiary_id) ?? (preset?.destType === d ? preset.destId : avail.length === 1 ? avail[0].id : "");
  };
  const [destId, setDestId] = useState(() => initial(dest));
  const [pick, setPick] = useState(false);
  const chosen = opts.find((o) => o.id === destId);
  const conflictingRule = chosen?.existingRuleId && chosen.existingRuleId !== rule?.id ? { id: chosen.existingRuleId, name: chosen.existingRuleName ?? "Existing rule" } : undefined;
  const switchDest = (d: "wallet" | "beneficiary") => { setDest(d); setDestId(initial(d)); };
  const priorities = Array.from({ length: 10 }, (_, i) => i + 1).concat(rule && rule.priority > 10 ? [rule.priority] : []);
  return (
    <form action={action} className="flex flex-col gap-5">
      <FormMessage state={state} />
      <input type="hidden" name="id" value={rule?.id ?? ""} />
      <input type="hidden" name="destType" value={dest} /><input type="hidden" name="method" value={method} />
      <div className="grid gap-4 sm:grid-cols-[1.2fr_1fr]">
        <Field label="Rule Name *" htmlFor="r-name"><Input id="r-name" name="name" required defaultValue={rule?.name} placeholder="e.g Emergency Buffer" /></Field>
        <Field label="Priority (1–10)" htmlFor="r-pri" hint="1 runs first, 10 runs last"><Select id="r-pri" name="priority" defaultValue={rule?.priority ?? Math.min(10, Math.max(1, nextPriority))}>{priorities.map((p) => <option key={p} value={p}>{p === 1 ? "1 (Highest)" : p === 10 ? "10 (Lowest)" : p}</option>)}</Select></Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink-850">Destination Type *</legend>
        <div className="grid gap-3 sm:grid-cols-2 max-md:gap-4">
          {([["wallet", "Move to Wallet", "Internal budget, savings account.", Wallet], ["beneficiary", "Send to Beneficiary", "External bank payout", People]] as const).map(([v, t, s, I]) => (
            <label key={v} className={cx("flex cursor-pointer items-center gap-3 rounded-xl border p-3 max-md:items-start max-md:gap-5 max-md:rounded-[14px]", dest === v ? "border-black bg-[#ffffff80]" : "border-ink-100 max-md:border-[#eaeaea]")}>
              <span className="flex min-w-0 flex-1 items-start gap-2">
                <span className="grid size-[42px] shrink-0 place-items-center rounded-[12px] bg-[#f3f3f3]"><I size={24} color="#292D32" variant="Bold" /></span>
                <span className="min-w-0 flex-1 font-[family-name:var(--font-display)] text-[14px]"><b className="block truncate font-medium leading-[1.55] text-[#131316]">{t}</b><span className="block leading-[1.4] text-[#888]">{s}</span></span>
              </span>
              <input type="radio" name="_dest" checked={dest === v} onChange={() => switchDest(v)} className="peer sr-only" />
              <span aria-hidden className={cx("grid size-6 shrink-0 place-items-center rounded-full border-[1.5px] peer-focus-visible:ring-2 peer-focus-visible:ring-brand-300", dest === v ? "border-black" : "border-[#e5e7ea]")}>{dest === v && <i className="size-3 rounded-full bg-black" />}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <input type="hidden" name="destId" value={destId} />
      <Field label={dest === "wallet" ? "Select Wallet *" : "Select Beneficiary *"} htmlFor="r-dest">
        {opts.length ? (
          <>
            <Select id="r-dest" value={destId} onChange={(e) => setDestId(e.target.value)} required className="max-md:hidden">
              <option value="" disabled>Choose…</option>{opts.map((o) => {
                const taken = !!o.existingRuleId && o.existingRuleId !== rule?.id;
                return <option key={o.id} value={o.id} disabled={taken}>{o.label}{taken ? " (already has rule)" : ""}</option>;
              })}
            </Select>
            {/* phone: Figma Choose Wallet 6579:12396 / Choose Beneficiary 6579:12145 */}
            <button type="button" onClick={() => setPick(true)} className="ps-select flex h-[50px] w-full items-center rounded-[12px] border border-[#ededed] bg-white bg-no-repeat px-[14px] text-left text-[16px] md:hidden">
              <span className={cx("truncate pr-8", !chosen && "text-[#0f324a]")}>{chosen ? (chosen.name ?? chosen.label) : "Select"}</span>
            </button>
            <Modal open={pick} onClose={() => setPick(false)} title={dest === "wallet" ? "Choose Wallet" : "Choose Beneficiary"} subtitle={`Select the ${dest === "wallet" ? "wallet" : "beneficiary"} you want to add to the split rule`}>
              <ul className="flex flex-col gap-3">
                {opts.map((o) => {
                  const taken = !!o.existingRuleId && o.existingRuleId !== rule?.id;
                  return (
                    <li key={o.id}>
                      <button type="button" disabled={taken} onClick={() => { setDestId(o.id); setPick(false); }} className={cx("flex w-full items-center justify-between gap-2 rounded-[12px] border bg-white px-[10px] py-4 text-left disabled:opacity-50", destId === o.id ? "border-[#33a7f5]" : "border-transparent")}>
                        <span className="flex min-w-0 items-center gap-2">
                          {dest === "wallet"
                            ? <i aria-hidden className="size-7 shrink-0 rounded-full" style={{ background: DOT[o.color ?? ""] ?? "#33a7f5" }} />
                            : <i aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-[#ebf6fe] text-[12px] font-medium not-italic text-[#33a7f5]">{(o.name ?? o.label).slice(0, 1).toUpperCase()}</i>}
                          <span className="flex min-w-0 flex-col gap-1"><span className="truncate text-[14px] font-medium text-[#171918]">{o.name ?? o.label}</span><span className="truncate text-[12px] text-[#9e9e9e]">{taken ? `Rule already configured (${o.existingRuleName})` : o.sub}</span></span>
                        </span>
                        <ArrowRight2 size={18} color="#e5e5e5" className="shrink-0" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Modal>
            {conflictingRule && (
              <div className="mt-2">
                <Alert tone="warning">
                  This destination already has a rule (&ldquo;{conflictingRule.name}&rdquo;). Only one split rule is allowed per destination —{" "}
                  <a href={`/split-rules/${conflictingRule.id}`} className="font-medium underline">reconfigure it instead</a>.
                </Alert>
              </div>
            )}
          </>
        ) : <Alert tone="warning">You have no {dest === "wallet" ? "wallets" : "beneficiaries"} yet. Add one under Destination first.</Alert>}
      </Field>
      <div>
        <p className="mb-2 text-sm font-medium text-ink-850 max-md:leading-5 max-md:text-[#344054]" id="m-label">Allocation Method &amp; Value *</p>
        <div role="radiogroup" aria-labelledby="m-label" className="mb-3 inline-flex rounded-xl bg-ink-50 p-1 text-sm max-md:hidden">
          {([["fixed", `Fixed Amount (${sym})`], ["percent", "Percentage (%)"]] as const).map(([v, l]) => (
            <button key={v} type="button" role="radio" aria-checked={method === v} onClick={() => setMethod(v)} className={cx("rounded-lg px-3 py-1.5", method === v ? "bg-ink-150 font-medium" : "text-ink-600")}>{l}</button>
          ))}
        </div>
        {/* phone: Figma 6501:15929, one field with a Fixed/% picker on the left */}
        <div className="max-md:flex max-md:h-[50px] max-md:items-center max-md:overflow-hidden max-md:rounded-[12px] max-md:border max-md:border-[#ededed] max-md:bg-white">
          <label className="relative flex h-full shrink-0 items-center border-r border-[#d0d5dd] md:hidden">
            <span className="sr-only">Allocation method</span>
            <select value={method} onChange={(e) => setMethod(e.target.value as "fixed" | "percent")} className="h-full w-[91px] appearance-none bg-transparent pl-3 pr-8 text-[16px] text-[#667085] outline-none">
              <option value="fixed">Fixed</option><option value="percent">%</option>
            </select>
            <ArrowDown2 size={20} color="#667085" className="pointer-events-none absolute right-3" />
          </label>
          <label htmlFor="r-val" className="sr-only">Value</label>
          <Input id="r-val" name="value" required inputMode="decimal" key={method} className="max-md:!h-full max-md:!border-0 max-md:!bg-transparent max-md:!pl-2 max-md:focus:!ring-0"
            defaultValue={rule && rule.method === method ? String(method === "fixed" ? rule.value / 100 : rule.value / 100) : ""} placeholder={method === "fixed" ? (currency === "USD" ? "amount in dollars" : "amount in naira") : "percent of salary, e.g 10"} />
        </div>
      </div>
      {rule ? <SubmitButton size="lg" className="w-full" disabled={!opts.length || !!conflictingRule}>Save changes</SubmitButton> : (
        <>
          <p className={cx("-mt-2 text-xs text-ink-600", kycApproved && "max-md:hidden")}>{kycApproved ? "Create the rule to start splitting from your next pay-in, or save it as a draft and activate it later." : "You can save this as a draft now. Creating an active rule unlocks once your identity is verified."}</p>
          <ButtonRow className="mt-0">
            <SubmitButton variant="ghost" size="lg" disabled={!opts.length || !!conflictingRule}>Save Draft</SubmitButton>
            <SubmitButton size="lg" name="then" value="activate" disabled={!opts.length || !kycApproved || !!conflictingRule} title={kycApproved ? undefined : "Complete KYC to activate rules"}>Create Rule</SubmitButton>
          </ButtonRow>
        </>
      )}
    </form>
  );
}

export function AddRuleButton({ phone, ...p }: { wallets: DestOpt[]; beneficiaries: DestOpt[]; nextPriority: number; currency?: "NGN" | "USD"; preset?: Preset; kycApproved?: boolean; phone?: boolean }) {
  // Opened automatically after "Save & Create Rule" on a wallet or beneficiary form (?newRule=wallet:<id>).
  // Phone and desktop layouts each render this button; only the visible one opens for a preset.
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const router = useRouter();
  useEffect(() => { if (p.preset && anchor.current?.offsetParent) setOpen(true); }, [p.preset]);
  const close = () => { setOpen(false); if (p.preset) router.replace("/split-rules"); };
  return (
    <>
      <span ref={anchor} aria-hidden />
      {phone
        ? <button type="button" onClick={() => setOpen(true)} className="flex h-[38px] shrink-0 items-center gap-2 rounded-[12px] bg-[#33a7f5] px-2 text-[14px] leading-[1.3] text-white"><Add size={16} color="#fff" />Add New Rule</button>
        : <Button size="lg" onClick={() => setOpen(true)}><Plus size={18} />Add New Rule</Button>}
      <Modal open={open} onClose={close} title="Create Split Rule" subtitle="Configure automatic distribution of incoming funds." width="max-w-[680px]">
        <RuleForm {...p} onDone={() => { close(); setDone(true); }} />
      </Modal>
      {/* Figma 6565:10085 */}
      <SuccessSheet open={done} onClose={() => setDone(false)} title="Split Rule Created" body="Your split rule has been created successfully!" />
    </>
  );
}

export type PreviewRule = { id: string; name: string; dest: string; priority: number; method: "fixed" | "percent"; value: number; active: boolean; draft: boolean };

/** "Preview split": what active and draft rules would take from a sample salary, in priority order, never more than is left. */
export function PreviewSplitButton({ rules, currency = "NGN", baseline }: { rules: PreviewRule[]; currency?: "NGN" | "USD"; baseline: number }) {
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState(baseline ? String(baseline / 100) : "");
  const sample = Math.max(0, Math.round(Number(raw.replace(/[^\d.]/g, "")) * 100) || 0);
  const live = rules.filter((r) => r.active || r.draft).sort((a, b) => a.priority - b.priority);
  const rows = live.reduce<{ r: PreviewRule; amt: number; want: number; available: number; skipped: boolean }[]>((acc, r) => {
    const left = sample - acc.reduce((t, x) => t + x.amt, 0);
    const want = r.method === "fixed" ? r.value : percentOf(sample, r.value);
    const fits = want > 0 && want <= left;
    return [...acc, { r, amt: fits ? want : 0, want, available: left, skipped: !fits }];
  }, []);
  const total = rows.reduce((t, x) => t + x.amt, 0);
  const left = sample - total;
  const sym = currency === "USD" ? "$" : "₦";
  return (
    <>
      <Button variant="ghost" size="lg" onClick={() => setOpen(true)}><Calculator size={18} />Preview split</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Preview split" subtitle="See how active and draft rules would allocate a sample salary.">
        <div className="flex flex-col gap-5">
          <Field label={`Sample salary amount (${sym})`} htmlFor="pv"><Input id="pv" inputMode="decimal" value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={currency === "USD" ? "5000" : "500000"} /></Field>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink-850">Estimated split</h3>
            <div className="grid grid-cols-3 gap-2">
              {[["Sample salary", sample], ["Total allocation", total], ["Remaining salary", left]].map(([l, v]) => (
                <div key={l as string} className="rounded-xl bg-brand-50 p-3"><p className="text-xs text-ink-700">{l}</p><p className="mt-0.5 font-semibold">{formatMoney(v as number, currency)}</p></div>
              ))}
            </div>
            <ul className="mt-3 flex max-h-64 flex-col gap-2 overflow-y-auto">
              {rows.length === 0 && <li className="rounded-xl border border-ink-100 p-4 text-center text-sm text-ink-600">No rules yet. Create one to preview it here.</li>}
              {rows.map(({ r, amt, want, available, skipped }) => (
                <li key={r.id} className="flex items-start justify-between gap-3 rounded-xl border border-ink-100 p-3 text-sm">
                  <span><b className="block font-semibold">{r.name} {r.draft && <span className="ml-1 rounded bg-ink-50 px-1.5 py-0.5 text-[11px] font-medium text-ink-700">Draft</span>}</b>
                    <span className="text-ink-600">{r.dest} · Priority {r.priority} · {r.method === "fixed" ? "fixed" : formatBps(r.value)}</span>
                    {skipped && <span className="block text-xs text-[#B54708]">Skipped — Insufficient Funds (requested {formatMoney(want, currency)}, available {formatMoney(available, currency)})</span>}</span>
                  <b className="whitespace-nowrap font-semibold">{formatMoney(amt, currency)}</b>
                </li>
              ))}
            </ul>
          </div>
          <Button size="lg" className="w-full" onClick={() => setOpen(false)}>Done</Button>
        </div>
      </Modal>
    </>
  );
}

const ordinal = (n: number) => n + (["th", "st", "nd", "rd"][((n % 100) - 20) % 10] || ["th", "st", "nd", "rd"][n % 100] || "th");

/** "Edit payday": the day of month salary usually lands, and whether to split on arrival or on that day. */
export function EditPaydayButton({ payday, cycle, className }: { payday: number; cycle: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(savePayday, undefined);
  const router = useRouter();
  useEffect(() => { if (state?.ok) { const t = setTimeout(() => { setOpen(false); router.refresh(); }, 400); return () => clearTimeout(t); } }, [state, router]);
  return (
    <>
      <Button variant="ghost" size="sm" className={className} onClick={() => setOpen(true)}><CalendarDays size={16} />Edit payday</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Edit payday" subtitle="We use this to estimate your next split.">
        <form action={action} className="flex flex-col gap-4">
          <FormMessage state={state} />
          <Field label="Salary usually arrives on" htmlFor="pd-day" hint="Shorter months use their last calendar day."><Select id="pd-day" name="payday" defaultValue={payday}>{Array.from({ length: 31 }, (_, i) => <option key={i + 1} value={i + 1}>{ordinal(i + 1)} of the month</option>)}</Select></Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">When should we split?</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {[["each_payin", "As soon as salary arrives"], ["fixed_day", "On my payday"]].map(([v, t]) => (
                <label key={v} className="flex cursor-pointer items-center gap-3 rounded-[12px] border border-[#D0D5DD] p-3 text-sm has-[:checked]:border-ink-850"><input type="radio" name="cycle" value={v} defaultChecked={cycle === v} className="accent-black" />{t}</label>
              ))}
            </div>
          </fieldset>
          <ButtonRow><Button type="button" variant="ghost" size="lg" onClick={() => setOpen(false)}>Cancel</Button><SubmitButton size="lg">Save payday</SubmitButton></ButtonRow>
        </form>
      </Modal>
    </>
  );
}

export function RuleActions({ rule, wallets, beneficiaries, currency, destLabel = "", kycApproved = true, deletedHref, kebab }: { rule: RuleRow; wallets: DestOpt[]; beneficiaries: DestOpt[]; currency?: "NGN" | "USD"; destLabel?: string; kycApproved?: boolean; deletedHref?: string; kebab?: boolean }) {
  const [edit, setEdit] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [activate, setActivate] = useState(false);
  const [msg, setMsg] = useState<string>();
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<{ error?: string; ok?: string } | undefined>, after?: () => void) => start(async () => { const r = await fn(); setMsg(r?.error); if (!r?.error) after?.(); router.refresh(); });
  return (
    <div className="flex items-center justify-end gap-1">
      {msg && !activate && <span role="alert" className="mr-2 max-w-48 text-xs text-danger">{msg}</span>}
      {kebab ? (
        /* phone: Figma Actions 6579:12516 (Edit, Pause, Delete) */
        <KebabMenu label={`${rule.name} actions`} items={[
          { label: "Edit", onClick: () => setEdit(true) },
          rule.draft ? { label: "Activate", onClick: () => { setMsg(undefined); setActivate(true); } } : { label: rule.active ? "Pause" : "Resume", onClick: () => run(() => toggleRule(rule.id, !rule.active)) },
          { label: "Delete", danger: true, onClick: () => setConfirm(true) },
        ]} />
      ) : <>
      {rule.draft
        ? <button onClick={() => { setMsg(undefined); setActivate(true); }} className="mr-1 rounded-lg px-2 py-1 text-sm font-medium text-brand-500 hover:bg-brand-50">Activate</button>
        : <button disabled={pending} onClick={() => run(() => toggleRule(rule.id, !rule.active))} aria-label={rule.active ? `Pause ${rule.name}` : `Resume ${rule.name}`} className="rounded-lg p-1.5 hover:bg-ink-100">{rule.active ? <Pause size={18} /> : <Play size={18} />}</button>}
      <button onClick={() => setEdit(true)} aria-label={`Edit ${rule.name}`} className="rounded-lg p-1.5 hover:bg-ink-100"><Pencil size={18} /></button>
      <button onClick={() => setConfirm(true)} aria-label={`Delete ${rule.name}`} className="rounded-lg p-1.5 text-danger hover:bg-[#FFEBEB]"><Trash2 size={18} /></button>
      </>}
      <Modal open={edit} onClose={() => setEdit(false)} title="Edit Split Rule" subtitle="Changes apply from the next split run" width="max-w-[680px]">
        <RuleForm rule={rule} wallets={wallets} beneficiaries={beneficiaries} currency={currency} onDone={() => setEdit(false)} />
      </Modal>
      <Modal open={activate} onClose={() => setActivate(false)} title="Activate split rule" subtitle="Review how this rule allocates your salary.">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
          {[["Rule name", rule.name], ["Destination", destLabel], ["Method", rule.method === "fixed" ? "Fixed amount" : "Percentage of salary"], ["Allocation", rule.method === "fixed" ? formatMoney(rule.value, currency) : formatBps(rule.value)], ["Priority", String(rule.priority)]].map(([k, v]) => (
            <div key={k}><dt className="text-ink-600">{k}</dt><dd className="font-medium text-ink-850">{v}</dd></div>
          ))}
        </dl>
        <p className="mt-4 text-sm text-ink-700">Once active, this rule runs on every split from your next pay-in.</p>
        {!kycApproved && <p role="alert" className="mt-2 text-sm text-danger">Complete identity and liveness checks before activating a split rule. <a href="/kyc" className="font-medium underline">Complete KYC</a></p>}
        {msg && <p role="alert" className="mt-2 text-sm text-danger">{msg}</p>}
        <ButtonRow className="mt-6"><Button variant="ghost" size="lg" onClick={() => setActivate(false)}>Cancel</Button><Button size="lg" disabled={pending || !kycApproved} onClick={() => run(() => activateRule(rule.id), () => setActivate(false))}>{pending ? "Activating…" : "Activate rule"}</Button></ButtonRow>
      </Modal>
      <Modal open={confirm} onClose={() => setConfirm(false)} title="Delete this rule?" subtitle={`"${rule.name}" will stop running. Past transfers stay in your history.`}>
        <ButtonRow><Button variant="ghost" size="lg" onClick={() => setConfirm(false)}>Cancel</Button><Button variant="danger" size="lg" disabled={pending} onClick={() => { setConfirm(false); run(() => deleteRule(rule.id), deletedHref ? () => router.push(deletedHref) : undefined); }}>Delete rule</Button></ButtonRow>
      </Modal>
    </div>
  );
}
