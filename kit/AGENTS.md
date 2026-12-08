# Instructions for the coding agent

You are building Courtal, a mobile app for finding players, organising games and finding courts in Cluj-Napoca. This kit holds the approved prototype, the brand and the research. Your job is to turn the prototype into a real app.

## Sources of truth, in order

1. `docs/04-open-decisions.md`, once the team has filled in the answers. Until then, ask the team before you choose anything listed there.
2. `prototype/courtal-prototype.html` and `screenshots/` for layout, flow, wording and behaviour. When the docs and the prototype disagree, the prototype wins on looks and wording, and you flag the difference.
3. `docs/01-product-spec.md` for screens, flows and rules.
4. `docs/02-design-system.md`, then `assets/brand/Courtal_Brand_Book_v1.pdf`, for visual rules. The brand book is older than the design system and the prototype. Where they disagree, the design system wins on:
   - button and chip shape: never full pills;
   - punctuation: no middle dot, em dash or en dash;
   - exclamation marks: none;
   - court booking: Courtal does not take bookings in this version, so the brand book's booking screens are not built.
5. `docs/03-data-model.md` for entities. Treat it as a starting point and adapt it to the chosen backend.
6. `data/seed.json` for sports, formats, positions, venues, weekdays and invite templates (keys explained in `data/README.md`). Load it as seed data. Do not retype it.

## Rules

- **Ask, do not assume.** If something is not in the kit, ask the team. Do not invent features, prices, venues, partner names or user numbers.
- **Copy:**
  - Use the wording from the prototype.
  - New text is short and in sentence case, and talks to the user as "you".
  - Never use the middle dot "·", an em dash or an en dash in user-facing text.
  - No filler, no exclamation marks, nothing that sounds generated.
  - Invite messages exist in Romanian and English (see `INVITE_TEMPLATES` in `data/seed.json` and the template in `docs/01-product-spec.md`).
- **Look and feel:**
  - Follow Apple defaults: sheets with a grabber, swipe down to close, and no back or close buttons inside sheets.
  - Light mode everywhere.
  - Glass (blur) is only for floating chrome: tab bar, header pills, sheets.
  - Buttons have a 14 px radius and chips 12 px, never full pills.
- **Font:** Outfit (Google Fonts, SIL Open Font License). Weights 400, 500, 600, 700.
- **Colours:** use only the tokens in `docs/02-design-system.md`, and its one-off prototype colours only where the prototype uses them. Text on green is always Abyss, never white.
- **Accessibility:**
  - Every icon-only button needs a label.
  - Tap targets are at least 44 px.
  - Respect Dynamic Type and Reduce Motion where the platform supports them.
- **Privacy:** games are private by default (see the visibility rules in the spec). Never show phone numbers or emails of other players.

## Suggested build order

Each step should run end to end before the next one starts.

1. **Foundation:** project setup, design tokens, Outfit, base components (button, chip, segmented control, switch, card, sheet, toast, confirm dialog, tab bar).
2. **Account:** welcome, create account, sign in, onboarding (sports and level), profile basics.
3. **Organise a game:** the form, then the share screen, the invite link and the web page invitees open. This is the core loop and the one the research points to first.
4. **Games:**
   - The Games tab with calendar and list.
   - The game sheet with join requests and the pending and accepted states.
   - The organiser view with accept, decline and remove, edit and cancel.
5. **Group chat:** one per game, closes when the game ends. Then the Chats inbox and unread badge.
6. **Find a match:** the request form, open requests on Home, matching and results.
7. **Courts:** the venue list and the venue sheet with its booking method.
8. **Extras:** recurring games, cost split and payment requests, home feed, badges, the bug report form.

After each step, compare your screens with `screenshots/` side by side.

## How to read the prototype source

`prototype/design-source/Main.dc.html` holds every screen and all the logic:
- **Markup** sits at the top, inside `<x-dc>`. `<sc-if value="{{x}}">` and `<sc-for list="{{x}}" as="y">` are conditionals and loops, and `{{x}}` reads a value.
- **Logic** sits in the `<script type="text/x-dc">` block:
  - Data constants are at the top (`SP`, `PS`, `VENUES`, `OPEN`, `TPL`...). A few have other names in `data/seed.json`: `TPL` is `SAMPLE_MATCHES`, `APPS` is `SHARE_APPS` and `PRESETS` is `SEARCH_PRESETS`. Use the seed's names.
  - `base(start)` lists the start states.
  - `renderVals()` computes every value the markup reads, and a few that no screen shows (see below).
- **Images:** the markup references them as `/_blob/<id>`. `assets/images/README.md` maps each id to its file.

Most other `.dc.html` files only open `Main` at a given start state. `GamesCalendar.dc.html` is the exception: it is an older standalone design of the open games calendar, with its own markup and different sizes (a 34 px title, for example). Ignore it. `canvas.json` lays the screens out on the design canvas. You do not need these files to build the app.

## Not in the design, do not build

The prototype's logic computes these, but no screen shows them, so they are not part of the approved design. Do not build them unless a story asks for them.

- Search presets for Find a match (`PRESETS`, `fPresets`).
- "Play again" recents (`recents`).
- Sport shortcuts on Home (`homeSports`).
- "Upcoming" (`upcoming`).
- The map marker (`marker`, `hasMarker`).
- An instant Join that skips the organiser (`joinSel`, `joinLabel`).
- The `joined` start state.
