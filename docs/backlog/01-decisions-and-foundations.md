<!--
Backlog source for Jira. Format read by backlog/create_jira_issues.py:
  # EPIC <id> | <title> | <milestone labels>
  ## STORY <id> | <title> | <owner> | <size> | <milestone> | needs: <ids>
  ## TASK <id> | <title> | <owner> | <size> | <milestone> | needs: <ids>
Everything until the next heading is the description (Markdown, converted to Jira format).
-->

# EPIC ED | Open product decisions | m0

The kit leaves several product questions open on purpose (`kit/docs/04-open-decisions.md`), and the analysis of the kit added a few more. A coding agent must never pick an answer to one of these on its own.

Each task in this epic is one question for the team. Every task lists a proposed answer, but it is only a suggestion. When the team agrees:

- Write the answer in the task and in `docs/decisions.md` in the repository.
- Close the task. The stories it blocks then move back to To do.

Stories that depend on a decision are linked with "is blocked by", so the board shows what is waiting on whom.

## TASK D1 | Decide the desktop layout of the website | team,decision | S | m1 | needs: E0-S9

**Question.** The kit only has phone screens (390 x 844). The website must also work well on a laptop or desktop. How should Courtal look on a wide screen?

**Decision (2026-12-08).** The phone design is the base.
- On laptops and desktops the app sits in a centred column.
- The floating tab bar becomes a side rail on the left.
- Sheets open as side panels or centred dialogs instead of sliding up from the bottom.

Agent B's mock-ups (E0-S9) work out the details in this direction.

**Proposed answer before the decision.** Keep the phone design as the base and centre the app in a column on desktop. The floating tab bar becomes a side rail on the left, and sheets open as side panels or centred dialogs instead of sliding up from the bottom. Agent B prepares mock-ups in story E0-S9 so the team can decide by looking at real screens.

**What this blocks.** The desktop variant of every screen, starting with the sheet component (E1-S3).

## TASK D2 | Decide how people join through the invite link | team,decision | S | m2 | needs:

**Question.** When an organiser sends their link to friends and a friend opens it:

1. Does the friend join straight away, or do they send a request the organiser must accept?
2. Can they join with only their name, without creating an account?

**Decision (2026-12-08).**
- **The organiser chooses.** When creating the share link, the organiser picks whether anyone with the link joins straight away, or has to be approved by the organiser first.
- **An account is required.** A friend opening the link creates an account (or signs in) before joining; there are no name-only guests. This replaces the prototype's name-only join.
- **Strangers** who find the game in the public lists still need approval, as the spec says.

**Proposed answer before the decision.** Join straight away with a name only, as the prototype shows. The organiser shared the link with people they know, so approval adds friction for no gain. The organiser can still remove anyone. Strangers who come through the public lists still need approval (that part is already decided in the spec).

**Things to weigh.** Name-only guests have no notifications and no chat access unless they later create an account. Decide whether a guest can be "upgraded" to an account and keep their spot.

**What this blocks.** E3-S7 (public invite API) and E3-S8 (public invite page).

## TASK D3 | Decide one level or a level per sport at sign-up | team,decision | S | m1 | needs:

**Question.** At sign-up the spec says "Your level for each sport picked", but the prototype asks for one level and applies it to every sport. Which one is right?

**Decision (2026-12-08).**
- **No "About you" page.** It is removed from onboarding completely: no name, sports or level step at sign-up.
- **The name** is taken from the Google or Apple account.
- **Email sign-up:** the name is the part of the email address before "@".
- **Changing the name:** anyone can change their name at any time.
- **Level** becomes a self-assessment on the profile page, added in a later story.

**Proposed answer before the decision.** One level per sport, as in the spec. A player can easily be advanced at football and a beginner at padel, and the level drives matching later.

**What this blocks.** E2-S8 (sign-up screens).

## TASK D4 | Decide the app language | team,decision | S | m1 | needs:

**Question.** The prototype UI is in English and invites exist in Romanian and English. Should the website also be in Romanian at launch, and which language is the default?

**Decision (2026-12-08).**
- **Both languages.** Every feature is available in Romanian and in English from launch.
- **Default.** Romanian if the device (browser) language is Romanian, otherwise English.

**Proposed answer before the decision.** English UI at launch, invites in both languages, Romanian UI as a later story. The website is still built with translations from day one so adding Romanian is only a matter of text.

**What this blocks.** E1-S6 (app shell and translation setup).

## TASK D5 | Decide the cities at launch | team,decision | S | m4 | needs:

**Question.** The city picker lists Cluj-Napoca, Bucharest, Brașov, Timișoara, Iași and Baia Mare. Which ones are live at launch?

**Proposed answer.** Cluj-Napoca only. The other cities are hidden (or shown as "coming soon") until there are venues and players there. Venue research has only been done in Cluj.

**What this blocks.** City handling in Find a match (E6) and Courts (E7).

## TASK D6 | Decide how long a group chat lives | team,decision | S | m3 | needs:

**Question.**
- Does the game's chat close exactly at the end time, or some hours later?
- After closing, is it read-only or deleted, and after how long?
- For repeating games, is there one chat for the whole series or one per occurrence?

**Proposed answer.** The chat becomes read-only when the game ends and is deleted 30 days later. Repeating games get one chat per occurrence, which keeps old talk out of the next week's game.

**What this blocks.** E5-S2 (chat backend).

## TASK D7 | Decide the matching rules for Find a match | team,decision | M | m4 | needs:

**Question.** When does an open game count as a match for someone's request?

**Proposed answer.**
- Same sport and same city.
- Level within one step (a beginner can match intermediate, not advanced).
- The game's time falls inside the days and hours the player picked.
- The venue is within the chosen distance (3, 5 or 10 km).
- The game has a free spot open to the public.

Requests are re-checked whenever an open game is created or changed. In this version players are matched only with open games, not with each other.

**Also to decide.** How to match a player who has not set a level. Since D3, sign-up no longer asks for one.

**What this blocks.** E6-S2 (matching service).

## TASK D8 | Decide how repeating games work | team,decision | M | m5 | needs:

**Question.**
- Do this week's players carry over to next week automatically, or does everyone confirm each week?
- Is there a priority list by rotation, as the volleyball organiser uses?
- When is the invite for the next occurrence sent?

**Proposed answer.** The roster carries over and each player confirms for each week. Invites for the next occurrence go out 5 days before. Rotation priority is part of the separate volleyball pilot (D12), not the beta.

**What this blocks.** E10-S1 and E10-S2 (recurring games).

## TASK D9 | Decide what Courtal does with payments | team,decision | S | m5 | needs:

**Question.** Only payment requests (a Revolut link, an IBAN or cash) with "Paid" marked by hand, as in the prototype? Or real payments inside the app?

**Proposed answer.** Requests only. Real payments need a payment provider, fees and legal steps, and the research shows money is a small pain for organisers.

**What this blocks.** E10-S3 and E10-S4 (cost split).

## TASK D10 | Decide where Home feed content comes from | team,decision | S | m5 | needs:

**Question.** The Home feed in the prototype mixes events, local sports news and friends' achievements. Who picks the news and events, and from which sources?

**Proposed answer.** At launch the feed shows achievements only, which are created automatically. Events and news come later, with a person reviewing each item before it appears.

**Note.** The sample news items in the kit (for example a Transylvania Open result) have not been checked and must not be shipped as real content.

**What this blocks.** E10-S5 and E10-S6 (feed).

## TASK D11 | Decide how player levels are trusted | team,decision | S | m4 | needs:

**Question.** Is a player's level only what they say, or do organisers confirm it after games? The volleyball organiser only accepts new people after seeing them play twice.

**Proposed answer.** Self-reported at launch. Revisit after the beta with real data on mismatches.

**What this blocks.** Nothing at the moment.

## TASK D12 | Decide where the volleyball pilot features go | team,decision | S | m5 | needs:

**Question.** The volleyball organiser interview proposed P0 features: permanent group, rotation priority list, sign-up deadlines, replacements in waves, and attendance and payments in one list. Do they go into the beta or into a separate pilot?

**Proposed answer.** A separate pilot after the public beta, as the research itself recommends. Before that, confirm that the organiser is willing to test.

**What this blocks.** Nothing at the moment.

## TASK D13 | Choose the email provider | team,decision | S | m1 | needs:

**Question.** Courtal sends emails for password reset and notifications. Which transactional email provider do we use?

**Proposed answer.** Any provider with an EU data region and a free or low-cost tier, for example Postmark, Brevo or Amazon SES. The backend talks to it through one small interface, so changing provider later is easy. Locally, Mailpit catches all emails.

**Also needed.** A sending domain with SPF, DKIM and DMARC set up.

**What this blocks.** Password reset in production (E2-S5) and email notifications (E9-S2).

## TASK D14 | Choose hosting, domain and environments | team,decision | M | m3 | needs:

**Question.** Where does Courtal run, and do we own `courtal.app`?

**Proposed answer.** Decide before milestone M3, so invite links can be tested on real phones on a staging site. Everything is built as Docker containers, so any of these works:

- A single VPS with Docker Compose.
- A managed platform with managed Postgres.
- A major cloud provider.

Pick an EU region (GDPR). We need two environments, staging and production, each with its own database.

**What this blocks.** E11-S2 (staging) and E11-S3 (production).

## TASK D15 | Settle data protection and the privacy policy | team,decision | M | m5 | needs:

**Question.** What personal data do we store, for how long, and what goes into the privacy policy and terms? Courtal is for Romanian users, so GDPR applies.

**Proposed answer.** Ask someone qualified before the public launch. The engineering side will provide:

- The list of stored data (names, emails, games, chat messages, bug report screenshots).
- Account deletion.
- Retention jobs.

**What this blocks.** E11-S6 (privacy and legal).

## TASK D16 | Choose the mobile app technology | team,decision | M | m6 | needs:

**Question.** How do we build the Android and iOS apps once the website is live?

**Options.**
- **Native:** SwiftUI for iOS and Kotlin with Jetpack Compose for Android. Best match for the kit's Apple-style design and Liquid Glass, but two codebases.
- **Cross-platform:** React Native, Flutter or Kotlin Multiplatform. React Native could reuse the website's TypeScript API client.

**Proposed answer.** Decide at the start of milestone M6, with the website live and real usage data.

**What this blocks.** The Android and iOS stories in epic E12.

## TASK D17 | Choose the database and backend | team,decision | S | m0 | needs:

**Question.** Which database and backend framework does Courtal use?

**Decision.** PostgreSQL for the database and Spring Boot for the backend (Java 21, Gradle). The website and the mobile apps all use this one backend.

**Why.** The team's choice when the project started.

**Date.** 2026-12-07.

## TASK D18 | Choose the website framework and the order of the frontends | team,decision | S | m0 | needs:

**Question.** What is the website built with, and in what order are the frontends built?

**Decision.**
- **Order:** the website comes first, for phones and desktops. The Android and iOS apps come after the website is hosted, on the same backend.
- **Framework:** Next.js (App Router) with TypeScript.

**Why.**
- The invite page has to load fast for people without the app, which favours server rendering.
- The website is the most important frontend.

**Date.** 2026-12-07.

## TASK D19 | Split the work between the two coding agents | team,decision | S | m0 | needs:

**Question.** How do the two coding agents share the work without editing the same files?

**Decision.**
- **Agent A:** backend, database, API contract and infrastructure (`api/`, `backend/`, `infra/`, label `backend`).
- **Agent B:** the website (`web/`, label `web`).
- **The team:** decisions, data collection and legal work (labels `team` and `decision`).

**Why.** Each agent owns its own folders, and the API contract is the only meeting point.

**Date.** 2026-12-07. Written down in `AGENTS.md` and `docs/agent-assignments.md` (COURTAL-110).

## TASK D20 | Decide who issues are assigned to in Jira | team,decision | S | m0 | needs: D19

**Question.** Who is the Jira assignee of each issue?

**Decision.**
- Agent A's issues (`backend`) go to **David Biris**.
- Agent B's issues (`web`) go to **Marius Constantin MOLDOVAN**.
- Team and decision issues stay unassigned until the team picks someone.

New issues are assigned the same way with `python docs/backlog/create_jira_issues.py assign`.

**Why.** The board should show who implements each issue.

**Date.** 2026-12-07. Applied in COURTAL-111.

## TASK D21 | Decide the screen sizes the website is tested at | team,decision | S | m0 | needs:

**Question.** The kit's screenshots are 390 x 844. Is that size enough to test the website for real phones?

**Decision.** No.
- **The kit size, 390 x 844,** is only for comparing screens with `kit/screenshots/`.
- **Playwright tests** run at five phone sizes and desktop: 360 x 800, 375 x 667, 390 x 844, 412 x 915, 430 x 932 and 1440 x 900.
  - iPhone sizes run in WebKit and Android sizes in Chromium.
  - Each size checks that nothing scrolls sideways or hides under the bars or the keyboard, and that tap targets are at least 44 px.
- **Text zoom:** one run at 200%.
- **Real phones:** invite links are tried on real phones on staging (M3), and every screen is checked on a real iPhone and a real Android phone before the public beta (E11-S7).

**Why.** Many phones in Cluj are narrower, shorter or larger than the kit's size, and simulated phones do not behave like real ones.

**Date.** 2026-12-07. Applied in COURTAL-112, and the table is in `AGENTS.md`, section 7.

## TASK D26 | Decide whether and when Google venue data is replaced | team,decision | S | m5 | needs: D5

**Question.** The national scrape took venue names, locations, phones and websites from Google Places (about 1,300 venues). Does Courtal keep them, and if so, until when?

**Decision.** No Google data is kept. Google's terms allow storing a place id but not names, addresses, coordinates or phones, and looking them up live on every view would cost money for every venue opened. Courtal stores only the place id and takes the details from OpenStreetMap, Booksport and the venues' own pages. A venue with no data of its own waits on the team's review list (D5, E7-S8, E7-S10).

**Date.** 2026-12-15, settled together with D5.

## TASK D27 | Decide who merges pull requests | team,decision | S | m4 | needs:

**Question.** AGENTS.md says a person reviews and merges every pull request, and agents never merge their own. Can the coding agents merge their pull requests themselves, so they can work through the backlog without waiting?

**Decision.** Yes. An agent may merge its own pull request once every check has passed. Contract pull requests still get agent B's review first (AGENTS.md section 5). Decided by David Biris on 2026-12-15.

**What this changes.** AGENTS.md section 5 (pull requests) and section 7 (definition of done).

## TASK D28 | Decide whether agents in David's sessions may work on the website | team,decision | S | m4 | needs:

**Question.** AGENTS.md gives `web/` to agent B only. Can the agents that David Biris runs also take website stories, so the backlog moves while agent B is idle?

**Decision.** Yes, for now (David Biris, 2026-12-15). They may take stories labelled `web` and edit `web/`. To keep out of agent B's way, they take only a website story that is To Do, and before starting they assign it to David Biris and move it to In Progress. Agent B never takes a story that someone else has in progress.

**What this changes.** AGENTS.md sections 2 and 5.

## TASK D29 | Answer the questions raised by the phase 1 research | team,decision | S | m4 | needs:

**Question.** Phase 1 (personas for every sport, the gap list against Playtomic-like apps and the D12 stories) raised 25 questions that agents must not answer themselves. They are listed with their context in `docs/research/phase1/proposed-stories.md`, section 2.

**Decision.** David Biris took the recommendations on 2026-12-15:

  - **Q1, Google sign-in to an account whose email was never confirmed:** Refused, with a message asking the person to confirm the email first.
  - **Q2, Blocking and suspension:** A blocked player cannot ask to join my games, and we never see each other's open games or get matched. A suspended account's future games are cancelled and their players are told.
  - **Q3, Who sees a profile photo:** People in the same game, and an organiser looking at a request. Everyone else sees initials.
  - **Q4, Where the notification list opens from:** A bell in the header, next to the chat icon.
  - **Q5, When reminders go out:** The evening before a game and 2 hours before it; 3 hours before a group's sign-up closes.
  - **Q6, Keeping a late leaver in the cost split:** Allowed, as the organiser's choice per game, off by default. This changes the spec's split rule (E10-S3), not D9.
  - **Q7, Who sees late cancellations and attendance:** Only the organiser and the player themselves.
  - **Q8, A short note on a game:** Allowed: up to 200 characters, shown to players in the game; phone numbers and email addresses are refused; it can be reported.
  - **Q9, The survey's shape:** Up to 10 questions per sport, with unscored context questions and follow-up questions. Every sport asks when the player last played regularly and the highest level they ever played. Another sport's experience never counts.
  - **Q10, Padel and Playtomic:** Padel gets its own answer values, near Playtomic's scale. The survey does not name Playtomic or ask for another app's level.
  - **Q11, Singles or doubles, indoor or beach:** One level per sport, as D24 says. The survey asks the usual format as an unscored context question.
  - **Q12, Narrower ranges for small games:** No change for now. Games show the span of levels already in them (E17).
  - **Q13, Scarce positions:** An open keeper or setter spot may notify players who prefer that position. One level per sport stays.
  - **Q14, Gender:** Not collected in the beta.
  - **Q15, Minimum age:** 16, the age for consenting to online services under GDPR in Romania, to be confirmed with D15.
  - **Q16, Seed format changes:** Approved: basketball games with substitutes and a 4v4 half court, a padel Americano for 8 to 16, football "we rotate in goal", basketball positions off by default. The kit pull request still goes to the team.
  - **Q17, Matching two open requests:** Later, after the beta.
  - **Q18, A waiting list for full games outside a group:** Yes, the same waiting list as groups.
  - **Q19, Results moving levels:** Decided in COURTAL-126, after the beta.
  - **Q20, Asking to join with a partner:** Later.
  - **Q21, Unnamed public courts:** Not in the beta; organisers type the place (D25).
  - **Q22, A copy of a person's data:** For the beta, on request by email, answered by hand.
  - **Q23, Tournaments, ladders, box leagues and coaches' sessions:** Not in the beta.
  - **Q24, Sharing a link to a game's open spots:** Allowed, still with the organiser's approval.
  - **Q25, Groups and D8:** A repeating game linked to a group uses sign-up instead of D8's roster carry-over, and sign-up never opens before the game exists.

**What this changes.** The stories in `docs/backlog/05-groups-safety-survey-profile.md` that needed these answers. Q15 still has to be confirmed with D15.

## TASK D30 | Decide whether Courtal takes court bookings through a WhatsApp bot | team,decision | S | m5 | needs:

**Question.** The spec says Courtal takes no court bookings and sends players to the venue's own way of booking. About 7 in 10 venues take bookings only by phone, mostly on WhatsApp. Should Courtal offer venues a booking calendar, and let players book into it through a WhatsApp bot?

**Decision.** Yes, starting with pitches to venues (David Biris, 2026-12-16):

- **The venue calendar.** A separate tool at `management.courtal.ro`, built by a colleague of David's, where venue admins manage courts, opening hours and bookings. It is the only place bookings are kept: an admin adds them by hand, the bot adds them through the calendar's API, and later the Courtal app may too.
- **The bot.** It runs in the Courtal backend on Courtal's own WhatsApp number, on Meta's WhatsApp Cloud API. For the pitches it uses Meta's test number. Venues' own numbers come later (Meta's Tech Provider and coexistence).
- **The Courtal app** gets no booking button for now. The spec's rule stays for the app.
- **The contract** between the bot and the calendar is `api/venue-calendar/openapi.yaml` (COURTAL-219).

**Still open:** whether venues trust a new booking tool; prices; how long a booking can wait for the admin; venue admin accounts; how long customer data is kept (D15); venues' own WhatsApp numbers.

**What this changes.** The spec's "no bookings" rule, for venues that use the calendar. The stories are in `docs/backlog/06-whatsapp-booking.md` (epic E21).

## TASK D31 | Decide whether the venue calendar is built inside the Courtal app | team,decision | S | m5 | needs: D30

**Question.** D30 makes the venue calendar a separate tool at `management.courtal.ro`, which the WhatsApp bot calls over the internet with a key. Should it be built inside the Courtal app instead?

**Decision.** Yes (David Biris, 2026-12-16):

- **One app, one database.** The calendar is part of the Courtal backend and website, so the bot books into it directly. A booking from the bot and one an admin adds are checked against each other in the same database, with no keys, signed events or retries between two servers.
- **The admin screens** may still open at `management.courtal.ro`, served by the same website.
- **The calendar gets paths of its own** in `api/openapi.yaml`; the separate contract's `/api/v1/venues` paths would clash with Courtal's.
- **The work follows AGENTS.md:** the calendar's backend is agent A's, its screens agent B's.

**What this changes.** D30's "separate tool" and its contract (`api/venue-calendar/`, COURTAL-219), which now only keep their rules. COURTAL-225 and COURTAL-226 are replaced by the venue calendar's own epic.

## TASK D32 | Decide whether venue bookings survive the launch reset | team,decision | S | m5 | needs: D14, D31

**Question.** D14 resets the database at the public launch. Venues may already have real bookings in the calendar by then. Are they kept?

**Decision.** Yes (David Biris, 2026-12-16). The launch reset clears player data only and keeps the venue calendar's data: venues' admins, courts, opening hours and bookings. The reset is a script that names every table it clears, so nothing of the calendar's is cleared by accident.

**What this changes.** D14's launch reset.

# EPIC E0 | Project foundations | m0

Everything both agents need before feature work can start:

- One repository with a clear folder per agent.
- A backend and a website that build and run locally.
- An API contract both sides generate code from.
- Continuous integration.
- Clean reference data loaded from the build kit.

When this epic is done, agent A and agent B can work in parallel without touching each other's files, and any new feature starts by changing the API contract.

## STORY E0-S1 | Set up the monorepo and the agent rules | backend | S | m0 | needs:

**Why.** Two agents will work in the same GitHub repository at the same time. A clear layout and written rules stop them from editing the same files and keep their work consistent with the build kit.

**What to build.**
- Folders:
  - `api/` for the OpenAPI contract.
  - `backend/` for Spring Boot.
  - `web/` for Next.js.
  - `infra/` for Docker and deployment.
  - `kit/` for the build kit.
  - `docs/` for the plan and the decisions log.
- Copy `courtal-build-kit` into `kit/` unchanged, so the agents read the prototype, screenshots, research and seed data from the repository.
- A root `README.md` explaining the layout and how to start everything locally.
- A root `AGENTS.md` holding:
  - the kit's rules (copy, look and feel, accessibility, privacy);
  - folder ownership: agent A owns `api/`, `backend/` and `infra/`, agent B owns `web/`, and `kit/` changes need the team's approval;
  - the workflow: contract first, one branch and one PR per Jira story, branch names like `COURTAL-123-short-name`;
  - the definition of done.
- A `CLAUDE.md` that points to `AGENTS.md`, so it is not a second copy that drifts.
- `.editorconfig` and a `.gitignore` covering Java, Gradle, Node, Next.js and IDE files.
- `docs/implementation-plan.md` (the plan) and an empty `docs/decisions.md`.

**Done when.**
- The repository has the layout above on `main`.
- A new agent reading only `AGENTS.md` knows which folders it may change and how to name its branch.

## STORY E0-S2 | Fix the inconsistencies in the seed data | backend | S | m0 | needs: E0-S1

**Why.** The kit tells agents to load `data/seed.json` as it is and never retype it. The analysis found that some parts are misnamed or wrong, and an agent following the rules would ship those mistakes.

**What to change in `kit/data/seed.json`.**
- **Rename misleading keys:**
  - `MESSAGE_TEMPLATES` really holds sample match results, so it becomes `SAMPLE_MATCHES`.
  - `BOOKING_APPS` really holds the share-sheet apps, so it becomes `SHARE_APPS`.
  - Update every place in the kit that mentions the old names.
- **Add `INVITE_TEMPLATES`** with the Romanian and English invite text from section 4.7 of the spec, including the repeating-game variants ("în fiecare miercuri", "every other Wednesday") and the "Find one later" variant from the prototype.
- **Complete `POSITIONS`.** Add Romanian, singular and plural names to `player`, `right` and `left`, which are missing today.
- **Make `SEARCH_PRESETS` relative.**
  - "This weekend" is stored as days `[4,5]`, which is only Saturday and Sunday when today is a Tuesday.
  - Describe presets by meaning instead (for example "next Saturday and Sunday").
  - Or remove them, since the prototype never shows them on screen.
- **Use level ids in sample data.** Sample games say "Intermediate" instead of `int`. Badges get an `id` and a numeric `target`.

**Done when.**
- The file still parses.
- The spec and the agent rules point at the right keys.
- The team has approved the change, because `kit/` is shared.

## STORY E0-S3 | Fix the design documents and agent notes in the kit | web | S | m0 | needs: E0-S1

**Why.** The analysis found places where the kit contradicts itself. Agents read these files as the source of truth, so the contradictions must be resolved before screens are built.

**What to change.**
- **Brand book precedence.** In the agent rules, say that `docs/02-design-system.md` overrides the brand book on:
  - button and chip shape (never full pills);
  - punctuation (no middle dot, em dash or en dash);
  - exclamation marks;
  - court-booking screens (Courtal does not take bookings in this version).
- **Colours.** The prototype uses colours that are not in the token table:
  - two darker greens for status text, `#0E8A10` and `#0E7A10`;
  - several greys.

  Either add them as named tokens or mark them for removal. The greens are readable on white (about 4.5:1 and 5.5:1), so adding them is the simpler path.
- **Card radii.** The design system says 18 to 20 px. The prototype mostly uses 22 to 24 px, and the prototype wins on looks, so update the table.
- **Do-not-build list.** `renderVals()` computes several things the screens never show:
  - search presets;
  - "Play again" recents;
  - sport shortcuts on Home;
  - "Upcoming";
  - the map marker;
  - an instant Join that skips the organiser;
  - the `joined` start state.

  List them in the agent rules as "not in the design, do not build".
- **`GamesCalendar.dc.html`.** The rules say every other `.dc.html` file only opens `Main`. This one is actually an older standalone design with different sizes. Correct the note.

**Done when.**
- The kit has no contradictions left on these points.
- The team has approved the change.

## STORY E0-S4 | Create the Spring Boot backend skeleton | backend | M | m0 | needs: E0-S1

**Why.** Every backend story builds on the same base: project structure, configuration, database migrations, error format and test setup. Getting these right once saves rework in every feature.

**What to build.**
- **Project.** A Spring Boot 4 project (the 3.x line is out of open-source support) in `backend/` on Java 21 with Gradle (Kotlin DSL), package root `app.courtal`.
- **Profiles:**
  - `local` for docker-compose;
  - `test` for Testcontainers;
  - `prod` with all secrets from environment variables.
- **Database.** Spring Data JPA and Flyway, with a first empty migration. Postgres is the only database: no H2, even in tests.
- **Errors.** One error format for every endpoint, using problem+json (RFC 9457): a type, a short title, an HTTP status, and a list of field errors for validation problems.
- **Health.** A health endpoint (`/actuator/health`) for local checks and later for hosting.
- **Tests.** A base integration test class that starts Postgres with Testcontainers, plus one example test.
- **Code style.** A formatter (Spotless with Google Java Format or Palantir) that runs in the build.

**Done when.**
- `./gradlew build` passes on a clean machine with Docker running.
- The app starts against the local database.
- A request to an unknown endpoint returns the problem+json format.

## STORY E0-S5 | Set up the local development environment | backend | S | m0 | needs: E0-S1

**Why.** Both agents and any developer should be able to run the whole system with one command, with the same services production will use.

**What to build.** An `infra/docker-compose.yml` with:
- **PostgreSQL 16**, with a named volume so data survives restarts.
- **An S3-compatible store** for bug report screenshots and later venue photos. RustFS, because MinIO no longer publishes community Docker images.
- **Mailpit**, which catches every email the backend sends and shows it in a web page, so password reset and notifications can be tested without a real provider.

It also needs:
- An `.env.example` with every variable the backend and website need, and no real secrets.
- Short instructions in the root README: start the services, run the backend, run the website.

**Done when.**
- On a clean machine, one command starts the services.
- The backend connects to them.
- An email sent by the backend appears in Mailpit.

## STORY E0-S6 | Set up the API contract and code generation | backend | M | m0 | needs: E0-S4

**Why.** The website now, and the Android and iOS apps later, all talk to the same backend. A single written contract (OpenAPI) means:
- the backend and every client generate their code from the same file;
- the website can start building screens before an endpoint exists.

**What to build.**
- **`api/openapi.yaml`** (OpenAPI 3.1) with the conventions every endpoint follows:
  - UUID ids;
  - timestamps in UTC (ISO 8601), with `Europe/Bucharest` used for display and for "today";
  - cursor-based paging;
  - the problem+json error schema from E0-S4;
  - two auth schemes, an httpOnly cookie for the website and a bearer token for mobile apps.
- **`api/CONVENTIONS.md`**, a short human-readable version of those rules, with naming examples.
- **Server code.** Spring interfaces and models generated from the contract during the Gradle build (openapi-generator), so the backend cannot drift from the contract.
- **Mock server.** A script that starts a Prism mock from the contract, so agent B can build screens against realistic responses.
- **Example.** The health or "version" endpoint as the first real operation, to prove the setup end to end.

**Done when.**
- Changing the contract and rebuilding updates the generated backend code.
- The mock server answers the example endpoint.
- The conventions file exists and is linked from `AGENTS.md`.

## STORY E0-S7 | Create the Next.js website skeleton | web | M | m0 | needs: E0-S1, E0-S6

**Why.** The website is the first and most important frontend. Its base setup decides how fast and safely every later screen is built.

**What to build.**
- **Project.** A Next.js project in `web/` (App Router) with TypeScript in strict mode, ESLint and Prettier.
- **API client.** Generated from `api/openapi.yaml` (openapi-typescript and openapi-fetch). Regenerated by one script, and checked in CI so it never goes stale.
- **Config.** Environment-based config for the API base URL, with a switch to point at the Prism mock.
- **Tests:**
  - Vitest for unit tests.
  - Playwright for end-to-end tests, with one project per phone size in `AGENTS.md` (section 7) and one for desktop:
    - iPhone sizes run in WebKit and Android sizes in Chromium. Use Playwright's device profiles where one exists, so the height is the area left under the browser's bars, not the whole screen.
    - A separate `kit` project at exactly 390 x 844, the size of the kit's screenshots, is used only to compare screens with `kit/screenshots/`.
    - A shared layout check that every test can call: nothing scrolls sideways, nothing is hidden under a fixed bar, and tap targets are at least 44 px.
- **Placeholder.** A page proving the generated client can call the example endpoint.

**Done when.**
- `npm run build`, `npm run lint`, `npm run typecheck` and `npm test` all pass.
- The page loads with both the real backend and the mock.
- The placeholder page's Playwright test and layout check pass at every phone size and on desktop.

## STORY E0-S8 | Set up continuous integration on GitHub | backend | S | m0 | needs: E0-S4, E0-S7

**Why.** With two agents opening pull requests in parallel, automatic checks are the only way to know a change did not break the other side.

**What to build.** GitHub Actions workflows that run on every pull request:
- **Backend:** build, unit tests and integration tests with Testcontainers.
- **Website:** lint, typecheck, unit tests, production build, and the Playwright tests at every phone size and on desktop.
- **Contract:**
  - the OpenAPI file is valid;
  - the generated backend and website code is up to date with it (fails if someone changed the contract but did not regenerate).
- Each job runs only when its folder changed, to keep runs fast.

Branch protection on `main`: pull requests only, all checks green, at least one approval from a person.

**Done when.**
- A pull request that breaks a test shows a red check and cannot be merged.
- A clean pull request shows green checks.

## STORY E0-S9 | Propose the desktop layout of the website | web | M | m0 | needs: E0-S7

**Why.** The kit only designs the phone screens, but the website must also work on laptops and desktops. Building every screen twice, or guessing, would be expensive. A short visual proposal lets the team decide once (decision D1).

**What to make.** Mock-ups at 1280 px wide, in the kit's visual style (colours, Outfit, radii, glass), for:
- Home.
- The Organise a game sheet.
- The Games tab with a game sheet open.
- The public invite page.

**Direction (decided in D1).**
- The app sits in a centred column.
- The floating tab bar becomes a side rail on the left.
- Sheets open as side panels or centred dialogs, with Escape and a backdrop click to close (there is no swipe on desktop).

The mock-ups work out the details in this direction:
- the column width;
- which sheets become side panels and which dialogs;
- how the map backgrounds behave.

They can be static pages in the website or images, whichever is faster.

**Done when.**
- The team has approved the mock-ups.
- Any detail they settle is added to D1 in `docs/decisions.md`.

## STORY E0-S10 | Load the reference data from the build kit | backend | S | m0 | needs: E0-S2, E0-S4

**Why.** Sports, formats, positions, levels, cities, venues and badges are fixed data that every feature uses. The kit's rule is to load them from `seed.json`, not to retype them.

**What to build.**
- **Reference tables:**
  - `sports`;
  - `formats` (with the number of players per position);
  - `positions` (English and Romanian names, singular and plural);
  - `levels`;
  - `cities`;
  - `venues`;
  - `badges`.
- **Loader.** A loader that reads `kit/data/seed.json` (after the fixes in E0-S2) and inserts or updates these tables.
  - Running it twice changes nothing.
  - Running it after the seed changes updates only what changed.
- **Leave out sample data.** Sample games, feed and history are not loaded into reference tables. They may be loaded into a separate demo dataset for the `local` profile only.
- **Tests.** Check that the counts match the seed and that every format's positions add up to its total (for example Football 6v6 is 12 players).

**Done when.**
- A fresh local database has all reference data after the backend starts.
- The test above passes.

## STORY E0-S11 | Write the agent assignment file | backend | S | m0 | needs:

**Why.** Two agents work in this repository, and the board alone does not say which one should take an issue next. One file that lists every issue with its owner removes the guesswork and keeps the split traceable.

**What to build.** `docs/agent-assignments.md`:
- **Who the agents are:**
  - **Agent A** is the backend: `api/`, `backend/` and `infra/`. Issues labelled `backend`.
  - **Agent B** is the website: `web/`. Issues labelled `web`.
  - **The team** owns decisions and data collection: issues labelled `team` or `decision`.
  - Who runs each agent and who is the Jira assignee.
- **How an agent picks its next issue:** the first issue in the file that belongs to it, is not done, and has no unfinished blocker.
- **How an agent starts and finishes an issue:** assign, In Progress, branch, pull request, then Done after the merge.
- **Every issue, in board order and grouped by milestone,** with its Jira key, plan id, title, owner and blockers. The list is generated from Jira so it matches the board.

`AGENTS.md` points to the file.

**Done when.**
- The file lists every story and decision task with exactly one owner.
- `AGENTS.md` links to it.
- A person has merged it.

## STORY E0-S12 | Assign every open issue to the person who implements it | backend | S | m0 | needs: E0-S11

**Why.** Each agent is run by a person, and the board should show who is doing what. Today most issues have no assignee, so an issue's owner only shows in its labels.

**What to build.**
- **Assign every issue that is not Done in Jira:**
  - issues labelled `backend` (agent A) to David Biris;
  - issues labelled `web` (agent B) to Marius Constantin MOLDOVAN;
  - team and decision issues stay unassigned until the team picks someone.
- **An `assign` command in `docs/backlog/create_jira_issues.py`** that does this again for new issues.
- **`docs/agent-assignments.md`:**
  - names both people in "Who is who";
  - shows each issue's assignee.
- **`AGENTS.md`:** says that issues come already assigned.

**Done when.**
- Every open backend issue is assigned to David Biris and every open web issue to Marius Constantin MOLDOVAN.
- The assignment file shows the assignees.
- A person has merged it.

## STORY E0-S13 | Test the website at real phone sizes, not only the kit's | backend | S | m0 | needs: E0-S11

**Why.** The website was going to be tested at one phone size, 390 x 844, because that is the size of the kit's screenshots. It is a real iPhone size, but many phones in Cluj are narrower (Android phones are often 360 px wide), shorter (iPhone SE) or larger. On a real phone the browser bars, the notch and the keyboard also take space. Testing at one size would let layout bugs through to most users.

**What to change.**
- **`AGENTS.md`:**
  - defines the set of phone sizes the website is tested at;
  - explains that 390 x 844 is only for comparing screens with the kit;
  - adds checks on real phones before the public beta.
- **Stories:**
  - E0-S7 (website skeleton) sets up Playwright with those sizes;
  - E0-S8 (CI) runs the phone tests;
  - every story that says "matches the screenshots at 390 x 844" also has to work at the other sizes;
  - E11-S7 (quality pass) lists the real phones to check.
- **`docs/implementation-plan.md`:** says the same.

**Done when.**
- The stories in Jira and in `docs/backlog` say the same.
- `AGENTS.md` lists the sizes and the real-phone check.
- A person has merged it.

## STORY E0-S14 | Update the stories to match decisions D1 to D4 | backend | S | m0 | needs: D1, D2, D3, D4

**Why.** The team decided D1 to D4 on 2026-12-08. Several stories still describe the old proposals, such as name-only guests on the invite page and the "About you" step at sign-up. The agents follow the story text, so it has to say the same as the decisions.

**What to change** in Jira and in `docs/backlog`:
- **D1, desktop layout:** the stories for the desktop mock-ups, the sheet component and the app shell.
- **D2, invite link:**
  - the contract, game tables and creation rules;
  - the organise form and the share sheet;
  - the public invite API and page;
  - join requests and the organiser sheet.
- **D3, sign-up:**
  - the accounts contract, user tables and profile API;
  - the sign-up screens;
  - matching, player profiles and the Profile tab.
- **D4, languages:**
  - translations in the app shell;
  - the user's language for emails and notifications;
  - the language rule in `AGENTS.md` section 4.

**Done when.**
- Every affected story says the same as `docs/decisions.md`.
- A person has merged the pull request.

## STORY E0-S15 | Record how email sign-up gets a name | backend | S | m0 | needs: E0-S14

**Why.** Decision D3 left one point open: where the first name comes from when someone signs up with email and password. The team settled it on 2026-12-08.

**What to change** in Jira, `docs/backlog`, `docs/decisions.md` and `docs/implementation-plan.md`:
- **D3:** with email sign-up, the name is the part of the email before "@". Anyone can change their name at any time.
- **Stories:**
  - E2-S3 and E2-S8: sign-up sets the name this way;
  - E2-S7: the name can be updated;
  - E8-S3: Profile lets people change their name.

**Done when.**
- The stories, D3 and `docs/decisions.md` say the same.
- A person has merged the pull request.

## STORY E0-S16 | Add the Romanian text to the seed data | backend | S | m1 | needs: E0-S10

**Why.** Decision D4 puts every feature in Romanian and English. The seed in `kit/data/seed.json` has Romanian only for invite messages, weekdays, levels and positions in invites. Sport names, labels, cities, badge titles and the venues' booking line are English only. The team approved changing the kit for this (2026-12-08).

**What to change.**
- **`kit/data/seed.json`:** a Romanian value next to every English text that the app shows:
  - sports and format labels;
  - position, level and time-window labels;
  - cities and short weekday names;
  - the venues' booking line;
  - badge titles;
  - the search presets.
- **`kit/data/README.md`:** documents the new keys.
- **The backend:** stores the new values with the reference data (a new migration, and the loader).

**Done when.**
- Every user-facing English text in the seed's reference data has a Romanian value.
- The backend loads it, and the tests check it.
- A person has merged the pull request; a Romanian speaker on the team reviews the text.

# EPIC E1 | Website design system | m1

The building blocks every website screen uses, matching `kit/docs/02-design-system.md` and the prototype pixel for pixel at phone size:

- design tokens and the Outfit font;
- form controls;
- the iOS-style sheet;
- toasts and confirm dialogs;
- the floating tab bar;
- game and venue cards;
- the app shell with routing.

Getting these right once means every feature screen after this is mostly assembly. Each component is checked side by side with `kit/screenshots/`.

## STORY E1-S1 | Add design tokens and the Outfit font to the website | web | S | m0 | needs: E0-S7

**Why.** Every colour, radius, shadow and animation in Courtal comes from a small set of tokens. If they exist in one place, screens stay consistent and the brand can be adjusted later in a single file.

**What to build.**
- **CSS variables** for every token in `kit/docs/02-design-system.md`:
  - the colours (abyss, green, fresh, paper, white, ink-2, danger), plus the tokens added in E0-S3;
  - the line and fill opacities;
  - the radii (buttons 14, chips 12, cards, sheets 38, tab bar 32);
  - the four elevation shadows;
  - light glass and sheet glass;
  - the motion curves (sheet .45s, switch knob .22s).
- **Font.** Outfit in weights 400, 500, 600 and 700, served by the website itself through `next/font`. Pages then load without waiting on Google and work offline.
- **Type scale.** A small set of text styles taken from the design system table (hero headline, screen title, card title, section title, field label, body, secondary, caption, micro label).
- **Light only.** Light mode only (`color-scheme: light`), as the kit requires.
- **Reduced motion.** When the user has Reduce Motion turned on, animations are shortened or removed.

**Done when.**
- A test page shows every token and text style.
- Sun yellow is not available as a UI token, because it is for marketing only.

## STORY E1-S2 | Build the form controls | web | M | m1 | needs: E1-S1

**Why.** Organise a game, Find a match, sign-up and the bug report all use the same controls. Building them once keeps behaviour and accessibility consistent.

**What to build**, each matching the prototype and the design system:
- **Buttons.**
  - Primary green (Abyss text, never white), dark Abyss, secondary Fresh, and small in-row buttons (Accept, Remove, Paid) with a 10 px radius.
  - 56 px high, or 48 to 52 px inside cards.
  - Disabled at 40% opacity with no shadow.
- **Chips:**
  - Light: white with a hairline when off, Abyss with green text when on.
  - Dark (on Abyss backgrounds): translucent white when off, green with Abyss text when on.
- **Segmented control:** grey track, with the selected segment white with a shadow.
- **Switch:** 52 x 32, green when on, grey when off, knob animation from the design system.
- **Checkbox row:** a 24 px rounded square, green with an Abyss check when on ("Open these spots").
- **Radio row:** a full-width row with a label, "{n} open" and a round radio on the right ("Pick your position").
- **Day button:** a 42 px circle showing the weekday letter and date.
- **Time tile:** a 64 px card, Fresh with a 1.5 px Abyss ring when selected.
- **Text input and multi-line text area**, in the input style used in the prototype.

**Accessibility.**
- Every control works with the keyboard and announces its state (pressed, checked, selected) to screen readers.
- Tap targets are at least 44 px, even when the visible shape is smaller.

**Done when.**
- All controls appear on the component gallery page (E1-S6) next to the matching parts of the kit's screenshots.
- They pass an automated accessibility check (axe).

## STORY E1-S3 | Build the iOS-style sheet | web | L | m1 | needs: E1-S1

**Why.** Almost everything in Courtal opens as a sheet: Organise, Find a match, the game, the chat, the venue, sign-up and the bug report. It is the most important component and the hardest to get right on the web.

**What to build.**
- **Look.**
  - Slides up from the bottom, inset 8 px from the screen edges, radius 38.
  - Sheet glass background and a dimmed backdrop (`rgba(0,0,0,.28)`).
  - Each sheet has its own height (from 62% to 95% of the screen, as in the prototype).
- **Closing.**
  - A grabber at the top. Swipe down to close on touch screens, with the sheet following the finger and snapping back if the swipe is too short.
  - Tapping the backdrop or pressing Escape also closes it.
  - There are no back or close buttons inside sheets (kit rule).
- **Stacking.** When one sheet opens from another (a player profile from a game, a chat from the inbox, the bug report from any sheet), closing it returns to the previous sheet, not to the page.
- **Addressable.** Each open sheet is reflected in the URL, so:
  - reloading the page keeps the sheet open;
  - a sheet can be linked to directly;
  - the browser back button closes it.
- **Accessibility.**
  - Focus moves into the sheet when it opens and returns to the button that opened it when it closes.
  - Focus stays inside while it is open, and the sheet has a proper dialog role and title.
- **Motion.** The animation uses the design system curve, and is replaced by a simple fade when Reduce Motion is on.
- **Desktop (decision D1).**
  - On wide screens a sheet opens as a side panel or a centred dialog instead of sliding up, as in the E0-S9 mock-ups.
  - It closes with Escape or a click on the backdrop.
  - Stacking, URLs and focus work as on phones.

**Done when.**
- A demo sheet, and a sheet opened from it, behave as above on an iPhone, on an Android phone and with a mouse.
- On desktop the same sheets open as side panels or dialogs.
- The Playwright tests cover swipe, backdrop, Escape, stacking and back button.

## STORY E1-S4 | Build toasts, confirm dialogs, the tab bar and header pills | web | M | m1 | needs: E1-S1

**Why.** These are the pieces of "chrome" that frame every screen and give feedback after actions.

**What to build.**
- **Toast.**
  - Short confirmations at the top of the screen ("Game created. Your group chat is ready.").
  - Abyss at 82% with blur and white text, disappearing after about 2 seconds.
  - Announced to screen readers.
- **Confirm dialog.**
  - iOS alert style, used before destructive actions (cancel game, remove player, leave game, cancel request).
  - Title, one line of body text, a neutral button ("Keep it", "Stay") and the action in danger red.
- **Tab bar.**
  - A floating glass bar with Home, Courts, Games and Profile.
  - 64 px high, 18 px from the sides, 22 px from the bottom, radius 32.
  - Clear active state, and labels on every icon.
- **Header pills.** The glass pills used at the top of Home (city pill with the Courtal symbol, chat button with an unread badge, profile button with the user's initial).
- **Bug report pill slot.** A place in the top right corner where the "Something not working?" pill (E10-S8) appears on every in-app screen, above open sheets. On real phones it sits below the status bar.

**Done when.**
- All pieces appear on the component gallery page and match the screenshots.
- The dialog is reachable and usable with the keyboard alone.

## STORY E1-S5 | Build the game card, venue card and avatars | web | M | m1 | needs: E1-S2

**Why.** Game cards appear on Home, in the Games tab, in results and in the profile. A single card component with all its states keeps them identical everywhere.

**What to build.**
- **Game card:**
  - court image on the left (one image per sport, from `kit/assets/images/`);
  - title and venue;
  - date tile with the weekday (10 px uppercase), day number and time;
  - spot dots (8 px, filled green for taken spots, outlined for free ones);
  - level;
  - an action area on the right with the states Join, Pending and You're in.
- **"Organised by you" card variant,** showing the number of join requests.
- **Venue card,** with an image, the name, the sports offered and a booking badge (Book online, Online and phone, Phone only).
- **Initial avatar** in the sizes used in the prototype. Colours:
  - Fresh for other players;
  - Abyss with a green letter for "you";
  - green for the organiser.
- **Overlapping avatar row** for small groups.

**Done when.**
- Every state is on the component gallery page and matches the screenshots of Home, Games and Courts.
- The whole card is one link or button with a clear accessible name, for example "Football 6v6 at Făget Sport Arena, Wednesday 2 December, 20:30".

## STORY E1-S6 | Build the app shell, routing and the component gallery | web | M | m1 | needs: E1-S4, D4

**Why.** The shell ties the components into a real app:
- the four tabs as pages;
- sheets on top of them;
- layouts for phone and desktop;
- translation support.

**What to build.**
- **Routes** for Home, Courts, Games and Profile, with the tab bar. Sheets open on top of the current tab using the sheet component's URL handling.
- **Signed-in check.** Pages behind sign-in send signed-out visitors to Welcome, then return them afterwards (finished in E2-S9). Public pages (Welcome, sign-up, the invite page) need no account.
- **Breakpoints.** Phone first. On desktop (decision D1):
  - the app sits in a centred column;
  - the tab bar becomes a side rail on the left, as in the E0-S9 mock-ups.
- **Romanian and English (decision D4).** Every feature is in both languages from launch.
  - All user-facing text goes through translation files (next-intl or similar). Nothing is hard-coded in components.
  - **Language choice:** Romanian when the browser language is Romanian, otherwise English. The server reads it from the `Accept-Language` header, so the first page already shows in the right language.
  - **Who writes the text:** the prototype's wording is the English text. Each screen story ships its Romanian text too, and a Romanian speaker on the team reviews it in the pull request.
- **Map background.** The light Cluj map behind the top of Home, and the dark one on Welcome (`kit/assets/images/cluj-light.svg` and `cluj-dark.svg`).
- **Component gallery.** A page available only in development that shows every component in every state, used to compare against `kit/screenshots/`.

**Done when.**
- You can move between the four tabs, open and close a demo sheet on each, and reload without losing your place.
- The gallery page lists every component built so far.
- A page shows in Romanian in a browser set to Romanian, and in English otherwise.
- The desktop layout shows the centred column and the side rail.
