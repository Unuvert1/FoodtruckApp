// The charts on the Insights page. Server components: the data is fixed for
// the request, so nothing here needs to ship JavaScript.
//
// Each chart is a single series, so there is no legend and no palette to tell
// apart -- the heading names what the bars are. Hover is a native <title>,
// which also makes every bar readable to a screen reader without a live region.

import { formatCents } from "@/lib/money";

/** Ticks on a bar chart lie about precision at this size; the labels carry it. */
const BAR_MIN_PX = 2;

function pct(value: number, max: number): number {
  if (max <= 0) return 0;
  return Math.max((value / max) * 100, value > 0 ? BAR_MIN_PX : 0);
}

/**
 * Takings per day. Bars rather than a line: a day is a discrete thing a vendor
 * either traded on or did not, and a line between two Saturdays would draw a
 * slope through a Sunday nobody worked.
 */
export function DailySales({
  days,
  weekdayOf,
  dayLabelOf,
}: {
  days: { dayKey: string; netCents: number; orderCount: number }[];
  weekdayOf: (dayKey: string) => string;
  dayLabelOf: (dayKey: string) => string;
}) {
  const max = Math.max(...days.map((d) => d.netCents), 0);
  const best = days.reduce((a, b) => (b.netCents > a.netCents ? b : a), days[0]);

  return (
    <section aria-label="Takings per day" className="rounded-2xl bg-surface px-5 py-5">
      <h2 className="text-[1.0625rem] font-semibold">Takings per day</h2>

      <div className="mt-5 flex h-44 items-end gap-[3px]" role="img" aria-label={describeDays(days)}>
        {days.map((day) => (
          <div key={day.dayKey} className="flex h-full flex-1 flex-col justify-end">
            <div
              className="rounded-t-[4px] bg-signal"
              style={{ height: `${pct(day.netCents, max)}%` }}
              title={`${dayLabelOf(day.dayKey)}: ${formatCents(day.netCents)}, ${day.orderCount} ${
                day.orderCount === 1 ? "order" : "orders"
              }`}
            />
          </div>
        ))}
      </div>

      {/* Weekday initials under every bar would collide at 30 days, so only the
          ends and the best day are labelled. */}
      <div className="mt-2 flex justify-between text-[0.8125rem] text-muted-foreground">
        <span>{dayLabelOf(days[0].dayKey)}</span>
        {best && best.netCents > 0 && (
          <span className="font-medium text-foreground">
            Best: {dayLabelOf(best.dayKey)} · {formatCents(best.netCents)}
          </span>
        )}
        <span>{dayLabelOf(days[days.length - 1].dayKey)}</span>
      </div>

      <details className="mt-4">
        <summary className="cursor-pointer text-[0.8125rem] text-muted-foreground">Show as a table</summary>
        <table className="mt-3 w-full text-[0.9375rem]">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th scope="col" className="py-1 font-medium">Day</th>
              <th scope="col" className="py-1 text-right font-medium">Orders</th>
              <th scope="col" className="py-1 text-right font-medium">Taken</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {days.map((day) => (
              <tr key={day.dayKey}>
                <td className="py-1">
                  {dayLabelOf(day.dayKey)} <span className="text-muted-foreground">{weekdayOf(day.dayKey)}</span>
                </td>
                <td className="py-1 text-right tabular-nums">{day.orderCount}</td>
                <td className="py-1 text-right tabular-nums">{formatCents(day.netCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}

function describeDays(days: { dayKey: string; netCents: number }[]): string {
  const total = days.reduce((sum, d) => sum + d.netCents, 0);
  return `Takings for each of the last ${days.length} days, ${formatCents(total)} in total. The table below has the figures.`;
}

/** Best sellers. Horizontal, because dish names are words and words run sideways. */
export function TopItems({ items }: { items: { name: string; quantity: number; netCents: number }[] }) {
  if (items.length === 0) return null;
  const max = Math.max(...items.map((i) => i.quantity));

  return (
    <section aria-label="Best sellers" className="rounded-2xl bg-surface px-5 py-5">
      <h2 className="text-[1.0625rem] font-semibold">Best sellers</h2>
      <ol className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item.name}>
            <div className="flex items-baseline justify-between gap-4 text-[0.9375rem]">
              <span className="font-medium">{item.name}</span>
              <span className="shrink-0 tabular-nums text-muted-foreground">
                {item.quantity} · {formatCents(item.netCents)}
              </span>
            </div>
            <div className="mt-1.5 h-2 rounded-full bg-muted">
              <div
                className="h-2 rounded-full bg-signal"
                style={{ width: `${pct(item.quantity, max)}%` }}
                title={`${item.name}: ${item.quantity} sold`}
              />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * When the orders come in. The hours nobody trades are left out rather than
 * drawn as zeros -- a truck working lunch should not read as mostly idle.
 */
export function ByHour({ hours }: { hours: { hour: number; orderCount: number }[] }) {
  if (hours.length === 0) return null;
  const max = Math.max(...hours.map((h) => h.orderCount));
  const busiest = hours.reduce((a, b) => (b.orderCount > a.orderCount ? b : a));

  return (
    <section aria-label="Orders by hour" className="rounded-2xl bg-surface px-5 py-5">
      <h2 className="text-[1.0625rem] font-semibold">When orders come in</h2>
      <p className="mt-1 text-[0.9375rem] text-muted-foreground">
        Busiest at {hourLabel(busiest.hour)}, {busiest.orderCount} {busiest.orderCount === 1 ? "order" : "orders"}.
      </p>

      <div className="mt-4 flex h-28 items-end gap-1">
        {hours.map((h) => (
          <div key={h.hour} className="flex h-full min-w-0 flex-1 flex-col justify-end">
            <div
              className="rounded-t-[4px] bg-signal"
              style={{ height: `${pct(h.orderCount, max)}%` }}
              title={`${hourLabel(h.hour)}: ${h.orderCount} ${h.orderCount === 1 ? "order" : "orders"}`}
            />
            <span className="mt-1 truncate text-center text-[0.6875rem] text-muted-foreground">{h.hour}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function hourLabel(hour: number): string {
  if (hour === 0) return "12am";
  if (hour === 12) return "12pm";
  return hour < 12 ? `${hour}am` : `${hour - 12}pm`;
}
