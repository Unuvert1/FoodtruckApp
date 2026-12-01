"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { getTruckFromRequest } from "@/lib/tenant";
import { createOrder } from "@/lib/orders/createOrder";
import { markOrderPaid } from "@/lib/orders/markOrderPaid";
import { createPaymentLink, requestOrigin } from "@/lib/payments/startPayment";
import { paymentsEnabled } from "@/lib/stripe";
import { MAX_QUANTITY_PER_LINE, MAX_TIP_BPS } from "@/lib/pricing";
import { checkoutRateLimiter } from "@/lib/rate-limit";

// Only IDs, quantities, and the customer's details come from the browser.
// Every price is recomputed in lib/pricing.ts.
const placeOrderSchema = z.object({
  truckSlug: z.string().min(1).max(100),
  serviceId: z.string().min(1).max(50),
  pickupSlotId: z.string().min(1).max(50),
  tipBps: z.number().int().min(0).max(MAX_TIP_BPS),
  customerName: z.string().trim().min(1, "Enter a name for the order.").max(60),
  customerPhone: z
    .string()
    .trim()
    .max(30)
    .refine((p) => p.replace(/\D/g, "").length >= 10, "Enter a phone number with area code."),
  lines: z
    .array(
      z.object({
        menuItemId: z.string().min(1).max(50),
        optionIds: z.array(z.string().min(1).max(50)).max(20),
        quantity: z.number().int().min(1).max(MAX_QUANTITY_PER_LINE),
      })
    )
    .min(1, "Your order is empty.")
    .max(50),
});

/**
 * Who is asking, as well as a shared proxy can tell.
 *
 * x-forwarded-for is client-supplied and trivially spoofed, so this is not an
 * identity -- it raises the cost of exhausting a stop from free to tedious,
 * which with the hourly sweep that releases unpaid holds is proportionate.
 * Everything behind one NAT shares a bucket, which is why the limit is
 * generous rather than tight.
 */
async function callerKey(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip") || "unknown";
}

/** `payUrl` is Stripe's payment page; without it the order page shows a "Pay now" button instead. */
export type PlaceOrderResult = { ok: true; orderId: string; payUrl?: string } | { ok: false; error: string };

export async function placeOrder(input: z.input<typeof placeOrderSchema>): Promise<PlaceOrderResult> {
  const parsed = placeOrderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check your order and try again." };
  const { truckSlug, ...order } = parsed.data;

  const truck = await getTruckFromRequest(truckSlug);
  if (!truck) return { ok: false, error: "This truck doesn't exist." };

  // Creating an order reserves a pickup seat before anyone pays, so an
  // unthrottled checkout lets one caller sell out a stop for nothing. Keyed
  // per truck as well as per caller: one truck being hammered must not stop
  // another's customers ordering.
  const limit = checkoutRateLimiter.take(`${truck.id}:${await callerKey()}`);
  if (!limit.ok) {
    return { ok: false, error: "That is a lot of orders at once. Wait a moment and try again." };
  }

  const result = await createOrder({ ...order, truckId: truck.id, source: "WEB" });
  if (!result.ok) return result;

  // Without Stripe keys (local development) the order is treated as paid, as before.
  if (!paymentsEnabled()) {
    await markOrderPaid(truck.id, result.orderId);
    return { ok: true, orderId: result.orderId };
  }

  // Otherwise the order stays unpaid until Stripe's webhook confirms the payment. If Stripe can't be
  // reached right now, the customer lands on their order page, which has a "Pay now" button.
  try {
    const pay = await createPaymentLink({ truckId: truck.id, truckSlug: truck.slug, orderId: result.orderId, origin: await requestOrigin() });
    if (pay.ok) return { ok: true, orderId: result.orderId, payUrl: pay.url };
  } catch (error) {
    console.error("[stripe] couldn't start checkout", error);
  }
  return { ok: true, orderId: result.orderId };
}
