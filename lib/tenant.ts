// ★ The tenancy chokepoint. Every query on a tenant table lives in this file,
// and every function takes the truckId it is allowed to touch. Truck A reading
// or changing truck B's data is the worst bug this codebase can have, so:
//   - storefront code gets its truck from getTruckFromRequest(slug)
//   - dashboard code gets its truck from requireTruckAccess() (never from input)
//   - every where-clause below includes truckId (directly or via a parent)

import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { DEV_AUTH_BYPASS, getUserId } from "@/lib/dev-auth";
import { Prisma } from "@/lib/generated/prisma/client";
import type { ActivityAction, MembershipRole, OrderStatus, ServiceStatus } from "@/lib/generated/prisma/enums";
import { inviteState, type InviteState } from "@/lib/invites";
import { ACTIVE_STATUSES, AUTO_COMPLETE_AFTER_MINUTES } from "@/lib/orders/status";
import type {
  Location,
  ManagedSection,
  Menu,
  MenuItem,
  OrderView,
  OrderingDefaults,
  PendingInvite,
  PickupSlot,
  ScheduleRow,
  ScheduleRule,
  ScheduleRuleInput,
  ScheduleRuleRow,
  Service,
  SetupProgress,
  TeamMember,
  ActivityEntry,
  Insights,
  InsightsRange,
  PrepList,
  TodaysNumbers,
  Truck,
  TruckSettings,
} from "@/lib/types";
import type { PricingItem } from "@/lib/pricing";
import { formatCounterNumber, formatOrderNumber } from "@/lib/orders/order-number";
import { closesMinutesBeforeOf, opensHoursBeforeOf } from "@/lib/schedule/ordering-window";
import { addDaysToDateKey, toZonedTimeInput, zonedDateKey, zonedDayRangeOf } from "@/lib/time";
import type { ExistingSlot, SlotPlan, SlotSpec } from "@/lib/schedule/slots";

type Tx = Prisma.TransactionClient;

/** Fallback for how soon a customer can book a slot; each truck sets its own (Truck.slotLeadMinutes). */
const DEFAULT_SLOT_LEAD_MINUTES = 10;

/** The earliest slot start a customer may book on this truck. Read and reserve both use it. */
async function earliestBookableStart(db: Tx | typeof prisma, truckId: string, now: Date): Promise<Date> {
  const truck = await db.truck.findUnique({ where: { id: truckId }, select: { slotLeadMinutes: true } });
  const minutes = truck?.slotLeadMinutes ?? DEFAULT_SLOT_LEAD_MINUTES;
  return new Date(now.getTime() + minutes * 60 * 1000);
}

/** Services customers can see and order from. DRAFT, ENDED, and CANCELLED stay hidden. */
const VISIBLE_SERVICE_STATUSES: ServiceStatus[] = ["PUBLISHED", "LIVE"];

/** How long a checkout may sit unpaid before its pickup seat is given back.
 * Comfortably longer than any real card flow, and shorter than Stripe's own
 * 24-hour session expiry, which is what it stands in for. */
const ABANDONED_CHECKOUT_MINUTES = 60;

// ─── Row → view mappers ────────────────────────────────────────────────────

type TruckRow = Prisma.TruckGetPayload<object>;

function toTruck(row: TruckRow): Truck {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    timezone: row.timezone,
    tagline: row.tagline,
    branding: { color: row.brandColor, colorForeground: row.brandColorForeground },
    taxRateBps: row.taxRateBps,
  };
}

function toTruckSettings(row: TruckRow): TruckSettings {
  return {
    name: row.name,
    slug: row.slug,
    tagline: row.tagline,
    logoUrl: row.logoUrl,
    customDomain: row.customDomain,
    brandColor: row.brandColor,
    brandColorForeground: row.brandColorForeground,
    heroImageUrl: row.heroImageUrl,
    timezone: row.timezone,
    taxRateBps: row.taxRateBps,
    platformFeeBps: row.platformFeeBps,
    notificationEmail: row.notificationEmail,
    notifyNewOrder: row.notifyNewOrder,
    notifyCancellation: row.notifyCancellation,
    notifyDailySummary: row.notifyDailySummary,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    stripeAccountId: row.stripeAccountId,
    stripeOnboarded: row.stripeOnboarded,
  };
}

/** A unique-constraint collision (P2002), which several writes here treat as "someone got there first". */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function toRule(row: Prisma.ScheduleRuleGetPayload<object>): ScheduleRule {
  return {
    id: row.id,
    locationId: row.locationId,
    weekdays: row.weekdays,
    startTime: row.startTime,
    endTime: row.endTime,
    opensHoursBefore: row.opensHoursBefore,
    closesMinutesBefore: row.closesMinutesBefore,
    slotMinutes: row.slotMinutes,
    ordersPerSlot: row.ordersPerSlot,
    publicNote: row.publicNote,
    active: row.active,
  };
}

function toLocation(row: Prisma.LocationGetPayload<object>): Location {
  return {
    id: row.id,
    name: row.name,
    addressLine: row.addressLine,
    city: row.city,
    region: row.region,
    postcode: row.postcode,
    lat: row.lat,
    lng: row.lng,
    notes: row.notes,
    provider: row.provider,
    providerPlaceId: row.providerPlaceId,
    archivedAt: row.archivedAt?.toISOString() ?? null,
  };
}

function toService(row: Prisma.ServiceGetPayload<object>): Service {
  return {
    id: row.id,
    locationId: row.locationId,
    menuId: row.menuId,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    orderingOpensAt: row.orderingOpensAt.toISOString(),
    orderingClosesAt: row.orderingClosesAt.toISOString(),
    slotMinutes: row.slotMinutes,
    ordersPerSlot: row.ordersPerSlot,
    status: row.status,
    publicNote: row.publicNote,
  };
}

export type ServicesWithLocations = { services: Service[]; locations: Record<string, Location> };

function toServicesWithLocations(rows: Prisma.ServiceGetPayload<{ include: { location: true } }>[]): ServicesWithLocations {
  const locations: Record<string, Location> = {};
  for (const row of rows) locations[row.locationId] = toLocation(row.location);
  return { services: rows.map(toService), locations };
}

const itemInclude = {
  modifierGroups: {
    orderBy: { sortOrder: "asc" },
    include: { options: { orderBy: { sortOrder: "asc" } } },
  },
} satisfies Prisma.MenuItemInclude;

type ItemRow = Prisma.MenuItemGetPayload<{ include: typeof itemInclude }>;

function toMenuItem(row: ItemRow): MenuItem {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    priceCents: row.priceCents,
    imageUrl: row.imageUrl,
    isAvailable: row.isAvailable,
    modifierGroups: row.modifierGroups.map((g) => ({
      id: g.id,
      name: g.name,
      minSelect: g.minSelect,
      maxSelect: g.maxSelect,
      required: g.required,
      options: g.options.map((o) => ({
        id: o.id,
        name: o.name,
        priceDeltaCents: o.priceDeltaCents,
        isAvailable: o.isAvailable,
      })),
    })),
  };
}

const orderInclude = {
  pickupSlot: { select: { startsAt: true } },
  lineItems: { orderBy: { id: "asc" } },
} satisfies Prisma.OrderInclude;

type OrderRow = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;

function modifierNames(snapshot: Prisma.JsonValue): string[] {
  if (!Array.isArray(snapshot)) return [];
  return snapshot.flatMap((m) =>
    m && typeof m === "object" && !Array.isArray(m) && typeof m.name === "string" ? [m.name] : []
  );
}

function toOrderView(row: OrderRow): OrderView {
  return {
    id: row.id,
    orderNumber: row.orderNumber,
    status: row.status,
    customerName: row.customerName,
    customerPhone: row.customerPhone,
    source: row.source,
    tender: row.tender,
    customerEmail: row.customerEmail,
    pickupAt: row.pickupSlot?.startsAt.toISOString() ?? null,
    placedAt: row.placedAt.toISOString(),
    acceptedAt: row.acceptedAt?.toISOString() ?? null,
    readyAt: row.readyAt?.toISOString() ?? null,
    pickedUpAt: row.pickedUpAt?.toISOString() ?? null,
    autoCompletedAt: row.autoCompletedAt?.toISOString() ?? null,
    lines: row.lineItems.map((l) => ({
      id: l.id,
      name: l.nameSnapshot,
      quantity: l.quantity,
      modifiers: modifierNames(l.modifiersSnapshot),
      unitPriceCents: l.unitPriceCents,
      lineTotalCents: l.lineTotalCents,
      voidedAt: l.voidedAt?.toISOString() ?? null,
      voidedReason: l.voidedReason,
      voidedCents: l.voidedCents,
    })),
    subtotalCents: row.subtotalCents,
    taxCents: row.taxCents,
    tipCents: row.tipCents,
    totalCents: row.totalCents,
    refundedCents: row.refundedCents,
  };
}

// ─── Tenant resolution ─────────────────────────────────────────────────────

/**
 * Storefront: the truck for a URL slug. (Custom domains resolve to a slug in middleware.)
 * A closed truck (archivedAt set) resolves to null, so every storefront page and
 * createOrder treat it as not found. The dashboard still reaches it via requireTruckAccess().
 */
export const getTruckFromRequest = cache(async (slug: string): Promise<Truck | null> => {
  const row = await prisma.truck.findUnique({ where: { slug } });
  return row && !row.archivedAt ? toTruck(row) : null;
});

export type TruckAccess = {
  userId: string;
  /** The member's address, as captured when they joined. May be null. */
  email: string | null;
  role: MembershipRole;
  truck: Truck;
  notificationEmail: string | null;
};

/**
 * Dashboard: the signed-in user's truck, via their Membership. Redirects to
 * sign-in or onboarding when there isn't one. Dashboard code must take its
 * truckId from here, never from a form field or URL. (With the dev login
 * bypass on, the "user" is the demo truck's owner: see lib/dev-auth.ts.)
 */
export const requireTruckAccess = cache(async (): Promise<TruckAccess> => {
  const userId = await getUserId();
  if (!userId) redirect("/sign-in");

  const findMembership = () =>
    prisma.membership.findFirst({
      where: { clerkUserId: userId },
      orderBy: { createdAt: "asc" },
      include: { truck: true },
    });
  let membership = await findMembership();
  // Dev login bypass: go straight to the demo truck instead of onboarding, as
  // its owner -- this path cannot run in a production build, so the owner-only
  // screens are reachable locally without signing in.
  if (!membership && DEV_AUTH_BYPASS && (await joinDemoTruck(userId, null, "OWNER"))) {
    membership = await findMembership();
  }
  if (!membership) redirect("/dashboard/onboarding");

  return {
    userId,
    role: membership.role,
    // Captured when they joined. The activity log snapshots it onto each row,
    // so a member who later leaves still reads as a person.
    email: membership.email,
    truck: toTruck(membership.truck),
    notificationEmail: membership.truck.notificationEmail,
  };
});

/** Onboarding: whether this user already belongs to a truck. */
export async function userHasTruck(clerkUserId: string): Promise<boolean> {
  return (await prisma.membership.count({ where: { clerkUserId } })) > 0;
}

// ─── Storefront reads ──────────────────────────────────────────────────────

export async function getUpcomingServices(truckId: string, now: Date): Promise<ServicesWithLocations> {
  const rows = await prisma.service.findMany({
    where: { truckId, status: { in: VISIBLE_SERVICE_STATUSES }, endsAt: { gt: now } },
    orderBy: { startsAt: "asc" },
    take: 8,
    include: { location: true },
  });
  return toServicesWithLocations(rows);
}

export async function getServiceWithLocation(
  truckId: string,
  serviceId: string
): Promise<{ service: Service; location: Location } | null> {
  const row = await prisma.service.findFirst({
    where: { id: serviceId, truckId, status: { in: VISIBLE_SERVICE_STATUSES } },
    include: { location: true },
  });
  return row ? { service: toService(row), location: toLocation(row.location) } : null;
}

/** The menu customers see: archived items left out, sold-out items kept (shown disabled). */
export async function getStorefrontMenu(truckId: string, menuId: string): Promise<Menu | null> {
  const row = await prisma.menu.findFirst({
    where: { id: menuId, truckId },
    include: {
      sections: {
        orderBy: { sortOrder: "asc" },
        include: {
          items: { where: { archivedAt: null }, orderBy: { sortOrder: "asc" }, include: itemInclude },
        },
      },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    sections: row.sections
      .filter((s) => s.items.length > 0)
      .map((s) => ({ id: s.id, name: s.name, items: s.items.map(toMenuItem) })),
  };
}

/** Slots a customer can still book: far enough in the future and not full. */
export async function getBookableSlots(truckId: string, serviceId: string, now: Date): Promise<PickupSlot[]> {
  const rows = await prisma.pickupSlot.findMany({
    where: {
      serviceId,
      service: { truckId },
      startsAt: { gte: await earliestBookableStart(prisma, truckId, now) },
      bookedCount: { lt: prisma.pickupSlot.fields.capacity },
    },
    orderBy: { startsAt: "asc" },
  });
  return rows.map((s) => ({
    id: s.id,
    serviceId: s.serviceId,
    startsAt: s.startsAt.toISOString(),
    capacity: s.capacity,
    bookedCount: s.bookedCount,
  }));
}

/** The customer's order status page. The URL carries the unguessable order id. */
export async function getOrderForCustomer(
  truckId: string,
  orderId: string
): Promise<{ order: OrderView; location: Location } | null> {
  const row = await prisma.order.findFirst({
    where: { id: orderId, truckId },
    include: { ...orderInclude, service: { include: { location: true } } },
  });
  // A counter sale has no stop, so it has no customer-facing status page.
  return row?.service ? { order: toOrderView(row), location: toLocation(row.service.location) } : null;
}

// ─── Order creation primitives (used only by lib/orders/*) ─────────────────

/** Runs `fn` in one database transaction. */
export function withTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(fn);
}

export async function getOrderingContext(tx: Tx, truckId: string, serviceId: string) {
  const service = await tx.service.findFirst({
    where: { id: serviceId, truckId, status: { in: VISIBLE_SERVICE_STATUSES } },
    include: { truck: true },
  });
  if (!service) return null;
  return {
    orderingOpensAt: service.orderingOpensAt,
    orderingClosesAt: service.orderingClosesAt,
    taxRateBps: service.truck.taxRateBps,
    platformFeeBps: service.truck.platformFeeBps,
  };
}

export async function getPricingItems(tx: Tx, truckId: string, itemIds: string[]): Promise<PricingItem[]> {
  const rows = await tx.menuItem.findMany({ where: { truckId, id: { in: itemIds } }, include: itemInclude });
  return rows.map((row) => ({ ...toMenuItem(row), archivedAt: row.archivedAt }));
}

/**
 * Take one seat in a pickup slot. A single conditional UPDATE
 * (bookedCount < capacity), so two customers can never both get the last seat.
 */
export async function reserveSlot(tx: Tx, truckId: string, serviceId: string, slotId: string, now: Date) {
  const earliest = await earliestBookableStart(tx, truckId, now);
  const { count } = await tx.pickupSlot.updateMany({
    where: {
      id: slotId,
      serviceId,
      service: { truckId },
      startsAt: { gte: earliest },
      bookedCount: { lt: tx.pickupSlot.fields.capacity },
    },
    data: { bookedCount: { increment: 1 } },
  });
  return count === 1;
}

/** Hands out the next order number for a service with an atomic increment. */
export async function nextOrderNumber(tx: Tx, truckId: string, serviceId: string): Promise<string> {
  const { orderCount } = await tx.service.update({
    where: { id: serviceId, truckId },
    data: { orderCount: { increment: 1 } },
    select: { orderCount: true },
  });
  return formatOrderNumber(orderCount);
}

/**
 * The same, for a counter sale, which has no service to count against. The
 * atomic increment is the only thing keeping these unique: once serviceId is
 * NULL, @@unique([serviceId, orderNumber]) stops applying, because Postgres
 * treats NULLs as distinct from each other.
 */
export async function nextCounterOrderNumber(tx: Tx, truckId: string): Promise<string> {
  const { counterSeq } = await tx.truck.update({
    where: { id: truckId },
    data: { counterSeq: { increment: 1 } },
    select: { counterSeq: true },
  });
  return formatCounterNumber(counterSeq);
}

/**
 * The day's trading so far, for the summary strip on the Service screen.
 *
 * "Today" is the truck's own day, not UTC's: a stop that runs to 11pm in
 * Chicago is still today, though UTC has already rolled over. One day of one
 * truck's orders is small, so the aggregation happens here rather than in SQL,
 * which keeps the void and refund rules in one readable place.
 */
export async function getTodaysNumbers(truckId: string, timeZone: string, now: Date): Promise<TodaysNumbers> {
  return getDayNumbers(truckId, timeZone, zonedDateKey(now, timeZone));
}

/**
 * The Insights page: one pass over a window of orders, bucketed in the truck's
 * own timezone.
 *
 * Deliberately one query rather than a day-by-day loop -- thirty days would be
 * thirty round trips, and the bucketing is cheaper in memory than in Postgres
 * once a timezone is involved. Cancelled and unpaid orders are left out for the
 * same reason the daily figures leave them out: neither is money.
 *
 * Every day in the range appears, including the ones that took nothing. A chart
 * with the quiet days missing would silently redraw a week as though it were
 * busier than it was.
 */
export async function getInsights(
  truckId: string,
  timeZone: string,
  rangeDays: InsightsRange,
  now: Date
): Promise<Insights> {
  const todayKey = zonedDateKey(now, timeZone);
  const firstKey = addDaysToDateKey(todayKey, -(rangeDays - 1));
  const windowStart = zonedDayRangeOf(timeZone, firstKey).startsAt;
  const windowEnd = zonedDayRangeOf(timeZone, todayKey).endsAt;
  // The same length again, immediately before, so "up on last week" means
  // something comparable rather than a different number of days.
  const previousStart = zonedDayRangeOf(timeZone, addDaysToDateKey(firstKey, -rangeDays)).startsAt;

  const counted: Prisma.OrderWhereInput = {
    truckId,
    status: { notIn: ["PENDING_PAYMENT", "CANCELLED"] },
  };

  const [orders, previousRows] = await Promise.all([
    prisma.order.findMany({
      where: { ...counted, placedAt: { gte: windowStart, lt: windowEnd } },
      select: {
        placedAt: true,
        totalCents: true,
        refundedCents: true,
        tipCents: true,
        taxCents: true,
        source: true,
        lineItems: { where: { voidedAt: null }, select: { nameSnapshot: true, quantity: true, lineTotalCents: true } },
      },
    }),
    prisma.order.findMany({
      where: { ...counted, placedAt: { gte: previousStart, lt: windowStart } },
      select: { totalCents: true, refundedCents: true },
    }),
  ]);

  const perDay = new Map<string, { netCents: number; orderCount: number }>();
  for (let i = 0; i < rangeDays; i++) {
    perDay.set(addDaysToDateKey(firstKey, i), { netCents: 0, orderCount: 0 });
  }

  const perHour = new Map<number, number>();
  const sold = new Map<string, { quantity: number; netCents: number }>();
  let netCents = 0;
  let onlineCents = 0;
  let counterCents = 0;
  let refundedCents = 0;
  // Reported separately because neither is the truck's to keep: tips belong to
  // whoever worked the window, and tax belongs to the state.
  let tipCents = 0;
  let taxCents = 0;

  for (const order of orders) {
    const net = order.totalCents - order.refundedCents;
    netCents += net;
    refundedCents += order.refundedCents;
    tipCents += order.tipCents;
    taxCents += order.taxCents;
    if (order.source === "COUNTER") counterCents += net;
    else onlineCents += net;

    const day = perDay.get(zonedDateKey(order.placedAt, timeZone));
    // A day can be missing only if the clock moved between the query and here.
    if (day) {
      day.netCents += net;
      day.orderCount += 1;
    }

    const hour = Number(toZonedTimeInput(order.placedAt, timeZone).slice(0, 2));
    perHour.set(hour, (perHour.get(hour) ?? 0) + 1);

    for (const line of order.lineItems) {
      const entry = sold.get(line.nameSnapshot) ?? { quantity: 0, netCents: 0 };
      entry.quantity += line.quantity;
      entry.netCents += line.lineTotalCents;
      sold.set(line.nameSnapshot, entry);
    }
  }

  return {
    rangeDays,
    days: [...perDay.entries()].map(([dayKey, v]) => ({ dayKey, ...v })),
    totals: {
      orderCount: orders.length,
      netCents,
      onlineCents,
      counterCents,
      refundedCents,
      tipCents,
      taxCents,
      averageOrderCents: orders.length === 0 ? 0 : Math.round(netCents / orders.length),
    },
    topItems: [...sold.entries()]
      .sort((a, b) => b[1].quantity - a[1].quantity || a[0].localeCompare(b[0]))
      .slice(0, 8)
      .map(([name, v]) => ({ name, ...v })),
    byHour: [...perHour.entries()].sort((a, b) => a[0] - b[0]).map(([hour, orderCount]) => ({ hour, orderCount })),
    previous: {
      orderCount: previousRows.length,
      netCents: previousRows.reduce((sum, o) => sum + o.totalCents - o.refundedCents, 0),
    },
  };
}

/**
 * How far a new truck has got. Three things, each of which is checked rather
 * than ticked off by hand, so the list can never disagree with reality — and it
 * stops being rendered at all once they are all true.
 */
export async function getSetupProgress(truckId: string, now: Date): Promise<SetupProgress> {
  const [dishes, stops, orders] = await Promise.all([
    prisma.menuItem.count({ where: { truckId, archivedAt: null } }),
    prisma.service.count({ where: { truckId, status: { in: ["PUBLISHED", "LIVE"] }, endsAt: { gte: now } } }),
    prisma.order.count({ where: { truckId, status: { not: "PENDING_PAYMENT" } } }),
  ]);
  return { hasMenu: dishes > 0, hasStop: stops > 0, hasOrder: orders > 0 };
}

/** The same figures for any one local day, which is what the daily summary needs. */
export async function getDayNumbers(truckId: string, timeZone: string, dayKey: string): Promise<TodaysNumbers> {
  const { startsAt, endsAt } = zonedDayRangeOf(timeZone, dayKey);

  const orders = await prisma.order.findMany({
    where: {
      truckId,
      placedAt: { gte: startsAt, lt: endsAt },
      // An unpaid order is not money, and a cancelled one was given back.
      status: { notIn: ["PENDING_PAYMENT", "CANCELLED"] },
    },
    select: {
      totalCents: true,
      refundedCents: true,
      tipCents: true,
      source: true,
      tender: true,
      pickupSlot: { select: { startsAt: true } },
      lineItems: { where: { voidedAt: null }, select: { nameSnapshot: true, quantity: true } },
    },
  });

  let netCents = 0;
  let counterCents = 0;
  let onlineCents = 0;
  let cashCents = 0;
  // Not the truck's money: whoever worked the window splits this at close.
  let tipCents = 0;
  const sold = new Map<string, number>();
  const perSlot = new Map<number, number>();

  for (const order of orders) {
    const net = order.totalCents - order.refundedCents;
    netCents += net;
    if (order.source === "COUNTER") counterCents += net;
    else onlineCents += net;
    if (order.tender === "CASH") cashCents += net;
    tipCents += order.tipCents;

    for (const line of order.lineItems) {
      sold.set(line.nameSnapshot, (sold.get(line.nameSnapshot) ?? 0) + line.quantity);
    }
    if (order.pickupSlot) {
      const key = order.pickupSlot.startsAt.getTime();
      perSlot.set(key, (perSlot.get(key) ?? 0) + 1);
    }
  }

  const topItems = [...sold.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([name, quantity]) => ({ name, quantity }));

  const busiest = [...perSlot.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];

  return {
    orderCount: orders.length,
    netCents,
    counterCents,
    onlineCents,
    cashCents,
    tipCents,
    topItems,
    busiestSlot: busiest ? { startsAt: new Date(busiest[0]), count: busiest[1] } : null,
  };
}

/**
 * Tax and fee rates for a counter sale. getOrderingContext reads these through
 * service.truck, which a walk-up has no path to; there is also no ordering
 * window to check, because the customer is standing at the window.
 */
export async function getCounterPricingContext(tx: Tx, truckId: string) {
  return tx.truck.findUnique({
    where: { id: truckId, archivedAt: null },
    select: { taxRateBps: true, platformFeeBps: true },
  });
}

export async function insertOrder(
  tx: Tx,
  truckId: string,
  data: Omit<Prisma.OrderUncheckedCreateInput, "truckId" | "lineItems"> & {
    lineItems: Omit<Prisma.OrderLineItemUncheckedCreateWithoutOrderInput, "id">[];
  }
): Promise<string> {
  const { lineItems, ...order } = data;
  const row = await tx.order.create({
    data: { ...order, truckId, lineItems: { create: lineItems } },
    select: { id: true },
  });
  return row.id;
}

/** PENDING_PAYMENT → PAID. Returns false if it was already paid (safe to call twice). */
export async function setOrderPaid(truckId: string, orderId: string, paymentIntentId?: string | null): Promise<boolean> {
  const { count } = await prisma.order.updateMany({
    where: { id: orderId, truckId, status: "PENDING_PAYMENT" },
    data: { status: "PAID", ...(paymentIntentId ? { stripePaymentIntentId: paymentIntentId } : {}) },
  });
  return count === 1;
}

/** An order and the Stripe checkout session it is waiting on, whatever its status. */
export async function getOrderForPayment(truckId: string, orderId: string) {
  const row = await prisma.order.findFirst({ where: { id: orderId, truckId }, include: orderInclude });
  if (!row) return null;
  return { order: toOrderView(row), stripeCheckoutSessionId: row.stripeCheckoutSessionId };
}

/** Remember which Stripe session an unpaid order is being paid through. Returns false if it is no longer unpaid. */
export async function setOrderCheckoutSession(truckId: string, orderId: string, sessionId: string): Promise<boolean> {
  const { count } = await prisma.order.updateMany({
    where: { id: orderId, truckId, status: "PENDING_PAYMENT" },
    data: { stripeCheckoutSessionId: sessionId },
  });
  return count === 1;
}

/** An unpaid order that was abandoned or expired: cancel it and give its pickup-slot seat back. */
export async function cancelUnpaidOrder(truckId: string, orderId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.order.updateMany({
      where: { id: orderId, truckId, status: "PENDING_PAYMENT" }, // the gate: a paid order is never cancelled here
      data: { status: "CANCELLED" },
    });
    if (count !== 1) return false;
    const order = await tx.order.findFirst({ where: { id: orderId, truckId }, select: { pickupSlotId: true } });
    if (order?.pickupSlotId) {
      await tx.pickupSlot.updateMany({
        where: { id: order.pickupSlotId, bookedCount: { gt: 0 } },
        data: { bookedCount: { decrement: 1 } },
      });
    }
    return true;
  });
}

// ─── Stripe webhook bookkeeping (not tenant data: events arrive before we know the truck) ──

/** Record that a Stripe event arrived. True if it still needs processing: new, or seen but never finished. */
export async function claimWebhookEvent(stripeEventId: string, type: string): Promise<boolean> {
  const row = await prisma.webhookEvent.upsert({
    where: { stripeEventId },
    create: { stripeEventId, type },
    update: {},
  });
  return row.processedAt === null;
}

export async function finishWebhookEvent(stripeEventId: string): Promise<void> {
  await prisma.webhookEvent.updateMany({ where: { stripeEventId, processedAt: null }, data: { processedAt: new Date() } });
}

/** Everything the new-order email needs. */
export async function getOrderNotification(truckId: string, orderId: string) {
  const row = await prisma.order.findFirst({
    where: { id: orderId, truckId },
    include: { ...orderInclude, truck: true, service: { include: { location: true } } },
  });
  if (!row) return null;
  return {
    order: toOrderView(row),
    truck: toTruck(row.truck),
    notificationEmail: row.truck.notificationEmail,
    notifyNewOrder: row.truck.notifyNewOrder,
    locationName: row.service?.location.name ?? "the window",
  };
}

// ─── Dashboard: service screen ─────────────────────────────────────────────

/** How long a finished stop stays reachable on the Service screen. */
const SERVICE_SCREEN_GRACE_MS = 2 * 60 * 60 * 1000;

/**
 * The stop filter the Service screen works within. Shared with the nav cue so
 * the two cannot drift: a count of orders the screen has no way to show is a
 * badge that pulses forever.
 */
function dashboardServiceWhere(truckId: string, now: Date): Prisma.ServiceWhereInput {
  return {
    truckId,
    status: { in: VISIBLE_SERVICE_STATUSES },
    endsAt: { gt: new Date(now.getTime() - SERVICE_SCREEN_GRACE_MS) },
  };
}

/** Services a vendor might be working: anything not long finished, soonest first. */
export async function getDashboardServices(truckId: string, now: Date): Promise<ServicesWithLocations> {
  const rows = await prisma.service.findMany({
    where: dashboardServiceWhere(truckId, now),
    orderBy: { startsAt: "asc" },
    take: 10,
    include: { location: true },
  });
  return toServicesWithLocations(rows);
}

/**
 * What to cook for one stop.
 *
 * The reason a truck takes pre-orders at all is to know this before the rush,
 * and until now the only way to find out was to open every order and count.
 *
 * Counted per dish and per choice: twelve tacos is not a prep list when five
 * are corn and seven are flour. Unpaid checkouts and cancelled orders are left
 * out -- nobody should prep for food that was never bought -- and so are
 * voided lines.
 */
export async function getPrepList(truckId: string, serviceId: string): Promise<PrepList> {
  const orders = await prisma.order.findMany({
    where: { truckId, serviceId, status: { notIn: ["PENDING_PAYMENT", "CANCELLED"] } },
    select: {
      lineItems: {
        where: { voidedAt: null },
        select: { nameSnapshot: true, quantity: true, modifiersSnapshot: true },
      },
    },
  });

  const dishes = new Map<string, { quantity: number; choices: Map<string, number> }>();
  for (const order of orders) {
    for (const line of order.lineItems) {
      const dish = dishes.get(line.nameSnapshot) ?? { quantity: 0, choices: new Map<string, number>() };
      dish.quantity += line.quantity;
      for (const choice of modifierNames(line.modifiersSnapshot)) {
        dish.choices.set(choice, (dish.choices.get(choice) ?? 0) + line.quantity);
      }
      dishes.set(line.nameSnapshot, dish);
    }
  }

  return {
    totalOrders: orders.length,
    items: [...dishes.entries()]
      .sort((a, b) => b[1].quantity - a[1].quantity || a[0].localeCompare(b[0]))
      .map(([name, dish]) => ({
        name,
        quantity: dish.quantity,
        choices: [...dish.choices.entries()]
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .map(([label, quantity]) => ({ label, quantity })),
      })),
  };
}

/** Paid orders for one service, in pickup order. Unpaid checkouts aren't the kitchen's business yet. */
export async function getServiceOrders(truckId: string, serviceId: string): Promise<OrderView[]> {
  await sweepAutoCompleted(truckId, { serviceId, now: new Date() });
  const rows = await prisma.order.findMany({
    where: { truckId, serviceId, status: { notIn: ["PENDING_PAYMENT"] } },
    include: orderInclude,
    orderBy: [{ pickupSlot: { startsAt: "asc" } }, { placedAt: "asc" }],
  });
  return rows.map(toOrderView);
}

/** READY → PICKED_UP for anything ready longer than AUTO_COMPLETE_AFTER_MINUTES. */
/** Trucks that asked for a daily summary and gave an address to send it to. */
export async function getTrucksForDailySummary(): Promise<
  { id: string; name: string; timezone: string; notificationEmail: string; lastDailySummaryOn: string | null }[]
> {
  const rows = await prisma.truck.findMany({
    where: { archivedAt: null, notifyDailySummary: true, notificationEmail: { not: null } },
    select: { id: true, name: true, timezone: true, notificationEmail: true, lastDailySummaryOn: true },
  });
  return rows.filter((r): r is typeof r & { notificationEmail: string } => r.notificationEmail !== null);
}

/**
 * Claims a day's summary for a truck. Returns false if it was already sent, so
 * running the cron twice cannot send the same figures twice.
 */
export async function claimDailySummary(truckId: string, dayKey: string): Promise<boolean> {
  const { count } = await prisma.truck.updateMany({
    where: { id: truckId, NOT: { lastDailySummaryOn: dayKey } },
    data: { lastDailySummaryOn: dayKey },
  });
  return count === 1;
}

/** The stop a cancellation email describes. */
export async function getStopForNotice(truckId: string, serviceId: string) {
  const row = await prisma.service.findFirst({
    where: { id: serviceId, truckId },
    select: { startsAt: true, location: { select: { name: true } }, truck: { select: { name: true, timezone: true, notificationEmail: true, notifyCancellation: true } } },
  });
  if (!row) return null;
  return {
    startsAt: row.startsAt,
    locationName: row.location.name,
    truckName: row.truck.name,
    timeZone: row.truck.timezone,
    notificationEmail: row.truck.notificationEmail,
    notifyCancellation: row.truck.notifyCancellation,
  };
}

/**
 * Every trading truck, for the cron to walk. Not tenant-scoped for the same
 * reason as the sweep below: the caller is a schedule, not a signed-in vendor.
 */
export async function getTrucksForMaintenance(): Promise<{ id: string; timezone: string }[]> {
  return prisma.truck.findMany({ where: { archivedAt: null }, select: { id: true, timezone: true } });
}

/**
 * The same sweep, for every truck at once. Not tenant-scoped, because the
 * caller is the cron route rather than a signed-in vendor: nobody is looking
 * at a dashboard when this runs, which is the whole reason it exists.
 */
export async function sweepAllAutoCompleted(now: Date): Promise<number> {
  const cutoff = new Date(now.getTime() - AUTO_COMPLETE_AFTER_MINUTES * 60_000);
  const { count } = await prisma.order.updateMany({
    where: { status: "READY", readyAt: { lte: cutoff } },
    data: { status: "PICKED_UP", pickedUpAt: now, autoCompletedAt: now },
  });
  return count;
}

export async function sweepAutoCompleted(
  truckId: string,
  opts: { serviceId?: string; now: Date }
): Promise<number> {
  const cutoff = new Date(opts.now.getTime() - AUTO_COMPLETE_AFTER_MINUTES * 60_000);
  const { count } = await prisma.order.updateMany({
    where: {
      truckId,
      ...(opts.serviceId && { serviceId: opts.serviceId }),
      status: "READY", // the gate
      readyAt: { lte: cutoff },
    },
    data: { status: "PICKED_UP", pickedUpAt: opts.now, autoCompletedAt: opts.now },
  });
  return count;
}

/** One order for the vendor's detail route. Sweeps stale READY orders first. */
/**
 * Every order the truck has taken, newest first, for the orders screen.
 *
 * The queue on the Service screen only ever shows one stop. This is the other
 * question a vendor has: "a customer is on the phone about A07 from Saturday."
 * So it searches the three things they'd have to hand — the order number, the
 * name, the phone — and pages rather than loading a season of orders at once.
 */
export async function searchOrders(
  truckId: string,
  opts: { query?: string; from?: Date; to?: Date; source?: "WEB" | "COUNTER"; take: number; skip?: number }
): Promise<{ orders: OrderView[]; total: number }> {
  const query = opts.query?.trim();
  const where: Prisma.OrderWhereInput = {
    truckId,
    // An unpaid order is a checkout someone abandoned, not an order.
    status: { not: "PENDING_PAYMENT" },
    ...(opts.from || opts.to ? { placedAt: { ...(opts.from && { gte: opts.from }), ...(opts.to && { lt: opts.to }) } } : {}),
    ...(opts.source && { source: opts.source }),
    ...(query && {
      OR: [
        { orderNumber: { equals: query, mode: "insensitive" } },
        { orderNumber: { startsWith: query, mode: "insensitive" } },
        { customerName: { contains: query, mode: "insensitive" } },
        // Typed with spaces or dashes, stored however it arrived.
        { customerPhone: { contains: query.replace(/[^\d+]/g, "") || query } },
      ],
    }),
  };

  const [rows, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: orderInclude,
      orderBy: { placedAt: "desc" },
      take: opts.take,
      skip: opts.skip ?? 0,
    }),
    prisma.order.count({ where }),
  ]);
  return { orders: rows.map(toOrderView), total };
}

export async function getOrderDetail(truckId: string, orderId: string): Promise<OrderView | null> {
  await sweepAutoCompleted(truckId, { now: new Date() });
  const row = await prisma.order.findFirst({ where: { id: orderId, truckId }, include: orderInclude });
  return row ? toOrderView(row) : null;
}

/** The current status, for making an advance idempotent against the sweep. */
export async function getOrderStatus(truckId: string, orderId: string): Promise<OrderStatus | null> {
  const row = await prisma.order.findFirst({ where: { id: orderId, truckId }, select: { status: true } });
  return row?.status ?? null;
}

/**
 * Mark one line item removed, optionally recording a refund owed. One
 * transaction: a conditional update gated on voidedAt: null, then bump
 * Order.refundedCents. Never rewrites a price snapshot.
 */
export async function voidOrderLineItem(
  truckId: string,
  orderId: string,
  lineItemId: string,
  opts: { reason: "SOLD_OUT" | "CUSTOMER_REQUEST" | "MISTAKE"; refund: boolean; now: Date }
): Promise<{ outcome: "voided" | "already" | "missing"; cents: number }> {
  return prisma.$transaction(async (tx) => {
    const line = await tx.orderLineItem.findFirst({
      where: {
        id: lineItemId,
        orderId,
        order: { truckId, status: { in: [...ACTIVE_STATUSES, "PICKED_UP"] } },
      },
      select: { lineTotalCents: true, voidedAt: true },
    });
    if (!line) return { outcome: "missing" as const, cents: 0 };
    if (line.voidedAt) return { outcome: "already" as const, cents: 0 };

    const cents = opts.refund ? line.lineTotalCents : 0; // integer cents, excl. tax
    const { count } = await tx.orderLineItem.updateMany({
      where: { id: lineItemId, orderId, voidedAt: null }, // the gate
      data: { voidedAt: opts.now, voidedReason: opts.reason, voidedCents: cents },
    });
    if (count !== 1) return { outcome: "already" as const, cents: 0 };

    if (cents > 0) {
      await tx.order.updateMany({
        where: { id: orderId, truckId },
        data: { refundedCents: { increment: cents } },
      });
    }
    // The Stripe refund is the caller's job, deliberately: it must happen
    // outside this transaction, or a rollback could hide money that has
    // already left. refundedCents is the credit owed; Order.stripeRefundedCents
    // records how much of it Stripe actually sent back.
    return { outcome: "voided" as const, cents };
  });
}

/**
 * Move an order one step. Only succeeds if it's still in `from`, so two staff
 * tapping the same ticket can't skip a step.
 */
export async function advanceOrderStatus(
  truckId: string,
  orderId: string,
  from: OrderStatus,
  to: OrderStatus
): Promise<boolean> {
  const now = new Date();
  const { count } = await prisma.order.updateMany({
    where: { id: orderId, truckId, status: from },
    data: {
      status: to,
      ...(to === "PREPARING" && from === "PAID" && { acceptedAt: now }),
      ...(to === "READY" && { readyAt: now }),
      ...(to === "PICKED_UP" && { pickedUpAt: now }),
    },
  });
  return count === 1;
}

/** Cancel an active order and give its pickup-slot seat back. */
export async function cancelOrder(
  truckId: string,
  orderId: string
): Promise<{ cancelled: boolean; refundCents: number }> {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, truckId, status: { in: ACTIVE_STATUSES } },
      select: { pickupSlotId: true, status: true, totalCents: true, refundedCents: true },
    });
    if (!order) return { cancelled: false, refundCents: 0 };
    const { count } = await tx.order.updateMany({
      where: { id: orderId, truckId, status: order.status },
      data: { status: "CANCELLED" },
    });
    if (count !== 1) return { cancelled: false, refundCents: 0 };
    // A counter sale holds no slot, so there is nothing to give back.
    if (order.pickupSlotId) {
      await tx.pickupSlot.updateMany({
        where: { id: order.pickupSlotId, bookedCount: { gt: 0 } },
        data: { bookedCount: { decrement: 1 } },
      });
    }
    // Cancelling credits whatever has not already been credited by a void.
    const refundCents = Math.max(0, order.totalCents - order.refundedCents);
    if (refundCents > 0) {
      await tx.order.updateMany({
        where: { id: orderId, truckId },
        data: { refundedCents: { increment: refundCents } },
      });
    }
    // The Stripe call belongs outside this transaction. See voidOrderLineItem.
    return { cancelled: true, refundCents };
  });
}

/**
 * Records a refund Stripe made without us asking -- one issued from the Stripe
 * dashboard. Found by payment intent, because such a refund carries none of
 * our metadata.
 *
 * `amountRefundedCents` is the charge's running total rather than a delta, so
 * this sets the figure instead of incrementing it: a replayed webhook, or a
 * second partial refund, both land on the same number. refundedCents is raised
 * to match, since the customer has been credited whether or not anybody voided
 * a line in the dashboard, but never lowered -- a credit owed in cash is not
 * cancelled by a smaller card refund.
 */
export async function recordStripeRefund(paymentIntentId: string, amountRefundedCents: number): Promise<boolean> {
  const order = await prisma.order.findUnique({
    where: { stripePaymentIntentId: paymentIntentId },
    select: { id: true, truckId: true, orderNumber: true, refundedCents: true, stripeRefundedCents: true },
  });
  if (!order) return false;

  await prisma.order.update({
    where: { id: order.id },
    data: {
      stripeRefundedCents: amountRefundedCents,
      refundedCents: Math.max(order.refundedCents, amountRefundedCents),
    },
  });

  // Logged only when the figure actually moved, so Stripe replaying an event
  // does not fill the log with the same line. No human did this one, and the
  // log says so rather than attributing it to whoever happened to be signed in.
  if (amountRefundedCents !== order.stripeRefundedCents) {
    await recordActivity({
      truckId: order.truckId,
      actorId: "stripe",
      action: "REFUND_EXTERNAL",
      subject: order.orderNumber,
      amountCents: amountRefundedCents - order.stripeRefundedCents,
      detail: "Refunded from the Stripe dashboard, not from this app.",
      orderId: order.id,
    });
  }
  return true;
}

/**
 * Releases pickup seats held by checkouts nobody finished.
 *
 * A seat is reserved when the order is created, before payment, so a slot
 * cannot oversell while someone is typing their card in. Stripe does send
 * checkout.session.expired, but that arrives a day later and only if the
 * webhook is registered and reachable -- and a seat held by a ghost is a seat
 * a paying customer is told is gone. This is the backstop: anything still
 * PENDING_PAYMENT well past its checkout window goes back.
 */
export async function sweepAbandonedCheckouts(
  now: Date,
  olderThanMinutes = ABANDONED_CHECKOUT_MINUTES
): Promise<number> {
  const cutoff = new Date(now.getTime() - olderThanMinutes * 60 * 1000);
  const stale = await prisma.order.findMany({
    where: { status: "PENDING_PAYMENT", placedAt: { lt: cutoff } },
    select: { id: true, truckId: true },
  });

  let released = 0;
  // One at a time, through the same guarded path the webhook uses, so a payment
  // landing at this exact moment cannot have its order cancelled underneath it.
  for (const order of stale) {
    if (await cancelUnpaidOrder(order.truckId, order.id)) released++;
  }
  return released;
}

/**
 * Writes one line to the activity log.
 *
 * Never throws out to the caller: an action that already happened must not be
 * reported as failed because the record of it could not be written. A missing
 * line is bad; a cancelled order that claims it did not cancel is worse.
 */
export async function recordActivity(input: {
  truckId: string;
  actorId: string;
  actorEmail?: string | null;
  action: ActivityAction;
  subject: string;
  amountCents?: number | null;
  detail?: string;
  orderId?: string | null;
}): Promise<void> {
  try {
    await prisma.activityEvent.create({
      data: {
        truckId: input.truckId,
        actorId: input.actorId,
        actorEmail: input.actorEmail ?? null,
        action: input.action,
        subject: input.subject,
        amountCents: input.amountCents ?? null,
        detail: input.detail ?? "",
        orderId: input.orderId ?? null,
      },
    });
  } catch (error) {
    console.error("[activity] could not record", input.action, error);
  }
}

/** The log, newest first. Read-only: nothing in the app edits or deletes a row. */
export async function getActivity(truckId: string, take = 100): Promise<ActivityEntry[]> {
  const rows = await prisma.activityEvent.findMany({
    where: { truckId },
    orderBy: { createdAt: "desc" },
    take,
  });
  return rows.map((r) => ({
    id: r.id,
    actorId: r.actorId,
    actorEmail: r.actorEmail,
    action: r.action,
    subject: r.subject,
    amountCents: r.amountCents,
    detail: r.detail,
    orderId: r.orderId,
    createdAt: r.createdAt.toISOString(),
  }));
}

/**
 * Orders still waiting to be accepted. Drives the nav cue on every dashboard
 * page, so it counts only what the Service screen can actually open: an order
 * left paid on a stop that finished days ago is a thing to find on the Orders
 * screen, not a tab that pulses until someone clears it by hand.
 */
export async function countNewOrders(truckId: string, now: Date = new Date()): Promise<number> {
  return prisma.order.count({
    where: { truckId, status: "PAID", service: dashboardServiceWhere(truckId, now) },
  });
}

// ─── Dashboard: menu management ────────────────────────────────────────────

export async function getDefaultMenuIdForTruck(truckId: string): Promise<string | null> {
  const menu = await prisma.menu.findFirst({
    where: { truckId },
    orderBy: [{ isDefault: "desc" }, { id: "asc" }],
    select: { id: true },
  });
  return menu?.id ?? null;
}

/** The whole default menu, archived items included, for the vendor. */
export async function getManagedMenu(truckId: string): Promise<{ menuId: string; sections: ManagedSection[] } | null> {
  const menuId = await getDefaultMenuIdForTruck(truckId);
  if (!menuId) return null;
  const sections = await prisma.menuSection.findMany({
    where: { menuId, menu: { truckId } },
    orderBy: { sortOrder: "asc" },
    include: { items: { where: { truckId }, orderBy: { sortOrder: "asc" }, include: itemInclude } },
  });
  return {
    menuId,
    sections: sections.map((s) => ({
      id: s.id,
      name: s.name,
      items: s.items.map((row) => ({ ...toMenuItem(row), sectionId: row.sectionId, archived: row.archivedAt !== null })),
    })),
  };
}

export async function setItemAvailability(truckId: string, itemId: string, isAvailable: boolean): Promise<boolean> {
  const { count } = await prisma.menuItem.updateMany({
    where: { id: itemId, truckId, archivedAt: null },
    data: { isAvailable },
  });
  return count === 1;
}

async function sectionBelongsToTruck(truckId: string, sectionId: string): Promise<boolean> {
  return (await prisma.menuSection.count({ where: { id: sectionId, menu: { truckId } } })) === 1;
}

export type MenuItemInput = {
  sectionId: string;
  name: string;
  description: string;
  priceCents: number;
  imageUrl: string | null;
  isAvailable: boolean;
};

export async function createMenuItem(truckId: string, input: MenuItemInput): Promise<boolean> {
  if (!(await sectionBelongsToTruck(truckId, input.sectionId))) return false;
  const sortOrder = await prisma.menuItem.count({ where: { truckId, sectionId: input.sectionId } });
  await prisma.menuItem.create({ data: { ...input, truckId, sortOrder } });
  return true;
}

export async function updateMenuItem(truckId: string, itemId: string, input: MenuItemInput): Promise<boolean> {
  if (!(await sectionBelongsToTruck(truckId, input.sectionId))) return false;
  const { count } = await prisma.menuItem.updateMany({ where: { id: itemId, truckId }, data: input });
  return count === 1;
}

/** Soft delete (or restore). Items are never hard-deleted: past orders may reference them. */
export async function setItemArchived(truckId: string, itemId: string, archived: boolean): Promise<boolean> {
  const { count } = await prisma.menuItem.updateMany({
    where: { id: itemId, truckId },
    data: { archivedAt: archived ? new Date() : null },
  });
  return count === 1;
}

export async function createSection(truckId: string, name: string): Promise<boolean> {
  const menuId = await getDefaultMenuIdForTruck(truckId);
  if (!menuId) return false;
  const sortOrder = await prisma.menuSection.count({ where: { menuId } });
  await prisma.menuSection.create({ data: { menuId, name, sortOrder } });
  return true;
}

// ─── Dashboard: schedule ───────────────────────────────────────────────────

export type SpotInput = {
  provider: string;
  providerPlaceId: string | null;
  name: string;
  addressLine: string;
  city: string;
  region: string;
  postcode: string;
  lat: number | null;
  lng: number | null;
  notes: string;
};

const spotData = (input: SpotInput) => ({ ...input, notes: input.notes || null });

/** The vendor's saved spots, most recently used first. Archived ones are left out. */
export async function getVendorLocations(truckId: string): Promise<Location[]> {
  const rows = await prisma.location.findMany({
    where: { truckId, archivedAt: null },
    orderBy: [{ lastUsedAt: { sort: "desc", nulls: "last" } }, { name: "asc" }],
  });
  return rows.map(toLocation);
}

/** A saved spot that came from this geocoder result, so picking it twice doesn't duplicate it. */
export async function findLocationByPlaceId(truckId: string, provider: string, providerPlaceId: string): Promise<Location | null> {
  const row = await prisma.location.findFirst({ where: { truckId, provider, providerPlaceId, archivedAt: null } });
  return row ? toLocation(row) : null;
}

export async function createLocation(truckId: string, input: SpotInput): Promise<string> {
  const row = await prisma.location.create({ data: { ...spotData(input), truckId }, select: { id: true } });
  return row.id;
}

/** False if the spot isn't this truck's. */
export async function updateLocation(truckId: string, locationId: string, input: SpotInput): Promise<boolean> {
  const { count } = await prisma.location.updateMany({ where: { id: locationId, truckId }, data: spotData(input) });
  return count === 1;
}

/** Stops still to come (or running) at a spot: what archiving it would leave pointing at a hidden place. */
export async function countFutureServicesAt(truckId: string, locationId: string, now: Date): Promise<number> {
  return prisma.service.count({
    where: { truckId, locationId, status: { notIn: ["CANCELLED", "ENDED"] }, endsAt: { gt: now } },
  });
}

/** Bumps the spot to the top of "your spots". False if it isn't this truck's, or is archived. */
export async function touchLocationUsed(tx: Tx, truckId: string, locationId: string): Promise<boolean> {
  const { count } = await tx.location.updateMany({
    where: { id: locationId, truckId, archivedAt: null },
    data: { lastUsedAt: new Date() },
  });
  return count === 1;
}

/** Orders that count as "live" on the schedule: paid, and not cancelled or refunded. */
const SCHEDULE_ORDER_STATUSES: OrderStatus[] = [...ACTIVE_STATUSES, "PICKED_UP"];
const SCHEDULE_PAST_DAYS = 14;

/** The vendor's schedule: everything from the last two weeks onward, DRAFT and CANCELLED included. */
export async function getScheduleServices(truckId: string, now: Date): Promise<ScheduleRow[]> {
  const rows = await prisma.service.findMany({
    where: { truckId, endsAt: { gt: new Date(now.getTime() - SCHEDULE_PAST_DAYS * 24 * 60 * 60 * 1000) } },
    orderBy: { startsAt: "asc" },
    take: 200,
    include: {
      location: true,
      _count: { select: { orders: { where: { status: { in: SCHEDULE_ORDER_STATUSES } } } } },
    },
  });
  return rows.map((row) => ({ service: toService(row), location: toLocation(row.location), orderCount: row._count.orders }));
}

/** One stop for the edit sheet. Pass `tx` to read it inside the saving transaction. */
export async function getServiceForEdit(truckId: string, serviceId: string, tx?: Tx): Promise<ScheduleRow | null> {
  const row = await (tx ?? prisma).service.findFirst({
    where: { id: serviceId, truckId },
    include: {
      location: true,
      _count: { select: { orders: { where: { status: { in: SCHEDULE_ORDER_STATUSES } } } } },
    },
  });
  return row ? { service: toService(row), location: toLocation(row.location), orderCount: row._count.orders } : null;
}

/** Whether any customer has an order here, cancelled or not. Their status page reads the stop's location. */
export async function serviceHasOrders(truckId: string, serviceId: string, tx?: Tx): Promise<boolean> {
  return (await (tx ?? prisma).order.count({ where: { truckId, serviceId, status: { not: "PENDING_PAYMENT" } } })) > 0;
}

export type ServiceDefaults = {
  locationId: string;
  startsAt: string;
  endsAt: string;
  slotMinutes: number;
  ordersPerSlot: number;
  opensHoursBefore: number;
  closesMinutesBefore: number;
};

/** The vendor's most recently created stop, to pre-fill the next one. */
export async function getLatestServiceDefaults(truckId: string): Promise<ServiceDefaults | null> {
  const row = await prisma.service.findFirst({
    where: { truckId, status: { not: "CANCELLED" } },
    orderBy: { createdAt: "desc" },
  });
  if (!row) return null;
  return {
    locationId: row.locationId,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    slotMinutes: row.slotMinutes,
    ordersPerSlot: row.ordersPerSlot,
    opensHoursBefore: opensHoursBeforeOf(row.startsAt, row.orderingOpensAt),
    closesMinutesBefore: closesMinutesBeforeOf(row.endsAt, row.orderingClosesAt),
  };
}

export type ServiceTimesInput = {
  locationId: string;
  startsAt: Date;
  endsAt: Date;
  orderingOpensAt: Date;
  orderingClosesAt: Date;
  slotMinutes: number;
  ordersPerSlot: number;
  publicNote: string;
  status: ServiceStatus;
};

/** Always a new row, with orderCount at its default of 0: that column is the order-number sequence. */
// ─── Repeating stops ───────────────────────────────────────────────────────

export async function getScheduleRules(truckId: string): Promise<ScheduleRuleRow[]> {
  const rows = await prisma.scheduleRule.findMany({
    where: { truckId },
    include: { location: true },
    orderBy: [{ active: "desc" }, { startTime: "asc" }],
  });
  return rows.map((r) => ({ rule: toRule(r), location: toLocation(r.location) }));
}

export async function getScheduleRule(truckId: string, ruleId: string): Promise<ScheduleRule | null> {
  const row = await prisma.scheduleRule.findFirst({ where: { id: ruleId, truckId } });
  return row ? toRule(row) : null;
}

/** Every active rule, for the generator. */
export async function getActiveScheduleRules(truckId: string): Promise<ScheduleRule[]> {
  const rows = await prisma.scheduleRule.findMany({ where: { truckId, active: true } });
  return rows.map(toRule);
}

export async function createScheduleRule(truckId: string, input: ScheduleRuleInput): Promise<string> {
  const row = await prisma.scheduleRule.create({ data: { ...input, truckId }, select: { id: true } });
  return row.id;
}

export async function updateScheduleRule(truckId: string, ruleId: string, input: ScheduleRuleInput): Promise<boolean> {
  const { count } = await prisma.scheduleRule.updateMany({ where: { id: ruleId, truckId }, data: input });
  return count === 1;
}

export async function setScheduleRuleActive(truckId: string, ruleId: string, active: boolean): Promise<boolean> {
  const { count } = await prisma.scheduleRule.updateMany({ where: { id: ruleId, truckId }, data: { active } });
  return count === 1;
}

/** The local dates this rule has already put on the calendar, cancelled ones included. */
export async function getRuleDateKeys(truckId: string, ruleId: string, from: string): Promise<string[]> {
  const rows = await prisma.service.findMany({
    where: { truckId, ruleId, ruleDateKey: { gte: from } },
    select: { ruleDateKey: true },
  });
  return rows.flatMap((r) => (r.ruleDateKey ? [r.ruleDateKey] : []));
}

/**
 * One generated stop. The unique pair (ruleId, ruleDateKey) is the safety net:
 * two generator runs racing each other cannot produce two stops for a Tuesday,
 * the second simply loses. That is why the conflict is swallowed rather than
 * reported.
 */
export async function createRuleStop(
  truckId: string,
  ruleId: string,
  ruleDateKey: string,
  data: ServiceTimesInput & { menuId: string },
  slots: SlotSpec[]
): Promise<boolean> {
  try {
    await prisma.service.create({
      data: { ...data, truckId, ruleId, ruleDateKey, pickupSlots: { create: slots } },
      select: { id: true },
    });
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    throw error;
  }
}

/**
 * Switching a rule off clears the stops it put on the calendar that nobody has
 * booked. Anything with an order stays exactly where it is: a customer is
 * holding a pickup time for it, and a stop with orders is cancelled, never
 * deleted (Order.service is Restrict).
 */
export async function removeUnbookedRuleStops(truckId: string, ruleId: string, now: Date): Promise<number> {
  const doomed = await prisma.service.findMany({
    where: { truckId, ruleId, startsAt: { gt: now }, orders: { none: {} } },
    select: { id: true },
  });
  if (doomed.length === 0) return 0;
  const ids = doomed.map((s) => s.id);
  return prisma.$transaction(async (tx) => {
    await tx.pickupSlot.deleteMany({ where: { serviceId: { in: ids } } });
    const { count } = await tx.service.deleteMany({ where: { id: { in: ids }, truckId, orders: { none: {} } } });
    return count;
  });
}

export async function createServiceWithSlots(
  tx: Tx,
  truckId: string,
  data: ServiceTimesInput & { menuId: string },
  slots: SlotSpec[]
): Promise<string> {
  const row = await tx.service.create({
    data: { ...data, truckId, pickupSlots: { create: slots } },
    select: { id: true },
  });
  return row.id;
}

/** A stop's current pickup slots, for diffing against its new times. */
export async function getServiceSlots(tx: Tx, truckId: string, serviceId: string): Promise<ExistingSlot[]> {
  return tx.pickupSlot.findMany({
    where: { serviceId, service: { truckId } },
    select: { id: true, startsAt: true, capacity: true, bookedCount: true },
  });
}

/**
 * Applies a plan from planSlots. A plan with a conflict is never applied. The
 * delete re-checks bookedCount, so an order placed since the plan was made
 * returns ok: false (the caller rolls back) instead of losing its slot.
 */
export async function replaceServiceSlots(tx: Tx, truckId: string, serviceId: string, plan: SlotPlan): Promise<{ ok: boolean }> {
  if (plan.conflict) throw new Error("replaceServiceSlots called with a conflicting plan");
  const inService = { serviceId, service: { truckId } };

  if (plan.deleteIds.length > 0) {
    const { count } = await tx.pickupSlot.deleteMany({
      where: { id: { in: plan.deleteIds }, bookedCount: 0, ...inService },
    });
    if (count !== plan.deleteIds.length) return { ok: false };
  }
  for (const { id, capacity } of plan.update) {
    await tx.pickupSlot.updateMany({ where: { id, ...inService }, data: { capacity } });
  }
  if (plan.create.length > 0) {
    await tx.pickupSlot.createMany({ data: plan.create.map((s) => ({ ...s, serviceId })) });
  }
  return { ok: true };
}

/** Edits a stop's times and settings. False if it isn't this truck's, or is cancelled. */
export async function updateServiceTimes(tx: Tx, truckId: string, serviceId: string, data: ServiceTimesInput): Promise<boolean> {
  const { count } = await tx.service.updateMany({
    where: { id: serviceId, truckId, status: { not: "CANCELLED" } },
    data,
  });
  return count === 1;
}

/**
 * Publish or unpublish a stop, or cancel it. Cancelling also cancels the stop's
 * open orders and gives their pickup-slot seats back: a service is never
 * deleted (orders reference it), and a customer's status page doesn't look at
 * the service's status. A cancelled stop can't be reopened.
 */
/**
 * Returns false if the stop was already cancelled or gone. On a cancellation it
 * also reports how many orders went with it, so the vendor can be emailed a
 * record of what their tap actually did.
 */
export async function setServiceStatus(
  truckId: string,
  serviceId: string,
  status: "DRAFT" | "PUBLISHED" | "CANCELLED"
): Promise<{ ok: boolean; cancelledOrders: number; refunds: { orderId: string; cents: number }[] }> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.service.updateMany({
      where: { id: serviceId, truckId, status: { not: "CANCELLED" } },
      data: { status },
    });
    if (count !== 1) return { ok: false, cancelledOrders: 0, refunds: [] };
    if (status !== "CANCELLED") return { ok: true, cancelledOrders: 0, refunds: [] };

    const orders = await tx.order.findMany({
      where: { serviceId, truckId, status: { in: ["PENDING_PAYMENT", ...ACTIVE_STATUSES] } },
      select: { id: true, pickupSlotId: true, status: true, totalCents: true, refundedCents: true },
    });
    let cancelledOrders = 0;
    // What each cancelled order is owed back. The Stripe calls happen in the
    // caller, once this transaction has committed.
    const refunds: { orderId: string; cents: number }[] = [];
    for (const order of orders) {
      const cancelled = await tx.order.updateMany({
        where: { id: order.id, truckId, status: order.status },
        data: { status: "CANCELLED" },
      });
      if (cancelled.count !== 1) continue;
      cancelledOrders++;
      const owed = Math.max(0, order.totalCents - order.refundedCents);
      if (owed > 0) {
        await tx.order.updateMany({
          where: { id: order.id, truckId },
          data: { refundedCents: { increment: owed } },
        });
        refunds.push({ orderId: order.id, cents: owed });
      }
      if (order.pickupSlotId) {
        await tx.pickupSlot.updateMany({
          where: { id: order.pickupSlotId, bookedCount: { gt: 0 } },
          data: { bookedCount: { decrement: 1 } },
        });
      }
    }
    return { ok: true, cancelledOrders, refunds };
  });
}

// ─── Dish photos ───────────────────────────────────────────────────────────

/** Stores an uploaded dish photo and returns the URL to save on the item. */
export async function createDishPhoto(
  truckId: string,
  photo: { contentType: string; width: number; height: number; bytes: Uint8Array<ArrayBuffer> }
): Promise<string> {
  const row = await prisma.dishPhoto.create({ data: { truckId, ...photo }, select: { id: true } });
  return `/api/photos/${row.id}`;
}

/**
 * One photo, for /api/photos/[id]. Not scoped to a truck on purpose: menu
 * photos are public to anyone who can see the storefront, and the customer
 * fetching one has no session. The id is the only thing needed, and it is
 * already public in the storefront HTML.
 */
export async function getDishPhoto(photoId: string) {
  return prisma.dishPhoto.findUnique({
    where: { id: photoId },
    select: { contentType: true, bytes: true },
  });
}

// ─── Dashboard: settings & onboarding ──────────────────────────────────────

export async function updateNotifications(
  truckId: string,
  data: { notificationEmail: string | null; notifyNewOrder: boolean; notifyCancellation: boolean; notifyDailySummary: boolean }
): Promise<void> {
  await prisma.truck.update({ where: { id: truckId }, data });
}

export async function isSlugTaken(slug: string): Promise<boolean> {
  return (await prisma.truck.count({ where: { slug } })) > 0;
}

// ─── Dashboard: settings sections ──────────────────────────────────────────

export async function getTruckSettings(truckId: string): Promise<TruckSettings> {
  return toTruckSettings(await prisma.truck.findUniqueOrThrow({ where: { id: truckId } }));
}

export async function getOrderingDefaults(truckId: string): Promise<OrderingDefaults> {
  return prisma.truck.findUniqueOrThrow({
    where: { id: truckId },
    select: {
      timezone: true,
      defaultSlotMinutes: true,
      defaultOrdersPerSlot: true,
      orderingOpensHoursBefore: true,
      orderingClosesMinutesBefore: true,
      slotLeadMinutes: true,
    },
  });
}

// Truck.stripeAccountId / stripeOnboarded stay in the schema for per-truck
// Connect payouts later. Nothing sets them today, so nothing reads them: card
// payments run on the server's own keys (lib/stripe.ts).

export async function getLocations(truckId: string, opts: { includeArchived?: boolean } = {}): Promise<Location[]> {
  const rows = await prisma.location.findMany({
    where: { truckId, ...(opts.includeArchived ? {} : { archivedAt: null }) },
    orderBy: [{ archivedAt: { sort: "asc", nulls: "first" } }, { name: "asc" }],
  });
  return rows.map(toLocation);
}

export async function getTeam(truckId: string): Promise<TeamMember[]> {
  const rows = await prisma.membership.findMany({ where: { truckId }, orderBy: { createdAt: "asc" } });
  return rows.map((m) => ({
    id: m.id,
    clerkUserId: m.clerkUserId,
    email: m.email,
    role: m.role,
    joinedAt: m.createdAt.toISOString(),
  }));
}

export async function updateTruckProfile(
  truckId: string,
  data: { name: string; tagline: string; logoUrl: string | null }
): Promise<void> {
  await prisma.truck.update({ where: { id: truckId }, data });
}

/** Changes the storefront URL. Returns the old slug so the caller can revalidate it. */
export async function updateTruckSlug(truckId: string, slug: string): Promise<{ ok: boolean; oldSlug: string }> {
  const current = await prisma.truck.findUniqueOrThrow({ where: { id: truckId }, select: { slug: true } });
  if (current.slug === slug) return { ok: true, oldSlug: current.slug };
  try {
    await prisma.truck.update({ where: { id: truckId }, data: { slug } });
  } catch (error) {
    // Lost a race for the same slug: the unique index is the real guard.
    if (isUniqueViolation(error)) {
      return { ok: false, oldSlug: current.slug };
    }
    throw error;
  }
  return { ok: true, oldSlug: current.slug };
}

export async function updateStorefront(
  truckId: string,
  data: { brandColor: string; brandColorForeground: string; heroImageUrl: string | null }
): Promise<void> {
  await prisma.truck.update({ where: { id: truckId }, data });
}

/** Soft delete: a Service may point at this spot, so it is hidden, never removed. */
export async function setLocationArchived(truckId: string, locationId: string, archived: boolean): Promise<boolean> {
  const { count } = await prisma.location.updateMany({
    where: { id: locationId, truckId },
    data: { archivedAt: archived ? new Date() : null },
  });
  return count === 1;
}

export async function updateOrderingDefaults(truckId: string, data: OrderingDefaults): Promise<void> {
  await prisma.truck.update({ where: { id: truckId }, data });
}

export async function updateTaxRateBps(truckId: string, bps: number): Promise<void> {
  await prisma.truck.update({ where: { id: truckId }, data: { taxRateBps: bps } });
}

/**
 * Change a member's role. Refuses if it would leave the truck without an owner.
 * The check and the write share one transaction.
 */
export async function setMemberRole(truckId: string, membershipId: string, role: MembershipRole): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const member = await tx.membership.findFirst({ where: { id: membershipId, truckId } });
    if (!member) return false;
    if (member.role === "OWNER" && role !== "OWNER") {
      const owners = await tx.membership.count({ where: { truckId, role: "OWNER" } });
      if (owners <= 1) return false;
    }
    await tx.membership.update({ where: { id: member.id }, data: { role } });
    return true;
  });
}

/** Remove a member (a membership is referenced by nothing else). Keeps at least one owner. */
export async function deleteMember(truckId: string, membershipId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const member = await tx.membership.findFirst({ where: { id: membershipId, truckId } });
    if (!member) return false;
    if (member.role === "OWNER") {
      const owners = await tx.membership.count({ where: { truckId, role: "OWNER" } });
      if (owners <= 1) return false;
    }
    await tx.membership.delete({ where: { id: member.id } });
    return true;
  });
}

/** Close (or reopen) the truck. Soft: nothing is deleted, and the slug stays reserved. */
export async function setTruckArchived(truckId: string, archived: boolean): Promise<void> {
  await prisma.truck.update({ where: { id: truckId }, data: { archivedAt: archived ? new Date() : null } });
}

/** The signed-in user's own membership on this truck, or null. */
export async function getMembership(truckId: string, clerkUserId: string) {
  return prisma.membership.findUnique({ where: { truckId_clerkUserId: { truckId, clerkUserId } } });
}

/** Fills in a member's email the first time we see it, so the team list can show it. */
export async function backfillMembershipEmail(truckId: string, clerkUserId: string, email: string): Promise<void> {
  await prisma.membership.updateMany({ where: { truckId, clerkUserId, email: null }, data: { email } });
}

// ─── Team invites ──────────────────────────────────────────────────────────

/** Invites waiting on their person (not accepted, not revoked). Expired ones stay listed so they can be resent. */
export async function getPendingInvites(truckId: string, now: Date): Promise<PendingInvite[]> {
  const rows = await prisma.invite.findMany({
    where: { truckId, acceptedAt: null, revokedAt: null },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    expiresAt: i.expiresAt.toISOString(),
    expired: i.expiresAt <= now,
    token: i.token,
  }));
}

export type InviteCreated = { status: "created" | "refreshed"; inviteId: string; token: string } | { status: "already_member" };

/**
 * One pending invite per email: inviting the same address again gives the
 * existing row a fresh token, expiry and role (the old link stops working).
 */
export async function createOrRefreshInvite(
  truckId: string,
  input: { email: string; role: MembershipRole; invitedBy: string; token: string; expiresAt: Date; now: Date }
): Promise<InviteCreated> {
  const { email, role, invitedBy, token, expiresAt, now } = input;
  return prisma.$transaction(async (tx): Promise<InviteCreated> => {
    const member = await tx.membership.findFirst({ where: { truckId, email: { equals: email, mode: "insensitive" } }, select: { id: true } });
    if (member) return { status: "already_member" };

    const pending = await tx.invite.findFirst({
      where: { truckId, email: { equals: email, mode: "insensitive" }, acceptedAt: null, revokedAt: null },
      select: { id: true },
    });
    if (pending) {
      await tx.invite.update({ where: { id: pending.id }, data: { role, token, expiresAt, invitedBy, createdAt: now } });
      return { status: "refreshed", inviteId: pending.id, token };
    }
    const created = await tx.invite.create({ data: { truckId, email, role, token, invitedBy, expiresAt }, select: { id: true } });
    return { status: "created", inviteId: created.id, token };
  });
}

/** New token and a fresh week for a pending invite. Null if it isn't this truck's, or is already used or revoked. */
export async function renewInvite(
  truckId: string,
  inviteId: string,
  token: string,
  expiresAt: Date
): Promise<{ email: string; role: MembershipRole } | null> {
  const { count } = await prisma.invite.updateMany({
    where: { id: inviteId, truckId, acceptedAt: null, revokedAt: null },
    data: { token, expiresAt },
  });
  if (count !== 1) return null;
  return prisma.invite.findFirst({ where: { id: inviteId, truckId }, select: { email: true, role: true } });
}

export async function revokeInvite(truckId: string, inviteId: string, now: Date): Promise<boolean> {
  const { count } = await prisma.invite.updateMany({
    where: { id: inviteId, truckId, acceptedAt: null, revokedAt: null },
    data: { revokedAt: now },
  });
  return count === 1;
}

/**
 * The one lookup that is not scoped to a truck: the accept page has only the
 * token. The truck name is returned only for a valid invite, so a dead or
 * guessed token learns nothing.
 */
export async function getInviteByToken(token: string, now: Date) {
  const invite = await prisma.invite.findUnique({ where: { token }, include: { truck: { select: { name: true } } } });
  if (!invite) return null;
  const state = inviteState(invite, now);
  return {
    state,
    role: invite.role,
    truckId: invite.truckId,
    truckName: state === "valid" ? invite.truck.name : null,
  };
}

export type AcceptResult = { status: "joined" | "already_member" | "unknown" | "gone" | Exclude<InviteState, "valid"> };

/**
 * Turn a valid invite into a Membership. Every check and both writes share one
 * transaction, and the invite is claimed with a conditional update (same
 * discipline as slot reservation), so two clicks can't both succeed and an
 * expired, revoked or used token can never create a Membership.
 */
export async function acceptInvite(token: string, clerkUserId: string, email: string | null, now: Date): Promise<AcceptResult> {
  try {
    return await prisma.$transaction(async (tx): Promise<AcceptResult> => {
      const invite = await tx.invite.findUnique({ where: { token } });
      if (!invite) return { status: "unknown" };
      const state = inviteState(invite, now);
      if (state !== "valid") return { status: state };

      const existing = await tx.membership.findUnique({ where: { truckId_clerkUserId: { truckId: invite.truckId, clerkUserId } } });
      if (existing) return { status: "already_member" };

      const { count } = await tx.invite.updateMany({
        where: { id: invite.id, acceptedAt: null, revokedAt: null, expiresAt: { gt: now } },
        data: { acceptedAt: now },
      });
      if (count !== 1) return { status: "gone" };

      await tx.membership.create({ data: { truckId: invite.truckId, clerkUserId, email, role: invite.role } });
      return { status: "joined" };
    });
  } catch (error) {
    // Two tabs accepting at once: the unique (truck, user) index lost the race to the other one.
    if (isUniqueViolation(error)) return { status: "already_member" };
    throw error;
  }
}

/** A brand-new truck, owned by this user, with an empty default menu. */
export async function createTruckForUser(
  clerkUserId: string,
  input: { name: string; slug: string; timezone: string; notificationEmail: string | null }
): Promise<void> {
  await prisma.truck.create({
    data: {
      ...input,
      // The same address goes on the membership as well as the truck: the team
      // list shows whoever it finds here, and without it the owner appears as
      // a raw Clerk id.
      memberships: { create: { clerkUserId, role: "OWNER", email: input.notificationEmail } },
      menus: { create: { name: "Menu", isDefault: true, sections: { create: { name: "Menu", sortOrder: 0 } } } },
    },
  });
}

/**
 * A menu to start from, for a truck that has none.
 *
 * Adding every dish by hand -- name, description, price, choices -- before you
 * can take a single order is where a new vendor gives up, so this writes a
 * small one they edit into their own. Deliberately generic food rather than
 * anything resembling a real trader's menu, and it refuses once a truck has
 * items of its own, so it can never overwrite real work.
 *
 * The one modifier group is there on purpose: it is a worked example of a
 * feature nobody would otherwise find.
 */
export async function addStarterMenu(truckId: string): Promise<"added" | "not-empty" | "no-menu"> {
  const menuId = await getDefaultMenuIdForTruck(truckId);
  if (!menuId) return "no-menu";
  if ((await prisma.menuItem.count({ where: { truckId } })) > 0) return "not-empty";

  const STARTER: { section: string; items: { name: string; description: string; priceCents: number }[] }[] = [
    {
      section: "Mains",
      items: [
        { name: "House special", description: "Your signature dish. Edit this to describe it.", priceCents: 1200 },
        { name: "Classic wrap", description: "Rice, beans, salad and your choice of filling.", priceCents: 1000 },
        { name: "Side of fries", description: "Skin on, salted.", priceCents: 400 },
      ],
    },
    {
      section: "Drinks",
      items: [
        { name: "Soft drink", description: "Canned.", priceCents: 250 },
        { name: "Bottled water", description: "", priceCents: 200 },
      ],
    },
  ];

  const existing = await prisma.menuSection.findMany({ where: { menuId }, select: { id: true, name: true } });

  for (const [index, group] of STARTER.entries()) {
    // A new truck is created with one section called "Menu": reuse it for the
    // first group rather than leaving an empty one behind.
    const reusable = index === 0 ? existing[0] : existing.find((e) => e.name === group.section);
    const sectionId = reusable
      ? (await prisma.menuSection.update({
          where: { id: reusable.id },
          data: { name: group.section, sortOrder: index },
          select: { id: true },
        })).id
      : (await prisma.menuSection.create({
          data: { menuId, name: group.section, sortOrder: index },
          select: { id: true },
        })).id;

    for (const [itemIndex, item] of group.items.entries()) {
      await prisma.menuItem.create({
        data: {
          truckId,
          sectionId,
          ...item,
          sortOrder: itemIndex,
          ...(item.name === "Classic wrap" && {
            modifierGroups: {
              create: {
                name: "Filling",
                minSelect: 1,
                maxSelect: 1,
                required: true,
                options: {
                  create: [
                    { name: "Chicken", sortOrder: 0 },
                    { name: "Beef", priceDeltaCents: 100, sortOrder: 1 },
                    { name: "Vegetarian", sortOrder: 2 },
                  ],
                },
              },
            },
          }),
        },
      });
    }
  }
  return "added";
}

export const DEMO_TRUCK_SLUG = "demo-truck";

/**
 * Put this user on the seeded demo truck.
 *
 * The role is the caller's to choose, and the default is the safe one. The
 * development bypass asks for OWNER, because the whole point of it is to work
 * on the owner-only screens without signing in. A stranger tapping "Manage the
 * demo truck" on the live site gets STAFF: the demo is there to be looked at,
 * and an owner can change settings, rewrite the schedule, and -- now that
 * refunds move money -- cancel orders out of the Stripe account.
 *
 * The notification address is only taken from an owner for the same reason:
 * otherwise the first stranger through the door starts receiving the demo
 * truck's order emails.
 */
export async function joinDemoTruck(
  clerkUserId: string,
  email: string | null,
  role: MembershipRole = "STAFF"
): Promise<boolean> {
  const truck = await prisma.truck.findUnique({ where: { slug: DEMO_TRUCK_SLUG } });
  if (!truck) return false;
  await prisma.membership.upsert({
    where: { truckId_clerkUserId: { truckId: truck.id, clerkUserId } },
    // An existing member keeps the role they already have: joining twice must
    // never be a way to climb from STAFF to OWNER.
    update: {},
    create: { truckId: truck.id, clerkUserId, role },
  });
  if (role === "OWNER" && email && !truck.notificationEmail) {
    await prisma.truck.update({ where: { id: truck.id }, data: { notificationEmail: email } });
  }
  return true;
}
