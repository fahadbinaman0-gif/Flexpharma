import { formatBDT } from "@/lib/money";
import type { PaymentSummary } from "@/lib/server/reports";

/**
 * Payment overview — cash received and paid out this month, plus
 * what is still owed to suppliers (current, all time). The stacked
 * bar shows the three amounts in proportion; outstanding is a debt,
 * not a payment, so it is listed — not netted — below the bar.
 */
export function PaymentOverview({
  summary,
  labels,
}: {
  summary: PaymentSummary;
  labels: { received: string; paidOut: string; outstanding: string };
}) {
  const rows = [
    { label: labels.received, amount: summary.received, color: "#2c8765" },
    { label: labels.paidOut, amount: summary.paid_out, color: "#d97706" },
    { label: labels.outstanding, amount: summary.outstanding, color: "#dc2626" },
  ];
  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  return (
    <div>
      <div
        className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`${labels.received} ${formatBDT(summary.received)}, ${labels.paidOut} ${formatBDT(summary.paid_out)}, ${labels.outstanding} ${formatBDT(summary.outstanding)}`}
      >
        {rows.map((row) => (
          <span
            key={row.label}
            style={{
              width: `${total === 0 ? 0 : (row.amount / total) * 100}%`,
              backgroundColor: row.color,
            }}
          />
        ))}
      </div>
      <ul className="mt-4 space-y-3 text-sm">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center gap-2">
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: row.color }}
            />
            <span className="flex-1 text-muted-foreground">{row.label}</span>
            <span className="font-medium">{formatBDT(row.amount)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
