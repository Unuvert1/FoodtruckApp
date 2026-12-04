# Sprint 5 Jira Report — FoodtruckApp

**Jira Project:** Foodtruck Project SWE1 (`FPS`)
Link: https://jovanniandunoteam.atlassian.net/jira/software/projects/FPS/boards/3

**Sprint:** Sprint 5 (Sprint ID 38), Nov 23 – Dec 7, 2026 — **Active** (closes Dec 7)

**Sprint Goal:** Final sprint. The customer side gets its full UI upgrade (new look and
structure) on the live site, the last bugs are fixed, and the final reports and demo
are done. No new features.

**Live site:** https://foodtruck-app-one.vercel.app

**Report date:** Dec 3, 2026. Numbers are as of this date, with four days of the sprint
left. They get refreshed at sprint close.

---

## Sprint Commitment vs Delivery

| Metric | Count |
|---|---|
| Issues in the sprint | 27 |
| Issues completed | 25 |
| Issues in progress | 0 |
| Issues not started | 2 (FPS-87, FPS-89) |
| Issues added mid-sprint | 14 (FPS-90 to FPS-103) |

Thirteen issues were planned when the sprint was set up: eleven new tickets (FPS-79 to
FPS-89, almost all of them the customer-side UI upgrade) plus two carried over from
Sprint 4, FPS-58 (Clerk sign-in on the live site) and FPS-61 (the README's Vercel
section). Both carried issues are now closed: FPS-58 on Dec 1 and FPS-61 on Dec 2.

Fourteen issues were added during the sprint, all of them vendor-side work and bug fixes
by Unubileg: refunds through Stripe, an Insights page, CSV export, a prep list and
kitchen tickets, an activity log, onboarding, production readiness, static analysis and
six bug fixes. The sprint goal said "no new features", so these are a scope change; they
are described under Blockers & Scope Changes.

One overlap was spotted while planning. FPS-80 ("new home page") describes a page that
Unubileg had already rebuilt in Sprint 4 (FPS-76). Rather than build it twice, FPS-80 was
done as a restyle of the page that is live, using the same hero and stop board.

---

## Issue Breakdown by Type

| Type | To Do | In Progress | Done |
|---|---|---|---|
| Story | 0 | 0 | 7 |
| Task | 2 | 0 | 12 |
| Bug | 0 | 0 | 6 |

Every Story and every Bug is closed. The two open issues are both Tasks: FPS-87 (the
final vendor bug-fix pass) and FPS-89 (these reports).

---

## Per-Student Work Allocation

| Student | Issues Assigned | Issues Completed |
|---|---|---|
| Unubileg (vendor dashboard, refunds, reporting, hosting, infrastructure) | 18 | 17 |
| Jovanni Maya (customer-side UI upgrade, live checks, final wrap-up, reports) | 9 | 8 |

The work was split by surface again. Jovanni owns the customer
pages (home, truck page, checkout, order status) and Unubileg owns the vendor dashboard
and the hosting accounts. The two big pull requests of the sprint, #22 (vendor) and #23
(customer), both merged to `main`, and PR #23 changed styling only, so the vendor
screens were not touched.

FPS-79 (agree the look with Unubileg) was done by sharing the mockup as a link and an
`.html` file. FPS-85 (review the UI changes so the vendor side is not affected) is
Unubileg's and was closed on Dec 3.

The deployment split from Sprint 4 still applies: Vercel's free plan has no team
members, so Jovanni cannot open the Vercel project and anything that needs an
environment variable goes through Unubileg.

---

## Estimation & Accuracy

| Metric | Value |
|---|---|
| Total story points in the sprint | 73 |
| Story points completed | 69 |
| Completion % | 95% |

Per person, completed: Unubileg 47 of 50, Jovanni 22 of 23. The four points left are
FPS-87 (3 points, Unubileg) and FPS-89 (1 point, Jovanni).

The plan was 32 points (FPS-58, FPS-61 and FPS-79 to FPS-89). The 14 issues added during
the sprint were another 41 points, so 56% of the final total was not in the plan when
the sprint began.

Jovanni's two 5-point tickets, FPS-80 (home page) and FPS-81 (truck page), were the
largest. Both turned out to be restyles of components that already existed rather than
new builds, which is why the whole customer redesign (FPS-79 to FPS-82) changed class
names and styles only and left the cart, pricing, checkout logic and Stripe flow alone.

---

## Live-Site Testing (FPS-83 and FPS-84)

Tested on Dec 3 against https://foodtruck-app-one.vercel.app, in Stripe test mode.

### Lighthouse accessibility (FPS-83)

Chrome DevTools, mobile. Only the Accessibility score was recorded for this sprint.

| Page | Accessibility | Notes |
|---|---|---|
| Home (/) | 95 | One failure: the yellow "Taking orders" label on the green sign has about 4.2:1 contrast. Fix prepared, not merged yet (see below) |
| Pricing (/pricing) | 100 | |
| FAQ (/faq) | 100 | |
| Storefront (/demo-truck) | 100 | |
| Checkout | 100 | |
| Order status | 100 | |

Sprint 4 on the live site was 96 to 100 on the pages tested then (home 100, storefront 97,
order status 96), so the storefront and order status pages are up and the home page
is lower: it scored 100 in Sprint 4 and 95 now. The fix is a one-line change to a white label, on the branch `ui/a11y-contrast`.
It is not on `main` yet, so the home page has not been re-run and still scores 95.

Other checks: type-check, ESLint and all 228 automated tests pass, and the Vercel build
succeeded for PR #23. The app has no dark mode, so the dark mode part of FPS-83 does
not apply.

### Payments and live checks (FPS-84)

| Step | Result | Notes |
|---|---|---|
| Pay with the success test card (4242…) | Pass | Reaches the order page (order A02) |
| Pay with a declined test card | Pass | Handled correctly, no order is paid |
| Pay with an expired card (4000 0000 0000 0069, past expiry) | Pass | Rejected by Stripe's form: "Your card's expiration year is in the past." No order is placed |
| "Not open yet" banner | Pass | On Lakeview Night Market (orders open tomorrow 9:00 am) the hero, menu banner and item sheet all say it opens tomorrow at 9:00 am, and the add buttons are gone |
| Follow an order to "ready" on the live vendor dashboard | **Not run** | Needs the vendor sign-in on the live site |
| Ready alert on the live site | **Not run** | Depends on the step above |
| Stop note on the live checkout page | **Not run** | |

FPS-84 is marked Done in Jira, but the last three checks were not run, as in Sprint 4.
They are listed as Not run rather than passed.

---

## Workflow Discipline

- [x] Issues moved through workflow states (To Do → Done)
- [x] Customer-side issues FPS-79 to FPS-84 each have a comment recording what was built and what was checked
- [ ] Every completed issue of Jovanni's has such a comment *(FPS-61 and FPS-88 do not)*
- [x] Sprint started in Jira *(Nov 23 – Dec 7)*
- [ ] Sprint completed/closed in Jira *(closes Dec 7)*

The comments on FPS-80 to FPS-82 say what was verified on the live site. The customer
redesign was built as one batch and shipped in a single pull request (#23), so its
tickets were updated together afterwards and the board does not show them moving one at
a time.

---

## Blockers & Scope Changes

**Still open**

- **FPS-87 (Unubileg):** the final bug-fix pass on the vendor side and a last live test
  of the vendor flow.
- **The home page contrast fix is not merged.** Until it is, the home page accessibility
  score is 95, not 100, and FPS-83's goal of 100 on every page is met on five of six.
- **Three live checks are not run** (dashboard "follow to ready", the ready alert and the
  stop note on live checkout), because they need the vendor sign-in on the live site.
- **FPS-88 is closed in Jira**, but the Sprint 5 recording for Jovanni is not in
  `docs/recordings` on `main` yet (only `Sprint5-Unubileg-Recording.mp4` is). It needs
  to be added.
- **The item-options pop-up** (the sheet that opens when you tap a dish) still has the
  old plain look. It is shadcn's sheet and was left out of the redesign.
- **Clerk development keys.** The live site's browser console shows a Clerk
  development-keys warning. It is not a customer-facing problem but should be raised with
  Unubileg, who owns the Clerk account.
- **Vercel access.** No change from Sprint 4. Jovanni cannot open the project.

**Scope changes**

- **Vendor-side work added to a "no new features" sprint.** FPS-90 to FPS-103 (14 issues,
  41 points). Unubileg's own report describes each: refunds that move money (FPS-90),
  Insights and CSV export (FPS-91, FPS-92), a security fix where joining the demo truck
  made a stranger its owner (FPS-93), two payment bugs (FPS-94, FPS-95), a broken seed
  script (FPS-96), onboarding, a prep list and kitchen tickets, tip and tax reporting,
  an activity log, production readiness, static analysis and a navigation badge bug
  (FPS-97 to FPS-103). They all shipped in PRs #21 and #22.
- **Customer-side scope held.** The redesign changed styling only. No new customer
  features were added.
- **Home page built twice, avoided.** FPS-80 overlapped with FPS-76 from Sprint 4. It was
  done as a restyle instead of a rebuild.

---

## Jira Evidence Links (no screenshots)

- **Backlog:** https://jovanniandunoteam.atlassian.net/jira/software/projects/FPS/boards/3/backlog
- **Board, filtered to Sprint 5:** https://jovanniandunoteam.atlassian.net/issues/?jql=project%3DFPS%20AND%20sprint%3D38%20ORDER%20BY%20key%20ASC
- **Jovanni's issues this sprint:** https://jovanniandunoteam.atlassian.net/issues/?jql=project%3DFPS%20AND%20sprint%3D38%20AND%20assignee%3D%22Jovanni%20Maya%22%20ORDER%20BY%20key%20ASC
- **Sprint report:** https://jovanniandunoteam.atlassian.net/jira/software/projects/FPS/boards/3/reports/sprint-retrospective?sprint=38 *(available once the sprint is closed)*
- **Live site:** https://foodtruck-app-one.vercel.app

---

## Appendix: all Sprint 5 issues

| Key | Summary | Type | Owner | Points | Status | Resolved |
|---|---|---|---|---|---|---|
| FPS-58 | Clerk: allow the Vercel address and verify vendor sign-in on the live site (carried from Sprint 4) | Task | Unubileg | 2 | Done | Dec 1 |
| FPS-61 | README: add a "Deploying to Vercel" section and the live link (carried from Sprint 4) | Task | Jovanni | 1 | Done | Dec 2 |
| FPS-79 | UI upgrade: agree the new look with Unubileg and set up the design basics | Task | Jovanni | 2 | Done | Dec 3 |
| FPS-80 | UI upgrade: new home page (hero, today's stops board, how it works) | Task | Jovanni | 5 | Done | Dec 2 |
| FPS-81 | UI upgrade: new truck page (truck color header, pickup times, menu cards, cart) | Task | Jovanni | 5 | Done | Dec 2 |
| FPS-82 | UI upgrade: new checkout and order status pages | Task | Jovanni | 3 | Done | Dec 2 |
| FPS-83 | UI upgrade: check phone, desktop and dark mode; fix contrast (Lighthouse accessibility 100) | Task | Jovanni | 2 | Done | Dec 3 |
| FPS-84 | Finish the live checks left from Sprint 4 and test failed payments | Task | Jovanni | 2 | Done | Dec 3 |
| FPS-85 | Review the UI changes so the vendor side is not affected | Task | Unubileg | 2 | Done | Dec 3 |
| FPS-86 | Clean up the live site: re-seed demo data, delete test orders, set CRON_SECRET | Task | Unubileg | 2 | Done | Dec 1 |
| FPS-87 | Bug-fix pass on the vendor side and a last live test of the vendor flow | Task | Unubileg | 3 | To Do | |
| FPS-88 | Final wrap-up: merge everything to main, update README, record the final demo | Task | Jovanni | 2 | Done | Dec 3 |
| FPS-89 | Final Sprint 5 reports: Jira report and GitHub report | Task | Jovanni | 1 | To Do | |
| FPS-90 | Refunds: move the money through Stripe, not just record what is owed | Story | Unubileg | 5 | Done | Dec 1 |
| FPS-91 | Dashboard: an Insights page for the week, not just today | Story | Unubileg | 5 | Done | Dec 1 |
| FPS-92 | Orders: export what is on screen as a CSV | Story | Unubileg | 2 | Done | Dec 1 |
| FPS-93 | Security: joining the demo truck made a stranger its owner | Bug | Unubileg | 2 | Done | Dec 1 |
| FPS-94 | Bug: a refund made in the Stripe dashboard never reached the app | Bug | Unubileg | 2 | Done | Dec 1 |
| FPS-95 | Bug: abandoned checkouts held pickup seats indefinitely | Bug | Unubileg | 3 | Done | Dec 1 |
| FPS-96 | Bug: prisma db seed has failed since schedule rules landed | Bug | Unubileg | 1 | Done | Dec 1 |
| FPS-97 | Onboarding: lead with a welcome, and offer a menu to start from | Story | Unubileg | 3 | Done | Dec 1 |
| FPS-98 | Service: a prep list, and a printable kitchen ticket | Story | Unubileg | 5 | Done | Dec 1 |
| FPS-99 | Bug: tips and tax were collected on every order and reported nowhere | Bug | Unubileg | 2 | Done | Dec 1 |
| FPS-100 | Settings: an activity log of who cancelled, removed and refunded | Story | Unubileg | 5 | Done | Dec 1 |
| FPS-101 | Production readiness: error pages, indexing, a checkout throttle and a health check | Story | Unubileg | 3 | Done | Dec 1 |
| FPS-102 | Sprint 5 static analysis: SonarJS and Trivy, with the remediation | Task | Unubileg | 2 | Done | Dec 1 |
| FPS-103 | Bug: the Service tab pulsed for orders no screen could open | Bug | Unubileg | 1 | Done | Dec 1 |
