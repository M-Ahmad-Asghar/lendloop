import { LoadingRegion, Skeleton } from "@/components/ui/Feedback";

export default function Loading() {
  return (
    <LoadingRegion label="Loading">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-12 w-2/3" />
        <div className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-56 rounded-panel" />)}
        </div>
      </div>
    </LoadingRegion>
  );
}
