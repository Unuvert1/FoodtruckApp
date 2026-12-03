import Link from "next/link";
import type { Location, Service, Truck } from "@/lib/types";
import { formatDayParts, formatTimeRange, formatWhen } from "@/lib/time";
import { isHappeningNow, orderingWindow } from "@/lib/service";
import { cn } from "@/lib/utils";

type Props = {
  truck: Truck;
  services: Service[];
  locations: Record<string, Location>;
  selectedId: string;
  now: Date;
};

export function UpcomingServices({ truck, services, locations, selectedId, now }: Props) {
  const tz = truck.timezone;

  return (
    <section aria-labelledby="stops-heading" className="mx-auto max-w-2xl md:max-w-3xl lg:max-w-4xl px-4 pt-6">
      <h2 id="stops-heading" className="font-street text-[1.75rem] leading-tight font-extrabold tracking-tight">
        Upcoming stops
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Pick a stop to order for it.</p>

      <ul className="boxed mt-4 divide-y-2 divide-ink overflow-hidden rounded-2xl bg-surface md:grid md:grid-cols-2 md:gap-4 md:divide-y-0 md:overflow-visible md:rounded-none md:border-0 md:bg-transparent md:shadow-none">
        {services.map((service) => {
          const location = locations[service.locationId];
          const { weekday, day } = formatDayParts(service.startsAt, tz);
          const selected = service.id === selectedId;
          const ordering = orderingWindow(service, now);

          let availability: string;
          if (isHappeningNow(service, now)) availability = "Open now";
          else if (ordering === "open") availability = "Preorder";
          else if (ordering === "not-yet") availability = `Orders open ${formatWhen(service.orderingOpensAt, tz, now)}`;
          else availability = "Ordering closed";

          return (
            <li key={service.id} className="md:boxed md:overflow-hidden md:rounded-2xl md:bg-surface">
              <Link
                href={`/${truck.slug}?service=${service.id}`}
                scroll={false}
                aria-current={selected ? "true" : undefined}
                className={cn(
                  "relative flex items-center gap-4 px-4 py-3.5 outline-none focus-visible:bg-muted",
                  selected && "bg-brand/10"
                )}
              >
                {selected && <span aria-hidden className="absolute inset-y-0 left-0 w-1.5 bg-brand" />}
                <div className="w-10 shrink-0 text-center">
                  <p className="text-xs font-bold text-ink/80 uppercase">{weekday}</p>
                  <p className="font-street text-[1.75rem] leading-none font-extrabold tabular-nums">{day}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{location.name}</p>
                  <p className="text-sm text-ink/75 tabular-nums">
                    {formatTimeRange(service.startsAt, service.endsAt, tz)}
                  </p>
                  <p className={cn("mt-0.5 text-sm", ordering === "open" ? "font-bold text-brand" : "text-ink/75")}>
                    {availability}
                  </p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
