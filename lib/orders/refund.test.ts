import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const db = vi.hoisted(() => ({
  prisma: {
    order: { findFirst: vi.fn(), updateMany: vi.fn() },
  },
}));
vi.mock("@/lib/db", () => db);

const stripeMod = vi.hoisted(() => ({
  refundsCreate: vi.fn(),
  paymentsEnabled: vi.fn(),
}));
vi.mock("@/lib/stripe", () => ({
  paymentsEnabled: stripeMod.paymentsEnabled,
  getStripe: () => ({ refunds: { create: stripeMod.refundsCreate } }),
}));

import { refundNotice, refundThroughStripe } from "@/lib/orders/refund";

/** A $20.00 web order, charged through Stripe, nothing refunded yet. */
const WEB_ORDER = {
  stripePaymentIntentId: "pi_123",
  totalCents: 2000,
  stripeRefundedCents: 0,
};

const call = (over: Partial<Parameters<typeof refundThroughStripe>[0]> = {}) =>
  refundThroughStripe({ truckId: "t1", orderId: "o1", cents: 500, key: "void:line1", ...over });

beforeEach(() => {
  vi.resetAllMocks();
  stripeMod.paymentsEnabled.mockReturnValue(true);
  db.prisma.order.findFirst.mockResolvedValue(WEB_ORDER);
  db.prisma.order.updateMany.mockResolvedValue({ count: 1 });
  stripeMod.refundsCreate.mockResolvedValue({ id: "re_1", status: "succeeded" });
});

describe("refundThroughStripe", () => {
  it("refunds the asked-for amount against the order's payment intent", async () => {
    expect(await call({ cents: 500 })).toEqual({ kind: "refunded", cents: 500 });

    const [body] = stripeMod.refundsCreate.mock.calls[0];
    expect(body).toEqual({ payment_intent: "pi_123", amount: 500 });
  });

  it("sends an idempotency key built from the order and the thing refunded", async () => {
    await call({ orderId: "o9", key: "void:line7" });

    const [, options] = stripeMod.refundsCreate.mock.calls[0];
    expect(options).toEqual({ idempotencyKey: "refund:o9:void:line7" });
  });

  it("gives two lines of the same order different keys, so both refund", async () => {
    await call({ key: "void:lineA" });
    await call({ key: "void:lineB" });

    const keys = stripeMod.refundsCreate.mock.calls.map((c) => c[1].idempotencyKey);
    expect(new Set(keys).size).toBe(2);
  });

  it("uses the same key for the same cancellation twice, so Stripe pays once", async () => {
    await call({ key: "cancel:o1" });
    await call({ key: "cancel:o1" });

    const keys = stripeMod.refundsCreate.mock.calls.map((c) => c[1].idempotencyKey);
    expect(keys[0]).toBe(keys[1]);
  });

  it("records what moved, conditioned on the figure it read", async () => {
    await call({ cents: 500 });

    expect(db.prisma.order.updateMany).toHaveBeenCalledWith({
      where: { id: "o1", truckId: "t1", stripeRefundedCents: 0 },
      data: { stripeRefundedCents: 500 },
    });
  });

  it("never asks Stripe for more than the charge has left", async () => {
    db.prisma.order.findFirst.mockResolvedValue({ ...WEB_ORDER, stripeRefundedCents: 1800 });

    expect(await call({ cents: 500 })).toEqual({ kind: "refunded", cents: 200 });
    expect(stripeMod.refundsCreate.mock.calls[0][0].amount).toBe(200);
  });

  it("does nothing once the whole charge has been sent back", async () => {
    db.prisma.order.findFirst.mockResolvedValue({ ...WEB_ORDER, stripeRefundedCents: 2000 });

    expect(await call()).toEqual({ kind: "nothing-to-refund" });
    expect(stripeMod.refundsCreate).not.toHaveBeenCalled();
  });

  it("treats a counter sale as not charged: no payment intent to refund", async () => {
    db.prisma.order.findFirst.mockResolvedValue({ ...WEB_ORDER, stripePaymentIntentId: null });

    expect(await call()).toEqual({ kind: "not-charged" });
    expect(stripeMod.refundsCreate).not.toHaveBeenCalled();
  });

  it("leaves local development alone when there are no Stripe keys", async () => {
    stripeMod.paymentsEnabled.mockReturnValue(false);

    expect(await call()).toEqual({ kind: "not-charged" });
    expect(stripeMod.refundsCreate).not.toHaveBeenCalled();
  });

  it("refuses a zero or negative amount without troubling Stripe", async () => {
    expect(await call({ cents: 0 })).toEqual({ kind: "nothing-to-refund" });
    expect(await call({ cents: -100 })).toEqual({ kind: "nothing-to-refund" });
    expect(stripeMod.refundsCreate).not.toHaveBeenCalled();
  });

  it("reports a Stripe error and records nothing", async () => {
    stripeMod.refundsCreate.mockRejectedValue(new Error("card_declined"));

    expect(await call()).toEqual({ kind: "failed", message: "card_declined" });
    expect(db.prisma.order.updateMany).not.toHaveBeenCalled();
  });

  it("treats a refund Stripe reports as failed as money that did not move", async () => {
    stripeMod.refundsCreate.mockResolvedValue({ id: "re_2", status: "failed" });

    expect((await call()).kind).toBe("failed");
    expect(db.prisma.order.updateMany).not.toHaveBeenCalled();
  });

  it("accepts a pending refund: Stripe has it, and will not send it twice", async () => {
    stripeMod.refundsCreate.mockResolvedValue({ id: "re_3", status: "pending" });

    expect(await call({ cents: 500 })).toEqual({ kind: "refunded", cents: 500 });
  });

  it("still reports the refund when a concurrent write beat it to the record", async () => {
    db.prisma.order.updateMany.mockResolvedValue({ count: 0 });

    expect(await call({ cents: 500 })).toEqual({ kind: "refunded", cents: 500 });
  });

  it("does nothing for an order belonging to another truck", async () => {
    db.prisma.order.findFirst.mockResolvedValue(null);

    expect(await call()).toEqual({ kind: "nothing-to-refund" });
    expect(stripeMod.refundsCreate).not.toHaveBeenCalled();
  });
});

describe("refundNotice", () => {
  it("names the amount that went back", () => {
    expect(refundNotice({ kind: "refunded", cents: 1250 })).toContain("$12.50");
  });

  it("tells the vendor to settle a cash sale at the window", () => {
    expect(refundNotice({ kind: "not-charged" })).toContain("window");
  });

  it("passes on why a refund failed", () => {
    expect(refundNotice({ kind: "failed", message: "card_declined" })).toContain("card_declined");
  });

  it("says nothing when there was nothing to refund", () => {
    expect(refundNotice({ kind: "nothing-to-refund" })).toBe("");
  });
});
