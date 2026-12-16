"use client";
import { useFormStatus } from "react-dom";
import { Alert, Button } from ".";
import { useEffect, useRef, useState, type ComponentProps } from "react";

export function SubmitButton({ children, pendingText = "Please wait…", ...p }: ComponentProps<typeof Button> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return <Button type="submit" {...p} disabled={pending || p.disabled} aria-busy={pending}>{pending ? pendingText : children}</Button>;
}
/** Form result line. An error clears as soon as the person edits any field in the same form, and comes back only on the next submit. */
export function FormMessage({ state }: { state?: { error?: string; ok?: string } }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState<string | null>(null);
  const err = state?.error;
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form || !err) return;
    const onEdit = () => setHidden(err);
    const onSubmit = () => setHidden(null);
    form.addEventListener("input", onEdit);
    form.addEventListener("change", onEdit);
    form.addEventListener("submit", onSubmit);
    return () => { form.removeEventListener("input", onEdit); form.removeEventListener("change", onEdit); form.removeEventListener("submit", onSubmit); };
  }, [err]);
  return (
    <div ref={ref} className="contents">
      {err && hidden !== err ? <Alert tone="error">{err}</Alert> : !err && state?.ok ? <Alert tone="success">{state.ok}</Alert> : null}
    </div>
  );
}
