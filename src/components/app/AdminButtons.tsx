"use client";
import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";
import { initiateAdminPayIn, resolveIssue, reviewKyc, runSchedulerNow, updateAdminProfile } from "@/app/actions/admin";
import { Badge, Button, Field, Input, Select, statusLabel, statusTone } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/ui/FormStatus";
import { formatBps, formatMoney } from "@/lib/core/money";

export interface EligibleAdminPayInUser {
  id: string;
  name: string;
  email: string;
  currency: "NGN" | "USD";
  payCycleMode: "each_payin" | "fixed_day";
  accountNumber: string;
  bankName: string;
  rules: { id: string; name: string; destLabel: string; method: "fixed" | "percent"; value: number; priority: number }[];
}

export function KycReview({ userId }: { userId: string }) {
  const [p, start] = useTransition(); const router = useRouter();
  const go = (d: "approved" | "rejected") => start(async () => { await reviewKyc(userId, d); router.refresh(); });
  return <div className="flex gap-2"><Button size="sm" disabled={p} onClick={() => go("approved")}>Approve KYC</Button><Button size="sm" variant="danger" disabled={p} onClick={() => go("rejected")}>Reject</Button></div>;
}
export function RunScheduler() {
  const [p, start] = useTransition(); const [out, setOut] = useState<string>(); const router = useRouter();
  return <div className="flex flex-col items-start gap-2"><Button size="sm" disabled={p} onClick={() => start(async () => { setOut(JSON.stringify(await runSchedulerNow())); router.refresh(); })}>{p ? "Running…" : "Run scheduler & reconciliation now"}</Button>{out && <pre className="max-w-full overflow-auto rounded-lg bg-ink-50 p-3 text-xs">{out}</pre>}</div>;
}
export function ResolveIssue({ id }: { id: string }) {
  const [p, start] = useTransition(); const router = useRouter();
  return <Button size="sm" variant="ghost" disabled={p} onClick={() => start(async () => { await resolveIssue(id); router.refresh(); })}>Mark resolved</Button>;
}

export function AdminPayInForm({ users, lockedUserId }: { users: EligibleAdminPayInUser[]; lockedUserId?: string }) {
  const [state, action] = useActionState(initiateAdminPayIn, undefined);
  const [selectedId, setSelectedId] = useState(lockedUserId ?? users[0]?.id ?? "");
  const selected = users.find((u) => u.id === (lockedUserId ?? selectedId)) ?? users[0];

  if (!users.length || !selected) {
    return (
      <p className="p-4 text-sm text-ink-600">
        No eligible users yet. Users must have approved KYC and a provisioned virtual salary account before receiving an admin test pay-in.
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4 p-4">
      <FormMessage state={state} />
      {lockedUserId ? (
        <input type="hidden" name="userId" value={lockedUserId} />
      ) : (
        <Field label="Target user (KYC verified with salary account)" htmlFor="adm-user">
          <Select id="adm-user" name="userId" value={selected.id} onChange={(e) => setSelectedId(e.target.value)}>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.email}) — {u.bankName} {u.accountNumber}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="rounded-xl border border-ink-100 bg-ink-50/60 p-3 text-xs">
        <p className="font-medium text-ink-850">
          Salary account: <span className="font-mono">{selected.accountNumber}</span> ({selected.bankName}) · Cycle:{" "}
          {selected.payCycleMode === "each_payin" ? "Each pay-in" : "Fixed payday"}
        </p>
        {selected.rules.length ? (
          <ul className="mt-2 flex flex-col gap-1 text-ink-700">
            {selected.rules.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-2">
                <span>
                  <span className="font-medium text-ink-850">P{r.priority}</span> · {r.name} ({r.destLabel})
                </span>
                <span className="font-mono">
                  {r.method === "fixed" ? formatMoney(r.value, selected.currency) : formatBps(r.value)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-ink-600">No active split rules configured — pay-in will sit in the salary collection account.</p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`Amount (${selected.currency})`} htmlFor="adm-amt">
          <Input id="adm-amt" name="amount" inputMode="decimal" required placeholder="e.g. 250000" />
        </Field>
        <Field label="Source label" htmlFor="adm-src">
          <Input id="adm-src" name="source" defaultValue="Employer Payroll (Admin Test)" maxLength={60} />
        </Field>
      </div>

      {selected.payCycleMode === "fixed_day" && (
        <label className="flex items-center gap-2 text-xs text-ink-700">
          <input type="checkbox" name="immediate" value="1" defaultChecked className="h-4 w-4 rounded border-ink-200 accent-brand-500" />
          Run active split rules immediately (override fixed payday hold for this test)
        </label>
      )}

      <div className="flex items-center justify-between gap-3">
        <SubmitButton size="sm">Initiate Test Pay-In</SubmitButton>
        {state?.runStatus && <Badge tone={statusTone(state.runStatus)}>Run: {statusLabel(state.runStatus)}</Badge>}
      </div>

      {!!state?.results?.length && (
        <div className="overflow-x-auto rounded-xl border border-ink-100">
          <table className="w-full text-xs">
            <thead className="border-b border-ink-100 bg-ink-50">
              <tr>
                <th className="px-3 py-2 text-left font-medium text-ink-700">Rule</th>
                <th className="px-3 py-2 text-left font-medium text-ink-700">Destination</th>
                <th className="px-3 py-2 text-left font-medium text-ink-700">Requested</th>
                <th className="px-3 py-2 text-left font-medium text-ink-700">Executed</th>
                <th className="px-3 py-2 text-left font-medium text-ink-700">Status</th>
              </tr>
            </thead>
            <tbody>
              {state.results.map((r, idx) => (
                <tr key={`${r.name}-${idx}`} className="border-b border-ink-50 last:border-0">
                  <td className="px-3 py-2 font-medium text-ink-850">P{r.priority} · {r.name}</td>
                  <td className="px-3 py-2 text-ink-700">{r.dest}</td>
                  <td className="px-3 py-2">{formatMoney(r.requested, state.currency ?? selected.currency)}</td>
                  <td className="px-3 py-2">{formatMoney(r.amount, state.currency ?? selected.currency)}</td>
                  <td className="px-3 py-2">
                    <Badge tone={statusTone(r.status)}>{r.reason ?? statusLabel(r.status)}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </form>
  );
}

export function AdminProfileForm({ firstName, lastName, email, phone }: { firstName: string; lastName: string; email: string; phone: string | null }) {
  const [state, action] = useActionState(updateAdminProfile, undefined);
  return (
    <form action={action} className="flex flex-col gap-4 p-4">
      <FormMessage state={state} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="First name" htmlFor="adm-fn"><Input id="adm-fn" name="firstName" required defaultValue={firstName} /></Field>
        <Field label="Last name" htmlFor="adm-ln"><Input id="adm-ln" name="lastName" required defaultValue={lastName} /></Field>
        <Field label="Email address" htmlFor="adm-em"><Input id="adm-em" value={email} disabled readOnly /></Field>
        <Field label="Phone" htmlFor="adm-ph"><Input id="adm-ph" name="phone" defaultValue={phone ?? ""} placeholder="+2348034567890" /></Field>
      </div>
      <SubmitButton size="sm" className="self-end">Save admin profile</SubmitButton>
    </form>
  );
}
