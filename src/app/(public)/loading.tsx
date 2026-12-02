/**
 * Loading state for the public marketing pages (landing, pricing,
 * contact, FAQ, privacy, terms). The pages are server-rendered, so
 * without this a tap on a link showed nothing until the whole page
 * was ready. The header (from the public layout) still renders
 * instantly above this skeleton.
 */
export default function PublicLoading() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6" aria-busy="true">
      <div className="h-72 animate-pulse rounded-[2rem] bg-muted" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="h-24 animate-pulse rounded-xl bg-muted" />
        <div className="h-24 animate-pulse rounded-xl bg-muted" />
        <div className="h-24 animate-pulse rounded-xl bg-muted" />
        <div className="h-24 animate-pulse rounded-xl bg-muted" />
      </div>
    </div>
  );
}
