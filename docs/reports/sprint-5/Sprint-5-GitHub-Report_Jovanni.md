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
| 25 | Fix low-contrast 'Taking orders' label on the home page stop sign (Lighthouse) | https://github.com/Unuvert1/FoodtruckApp/pull/25 | Jmaya100 | Not checked | 2026-12-03 (11:07 pm CST) |
| 26 | Docs/sprint5 jovanni: Sprint 5 reports, recordings README row and the Sprint 5 recording | https://github.com/Unuvert1/FoodtruckApp/pull/26 | Jmaya100 | None recorded on GitHub (merged by Unuvert1, no review comments) | 2026-12-03 (11:07 pm CST) |

**PR contents**

- **#23** — The customer-facing redesign: home page, truck page, checkout and order status (31 files, +284 / −191 lines). Covers Jira tickets FPS-79 to FPS-82.
  - **FPS-79 (design basics):** added the Bricolage Grotesque font as `--font-street` and a `.street` theme in `app/globals.css`, plus three style building blocks: `boxed` (a 2 px dark outline and a hard shadow), `boxed-sm` (a smaller version) and `press` (buttons and cards that lift on hover and press into their shadow, switched off for people who ask for reduced motion). The `.street` theme is applied only in the platform and storefront layouts, so the vendor dashboard keeps its own palette and fonts. The truck's own color still comes in through `--brand`.
  - **FPS-80 (home page):** restyled the existing home page and its pieces (`site-header`, `site-footer`, `wordmark`, `stop-board`), plus the pricing, FAQ, blog and legal pages (heading font only). It restyles the page Unubileg built in Sprint 4 (FPS-76) instead of rebuilding it.
  - **FPS-81 (truck page):** restyled the truck-color header, stop details, upcoming stops, menu cards, the +/− buttons, the section chips and the bottom order bar (`components/storefront/`).
  - **FPS-82 (checkout and order status):** restyled the checkout form (items, pickup-time and tip tiles, details, totals, the fixed Place order bar) and the order status page (header with the order number, tracker, receipt, ready alert).
  - Class names and styles only. No change to the cart, pricing, server actions, order creation or the Stripe flow. No test files changed; type-check, lint and all 228 tests pass, and the Vercel build succeeded.
- **#24** — The "Today's stops" sign on the home page cut long place names off with an ellipsis. The name now wraps onto a second line (1 file, +1 / −1 line). Tracked under FPS-80.
- **#25** — A contrast fix for the home page (1 file, +1 / −1 line, `components/platform/stop-board.tsx`). Lighthouse scored the home page 95 for accessibility because the yellow "Taking orders" label on the green sign had about 4.2:1 contrast. The label is now white. After the deploy the home page was re-run: 100. Tracked under FPS-83.
- **#26** — Documentation: the two Sprint 5 reports in `docs/reports/sprint-5/`, my Sprint 5 recording (`docs/recordings/Sprint5-Jovanni-Recording.mp4`, 57 seconds, silent, 48 MB) and its row and description in the recordings README (4 files, +316 lines, not counting the video). Tracked under FPS-88 and FPS-89.

All four pull requests were built with AI assistance (the commits carry a co-author line for Claude).

## Pending

Nothing of mine is waiting to be merged. A final refresh of these two reports at sprint close, if any numbers change, would go in as one more small documentation pull request.

## Commit Activity

| Metric | Value |
|---|---|
| Commits on `main` | 4 from me this sprint (PRs #23, #24, #25 and #26, all squash-merged) |
| Files changed on `main` | 37 (31 in #23, 1 in #24, 1 in #25, 4 in #26) |
| Lines added / removed | +602 / −193 (not counting the video file) |
| Date range | 2026-12-02 to 2026-12-03 |
| Direct pushes to `main` | None. All of my work reached `main` through a pull request. |
| Tests | 228 passing, unchanged (no test files touched) |

## My focus this sprint

The customer-side UI upgrade, the live checks, and the final wrap-up. My teammate stayed on the vendor side and the hosting accounts, so there was no overlap in the code.

Jira: nine tickets (FPS-61, FPS-79 to FPS-84, FPS-88 and FPS-89; 23 story points). Eight are done (22 points). FPS-89 (these reports) is the one still open.

Other work this sprint that does not show up as a merged pull request:

- Planned Sprint 5 with my teammate: set the goal, wrote the tickets with "done when" lists (FPS-79 to FPS-89), and shared the new look as a mockup (a link and an `.html` file) before building it.
- Noticed that FPS-80 described a home page that Unubileg had already rebuilt in Sprint 4, and did it as a restyle instead of a second rebuild.
- Checked the redesign on the live site after the merge: the home page, `/demo-truck`, an item with options, a sold-out item, checkout and the order page.
- Ran Lighthouse (accessibility, mobile, live site): /pricing 100, /faq 100, /demo-truck 100, checkout 100, order status 100, home page 95 on the first run and 100 after the contrast fix (#25) was deployed.
- Tested payments on the live site in Stripe test mode: the success card (order A02), a declined card and an expired card all behaved correctly, and the "not open yet" banner showed correctly on a stop whose orders open the next morning (FPS-84).
- Updated the Jira tickets with what was built and what was checked, including which checks were not run.

## Not merged yet / not mine

- Three live checks from FPS-84 were not run: following an order to "ready" on the vendor dashboard, the ready alert, and the stop note on the live checkout page. They need the vendor sign-in on the live site.
- The item-options pop-up still has the old plain look; it uses shadcn's sheet and was left out of the redesign.
- My teammate's pull requests are not counted here: #21 (the Service tab badge fix, merged Nov 24) and #22 (refunds through Stripe, Insights, CSV export, prep list and kitchen tickets, the activity log, security and bug fixes, and production readiness; 51 files, +2,768 / −91, merged Dec 1). He reports on them in his own GitHub report.
