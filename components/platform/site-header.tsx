import Link from "next/link";
import { Show } from "@clerk/nextjs";
import { Wordmark } from "@/components/platform/wordmark";
import { DEV_AUTH_BYPASS } from "@/lib/dev-auth";

const LINKS = [
  { href: "/pricing", label: "Pricing" },
  { href: "/faq", label: "Questions" },
  { href: "/blog", label: "Writing" },
];

/** Signed-out sees Log in; signed-in (or the dev bypass) goes straight to the dashboard. */
function AccountLink({ className }: { className?: string }) {
  if (DEV_AUTH_BYPASS) {
    return (
      <Link href="/dashboard" className={className}>
        Open dashboard
      </Link>
    );
  }
  return (
    <>
      <Show when="signed-out">
        <Link href="/sign-in" className={className}>
          Log in
        </Link>
      </Show>
      <Show when="signed-in">
        <Link href="/dashboard" className={className}>
          Open dashboard
        </Link>
      </Show>
    </>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b-2 border-ink bg-surface">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
      <Wordmark />

      <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
        {LINKS.map((link) => (
          <Link key={link.href} href={link.href} className={navLink}>
            {link.label}
          </Link>
        ))}
        <AccountLink className={`${navLink} ml-1`} />
        <Link
          href="/sign-up"
          className="boxed-sm press ml-2 inline-flex h-11 items-center rounded-xl bg-brand px-4.5 text-sm font-bold text-brand-foreground outline-none focus-visible:ring-4 focus-visible:ring-ink/30"
        >
          Set up your truck
        </Link>
      </nav>

      {/* Phone: a disclosure, so the menu needs no JavaScript to open. */}
      <details className="relative sm:hidden [&[open]_.menu-closed]:hidden [&:not([open])_.menu-open]:hidden">
        <summary className="boxed-sm flex h-11 cursor-pointer list-none items-center rounded-xl bg-surface px-4 text-sm font-bold outline-none select-none focus-visible:ring-2 focus-visible:ring-foreground/40">
          <span className="menu-closed">Menu</span>
          <span className="menu-open">Close</span>
        </summary>
        <div className="boxed absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-2xl bg-popover py-1">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="block px-4 py-3 text-[0.9375rem] font-medium hover:bg-signal/50">
              {link.label}
            </Link>
          ))}
          <div className="mt-1 border-t border-border pt-1">
            <AccountLink className="block px-4 py-3 text-[0.9375rem] font-semibold hover:bg-muted" />
            <Link href="/sign-up" className="block px-4 py-3 text-[0.9375rem] font-semibold hover:bg-muted">
              Set up your truck
            </Link>
          </div>
        </div>
      </details>
      </div>
    </header>
  );
}

const navLink =
  "rounded-lg px-3 py-2.5 text-sm font-bold outline-none hover:bg-signal/60 focus-visible:ring-2 focus-visible:ring-ink";
