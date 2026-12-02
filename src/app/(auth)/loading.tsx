/**
 * Loading state for the auth pages (login, register, forgot/reset
 * password). The split-screen brand panel (from the auth layout)
 * still renders instantly; only the form column shows this skeleton
 * while the page loads.
 */
export default function AuthLoading() {
  return (
    <div
      className="mx-auto w-full max-w-md animate-pulse rounded-xl border bg-card p-6"
      aria-busy="true"
    >
      <div className="h-7 w-2/3 rounded bg-muted" />
      <div className="mt-2 h-4 w-full rounded bg-muted" />
      <div className="mt-6 space-y-3">
        <div className="h-10 rounded bg-muted" />
        <div className="h-10 rounded bg-muted" />
        <div className="h-10 rounded bg-muted" />
      </div>
    </div>
  );
}
