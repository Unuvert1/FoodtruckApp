import Link from "next/link";
import { cn } from "@/lib/utils";

export function Wordmark({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        "inline-flex items-center gap-2 rounded-md font-street text-2xl leading-none font-extrabold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ink",
        className
      )}
    >
      <span aria-hidden className="boxed-sm inline-flex size-7 items-center justify-center rounded-lg bg-signal text-base">
        ★
      </span>
      FoodtruckApp
    </Link>
  );
}
