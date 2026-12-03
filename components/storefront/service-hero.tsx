import { MapPin } from "lucide-react";
import type { Location, PickupSlot, Service, Truck } from "@/lib/types";
import { formatDayLabel, formatTime, formatTimeRange, formatWhen } from "@/lib/time";
import { directionsUrl, isHappeningNow, orderingWindow } from "@/lib/service";

type Props = {
  truck: Truck;
  service: Service;
  location: Location;
  firstSlot: PickupSlot | undefined;
  now: Date;
};

/**
 * "Where we are next": the one loud element on the storefront. Set like the
 * vinyl lettering on the side of a truck, on the truck's own brand color.
 */
export function ServiceHero({ truck, service, location, firstSlot, now }: Props) {
  const tz = truck.timezone;
  const live = isHappeningNow(service, now);
  const ordering = orderingWindow(service, now);

  return (
    <section
      aria-labelledby="hero-location"
      className="awning-edge bg-brand pb-12 text-brand-foreground"
    >
      <header className="mx-auto flex max-w-2xl md:max-w-3xl lg:max-w-4xl items-center justify-between px-4 pt-4">
        <p className="boxed-sm rounded-lg bg-brand-foreground px-3 py-1.5 font-street text-lg font-extrabold tracking-tight text-brand">
          {truck.name}
        </p>
      </header>

      <div className="mx-auto max-w-2xl md:max-w-3xl lg:max-w-4xl px-4 pt-10">
        <p className="flex items-center gap-2.5 text-base font-bold">
          <span>{formatDayLabel(service.startsAt, tz, now)}</span>
          {live && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-foreground px-3 py-0.5 text-sm font-bold text-brand">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full rounded-full bg-brand opacity-75 motion-safe:animate-ping" />
                <span className="relative inline-flex size-2 rounded-full bg-brand" />
              </span>
              Open now
            </span>
          )}
        </p>

        <h1
          id="hero-location"
          className="mt-3 font-street text-[clamp(3rem,14vw,6rem)] leading-[0.9] font-extrabold tracking-[-0.03em] text-balance"
        >
          {location.name}
        </h1>

        <p className="mt-4 inline-block rounded-lg border-2 border-brand-foreground px-3 py-1.5 font-street text-[1.625rem] leading-none font-bold tabular-nums">
          {formatTimeRange(service.startsAt, service.endsAt, tz)}
        </p>

        <div className="mt-5 flex items-start gap-2 text-[0.9375rem] leading-snug">
          <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 opacity-80" />
          <div>
            <p>
              {location.addressLine}, {location.city}{" "}
              <a
                href={directionsUrl(location)}
                target="_blank"
                rel="noreferrer"
                className="font-semibold underline underline-offset-4 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-foreground"
              >
                Directions<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
            {location.notes && <p className="mt-1 opacity-80">{location.notes}</p>}
            {/* The vendor's note for this stop specifically, under the standing one. */}
            {service.publicNote && <p className="mt-1 opacity-80">{service.publicNote}</p>}
          </div>
        </div>

        <div className="mt-8">
          {ordering === "open" && (
            <>
              <p className="text-[0.9375rem] leading-snug opacity-90">
                Taking orders until {formatTime(service.orderingClosesAt, tz)}.
                {firstSlot && <> Earliest pickup {formatTime(firstSlot.startsAt, tz)}.</>}
              </p>
              <a
                href="#menu"
                className="boxed press mt-4 inline-flex h-13 w-full items-center justify-center rounded-xl bg-brand-foreground px-7 text-base font-extrabold text-brand focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-foreground sm:w-auto"
              >
                Start your order
              </a>
            </>
          )}
          {ordering === "not-yet" && (
            <p className="text-[0.9375rem] leading-snug opacity-90">
              Preorders open {formatWhen(service.orderingOpensAt, tz, now)}. Have a look at the menu until then.
            </p>
          )}
          {ordering === "closed" && (
            <p className="text-[0.9375rem] leading-snug opacity-90">
              Online ordering has closed for this stop. Come say hi at the window.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
