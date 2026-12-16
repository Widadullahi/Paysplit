"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { authorizeHeldTransfer, resendTransferOtp, resolveIssue, reviewKyc, runSchedulerNow } from "@/app/actions/admin";
import { Button, Input } from "@/components/ui";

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

export function AuthorizeTransfer({ id }: { id: string }) {
  const [p, start] = useTransition(); const [code, setCode] = useState(""); const [msg, setMsg] = useState<{ ok?: string; error?: string }>(); const router = useRouter();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <label htmlFor={`otp-${id}`} className="sr-only">OTP</label>
        <Input id={`otp-${id}`} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={8} placeholder="OTP" className="h-9 w-28" />
        <Button size="sm" disabled={p || code.length < 4} onClick={() => start(async () => { setMsg(await authorizeHeldTransfer(id, code)); setCode(""); router.refresh(); })}>{p ? "…" : "Authorize"}</Button>
        <Button size="sm" variant="ghost" disabled={p} onClick={() => start(async () => setMsg(await resendTransferOtp(id)))}>Resend code</Button>
      </div>
      {msg && <span role="status" className={`text-xs ${msg.error ? "text-danger" : "text-success"}`}>{msg.error ?? msg.ok}</span>}
    </div>
  );
}
