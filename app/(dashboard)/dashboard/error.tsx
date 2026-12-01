"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

/**
 * Catches anything that throws while rendering a dashboard page.
 *
 * A vendor hitting this is mid-service with a queue in front of them, so the
 * wording says what is and is not affected: orders already placed are in the
 * database, and the customer-facing storefront is a separate route tree that
 * this boundary's failure does not touch.
 */
export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col justify-center px-4 py-12">
      <h1 className="text-[1.75rem] font-semibold tracking-[-0.02em]">Something went wrong</h1>
      <p role="alert" className="mt-3 text-muted-foreground">
        This screen could not load. Orders already placed are saved, and your ordering page is still taking them.
      </p>

      <div className="mt-6 flex flex-wrap gap-3">
        <Button onClick={reset} className="h-12 rounded-xl px-6 text-base font-semibold">
          Try again
        </Button>
        <Link
          href="/dashboard"
          className="inline-flex h-12 items-center rounded-xl border border-border px-5 text-base font-semibold outline-none focus-visible:ring-4 focus-visible:ring-ring/40"
        >
          Back to Service
        </Link>
      </div>

      {error.digest && (
        <p className="mt-6 text-[0.8125rem] text-muted-foreground">
          If you report this, quote <code className="font-mono">{error.digest}</code>.
        </p>
      )}
    </main>
  );
}
