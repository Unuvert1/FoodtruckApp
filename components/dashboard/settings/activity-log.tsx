import Link from "next/link";
import type { ActivityEntry } from "@/lib/types";
import { formatCents } from "@/lib/money";
import { Section } from "@/components/dashboard/settings/section";

/**
 * Who did the consequential things.
 *
 * Staff can cancel orders and send refunds, and until this existed nothing
 * recorded which of them did. Read-only on purpose: nothing in the app edits
 * or deletes a row, because a record that can be rewritten answers no question
 * worth asking.
 */
const ACTION_LABEL: Record<ActivityEntry["action"], string> = {
  ORDER_CANCELLED: "Cancelled an order",
  LINE_VOIDED: "Removed an item",
  STOP_CANCELLED: "Cancelled a stop",
  REFUND_SENT: "Sent a refund",
  REFUND_FAILED: "A refund failed",
  REFUND_EXTERNAL: "Refunded in Stripe",
};

export function ActivityLog({ entries, timeZone }: { entries: ActivityEntry[]; timeZone: string }) {
  const when = (iso: string) =>
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));

  return (
    <div className="space-y-6">
      <Section
        title="Activity"
        description="Cancellations, removed items and refunds — who did them and when. This list cannot be edited."
      >
        {entries.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            Nothing yet. Cancellations and refunds will appear here as they happen.
          </p>
        ) : (
          entries.map((entry) => (
            <div key={entry.id} className="px-5 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="text-base font-medium">
                  {ACTION_LABEL[entry.action]} ·{" "}
                  {entry.orderId ? (
                    <Link
                      href={`/dashboard/orders/${entry.orderId}`}
                      className="underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      {entry.subject}
                    </Link>
                  ) : (
                    entry.subject
                  )}
                </p>
                {entry.amountCents !== null && entry.amountCents !== 0 && (
                  <span className="shrink-0 text-base font-semibold tabular-nums">
                    {formatCents(entry.amountCents)}
                  </span>
                )}
              </div>

              <p className="mt-0.5 text-sm text-muted-foreground">
                {actorName(entry)} · {when(entry.createdAt)}
              </p>

              {entry.detail && <p className="mt-1 text-sm text-muted-foreground">{entry.detail}</p>}
            </div>
          ))
        )}
      </Section>
    </div>
  );
}

/**
 * Stripe is named outright rather than dressed up as a person: a refund issued
 * from its dashboard was nobody on the team, and saying otherwise would make
 * the log lie about the one thing it exists to answer.
 */
function actorName(entry: ActivityEntry): string {
  if (entry.actorId === "stripe") return "Stripe";
  return entry.actorEmail ?? `Member ${entry.actorId.slice(-6)}`;
}
