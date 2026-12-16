import { Skeleton } from "@/components/ui";

/** Per-card placeholders in the dashboard's own layout, so nothing jumps when data arrives. */
export default function Loading() {
  return (
    <div className="-mx-4 md:-mx-9" aria-busy="true" aria-label="Loading dashboard">
      <section className="bg-[linear-gradient(115deg,#0b0b0b_0%,#111_45%,#0F324A_100%)] px-4 pb-6 pt-10 sm:px-9 sm:pt-24">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-end justify-between gap-6">
          <div><div className="h-10 w-72 animate-pulse rounded-lg bg-white/10" /><div className="mt-3 h-4 w-48 animate-pulse rounded bg-white/10" /></div>
          <div className="flex gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-[60px] w-36 animate-pulse rounded-[12px] bg-white/10" />)}</div>
        </div>
      </section>
      <div className="mx-auto max-w-[1440px] px-4 sm:px-9">
        <Skeleton className="mt-5 h-24 rounded-[20px]" />
        <div className="mt-6 grid gap-4 lg:grid-cols-[1.35fr_1fr_1fr_1fr]">
          <div className="py-4"><Skeleton className="h-4 w-40" /><Skeleton className="mt-4 h-12 w-56" /><Skeleton className="mt-4 h-4 w-64" /></div>
          {[0, 1, 2].map((i) => (
            <div key={i} className="card-glow rounded-[20px] p-5"><Skeleton className="h-4 w-32 bg-white/70" /><Skeleton className="mt-8 h-8 w-40 bg-white/70" /><Skeleton className="mt-3 h-3 w-full bg-white/70" /></div>
          ))}
        </div>
        <div className="mt-4 grid gap-4 rounded-[20px] bg-white elev-1 p-5 lg:grid-cols-[1fr_420px]"><Skeleton className="h-72" /><Skeleton className="h-72" /></div>
        <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_420px]"><Skeleton className="h-80 rounded-2xl" /><Skeleton className="h-80 rounded-2xl" /></div>
      </div>
    </div>
  );
}
