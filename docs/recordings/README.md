# Recordings

Screen recordings of the app, one per sprint. They are the quickest way to see
what a sprint actually produced without cloning and running anything.

| Sprint | File | Recorded by |
|---|---|---|
| Sprint 5 | [Sprint5-Unubileg-Recording.mp4](Sprint5-Unubileg-Recording.mp4) | Unubileg |
| Sprint 5 | [Sprint5-Jovanni-Recording.mp4](Sprint5-Jovanni-Recording.mp4) | Jovanni |
| Sprint 4 | [Sprint4-Unubileg-Recording.mp4](Sprint4-Unubileg-Recording.mp4) | Unubileg |
| Sprint 4 | [Sprint4-Jovanni-Recording.mp4](Sprint4-Jovanni-Recording.mp4) | Jovanni |
| Sprint 3 | [Sprint3-Unubileg-Recording.mp4](Sprint3-Unubileg-Recording.mp4) | Unubileg |

## Sprint 5

The vendor side of the final sprint, and mostly the things that were missing
rather than the things that were wrong.

The part worth watching is the refund. Cancelling an order used to write a
number and move no money; four TODOs had marked where the Stripe call belonged
since Sprint 3. What the recording shows is the honest case — the seeded orders
were never charged through Stripe, so the app says so and tells the vendor to
settle at the window, rather than claiming to refund money that was never taken.

Also shown: the prep list, which counts per dish and per choice because twelve
tacos is not a prep list when five are corn and seven are flour; an order
printing as a kitchen ticket instead of as a web page; the Insights screen over
7, 14 and 30 days, with tips and tax finally reported after being collected
since Sprint 2; CSV export of whatever the Orders screen is filtered to; and the
activity log, which records who cancelled and who refunded now that staff can do
both.

Recorded against the production database after it was re-seeded, so the orders
are the demo data rather than the test rows earlier sprints left behind.

### Sprint 5, customer side (Jovanni)

A one-minute, silent walkthrough on the live Vercel site (foodtruck-app-one.vercel.app)
of the redesigned customer pages: the new home page with its "Today's stops" sign, the
pricing and FAQ pages, and a truck page with its upcoming stops and menu cards. It then
runs Lighthouse (accessibility, mobile) on the live truck page and the pricing page; the
pricing page scores 100.

Checkout and the order page are not in this recording. They were tested on the live
site separately (Jira FPS-84). The recording has no audio.

## Sprint 4

The marketing site, the customer storefront, and the vendor side with the two
things Sprint 3 left unfinished now working.

The parts worth watching: the Schedule screen's repeating stops, where switching
one rule on fills the calendar a fortnight ahead and switching it off clears what
nobody has booked; and the POS, where a cash sale now survives a refresh and
appears in the day's figures. Before this sprint it vanished.

Also shown: the new Orders screen, which can find a past order by number, name or
phone — the first time the app could answer "where is A07 from Saturday".

Recorded against the production database, so the stops and the earlier counter
sales in it are real rows. Payments are not shown: Stripe is configured on the
deployed site but not in local development, so orders there are marked paid
without being charged.

### Sprint 4, customer side (Jovanni)

A one-minute, silent walkthrough on the live Vercel site (foodtruck-app-one.vercel.app).
It starts at the home page, adds an item, and checks out. Placing the order now sends
the customer to Stripe's hosted payment page in test mode. The recording leaves that
page without paying, and the order page shows the new "Pay to send your order" screen
with a Pay button, so a customer who backs out can come back and finish. It then pays
with Stripe's test card, and the order page changes to "Order sent" with an order
number once the webhook marks the order paid.

No real money moves: the Stripe account is in test mode. The recording has no audio.

## Sprint 3

A walkthrough of the vendor side: the customer storefront, the service queue, the
new Schedule screen, POS, and the settings area.

The Schedule screen is the thing worth watching — before this sprint a vendor had
no way to add a stop at all, and every stop in the app came from a seed script.

Two things the recording does not show, because they are not built: POS completes
a sale on screen but saves nothing, and the app is not yet deployed.

## Adding one

Drop the file in this folder, add a row to the table, and write a couple of lines
on what it shows. Keep files under 100 MB — that is GitHub's hard limit for a
normal file, and anything over 50 MB gets a warning. If a recording is bigger than
that, re-export it smaller rather than adding it with Git LFS, which brings its own
storage quota.
