# Instructions for coding agents

You are building **Courtal**, an app for Cluj-Napoca that helps people find players for a game, organise a game with friends and find a court. Tennis leads; football, volleyball, padel and basketball are also supported.

The product is already designed. `kit/` holds the approved prototype, screenshots, brand, research and seed data. Your job is to turn it into a real product:
1. a Spring Boot and PostgreSQL backend;
2. a Next.js website for phones and desktops (first);
3. later, Android and iOS apps on the same backend.

Two agents work in this repository at the same time. Read this whole file before your first change.

## 1. Where things are

| Path | What it holds | Owner |
|---|---|---|
| `api/` | `openapi.yaml`, the API contract, and `CONVENTIONS.md` | Agent A |
| `backend/` | Spring Boot app, Flyway migrations, backend tests | Agent A |
| `infra/` | docker-compose, Dockerfiles, deployment | Agent A |
| `web/` | Next.js website | Agent B |
| `kit/` | The build kit, copied unchanged from `courtal-build-kit` | The team |
| `docs/` | Implementation plan, decisions log, Jira backlog source | The team |

- **Agent A** is the backend agent: API contract, backend, database, infrastructure.
- **Agent B** is the website agent.
- **Your Jira stories** carry the label `backend` (agent A) or `web` (agent B).

## 2. Who may edit what

- **Your own folders only.** Agent A edits only `api/`, `backend/` and `infra/`. Agent B edits only `web/`. This is what keeps the two agents out of each other's way.
- **For now, agents run by David Biris may also work on the website** (decision D28). They take only a website story that is To Do, and before starting they assign it to David Biris and move it to In Progress. Agent B never takes a story that someone else has in progress.
- **API changes go through agent A.** If agent B needs an API change, comment on the Jira story and agent A changes the contract. Agent B never edits `api/`.
- **`kit/` needs the team's approval.** Only stories that say so may change it (COURTAL-32, COURTAL-33 and COURTAL-120), and the team approves the pull request.
- **`docs/` and the root files** (this file, `README.md`, `.gitignore` and so on) change only when a story asks for it.

## 3. Sources of truth, in order

1. **`docs/decisions.md`** and the Jira decision tasks (label `decision`, epic COURTAL-1).
   - A decision recorded there wins over everything below.
   - If a question is listed as open, **do not pick an answer yourself**. Mark your story Blocked, link it to the decision task and take the next story.
2. **`kit/prototype/courtal-prototype.html` and `kit/screenshots/`** for layout, flow, wording and behaviour.
   - When the docs and the prototype disagree, the prototype wins on looks and wording, and you flag the difference in your pull request.
3. **`kit/docs/01-product-spec.md`** for screens, flows and rules.
4. **`kit/docs/02-design-system.md`** for visual rules.
   - It overrides the brand book (`kit/assets/brand/Courtal_Brand_Book_v1.pdf`) on button shape, punctuation and booking screens (see section 6).
5. **`kit/docs/03-data-model.md`** for entities. It is a starting point; adapt it to the backend.
6. **`kit/data/seed.json`** for sports, formats, positions, venues, levels, cities, weekdays, invite templates and badges. Load it, never retype it. `kit/data/README.md` explains every key.
7. **`docs/implementation-plan.md`** for architecture, milestones and how the work is split.

Your Jira story's description says what to build and when it is done. If the story and the kit disagree, ask in the story instead of guessing.

## 4. Rules from the kit

**Ask, do not assume.** If something is not in the kit or the story, ask the team. Do not invent features, prices, venues, partner names, news or user numbers.

**Copy:**
- **Wording:** use the prototype's wording.
- **New text:** short, sentence case, and talks to the user as "you".
- **Punctuation:** never use the middle dot "·", an em dash or an en dash in user-facing text. Times keep a plain hyphen ("19:00-20:30").
- **Tone:** no filler, no hype, no exclamation marks, nothing that sounds generated. Empty states are one or two plain sentences plus one action.
- **Languages (decision D4):**
  - every screen, message, email and notification is in Romanian and English;
  - the default is Romanian when the browser language is Romanian, otherwise English;
  - the prototype's wording is the English text, and a Romanian speaker on the team reviews the Romanian text.

**Look and feel:**
- **Sheets:** follow Apple defaults. Sheets have a grabber, close with a swipe down or a tap on the backdrop, and have no back or close buttons.
- **Light mode** everywhere.
- **Glass (blur)** only for floating chrome: tab bar, header pills, sheets, menus.
- **Shapes:** buttons have a 14 px radius and chips 12 px. Never full pills.
- **Font:** Outfit (SIL Open Font License), weights 400, 500, 600 and 700. Served by the website itself, not loaded from Google at runtime.
- **Colours:** only the tokens in `kit/docs/02-design-system.md`. Text on green is always Abyss, never white. Never green text on white. Sun yellow is for marketing only.

**Accessibility:**
- Every icon-only button has a label.
- Tap targets are at least 44 px.
- Everything works with the keyboard.
- Respect Reduce Motion and text zoom.

**Privacy:**
- Games are private by default; strangers only see positions the organiser opened.
- Never show or return phone numbers, emails or last names of other players, in any screen or API response.

## 5. How to work

1. **One Jira story at a time, owned by you.**
   - `docs/agent-assignments.md` lists every issue in board order with exactly one owner (agent A, agent B or the team).
   - Take the first issue there that is yours, not Done, and has every blocker Done.
   - Never take an issue owned by someone else, or one that someone else has In Progress. The one exception is D28 (section 2).
2. **Start it in Jira first.** Your issues are already assigned to the person who runs you: agent A to David Biris, agent B to Marius Constantin MOLDOVAN (see `docs/agent-assignments.md`). Check the assignee, fix it if it is wrong, and move the issue to In Progress before you create the branch.
3. **Branch:** `COURTAL-<number>-<short-name>`, from an up-to-date `main`, for example `COURTAL-34-spring-boot-skeleton`. The Jira key at the start links the branch to the issue.
4. **Commits:** start the message with the key, for example `COURTAL-34 Add Flyway and the first migration`.
   - Use small, focused commits.
   - Do not add `Co-Authored-By` lines or any AI attribution to commits or pull requests.
5. **Contract first.**
   - Each feature epic starts with a contract story by agent A (the stories named "Write the API contract for ...").
   - Agent B reviews that pull request.
   - Until the real endpoint is merged, agent B builds against the Prism mock server (`npm run mock` in `api/`).
   - Every endpoint follows [`api/CONVENTIONS.md`](api/CONVENTIONS.md): paths, names, UUID ids, UTC timestamps, cursor paging, problem+json errors and the two sign-in schemes.
6. **Pull request:**
   - **One per story.** The title is `COURTAL-<number> <story title>`.
   - **The description says** what changed, how it was tested, any difference from the kit you noticed, and screenshots for website changes.
   - **Merging:** you merge your own pull request once every check has passed (decision D27). A contract pull request waits for agent B's review first.
   - **After the merge:** move the issue to Done right away, with a comment linking the pull request, before starting anything else.
7. **Blocked?** Comment on the story, link the blocker, and move on. Never work around an open decision.
8. **Never commit secrets.** Configuration comes from environment variables; `.env.example` lists them without values.

## 6. Known problems in the kit

The kit analysis found these.
- **Seed data:** fixed in COURTAL-32. The keys were renamed, invite templates were added and presets became relative; see `kit/data/README.md`.
- **Design docs:** fixed in COURTAL-33. Until it is merged, the points below still apply.

- **Fixed dates in the prototype.** The prototype's week is fixed to 1 to 7 December 2026. Always compute dates from today in the `Europe/Bucharest` time zone.
- **The prototype's own names differ from the seed.** In `Main.dc.html`:
  - `TPL` is `SAMPLE_MATCHES`;
  - `APPS` is `SHARE_APPS`;
  - `PRESETS` is `SEARCH_PRESETS`.

  Use the seed's names.
- **Logic that is never shown.** `renderVals()` computes things the screens never display. Do not build them unless a story asks:
  - search presets;
  - "Play again" recents;
  - sport shortcuts on Home;
  - "Upcoming";
  - the map marker;
  - an instant Join that skips the organiser;
  - the `joined` start state.
- **The brand book is older than the design system.** It shows pill buttons, middle dots, en dashes, an exclamation mark and court-booking screens. The design system and the prototype win.
- **`GamesCalendar.dc.html` is an older standalone variant,** not a wrapper of `Main`. Ignore it.
- **Colours and radii.** The prototype uses a few colours missing from the token table (status greens `#0E8A10` and `#0E7A10`, some greys), and card radii of 22 to 24 px rather than 18 to 20. Follow the prototype and flag it.
- **Sample news is unchecked.** The feed items in the seed are placeholders and must not ship as real content.

## 7. Definition of done

A story is done when:
- **The work matches the story.** Its "Done when" list in Jira is met.
- **Tests are added:**
  - backend: unit tests plus integration tests against PostgreSQL (Testcontainers);
  - website: unit tests plus Playwright for user flows.
- **CI is green.**
- **Screens match the kit.** Website screens are compared with `kit/screenshots/` at 390 x 844, the size of the screenshots, and on desktop once decision D1 is made.
- **Screens work at real phone sizes.** 390 x 844 is only for comparing with the kit; real phones are narrower, shorter and larger. The Playwright tests run at every size below. At each size:
  - nothing scrolls sideways or overflows;
  - nothing is hidden under the bottom bar, the browser's bars or the keyboard;
  - tap targets stay at least 44 px.

  | Size | Width x height (CSS px) | Browser engine | Stands for |
  |---|---|---|---|
  | Small Android | 360 x 800 | Chromium | Many mid-range Android phones |
  | Small iPhone | 375 x 667 | WebKit | iPhone SE: narrow and short |
  | Kit iPhone | 390 x 844 | WebKit | iPhone 12 to 14, and the kit's screenshots |
  | Large Android | 412 x 915 | Chromium | Pixel and other large Android phones |
  | Large iPhone | 430 x 932 | WebKit | iPhone Plus and Pro Max |
  | Desktop | 1440 x 900 | Chromium | Laptops and desktops |

  - The heights are whole screens. Tests use the area left under the browser's bars, which is smaller; Playwright's device profiles already do this.
  - One run per story at 200% text zoom.
- **Real phones before the beta.** Playwright only simulates phones: the keyboard, scrolling inside sheets and the address bar behave differently on real ones. Invite links are tried on real phones on staging (milestone M3), and every screen is checked on a real iPhone and a real Android phone before the public beta (E11-S7).
- **Copy follows section 4.**
- **Accessibility is checked:** labels, 44 px targets, keyboard, Reduce Motion.
- **Privacy holds.** No other player's contact details appear anywhere.
- **The pull request is merged** once every check has passed (decision D27).

## 8. Where the plan lives

- **`docs/implementation-plan.md`** has the architecture, the milestones (M0 to M6), the decisions list and who does what.
- **`docs/agent-assignments.md`** says which agent owns each issue and in what order to take them. After issues are added, run `python docs/backlog/create_jira_issues.py assign` to assign them, then `python docs/backlog/create_jira_issues.py assignments` to regenerate the file.
- **`docs/backlog/`** has the full text of every Jira story. `jira-keys.json` maps plan ids such as `E3-S5` to Jira keys such as `COURTAL-60`.
- **Jira:** project `COURTAL` at birdyard.atlassian.net, board 34. The board shows the current milestone; later work waits in the Backlog.
