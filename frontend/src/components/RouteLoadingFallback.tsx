import { Skeleton } from "../design/ui";

/** Shown while a page's code chunk loads (route-level code splitting, see
 * App.tsx): a real async state, shaped like the page so nothing jumps. */
export function RouteLoadingFallback() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="on-dark bg-exec">
        <div className="mx-auto max-w-[1240px] space-y-4 px-5 pb-24 pt-10 sm:px-8 lg:px-12">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-10 w-2/3 max-w-xl" />
          <Skeleton className="h-4 w-1/2 max-w-md" />
        </div>
      </div>
      <div className="mx-auto max-w-[1240px] px-4 sm:px-8 lg:px-12">
        <div className="card relative z-10 -mt-12 grid grid-cols-2 gap-6 p-6 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="space-y-3"><Skeleton className="h-3 w-20" /><Skeleton className="h-7 w-28" /><Skeleton className="h-3 w-24" /></div>)}
        </div>
        <div className="card mt-6 p-6"><Skeleton className="h-56 w-full" /></div>
      </div>
    </div>
  );
}
