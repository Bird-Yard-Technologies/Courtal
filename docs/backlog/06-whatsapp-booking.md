<!--
Backlog source for Jira, in the format of 01-decisions-and-foundations.md (read by create_jira_issues.py).
-->

# EPIC E21 | WhatsApp booking (D30) | m5

Players book a court by writing to Courtal's WhatsApp number. A bot in the Courtal backend leads them through the booking and writes it into the venue calendar at `management.courtal.ro`, the one place bookings are kept (D30). A colleague of David's builds the calendar; agent A builds the bot. Both work against `api/venue-calendar/openapi.yaml` and are connected at the end.

It starts with pitches to venues, on Meta's test number. Until the calendar is ready, the bot can use a small built-in demo calendar.

## STORY E21-S1 | Write the venue calendar API contract for the WhatsApp booking bot | backend | S | m5 | needs: D30

The API the venue calendar offers to the bot, and a guide for building the calendar's side: `api/venue-calendar/openapi.yaml` and `api/venue-calendar/README.md`. Done in COURTAL-219.

## STORY E21-S2 | Write the API contract for the WhatsApp bot's addresses | backend | S | m5 | needs: D30

Add the two addresses the bot listens on to `api/openapi.yaml`, under a new `whatsapp` tag:

- **`GET /api/v1/whatsapp/webhook`:** Meta's one-time check, which echoes `hub.challenge` when `hub.verify_token` matches.
- **`POST /api/v1/whatsapp/webhook`:** the messages Meta sends, signed with `X-Hub-Signature-256`.
- **`POST /api/v1/whatsapp/calendar-events`:** the calendar's booking events, signed as `api/venue-calendar/openapi.yaml` describes.

Neither needs a signed-in user (`security: []`); each checks its own signature instead. The website does not use them.

**Done when**
- The contract lints, and the backend has stubs that answer `501`.
- `api/CONVENTIONS.md` notes the signature-checked addresses.

## STORY E21-S3 | Receive and send WhatsApp messages | backend | M | m5 | needs: E21-S2

**What to build**
- **The webhook:**
  - answers Meta's check with `WHATSAPP_VERIFY_TOKEN`;
  - rejects a message whose `X-Hub-Signature-256` does not match `WHATSAPP_APP_SECRET`;
  - answers Meta at once and handles the message in the background;
  - ignores a message id it has already handled.
- **Sending:** text, reply buttons and lists through Meta's Cloud API, with `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`.
- **Off by default:** with the settings missing, the addresses answer `404` and nothing is sent.
- **Settings:** the names go into `infra/production.env.example` and `.env.example` without values, and are passed through in `infra/docker-compose.prod.yml`.
- **Privacy:** phone numbers never appear in logs. Message bodies are not stored.

**Done when**
- Unit tests cover the signature check and the check echo.
- Integration tests (Testcontainers, Meta faked) cover a message arriving, being answered once, and a repeated message id being skipped.

## STORY E21-S4 | Book a court in a WhatsApp chat | backend | L | m5 | needs: E21-S3, E21-S1

**The conversation**
1. **The venue** comes from the first message ("Rezervare demo"). Otherwise the bot asks for the venue's name and searches.
2. **The booking choices:** sport, day (within `maxDaysAhead`), length, then a free time. Times are shown 10 at a time, with "Later".
3. **Name and confirmation:** the player gives their name once, the bot keeps it for next time, and the player confirms.
4. **The booking** is made with an `Idempotency-Key`.
   - On `slot-taken`, the bot shows the free times again.
   - With `approval`, the player hears that the venue will confirm.

**Also**
- **"My bookings" and "cancel"** work at any point, in both languages.
- **Calendar events** (`/api/v1/whatsapp/calendar-events`, signed with `CALENDAR_EVENTS_SECRET`) turn into messages to the player: confirmed, declined, cancelled by the venue, moved.
- **Language (D4):** Romanian for +40 numbers, otherwise English, with a button to switch. Wording follows the copy rules in AGENTS.md section 4.
- **Two calendar modes** (`CALENDAR_MODE`):
  - `remote` calls `CALENDAR_BASE_URL` with `CALENDAR_API_KEY`;
  - `demo` uses a built-in calendar with one demo venue, slug `demo`, so pitches work before the real calendar exists.
- **Privacy:**
  - the bot keeps only where each chat is up to, and the player's name;
  - a chat idle for 30 days is deleted;
  - no phone number appears in any Courtal API answer or log.

**Done when**
- Unit tests walk the whole conversation in both languages, including a taken slot, cancelling and each event.
- Integration tests cover booking against a faked calendar in `remote` mode and the demo calendar.

## STORY E21-S5 | Build the venue calendar at management.courtal.ro | team | L | m5 | needs: E21-S1

**Replaced (D31).** The calendar is built inside the Courtal app, in its own epic. Closed without being built.

Built by David's colleague, outside this repository, following `api/venue-calendar/README.md`: the admin screens, the database, and the API in `api/venue-calendar/openapi.yaml`.

**Done when**
- The calendar runs at `management.courtal.ro`.
- `prism proxy` reports no difference from the contract.

## STORY E21-S6 | Connect the bot to the venue calendar and try it on phones | backend | S | m5 | needs: E21-S4, E21-S5

**Replaced (D31).** With the calendar inside the app, the bot books into it directly; that is part of the venue calendar's epic. Closed without being built.

**What to do**
1. **Secrets:** make the integration key and the events secret, and set them on both sides as environment settings.
2. **Calendar mode:** switch the bot's `CALENDAR_MODE` to `remote`.
3. **Infra:** add `management.courtal.ro` to `infra/Caddyfile` if it runs on courtal.ro's server.

**Done when**
- A booking made from a phone on WhatsApp appears in the calendar.
- Confirming, cancelling and moving it in the calendar each reach the phone.
