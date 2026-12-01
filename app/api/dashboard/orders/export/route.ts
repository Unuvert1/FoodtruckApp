// Orders as a CSV, for a spreadsheet or an accountant.
//
// Takes the same query parameters as the Orders screen, so whatever a vendor
// has filtered to is what downloads: the button is a link to this route with
// the current search on it.

import { NextResponse, type NextRequest } from "next/server";
import { requireTruckAccess, searchOrders } from "@/lib/tenant";
import { zonedDateKey } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Enough for a season of trading; past this a vendor wants the database, not a file. */
const MAX_ROWS = 5000;

const COLUMNS = [
  "Order",
  "Placed",
  "Status",
  "Source",
  "Customer",
  "Phone",
  "Pickup",
  "Items",
  "Subtotal",
  "Tax",
  "Tip",
  "Total",
  "Refunded",
] as const;

/**
 * One CSV field.
 *
 * The leading apostrophe on anything starting =, +, - or @ is deliberate:
 * without it a spreadsheet treats the cell as a formula, and a customer name
 * is attacker-controlled text. Quotes are doubled, per RFC 4180.
 */
function field(value: string | number | null): string {
  if (value === null) return "";
  const text = String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** How the order arrived, and for a counter sale how it was paid. */
function sourceLabel(order: { source: string; tender: string | null }): string {
  if (order.source !== "COUNTER") return "Online";
  return order.tender ? `Window (${order.tender.toLowerCase()})` : "Window";
}

function parseDate(value: string | null): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export async function GET(request: NextRequest) {
  const { truck } = await requireTruckAccess();
  const params = request.nextUrl.searchParams;

  const sourceParam = params.get("source");
  const { orders } = await searchOrders(truck.id, {
    query: params.get("q") ?? undefined,
    from: parseDate(params.get("from")),
    to: parseDate(params.get("to")),
    source: sourceParam === "WEB" || sourceParam === "COUNTER" ? sourceParam : undefined,
    take: MAX_ROWS,
  });

  const rows = orders.map((order) =>
    [
      order.orderNumber,
      order.placedAt,
      order.status,
      sourceLabel(order),
      order.customerName,
      order.customerPhone,
      order.pickupAt,
      // Voided lines are left out: they are not what the customer took away.
      order.lines
        .filter((line) => !line.voidedAt)
        .map((line) => `${line.quantity}x ${line.name}`)
        .join("; "),
      // Cents, not dollars: a spreadsheet reading "12.30" as a date is a
      // recurring way for figures to go wrong, and the header says so.
      order.subtotalCents,
      order.taxCents,
      order.tipCents,
      order.totalCents,
      order.refundedCents,
    ].map(field).join(",")
  );

  const header = COLUMNS.map((c) => field(MONEY.has(c) ? `${c} (cents)` : c)).join(",");
  // A BOM so Excel opens UTF-8 names correctly rather than as mojibake.
  const csv = `﻿${header}\n${rows.join("\n")}\n`;

  const filename = `orders-${truck.slug}-${zonedDateKey(new Date(), truck.timezone)}.csv`;
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

const MONEY = new Set<string>(["Subtotal", "Tax", "Tip", "Total", "Refunded"]);
