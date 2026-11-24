import type { OrderView } from "@/lib/types";
import { formatTime } from "@/lib/time";

/**
 * The paper ticket for one order.
 *
 * Hidden on screen and laid out only for print, because a kitchen ticket is a
 * different document from the order screen: no colour, no status pills, no
 * money. What someone cooking needs is the number to call out, what to make,
 * and when it is wanted -- big enough to read from across a hot truck.
 *
 * Voided lines are shown struck through rather than dropped. A line removed
 * after the ticket was printed is exactly the thing the kitchen must notice.
 */
export function KitchenTicket({
  order,
  truckName,
  timezone,
}: {
  order: OrderView;
  truckName: string;
  timezone: string;
}) {
  const live = order.lines.filter((l) => !l.voidedAt);
  const voided = order.lines.filter((l) => l.voidedAt);

  return (
    <div data-print-region className="hidden print:block">
      <div style={{ fontFamily: "ui-sans-serif, system-ui, sans-serif", padding: "12px 4px", maxWidth: "80mm" }}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
          <span style={{ fontSize: "34px", fontWeight: 700, letterSpacing: "-0.02em" }}>{order.orderNumber}</span>
          <span style={{ fontSize: "13px" }}>{truckName}</span>
        </div>

        <div style={{ marginTop: "2px", fontSize: "15px", fontWeight: 600 }}>{order.customerName}</div>
        <div style={{ fontSize: "13px" }}>
          {order.pickupAt ? `Pickup ${formatTime(order.pickupAt, timezone)}` : "At the window"}
          {order.source === "COUNTER" && " · counter sale"}
        </div>

        <hr style={{ border: 0, borderTop: "1px solid #000", margin: "10px 0" }} />

        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {live.map((line) => (
            <li key={line.id} style={{ marginBottom: "10px" }}>
              <div style={{ display: "flex", gap: "10px", fontSize: "17px", fontWeight: 700 }}>
                <span style={{ minWidth: "28px" }}>{line.quantity}×</span>
                <span>{line.name}</span>
              </div>
              {line.modifiers.length > 0 && (
                <div style={{ marginLeft: "38px", fontSize: "14px" }}>{line.modifiers.join(", ")}</div>
              )}
            </li>
          ))}
        </ul>

        {voided.length > 0 && (
          <>
            <hr style={{ border: 0, borderTop: "1px dashed #000", margin: "10px 0" }} />
            <div style={{ fontSize: "13px", fontWeight: 700 }}>Removed — do not make</div>
            <ul style={{ listStyle: "none", margin: "4px 0 0", padding: 0 }}>
              {voided.map((line) => (
                <li key={line.id} style={{ fontSize: "14px", textDecoration: "line-through" }}>
                  {line.quantity}× {line.name}
                </li>
              ))}
            </ul>
          </>
        )}

        <hr style={{ border: 0, borderTop: "1px solid #000", margin: "10px 0" }} />
        <div style={{ fontSize: "12px" }}>
          Ordered {formatTime(order.placedAt, timezone)} · {live.reduce((n, l) => n + l.quantity, 0)} items
        </div>
      </div>
    </div>
  );
}
