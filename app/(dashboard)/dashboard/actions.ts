"use server";

// Every dashboard mutation. Each one: requireTruckAccess() for the truck
// (never an ID from the browser) → Zod-validate the input → a lib/tenant.ts
// function that scopes the write to that truck.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { DEMO_JOIN_ALLOWED, getUserEmail, getUserId } from "@/lib/dev-auth";
import {
  advanceOrderStatus,
  cancelOrder,
  createMenuItem,
  createSection,
  createTruckForUser,
  getOrderStatus,
  isSlugTaken,
  isUniqueViolation,
  addStarterMenu,
  getOrderDetail,
  joinDemoTruck,
  recordActivity,
  requireTruckAccess,
  setItemArchived,
  setItemAvailability,
  updateMenuItem,
  userHasTruck,
} from "@/lib/tenant";
import { NEXT_STATUS } from "@/lib/orders/status";
import { refundNotice, refundThroughStripe } from "@/lib/orders/refund";
import { parseDollarsToCents } from "@/lib/money";
import { slugSchema } from "@/lib/slug";

/** `notice` is for something the vendor should know that is not a failure —
 * a refund that could not be sent, say, on an order that did cancel. */
export type ActionResult = { ok: true; notice?: string } | { ok: false; error: string };

const id = z.string().min(1).max(50);
const fail = (error: string): ActionResult => ({ ok: false, error });

function refresh(truckSlug: string) {
  revalidatePath("/dashboard", "layout");
  revalidatePath(`/${truckSlug}`, "layout");
}

// ─── Orders ────────────────────────────────────────────────────────────────

const advanceSchema = z.object({ orderId: id, from: z.enum(["PAID", "ACCEPTED", "PREPARING", "READY"]) });

export async function advanceOrder(input: z.input<typeof advanceSchema>): Promise<ActionResult> {
  const { truck } = await requireTruckAccess();
  const parsed = advanceSchema.safeParse(input);
  if (!parsed.success) return fail("That order can't be updated.");
  const { orderId, from } = parsed.data;

  const to = NEXT_STATUS[from];
  const moved = await advanceOrderStatus(truck.id, orderId, from, to);
  refresh(truck.slug);
  if (moved) return { ok: true };
  // The 30-minute sweep (or another tab) may have already put it there.
  if ((await getOrderStatus(truck.id, orderId)) === to) return { ok: true };
  return fail("This order was already updated. The queue has been refreshed.");
}

export async function cancelOrderAction(orderId: string): Promise<ActionResult> {
  const { truck, userId, email } = await requireTruckAccess();
  if (!id.safeParse(orderId).success) return fail("That order can't be cancelled.");

  // Read before cancelling: the number is what a human recognises in a log.
  const orderNumber = (await getOrderDetail(truck.id, orderId))?.orderNumber ?? null;
  const { cancelled, refundCents } = await cancelOrder(truck.id, orderId);
  if (!cancelled) {
    refresh(truck.slug);
    return fail("This order can't be cancelled anymore.");
  }

  // Outside the transaction above, and keyed on the order, so cancelling twice
  // (two tabs, a retry) sends the money back once.
  const outcome = await refundThroughStripe({
    truckId: truck.id,
    orderId,
    cents: refundCents,
    key: `cancel:${orderId}`,
  });

  // Who cancelled it, and what happened to the money. Staff can do both.
  await recordActivity({
    truckId: truck.id,
    actorId: userId,
    actorEmail: email,
    action: "ORDER_CANCELLED",
    subject: orderNumber ?? "an order",
    amountCents: refundCents,
    detail: refundNotice(outcome),
    orderId,
  });
  // Money that moved gets its own line, so the log answers "what left the
  // account" without anyone reading prose.
  if (outcome.kind === "refunded") {
    await recordActivity({
      truckId: truck.id,
      actorId: userId,
      actorEmail: email,
      action: "REFUND_SENT",
      subject: orderNumber ?? "an order",
      amountCents: outcome.cents,
      orderId,
    });
  }
  if (outcome.kind === "failed") {
    await recordActivity({
      truckId: truck.id,
      actorId: userId,
      actorEmail: email,
      action: "REFUND_FAILED",
      subject: orderNumber ?? "an order",
      amountCents: refundCents,
      detail: outcome.message,
      orderId,
    });
  }

  refresh(truck.slug);
  // The order is cancelled either way. A refund that did not go through is
  // something the vendor needs told, not a reason to pretend the cancel failed.
  return { ok: true, notice: refundNotice(outcome) || undefined };
}

// ─── Stock & menu ──────────────────────────────────────────────────────────

export async function setStock(input: { itemId: string; isAvailable: boolean }): Promise<ActionResult> {
  const { truck } = await requireTruckAccess();
  const parsed = z.object({ itemId: id, isAvailable: z.boolean() }).safeParse(input);
  if (!parsed.success) return fail("That item can't be updated.");

  const updated = await setItemAvailability(truck.id, parsed.data.itemId, parsed.data.isAvailable);
  refresh(truck.slug);
  return updated ? { ok: true } : fail("That item no longer exists.");
}

const itemSchema = z.object({
  itemId: id.optional(),
  sectionId: id,
  name: z.string().trim().min(1, "Give the item a name.").max(80, "Keep the name under 80 characters."),
  description: z.string().trim().max(300, "Keep the description under 300 characters."),
  price: z.string().max(20),
  // Only a URL this app issued. /api/uploads returns /api/photos/<id>; anything
  // else means the value didn't come from our upload route.
  imageUrl: z
    .string()
    .regex(/^\/api\/photos\/[a-z0-9]{1,40}$/)
    .nullable(),
  isAvailable: z.boolean(),
});

export type SaveItemResult = ActionResult | { ok: false; error: string; field: "name" | "description" | "price" };

export async function saveMenuItem(input: z.input<typeof itemSchema>): Promise<SaveItemResult> {
  const { truck } = await requireTruckAccess();
  const parsed = itemSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue?.path[0];
    return field === "name" || field === "description"
      ? { ok: false, error: issue.message, field }
      : fail("Check the item's details and try again.");
  }

  const priceCents = parseDollarsToCents(parsed.data.price);
  if (priceCents === null || priceCents > 100_000) {
    return { ok: false, error: "Enter a price like 12.50.", field: "price" };
  }

  const { itemId, sectionId, name, description, imageUrl, isAvailable } = parsed.data;
  const data = { sectionId, name, description, imageUrl, isAvailable, priceCents };
  const saved = itemId ? await updateMenuItem(truck.id, itemId, data) : await createMenuItem(truck.id, data);
  refresh(truck.slug);
  return saved ? { ok: true } : fail("That section or item no longer exists.");
}

export async function setArchived(input: { itemId: string; archived: boolean }): Promise<ActionResult> {
  const { truck } = await requireTruckAccess();
  const parsed = z.object({ itemId: id, archived: z.boolean() }).safeParse(input);
  if (!parsed.success) return fail("That item can't be updated.");

  const updated = await setItemArchived(truck.id, parsed.data.itemId, parsed.data.archived);
  refresh(truck.slug);
  return updated ? { ok: true } : fail("That item no longer exists.");
}

export async function addSection(name: string): Promise<ActionResult> {
  const { truck } = await requireTruckAccess();
  const parsed = z.string().trim().min(1, "Give the section a name.").max(40).safeParse(name);
  if (!parsed.success) return fail(parsed.error.issues[0].message);

  const created = await createSection(truck.id, parsed.data);
  refresh(truck.slug);
  return created ? { ok: true } : fail("Your truck doesn't have a menu yet.");
}

/**
 * Fills an empty menu with something to edit. Owner-only and refuses on a
 * truck that already has items, so it can never overwrite real work.
 */
export async function addStarterMenuAction(): Promise<ActionResult> {
  const { truck, role } = await requireTruckAccess();
  if (role !== "OWNER") return fail("Only the owner can add a starter menu.");

  const result = await addStarterMenu(truck.id);
  refresh(truck.slug);
  if (result === "not-empty") return fail("Your menu already has items, so this would overwrite them.");
  if (result === "no-menu") return fail("Your truck doesn't have a menu yet.");
  return { ok: true };
}

// ─── Onboarding ────────────────────────────────────────────────────────────

const truckSchema = z.object({
  name: z.string().trim().min(1, "Enter your truck's name.").max(60),
  slug: slugSchema,
  timezone: z.string().refine((tz) => Intl.supportedValuesOf("timeZone").includes(tz), "Pick a timezone."),
});

export type CreateTruckResult = { ok: false; error: string; field?: "name" | "slug" | "timezone" };

export async function createTruck(input: z.input<typeof truckSchema>): Promise<CreateTruckResult> {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in");
  if (await userHasTruck(userId)) redirect("/dashboard");

  const parsed = truckSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path[0] as "name" | "slug" | "timezone";
    return { ok: false, error: issue.message, field };
  }
  const taken = { ok: false, error: "That address is taken. Try another.", field: "slug" } as const;
  if (await isSlugTaken(parsed.data.slug)) return taken;

  try {
    await createTruckForUser(userId, { ...parsed.data, notificationEmail: await getUserEmail() });
  } catch (error) {
    // Checking then creating leaves a gap: two people can claim the same slug
    // in the same second and both get past isSlugTaken. Truck.slug is unique,
    // so the database catches it — this turns that into the same sentence
    // rather than a 500 on the first screen a new vendor ever sees.
    if (isUniqueViolation(error)) return taken;
    throw error;
  }
  redirect("/dashboard");
}

export async function joinDemo(): Promise<CreateTruckResult> {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in");
  if (!DEMO_JOIN_ALLOWED) return { ok: false, error: "The demo truck isn't available here." };

  const joined = await joinDemoTruck(userId, await getUserEmail());
  if (!joined) return { ok: false, error: "The demo truck hasn't been seeded. Run: npx prisma db seed" };
  redirect("/dashboard");
}
