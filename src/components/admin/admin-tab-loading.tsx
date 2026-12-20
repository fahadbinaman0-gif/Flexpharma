/**
 * Per-tab loading skeletons (owner 2026-12-19): tapping a Developer
 * Panel tab shows that tab's own shape instantly instead of the
 * generic overview skeleton, so navigation never feels stuck.
 */
function Bar({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-md bg-muted ${className}`} />;
}

function Title() {
  return (
    <div className="mb-5">
      <Bar className="h-8 w-44" />
      <Bar className="mt-2 h-4 w-64 max-w-full" />
    </div>
  );
}

function Cards({ count }: { count: number }) {
  return (
    <div className="space-y-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="rounded-2xl border bg-card p-4">
          <div className="flex items-center gap-3">
            <Bar className="size-11 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <Bar className="h-4 w-40 max-w-full" />
              <Bar className="mt-2 h-3 w-56 max-w-full" />
            </div>
            <Bar className="h-6 w-16 shrink-0 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminListLoading() {
  return (
    <div aria-hidden="true">
      <Title />
      <Bar className="mb-3 h-11 w-full rounded-xl" />
      <Bar className="mb-4 h-12 w-full rounded-2xl" />
      <Cards count={4} />
    </div>
  );
}

export function AdminSettingsLoading() {
  return (
    <div aria-hidden="true">
      <Title />
      <div className="grid gap-3 sm:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rounded-2xl border bg-card p-4">
            <Bar className="h-4 w-32" />
            <Bar className="mt-2 h-3 w-48 max-w-full" />
            <Bar className="mt-4 h-11 w-full rounded-xl" />
          </div>
        ))}
      </div>
    </div>
  );
}
