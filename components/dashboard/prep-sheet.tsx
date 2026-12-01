"use client";

import { useState, useSyncExternalStore } from "react";
import { Printer } from "lucide-react";
import type { PrepList } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

const WIDE = "(min-width: 1024px)";

function useIsWide() {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(WIDE);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE).matches,
    () => false
  );
}

/**
 * What to cook, before anyone turns up.
 *
 * Knowing this ahead of the rush is the reason a truck takes pre-orders, and
 * until now the only way to find out was to open every order and count. Sits
 * beside Stock, because both are things you check between orders.
 */
function description(totalOrders: number, stopLabel: string): string {
  if (totalOrders === 0) return "Nothing ordered for this stop yet.";
  const orders = `${totalOrders} ${totalOrders === 1 ? "order" : "orders"}`;
  return `Everything ordered for ${stopLabel}, across ${orders}. Cancelled orders and removed items are left out.`;
}

export function PrepSheet({ prep, stopLabel }: { prep: PrepList; stopLabel: string }) {
  const [open, setOpen] = useState(false);
  const wide = useIsWide();
  const dishes = prep.items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={dishes > 0 ? `Prep, ${dishes} items to make` : "Prep"}
        className="flex h-11 shrink-0 items-center rounded-xl border border-border px-3 text-[0.9375rem] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-foreground/40"
      >
        {dishes > 0 ? `Prep · ${dishes}` : "Prep"}
      </button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side={wide ? "right" : "bottom"}
          className={cn(
            "gap-0 overflow-y-auto bg-surface p-0 shadow-none",
            wide ? "w-full sm:max-w-sm" : "max-h-[85dvh] rounded-t-3xl"
          )}
        >
          <SheetHeader className="pr-14">
            <SheetTitle className="text-base font-semibold">Prep list</SheetTitle>
            <SheetDescription className="text-[0.8125rem]">
              {description(prep.totalOrders, stopLabel)}
            </SheetDescription>
          </SheetHeader>

          {prep.items.length > 0 && (
            <>
              {/* The printable region: the list and a heading, nothing else. */}
              <div data-print-region>
                <h2 className="hidden px-5 pb-2 text-[1.0625rem] font-semibold print:block">
                  Prep · {stopLabel}
                </h2>
                <ul className="divide-y divide-border border-t border-border">
                {prep.items.map((item) => (
                  <li key={item.name} className="px-5 py-3.5">
                    <div className="flex items-baseline justify-between gap-4">
                      <span className="font-semibold">{item.name}</span>
                      <span className="shrink-0 text-[1.25rem] font-semibold tabular-nums">{item.quantity}</span>
                    </div>
                    {item.choices.length > 0 && (
                      <p className="mt-1 text-[0.8125rem] text-muted-foreground">
                        {item.choices.map((c) => `${c.label} ×${c.quantity}`).join(" · ")}
                      </p>
                    )}
                  </li>
                  ))}
                </ul>
              </div>

              <div data-print-hide className="px-5 py-4">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-border px-4 text-[0.9375rem] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-foreground/40"
                >
                  <Printer aria-hidden className="size-4" />
                  Print
                </button>
                <p className="mt-2 text-[0.8125rem] text-muted-foreground">
                  Prints just this list, for taping up in the truck.
                </p>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}
