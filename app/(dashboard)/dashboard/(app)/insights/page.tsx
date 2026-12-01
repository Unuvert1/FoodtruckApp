import Link from "next/link";
import { getInsights, requireTruckAccess } from "@/lib/tenant";
import { formatCents } from "@/lib/money";
import type { InsightsRange } from "@/lib/types";
import { ByHour, DailySales, TopItems } from "@/components/dashboard/insights/charts";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata = { title: "Insights" };

const RANGES: InsightsRange[] = [7, 14, 30];

type Props = { searchParams: Promise<{ days?: string }> };

/** The range lives in the URL, so a view can be reloaded or sent to someone. */
function rangeFrom(param: string | undefined): InsightsRange {
  const n = Number(param);
  return RANGES.includes(n as InsightsRange) ? (n as InsightsRange) : 14;
}

export default async function InsightsPage({ searchParams }: Props) {
  const { truck } = await requireTruckAccess();
  const { days: daysParam } = await searchParams;
  const rangeDays = rangeFrom(daysParam);

  const insights = await getInsights(truck.id, truck.timezone, rangeDays, new Date());
  const { totals, previous, days } = insights;

  // Formatting a day key is a presentation job, and it belongs to the truck's
  // timezone, not the browser's. Noon avoids a key landing on the wrong side of
  // a DST boundary when it is parsed back.
  const dateOf = (dayKey: string) => new Date(`${dayKey}T12:00:00Z`);
  const dayLabelOf = (dayKey: string) =>
    new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(dateOf(dayKey));
  const weekdayOf = (dayKey: string) =>
    new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" }).format(dateOf(dayKey));

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-[1.75rem] font-semibold tracking-[-0.02em]">Insights</h1>

        <nav aria-label="Range" className="flex gap-1 rounded-xl bg-surface p-1">
          {RANGES.map((n) => (
            <Link
              key={n}
              href={`/dashboard/insights?days=${n}`}
              aria-current={n === rangeDays ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center rounded-lg px-3 text-[0.9375rem] font-semibold outline-none focus-visible:ring-4 focus-visible:ring-foreground/30",
                n === rangeDays ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {n} days
            </Link>
          ))}
        </nav>
      </div>

      {totals.orderCount === 0 ? (
        <section className="mt-6 rounded-2xl bg-surface px-5 py-8">
          <p className="text-[1.0625rem] font-medium">No orders in the last {rangeDays} days.</p>
          <p className="mt-2 max-w-prose text-muted-foreground">
            Figures appear here once you have taken orders. Sales at the window count too.
          </p>
          <Link
            href="/dashboard/pos"
            className="mt-4 inline-flex h-12 items-center rounded-xl bg-foreground px-5 font-bold text-background outline-none focus-visible:ring-4 focus-visible:ring-foreground/30"
          >
            Open POS
          </Link>
        </section>
      ) : (
        <>
          <section aria-label="Totals" className="mt-6 rounded-2xl bg-surface px-5 py-5">
            <dl className="flex flex-wrap gap-x-10 gap-y-4">
              <Figure label="Taken" value={formatCents(totals.netCents)} sub={trend(totals.netCents, previous.netCents)} />
              <Figure
                label={totals.orderCount === 1 ? "Order" : "Orders"}
                value={String(totals.orderCount)}
                sub={trend(totals.orderCount, previous.orderCount)}
              />
              <Figure label="Average order" value={formatCents(totals.averageOrderCents)} />
              <Figure
                label="Online"
                value={formatCents(totals.onlineCents)}
                sub={`${formatCents(totals.counterCents)} at the window`}
              />
              {/* Neither of these is the truck's to keep, so they are shown
                  apart from "Taken" rather than folded into it. */}
              {totals.tipCents > 0 && (
                <Figure label="Tips" value={formatCents(totals.tipCents)} sub="Split at close" />
              )}
              {totals.taxCents > 0 && <Figure label="Tax collected" value={formatCents(totals.taxCents)} />}
              {totals.refundedCents > 0 && <Figure label="Refunded" value={formatCents(totals.refundedCents)} />}
            </dl>
          </section>

          <div className="mt-4 space-y-4">
            <DailySales days={days} dayLabelOf={dayLabelOf} weekdayOf={weekdayOf} />
            <div className="grid gap-4 md:grid-cols-2">
              <TopItems items={insights.topItems} />
              <ByHour hours={insights.byHour} />
            </div>
          </div>

          <p className="mt-4 text-[0.8125rem] text-muted-foreground">
            Figures are net of refunds, in {truck.timezone.replace(/_/g, " ")}. Cancelled and unpaid orders are
            left out.{" "}
            <Link href="/dashboard/orders" className="underline underline-offset-2">
              Search individual orders
            </Link>
            .
          </p>
        </>
      )}
    </main>
  );
}

/**
 * Against the same length of time immediately before. Returns nothing when
 * there is no earlier period to compare with, rather than claiming a rise from
 * zero on a truck's first week.
 */
function trend(now: number, before: number): string | undefined {
  if (before <= 0) return undefined;
  const change = Math.round(((now - before) / before) * 100);
  if (change === 0) return "Level on the period before";
  return `${change > 0 ? "Up" : "Down"} ${Math.abs(change)}% on the period before`;
}

function Figure({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div>
      <dt className="text-[0.9375rem] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-[1.75rem] font-semibold tabular-nums tracking-[-0.02em]">{value}</dd>
      {sub && <p className="mt-0.5 text-[0.8125rem] text-muted-foreground">{sub}</p>}
    </div>
  );
}
