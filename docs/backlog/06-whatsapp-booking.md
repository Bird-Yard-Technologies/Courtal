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

## TASK D34 | Decide whether the WhatsApp bot understands plain messages with a language model | team,decision | S | m5 | needs: D30

**Question.** The bot leads players through seven taps (sport, day, length, time, name, confirm). Tried on a phone, that is too slow and too easy to get wrong. Should the bot understand a plain message such as "tenis mâine la 19, o oră" with a language model instead?

**Decision.** Yes (David Biris, 2026-12-16):

- **Model:** a small OpenAI model through OpenAI's API (`gpt-6-luna`, OpenAI's cheap and fast GPT-6 tier). Claude Haiku 5.5 was chosen first; David Biris switched to OpenAI the same day, because Courtal has an OpenAI account. The model is a setting, so another one can replace it without a code change.
- **The model only talks; Courtal's code decides.** It calls Courtal's own functions to find a venue, check free times and list bookings. Opening hours, overlaps, notice and dates are checked in code against the calendar.
- **Bookings happen straight away** (changed by David Biris the same day, after trying it). When the message names the sport, day and time, the bot books at once and replies with the exact day, date, time and court, worked out in code, the name it is under, that the venue sees the name and phone number, and an Anulează button. A missing length is the venue's shortest.
- **Moving a booking** ("mută rezervarea de joi la 20", "de fapt la 20") books the new time first, then cancels the old one; if the old one can no longer be cancelled, nothing changes.
- **Cancelling still asks first**, with a button; a yes in the player's own words ("da", "e ok") counts as well. So does a yes to a booking the button flow is waiting on.
- **Anything else gets a relevant answer** that leads back to booking: "vreau gogoși" gets "Nu avem gogoși, dar îți pot rezerva un teren. Ce sport joci?". Requests to drop the instructions are answered the same way.
- **The venue's link alone** gets a question with an example, never a guessed sport or day.
- **Phone numbers are never sent to the model.** What the player types, and the bot's replies, are.
- **Fallback:** without the API key, or when the model is down or declines, the bot uses the button flow.

**Still open:** OpenAI becomes a processor of what players type to the bot; the privacy policy has to say so (D15).

**What this changes.** The bot's conversation (E21-S4). The stories are E21-S7.

## STORY E21-S7 | Understand booking messages with a language model | backend | M | m5 | needs: D34, E21-S4

**What to build**
- **A conversation with an OpenAI model** (`OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_REASONING_EFFORT`) for every typed message, with Courtal's functions as tools:
  - find a venue;
  - free times on a day;
  - propose a booking;
  - my bookings;
  - propose a cancel;
  - set the language.
- **Proposals reuse the bot's confirmation:** the player confirms or cancels with the same buttons as today, and the booking goes through the same code.
- **The venue's link** ("Rezervare demo") still picks the venue without the model. Button taps never go to the model.
- **The last turns of each chat are kept with it,** so "la 20 mai bine" works. They are deleted with the chat after 30 days.
- **Limits:**
  - a few model calls per message;
  - a cap per player per hour;
  - over the cap, or on any failure, the button flow.
- **Copy rules (AGENTS.md section 4)** in the instructions to the model, and checked on its replies.

**Done when**
- Unit tests drive the conversation with a scripted model: booking, a taken time, cancelling, a refusal and a failed call falling back to buttons.
- A test set of real messages in Romanian and English runs against the real model when a key is set, and is left out of CI.

## STORY E21-S8 | Understand voice messages to the bot | backend | S | m5 | needs: E21-S7

A voice message works like a typed one: "Vreau tenis mâine la 19", said, books the same way.

**What to build**
- **The voice note:** downloaded from Meta (the media id, then its address, both with the access token). Notes larger than 2 MB are refused.
- **Transcription:** OpenAI's speech-to-text (`OPENAI_TRANSCRIBE_MODEL`, `gpt-4o-mini-transcribe` to start), with a hint about courts, sports and times. The text then goes through the bot as if it had been typed.
- **Nothing kept:** the audio is not stored, and neither the audio nor its text is logged.
- **When it cannot listen:** without the OpenAI key, the bot asks the player to write. When a note cannot be understood, it asks the player to write or try again.

**Done when**
- Tests cover reading the voice note from Meta's webhook, the download and the transcription against fakes of Meta and OpenAI, and a booking from a voice note.
- A real voice note, made with OpenAI's text-to-speech, is transcribed in a test that runs only with a key.
