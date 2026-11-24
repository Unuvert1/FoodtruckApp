"use server";

// Order-detail mutations. Same discipline as the dashboard's actions.ts:
// requireTruckAccess() for the truck (never an ID from the browser) →
// Zod-validate the input → a lib/tenant.ts function scoped to that truck.
// Advance and cancel are reused from the shared dashboard actions file.

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { ActionResult } from "@/app/(dashboard)/dashboard/actions";
import { getOrderDetail, recordActivity, requireTruckAccess, voidOrderLineItem } from "@/lib/tenant";

const REASON_TEXT = {
  SOLD_OUT: "Sold out",
  CUSTOMER_REQUEST: "Customer asked",
  MISTAKE: "Mistake",
} as const;
import { refundNotice, refundThroughStripe } from "@/lib/orders/refund";

const id = z.string().min(1).max(50);

const voidLineSchema = z.object({
  orderId: id,
  lineItemId: id,
  reason: z.enum(["SOLD_OUT", "CUSTOMER_REQUEST", "MISTAKE"]),
  refund: z.boolean(),
});

export async function voidLineItem(input: z.input<typeof voidLineSchema>): Promise<ActionResult> {
  const { truck, userId, email } = await requireTruckAccess();
  const parsed = voidLineSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That item can't be removed." };

  const { orderId, lineItemId, reason, refund } = parsed.data;
  // voidOrderLineItem is gated on voidedAt: null, so a line can't be voided twice.
  // The dish name, read before it is voided, so the log says what was removed
  // rather than an id nobody can resolve later.
  const lineName =
    (await getOrderDetail(truck.id, orderId))?.lines.find((l) => l.id === lineItemId)?.name ?? null;
  const { outcome, cents } = await voidOrderLineItem(truck.id, orderId, lineItemId, {
    reason,
    refund,
    now: new Date(),
  });

  if (outcome !== "voided") {
    revalidatePath("/dashboard", "layout");
    revalidatePath(`/${truck.slug}`, "layout");
    if (outcome === "already") return { ok: false, error: "That item was already removed." };
    return { ok: false, error: "That item can't be removed anymore." };
  }

  // Keyed on the line, not the order: two different lines of the same order
  // refund separately, and retrying either one refunds it once.
  const refunded = await refundThroughStripe({
    truckId: truck.id,
    orderId,
    cents,
    key: `void:${lineItemId}`,
  });

  await recordActivity({
    truckId: truck.id,
    actorId: userId,
    actorEmail: email,
    action: "LINE_VOIDED",
    subject: lineName ?? "an item",
    amountCents: cents,
    detail: `${REASON_TEXT[reason]}. ${refundNotice(refunded)}`.trim(),
    orderId,
  });

  if (refunded.kind === "refunded") {
    await recordActivity({
      truckId: truck.id,
      actorId: userId,
      actorEmail: email,
      action: "REFUND_SENT",
      subject: lineName ?? "an item",
      amountCents: refunded.cents,
      orderId,
    });
  }
  if (refunded.kind === "failed") {
    await recordActivity({
      truckId: truck.id,
      actorId: userId,
      actorEmail: email,
      action: "REFUND_FAILED",
      subject: lineName ?? "an item",
      amountCents: cents,
      detail: refunded.message,
      orderId,
    });
  }

  revalidatePath("/dashboard", "layout");
  revalidatePath(`/${truck.slug}`, "layout");
  return { ok: true, notice: refundNotice(refunded) || undefined };
}
