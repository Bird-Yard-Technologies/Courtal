<!--
Backlog source for Jira, in the format of 01-decisions-and-foundations.md (read by create_jira_issues.py).
Owners (D31): "backend" stories are David's, "web" stories Marius's. "team" marks what they do together or have not
split yet.
-->

# EPIC E22 | Venue calendar (D30, D31) | m5

The tool venue admins use at `management.courtal.ro` to manage courts and bookings. It is part of the Courtal app (D31) and replaces E21-S5 and E21-S6 (COURTAL-225 and COURTAL-226), so connecting the WhatsApp bot is part of this epic too.

**What it is built from**
- **The design:** "Courtal - Administrare baza, flux combinat.pdf", 11 screens, approved on 2026-12-16. The design numbers below are its page numbers.
- **What the WhatsApp bot asks for:** the Java interface `VenueCalendar` in the bot's code (`backend/src/main/java/app/courtal/whatsapp/`).
- **The rules** in `api/venue-calendar/README.md`, "the guide" below. D31 keeps them, and drops the separate API they were written for.

**How it is built** (D31)
- **Part of Courtal:** this repository, the same backend, website, database, accounts, server and deploy.
- **In its own folders,** so it stays out of the way of David's work on the bot:
  - paths of its own in `api/openapi.yaml`, under `/api/v1/management`;
  - `backend/src/main/java/app/courtal/management/`;
  - `web/src/features/management/` and its own pages.
- **Owners:** agent A (David) builds the backend, agent B (Marius) the screens (D31).
- **Contract first:** E22-S1 describes every call the screens need. The screens are then built against the mock server, so neither side waits for the other.

**The calendar and the bot**
- **The calendar** keeps venues, courts, hours and bookings, and is the only place bookings are kept.
- **The bot** holds the WhatsApp conversation and writes to the player. It is already built (E21).
- **Until they are connected,** the bot keeps using its built-in demo calendar, so neither side waits for the other.

**Rules for every story**
- **Simple first.** Nothing a new user has to study: good defaults, few clicks, little text, meaning carried by colour and shape.
- **Wording** follows the copy rules in `AGENTS.md` section 4, in Romanian and English (D4). The design's wording is the Romanian text.
- **Privacy.** A customer's name and phone are seen only by their venue's admins and by the bot. Phone numbers never appear in a URL or a log, or in any other Courtal screen or answer.
- **Accessible.** Works with the keyboard, tap targets of at least 44 px, and colour is never the only sign.
- **Migrations:** the bot and the calendar both add them. Take the next free number right before merging, never earlier: a number lower than one already in production stops the deploy.

**Order.** The stories are listed in build order. After E22-S1, the backend stories (E22-S3, S4, S6, S20, S13, S14, S21, S22, S16) and the website stories (E22-S2, S5, S7 to S12, S15) can be built at the same time.

**Not in this epic:** online payments, prices in the bot, reports and statistics, a subdomain per venue, a booking button in the Courtal app.

## TASK D33 | Decide how bookings that need the venue's approval work | team,decision | S | m5 | needs:

The bot can handle venues that confirm each WhatsApp booking by hand (`approval`). The approved design has no waiting bookings.

**To decide**
- Whether the first version has it. Proposed: no, every venue starts with `instant`, so a booking is confirmed at once and nobody has to watch the screen.
- How long a booking waits before it lapses, and what the player is told. D30 lists this as open.

**Done when**
- The answer is in `docs/decisions.md`. E22-S18 waits for it.

## STORY E22-S1 | Write the API contract for the venue calendar | backend | M | m5 | needs: D31

The calls between the calendar's screens and the backend, in `api/openapi.yaml` under `/api/v1/management`, with examples the mock server can answer with. Agent B reviews the pull request.

**What it describes**
- **My venue:** the signed-in admin's venue with its courts and rules, and the answer for an account without one.
- **Bookings and blocked times:** a day for all courts, a week for one court, adding, changing, cancelling, paid or not, and "did not come".
- **Search** by name or phone, with the text in the body of the call.
- **Settings:** courts, opening hours, closed days, booking rules, the WhatsApp switch and the venue's link.
- **For the Courtal team:** adding a venue, and adding, removing or inviting an admin again.
- **The refusals,** each with its own type: a taken time, a booking changed by someone else meanwhile, a court that still has bookings.

**Done when**
- The contract checks pass, and the mock server answers every call with a useful example.
- Agent B has checked it against the 11 designs.

## STORY E22-S2 | Add the management part of the website | web | M | m5 | needs: D31

**What to build**
- **Its own address.** A request for `management.courtal.ro` shows the management pages, never the Courtal app, and `courtal.ro` never shows the management pages. Locally, `management.localhost:3000`.
- **Colours and shapes from the approved design,** next to Courtal's own and without changing them:
  - ink `#0F2E2A`, green `#11D513`, paid `#DCF7D8`, not paid `#FFE9A3` with the bar `#F0B400`, hover `#BDF3BA`, lines `#E4E9E7`;
  - corners of 8 px for buttons and fields, 6 px for bookings, 12 px for cards. The calendar's grid stays square;
  - no black frames, except the thin outline on the chosen booking.
- **The frame:** the Courtal logo, the venue's name with "Administrare" under it, Rezervări, Setări, and who is signed in.
- **The shared parts:** button, field, choice row, list field, side panel, small card, message with "Renunță". The panel and the card close with the X, Escape and a click outside.
- **Playwright** runs the management pages at computer sizes until E22-S15.
- **The approved design** is saved in `docs/venue-calendar/`.

**Done when**
- The frame and the parts match the design at 1280 x 800.
- Courtal's own pages look and work as before, with every existing test passing.
- Playwright checks the two addresses, the keyboard, the focus and the accessibility rules (axe).

## STORY E22-S3 | Store courts, hours and bookings, with no double bookings | backend | M | m5 | needs: E22-S1

The tables from section 2 of the guide, in Courtal's database, plus what the design needs.

**What to build**
- **Managed venues,** a new table with a UUID id and the link name (`slug`) the bot uses. Courtal's `venues` table is its public list of places, with text ids; a managed venue can point to one of them, and that list stays as it is.
- **Booking rules.** Defaults for a new venue: confirmed at once, 60, 90 and 120 minutes, starts every 30 minutes, at least 60 minutes before, up to 14 days ahead, cancelling until 4 hours before.
- **Courts** with sports, surface, covered or not, price per hour in lei, order, and active or not.
- **Opening hours and closed days** as local times, for the venue or for one court.
- **Bookings** as in the guide, plus: the price at the moment of booking, paid or not, and "did not come".
- **Blocked times** in the same table as bookings, with a reason and no customer. They must hold the court under the same rule; the guide's table has no place for them.
- **The overlap rule in the database** (section 3 of the guide), so two bookings or blocks on one court can never overlap, whoever makes them.
- **The free times calculation** (section 4 of the guide), used later by the bot.

**Done when**
- Two bookings sent at the same instant for the same court and time: one is saved, the other is refused.
- Tests cover a booking that ends when the next one starts, a cancelled booking freeing the court, a block holding it, a midday break, a closed day, and both days when the clocks change.

## STORY E22-S4 | Create the management accounts for a venue | backend | M | m5 | needs: E22-S3

When Courtal signs with a venue, the team creates its accounts. Nobody can sign up to the calendar by themselves.

**What to build**
- **A management account** is a Courtal account linked to a venue. A venue can have several, all with the same rights.
- **One command for the team,** `infra/scripts/add-venue.py`, run from a laptop: the venue's name and link name, and the admin's name and email. It asks for the team member's own Courtal sign-in and never stores it.
- **The calls behind it** are only for the emails in `TEAM_EMAILS`, as suspending an account is today: add a venue, add or remove an admin, send the invitation again.
- **The invitation** is an email with a link to choose a password. It works once, for 7 days. Someone who already has a Courtal account keeps it, with the password it has, and is only linked to the venue.
- **Each admin sees only their own venue.** One shared check that every management call goes through.
- **Deleting customer data** (section 7 of the guide): team calls that anonymise a customer by phone number, or a whole venue.

**Done when**
- The team adds a venue and its admin with one command, and the admin gets the email.
- Tests prove that an admin of one venue gets "not found" for another venue, and that a player and a removed admin get nothing.
- Tests cover an expired and a used invitation, and an email that already has an account.

## STORY E22-S5 | Sign in to the calendar with Courtal's sign-in page | web | S | m5 | needs: E22-S1, E22-S2

Courtal's Welcome page and "Welcome back" sheet, with a darker background, so it is clear which of the two you are in.

**What to build**
- **The same page and code,** with a darker background and "Administrare" under the logo. No "Get started" and no Google button: accounts come from the team.
- **Forgotten password and choosing a password** use Courtal's existing pages, on the management address, so people end up back in the calendar.
- **After signing in:** a venue with no courts goes to "The very first court" (design 11); every other one to the day.
- **An account without a venue** reads one sentence saying so, with a way to sign out.
- The sessions of `courtal.ro` and `management.courtal.ro` stay separate, as the cookies already are.

**Done when**
- The user approves the darker page from a screenshot.
- Playwright covers an invitation from the link to the calendar, a wrong password, a forgotten password, a player's account and signing out.

## STORY E22-S6 | Build the bookings API for the calendar's screens | backend | L | m5 | needs: E22-S4

**What to build**
- **Read** the bookings and blocks of a day for all courts, or of a week for one court.
- **Add and change a booking:** name, phone (optional), court, date, time, length, paid or not. Any of them can change later.
- **Block a time,** change it, or open it again.
- **Mark** as paid or not paid, mark as "did not come", and cancel.
- **Search** by a part of the name, with or without diacritics, or of the phone number. Coming bookings first, then past ones.

**Rules**
- **The price** is the court's price per hour times the length, kept on the booking, so a later price change does not touch it.
- **An admin may go past** the opening hours, the notice and today's past hours, but never past the overlap rule.
- **The customer's phone** is returned to that venue's admins only. `AGENTS.md` section 4 gets this exception.
- **Phones** typed as `07xx` are saved as `+407xx`, the form the bot uses.
- **The sport** is the court's. It is asked only when a court has several.
- **Two admins at once:** saving a booking that someone else changed meanwhile is refused with a clear message.

**Done when**
- Integration tests cover each action, each refusal, and a move onto a taken time.
- Searching "muresan" finds "Mureșan", and nothing from another venue is ever found.

## STORY E22-S20 | Build the settings API for courts, hours and WhatsApp | backend | M | m5 | needs: E22-S4

**What to build**
- **Courts:** add, change, order, and take out. Taking out hides the court and keeps its past bookings. With bookings still to come it is refused, with how many.
- **Opening hours** for each day of the week, with a midday break, for the venue or for one court. **Closed days** with a reason.
- **Booking rules,** with the defaults from E22-S3.
- **WhatsApp:** the switch, off to start with, and the venue's link.

**Done when**
- Shorter hours never remove existing bookings; the answer lists the ones left outside.
- Integration tests cover each setting and each refusal, and that an admin cannot change another venue.

## STORY E22-S7 | Build the day view and the quick check | web | L | m5 | needs: E22-S5

Designs 1, 3, 4 and 5.

**What to build**
- **The day:** one column per court, from the first opening to the last closing, the line for the current time, the arrows and "Azi". Dates are always worked out in `Europe/Bucharest`.
- **Bookings:** green with a check when paid, yellow with the sum when not, striped with a lock when blocked.
- **An empty spot** turns green under the mouse, with "+" and the time. With a finger, the first tap opens it.
- **The quick check:** a click on a booking opens the small card next to it, with the name, the phone in grey beside it, the time, "Am încasat" when not paid, "Modifică" and "Anulează". Tapping the phone number calls it on a phone or tablet.
- **The phone number shows on every booking,** including the ones made through WhatsApp (decided 2026-12-16).
- **A click on a blocked time** opens the same card, with the reason, "Modifică" and "Deblochează". It has no design yet; follow the card.
- **New WhatsApp bookings appear by themselves** within 30 seconds.
- **Cancelling asks first,** and says that the player gets a message when the booking came through WhatsApp.

**Done when**
- The screens match designs 1, 3, 4 and 5, and long names and many courts still fit.
- Playwright covers marking as paid, cancelling, and doing both with the keyboard only.

## STORY E22-S8 | Build the side panel for new bookings, editing and blocking | web | L | m5 | needs: E22-S7

Designs 2, 6 and 7.

**What to build**
- **A new booking** opens from an empty spot with the court, date and time filled in and the cursor in "Nume". The "Rezervare" button opens the same panel with the next free time.
- **Editing** opens the same panel from "Modifică", filled in, with "Nu a venit" and "Anulează" at the bottom.
- **Blocking** is the "Blocare" switch at the top: a reason, the court, the time and the length.
- **The calendar makes room** for the panel and shows the time being chosen while it changes.
- **Lengths** come from the venue's rules. The price follows the court and the length.
- **A taken time** is said next to the time field, before saving when it is already known.

**Done when**
- A booking takes 2 clicks and the name.
- The screens match designs 2, 6 and 7.
- Playwright covers adding, moving to another court, changing the length, blocking, and a time taken by someone else while the panel is open.

## STORY E22-S9 | Build the week view | web | S | m5 | needs: E22-S8

Design 8: one court at a time, switched at the top, seven days, today marked.

**Done when**
- Spots and bookings open the same panel and card as in the day.
- Changing between the day and the week keeps the date and the court.
- Playwright covers a booking added from the week.

## STORY E22-S10 | Find a booking by name or phone | web | S | m5 | needs: E22-S7

"Caută un nume" is in the design, but its results are not. Draw them first: a short list under the field with the name, the day, the time and the court.

**What to build**
- Search as you type, by name or by phone number.
- A result opens its day with the quick check already open.
- The searched text goes in the body of the call, never in the address, because it can be a phone number.

**Done when**
- Playwright covers finding a booking and opening it, and a name nobody has.

## STORY E22-S11 | Build the courts in Setări | web | M | m5 | needs: E22-S5

Designs 9, 10 and 11.

**Design first.** The bot needs at least one sport per court, and the design has no place for it. Draw the sport, and covered or not, into the court's row and get it approved. Agree on the surfaces for the other sports; the design has only clay, hard and grass.

**What to build**
- **Adding a court:** "Adaugă teren" copies the last court, gives it the next number and saves it at once, with "Renunță" to take it back. Anything can then be changed in the row.
- **The very first court** comes filled in; the admin types only the price.
- **Changing** the name, sport, surface, hours and price, and the order of the courts.
- **Taking a court out** hides it. Its past bookings stay. With bookings still to come, the screen says how many, and it is refused until they are moved or cancelled.

**Done when**
- A court is added in 2 clicks from any page, and shows in the calendar.
- The screens match designs 9, 10 and 11.

## STORY E22-S12 | Set opening hours, closed days and WhatsApp bookings | web | M | m5 | needs: E22-S11

**Design first.** Section 8 of the guide asks for these settings, and the design has none. Draw them as two short pages under Setări, "Program" and "WhatsApp", and get them approved.

**What to build**
- **Program:** the hours for each day of the week, with "the same every day" as the start, a midday break, and closed days with a reason. A court can have its own hours.
- **WhatsApp:** one switch, off to start with, and the venue's link to copy and share. Nothing else has to be filled in.
- **The booking rules** (lengths, notice, how far ahead, until when a player can cancel) behind one "Reguli" row, with the defaults from E22-S3.

**Done when**
- A venue that only turns the switch on can take WhatsApp bookings.
- Shorter hours never remove existing bookings; the screen shows the ones left outside.

## STORY E22-S13 | Let the WhatsApp bot book into the calendar | backend | L | m5 | needs: E22-S3, E21-S4

The calendar answers every question in the bot's `VenueCalendar` interface. It replaces both the built-in demo calendar (`DemoCalendar`) and the client for a calendar on another server (`RemoteCalendar`).

**What the bot asks, and what it gets**

- **Which venue has this link name, or this id?** The venue, its courts with their sports, and its booking rules.
- **Which venues have this in their name?** At most 10 venues.
- **What is free on this day, for this sport and length?** Each free start, with every court free then.
- **Book this.** The booking, or the reason why not.
- **What has this phone number booked?** Their coming bookings, soonest first.
- **Cancel this.** The booking, or the reason why not.

**Rules**
- **Only venues with WhatsApp turned on** exist for the bot.
- **Bookings show in the calendar at once:** on the first free court in the venue's order, at the court's price, not paid, so yellow.
- **The same request sent twice** makes one booking, through the bot's `Idempotency-Key`.
- **The reasons why not** are the ones the bot already knows: `slot-taken`, `closed`, `too-soon`, `too-far-ahead`, `sport-not-offered`, `length-not-offered`, `not-on-the-grid`, `whatsapp-off` and `idempotency-key-reused` for booking; `booking-past`, `booking-declined` and `too-late-to-cancel` for cancelling.
- **Bookings without a phone number** are never given to the bot: an admin may leave the phone out.
- **The demo venue** (slug `demo`) becomes a real one in the database, with courts, hours and made-up bookings, so pitches go on working. One command puts it back as it was after a pitch.

**Done when**
- Two players booking the last court at the same instant: one gets it, the other gets `slot-taken`.
- A time booked or blocked by an admin is gone from the bot's next answer.
- Tests cover every question and every reason, and walk the bot's whole conversation against the real calendar.
- `DemoCalendar`, `RemoteCalendar` and the `CALENDAR_MODE` setting are gone.

## STORY E22-S14 | Tell the bot when the venue changes a WhatsApp booking | backend | M | m5 | needs: E22-S6, E22-S13

So the player hears it on WhatsApp. The bot already knows what to write for each case.

**What to build**
- An event when an admin cancels a WhatsApp booking (`booking_cancelled`) or changes its court, start or length (`booking_moved`, with how it was before). No event for a new name, a payment, or bookings added by hand.
- The event is saved together with the change and handed to the bot after it, so it is neither lost in a restart nor sent for a change that failed. Each event has an id, and the bot handles each id once.
- The bot takes the event inside the app, not over the internet.

**Done when**
- Tests cover both events, a change that fails, and a restart between the change and the message.

## STORY E22-S21 | Remove the old setup for a calendar on another server | backend | S | m5 | needs: E22-S13, E22-S14

The calendar is inside the app (D31), so these are no longer used.

**What to remove**
- The folder `api/venue-calendar/`, its mock command and its checks. The rules in its guide that still hold are by then in the code and its tests.
- The bot's `calendar-events` address, in the contract and in the backend, with its signature check.
- The settings `CALENDAR_BASE_URL`, `CALENDAR_API_KEY` and `CALENDAR_EVENTS_SECRET`, from the code, the env examples and the production stack.

**Done when**
- A search of the repository finds none of them outside `docs/`.
- Cancelling and moving a WhatsApp booking in the calendar still reach the player.

## STORY E22-S22 | Write the launch reset script | backend | S | m5 | needs: D32, E22-S4

At the public launch, the script clears the players' data and keeps the venue calendar's (D32).

**What to build**
- A script that names every table it clears.
- It keeps the venues, courts, opening hours and bookings, and the admins' accounts with their sign-in. An admin who also plays keeps the account, without the player data.
- It asks for confirmation, makes a backup first, and can be tried without changing anything.

**Done when**
- A test fails when a new table is neither on the list to clear nor on the list to keep.
- After a trial on a copy of the database, an admin signs in and sees the same bookings, and no player data is left.

## STORY E22-S15 | Make the calendar work on phones and tablets | web | M | m5 | needs: E22-S9, E22-S10, E22-S12

**Design first.** The design is for a computer, but at many venues the person who answers the phone has only a phone at hand. Draw the day, the quick check, the panel and the settings for a phone and a tablet, and get them approved. Proposed for phones: one court at a time, and the panel over the whole screen.

**Done when**
- Everything works at the phone sizes in `AGENTS.md` section 7 and at 768 x 1024, with nothing scrolling sideways and nothing hidden under the keyboard.
- It is tried on a real iPhone and a real Android phone.

## STORY E22-S16 | Put the calendar online at management.courtal.ro | backend | S | m5 | needs: E22-S5

Courtal's server, images, deploy, backups and error tracking are used as they are.

**What to do**
- Add the address to `infra/Caddyfile`: the API to the backend, everything else to the website, always hidden from search engines.
- Add the DNS name in Cloudflare, pointing to `courtal-1`.
- Check that error tracking and logs carry no customer's name or phone.
- Check the memory of `courtal-1` before and after.

**Done when**
- https://management.courtal.ro shows the sign-in page with a valid certificate.
- `infra/scripts/restore-check.sh` shows that the nightly backup holds the calendar's tables.

## STORY E22-S17 | Check everything together for the first pitch | team | S | m5 | needs: E22-S8, E22-S12, E22-S14, E22-S16, E22-S20

**What to do**
- Add a venue and its admin with the team's command, and sign in from the invitation.
- On real phones: book through WhatsApp and see it in the calendar, then move and cancel it in the calendar and get the message.
- Let someone who has not seen the calendar add a court, add a booking and mark it as paid, without help. Fix what stops them.

**Done when**
- Both directions work on https://management.courtal.ro with a real phone.

## STORY E22-S18 | Let the venue approve WhatsApp bookings | team | M | m5 | needs: D33, E22-S8, E22-S14

After the first pitch, if D33 says so. To split into a backend and a website story once designed. The design: how a waiting booking looks in the calendar, and "Acceptă" and "Refuză" in the quick check.

**Done when**
- The choice is in Setări, accepting and refusing reach the player (`booking_confirmed`, `booking_declined`), and a booking nobody answers lapses as D33 says.

## STORY E22-S19 | Add bookings that repeat every week | team | M | m5 | needs: E22-S8

After the first pitch. The design shows two repeating bookings ("Club juniori" and "Fam. Mureșan"), but not how one is made. Draw it first, then split this into a backend and a website story. Proposed: one "Se repetă săptămânal" switch in the panel, with an end date.

**What to build**
- Each week is its own booking, so one week can be moved, paid or cancelled without the others.
- Changing or cancelling asks: only this one, or this one and the next ones.
- Weeks already taken are listed before saving, and the others can still be saved.

**Done when**
- Tests cover a taken week, a change from one week on, and the weeks when the clocks change.
