# Sprint 5 Jira Report (Uno) — FoodtruckApp

**Jira Project:** Foodtruck Project SWE1 (`FPS`)
Link: https://jovanniandunoteam.atlassian.net/jira/software/projects/FPS/boards/3

**Sprint:** Sprint 5 (Sprint ID 38), Nov 23 – Dec 7, 2026 — **Active**

**Sprint Goal:** Final sprint. The customer side gets its full UI upgrade (new
look and structure) on the live site, the last bugs are fixed, and the final
reports and demo are done. No new features.

**Report date:** Dec 1, 2026.

> **Note on the board:** fourteen issues (FPS-90 to FPS-103) were added after the
> sprint was planned. Unlike Sprint 4, most of these are not work that was
> written before it had a ticket — they are work the sprint goal did not
> anticipate. Three of them are defects found by auditing rather than by anyone
> reporting them, and one is a security hole the sprint plan was about to open on
> purpose. They are described in their own issues as found, not as planned.

---

## Sprint Commitment vs Delivery

| Metric | Count |
|---|---|
| Issues in the sprint | 27 |
| Issues completed | 16 |
| Issues in progress | 0 |
| Issues not started | 11 |
| Issues added mid-sprint | 14 |

The sprint was planned as thirteen issues: eleven new ones (FPS-79 to FPS-89,
almost all the customer-side UI upgrade) plus two carried from Sprint 4 — FPS-58
(Clerk sign-in on the live site) and FPS-61 (the README's Vercel section).

Fourteen more were added. The honest summary is that the sprint goal said "no new
features" and the vendor side added several, because going looking for what was
left turned up more than expected: refunds had never moved money, two defects
made the app disagree with Stripe, the seed script had been broken for a month,
and the cron had never run once.

Both carried-over issues are now closed. FPS-58 was verified on the live site on
Nov 24.

---

## Issue Breakdown by Type

| Type | To Do | In Progress | Done |
|---|---|---|---|
| Story | 0 | 0 | 7 |
| Task | 11 | 0 | 3 |
| Bug | 0 | 0 | 6 |

Every Story and every Bug in the sprint is closed. Everything outstanding is
Task work, and all eleven belong to the customer-side UI upgrade, the final
wrap-up, or verification that depends on one of those.

Six bugs is the most in any sprint so far, and five of the six were found by
looking rather than by use. That is the number I would point at if asked what
changed about how this sprint was worked.

---

## Per-Student Work Allocation

| Student | Issues Assigned | Issues Completed |
|---|---|---|
| Unubileg (vendor dashboard, refunds, reporting, infrastructure) | 18 | 16 |
| Jovanni Maya (customer-side UI upgrade, wrap-up, reports) | 9 | 0 |

Split by surface for the third sprint running, and again with no merge
conflicts: the vendor dashboard, the Stripe refund path and the infrastructure
files do not overlap the customer pages he is rebuilding.

As of this report Jovanni's nine issues are all still To Do, with six days of the
sprint left. His work is a single large piece — a visual rebuild of the customer
side — so it is plausible that it lands as one batch rather than incrementally.
It is recorded here as it stands rather than predicted.

One coordination note. His **FPS-80**, "new home page (hero, today's stops board,
how it works)", describes the page I rebuilt in Sprint 4 under FPS-76, which is
live now. It was spotted while reading his tickets rather than after he had spent
the sprint on it, and raised with him directly instead of on the board.

My two open issues are both genuinely blocked rather than unstarted: **FPS-85**
(review his UI changes against the vendor side) cannot begin until his work
exists, and **FPS-87** (final vendor bug-fix pass and live test) wants the Sprint
5 branch merged first.

---

## Estimation & Accuracy

| Metric | Value |
|---|---|
| Total story points in the sprint | 73 |
| Story points completed | 45 |
| Completion % | 62% |

Per person, completed: Unubileg 45 of 50, Jovanni 0 of 23.

The completion percentage is the lowest of any sprint, and it is entirely the
shape of the split rather than a slowdown: 45 points landed, which is more than
the 41 of Sprint 4, while 23 points of customer-side work has not started.

On estimate accuracy, two were clearly low and both for the same reason —
a ticket named one feature and the work turned out to need a migration behind it.

- **FPS-100** (activity log) at 5 points: a new model, a migration, write points
  in four separate call sites and a settings screen. Closer to 8.
- **FPS-90** (refunds) at 5 points: a migration, a helper, three call sites, a
  webhook branch and nineteen tests. Also closer to 8.

Two were generous. **FPS-92** (CSV export) at 2 was nearer 1, and **FPS-96** (the
broken seed) at 1 was a one-line fix — though finding it took far longer than
fixing it, which is the usual shape of that kind of bug.

---

## Workflow Discipline

- [x] Issues moved through workflow states (To Do → Done)
- [x] Issues closed only after acceptance criteria met
- [x] Every issue records what was built, where, and which commit carries it
- [x] Sprint started in Jira *(Nov 23 – Dec 7)*
- [ ] Sprint completed/closed in Jira *(closes Dec 7)*

Better than Sprint 4 on one count and worse on another. Better: every closed
issue names the commit that carries it, so the board can be checked against the
repository rather than taken on trust. Worse: fourteen issues were again written
after the work, so for the second sprint running the board documented what
happened instead of directing it. With a two-person team working in spare time
that is a real pattern, not a one-off.

No issue passed through In Progress this sprint. Work was done in a batch and
tickets written to match, which is honest about how it happened but means the
board shows no intermediate state at any point.

---

## Blockers & Scope Changes

- **Blocker — the database migration and the seed could not be run by tooling.**
  Two Sprint 5 migrations and the re-seed had to be run by hand by me, because
  the assistant's safety rules refuse commands that write to a production
  database. Not a project problem, but it is why FPS-86 sat open until Nov 24.

- **Blocker — compressing the demo recording.** The first take came out at
  103.7 MB against GitHub's 100 MB hard limit, and installing a video encoder was
  refused by the same tooling rules. Resolved by re-recording to 71.1 MB rather
  than adding Git LFS, which `docs/recordings/README.md` rules out.

- **Blocker — Vercel access, still.** The free plan has no team members, so
  Jovanni cannot open the project. Every environment variable this sprint
  (`CRON_SECRET`) went through me.

- **Scope change — refunds, which the sprint goal excluded.** "No new features"
  was the stated goal, but cancelling a paid order told the customer their money
  was coming back and sent nothing. Four `TODO(Stream C)` markers had been in the
  code since Sprint 3. FPS-90 closed it; shipping a final build that lies to
  customers about money was the worse option.

- **Scope change — an Insights page and CSV export.** FPS-91 and FPS-92. Both are
  new features in a sprint that was not supposed to have any, added because a
  vendor tool that cannot answer "how did last week go" or export a figure is
  not finished.

- **Scope change — a security defect the plan was about to create.** FPS-93.
  `joinDemoTruck` granted OWNER unconditionally, and the fix for FPS-58 I had
  recommended was to set `ALLOW_DEMO_TRUCK_JOIN` on the live site — which would
  have given every stranger who signed up full access to customer data, settings
  and, after FPS-90, the Stripe balance. The recommendation was mine and it was
  made without checking what the button granted.

- **Scope change — three defects found by auditing.** FPS-94 (refunds made in
  Stripe never reached the app), FPS-95 (abandoned checkouts held pickup seats
  forever, and the index for the sweep had been in the schema since the start
  with no sweep behind it), FPS-96 (`prisma db seed` had failed since Sprint 4,
  which is why the live database still held Sprint 4's test data).

- **Scope change — production readiness.** FPS-101: no dashboard error boundary,
  no `robots.txt` or sitemap for the marketing site built last sprint, no rate
  limit on the endpoint that reserves pickup capacity, and nothing for an uptime
  monitor to call.

- **Descoped by decision — email.** `RESEND_API_KEY` is still unset, so the two
  Sprint 4 senders and the new-order email remain unexercised. Deliberate: the
  free tier only delivers to the account holder's own address, which makes it a
  weak demonstration, and the time went to the items above instead.

- **Descoped by agreement — order notes.** A customer cannot flag an allergy or
  ask for no onions; there is no field for it. The input belongs on the checkout
  page Jovanni is rebuilding, so it needs agreeing rather than building
  unilaterally.

---

## Jira Evidence Links (no screenshots)

- **Backlog:** https://jovanniandunoteam.atlassian.net/jira/software/projects/FPS/boards/3/backlog
- **Board, filtered to Sprint 5:** https://jovanniandunoteam.atlassian.net/issues/?jql=project%3DFPS%20AND%20sprint%3D38%20ORDER%20BY%20key%20ASC
- **My issues this sprint:** https://jovanniandunoteam.atlassian.net/issues/?jql=project%3DFPS%20AND%20sprint%3D38%20AND%20assignee%3D%22Unubileg%22%20ORDER%20BY%20key%20ASC
- **Sprint report:** https://jovanniandunoteam.atlassian.net/jira/software/projects/FPS/boards/3/reports/sprint-retrospective?sprint=38 *(available once the sprint is closed)*
- **Live site:** https://foodtruck-app-one.vercel.app
