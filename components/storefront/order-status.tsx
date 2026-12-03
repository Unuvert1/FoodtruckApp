import Link from "next/link";
import { Check } from "lucide-react";
import type { Location, OrderStatus as Status, OrderView, Truck } from "@/lib/types";
import { formatCents } from "@/lib/money";
import { directionsUrl } from "@/lib/service";
import { formatDayLabel, formatTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { OrderActions } from "@/components/storefront/order-actions";
import { ReadyAlert } from "@/components/storefront/ready-alert";
import { RefreshStatus } from "@/components/storefront/refresh-status";

// Customer-facing progress, in the order it happens. Each kitchen status gets
// its own step; ACCEPTED is legacy and shares the "Being prepared" step.
const STEPS: { label: string; statuses: Status[] }[] = [
  { label: "Order sent", statuses: ["PAID"] },
  { label: "Being prepared", statuses: ["ACCEPTED", "PREPARING"] },
  { label: "Ready at the window", statuses: ["READY"] },
  { label: "Picked up", statuses: ["PICKED_UP"] },
];

// The one line under the truck name: this is what changes when the truck taps Accept.
const HEADLINE: Partial<Record<Status, (name: string) => string>> = {
  PAID: (n) => `Thanks, ${n}. Waiting for the truck to confirm.`,
  ACCEPTED: (n) => `${n}, the truck has your order — it's being made.`,
  PREPARING: (n) => `${n}, the truck has your order — it's being made.`,
  READY: (n) => `${n}, your order is ready.`,
  PICKED_UP: (n) => `Thanks, ${n}. Enjoy.`,
};

type Props = {
  truck: Truck;
  order: OrderView;
  location: Location;
  /** Set while the page is polling, so the customer can see how fresh the status is. */
  refresh?: { renderedAt: string; seconds: number };
};

export function OrderStatus({ truck, order, location, refresh }: Props) {
  const tz = truck.timezone;
  const cancelled = order.status === "CANCELLED" || order.status === "REFUNDED";
  const current = STEPS.findIndex((s) => s.statuses.includes(order.status));
  const headline = HEADLINE[order.status]?.(order.customerName) ?? `Thanks, ${order.customerName}.`;

  return (
    <main className="mx-auto max-w-2xl pb-16 md:max-w-3xl lg:max-w-4xl">
      {/* The page refreshes itself while the order is active. This tells screen reader users when the status moves. */}
      <p role="status" className="sr-only">
        {cancelled ? "Order cancelled." : current >= 0 ? `Order status: ${STEPS[current].label}.` : ""}
      </p>
      <section className="border-b-2 border-ink bg-brand px-4 pt-8 pb-8 text-brand-foreground sm:rounded-b-3xl sm:border-x-2">
        <p className="boxed-sm inline-block rounded-lg bg-brand-foreground px-3 py-1.5 font-street text-lg font-extrabold tracking-tight text-brand">{truck.name}</p>
        <p className="mt-8 text-base font-medium">{headline}</p>
        <p className="mt-1 text-[0.9375rem] opacity-90">Your order number is</p>
        <h1 className="font-street text-[clamp(6rem,34vw,10rem)] leading-[0.85] font-extrabold tabular-nums">
          {order.orderNumber}
        </h1>
        <p className="mt-3 text-[0.9375rem] opacity-90">Show this number at the pickup window.</p>
      </section>

      <ReadyAlert orderId={order.id} orderNumber={order.orderNumber} truckName={truck.name} status={order.status} />

      <div className="md:grid md:grid-cols-2 md:items-start md:gap-x-4">
        <div>
          <section className="px-4 pt-8">
            <h2 className="font-street text-[1.5rem] leading-tight font-extrabold tracking-tight">Pickup</h2>
            <div className="mt-3 boxed rounded-2xl bg-surface p-4">
              {/* Always set here: a counter sale has no customer status page. */}
              {order.pickupAt && (
                <p className="font-street text-[1.75rem] leading-none font-bold tabular-nums">
                  {formatDayLabel(order.pickupAt, tz)}, {formatTime(order.pickupAt, tz)}
                </p>
              )}
              <p className="mt-2 font-semibold">{location.name}</p>
              <p className="text-sm text-muted-foreground">
                {location.addressLine}, {location.city}{" "}
                {/* The one place directions matter most: they're walking to the truck now. */}
                <a
                  href={directionsUrl(location)}
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-foreground underline underline-offset-4 outline-none focus-visible:rounded-sm focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  Directions<span className="sr-only"> (opens in a new tab)</span>
                </a>
              </p>
              {location.notes && <p className="mt-1.5 text-sm text-muted-foreground">{location.notes}</p>}
            </div>
            {!cancelled && order.pickupAt && (
              <div className="mt-4">
                <OrderActions
                  orderId={order.id}
                  orderNumber={order.orderNumber}
                  truckName={truck.name}
                  pickupAt={order.pickupAt}
                  locationName={location.name}
                  address={`${location.addressLine}, ${location.city}`}
                />
              </div>
            )}
          </section>

          <section className="px-4 pt-8">
            <h2 className="font-street text-[1.5rem] leading-tight font-extrabold tracking-tight">Status</h2>
            {refresh && <RefreshStatus renderedAt={refresh.renderedAt} seconds={refresh.seconds} />}
            {cancelled ? (
              <p className="mt-3 boxed rounded-2xl bg-surface p-4">
                This order was cancelled. If you were charged, you&apos;ll be refunded. Questions? Ask at the window.
              </p>
            ) : (
              <ol className="mt-3 boxed rounded-2xl bg-surface p-4">
                {STEPS.map((step, i) => {
                  const done = i <= current;
                  return (
                    <li key={step.label} className="relative flex items-center gap-3 pb-5 last:pb-0">
                      {i < STEPS.length - 1 && (
                        <span
                          aria-hidden
                          className={cn("absolute top-7 bottom-0 left-[0.8125rem] w-0.5", i < current ? "bg-brand" : "bg-border")}
                        />
                      )}
                      <span
                        className={cn(
                          "relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                          done ? "bg-brand text-brand-foreground" : "bg-background text-muted-foreground ring-1 ring-border"
                        )}
                      >
                        {done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                      </span>
                      <span className={cn(done ? "font-semibold" : "text-muted-foreground")}>
                        {step.label}
                        {i === current ? (
                          <span className="sr-only"> (current step)</span>
                        ) : (
                          done && <span className="sr-only"> (done)</span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
            {!cancelled && order.autoCompletedAt && (
              <p className="mt-3 text-sm text-muted-foreground">
                We closed this order automatically 30 minutes after it was ready. If you didn&apos;t collect it, ask at the window.
              </p>
            )}
          </section>

        </div>
        <div>
          <section className="px-4 pt-8">
            <h2 className="font-street text-[1.5rem] leading-tight font-extrabold tracking-tight">Receipt</h2>
            <div className="mt-3 boxed rounded-2xl bg-surface p-4 text-[0.9375rem]">
              <ul className="divide-y divide-border">
                {order.lines.map((line) => (
                  <li key={line.id} className="flex justify-between gap-4 py-2.5 first:pt-0">
                    <div>
                      <p>
                        <span className="tabular-nums">{line.quantity}×</span> {line.name}
                      </p>
                      {line.modifiers.length > 0 && (
                        <p className="text-sm text-muted-foreground">{line.modifiers.join(", ")}</p>
                      )}
                    </div>
                    <p className="tabular-nums">{formatCents(line.lineTotalCents)}</p>
                  </li>
                ))}
              </ul>
              <dl className="mt-2 space-y-1.5 border-t border-border pt-3 tabular-nums">
                <ReceiptRow label="Subtotal" cents={order.subtotalCents} />
                <ReceiptRow label="Tax" cents={order.taxCents} />
                <ReceiptRow label="Tip" cents={order.tipCents} />
                <div className="flex justify-between pt-1 font-semibold">
                  <dt>Total</dt>
                  <dd>{formatCents(order.totalCents)}</dd>
                </div>
              </dl>
            </div>
          </section>

        </div>
      </div>

      <p className="px-4 pt-8">
        <Link href={`/${truck.slug}`} className="font-bold text-brand underline underline-offset-4">
          Back to {truck.name}
        </Link>
      </p>
    </main>
  );
}

function ReceiptRow({ label, cents }: { label: string; cents: number }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{formatCents(cents)}</dd>
    </div>
  );
}
