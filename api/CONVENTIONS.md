# API conventions

Every endpoint in `openapi.yaml` follows these rules. The contract is written first, by agent A, and reviewed by agent B before anything is built on it (`AGENTS.md` section 5).

## Paths

- **Prefix:** every path starts with `/api/v1`.
- **Path segments:**
  - Collections are plural nouns in kebab-case, for example `/api/v1/games`, `/api/v1/match-requests`.
  - One item is the collection plus its id, for example `/api/v1/games/{gameId}`.
- **Actions that are not create, read, update or delete** are a verb under the item, sent with `POST`. For example, `POST /api/v1/games/{gameId}/cancel`.
- **The signed-in user** is `/api/v1/me`, for example `/api/v1/me/games`.
- **The venue calendar** (decision D31) is `/api/v1/management`. `/api/v1/management/venue` is the signed-in admin's own venue; `/api/v1/management/venues` is the Courtal team's list.
- **Public pages** (no account) live under `/api/v1/public`, for example `/api/v1/public/invites/{code}`.

## Methods and status codes

| Method | Used for | Success |
|---|---|---|
| `GET` | Read | `200` |
| `POST` | Create, or an action | `201` with the created item, or `200` / `204` for actions |
| `PATCH` | Change some fields | `200` with the updated item |
| `PUT` | Replace a whole list, for example "my sports" | `200` |
| `DELETE` | Remove | `204` |

## Names and values

- **operationId:** camelCase verb and noun: `getVersion`, `createGame`, `listMyGames`, `acceptJoinRequest`.
- **Schemas:** PascalCase: `Game`, `JoinRequest`, `PublicInvite`. The backend's generated classes add `Dto`, for example `GameDto`.
- **JSON properties:** camelCase: `startsAt`, `openPositions`, `nextCursor`.
- **Enum values:** lowercase snake_case: `have`, `find_later`, `requested`, `instant`, `approval`.
- **Reference data:** sports, formats, positions and levels use the ids from `kit/data/seed.json` (`football`, `int`).
- **Places and cities:** towns and communes have string ids from the places list (decision D5), not UUIDs. The six cities of the seed keep their ids (`cluj`, `buc`, `bv`, `tm`, `iasi`, `bm`). A `cityId` is the id of the city a place belongs to, and is itself a place id: `GET /api/v1/places/{placeId}` works with any `cityId`.
- **Locations:** a person's location is never sent in a query string, where it would end up in logs. It goes in a request body (`POST /api/v1/places/locate`, `PUT /api/v1/me/place`).

## Ids, time and money

- **Ids:** every id is a UUID string (`format: uuid`). Invite codes such as `7KQ2` are not ids; they are a separate `code` field.
- **Timestamps:** UTC, ISO 8601 with `Z`, `format: date-time`, for example `2026-12-12T17:00:00Z`. Names end in `At`: `startsAt`, `createdAt`.
- **Calendar days** ("today", "Saturday", the next 7 days) are computed in `Europe/Bucharest`, never in the server's or browser's zone.
  - A plain day is `format: date`, for example `2026-12-12`.
  - A time of day without a date is a `HH:mm` string, for example `19:00`.
- **Durations:** whole minutes, in a property ending in `Minutes`, for example `lengthMinutes: 90`.
- **Money:** an integer number of bani (1/100 RON) in a property ending in `Bani`, with the currency alongside if more than RON is ever needed.
  - **For now, payments use whole RON.** The cost split and payment requests (and the group's unpaid list) carry whole RON in properties ending in `Ron` (`priceRon`, `shareRon`, `amountRon`, `totalRon`), as the first payment schemas did. This overrides the bani rule for payments until the team decides otherwise. The venue calendar's prices are whole RON too (`pricePerHourRon`, `priceRon`).

## Optional and empty values

- **Optional:** a property that can be missing is not in `required`.
- **Empty:** a property that can be empty uses `type: [string, "null"]` (OpenAPI 3.1).
- **Lists:** never `null`; an empty list is `[]`.
- **PATCH requests:** a field that is left out is not changed. `null` is not accepted in a PATCH body, because the generated code cannot tell it apart from a missing field. To clear an optional text, send an empty string.

## Paging

Lists that can grow use cursor-based paging.

- **Request:** `?cursor=...&limit=20`. Use the shared `Cursor` and `Limit` parameters. `limit` is 1 to 100, default 20.
- **Response:** an object with `items` (the page) and `nextCursor`. `nextCursor` is `null` on the last page.

```json
{ "items": [ { "id": "..." } ], "nextCursor": "eyJzdGFydHNBdCI6IjIwMjYtMTItMTJUMTc6MDA6MDBaIiwiaWQiOiIuLi4ifQ" }
```

- **The cursor is opaque.** Clients pass it back unchanged and never build or read one.
  - The server encodes the sort key of the last item plus its id, so new items do not shift pages.
  - A cursor belongs to the query that made it; send it back with the same filters and sort.
  - A cursor that no longer makes sense gets a `400` validation problem.
- **Short lists** that never grow beyond a few dozen items may return a plain array instead, and say so in their description. For example, the place search's best matches, or the sports.

## Language

- **What the server writes**, such as a game's title or a place's name, is in the language of the screen that asks: `Accept-Language`, Romanian if its first language is Romanian, otherwise English. The website sends the language of its page. Without the header it is the account's language.
- **Emails and notifications** follow the account's language.

## Errors

Every error is problem+json (RFC 9457), with `Content-Type: application/problem+json`. Use the shared responses in `components/responses`: `ValidationError`, `Unauthorized`, `Forbidden`, `NotFound`, `Conflict`, `InternalError`.

```json
{
  "type": "https://courtal.app/problems/validation",
  "title": "Some fields are not valid",
  "status": 400,
  "detail": "Check the fields listed in errors.",
  "errors": [ { "field": "name", "message": "Enter a name." } ]
}
```

- **`type`** identifies the kind of problem. Clients branch on `type` and `status`, never on `title` or `detail`.
- **`errors`** appears only for validation problems, with one entry per invalid field. `message` is ready to show next to the field.
- **Privacy:** an error never contains another player's email, phone number or last name (`AGENTS.md` section 4), or a venue customer's name or phone.

| `type` (after `https://courtal.app/problems/`) | Status | When |
|---|---|---|
| `validation` | 400 | A field is missing, wrong or of the wrong type, in the body or the address |
| `bad-request` | 400 | The body cannot be read at all, for example JSON that stops in the middle |
| `unauthorized` | 401 | Not signed in, or the session expired |
| `forbidden` | 403 | Signed in, but not allowed (for example, not the organiser) |
| `not-found` | 404 | Nothing there, or the user may not see it |
| `conflict` | 409 | The state changed, for example the last spot was just taken |
| `invalid-credentials` | 401 | Wrong email or password (the same answer for an unknown email) |
| `invalid-token` | 401 | A Google, Apple, refresh or password reset token is invalid, expired or used |
| `email-taken` | 409 | Sign-up with an email that already has an account, or changing my email to one |
| `email-not-confirmed` | 409 | Google sign-in with the email of an account whose email was never confirmed (D29, Q1) |
| `confirmation-link-used` | 409 | Confirming an email with a link that was already used |
| `confirmation-link-expired` | 410 | Confirming an email with a link older than 1 hour, or one we never sent |
| `game-not-found` | 404 | No such game, or the user is not its organiser; reporting the notes of a game the user cannot see, or that has none |
| `invite-not-found` | 404 | No game has this invite code |
| `spot-taken` | 409 | An edit would push a player out of their spot |
| `position-full`, `game-full` | 409 | Joining a position or game with no free spot left |
| `game-cancelled`, `game-past` | 409 | Joining, leaving or changing the roster of a cancelled game, or one that already happened |
| `already-joined` | 409 | Joining a game the person is already in or has asked for |
| `time-not-set` | 409 | The calendar file of a "Find one later" game whose time is not set yet, or asking to join one from the public list |
| `request-declined` | 409 | Asking again after the organiser declined or removed you, from a game or a group |
| `organiser-cannot-leave` | 409 | The organiser tried to leave their own game or group, or to remove themselves; they cancel the game or delete the group instead |
| `nothing-to-cancel` | 409 | Leaving a game or a group the user is not in |
| `member-not-found` | 404 | Accept, decline, remove, attendance or a move on a membership that is not in this game or group |
| `not-a-request`, `not-a-player` | 409 | Accept or decline on something that is not a waiting request (in a game or a group); remove on someone not in the game |
| `player-not-found` | 404 | A player profile for someone who does not exist |
| `photo-not-found` | 404 | A player's photo that does not exist, was replaced, or that the user may not see |
| `chat-not-found` | 404 | A chat that does not exist or that the user is not a member of |
| `chat-closed` | 409 | Sending a message to a read-only chat |
| `match-request-not-found` | 404 | A match request that does not exist or is someone else's |
| `match-request-cancelled` | 409 | Editing a cancelled match request |
| `venue-not-found` | 404 | A venue id that does not exist |
| `place-not-found` | 404 | A place id that does not exist, or a location outside Romania |
| `price-not-set` | 409 | Sending payment requests before the court price is set |
| `requests-already-sent`, `requests-not-sent` | 409 | Sending payment requests twice, or a reminder before any request |
| `not-a-late-leaver` | 409 | Including in the cost split, or leaving out, a player who has a spot |
| `payment-not-found` | 404 | Reading my payment request for a game I am not in and have none for |
| `series-not-found` | 404 | A series that does not exist or that the user does not organise |
| `series-ended` | 409 | Changing a series that was ended |
| `sport-not-found` | 404 | A sport id that is not in the reference data |
| `survey-not-taken` | 409 | Adjusting a level for a sport whose survey the user has not taken |
| `message-not-found` | 404 | Reporting a chat message that does not exist or is not in one of my chats |
| `account-suspended` | 403 | Signing in, or refreshing a session, with an account the team suspended |
| `feed-item-not-found` | 404 | Cheering an item that does not exist or is not in my feed |
| `group-not-found` | 404 | A group that does not exist or that the user is not a member of |
| `group-invite-not-found` | 404 | No group has this link's code, or the organiser and the person blocked each other |
| `invitation-not-found` | 404 | Accepting or declining a group invitation the user does not have |
| `already-member` | 409 | Joining or inviting someone who is already a member of the group, has asked or is invited; or a member joining a game of their group from its link or the open list instead of signing up |
| `not-a-member` | 403 | Signing up for a game of a group the user is not a member of |
| `not-a-group-game` | 409 | Sign-up, the organiser's list or a replacement on a game that is not linked to a group |
| `sign-up-not-open` | 409 | Signing up or saying "Not this week" before the group's sign-up opens |
| `no-free-spot` | 409 | Starting a replacement for a position with no free spot left to offer |
| `not-below-minimum` | 409 | "Play anyway" on a game of a group that did not close below its minimum |
| `offer-not-found` | 404 | Taking a spot offer that was never made to the user |
| `offer-taken` | 409 | Taking an offered spot that someone else took first |
| `offer-expired` | 409 | Taking an offered spot after the game started (an offer lasts until then) |
| `attendance-not-open` | 409 | Marking attendance before the game starts or more than 30 days after it |
| `map-limit-reached` | 429 | Today's map loads for this person are used up (70 a day by default); `Retry-After` says when the next day starts |
| `too-many-requests` | 429 | Rate limit reached |
| `not-a-venue-admin` | 403 | A venue calendar call from an account that manages no venue, or no longer does |
| `court-not-found`, `booking-not-found`, `block-not-found`, `closed-day-not-found` | 404 | Nothing with this id at the admin's own venue; another venue's id is answered the same |
| `slot-taken` | 409 | A booking or a blocked time on a court that already has one then |
| `booking-changed`, `block-changed` | 409 | Saving over a change someone else made since the `version` that was sent |
| `booking-cancelled` | 409 | Changing a cancelled booking |
| `court-has-bookings` | 409 | Taking out a court with bookings that have not ended; `bookingCount` says how many |
| `slug-taken` | 409 | Adding a venue with the link name of another one |
| `already-venue-admin` | 409 | Adding someone who manages a venue already |
| `already-active` | 409 | Inviting again an admin who already has a password |
| `admin-not-found` | 404 | An admin who is not at this venue |
| `bad-signature` | 401 | A call from Meta whose signature is missing or wrong |
| `internal` | 500 | Our fault; the details are only in the server log |

More specific types are added as features need them, for example `game-full`, and listed here.

## Sign-in

There are two schemes, both declared on every endpoint unless it says `security: []`:

- **`cookieAuth`, the website:**
  - the session is a secure, httpOnly, SameSite cookie set by the sign-in endpoints;
  - JavaScript never sees the token, so a cross-site scripting bug cannot steal it;
  - requests that change data also send the CSRF token in the `X-XSRF-TOKEN` header.
- **`bearerAuth`, the mobile apps:**
  - the same tokens, returned in the sign-in response body;
  - they are sent as `Authorization: Bearer ...`.

Public endpoints (the version endpoint, sign-up and sign-in) set `security: []`. So does Meta's WhatsApp webhook (tag `whatsapp`): instead of a sign-in, it checks Meta's signature over the raw body and answers `401 bad-signature` when it does not match. Endpoints that work signed out but say more when signed in (the invite page) list `{}` as one of their security options.

**How the session comes back.** The sign-in endpoints take a `Courtal-Session` header:
- `cookie` (the default, the website) sets the `courtal_session` and `courtal_refresh` cookies;
- `body` (the apps) returns `accessToken` and `refreshToken` in the response.

**CSRF.** The website calls `GET /api/v1/auth/csrf` once to get the `XSRF-TOKEN` cookie, and sends its value as `X-XSRF-TOKEN` on every request that changes data.

## Live updates

The group chat pushes new messages over a STOMP WebSocket connection at `/ws`. How to connect, sign in and subscribe, and the format of what arrives, are in [`CHAT.md`](CHAT.md).

## Examples

Every response has an `example`, with realistic data from the kit: Cluj venues, Romanian first names, the Football 6v6 at Făget Sport Arena. Place ids in examples (`floresti-cj`) only show the shape; treat place ids as opaque. The Prism mock server returns these examples, so the website can be built before the endpoint exists.

## Changing the contract

1. Edit `openapi.yaml` in a pull request of the story that needs the change.
2. Run `npm run lint` in `api/`.
3. Agent B reviews it.
4. The backend regenerates its interfaces on the next build. A controller that no longer matches the contract fails to compile.
