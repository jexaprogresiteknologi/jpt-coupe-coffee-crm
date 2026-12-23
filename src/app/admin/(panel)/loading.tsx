/** Shown while an admin page reads its data, so moving between pages responds at once. */
export default function Loading() {
  return (
    <div role="status" className="flex animate-pulse flex-col gap-6 motion-reduce:animate-none">
      <span className="sr-only">Loading…</span>
      <div className="h-10 w-48 rounded-lg bg-tile" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 rounded-xl bg-tile" />
        ))}
      </div>
      <div className="h-80 rounded-xl bg-tile" />
    </div>
  );
}
