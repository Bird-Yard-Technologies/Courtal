# Courtal implementation plan

Draft of 7 December 2026. This plan turns `courtal-build-kit` into a working product. It is written so each epic and story can be created in Jira (project `COURTAL`, board 34) without rewording.

## 1. Decisions already made

| Topic | Decision |
|---|---|
| Database | PostgreSQL |
| Backend | Spring Boot (Java 21), one backend for all frontends |
| Frontends | 1. Website (Next.js, mobile and desktop) first. 2. Android and 3. iOS later, once the website is hosted and working |
| Agent split | Agent A: backend, database, API contract, infrastructure. Agent B: website |
| Hosting | Decided later. Everything runs in Docker so it can move anywhere |

## 2. Architecture

```
                 ┌──────────────────────┐
  Browser ─────▶ │ web (Next.js, SSR)   │──┐
                 └──────────────────────┘  │  REST (JSON) + WebSocket (chat)
  Android app ─────────────────────────────┼──────────▶ ┌──────────────────────┐     ┌────────────┐
  iOS app ─────────────────────────────────┘            │ backend (Spring Boot)│ ──▶ │ PostgreSQL │
                                                         └──────────────────────┘     └────────────┘
                                                            │        │        │
                                                     object storage  email   push (web push now,
                                                     (screenshots)          FCM / APNs later)
```

- **Contract first.** `api/openapi.yaml` is the single source of truth for the API. The backend implements it, the website gets a generated TypeScript client from it, and the mobile apps will later do the same. Every feature starts with a small contract story.
- **One backend, three clients.** Anything the apps will also need (invite message text, matching, badges, cost split) lives in the backend, not in the website.
- **Auth.** The website uses secure httpOnly cookies. The mobile apps will use bearer tokens. The backend supports both from the start, so the apps need no auth rework.
- **Realtime.** Group chat over WebSocket (STOMP via Spring), with REST for history. Everything else is plain REST.
- **Background jobs.** Spring scheduling for closing chats, re-checking match requests, recurring games and reminders.
- **Public invite page.** `courtal.app/g/{code}` is server-rendered by Next.js so WhatsApp and Messages show a proper link preview, and people without an account can join.

### Repository layout (monorepo in the existing GitHub repository)

```
/api        openapi.yaml, API conventions        (owner: A)
/backend    Spring Boot app, Flyway migrations   (owner: A)
/web        Next.js app                          (owner: B)
/infra      docker-compose, Dockerfiles, deploy  (owner: A)
/kit        copy of courtal-build-kit            (changes need team approval)
/docs       this plan, decisions log, ADRs
AGENTS.md   rules for both agents (CLAUDE.md points to it)
```

### Backend stack
Java 21, Spring Boot 4, Gradle, Spring Web, Spring Security, Spring Data JPA, Flyway, Spring WebSocket (STOMP), Testcontainers for integration tests, openapi-generator for server interfaces, problem+json errors (RFC 9457). Local services in docker-compose: Postgres 16, RustFS (S3-compatible storage; MinIO no longer publishes community images), Mailpit (catches emails).

### Website stack
Next.js (App Router), TypeScript strict, design tokens as CSS variables, Outfit served through `next/font` (no dependency on Google at runtime), generated API client (openapi-typescript + openapi-fetch), Vitest for units, Playwright for end-to-end tests at several phone sizes (listed in `AGENTS.md`) and screenshot checks against the kit at 390×844, Prism mock server so the website can be built before the backend endpoint exists.

## 3. How the two agents work together

1. **Ownership.** A edits only `api/`, `backend/` and `infra/`. B edits only `web/`. Neither edits `kit/` without the team's approval. This keeps the two agents out of each other's files.
2. **Contract stories go first.** For each epic, A opens a PR with the OpenAPI changes, B reviews it, the team merges it. Then both implement in parallel; B works against the Prism mock until A's endpoint is merged.
3. **If B needs an API change,** B comments on the Jira story and A changes the contract. B never edits `api/` directly.
4. **One branch and one PR per story.** Branch name `COURTAL-123-short-name`. The Jira key in the branch and PR title links them on the board.
5. **Blocked by a decision?** Move the story to Blocked, link it to the decision task, and pick the next story. Never guess an answer to an open decision (rule from the kit).
6. **Definition of done** for every story:
   - Acceptance criteria met, tests added (backend: unit plus Testcontainers integration; web: unit plus Playwright for flows).
   - CI green.
   - Screens compared with `kit/screenshots/` at 390×844, and working at every phone size listed in `AGENTS.md`.
   - Copy follows the kit rules (no `·`, no em or en dash, no exclamation marks, sentence case).
   - Accessibility: labels on icon buttons, tap targets at least 44 px, works with keyboard, respects Reduce Motion.
   - No phone numbers or emails of other players in any response or screen.

## 4. Decisions still needed

These come from `kit/docs/04-open-decisions.md` and from the kit analysis. Each becomes a Jira task with the label `decision`, assigned to the team. The column "Proposed" is a suggestion only.

| # | Decision | Proposed | Blocks |
|---|---|---|---|
| D1 | Desktop layout. The kit has phone designs only | **Decided 2026-12-08:** centred app column; tab bar becomes a left side rail; sheets become side panels or dialogs. Details in the E0-S9 mock-ups | All web screens on desktop |
| D2 | Joining via invite link: straight in or request? Account needed? | **Decided 2026-12-08:** the organiser chooses straight in or approval for the link; an account is required, no name-only guests | E3-S7, E3-S8 |
| D3 | Onboarding level: one level for all sports (prototype) or one per sport (spec)? | **Decided 2026-12-08:** no "About you" step; name from Google or Apple, or the part of the email before "@"; changeable any time; level self-assessed in Profile later | E2-S8 |
| D4 | App UI language and default | **Decided 2026-12-08:** Romanian and English for every feature; Romanian if the browser language is Romanian, otherwise English | E1-S6 (i18n setup) |
| D5 | Cities at launch | Cluj-Napoca only; other cities shown as "coming soon" or hidden | E7, E6 |
| D6 | Group chat lifetime | Read-only after the game ends, deleted after 30 days, one chat per occurrence | E5-S2 |
| D7 | Matching rules for Find a match | Same sport and city, level within one step, overlapping time, distance; match with open games only; re-check when games change | E6-S2 |
| D8 | Recurring games: roster carry-over, rotation, invite timing | Roster carries over, players confirm each week, invite sent 5 days before | E10-S1 |
| D9 | Payments | Requests only (Revolut link, IBAN, cash), paid marked by hand | E10-S2 |
| D10 | Feed content source | Achievements only at launch; events and news later, with review | E10-S3 |
| D11 | Levels and trust | Self-reported at launch | none now |
| D12 | Volleyball pilot features | Separate pilot after the public beta | none now |
| D13 | Email provider (password reset, notifications) | Any transactional provider with an EU region | E2-S5, E9 |
| D14 | Hosting provider, domain `courtal.app`, environments | Decide before milestone M3 so invite links can be tried on real phones | E11 |
| D15 | Data protection (GDPR), privacy policy, retention | Needs a qualified person before public launch | E11-S6 |
| D16 | Mobile technology | Decide at the start of M6 | E12 |

## 5. Milestones

The order follows the kit's build order. No dates, because the agents' pace is not known yet.

| Milestone | Goal | Epics |
|---|---|---|
| **M0 Foundations** | Both agents can build, test and run everything locally | E0, start of E1 |
| **M1 Accounts** | Sign up, sign in, profile basics | E1, E2 |
| **M2 Core loop** | Organise a game, share it, a friend opens the link on a phone and joins | E3, first stories of E4 |
| **M3 Games and chat** | Browse open games, request to join, organiser tools, group chat, notifications. First staging deploy | E4, E5, E9, staging part of E11 |
| **M4 Find and courts** | Find a match, courts list, profile and badges | E6, E7, E8 |
| **M5 Public beta of the website** | Extras, production hosting, privacy, launch checks | E10, E11 |
| **M6 Mobile apps** | Android and iOS on the same backend | E12 |

## 6. Epics and stories

Format: `ID · Title` (owner, size S/M/L), then acceptance criteria. "A" is the backend agent, "B" the website agent, "Team" means a person decides or collects data. "Needs" lists blocking stories or decisions.

### E0 · Project foundations (M0)

- **E0-S1 · Monorepo skeleton and agent rules** (A, S)
  - Folders as in section 2, `.editorconfig`, `.gitignore`, root README.
  - `kit/` holds the build kit as it is today.
  - Root `AGENTS.md` with the kit rules, the ownership and workflow from section 3; `CLAUDE.md` points to it.
- **E0-S2 · Fix the seed data** (A, S)
  - Rename `MESSAGE_TEMPLATES` to `SAMPLE_MATCHES` and `BOOKING_APPS` to `SHARE_APPS`.
  - Add `INVITE_TEMPLATES` with the RO and EN invite text from the spec.
  - Add Romanian and singular names for the `player`, `right` and `left` positions.
  - Make `SEARCH_PRESETS` days relative (computed weekend, not fixed offsets).
  - Use level ids (`beg`, `int`, `adv`) in sample games; give badges an `id` and `target`.
  - Needs team approval, because `kit/` changes.
- **E0-S3 · Fix the design docs** (B, S)
  - Note in the kit's agent rules that the brand book is superseded by `02-design-system.md` on button shape, punctuation and booking screens.
  - Add the colours the prototype uses but the token table lacks (status greens, greys), or list them for removal.
  - Update card radii to what the prototype uses.
  - List prototype logic that is not shown on screen (presets, recents, map marker, instant join, `joined` state) as "do not build".
  - Correct the note about `GamesCalendar.dc.html` (it is an older standalone variant).
  - Needs team approval.
- **E0-S4 · Spring Boot skeleton** (A, M)
  - Java 21, Gradle, profiles `local`, `test`, `prod`, health endpoint, Flyway, problem+json errors, Testcontainers base test.
- **E0-S5 · Local environment** (A, S)
  - `infra/docker-compose.yml` with Postgres 16, RustFS (S3-compatible), Mailpit; one command to start everything; documented in README.
- **E0-S6 · API contract setup** (A, M)
  - `api/openapi.yaml` with conventions: UUID ids, UTC timestamps, `Europe/Bucharest` for display, cursor paging, error format, auth schemes (cookie and bearer).
  - Server interfaces generated in the Gradle build.
  - Prism mock server script for B.
- **E0-S7 · Next.js skeleton** (B, M)
  - App Router, TypeScript strict, ESLint and Prettier, generated API client from `api/openapi.yaml`, env config, Vitest and Playwright running.
- **E0-S8 · Continuous integration** (A, S)
  - GitHub Actions: backend build and tests; web lint, typecheck, tests and build; contract check (spec valid, generated code up to date).
  - Branch protection on `main`.
- **E0-S9 · Desktop layout proposal** (B, M, needs D1 afterwards)
  - Mock-ups of Home, Organise sheet, Games and game sheet at 1280 px wide, in the kit's style.
  - Team approves, then D1 is closed.
- **E0-S10 · Reference data loader** (A, S, needs E0-S2)
  - Sports, formats, positions, levels, cities, venues and badges loaded from `kit/data/seed.json` into reference tables. Idempotent. No retyping.

### E1 · Web design system (M0 to M1)

- **E1-S1 · Design tokens and font** (B, S)
  - CSS variables for every colour, radius, shadow, glass and motion value in `02-design-system.md`; Outfit 400 to 700 via `next/font`.
- **E1-S2 · Form controls** (B, M)
  - Button (primary, dark, secondary, disabled), light and dark chips, segmented control, switch, checkbox row, radio row, day button, time tile.
- **E1-S3 · Sheet** (B, L)
  - Grabber, swipe down to close on touch, backdrop tap and Escape to close, no close buttons.
  - A sheet opened from another sheet returns to it when closed.
  - Sheets have URLs so they can be linked and survive a reload. Focus trap. Reduce Motion respected.
  - Desktop variant once D1 is decided.
- **E1-S4 · Feedback and chrome** (B, M)
  - Toast, iOS-style confirm dialog with the danger action, floating glass tab bar, header pills, the "Something not working?" pill slot.
- **E1-S5 · Cards and avatars** (B, M)
  - Game card (image, date tile, spot dots, Join, Pending, You're in states), venue card, initial avatars.
- **E1-S6 · App shell and routing** (B, M, needs D4)
  - Tabs Home, Courts, Games and Profile as routes; breakpoints; i18n set up even if only English ships.
  - A component gallery page used to compare with `kit/screenshots/`.

### E2 · Accounts (M1)

- **E2-S1 · Contract: auth and profile** (A, S)
- **E2-S2 · User and sport profile schema** (A, S)
  - `users`, `sport_profiles` (level and preferred position per sport), main sport, city.
- **E2-S3 · Email sign-up and sign-in** (A, M)
  - Strong password hashing, short-lived access token plus rotating refresh token.
  - Delivered as httpOnly cookies for the website and as bearer tokens for apps. CSRF protection for cookies.
- **E2-S4 · Google sign-in** (A, M)
  - Verify Google ID tokens; link to an existing account with the same verified email.
- **E2-S5 · Password reset** (A, S, needs D13 for production)
  - Single-use expiring link by email; Mailpit locally.
- **E2-S6 · Apple sign-in** (A, M)
  - Verify Apple identity tokens; handle private relay emails. Needs an Apple Developer account (Team).
- **E2-S7 · Profile API** (A, S)
  - Read and update me, sports and levels, main sport, city; delete my account.
- **E2-S8 · Welcome, create account and sign in screens** (B, M, needs D3)
  - Welcome with the dark map, Create account steps 1 and 2, Sign in, Forgot password, wording from the prototype.
- **E2-S9 · Session handling on the web** (B, S)
  - Protected routes, silent refresh, sign out, and return to the page you came from (needed for invite links).

### E3 · Organise a game, share and invite (M2, the core loop)

- **E3-S1 · Contract: games, invites, public invite** (A, S)
- **E3-S2 · Game and membership schema** (A, M)
  - Game fields from `03-data-model.md`; membership with position, role, status, source; spots the organiser fills with a name only (people joining from the link always have an account, D2).
  - Invite codes: short, unique, no look-alike characters.
- **E3-S3 · Create, edit and cancel a game** (A, M)
  - Validation: venue offers the sport, start 06:00 to 23:30 in 30 minute steps, length 60, 90 or 120, positions only for formats that have them.
  - Cancel notifies players (hook for E9).
- **E3-S4 · Invite message builder** (A, S)
  - Romanian and English text built on the server, including repeating games and the "Find one later" variant.
  - Tests use the spec example word for word.
- **E3-S5 · Organise sheet** (B, L)
  - All 14 fields in order, Create game disabled until complete, toast, edit mode prefilled.
  - Preselects sport from the main sport, and venue when opened from a venue.
- **E3-S6 · Share sheet** (B, M)
  - Summary card, link with Copy, RO and EN message, Web Share API with a fallback (copy, WhatsApp, email), Open the group chat, See what players get.
- **E3-S7 · Public invite API** (A, M, needs D2)
  - Read an invite without an account: game, first names only, open spots.
  - Join with a name and spot, or with times for "Find one later" games.
  - Rate limiting and basic abuse protection.
- **E3-S8 · Public invite page `/g/{code}`** (B, L, needs D2)
  - Server-rendered, with link preview tags (title, image, description). Fast on a mid-range phone.
  - Pick your spot or "When can you play?", your name, Join game, "You're in.", Add to calendar, Open in Google Maps.
  - A get-the-app prompt that stays hidden until the apps exist.
- **E3-S9 · Calendar file for a game** (A, S)
  - `.ics` download used by Add to calendar.
- **E3-S10 · People you played with** (A, S)
  - List for the quick-add chips, built from past games. Empty for new users.

### E4 · Games (M2 to M3)

- **E4-S1 · Contract: open games, requests, my games** (A, S)
- **E4-S2 · Open games query** (A, M)
  - Only games with visibility open, only the positions the organiser ticked; filter by city, sport and day; paging.
- **E4-S3 · Join requests and roster changes** (A, L)
  - Request with a position, cancel request, accept, decline, remove, leave.
  - Capacity is checked safely when two people take the last spot at once.
- **E4-S4 · My games and player profiles** (A, M)
  - Joined and organised games; organiser view vs player view; public player profile (initial, level, games, position). Never contact details.
- **E4-S5 · Home** (B, M)
  - City pill, chat icon with unread badge, profile button, greeting with the main sport menu, Find a match and Organise a game, open games carousel with See all.
- **E4-S6 · Games tab** (B, M)
  - Calendar by default with the week strip and dots, list view, sport chips, "Organised by you" card with the number of requests, empty day text.
- **E4-S7 · Game sheet** (B, M)
  - Hero, info grid, Google Maps link, Pick your position before the players, join, pending, accepted and leave states, player profile sheet.
- **E4-S8 · Organiser sheet** (B, M)
  - Requests with Decline and Accept, players with Remove, Private or Open label, Share invite, Edit game, Cancel game with confirm.

### E5 · Group chat (M3)

- **E5-S1 · Contract: chat REST and WebSocket topics** (A, S)
- **E5-S2 · Chat backend** (A, L, needs D6)
  - One chat per game, created with it; members are the organiser and accepted players.
  - History with paging, send, system messages, unread counts from last read time.
  - Live delivery over WebSocket with auth. A job closes the chat when the game ends.
- **E5-S3 · Chat sheet** (B, M)
  - Bubbles as in the prototype, system message, Enter sends, live updates, reconnects after network loss.
- **E5-S4 · Chats inbox and unread badge** (B, S)
  - Rows with image, title, day, last message, unread dot; empty state text.

### E6 · Find a match (M4)

- **E6-S1 · Contract: match requests** (A, S)
- **E6-S2 · Match requests and matching** (A, L, needs D7 and E7-S1 for distance)
  - Several open requests per user, cancel; time windows or hours per day.
  - Matching runs when a request is created and when open games change; results stored; notification hook.
- **E6-S3 · Find a match sheet** (B, L)
  - Sport, where, level, days with Every day, time tiles, Per day hour grid (tap and drag on touch and mouse, tap a day to select it), distance, Send request.
- **E6-S4 · Searching, results and your requests** (B, M)
  - Searching state, results with the filter bar, match cards, empty text with Organise it yourself, Cancel request; Your requests on Home.

### E7 · Courts (M4)

- **E7-S1 · Collect venue details** (Team, M)
  - Address, coordinates, booking URL, phone and photos (with permission) for each venue. Confirm why Match Ball is not in the list.
- **E7-S2 · Venues API** (A, S)
  - List by city and sport, search, detail with booking method.
- **E7-S3 · Courts tab and venue sheet** (B, M)
  - Search, sport chips, booking badges; venue sheet with Booking row, Open booking page or Call (`tel:`), Organise a game here.

### E8 · Profile and badges (M4)

- **E8-S1 · Stats and history** (A, M)
  - Games played, organised, new players met; levels per sport with games; history with "{n} new to you".
- **E8-S2 · Badges** (A, M)
  - The six badges from the seed with progress, earned date, and an event for the feed.
- **E8-S3 · Profile tab** (B, M)
  - Top stats, levels, badges, Your games (Joined and Organised), history, notifications switch, sign out.

### E9 · Notifications (M3)

- **E9-S1 · Notification events and inbox** (A, M)
  - Every event listed in `03-data-model.md`, stored per user, read and unread.
- **E9-S2 · Email and web push delivery** (A, M, needs D13)
  - User preferences, web push (VAPID) subscriptions; the design leaves room for FCM and APNs later.
- **E9-S3 · Web push on the website** (B, M)
  - Service worker, asking for permission at a useful moment (after creating or joining a game), settings.

### E10 · Extras (M5)

Each extra is split into a backend story (A) and a website story (B).

- **E10-S1 · Recurring games, backend** (A, L, needs D8) and **E10-S2 · Recurring games, website** (B, M)
  - Series, occurrences created by a job, invite per occurrence, pause and end; Repeat field and confirmation line on the web.
- **E10-S3 · Cost split, backend** (A, M, needs D9) and **E10-S4 · Cost split, website** (B, M)
  - Price, each pays the price divided by filled spots rounded up, method, Paid toggles, send requests, reminders only to who has not paid.
- **E10-S5 · Home feed, backend** (A, M, needs D10) and **E10-S6 · Home feed, website** (B, M)
  - Achievements from E8-S2, Cheer; events and news only after D10.
- **E10-S7 · Bug report, backend** (A, S) and **E10-S8 · Bug report, website** (B, M)
  - Pill on every in-app screen, form with area, text, severity, screenshot option; browser, OS and app version added automatically; screenshot stored in object storage.

### E11 · Hosting and website launch (staging in M3, production in M5)

- **E11-S1 · Production containers and config** (A, M)
  - Dockerfiles for backend and web, all config from environment, migrations on deploy.
- **E11-S2 · Staging environment** (A, M, needs D14)
  - HTTPS, deploy from `main`, staging database with seed data, used to try invite links on real phones.
- **E11-S3 · Production environment and backups** (A, M, needs D14)
  - Daily Postgres backups with a tested restore, deploy on release tags.
- **E11-S4 · Monitoring** (A, S)
  - Structured logs, error tracking, uptime checks.
- **E11-S5 · Security hardening** (A, M)
  - Rate limits, CORS, security headers, dependency scanning, secrets outside the repository.
- **E11-S6 · Privacy and legal** (Team, M, needs D15)
  - Privacy policy, terms, retention rules, account deletion checked end to end, cookie notice only if non-essential cookies are used.
- **E11-S7 · Website quality pass** (B, M)
  - Performance budget and Lighthouse, accessibility audit, all screens checked on iPhone and Android browsers and on desktop.
- **E11-S8 · Beta launch checklist** (Team, S)

### E12 · Mobile apps (M6, after the website is hosted)

The choice of technology is decision D16 (native SwiftUI and Kotlin, or cross-platform). The kit's design follows iOS defaults and Liquid Glass, which favours native on iOS.

- **E12-S1 · Backend readiness for apps** (A, M, needs D16)
  - Bearer token flow tested, API versioning, FCM and APNs push.
  - Universal links and app links so `courtal.app/g/{code}` opens the app when installed.
- **E12-S2 · Android app** (owner decided with D16, broken down into stories at M6)
- **E12-S3 · iOS app** (owner decided with D16, broken down into stories at M6)
  - Check the App Store sign-in rules (Sign in with Apple when Google is offered).

## 7. Who does what, per milestone

| Milestone | Agent A (backend) | Agent B (website) |
|---|---|---|
| M0 | E0-S1, S2, S4, S5, S6, S8, S10 | E0-S3, S7, S9, E1-S1 |
| M1 | E2-S1 to S7 | E1-S2 to S6, E2-S8, S9 |
| M2 | E3-S1 to S4, S7, S9, S10, E4-S1 | E3-S5, S6, S8, E4-S5 |
| M3 | E4-S2 to S4, E5-S1, S2, E9-S1, S2, E11-S1, S2 | E4-S6 to S8, E5-S3, S4, E9-S3 |
| M4 | E6-S1, S2, E7-S2, E8-S1, S2 | E6-S3, S4, E7-S3, E8-S3 |
| M5 | E10-S1, S3, S5, S7, E11-S3 to S5 | E10-S2, S4, S6, S8, E11-S7 |
| M6 | E12-S1 | E12-S2, S3 depending on D16 |

Contract stories (`…-S1`) are always A's first story in a milestone, so B is never waiting.

## 8. How this goes into Jira

- **Issue types:** each `E…` is an Epic, each `E…-S…` a Story under it, each `D…` a Task labelled `decision` under the epic "Open product decisions".
- **Source:** the full descriptions live in `docs/backlog/*.md` and are created by `docs/backlog/create_jira_issues.py`. Summaries start with the plan id, for example `[E3-S5] Build the Organise a game sheet`.
- **Labels:** `backend` (agent A), `web` (agent B), `team`, `decision`, plus `m0` to `m6` for the milestone.
- **Links:** "is blocked by" for every "needs" above.
- **Board and backlog:** the Backlog feature is on. The board shows only the current milestone plus the decisions it waits on; everything else waits in the Backlog, ranked in build order (milestone first, blockers before what they block). When a milestone is nearly done, move the next milestone's issues (label `m1`, `m2` and so on) from the Backlog to the board. On this team-managed board this has to be done on the Backlog page (select the rows, drag them into the Board section); Jira's public API cannot move issues between the two sections, although it can rank them.
- **Description** of each story: the acceptance criteria above, plus links to the kit files it relies on.
- **What I need to connect:** the site `birdyard.atlassian.net`, the project key `COURTAL`, and your Atlassian email and an API token. Please put the email and token in environment variables yourself (for example `JIRA_EMAIL` and `JIRA_API_TOKEN`) rather than pasting the token in the chat. I will first read the project's issue types and fields, then create the issues and show you the result before anything else.
- **GitHub:** the repository URL, so the first stories can be created as branches and the Jira and GitHub link can be checked.
