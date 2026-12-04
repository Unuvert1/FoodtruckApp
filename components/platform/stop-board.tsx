// The product's whole idea as one object: a truck's week, each stop with its
// own ordering window. It leads the home page instead of being described.
// Styled as a green highway sign on a post.

const WEEK = [
  { day: "Tue", place: "Riverside Brewing Co.", hours: "5–9 pm", state: "Taking orders", live: true },
  { day: "Wed", place: "Halsted Office Park", hours: "11 am–2 pm", state: "Preorders open" },
  { day: "Fri", place: "Lakeview Night Market", hours: "5–10 pm", state: "Opens Thu 9 am" },
  { day: "Sat", place: "Northfield Farmers Market", hours: "9 am–1 pm", state: "Opens Fri 5 pm" },
];

export function StopBoard() {
  return (
    <div className="mx-auto w-full max-w-xl">
      <div className="boxed overflow-hidden rounded-3xl bg-brand text-brand-foreground" style={{ boxShadow: "7px 7px 0 var(--ink)" }}>
        <div className="m-2 rounded-2xl border-2 border-brand-foreground/70 px-1">
          <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-5">
            <p className="font-street text-xl leading-none font-extrabold tracking-tight sm:text-2xl">Today&apos;s stops</p>
            <p className="rounded-md bg-signal px-2 py-1 text-xs font-extrabold text-signal-foreground sm:text-sm">
              Ranger Truck
            </p>
          </div>

          <ul className="divide-y divide-brand-foreground/30 border-t-2 border-brand-foreground/70">
            {WEEK.map((stop) => (
              <li key={stop.day} className="flex items-baseline gap-3 px-4 py-3.5 sm:gap-4 sm:px-5 sm:py-4">
                <span className="w-10 shrink-0 font-street text-xl font-extrabold text-signal sm:text-2xl">{stop.day}</span>

                <span className="min-w-0 flex-1">
                  <span className="block font-street text-[1.25rem] leading-tight font-bold text-balance sm:text-2xl">
                    {stop.place}
                  </span>
                  <span className="mt-0.5 block text-[0.8125rem] text-brand-foreground/85 tabular-nums sm:text-sm">
                    {stop.hours}
                  </span>
                </span>

                <span
                  className={`shrink-0 text-right text-[0.8125rem] font-bold sm:text-sm ${
                    stop.live ? "text-brand-foreground" : "text-brand-foreground/80"
                  }`}
                >
                  {stop.live && (
                    <span aria-hidden className="relative mr-1.5 inline-flex size-2 align-middle">
                      <span className="absolute inset-0 animate-ping rounded-full bg-signal opacity-70 motion-reduce:animate-none" />
                      <span className="relative inline-flex size-2 rounded-full bg-signal" />
                    </span>
                  )}
                  {stop.state}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {/* The sign's post. */}
      <div aria-hidden className="mx-auto h-8 w-5 border-x-2 border-ink bg-[#26302a]" />
    </div>
  );
}
