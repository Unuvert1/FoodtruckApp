// Sending money back. The counterpart to markOrderPaid: that one records a
// charge Stripe already took, this one asks Stripe to return some of it.
//
// Two rules shape everything below.
//
// 1. The Stripe call never runs inside a database transaction. A network call
//    holding a row lock is bad on its own, but the real danger is a rollback
//    after the money has already moved — the refund would be invisible and
//    would be issued again on the next attempt.
// 2. Every refund carries an idempotency key derived from what is being
//    refunded, never from the clock. Stripe then collapses a retry, a double
//    tap and a replayed action into one refund. This mirrors the rule the
//    webhook already follows in the other direction.

import "server-only";
import { prisma } from "@/lib/db";
import { getStripe, paymentsEnabled } from "@/lib/stripe";

export type RefundOutcome =
  /** Stripe sent the money back. */
  | { kind: "refunded"; cents: number }
  /** Nothing was charged through Stripe: a cash sale, or no keys configured.
   *  The amount stays recorded against the order and is settled at the window. */
  | { kind: "not-charged" }
  /** Already fully refunded, or the amount was zero. */
  | { kind: "nothing-to-refund" }
  /** Stripe refused. The order's Stripe total is left untouched. */
  | { kind: "failed"; message: string };

export type RefundInput = {
  truckId: string;
  orderId: string;
  /** Integer cents to send back. Capped at what is still refundable. */
  cents: number;
  /**
   * Stable identifier for *this* refund, so retrying it cannot refund twice.
   * Use the thing being refunded: `cancel:<orderId>`, `void:<lineItemId>`.
   * Never include a timestamp — that defeats the whole mechanism.
   */
  key: string;
};

/**
 * Refunds through Stripe and records what actually moved.
 *
 * Returns rather than throws: a refund failing must not undo the cancellation
 * or the void that prompted it. The customer has been told their item is gone,
 * and that has to stay true even when Stripe is having a bad day. The caller
 * surfaces the outcome so a human can settle it by hand.
 */
export async function refundThroughStripe(input: RefundInput): Promise<RefundOutcome> {
  const { truckId, orderId, cents, key } = input;
  if (cents <= 0) return { kind: "nothing-to-refund" };

  const order = await prisma.order.findFirst({
    where: { id: orderId, truckId },
    select: { stripePaymentIntentId: true, totalCents: true, stripeRefundedCents: true },
  });
  if (!order) return { kind: "nothing-to-refund" };

  // A counter sale was never charged through Stripe, and neither was anything
  // placed before the keys existed. Both are settled at the window.
  if (!paymentsEnabled() || !order.stripePaymentIntentId) return { kind: "not-charged" };

  // Never ask Stripe for more than the charge has left. Voiding every line of
  // an order and then cancelling it would otherwise overshoot the total.
  const refundable = order.totalCents - order.stripeRefundedCents;
  if (refundable <= 0) return { kind: "nothing-to-refund" };
  const amount = Math.min(cents, refundable);

  let refundedId: string;
  try {
    const refund = await getStripe().refunds.create(
      { payment_intent: order.stripePaymentIntentId, amount },
      { idempotencyKey: `refund:${orderId}:${key}` }
    );
    // A refund can come back pending; it is still money committed to leaving,
    // and Stripe will not send it twice under the same key. Only an outright
    // failure means nothing moved.
    if (refund.status === "failed") {
      return { kind: "failed", message: "Stripe could not complete the refund." };
    }
    refundedId = refund.id;
  } catch (error) {
    const message = error instanceof Error ? error.message : "The refund could not be sent.";
    console.error("[refund] Stripe refused", { orderId, key, message });
    return { kind: "failed", message };
  }

  // Recorded only after Stripe has it, and conditioned on the figure we read,
  // so two refunds racing cannot both add to a stale number.
  const { count } = await prisma.order.updateMany({
    where: { id: orderId, truckId, stripeRefundedCents: order.stripeRefundedCents },
    data: { stripeRefundedCents: order.stripeRefundedCents + amount },
  });
  if (count !== 1) {
    // Another refund landed first. The money is right either way; the figure
    // will be reconciled from Stripe rather than guessed at here.
    console.warn("[refund] concurrent update, not recorded", { orderId, key, refundedId });
  }

  return { kind: "refunded", cents: amount };
}

/** What a vendor is told after a refund attempt. Empty when there is nothing to say. */
export function refundNotice(outcome: RefundOutcome): string {
  switch (outcome.kind) {
    case "refunded":
      return `${formatCents(outcome.cents)} refunded to the customer's card.`;
    case "not-charged":
      return "Nothing was charged online, so hand the money back at the window.";
    case "failed":
      return `The card refund did not go through: ${outcome.message} Settle it at the window.`;
    case "nothing-to-refund":
      return "";
  }
}

function formatCents(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
