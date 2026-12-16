import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div className="pt-6" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-7 w-48" /><Skeleton className="mt-3 h-4 w-40" />
      <div className="mt-6 rounded-[20px] bg-white elev-1 p-3">
        <Skeleton className="h-36 rounded-2xl" />
        <div className="mt-4 rounded-2xl bg-[#F6F7F9] p-2">
          <div className="flex justify-between px-3 py-2"><Skeleton className="h-6 w-40" /><Skeleton className="h-10 w-64" /></div>
          <div className="flex flex-col gap-3 rounded-xl border border-ink-100 bg-white p-4">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10" />)}</div>
        </div>
      </div>
    </div>
  );
}
