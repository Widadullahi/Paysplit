"use client";
import { useActionState } from "react";
import { Field, Input } from "@/components/ui";
import { FormMessage, SubmitButton } from "@/components/ui/FormStatus";
import { startPayPalPayment } from "../actions";

export function PayForm({ refId }: { refId: string }) {
  const [state, action] = useActionState(startPayPalPayment, undefined);
  return (
    <form action={action} className="mt-6 flex flex-col gap-4">
      <FormMessage state={state} />
      <input type="hidden" name="ref" value={refId} />
      <Field label="Amount (USD)" htmlFor="amount"><Input id="amount" name="amount" inputMode="decimal" required placeholder="2500.00" /></Field>
      <Field label="Note (optional)" htmlFor="note"><Input id="note" name="note" maxLength={120} placeholder="December salary" /></Field>
      <SubmitButton size="lg" className="w-full">Continue to PayPal</SubmitButton>
    </form>
  );
}
