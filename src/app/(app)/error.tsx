"use client";
import { Button } from "@/components/ui";
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto mt-20 max-w-md rounded-2xl border border-ink-100 bg-white p-8 text-center">
      <h1 className="text-xl font-medium">Something went wrong</h1>
      <p className="mt-2 text-sm text-ink-700">We couldn&apos;t load this page. Your money is safe; nothing was changed.</p>
      {error.digest && <p className="mt-2 font-mono text-xs text-ink-500">Ref: {error.digest}</p>}
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </div>
  );
}
