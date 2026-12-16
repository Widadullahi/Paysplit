"use client";
import { Check, Eye, EyeOff, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useRef, useState, useTransition } from "react";
import { confirmEmailCode, requestPasswordReset, resendEmailCode, signIn, signUp, updatePassword, type FormState } from "@/app/actions/auth";
import { LogoMark } from "@/components/Logo";
import { cx } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/ui/FormStatus";

// Figma "Authentication" modals (6016:25416 login, 6016:25789 sign-up, 6016:26064 code, 6026:26835 welcome).

export function Modal({ children, wide, className }: { children: React.ReactNode; wide?: boolean; className?: string }) {
  return (
    <div role="dialog" aria-modal="true" className={cx(
      "relative w-full overflow-hidden rounded-[20px] bg-white shadow-[0_20px_24px_-4px_rgba(16,24,40,.1),0_8px_8px_-4px_rgba(16,24,40,.04)]",
      wide ? "max-w-[803px]" : "max-w-[540px]", className,
    )}>{children}</div>
  );
}

function Head({ title, sub, close = true }: { title: string; sub: React.ReactNode; close?: boolean }) {
  return (
    <div className="relative px-6 pb-5 pt-6 text-center">
      <LogoMark className="mx-auto h-12 w-12" dark />
      <h1 className="mt-4 text-[24px] font-medium leading-7 text-black">{title}</h1>
      <p className="mt-1 text-sm leading-5 text-[#475467]">{sub}</p>
      {close && (
        <Link href="/" aria-label="Close" className="absolute right-4 top-4 rounded-lg p-2.5 text-[#667085] hover:bg-ink-50"><X size={24} strokeWidth={1.8} /></Link>
      )}
    </div>
  );
}

const inputCls = "h-[60px] w-full rounded-[12px] border border-[#d0d5dd] bg-white px-[14px] text-base text-ink-850 shadow-[0_1px_2px_rgba(16,24,40,.05)] placeholder:text-[#667085] focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100";

function F({ label, id, ...p }: { label: string; id: string } & React.ComponentProps<"input">) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium leading-5 text-[#344054]">{label}</label>
      <input id={id} name={id} className={inputCls} {...p} />
    </div>
  );
}

/** Must match the server's rules in app/actions/auth.ts (`password`). */
export const PASSWORD_RULES: { label: string; ok: (v: string) => boolean }[] = [
  { label: "At least 8 characters", ok: (v) => v.length >= 8 && v.length <= 72 },
  { label: "A letter", ok: (v) => /[A-Za-z]/.test(v) },
  { label: "A number", ok: (v) => /\d/.test(v) },
];

function Password({ id = "password", name = "password", label = "Password", autoComplete = "current-password", placeholder = "••••••", rules = false, onValue }: { id?: string; name?: string; label?: string; autoComplete?: string; placeholder?: string; rules?: boolean; onValue?: (v: string) => void }) {
  const [show, setShow] = useState(false);
  const [value, setValue] = useState("");
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium leading-5 text-[#344054]">{label}</label>
      <div className="relative">
        <input id={id} name={name} type={show ? "text" : "password"} required autoComplete={autoComplete} placeholder={placeholder} value={value} onChange={(e) => { setValue(e.target.value); onValue?.(e.target.value); }}
          aria-describedby={rules ? `${id}-rules` : undefined} className={cx(inputCls, "pr-12")} />
        <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-[14px] top-1/2 -translate-y-1/2 text-[#344054]">{show ? <EyeOff size={22} strokeWidth={1.6} /> : <Eye size={22} strokeWidth={1.6} />}</button>
      </div>
      {rules && (
        <ul id={`${id}-rules`} aria-live="polite" className="mt-1 flex flex-wrap gap-x-4 gap-y-1.5 text-[13px]">
          {PASSWORD_RULES.map((r) => {
            const ok = r.ok(value);
            return (
              <li key={r.label} className={cx("flex items-center gap-1.5 transition-colors", ok ? "text-success" : "text-[#667085]")}>
                <span aria-hidden className={cx("grid h-4 w-4 place-items-center rounded-full border transition-colors", ok ? "border-success bg-success text-white" : "border-[#d0d5dd]")}>{ok && <Check size={11} strokeWidth={3} />}</span>
                {r.label}<span className="sr-only">{ok ? " (met)" : " (not met)"}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Divider + full-width actions, as in the Figma "_Modal actions" block. */
function Actions({ children }: { children: React.ReactNode }) {
  return <div className="mt-8 border-t border-[#e4e7ec] px-6 pb-6 pt-6">{children}</div>;
}
const primary = "h-[60px] w-full rounded-[12px] text-base shadow-[0_1px_2px_rgba(16,24,40,.05)]";
const Alt = ({ q, href, cta }: { q: string; href: string; cta: string }) => (
  <p className="mt-3 text-center text-base text-[#6c6c6c]">{q} <Link href={href} className="font-semibold text-brand-500 underline">{cta}</Link></p>
);

export function LoginForm({ next, linkError }: { next?: string; linkError?: boolean }) {
  const [state, action] = useActionState(signIn, undefined);
  return (
    <Modal>
      <form action={action} noValidate>
        <Head title="Welcome back!" sub="Please enter your details, to log in to your account" />
        <div className="flex flex-col gap-4 px-6">
          {linkError && <FormMessage state={{ error: "That link is invalid or expired. Request a new one." }} />}
          <FormMessage state={state} />
          <input type="hidden" name="next" value={next ?? "/dashboard"} />
          <F label="Email" id="email" type="email" required autoComplete="email" placeholder="Enter your email" />
          <Password />
          <div className="mt-1 flex items-center justify-between gap-3 text-sm font-medium">
            <label className="flex items-center gap-2 text-[#344054]"><input type="checkbox" name="remember" className="h-4 w-4 rounded border-[#d0d5dd] accent-brand-500" />Remember for 30 days</label>
            <Link href="/forgot-password" className="text-brand-500 hover:underline">Forgot password</Link>
          </div>
        </div>
        <Actions>
          <SubmitButton className={primary} pendingText="Signing in…">Confirm</SubmitButton>
          <Alt q="Don’t have an account?" href="/signup" cta="Create One" />
        </Actions>
      </form>
    </Modal>
  );
}

/** Two steps, as in Figma: account details, then "Create a password". Both live in one form so a single submit sends everything. */
export function SignupForm() {
  const [state, action] = useActionState(signUp, undefined);
  const f = state?.fields;
  const [step, setStep] = useState<1 | 2>(1);
  const [stepErr, setStepErr] = useState<string>();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const form = useRef<HTMLFormElement>(null);
  const toPassword = () => {
    const fd = new FormData(form.current!);
    const first = String(fd.get("firstName") ?? "").trim(), last = String(fd.get("lastName") ?? "").trim(), mail = String(fd.get("email") ?? "").trim();
    if (!first || !last) return setStepErr("Enter your first and last name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return setStepErr("Enter a valid email");
    setStepErr(undefined); setStep(2);
  };
  const allOk = PASSWORD_RULES.every((r) => r.ok(pw));
  const mismatch = pw2.length > 0 && pw !== pw2;
  // A server error about the details (e.g. email in use) sends the user back to step 1.
  const [seen, setSeen] = useState(state);
  if (state !== seen) { setSeen(state); if (state?.error && !/password/i.test(state.error)) setStep(1); }
  const showStep = step;
  // The server error belongs to what was sent; once a field changes it is stale and should not come back on the next step.
  const [staleState, setStaleState] = useState<typeof state>();
  return (
    <Modal>
      <form ref={form} action={action} noValidate onInput={() => { if (state?.error) setStaleState(state); if (stepErr) setStepErr(undefined); }} onSubmit={(e) => { if (showStep === 1) { e.preventDefault(); toPassword(); } else if (!allOk || pw !== pw2) e.preventDefault(); }}>
        {showStep === 1
          ? <Head title="Create an account" sub="Enter your email to create account" />
          : <Head title="Create a password" sub="Use at least 8 characters with a letter and a number" />}
        <div className="flex flex-col gap-4 px-6">
          <FormMessage state={stepErr ? { error: stepErr } : state === staleState ? undefined : state} />
          <div className={cx("flex flex-col gap-4", showStep !== 1 && "hidden")}>
            <div className="grid gap-4 sm:grid-cols-2">
              <F label="First Name" id="firstName" required autoComplete="given-name" placeholder="Enter first name" defaultValue={f?.firstName} />
              <F label="Last Name" id="lastName" required autoComplete="family-name" placeholder="Enter last name" defaultValue={f?.lastName} />
            </div>
            <F label="Email" id="email" type="email" required autoComplete="email" placeholder="Enter your email" defaultValue={f?.email} />
          </div>
          <div className={cx("flex flex-col gap-4", showStep !== 2 && "hidden")}>
            <Password autoComplete="new-password" placeholder="Create a password" rules onValue={setPw} />
            <div>
              <Password id="confirmPassword" name="confirmPassword" label="Confirm password" autoComplete="new-password" placeholder="Re-enter your password" onValue={setPw2} />
              {mismatch && <p role="alert" className="mt-1.5 text-[13px] text-danger">Passwords don&apos;t match</p>}
            </div>
          </div>
        </div>
        <Actions>
          {showStep === 1 ? (
            <>
              <button type="submit" className={cx(primary, "bg-brand-500 font-medium text-white hover:bg-brand-600")}>Confirm</button>
              <Alt q="Already have an account?" href="/login" cta="Sign in" />
            </>
          ) : (
            <>
              <SubmitButton className={primary} pendingText="Creating account…" disabled={!allOk || pw !== pw2}>Create account</SubmitButton>
              <button type="button" onClick={() => setStep(1)} className="mt-3 w-full text-center text-base font-semibold text-brand-500 underline">Back to account details</button>
            </>
          )}
        </Actions>
      </form>
    </Modal>
  );
}

/** Six single-digit boxes that behave as one field: typing advances, backspace goes back, paste fills all. */
function CodeInput() {
  const [digits, setDigits] = useState<string[]>(Array(6).fill(""));
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const fill = (start: number, text: string) => {
    const chars = text.replace(/\D/g, "").slice(0, 6 - start).split("");
    if (!chars.length) return;
    const next = [...digits];
    chars.forEach((c, i) => (next[start + i] = c));
    setDigits(next);
    refs.current[Math.min(start + chars.length, 5)]?.focus();
  };
  return (
    <div className="flex justify-center gap-[10px] sm:px-[42px]">
      <input type="hidden" name="code" value={digits.join("")} />
      {digits.map((d, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} value={d} inputMode="numeric" autoComplete={i === 0 ? "one-time-code" : "off"} maxLength={6}
          aria-label={`Digit ${i + 1} of 6`} autoFocus={i === 0}
          onChange={(e) => { if (!e.target.value) { const n = [...digits]; n[i] = ""; setDigits(n); } else fill(i, e.target.value); }}
          onKeyDown={(e) => { if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus(); }}
          onPaste={(e) => { e.preventDefault(); fill(i, e.clipboardData.getData("text")); }}
          className={cx("h-[60px] w-full min-w-0 max-w-[60px] flex-1 rounded-[10px] border bg-white text-center text-[24px] font-medium text-[#102d40] focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100",
            d ? "border-brand-500" : "border-[#dde3e8]")} />
      ))}
    </div>
  );
}

export function VerifyEmailForm({ email, sandboxCode }: { email: string; sandboxCode?: string }) {
  const [state, action] = useActionState(confirmEmailCode, undefined);
  const [resent, setResent] = useState<FormState>();
  const [pending, start] = useTransition();
  return (
    <Modal>
      <form action={action} noValidate>
        <Head title="Please check your email" sub={<>We&apos;ve sent a code to <span className="break-all">{email}</span></>} />
        <div className="flex flex-col gap-4 p-6 pt-6">
          <FormMessage state={state ?? resent} />
          {sandboxCode && <p className="rounded-xl bg-brand-50 px-4 py-3 text-center text-sm text-brand-700">Sandbox: email delivery isn&apos;t set up for this address, so your code is <b className="tracking-widest">{sandboxCode}</b></p>}
          <div className="flex flex-col gap-3">
            <CodeInput />
            <p className="text-center text-sm text-[#475467]">Didn’t get a code?{" "}
              <button type="button" disabled={pending} onClick={() => start(async () => setResent(await resendEmailCode()))} className="underline disabled:opacity-50">{pending ? "Sending…" : "Click to resend"}</button>.
            </p>
          </div>
          <SubmitButton className={primary} pendingText="Verifying…">Verify email</SubmitButton>
        </div>
      </form>
    </Modal>
  );
}

/** Sunburst behind the check badge: soft grey rays that fade out from the centre. */
function Burst() {
  return (
    <div aria-hidden className="relative h-full w-full overflow-hidden">
      <div className="absolute left-1/2 top-[calc(50%+23px)] h-[861px] w-[861px] -translate-x-1/2 -translate-y-1/2"
        style={{
          background: "repeating-conic-gradient(from -8deg, #ececec 0deg 16deg, transparent 16deg 51.43deg)",
          WebkitMaskImage: "radial-gradient(circle, #000 0%, rgba(0,0,0,.55) 16%, transparent 34%)",
          maskImage: "radial-gradient(circle, #000 0%, rgba(0,0,0,.55) 16%, transparent 34%)",
        }} />
      <div className="absolute left-1/2 top-[calc(50%+23px)] grid h-[143px] w-[143px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-gradient-to-b from-black to-brand-500">
        <svg width="60" height="40" viewBox="0 0 60 40" fill="none"><path d="M8 20 22 33 52 7" stroke="#fff" strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </div>
    </div>
  );
}

function Step({ n, title, sub }: { n: number; title: string; sub: string }) {
  return (
    <div className="flex-1 rounded-[20px] border border-[#e4e4e4] bg-white p-4">
      <div className="flex flex-col gap-3 px-2">
        <span className="flex w-fit items-center gap-2.5 rounded-full bg-[#f0f1f5] px-3 py-1 text-xs leading-6 tracking-[.3px] text-[#9a9ba0]">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="#9a9ba0" aria-hidden><path d="m12 1.5 3.2 6.6 7.3 1-5.3 5.1 1.3 7.2L12 18l-6.5 3.4 1.3-7.2L1.5 9.1l7.3-1z" /></svg>Step {n}
        </span>
        <div className="flex flex-col gap-2">
          <p className="text-[18px] font-semibold leading-5 tracking-[.3px] text-[#121212]">{title}</p>
          <p className="text-sm leading-6 text-[#4f4e55]">{sub}</p>
        </div>
      </div>
    </div>
  );
}

export function WelcomeModal({ firstName }: { firstName: string }) {
  return (
    <Modal wide>
      <div className="h-[269px] p-6"><Burst /></div>
      <div className="px-6 pb-5 pt-6 text-center">
        <h1 className="text-[24px] font-medium leading-7 text-[#101828]">Welcome to PaySplit{firstName ? `, ${firstName}` : ""}</h1>
        <p className="mx-auto mt-1 max-w-[511px] text-sm leading-5 text-[#475467]">Your account and security credentials are confirmed. Let&apos;s personalise your profile and set up your salary partitions in under 3 minutes.</p>
        <div className="mt-4 flex flex-col gap-4 text-left sm:flex-row">
          <Step n={1} title="Profile & Identity Verification" sub="Biometric liveness" />
          <Step n={2} title="Setup Checklist" sub="Income, vaults & rules" />
        </div>
      </div>
      <div className="flex flex-col-reverse gap-3 border-t border-[#e4e7ec] px-6 pb-6 pt-6 sm:flex-row">
        <Link href="/dashboard" className="flex h-[60px] flex-1 items-center justify-center rounded-[12px] border border-[#d0d5dd] bg-white text-base text-[#344054] shadow-[0_1px_2px_rgba(16,24,40,.05)] hover:bg-ink-50">Go to Dashboard</Link>
        <Link href="/kyc" className="flex h-[60px] flex-1 items-center justify-center rounded-[12px] bg-brand-500 text-base font-medium text-white shadow-[0_1px_2px_rgba(16,24,40,.05)] hover:bg-brand-600">Continue to KYC</Link>
      </div>
    </Modal>
  );
}

export function ForgotForm({ expired }: { expired?: boolean }) {
  const [state, action] = useActionState(requestPasswordReset, undefined);
  return (
    <Modal>
      <form action={action} noValidate>
        <Head title="Forgot password?" sub="Enter your email and we'll send you a reset link" />
        <div className="flex flex-col gap-4 px-6">
          {expired && !state && <FormMessage state={{ error: "That reset link has expired or was already used. Request a new one below." }} />}
          <FormMessage state={state} />
          <F label="Email" id="email" type="email" required autoComplete="email" placeholder="Enter your email" />
        </div>
        <Actions>
          <SubmitButton className={primary}>Send reset link</SubmitButton>
          <Alt q="Remembered it?" href="/login" cta="Back to login" />
        </Actions>
      </form>
    </Modal>
  );
}

export function ResetForm() {
  const [state, action] = useActionState(updatePassword, undefined);
  return (
    <Modal>
      <form action={action} noValidate>
        <Head title="Set a new password" sub="Choose a strong password you don't use elsewhere" close={false} />
        <div className="flex flex-col gap-4 px-6">
          <FormMessage state={state} />
          <Password label="New password" autoComplete="new-password" rules />
          <Password id="confirm" name="confirm" label="Confirm password" autoComplete="new-password" />
        </div>
        <Actions>
          <SubmitButton className={primary}>Update password</SubmitButton>
          {state?.ok && <p className="mt-4 text-center text-sm"><Link href="/dashboard" className="text-brand-500">Continue to dashboard</Link></p>}
        </Actions>
      </form>
    </Modal>
  );
}
