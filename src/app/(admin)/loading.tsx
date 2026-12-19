/**
 * Developer Panel loading skeleton — shown instantly when a card or
 * nav item is tapped, so the panel never feels stuck on the old page
 * while the next one loads. It mirrors the overview shape (dark hero
 * band + stat cards + attention cards) without pretending to be real
 * data.
 */
export default function AdminLoading() {
  return (
    <div aria-hidden="true">
      <div className="mb-4 h-[168px] animate-pulse rounded-2xl bg-muted" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {["a", "b", "c", "d", "e", "f", "g2", "h2"].map((key) => (
          <div key={key} className="rounded-lg border bg-card p-4">
            <div className="h-4 w-24 animate-pulse rounded-md bg-muted" />
            <div className="mt-3 h-7 w-32 animate-pulse rounded-md bg-muted" />
            <div className="mt-2 h-3 w-40 max-w-full animate-pulse rounded-md bg-muted" />
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {["g", "h"].map((key) => (
          <div key={key} className="rounded-lg border bg-card p-4">
            <div className="h-4 w-36 animate-pulse rounded-md bg-muted" />
            <div className="mt-4 space-y-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-4 w-full animate-pulse rounded-md bg-muted"
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
