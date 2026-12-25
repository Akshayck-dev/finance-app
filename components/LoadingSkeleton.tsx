// Instant feedback while a tab's server component renders. Next.js shows
// the nearest loading.tsx immediately on navigation (and can prefetch the
// route up to this boundary), so a tap no longer looks dead while Supabase
// answers. Pure presentational skeleton, no data fetching.
export default function LoadingSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-hidden="true">
      <div className="h-7 w-40 bg-slate-200 dark:bg-slate-800 rounded" />
      <div className="card space-y-2">
        <div className="h-4 w-3/4 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-4 w-1/2 bg-slate-200 dark:bg-slate-800 rounded" />
      </div>
      <div className="card space-y-2">
        <div className="h-4 w-2/3 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-4 w-1/3 bg-slate-200 dark:bg-slate-800 rounded" />
        <div className="h-4 w-1/2 bg-slate-200 dark:bg-slate-800 rounded" />
      </div>
    </div>
  );
}
