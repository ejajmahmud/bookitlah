export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="mx-auto max-w-6xl animate-pulse space-y-4 px-4 py-10 sm:px-6">
      <div className="h-10 w-2/3 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
      <div className="h-5 w-1/2 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-56 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />)}
      </div>
    </div>
  );
}
