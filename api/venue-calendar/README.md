# Venue calendar API: a guide for building management.courtal.ro

> **Superseded by decision D31.** The venue calendar is now built inside the Courtal app, so the bot books into it directly and this API between two servers is not built. What still holds are the calendar's rules: no double bookings (section 3), free slots (section 4), idempotent booking, and privacy (section 7).

Venue admins use the venue calendar at `management.courtal.ro` to manage their courts and bookings. Players book courts by WhatsApp, through a bot on Courtal's own number, and those bookings go straight into the calendar.

The two halves are built at the same time, by different people:

| Part | Who builds it | Where it runs |
|---|---|---|
| The venue calendar: admin screens, the database, and **the API in [`openapi.yaml`](openapi.yaml)** | The calendar's developer | `management.courtal.ro` |
| The WhatsApp bot: the conversation with players, and calls to that API | Agent A (David), in the Courtal backend | `courtal.ro` |

**The calendar is the only place bookings are kept.** An admin adds some by hand, the bot adds others through the API, and later the Courtal app may add more. The bot keeps no bookings of its own: it asks the calendar what is free and writes into it.

**`openapi.yaml` is the contract.** Both sides build against it, each with a mock of the other, and are connected at the end (see [Connecting the two](#connecting-the-two)). This guide explains the contract and what the calendar has to do behind it. It is for the pitch demo with venues first; nothing here is final for production.

## 1. How the bot uses the API

A player opens a venue's WhatsApp link. The chat starts with a message that already names the venue, for example "Rezervare demo". From there:

| Step in the chat | Call to the calendar |
|---|---|
| The bot reads `demo` from the first message | `GET /api/v1/venues?slug=demo` |
| The bot offers the venue's sports and lengths, then the next days | Uses `courts[].sportIds` and `bookingRules` from that answer |
| The player picks tennis, Friday, 60 minutes | `GET /api/v1/venues/{venueId}/availability?date=2026-12-18&sportId=tennis&lengthMinutes=60` |
| The bot lists the free times, and the player picks 19:00 and confirms | `POST /api/v1/venues/{venueId}/bookings` with a new `Idempotency-Key` |
| Someone took 19:00 meanwhile | The answer is `409 slot-taken`, and the bot shows the free times again |
| The player writes "my bookings" or "cancel" | `POST /api/v1/bookings/find` with their phone, then `POST /api/v1/bookings/{id}/cancel` |
| The admin confirms, declines, cancels or moves a WhatsApp booking | The calendar sends an event to the bot (see [section 6](#6-events-to-the-bot)), and the bot tells the player |

The bot shows times in `Europe/Bucharest`. The API speaks UTC: 19:00 in Cluj on 18 December is `2026-12-18T17:00:00Z`.

## 2. What the calendar stores

A suggestion for PostgreSQL. Any database works, as long as the overlap rule in [section 3](#3-no-double-bookings) holds.

| Table | Columns |
|---|---|
| `venues` | `id` uuid, `slug` unique, `name`, `whatsapp_enabled`, `courtal_venue_id` (nullable), and the booking rules: `confirmation` (`instant` or `approval`), `slot_step_minutes`, `lengths_minutes` int[], `min_notice_minutes`, `max_days_ahead`, `cancel_notice_minutes` |
| `courts` | `id` uuid, `venue_id`, `name`, `sport_ids` text[], `indoor` (nullable), `active`, `sort_order` |
| `opening_hours` | `venue_id`, `weekday` (1 Monday to 7 Sunday), `opens_at` and `closes_at` as local times. Several rows on one day allow a midday break. Optionally `court_id`, for a court with its own hours |
| `closed_days` | `venue_id`, `date`, `reason`. Optionally `court_id` |
| `bookings` | `id` uuid, `venue_id`, `court_id`, `sport_id`, `starts_at` and `ends_at` (timestamptz), `status`, `source`, `customer_name`, `customer_phone`, `note`, `cancelled_by`, `cancel_reason`, `idempotency_key`, `created_at`, `updated_at` |
| `booking_events` | The outbox for events to the bot: `id`, `type`, `booking_id`, `payload`, `attempts`, `next_attempt_at`, `delivered_at` |
| `integrations` | One row per API client (for now only the bot): `name` and the SHA-256 hash of its key |

- **Sports** use Courtal's ids: `tennis`, `football`, `volleyball`, `padel`, `basketball`. The names in Romanian and English are in [`kit/data/seed.json`](../../kit/data/seed.json) (`SPORTS`).
- **Opening hours** are local times, so 08:00 stays 08:00 when the clocks change. Convert to UTC only when building slots, with a real time zone library and `Europe/Bucharest`, never a fixed +2 or +3.
- **No prices** in the contract for now. Price lists are a later question for the team.

## 3. No double bookings

Two bookings that hold a court must never overlap, whoever makes them: an admin by hand, the bot, or two players at the same second. Check it in the database, not only in the code, so that two requests at once cannot both pass:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE bookings ADD CONSTRAINT bookings_no_overlap
  EXCLUDE USING gist (court_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
  WHERE (status IN ('pending', 'confirmed'));
```

- `'[)'` lets a booking end at 19:00 and the next one start at 19:00.
- When the insert breaks this constraint (PostgreSQL error `23P01`), answer `409` with type `https://courtal.app/problems/slot-taken`.
- Without `courtId` in the request, try the free courts in `sort_order` and take the first insert that succeeds.
- Only `pending` and `confirmed` hold a court. `declined` and `cancelled` free it.

## 4. Free slots

`GET /availability` answers "which start times on this day have at least one free court for this sport and length". One way to compute it:

1. Take the venue's active courts that offer `sportId`.
2. For each court, take its opening hours on that weekday, minus closed days.
3. Walk start times on the `slotStepMinutes` grid, from opening to `closes_at - lengthMinutes`.
4. Drop start times closer than `minNoticeMinutes` from now, and days beyond `maxDaysAhead`.
5. Drop a start time for a court if a `pending` or `confirmed` booking overlaps `[start, start + length)`.
6. Group by start time, listing every court still free. Leave out start times with no court.

A day with nothing free returns `slots: []`, not an error. A length that is not in `lengthsMinutes` is a `400`.

## 5. Signing in, safe retries and errors

- **Integration key.** The bot sends `Authorization: Bearer <key>` on every call. The calendar keeps only a SHA-256 hash of the key, compares in constant time, and answers `401` otherwise. The key comes from an environment setting, never from the code.
- **Admins' sign-in** for the calendar's own screens is the calendar's choice. The API above is only for the bot.
- **Idempotency.** `POST .../bookings` carries an `Idempotency-Key` (a UUID). Keep it on the booking with a unique index. The same key with the same body returns the first booking with `200`; with a different body, `409 idempotency-key-reused`. This makes the bot's retries safe after a timeout.
- **Errors** are problem+json ([RFC 9457](https://www.rfc-editor.org/rfc/rfc9457)) with `Content-Type: application/problem+json`. `type` is `https://courtal.app/problems/<name>`. The names are listed under each call in `openapi.yaml`: `validation`, `unauthorized`, `venue-not-found`, `court-not-found`, `booking-not-found`, `slot-taken`, `closed`, `too-soon`, `too-far-ahead`, `sport-not-offered`, `length-not-offered`, `not-on-the-grid`, `whatsapp-off`, `idempotency-key-reused`, `booking-past`, `booking-declined`, `too-late-to-cancel`.
- **Rate limit.** Something generous, such as 60 calls a minute per key, answered with `429` and `Retry-After`.

## 6. Events to the bot

When the venue (not the bot) changes a booking whose `source` is `whatsapp`, the calendar tells the bot, so the bot can write to the player:

| What the admin did | Event `type` |
|---|---|
| Confirmed a pending booking | `booking_confirmed` |
| Declined a pending booking | `booking_declined` |
| Cancelled a booking | `booking_cancelled` |
| Changed its court, start or length | `booking_moved`, with the old values in `previous` |

**How it is sent.** The body is a `BookingEvent`, see `webhooks` in `openapi.yaml`. It goes to `POST https://courtal.ro/api/v1/whatsapp/calendar-events` (an environment setting on the calendar, `BOT_EVENTS_URL`).

**How it is signed:**

```
X-Courtal-Timestamp: 1765879200
X-Courtal-Signature: sha256=<hex of HMAC-SHA256(BOT_EVENTS_SECRET, "<timestamp>.<raw body>")>
```

For example, in Node:

```js
const body = JSON.stringify(event);
const ts = Math.floor(Date.now() / 1000).toString();
const sig = crypto.createHmac("sha256", process.env.BOT_EVENTS_SECRET).update(`${ts}.${body}`).digest("hex");
await fetch(process.env.BOT_EVENTS_URL, {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-Courtal-Timestamp": ts, "X-Courtal-Signature": `sha256=${sig}` },
  body,
});
```

**Delivery.** Write the event to `booking_events` in the same transaction as the booking change, then send it from a background job. Treat any answer other than `2xx` within 10 seconds as a failure. Retry after 1, 5 and 30 minutes, then every hour, for 24 hours. Keep the same event `id` on retries; the bot ignores ids it has already handled.

No event is needed for changes the bot made itself (a booking it created or a cancel it sent), or for bookings whose `source` is `manual`.

## 7. Privacy

- **Who sees a customer's details.** A customer's name and phone are seen only by that venue's admins and by the bot that made the booking. Never show them to another venue, and never put a phone number in a URL or a log line. That is why finding bookings by phone is a `POST` with the number in the body.
- **Use of the phone number.** It is for this booking only: no marketing, no sharing.
- **How long bookings are kept.** That is still to be decided with Courtal's privacy policy (decision D15). Until then, keep past bookings, but be ready to delete or anonymise them by venue and by phone number.

## 8. The admin screens

They are the calendar's own design. The API only needs these from them:

- **Every change goes through the same rules.** Bookings an admin adds by hand pass the same overlap rule (`source: manual`). An admin may override opening hours or notice for a manual booking, but never the overlap rule.
- **Admin actions on WhatsApp bookings create events.** Confirming, declining, cancelling and moving one creates the events in section 6.
- **Admins can set** the venue's booking rules, courts, opening hours, closed days and the WhatsApp on/off switch (`whatsapp_enabled`).
- **The venue's WhatsApp link** is shown so the admin can share it: `https://wa.me/<Courtal's number>?text=Rezervare%20<slug>`. The number comes from an environment setting.

## 9. Working in parallel

**The calendar's developer**
- Run the mock to see what each call returns: `npm ci`, then `npm run mock:calendar` in `api/`. It serves the examples from the contract at http://localhost:4020.
- Check that the real calendar matches the contract by putting Prism in front of it:

  ```
  npx prism proxy venue-calendar/openapi.yaml http://localhost:8090 --errors
  ```

  Every call through http://localhost:4010 is passed to the calendar on port 8090. Any request or answer that does not match the contract comes back as an error that says what is wrong.

**The bot.** It is built against the same mock until the calendar is ready.

**Changes to the contract.** They go through agent A (David's backend agent) as a pull request on this file, so both sides change together. Ask in the Jira story, COURTAL-219.

## Connecting the two

1. **Put the calendar online** at `management.courtal.ro`. Point the DNS name at the calendar's server. If it runs on the same server as courtal.ro, agent A adds it to the `infra/Caddyfile`.
2. **Make two secrets**, for example with `openssl rand -base64 32`: the integration key and the events secret. Each one is set on both sides, in the environment settings only, never in the code or a chat:

   | Setting | On the calendar | On the bot (`courtal.ro`) |
   |---|---|---|
   | Integration key | `INTEGRATION_KEY` (store its hash) | `CALENDAR_API_KEY` |
   | Events secret | `BOT_EVENTS_SECRET` | `CALENDAR_EVENTS_SECRET` |
   | Addresses | `BOT_EVENTS_URL=https://courtal.ro/api/v1/whatsapp/calendar-events` | `CALENDAR_BASE_URL=https://management.courtal.ro` |

3. **Add the demo venue** in the calendar, slug `demo`, with a court or two, opening hours and WhatsApp bookings switched on.
4. **Run the Prism proxy check** from section 9 against the live calendar.
5. **Test it end to end.** Book from a phone on the WhatsApp test number, see the booking in the calendar, confirm or cancel it there, and see the message arrive on the phone.

## Still to decide

- **Prices.** Whether and how the bot shows them.
- **Pending bookings.** How long one waits for the admin before it lapses.
- **Venue admin accounts.** How they are created, and whether a venue can have several admins.
- **Customer data.** How long it is kept (D15).
- **The decision itself.** The team still has to record the decision to build the venue calendar and the bot.
