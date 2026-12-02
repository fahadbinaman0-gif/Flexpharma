/**
 * Dashboard loading skeleton — shown instantly while a dashboard page
 * loads, so moving between pages never feels stuck on a blank screen.
 * It mirrors the page shape (header + cards) without pretending to
 * be real data.
 */
export default function DashboardLoading() {
  return (
    <div aria-hidden="true">
      <div className="mb-6">
        <div className="h-8 w-48 animate-pulse rounded-md bg-muted" />
        <div className="mt-2 h-4 w-80 max-w-full animate-pulse rounded-md bg-muted" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {["a", "b", "c"].map((key) => (
          <div key={key} className="rounded-lg border bg-card p-4">
            <div className="h-4 w-24 animate-pulse rounded-md bg-muted" />
            <div className="mt-3 h-7 w-32 animate-pulse rounded-md bg-muted" />
            <div className="mt-2 h-3 w-20 animate-pulse rounded-md bg-muted" />
          </div>
        ))}
      </div>
      <div className="mt-6 rounded-lg border bg-card p-4">
        <div className="h-4 w-36 animate-pulse rounded-md bg-muted" />
        <div className="mt-4 space-y-3">
          {["d", "e", "f"].map((key) => (
            <div
              key={key}
              className="h-4 w-full animate-pulse rounded-md bg-muted"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
