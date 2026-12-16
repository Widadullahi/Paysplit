import { Skeleton } from "@/components/ui";
export default function Loading() {
  return (
    <div className="py-8" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-56" /><Skeleton className="mt-3 h-4 w-40" />
      <div className="mt-8 grid gap-4 md:grid-cols-3"><Skeleton className="h-36" /><Skeleton className="h-36" /><Skeleton className="h-36" /></div>
      <Skeleton className="mt-6 h-80" />
    </div>
  );
}
