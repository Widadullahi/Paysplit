"use client";
import { Add, TickCircle } from "iconsax-reactjs";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { archiveBeneficiary, archiveWallet, lookupAccount, saveBeneficiary } from "@/app/actions/app";
import { Alert, Button, ButtonRow, Field, Input, Select } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/ui/FormStatus";
import { Modal } from "@/components/ui/Modal";
import { WalletForm } from "./Actions";

export function AddBeneficiaryButton({ banks, offerRule = true, phone = false }: { banks: { code: string; name: string }[]; offerRule?: boolean; phone?: boolean }) {
  const paypal = banks.length === 1 && banks[0].code === "PAYPAL";
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(saveBeneficiary, undefined);
  const [bank, setBank] = useState(paypal ? "PAYPAL" : "");
  const [acct, setAcct] = useState("");
  const [resolved, setResolved] = useState<{ name?: string; error?: string }>();
  const [checking, start] = useTransition();
  const router = useRouter();
  useEffect(() => {
    if (state?.id) { router.push(`/split-rules?newRule=${state.id}`); return; }
    if (state?.ok) { const t = setTimeout(() => { setOpen(false); router.refresh(); }, 600); return () => clearTimeout(t); }
  }, [state, router]);
  const check = (b: string, a: string) => {
    setResolved(undefined);
    if (b && (paypal ? /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(a) : /^\d{10}$/.test(a))) start(async () => setResolved(await lookupAccount(b, a)));
  };
  return (
    <>
      {phone ? <button type="button" onClick={() => setOpen(true)} className="flex w-[171px] items-center justify-center gap-[2px] rounded-[12px] bg-[#33a7f5] px-3 py-2 text-[14px] font-medium leading-6 text-white"><Add size={24} color="#fff" />Add Beneficiary</button>
        : <Button size="lg" onClick={() => setOpen(true)}><Plus size={18} />Add Beneficiary</Button>}
      <Modal open={open} onClose={() => setOpen(false)} title="Add Beneficiary">
        <form action={action} className="flex flex-col gap-4 max-md:gap-5">
          <FormMessage state={state} />
          <div className="grid gap-4 max-md:hidden sm:grid-cols-[1.4fr_1fr]">
            <Field label="Name" htmlFor="b-name" hint="Leave blank to use the bank account name."><Input id="b-name" name="name" placeholder="e.g Mrs. Funke Adebayo" /></Field>
            <Field label="Type" htmlFor="b-kind"><Select id="b-kind" name="kind"><option value="person">Person</option><option value="business">Business</option></Select></Field>
          </div>
          <Field label="Bank Name *" htmlFor="b-bank">
            <Select id="b-bank" name="bankCode" required value={bank} onChange={(e) => { setBank(e.target.value); check(e.target.value, acct); }}>
              <option value="" disabled>Select bank</option>{banks.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
            </Select>
          </Field>
          <input type="hidden" name="bankName" value={banks.find((b) => b.code === bank)?.name ?? ""} />
          <Field label={paypal ? "PayPal email *" : "Account Number (10 Digits)"} htmlFor="b-acct" error={resolved?.error}>
            {paypal
              ? <Input id="b-acct" name="accountNumber" required type="email" maxLength={254} value={acct} onChange={(e) => { const a = e.target.value.trim(); setAcct(a); check(bank, a); }} placeholder="name@example.com" aria-describedby="b-acct-name" />
              : <Input id="b-acct" name="accountNumber" required inputMode="numeric" maxLength={10} value={acct} onChange={(e) => { const a = e.target.value.replace(/\D/g, ""); setAcct(a); check(bank, a); }} placeholder="e.g 0123456789" aria-describedby="b-acct-name" />}
          </Field>
          <p id="b-acct-name" aria-live="polite" className="-mt-2 flex items-center gap-2 font-[family-name:var(--font-display)] text-[16px] leading-5 text-[#009933] empty:hidden max-md:-mt-[14px]">{checking ? <span className="text-[14px] text-ink-600">Checking account…</span> : resolved?.name && <>{resolved.name}<TickCircle size={20} color="#009933" variant="Bold" /></>}</p>
          <Field label="Select Category" htmlFor="b-cat"><Select id="b-cat" name="category">{["Family Support", "Food & Drinks", "Bills", "Rent", "Tithe", "Tax", "Business", "Other"].map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Payment Narration (optional)" htmlFor="b-note"><Input id="b-note" name="narration" maxLength={80} placeholder="e.g payment for rent" /></Field>
          {offerRule
            ? <ButtonRow><SubmitButton variant="ghost" size="lg" disabled={!resolved?.name}>Save</SubmitButton><SubmitButton size="lg" name="then" value="rule" disabled={!resolved?.name}>Create Rule</SubmitButton></ButtonRow>
            : <SubmitButton size="lg" className="w-full" disabled={!resolved?.name}>Save beneficiary</SubmitButton>}
        </form>
      </Modal>
    </>
  );
}

export function ArchiveButton({ id, kind, label }: { id: string; kind: "wallet" | "beneficiary"; label: string }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label={`Remove ${label}`} className="rounded-lg p-1.5 text-danger hover:bg-[#FFEBEB]"><Trash2 size={18} /></button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Remove ${label}?`} subtitle={kind === "wallet" ? "The wallet is archived. Its history and balance stay in your ledger." : "They won't receive future splits. Past transfers stay in your history."}>
        {err && <div className="mb-4"><Alert tone="error">{err}</Alert></div>}
        <div className="grid grid-cols-2 gap-3">
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
          <Button variant="danger" disabled={pending} onClick={() => start(async () => { const r = kind === "wallet" ? await archiveWallet(id) : await archiveBeneficiary(id); if (r?.error) setErr(r.error); else { setOpen(false); router.refresh(); } })}>Remove</Button>
        </div>
      </Modal>
    </>
  );
}

export function EditWalletButton({ wallet }: { wallet: { id: string; name: string; category: string; color: string; target_minor: number | null } }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>Edit wallet</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Edit Wallet"><WalletForm wallet={wallet} onDone={() => setOpen(false)} /></Modal>
    </>
  );
}
