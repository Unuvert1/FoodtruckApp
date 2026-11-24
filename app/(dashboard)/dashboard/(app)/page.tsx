import Link from "next/link";
import {
  getDashboardServices,
  getManagedMenu,
  getPrepList,
  getServiceOrders,
  getSetupProgress,
  getTodaysNumbers,
  requireTruckAccess,
} from "@/lib/tenant";
import { isHappeningNow } from "@/lib/service";
import { formatWhen } from "@/lib/time";
import { AutoRefresh } from "@/components/auto-refresh";
import { ServiceScreen } from "@/components/dashboard/service-screen";
import { TodaysNumbers } from "@/components/dashboard/todays-numbers";
import { SetupChecklist } from "@/components/dashboard/setup-checklist";

export const dynamic = "force-dynamic";
export const metadata = { title: "Service" };

type Props = { searchParams: Promise<{ service?: string }> };

export default async function ServicePage({ searchParams }: Props) {
  const { truck } = await requireTruckAccess();
  const { service: serviceParam } = await searchParams;

  const now = new Date();
  // The day's takings never depend on a stop: a counter sale belongs to no
  // service, so this is read before the no-stops branch, not after it.
  const [{ services, locations }, today, setup] = await Promise.all([
    getDashboardServices(truck.id, now),
    getTodaysNumbers(truck.id, truck.timezone, now),
    getSetupProgress(truck.id, now),
  ]);
  const selected =
    services.find((s) => s.id === serviceParam) ?? services.find((s) => isHappeningNow(s, now)) ?? services[0];

  if (!selected) {
    // A truck with nothing set up is not an empty queue, it is a new business.
    // Leading with "No stops scheduled" makes the app's first words to an owner
    // a complaint about something they have not done yet, with the list that
    // actually helps pushed below the fold.
    const brandNew = !setup.hasMenu && !setup.hasStop && !setup.hasOrder;

    return (
      <main className="mx-auto max-w-7xl px-4 py-12">
        <h1 className="text-[1.75rem] font-semibold tracking-[-0.02em]">
          {brandNew ? `Welcome to ${truck.name}` : "No stops scheduled"}
        </h1>
        <p className="mt-3 max-w-prose text-muted-foreground">
          {brandNew
            ? "Three things and you are trading. Each one is checked against your truck, so the list keeps itself honest."
            : "Orders show up here once you have a stop on the schedule. Add one and publish it, and this screen becomes your queue for the day."}
        </p>

        <div className="mt-6 max-w-[40rem] space-y-4">
          <SetupChecklist progress={setup} truckSlug={truck.slug} />
          {!brandNew && (
            <>
              <Link
                href="/dashboard/schedule"
                className="inline-flex h-12 items-center rounded-xl bg-foreground px-5 text-[1.0625rem] font-bold text-background outline-none focus-visible:ring-4 focus-visible:ring-foreground/30"
              >
                Go to Schedule
              </Link>
              <TodaysNumbers numbers={today} timeZone={truck.timezone} />
            </>
          )}
        </div>
      </main>
    );
  }

  const [orders, menu, prep] = await Promise.all([
    getServiceOrders(truck.id, selected.id),
    getManagedMenu(truck.id),
    getPrepList(truck.id, selected.id),
  ]);
  const stockSections = (menu?.sections ?? [])
    .map((s) => ({ ...s, items: s.items.filter((i) => !i.archived) }))
    .filter((s) => s.items.length > 0);

  return (
    <>
      <ServiceScreen
        truck={truck}
        services={services}
        locations={locations}
        selectedId={selected.id}
        orders={orders}
        stockSections={stockSections}
        prep={prep}
        stopLabel={formatWhen(selected.startsAt, truck.timezone, now)}
        today={
          <div className="space-y-4">
            <SetupChecklist progress={setup} truckSlug={truck.slug} />
            <TodaysNumbers numbers={today} timeZone={truck.timezone} />
          </div>
        }
      />
      <AutoRefresh seconds={10} />
    </>
  );
}
