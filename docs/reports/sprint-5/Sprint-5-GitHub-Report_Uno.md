# Sprint 5 — GitHub Report — Uno

- **Repository:** https://github.com/Unuvert1/FoodtruckApp
- **Sprint:** Sprint 5 (final)
- **GitHub username:** Unuvert1
- **Report date:** Dec 1, 2026
- **Branch:** `feature/sprint-5-refunds-insights`
- **Live site:** https://foodtruck-app-one.vercel.app

## What I worked on

The vendor side, for the last time. The sprint had two halves that were not
planned as a pair: closing the one hole left in the product, and then finding
out what else was quietly broken once I went looking properly.

**Refunds were the last thing that didn't work.** Cancelling a paid order, or
removing a line from one, wrote a number to `Order.refundedCents` and moved no
money at all. The customer was told their order was cancelled and nothing
reached their card. Four `TODO(Stream C)` markers sat where the Stripe call
belonged, and they had been there since Sprint 3.

They are gone, and not by being reworded. Two rules shaped the implementation.
The Stripe call never runs inside a database transaction — a rollback *after*
the money moved would hide the refund and send it again on the next attempt.
And every refund carries an idempotency key built from the thing being refunded,
`cancel:<orderId>` or `void:<lineItemId>`, never from the clock, so a double tap
or a retry pays once. A new column, `Order.stripeRefundedCents`, records how
much actually went back, which is what makes `refundedCents` honest: the
difference is still owed in cash at the window.

A refund that fails never undoes the cancellation. The customer has been told
their order is gone and that has to stay true, so the outcome comes back as a
notice the vendor reads instead.

**Insights, because the app could not answer "how did last week go".** Twenty-nine
screens and not one of them looked further back than today. There is a range now
— 7, 14 or 30 days, in the URL so it can be reloaded or sent to whoever else is
working — showing takings per day, best sellers, when orders arrive, and the
totals against the same length of time before. Every day in the range is drawn
including the empty ones, because a chart with the quiet days missing redraws a
week as busier than it was.

**Three things found while planning, not by anyone reporting them.** This is the
part of the sprint I'd defend hardest.

The first is the worst. `joinDemoTruck` created its membership with
`role: "OWNER"`, unconditionally, and the "Manage the demo truck" button is
offered in production whenever `ALLOW_DEMO_TRUCK_JOIN` is set — which is exactly
what I had recommended doing to test Clerk sign-in. Anyone who signed up would
have had every customer's name and phone number, the settings, the schedule, and
now that refunds work, the ability to move money out of the Stripe account. I
had recommended opening it myself, a week earlier, without checking what it
granted.

The second: `charge.refunded` was explicitly ignored by the webhook. Refunding
someone from the Stripe dashboard is how a vendor handles a one-off, and the app
would have gone on showing that money as taken. Harmless before this sprint;
actively contradictory the moment refunds existed.

The third: a pickup seat is reserved before payment so a slot cannot oversell
mid-checkout, and the only thing that ever released one was Stripe's
`checkout.session.expired` — a day later, if the webhook is registered at all.
Every abandoned checkout ate capacity permanently. The schema has carried
`@@index([status, placedAt]) // the unpaid-order sweep` since the beginning. The
index was added and the sweep was never written.

**Onboarding, which was telling new vendors the wrong thing first.** A brand-new
truck's opening screen was a large heading reading "No stops scheduled" — the
app's first words to someone who had just signed up were a complaint about
something they hadn't done, with the checklist that actually helps pushed below
the fold. It leads with a welcome now. The empty menu, which is the step where a
real vendor closes the tab, can be filled from a sample of five dishes to edit.

**A prep list, which is arguably the thing the product was for.** Nothing
answered "what do I cook for this stop". A vendor with fourteen pre-orders had to
open each one and count — and knowing the prep *before* the rush is the entire
reason a truck would take pre-orders. It counts per dish and per choice, because
twelve tacos is not a prep list when five are corn and seven are flour. Orders
print as kitchen tickets rather than as the web page.

**Tips and tax had been collected since Sprint 2 and reported nowhere.** Not on a
screen, not in the summary email, not in the Insights page I had written that
same morning. If staff split tips at close there was no way to find the total
without querying the database. Both are shown now, apart from takings, because
neither is the truck's money to keep.

**An activity log, because staff can now move money.** Who cancelled, who removed
what, what was refunded and what failed. Append-only: nothing in the app edits or
deletes a row, since a record that can be rewritten answers no question worth
asking. Writing a row never throws out to its caller either — an action that
already happened must not report failure because the record of it couldn't be
written.

**Production housekeeping.** The dashboard had no error boundary, so a crash
mid-service showed the framework's default page with no way back. The marketing
site built last sprint had no `robots.txt` and no sitemap, and being found is the
only reason that site exists. Checkout had no rate limit, so one caller could
sell out a stop for free. And there was nothing to point an uptime monitor at.
All four are in.

## Commit activity

| Metric | Value |
|---|---|
| Commits on `feature/sprint-5-refunds-insights` | 7 |
| Files changed | 47 |
| Lines added / removed | +2,333 / −91 |
| New files | 18 |
| Database migrations | 2 |
| Tests | 228 passing, up from 204 |

One further commit, `5e6137f`, is already on `main` as PR #21 — a badge fix found
during Sprint 4 demo preparation.

Built with AI assistance.

## Static analysis

Full report in `docs/reports/sprint-5/static-analysis/`.

| | Sprint 3 | Sprint 4 | Sprint 5 |
|---|---|---|---|
| SonarJS findings | 51 | 55 | 55 |
| Lines scanned | 13,610 | 16,954 | 18,907 |
| Per 1,000 lines | 3.75 | 3.24 | **2.91** |

The count held flat while the code grew 11.5%, so density fell for the second
sprint running. Sprint 3 and Sprint 4 were **re-scanned from their own commits**
through temporary git worktrees with today's rules, rather than quoting what
those reports printed — the earlier scans used a slightly different file scope,
and a trend measured three different ways is not a trend.

`todo-tag` went 7 → 4 → 0. The four that remained were the Stream C refund
markers, and they are gone because the work was done.

Five findings introduced by this sprint's own code were fixed before the scan
rather than reported, including a trailing-slash regex in `site-url.ts` that
backtracks super-linearly on a value read from an environment variable.

Dependencies are identical to Sprint 4 to the finding, because this sprint added
none. One thing did need doing: `zod`, a direct dependency every server action
validates through, carried a high-severity advisory for memory exhaustion on
oversized collections — which is precisely what a public checkout endpoint hands
it. Upgraded 4.6.5 → 4.6.7. Deferred and named for Sprint 6: `postcss`, four
findings including two high, whose only fix is a major upgrade to Next 16 a week
before submission.

## Working alongside Jovanni

He planned Sprint 5 on Nov 23 and took the customer-facing UI upgrade — the new
look, the truck page, checkout and order status, the Lighthouse pass — plus the
final wrap-up and reports. I stayed on the vendor side and the infrastructure, so
there was no overlap in the code.

One near miss worth recording. His **FPS-80**, "new home page (hero, today's
stops board, how it works)", describes the page I rebuilt in Sprint 4 and which
is live now. Caught it while reading his tickets rather than after he'd spent a
sprint on it. Raising it was left to him and me directly rather than in Jira.

The deployment split from Sprint 4 persists: Vercel's free plan has no team
members, so he cannot open the project, and anything needing an environment
variable has to come through me.

## Bugs found while testing

- **The Service tab pulsed at 6 with an empty queue.** The nav count had no bound
  on time or stop; the six were test orders on the *previous day's* stop at the
  same location, already outside the screen's two-hour window and reachable from
  no screen but Orders. Merged early as PR #21.
- **`prisma db seed` has been broken since Sprint 4.** The seed deletes a truck's
  locations, and `ScheduleRule.locationId` has no cascade, so every run died on a
  foreign key. This is *why* the live database still held Sprint 4's test orders:
  the cleanup step could not have worked and nobody had run it to find out.
- **The cron had never run, once.** `CRON_SECRET` was set nowhere, so
  `/api/cron/sweep` returned 503 permanently. Repeating stops would have silently
  stopped extending a fortnight out, orders would have stuck on READY, and no
  daily summary could ever have sent.

## What is not done

- **The branch is not merged.** Seven commits, open against `main`.
- **No email has ever been sent.** `RESEND_API_KEY` is still empty. The two
  Sprint 4 senders and the new-order email remain unexercised — a deliberate
  decision to spend the remaining time elsewhere, not an oversight.
- **Refunds have not been exercised against a real Stripe charge.** The code path
  is tested and the live database has the column, but every order currently in it
  predates Stripe, so each one correctly reports "nothing was charged online".
- **No order note field.** A customer cannot say "no onions" or flag an allergy;
  there is nowhere to put it. The input belongs on Jovanni's checkout page, so it
  needs agreeing with him rather than building unilaterally.
- **Phone layout** of Insights, the prep sheet and the activity log has not been
  checked on a real device.

## Jira tickets

Done this sprint: FPS-58 (Clerk on the live site), FPS-86 (live cleanup and
CRON_SECRET), FPS-90 (Stripe refunds), FPS-91 (Insights), FPS-92 (CSV export),
FPS-93 (demo-truck privilege), FPS-94 (`charge.refunded`), FPS-95 (abandoned
checkouts), FPS-96 (broken seed), FPS-97 (onboarding), FPS-98 (prep list and
kitchen tickets), FPS-99 (tips and tax), FPS-100 (activity log), FPS-101
(production readiness), FPS-102 (static analysis), FPS-103 (Service tab badge).
**45 story points.**

Open and assigned to me: FPS-85 (review Jovanni's UI changes against the vendor
side), which cannot start until his work lands, and FPS-87 (final vendor
bug-fix pass and live test), which wants the branch merged first.
