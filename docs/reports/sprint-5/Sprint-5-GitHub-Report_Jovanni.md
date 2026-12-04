# Sprint 5 — GitHub Report — Jovanni

- **Repository:** https://github.com/Unuvert1/FoodtruckApp
- **Sprint:** Sprint 5 (Nov 23 – Dec 7, 2026, as in the Sprint 5 Jira report)
- **GitHub username:** Jmaya100
- **Search used:** `is:pr is:merged author:Jmaya100 merged:2026-11-23..2026-12-07`
- **Live site:** https://foodtruck-app-one.vercel.app
- **Report date:** Dec 3, 2026 (sprint still running until Dec 7; numbers are as of this date and get refreshed at sprint close)

## Pull Requests merged during the sprint

| # | Title | Link | Author | Reviewers | Merged |
|---|---|---|---|---|---|
| 23 | Redesign customer pages: street-food look (FPS-79 to FPS-82) | https://github.com/Unuvert1/FoodtruckApp/pull/23 | Jmaya100 | Not checked | 2026-12-02 (9:14 pm CST) |
| 24 | Let place names wrap on the home page stop sign instead of cutting off | https://github.com/Unuvert1/FoodtruckApp/pull/24 | Jmaya100 | Not checked | 2026-12-02 (9:49 pm CST) |

**PR contents**

- **#23** — The customer-facing redesign: home page, truck page, checkout and order status (31 files, +284 / −191 lines). Covers Jira tickets FPS-79 to FPS-82.
  - **FPS-79 (design basics):** added the Bricolage Grotesque font as `--font-street` and a `.street` theme in `app/globals.css`, plus three style building blocks: `boxed` (a 2 px dark outline and a hard shadow), `boxed-sm` (a smaller version) and `press` (buttons and cards that lift on hover and press into their shadow, switched off for people who ask for reduced motion). The `.street` theme is applied only in the platform and storefront layouts, so the vendor dashboard keeps its own palette and fonts. The truck's own color still comes in through `--brand`.
  - **FPS-80 (home page):** restyled the existing home page and its pieces (`site-header`, `site-footer`, `wordmark`, `stop-board`), plus the pricing, FAQ, blog and legal pages (heading font only). It restyles the page Unubileg built in Sprint 4 (FPS-76) instead of rebuilding it.
  - **FPS-81 (truck page):** restyled the truck-color header, stop details, upcoming stops, menu cards, the +/− buttons, the section chips and the bottom order bar (`components/storefront/`).
  - **FPS-82 (checkout and order status):** restyled the checkout form (items, pickup-time and tip tiles, details, totals, the fixed Place order bar) and the order status page (header with the order number, tracker, receipt, ready alert).
  - Class names and styles only. No change to the cart, pricing, server actions, order creation or the Stripe flow. No test files changed; type-check, lint and all 228 tests pass, and the Vercel build succeeded.
- **#24** — The "Today's stops" sign on the home page cut long place names off with an ellipsis. The name now wraps onto a second line (1 file, +1 / −1 line). Tracked under FPS-80.

Both pull requests were built with AI assistance (the commits carry a co-author line for Claude).

## Pending

One more change is ready and not merged at the time of this report: **a contrast fix for the home page** on the branch `ui/a11y-contrast` (1 commit, `components/platform/stop-board.tsx`, +1 / −1 line). Lighthouse scored the home page 95 for accessibility because the yellow "Taking orders" label on the green sign has about 4.2:1 contrast. The fix changes the label to white. After it is merged and deployed, the home page needs to be re-run (expected 100).

Also still to go into the repository: the two Sprint 5 reports (`docs/reports/sprint-5/`) and my Sprint 5 recording in `docs/recordings/`, with its row in the recordings README (only `Sprint5-Unubileg-Recording.mp4` is there so far).

## Commit Activity

| Metric | Value |
|---|---|
| Commits on `main` | 2 from me this sprint (PRs #23 and #24, both squash-merged) |
| Files changed on `main` | 32 (31 in #23, 1 in #24) |
| Lines added / removed | +285 / −192 |
| Date range | Both merged on 2026-12-02 |
| Direct pushes to `main` | None. All of my work reached `main` through a pull request. |
| Tests | 228 passing, unchanged (no test files touched) |

## My focus this sprint

The customer-side UI upgrade, the live checks, and the final wrap-up. My teammate stayed on the vendor side and the hosting accounts, so there was no overlap in the code.

Jira: nine tickets (FPS-61, FPS-79 to FPS-84, FPS-88 and FPS-89; 23 story points). Eight are done (22 points). FPS-89 (these reports) is the one still open.

Other work this sprint that does not show up as a merged pull request:

- Planned Sprint 5 with my teammate: set the goal, wrote the tickets with "done when" lists (FPS-79 to FPS-89), and shared the new look as a mockup (a link and an `.html` file) before building it.
- Noticed that FPS-80 described a home page that Unubileg had already rebuilt in Sprint 4, and did it as a restyle instead of a second rebuild.
- Checked the redesign on the live site after the merge: the home page, `/demo-truck`, an item with options, a sold-out item, checkout and the order page.
- Ran Lighthouse (accessibility, mobile, live site): /pricing 100, /faq 100, /demo-truck 100, checkout 100, order status 100, home page 95 (the contrast issue above).
- Tested payments on the live site in Stripe test mode: the success card (order A02), a declined card and an expired card all behaved correctly, and the "not open yet" banner showed correctly on a stop whose orders open the next morning (FPS-84).
- Updated the Jira tickets with what was built and what was checked, including which checks were not run.

## Not merged yet / not mine

- The contrast fix on `ui/a11y-contrast` is not merged (see Pending).
- Three live checks from FPS-84 were not run: following an order to "ready" on the vendor dashboard, the ready alert, and the stop note on the live checkout page. They need the vendor sign-in on the live site.
- The item-options pop-up still has the old plain look; it uses shadcn's sheet and was left out of the redesign.
- My teammate's pull requests are not counted here: #21 (the Service tab badge fix, merged Nov 24) and #22 (refunds through Stripe, Insights, CSV export, prep list and kitchen tickets, the activity log, security and bug fixes, and production readiness; 51 files, +2,768 / −91, merged Dec 1). He reports on them in his own GitHub report.
