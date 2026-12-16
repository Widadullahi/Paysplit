"use client";
import { Copy, TickCircle } from "iconsax-reactjs";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { archiveBeneficiary, archiveWallet, moveWalletToSalary } from "@/app/actions/app";
import { WalletForm } from "@/components/app/Actions";
import { Alert, Button, Field, Input } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/ui/FormStatus";
import { Modal } from "@/components/ui/Modal";
import { formatMoney } from "@/lib/core/money";

const KEBAB = "M10.6875 5.41406C10.6875 5.76216 10.8258 6.096 11.0719 6.34214C11.3181 6.58828 11.6519 6.72656 12 6.72656C12.3481 6.72656 12.6819 6.58828 12.9281 6.34214C13.1742 6.096 13.3125 5.76216 13.3125 5.41406C13.3125 5.06597 13.1742 4.73213 12.9281 4.48598C12.6819 4.23984 12.3481 4.10156 12 4.10156C11.6519 4.10156 11.3181 4.23984 11.0719 4.48598C10.8258 4.73213 10.6875 5.06597 10.6875 5.41406ZM10.6875 11.9766C10.6875 12.3247 10.8258 12.6585 11.0719 12.9046C11.3181 13.1508 11.6519 13.2891 12 13.2891C12.3481 13.2891 12.6819 13.1508 12.9281 12.9046C13.1742 12.6585 13.3125 12.3247 13.3125 11.9766C13.3125 11.6285 13.1742 11.2946 12.9281 11.0485C12.6819 10.8023 12.3481 10.6641 12 10.6641C11.6519 10.6641 11.3181 10.8023 11.0719 11.0485C10.8258 11.2946 10.6875 11.6285 10.6875 11.9766ZM10.6875 18.5391C10.6875 18.8872 10.8258 19.221 11.0719 19.4671C11.3181 19.7133 11.6519 19.8516 12 19.8516C12.3481 19.8516 12.6819 19.7133 12.9281 19.4671C13.1742 19.221 13.3125 18.8872 13.3125 18.5391C13.3125 18.191 13.1742 17.8571 12.9281 17.611C12.6819 17.3648 12.3481 17.2266 12 17.2266C11.6519 17.2266 11.3181 17.3648 11.0719 17.611C10.8258 17.8571 10.6875 18.191 10.6875 18.5391Z";

/** Figma "Actions" popover (6579:12534 / 6579:12545): kebab button, white card, 16px items, red Delete. */
export function KebabMenu({ items, label }: { items: { label: string; danger?: boolean; onClick: () => void }[]; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="block size-6">
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden><path d={KEBAB} fill="#000" /></svg>
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-8 z-30 flex min-w-[102px] flex-col items-start gap-3 rounded-[12px] border border-[#e5f6ff80] bg-white py-4 pl-3 pr-5 drop-shadow-[0_1px_2px_#0000001a]">
          {items.map((it) => (
            <button key={it.label} role="menuitem" type="button" onClick={() => { setOpen(false); it.onClick(); }}
              className={it.danger ? "text-[16px] font-medium leading-[1.6] text-[#ff383c]" : "text-[16px] font-medium leading-[1.6] text-[#5f5f5f]"}>{it.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

function ConfirmRemove({ open, onClose, title, body, run }: { open: boolean; onClose: () => void; title: string; body: string; run: () => Promise<{ error?: string } | undefined> }) {
  const [err, setErr] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={body}>
      {err && <div className="mb-4"><Alert tone="error">{err}</Alert></div>}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="danger" disabled={pending} onClick={() => start(async () => { const r = await run(); if (r?.error) setErr(r.error); })}>Delete</Button>
      </div>
    </Modal>
  );
}

type W = { id: string; name: string; category: string; color: string; target_minor: number | null; balance: number };

export function WalletMenu({ wallet, currency }: { wallet: W; currency: "NGN" | "USD" }) {
  const [dlg, setDlg] = useState<"" | "edit" | "move" | "delete">("");
  const router = useRouter();
  const close = () => setDlg("");
  return (
    <>
      <KebabMenu label={`${wallet.name} actions`} items={[{ label: "Edit", onClick: () => setDlg("edit") }, { label: "Move", onClick: () => setDlg("move") }, { label: "Delete", danger: true, onClick: () => setDlg("delete") }]} />
      <Modal open={dlg === "edit"} onClose={close} title="Edit Wallet"><WalletForm wallet={wallet} onDone={close} /></Modal>
      <Modal open={dlg === "move"} onClose={close} title="Move to Main Salary" subtitle={`Move money from ${wallet.name} back to your main salary balance.`}>
        {dlg === "move" && <MoveForm wallet={wallet} currency={currency} onDone={() => { close(); router.refresh(); }} />}
      </Modal>
      <ConfirmRemove open={dlg === "delete"} onClose={close} title={`Delete ${wallet.name}?`} body="The wallet is archived. Its history and balance stay in your ledger."
        run={async () => { const r = await archiveWallet(wallet.id); if (!r?.error) router.push("/destinations"); return r; }} />
    </>
  );
}

function MoveForm({ wallet, currency, onDone }: { wallet: W; currency: "NGN" | "USD"; onDone: () => void }) {
  const [state, action] = useActionState(moveWalletToSalary, undefined);
  const [requestId] = useState(() => crypto.randomUUID());
  useEffect(() => { if (state?.ok) onDone(); }, [state, onDone]);
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={wallet.id} />
      <input type="hidden" name="requestId" value={requestId} />
      <FormMessage state={state} />
      <Field label="Amount" htmlFor="move-amount" hint={`Available: ${formatMoney(wallet.balance, currency)}`}><Input id="move-amount" name="amount" inputMode="decimal" placeholder="e.g 50,000" required /></Field>
      <SubmitButton size="lg">Move Money</SubmitButton>
    </form>
  );
}

export function BeneficiaryMenu({ id, name, onEdit }: { id: string; name: string; onEdit?: () => void }) {
  const [del, setDel] = useState(false);
  const router = useRouter();
  return (
    <>
      <KebabMenu label={`${name} actions`} items={[...(onEdit ? [{ label: "Edit", onClick: onEdit }] : []), { label: "Delete", danger: true, onClick: () => setDel(true) }]} />
      <ConfirmRemove open={del} onClose={() => setDel(false)} title={`Delete ${name}?`} body="They won't receive future splits. Past transfers stay in your history."
        run={async () => { const r = await archiveBeneficiary(id); if (!r?.error) router.push("/destinations?tab=beneficiaries"); return r; }} />
    </>
  );
}

/** vuesax bold "copy" icon button (Figma 6495:15388). */
export function MCopy({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" aria-label={done ? "Copied" : `Copy ${label}`} onClick={async () => { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }} className="size-4 shrink-0">
      {done ? <TickCircle size={16} color="#0f9523" variant="Bold" /> : <Copy size={16} color="#000" variant="Bold" />}
    </button>
  );
}
