# Proposed backlog stories from phase 1

One list for the team to approve in one sitting. Written on 15 December 2026 from the phase 1 research. Nothing here is in Jira yet.

## How to read this

- **Inputs.** The sport persona files (`personas-tennis.md`, `personas-padel.md`, `personas-football.md`, `personas-basketball.md`), the volleyball example (`persona-volleyball.md`, `research-volleyball-organising.md`, `research-volleyball-levels.md`), the gap list (`gaps-playtomic.md`) and the D12 stories (`stories-d12.md`). All are in the phase 1 scratch folder. Checked against `docs/decisions.md` as merged on `main` on 15 December 2026 (D1 to D28, with D15, D16 and the P1 and P2 part of D12 still open), `docs/backlog/*.md`, `docs/agent-assignments.md`, `docs/level-survey.md` and `api/openapi.yaml`.
- **Format.** The stories use the format of `docs/backlog/*.md`, with two extra lines: **Source** (which file and finding) and **Priority**. Epic headings are short "### Epic:" lines, not `# EPIC` lines.
- **Ids.** The D12 stories keep their ids (P12-S1 to P12-S13) and their text; only the Source and Priority lines are added. New stories are P13-S1 to P13-S63; P13-S29 and P13-S61 were removed in review and their numbers are not reused. Team decisions that some stories wait for are P13-Q1 to P13-Q25, in "Decisions the team must take first".
- **Done when, for every story.** Each story's "Done when" lists only what is particular to it. AGENTS.md section 7 always applies on top:
  - backend: unit tests and integration tests against PostgreSQL (Testcontainers), CI green, and no response that shows another player's email, phone, last name or coordinates;
  - web: Playwright at every size in AGENTS.md section 7 (360 x 800 to 1440 x 900), one run at 200% text zoom, nothing overflowing or hidden under the bars or the keyboard, tap targets of at least 44 px, labels on icon-only buttons, keyboard use and Reduce Motion;
  - copy in Romanian and English (D4), with no middle dots, em or en dashes or exclamation marks, and the Romanian reviewed by a Romanian speaker on the team;
  - a screen the prototype does not have (groups, Report, the notification list, the Account sheet, the help page) gets screenshots in its pull request and the team's approval of the layout, since there is nothing in `kit/screenshots/` to compare with.
- **Merging (D27).** Agents may merge their own pull requests once every check passes. Contract pull requests still wait for agent B's review, which is why every contract story keeps "Agent B has reviewed the pull request".
- **Order.** By priority (must for beta, should, later), then by epic. In each epic the contract story comes first (AGENTS.md section 5).
- **Owners.** backend is agent A, web is agent B (or an agent David runs, D28), team is people.
- **Milestones.** New must-for-beta stories about security and notifications are m4, because production is already live (D14) and every merge deploys. Everything else is m5.
- **Left out on purpose.** Anything that would contradict a decision: no money moves through Courtal (D9), public games always have a day and time (D22), no Google data is stored (D5, D25), one level per sport (D24) and D7's match rules stay as they are. Ideas that need one of these changed are only in the decisions list.
- **The research files must be in the repository first.** The Source lines, and the Done when of the survey stories (P13-S16 to P13-S20), point at files that are only in the phase 1 scratch folder today: the four persona files, `gaps-playtomic.md`, `stories-d12.md`, the volleyball research and the `simulate_*.py` scripts. The pull request that adds these stories to `docs/backlog/` also adds those files, for example under `docs/research/phase1/`, and the paths in the Source lines are updated to match. Without that, an agent cannot check a source or re-run a simulation.
- **Confidence.** No Cluj tennis, padel, football or basketball player or organiser has been interviewed. The volleyball work rests on one interview. The simulations' "true" levels are assumptions. P13-S50 (interviews) and P13-S21 (checking survey levels against real players) are there to test this before the larger stories are built.

## Summary

| Priority | Stories | backend | web | team |
|---|---|---|---|---|
| Must for beta | 25 (13 from D12, 12 new) | 13 | 12 | 0 |
| Should | 41 | 16 | 14 | 11 |
| Later | 8 | 5 | 3 | 0 |
| **Total** | **74** | **34** | **29** | **11** |

## 1. Cross-sport findings

### What holds in every sport: the level survey

The survey was run against ten invented players per sport, with the real scoring in `docs/level-survey.py`. Tennis: 3 of 10 within 0.3. Padel: 3 of 10. Football: 5 of 10. Basketball: 5 of 10. Most misses are too high, and every miss in padel is. The same causes come back in every sport, including the volleyball research:

1. **Nothing asks when.** A player who stopped years ago answers years, coaching and competition from their past. This is the largest single error in football (+1.5, a former Liga 4 player) and shows in every sport (tennis F and A, padel G, basketball A and I, volleyball gap 6). Fix: "When did you last play every week for a few months?"
2. **Another sport counts as this one.** The coaching and years questions do not name the sport, so handball years count for football (+0.8), volleyball years for basketball, tennis and squash years for padel (+1.8 for a tennis player new to padel), and padel volleys for tennis net play. Padel's years question even says "padel or another racket sport". Fix: name the sport, and ask other sports as unscored context.
3. **No anchor to a normal game.** Over-confident players pick the top skill answers: football +1.9, padel +1.7, basketball +1.4, tennis +1.0. Fix, the same in every sport: "Think of a normal game against players at your level. If you are between two answers, pick the lower one." Then describe answers by what happens most of the time, not by a best shot or by knowing the names of plays.
4. **"Beginner, Intermediate, Advanced" invites over-rating** and repeats the skill questions. Each sport's file proposes replacing it, or at least putting one line of behaviour under each answer.
5. **"Kind of matches" mixes now and the past,** and does not use Romanian terms (legitimat, Liga 4 and 5, Sportya, school and university teams). Fix: "highest level you ever played", separate from "what you play now", with junior and senior apart.
6. **A floor for active beginners.** Weekly play and "only with friends" put anyone near 2.0 whatever their skill (tennis lessons-only H, padel C, football H, basketball C). Tennis adds a lessons-only check.
7. **Where you play matters and is never asked.** Tennis singles or doubles, padel side, football keeper, basketball role, volleyball format and role. Every file proposes asking it without scoring it, and saving it as the preferred position the profile already shows (which today can never be set, gap 7).
8. **The survey's shape has to change for this.** Today it is 8 scored questions per sport, every one answered (`LevelSurveys.java`). The fixes need unscored context questions, follow-up questions shown after one answer (the keeper question, the doubles question), and in some sports more than 8 questions.
9. **Wording cannot fix everything.** Some self-reports (padel D and G, football B) are only corrected by what other players see after games, which is COURTAL-126.

### What holds in every sport: organising

1. **Late dropouts are the first pain everywhere,** and the organiser is not even told today when someone leaves: `GameNotifications` listens to no leave, join or removal event, while the website's Leave dialog says the organiser gets a message (gap 2, padel finding 1).
2. **A pool larger than the game.** Tennis doubles 8 to 10 for 4 spots, padel 6 to 8 for 4, football 20 to 30 for 12, basketball 40 to 60 for 15, volleyball about 600 for 12. D12's group, sign-up rule and waves (P12) cover this for every sport.
3. **A time after which cancelling is late.** Racket sports expect about 24 hours, team sports a few hours, the volleyball organiser Saturday 22:00. P12 has it for group games only; ad hoc games outside a group have none.
4. **Who pays when someone leaves late.** Raised in all five sports. Today the share is the price divided by the filled spots (E10-S3), so the others pay more. Keeping the late leaver in the split moves no money (D9) but changes the spec's rule, so it is a decision (P13-Q6).
5. **Vetting a stranger.** Organisers want the level, whether it is "Unleveled", and how many games the person has played before saying yes. The request already carries level and games played; the website does not show them all.
6. **A minimum to play** (football, basketball, volleyball research): the organiser wants to know by the deadline whether to play or cancel.
7. **The game's house rules** (no slide tackles, to 11, winners stay, shirt colours, mixed) have nowhere to go except the chat.
8. **Wide game ranges.** D24's Intermediate spans 2 to 5. In a two-player tennis game or a four-player padel game, players want to see how strong the others are. Showing the span of levels already in, and ordering results by closeness, does not change who matches.
9. **Safety and trust before strangers meet.** No email confirmation, a Google merge that can be abused, no report or block, no privacy pages (gaps 1, 4, 5). These hit every sport equally.

### What differs by sport

| Sport | What is particular | Where it lands |
|---|---|---|
| Tennis | Singles and doubles are different games, and other systems keep two levels. Scores are objective. Most courts are clay; in winter only covered courts work. Sportya already runs Romanian rankings. | Format question unscored (P13-S16); one level or two is P13-Q11; scores are P13-Q19; venue surface and covered courts (P13-S51) |
| Padel | Players compare any number with their Playtomic level, and Courtal's padel answers sit about half a level to a level higher. Left and right sides. Booking happens on Playtomic. Social Americano nights for 8 to 16. Women's and mixed games are common. | P13-Q10; side as preferred position (P13-S17, P13-S30); Americano is P13-Q16; gender is P13-Q14 |
| Football | Keepers are scarce, and goalkeeping is a different skill. Pitches run on subscriptions. Free city pitches need ID and allow one booking a week. Games last about an hour. | Keeper question (P13-S18), keeper notifications are P13-Q13; booking rules in venue notes (P13-S51) |
| Basketball | Runs sign up more players than the court holds, with winners staying on. "Play with positions" is on by default for 5v5, which pickup does not use. Outdoor 3x3 happens at unnamed park hoops. Defence is missing from the survey. | Extra spots and positions default are P13-Q16; park hoops are P13-Q21; defence question (P13-S19) |
| Volleyball | The rotation priority list, setters as the scarce position, indoor, beach and 4v4 as different games, net height in mixed games, hall conditions. | D12 (P12 stories); format and role questions (P13-S20); setter notifications are P13-Q13, like keepers; one level or two is P13-Q11; hall indoor or outdoor in P13-S51 |

### Already covered, so no new story

- **A group bigger than the game, rotation, first come, regulars first, waves, attendance with payments:** P12-S1 to P12-S13, for every sport.
- **Adding a stranger who played once to a group** (football finding 7): P12-S2 adds people from "people you played with", which includes them.
- **A game for later today at a free court** (basketball finding 9): Organise allows it, and E6-S2 (COURTAL-82, Done) runs matching when an open game is created and already tests "a new game matching an existing request". The proposed test story P13-S29 was removed in review as a duplicate.
- **Booking on Playtomic and organising on Courtal** (padel finding 12): the venue sheet already links to the club's page.
- **Joining together with a friend** (basketball finding 12): two requests work today; the quality pass (E11-S7) should check it is easy.

### Notes on the D12 stories from the sport research

These are suggestions for the team. The P12 stories below are unchanged.
- P12-S4 and P12-S5 could add test cases from other sports: a tennis doubles group of 8 for 4 spots, a padel group with sides as positions, and a basketball group with positions off.
- P12-S6's waves already fit tennis, padel, football and basketball. The minimum to play and a reminder before sign-up closes are added as P13-S24 and P13-S27 instead of changing P12.
- A late-cancel time for games outside a group is P13-S23 and P13-S26. It uses the same `late_cancel` attendance value as P12-S3.

## 2. Decisions the team must take first

One line each. Stories that wait for one say so in "needs".

- **P13-Q1 (accounts, security):** when someone signs in with Google to an account whose email was never confirmed, refuse with a message, or link and then remove the password and end every other session?
- **P13-Q2 (safety):** what blocking does (for example: their requests to my games are declined without notice, and we never see each other's open games or match each other), and what suspending an account does to the games it organises.
- **P13-Q3 (privacy, D15):** who sees a profile photo, for example only people in the same game and an organiser looking at a request.
- **P13-Q4 (design):** where the notification list opens from, since the prototype's header has only the chat icon.
- **P13-Q5 (notifications):** when reminders go out: before a game (the evening before, or a few hours before), and before a group's sign-up closes.
- **P13-Q6 (money, spec):** may the organiser keep a player who left after the late time in the cost split? It changes the spec's "price divided by filled spots" (E10-S3), not D9, since Courtal still only sends a request. Also the wording of that request.
- **P13-Q7 (privacy, D11, D15):** may anyone other than the group's organiser ever see late cancellations and attendance (F8 is not decided)? Every story here keeps them to the organiser and the player themselves.
- **P13-Q8 (moderation, privacy):** may organisers add a short free-text note to a game, given moderation and the rule that no contact details appear anywhere?
- **P13-Q9 (survey):** may a sport's survey have more than 8 questions, unscored context questions and follow-up questions? Do "when did you last play every week" and "highest level ever" apply to every sport? Does another sport's experience ever count (padel counts other racket sports today)?
- **P13-Q10 (survey, padel):** should padel get its own answer values so its levels sit near Playtomic's, and may the survey ask for a level from another app or name Playtomic on screen?
- **P13-Q11 (changes D24):** is a tennis level for singles, doubles or both, and a volleyball level for indoor, beach or both? D24 gives one level per sport.
- **P13-Q12 (changes D24 or D7):** should two-player and four-player games have narrower ranges, or should matching look at the levels of the players already in?
- **P13-Q13 (changes D7, D24):** may an open spot for a scarce position (a football keeper, a volleyball setter) notify players whose preferred position it is, and is a keeper's football level about goalkeeping?
- **P13-Q14 (privacy, D15):** does Courtal collect gender, so that women's and mixed games are possible?
- **P13-Q15 (privacy, D15):** does Courtal have a minimum age? Club juniors will take the survey.
- **P13-Q16 (kit approval):** seed format changes: basketball games with more players than the court holds and a 4v4 half court; a padel Americano for 8 to 16 without positions; football "we rotate in goal"; basketball 5v5 with positions off by default, against the prototype.
- **P13-Q17 (extends D7):** may two open match requests that fit each other be matched, for example with "Organise it with {name}"?
- **P13-Q18 (beyond D12):** a plain waiting list for full games that are not in a group?
- **P13-Q19 (COURTAL-126):** should tennis and padel results, confirmed by both sides, move levels, and should some games never move them? The answer goes into COURTAL-126's description when the team designs it, with the known problem that people avoid entering scores they lost (personas-tennis.md finding 9, personas-padel.md 9, gaps-playtomic.md gap 24). No separate story.
- **P13-Q20:** "Ask to join with a partner" for doubles, one request for two spots?
- **P13-Q21 (changes D5):** should unnamed public courts, such as park hoops, be listed?
- **P13-Q22 (privacy, D15):** for the beta, is a copy of a person's data by email request, answered by hand, enough?
- **P13-Q23 (scope):** are tournaments, ladders and box leagues, or coaches filling group sessions, ever in Courtal's scope?
- **P13-Q24 (privacy):** may a player share a link to a game's open positions with a friend, still with the organiser's approval?
- **P13-Q25 (D8 and D12):** confirm that a repeating game linked to a group uses sign-up instead of D8's roster carry-over, and that sign-up never opens before the game is created (P12-S1, P12-S4).

## 3. Stories

## Must for beta

### Epic: Groups and fair sign-up (D12)

Copied unchanged from stories-d12.md, with Source and Priority lines added. The epic line `# EPIC E13 | Groups and fair sign-up (D12) | m5` is kept here as text.

Decision D12 puts the volleyball organiser's P0 features into the beta:
- F1, a permanent group;
- F2, a priority list by rotation;
- F3, sign-up with deadlines;
- F4, replacements in waves;
- F5, attendance and payments in one list.

Sources: `kit/docs/research/features-interviu-mircea-volei.md` (one interview, 4 December 2026), the organiser persona and the desk research on how recreational groups organise (Meetup group rules, league pages, app help pages; 15 December 2026).

What the research adds to the interview:
- **Who plays is a setting, not one hard-coded rule.** The interviewed organiser alternates priority between two subgroups each week. No published group does that; most give priority by sign-up order, by reliability (strike counts for late cancellations and no-shows) or by the host's choice. So the rotation is one option among several.
- **Deadlines are settings.** He closes sign-up on Saturday 20:00 and counts cancellations after Saturday 22:00 as late; other groups use 1 to 6 hours before, or noon on the day.
- **Waitlists fill spots automatically** in the apps groups use (OpenSports, BenchApp, Luma), in steps, with a time to answer.

Rules for the whole epic:
- **Every sport.** Groups, sign-up, the rule for who plays, waves and attendance work for every sport and format. Nothing here is volleyball-only.
- **Groups are private.** A group never appears in any public list. Only its members see it, and other members see first names, initials and levels only, never contact details or last names.
- **Joining needs an account (D2).** Nobody joins a group by name only.
- **Courtal never moves money (D9).** F5 only shows requests and what the organiser marked by hand.
- **Every game of a group has a day and a time (D22).** Groups only use games with `court: have`.
- **Each game keeps its own chat (D6).** A player is in a game's chat only once they have a spot in it.
- **Two languages (D4).** Every new screen, notification and email is in Romanian and English.
- **Out of scope:** the P1 and P2 features of the interview (trial games, guests and handing over a spot, a dropout history screen, co-organisers, holiday pauses, inactivity checks, the venue sheet, tournaments). They are not decided.

Contract first (AGENTS.md section 5): P12-S1 comes before everything else, and the website stories build against the Prism mock until the backend stories are merged.

## STORY P12-S1 | Write the API contract for groups and fair sign-up | backend | M | m5 | needs: D12

**Source:** stories-d12.md (F1 to F5); D12; `kit/docs/research/features-interviu-mircea-volei.md`; persona-volleyball.md; research-volleyball-organising.md. The other sports need the same endpoints: personas-tennis.md organise findings 4 and 5, personas-padel.md 2, 3 and 11, personas-football.md 1, 2 and 5, personas-basketball.md 2 to 5.
**Priority:** must for beta

**Why.** Every other story in this epic needs these endpoints. Writing them first lets the website start while the backend is built (AGENTS.md section 5).

**What to build.** In `api/openapi.yaml`, following `api/CONVENTIONS.md`:
- **Groups (F1):**
  - create, read, edit and delete a group: name, sport, city, and the sign-up settings below. Only its organiser edits or deletes it;
  - `GET /api/v1/me/groups`: the groups I organise and the groups I belong to;
  - members: list (first name, initial, level in the group's sport, priority subgroup when the rule uses one), remove a member, leave a group;
  - the group's invite link, with the same choice as games (D2): join straight away or after the organiser's approval, approval by default;
  - a public read of a group link (`/api/v1/public/group-invites/{code}`) that shows the group's name, sport, city and organiser's first name only, never the members;
  - join through the link, and the organiser's accept and decline for requests;
  - add someone from "people you played with" (`/api/v1/me/played-with`). They get an invitation they accept or decline.
- **Linking games to a group:** `groupId` on `GameInput`, `Game`, `GameDetail` and `Series`. A repeating game of a group creates each next game for the group.
- **Sign-up settings (F2, F3, F4)** on the group:
  - `rule`, who gets the spots: `first_come`, `rotation` (priority subgroups that take turns), `sat_out_first` (who signed up last time and did not play goes first), `reliable_first` (fewest late cancellations and no-shows first) or `organiser_picks`;
  - `lastAfterLateCancel`: a player who cancelled late or did not come last time goes last this time;
  - for `rotation`: the subgroups (2 to 4, named A, B, C and D) and which member is in which;
  - three times, each as days before the game plus a local time (`HH:mm`, Europe/Bucharest): `opensAt` (when sign-up opens), `closesAt` (when the list is decided) and `lateAfter` (cancelling after this is late);
  - `waveMinutes`: how long each wave of a replacement waits (30, 60 or 120);
  - `lastWave`: `nobody`, `other_group` (with a group id) or `everyone` (the public list, always with approval).
- **Sign-up for a game (F3):**
  - `POST /api/v1/games/{gameId}/sign-up` with a position when positions are on, and `POST .../not-this-week`;
  - new `MyGameStatus` values: `signed_up` (waiting for the list to be decided), `reserve` (with my place among the reserves), `declined_week` (I said not this week). `accepted` stays "I play";
  - the game's list for the organiser, in order, with the reason for each place ("Priority group A", "Sat out last time", "Cancelled late last time", "Moved by you"). For a player, only their own status and place;
  - the organiser moves a member to playing or to the reserves by hand.
- **Replacements (F4):**
  - a spot offer: game, position, which wave, when it expires;
  - `POST /api/v1/games/{gameId}/spot-offers/{offerId}/take`, answering 409 `offer-taken` or `offer-expired`;
  - the organiser starts a replacement for a spot by hand.
- **Attendance and payments (F5):**
  - per player of a game: `attendance` (`came`, `no_show`, `late_cancel`) next to Paid / Not paid, in one list, for the organiser only;
  - `PUT /api/v1/games/{gameId}/attendance/{membershipId}`;
  - `GET /api/v1/groups/{groupId}/unpaid`: for each member, the games of the group they have not paid, with the amounts.
- **Notifications:** new `NotificationType` values, each with who gets it and an entry in notification settings (E9-S3): `group_join_request`, `group_invitation`, `group_request_accepted`, `sign_up_open`, `sign_up_result`, `spot_offer`, `spot_filled`.
- **How it fits D8:** say in the description of `confirmMySpot` and `Series` that a series linked to a group uses sign-up instead of carrying the roster over (see the open question on D8 in the epic's pull request).
- **Privacy, stated in the descriptions:** attendance, late cancellations and the reasons on the list are visible to the organiser only; a player sees their own. No response about another player contains contact details, last names or coordinates.

**Done when.**
- The contract lints and the Prism mock serves it, with examples for a volleyball 6v6 group using the rotation and a football group using `first_come`.
- Agent B has reviewed the pull request.

## STORY P12-S2 | Implement groups and their members | backend | M | m5 | needs: P12-S1, E3-S10

**Source:** stories-d12.md (F1, permanent group); persona-volleyball.md; a pool larger than the game in every sport (personas-tennis.md finding 5, personas-padel.md 11, personas-football.md 1, personas-basketball.md 5); gaps-playtomic.md gap 19.
**Priority:** must for beta

**Why.** Organisers play with the same people every week. Today each repeating game only remembers last week's roster. A group keeps the people, the rules and the history in one place (F1).

**What to build.**
- **Tables:** groups (organiser, name, sport, city, invite code, link join choice, the sign-up settings), group members (role, status, priority subgroup, joined at), with Flyway migrations.
- **The group endpoints of P12-S1:** create, edit, delete, my groups, members, leave, remove.
- **Joining:**
  - through the group link: with approval, a request the organiser accepts or declines; with straight away, the person is a member at once. An account is required (D2);
  - from "people you played with": an invitation the person accepts or declines.
- **Removing and leaving:** a member who leaves or is removed keeps their spot in games already decided, and gets no new sign-ups.
- **Deleting a group:** its series stop creating games for it (they end, as `status: ended`); games already created stay.
- **Linking:** a game or a series can belong to one group of the same sport and organiser. Linking a series to a group of another sport is a validation error.
- **Notifications** in Romanian and English: `group_join_request` to the organiser, `group_request_accepted` and `group_invitation` to the person.
- **Privacy:** members see other members' first name, initial and level only. A person who is not a member gets 404 for the group.

**Done when.**
- Integration tests (Testcontainers) cover creating a group, joining by link with and without approval, adding from played-with, leaving, removing, and deleting a group with a series.
- A test checks that no member response contains another person's email, phone, last name or coordinates.

## STORY P12-S3 | Record attendance next to payments | backend | M | m5 | needs: P12-S1, E10-S3

**Source:** stories-d12.md (F5, attendance and payments); persona-volleyball.md (20 minutes a week checking the bank app); personas-football.md findings 4 and 5; gaps-playtomic.md gap 20.
**Priority:** must for beta

**Why.** Organisers keep one list of who came and who paid, and check it against their bank app every week (about 20 minutes a week for the interviewed organiser). Attendance is also what the reliability rule (P12-S5) counts (F5).

**What to build.**
- **Attendance per player of a game:** `came`, `no_show` or `late_cancel`.
  - From the game's start, every player with a spot is `came` until the organiser changes it.
  - `late_cancel` is set by the backend when a player leaves after the group's `lateAfter` time (P12-S4); the organiser can change it, for example when the player found their own replacement.
  - Only the organiser sets attendance, and only from the game's start until 30 days after it.
- **One list:** the cost split players (E10-S3) gain `attendance`, so one response carries both. Works for every game with a price, in a group or not.
- **Unpaid across a group:** for each member, the group's games with a payment request they have not paid, the amount of each and the total. The organiser can mark Paid from there. Requests and "Paid" stay exactly as in D9: nothing moves money.
- **Who sees it:** the organiser only. A player sees their own attendance and payment for a game, never anyone else's.
- **Deleting an account** deletes its attendance records.

**Done when.**
- Integration tests cover the default `came`, marking a no-show, the automatic `late_cancel`, the 30-day limit, and the unpaid list across three games of a group.
- A test checks that a player cannot read another player's attendance.

## STORY P12-S4 | Implement sign-up with deadlines for group games | backend | L | m5 | needs: P12-S2, E10-S1

**Source:** stories-d12.md (F3, sign-up with deadlines); research-volleyball-organising.md patterns 1 and 2; personas-padel.md finding 2, personas-basketball.md 3, personas-football.md 1.
**Priority:** must for beta

**Why.** Today the organiser runs a WhatsApp poll that opens Friday 18:00 and closes Saturday 20:00, then builds the list by hand. Courtal opens and closes sign-up on time and tells everyone where they stand (F3).

**What to build.**
- **When a group game is created** (by a series, 3 days before as in D8, or by hand), every member gets a sign-up for it. The organiser has their spot as today.
- **The three times** come from the group's settings, as days before the game plus a local time in Europe/Bucharest, and stay correct across clock changes:
  - `opensAt`: members can sign up from then, and get `sign_up_open`. It can be at the game's creation or later, never earlier (see the open question on D8);
  - `closesAt`: the list is decided by the group's rule (P12-S5; until that story is merged, `first_come`). Spots go to `accepted`, the others become `reserve` in order, and everyone who signed up gets `sign_up_result` ("You're in" or "You're a reserve, number 2");
  - `lateAfter`: a player with a spot who leaves after this gets `late_cancel` (P12-S3).
  - The times must be in this order: opens, closes, late, game start. A game created after one of its times takes that step at once.
- **Statuses:** `signed_up` before the list is decided, then `accepted` or `reserve`; `declined_week` for "Not this week". A member can change their answer until `closesAt`; after it, signing up puts them at the end of the reserves.
- **Positions:** with positions on, a member signs up for one position, and the list is decided per position.
- **Chat:** only members with a spot are in the game's chat (D6).
- **D8:** a series linked to a group does not carry the roster over and does not use `to_confirm`. Series without a group keep D8 exactly.
- **A scheduled job** checks the times every minute and is safe to run twice.
- **Changing the settings** applies from the next game whose sign-up has not opened.

**Done when.**
- Integration tests run a weekly group game across three weeks with a fixed clock: sign-up opens, members sign up and say no, the list is decided at `closesAt`, a late leave is recorded.
- Tests cover a daylight-saving week, a game created after `closesAt`, positions, and a series without a group still behaving as D8.

## STORY P12-S5 | Implement the rule for who plays | backend | M | m5 | needs: P12-S3, P12-S4

**Source:** stories-d12.md (F2, priority list); research-volleyball-organising.md pattern 1 (priority by sign-up order, reliability or host choice); personas-basketball.md finding 5 (regulars first).
**Priority:** must for beta

**Why.** When more members sign up than there are spots, the organiser needs a fair rule that people accept. The interviewed organiser alternates priority between two subgroups; other groups favour reliable regulars or sign-up order. Each group picks its rule (F2).

**What to build.** The rules of P12-S1, applied at `closesAt` (and when spots are given out before it, as noted):
- **`first_come`:** sign-up order. A spot is given as soon as someone signs up, while there is one.
- **`rotation`:**
  - each member is in a priority subgroup (A to D); the subgroup with priority moves on by one with each game of the series (A, then B, then A);
  - a member of the subgroup with priority who signs up before `closesAt` gets a spot at once, in sign-up order while spots last;
  - at `closesAt`, the remaining spots go to the other members in sign-up order. Members without a subgroup come last.
- **`sat_out_first`:** members who signed up for the previous game of the series and did not play go first, then everyone else, each in sign-up order. Nobody is a reserve twice in a row while someone who played last time is still waiting.
- **`reliable_first`:** fewest late cancellations and no-shows in the group's games of the last 90 days first, then sign-up order.
- **`organiser_picks`:** nobody gets a spot until the organiser moves them; at `closesAt` the organiser is reminded of the free spots.
- **`lastAfterLateCancel`,** with any rule except `organiser_picks`: who cancelled late or did not come in the previous game of the series goes last this time.
- **By hand:** the organiser can move anyone between playing and reserves at any time before the game. The move wins over the rule and shows as "Moved by you".
- **The reason** for each place is stored, so the organiser's list (P12-S1) can show it and the player can see their own.
- **"Last time"** is the previous game of the same series; for a one-off group game, the group's latest game.

**Done when.**
- Unit tests cover each rule with ties, positions, an empty subgroup, more priority members than spots, and a member who joined the group this week.
- An integration test runs the rotation for four weeks and checks that the priority alternates and that a late cancellation sends the player last the next week.

## STORY P12-S6 | Implement replacements in waves | backend | M | m5 | needs: P12-S4

**Source:** stories-d12.md (F4, replacements in waves); research-volleyball-organising.md section 1 (OpenSports, BenchApp, Luma waitlists); personas-tennis.md finding 4, personas-padel.md 3, personas-football.md 2, personas-basketball.md 2; gaps-playtomic.md gap 11.
**Priority:** must for beta

**Why.** Last-minute dropouts are the organiser's biggest pain, often on the morning of the game. Today he writes to the small group, waits an hour, then writes to the big one. Courtal does this for him (F4).

**What to build.**
- **When a spot opens** after `closesAt` (a player leaves or is removed), or when the organiser starts a replacement by hand, the spot is offered in waves:
  1. the game's reserves;
  2. after `waveMinutes` with no taker, the group's members who did not say "Not this week";
  3. after another `waveMinutes`, the group's `lastWave`: nobody (the organiser is told, with the invite message to share), another of the organiser's groups of the same sport, or the public list for that position (the game becomes open to everyone for it, and strangers ask to join as today, D2).
- **Taking a spot:** everyone in the wave gets `spot_offer`. The first to take it gets the spot; the others get `spot_filled` and their offer closes. Two people taking it at the same moment: exactly one wins, the other gets 409 `offer-taken`.
- **Near the start:** when fewer than two waves of time are left before the game, the remaining waves go out together.
- **Positions:** with positions on, the offer is for the open position; members who signed up for another position are offered it too, after the ones of that position.
- **A promoted reserve** who later leaves is treated like any other player.
- **The organiser** gets a notification when the spot is filled, and when every wave has passed without a taker.

**Done when.**
- Integration tests cover the three waves with a fixed clock, a reserve taking the spot in wave 1, nobody answering until the last wave, two members taking the same spot at once, and a dropout one hour before the game.
- Every offer and notification is tested in Romanian and English.

## STORY P12-S7 | Build the group sheet and its members | web | M | m5 | needs: P12-S1, E4-S8

**Source:** stories-d12.md (F1); persona-volleyball.md.
**Priority:** must for beta

**Why.** Organisers set up their group once and see who is in it. Members see the groups they belong to (F1).

**What to build.**
- **Where groups live:** a "Your groups" section in the Games tab, with each group's name, sport and number of members, and the organiser's "New group".
- **New group:** name, sport (the user's sports first) and city, in a sheet like Organise.
- **The group sheet:**
  - name, sport, city and the next game of the group;
  - members with initial, first name and level (or "Unleveled", D7); tapping one opens their profile sheet, as on the game sheet;
  - for the organiser: "Want to join" with Accept and Decline, Remove on each member (with a confirm dialog), "Share invite" for the group link, "Add from people you played with", Edit and Delete group;
  - for a member: Leave group (with a confirm dialog).
- **Empty state** for a new group: one or two plain sentences plus "Share invite".
- **Copy:** short, sentence case, in Romanian and English (D4), no middle dots or dashes. A Romanian speaker on the team reviews the Romanian text.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 create a group, accept a request and remove a member; nothing overflows and tap targets are at least 44 px. One run at 200% text zoom.
- Every icon-only button has a label, and everything works with the keyboard.

## STORY P12-S8 | Build joining a group through its link | web | M | m5 | needs: P12-S1, P12-S7, E3-S8

**Source:** stories-d12.md (F1, D2); persona-volleyball.md (the group stays his).
**Priority:** must for beta

**Why.** Players join a group from the link the organiser shares in WhatsApp, as they join games today (F1, D2).

**What to build.**
- **The group link page,** like the public invite page (E3-S8): group name, sport, city and the organiser's first name, never the members.
- **Joining:** sign in or create an account first (D2). Then "Ask to join" (with approval) or "Join group" (straight away), then the matching state ("Waiting for {name}" or "You're in the group").
- **An invitation** from the organiser (added from played-with) opens the same page with Accept and Decline.
- **A removed member** or a declined request sees a plain message and no button.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 cover joining with approval, joining straight away, signing in first, and accepting an invitation.
- The page shows no member names to someone who is not a member.

## STORY P12-S9 | Build the group's sign-up settings and link repeating games to it | web | M | m5 | needs: P12-S7, E10-S2

**Source:** stories-d12.md (F2, F3, F4); research-volleyball-organising.md patterns 1 to 3.
**Priority:** must for beta

**Why.** Each group picks its own rule and deadlines; the organiser sets them once and the group's weekly game uses them (F2, F3, F4).

**What to build.**
- **"Sign-up" in the group's Edit sheet:**
  - "Who gets the spots": First to sign up, Take turns by group, Who sat out last time first, Most reliable first, You pick. Each with a one-line explanation;
  - "Take turns by group": 2 to 4 groups, and each member put in one (members without a group come last, and the sheet says so);
  - "Cancelled late or did not come last time: last on the list" as a switch;
  - the three times as a day ("2 days before", "The day before", "On the day") and a time: Sign-up opens, Sign-up closes, Cancelling is late after. The sheet refuses times out of order and says why;
  - "If nobody takes a free spot in time": wait 30 minutes, 1 hour or 2 hours between waves, then tell you, ask another of your groups, or open the spot to everyone (with your approval).
- **In Organise:** for a game of a sport the organiser has a group for, "For a group" with the group's name. A repeating game for a group shows "Every Wednesday at 19:00. Your group signs up each time." instead of the D8 line.
- **Copy:** the final wording of every option is in English and Romanian and is reviewed by the team, since the prototype has none.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 set each rule, put members into two groups, set the three times, and create a weekly game for a group.
- Keyboard and screen reader labels work for every control.

## STORY P12-S10 | Build signing up for a group game | web | M | m5 | needs: P12-S1, E4-S7

**Source:** stories-d12.md (F3); persona-volleyball.md (the WhatsApp poll).
**Priority:** must for beta

**Why.** Members answer each week in one tap and always know where they stand, instead of reading a WhatsApp poll (F3).

**What to build.**
- **On the game sheet** of a group game, for a member:
  - before sign-up opens: when it opens;
  - while open: "I'm in" (with the position when positions are on) and "Not this week", and the time sign-up closes;
  - after answering: "You're in", "Waiting for the list" with when it is decided, or "You're a reserve, number {n}", with the reason when the member is lower because of the rule ("Cancelled late last time");
  - Leave, with a warning in the confirm dialog after the late time ("Cancelling now counts as late").
- **Home and the Games tab:** a group game waiting for my answer shows on its card ("Sign up by Saturday 20:00").
- **Notifications:** `sign_up_open` and `sign_up_result` open this sheet.
- **A player never sees** other players' reasons, late cancellations or attendance.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 cover signing up, saying no, becoming a reserve, getting a spot at the close, and leaving after the late time.
- Times show in Europe/Bucharest, with plain hyphens for ranges ("19:00-20:30").

## STORY P12-S11 | Build the organiser's list for each game | web | M | m5 | needs: P12-S1, E4-S8

**Source:** stories-d12.md (F2, F4); persona-volleyball.md.
**Priority:** must for beta

**Why.** The organiser sees at a glance who plays, who waits and why, and can still decide by hand (F2).

**What to build.**
- **On the organiser sheet** of a group game:
  - "Playing" and "Reserves", in order, each with the reason ("Group A has priority", "Sat out last time", "Cancelled late last time", "Moved by you");
  - "Not signed up yet" and "Not this week", collapsed;
  - "Move to reserves" and "Move to playing" on each row;
  - "Find a replacement" on a free spot, which starts the waves (P12-S6), with the current wave and when the next one starts.
- **Before the close** the list says it is provisional and when it is decided.
- **Empty state** when nobody has signed up yet: one sentence and "Share invite".

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 cover the list before and after the close, moving a player by hand, and starting a replacement.
- Rows stay readable at 360 px wide and at 200% text zoom.

## STORY P12-S12 | Build taking an offered spot | web | S | m5 | needs: P12-S1, E9-S3

**Source:** stories-d12.md (F4); persona-volleyball.md (dropouts on the morning of the game).
**Priority:** must for beta

**Why.** A replacement only works if the offer is quick to take from a notification on the phone (F4).

**What to build.**
- **The `spot_offer` notification** opens the game sheet with the offer at the top: the game, the position, and "Take the spot", with when the offer ends.
- **Taking it:** "You're in" and the game's chat opens to them. When someone else was first: "Someone took this spot first." and the offer disappears.
- **An expired offer** shows a plain line and no button.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 cover taking a spot, losing it to someone faster, and an expired offer.

## STORY P12-S13 | Build the attendance and payments list | web | M | m5 | needs: P12-S1, E10-S4

**Source:** stories-d12.md (F5); persona-volleyball.md; personas-football.md finding 4.
**Priority:** must for beta

**Why.** Organisers want one list after the game: who came and who paid. It replaces the notepad they check against their bank app (F5).

**What to build.**
- **On the organiser sheet,** from the game's start, "Split the cost" (E10-S4) becomes one list: each player with Came, Did not come or Cancelled late, and Paid / Not paid. "Send payment requests" and "Send a reminder" stay as they are.
- **On the group sheet,** for the organiser: "Not paid yet", each member with their unpaid games, the amounts and the total, and Paid on each game.
- **A player** sees only their own amount, method and status, as in E10-S4.
- **Copy** says what Courtal does and does not do: it sends requests and keeps the list; the money goes from player to organiser outside Courtal (D9).

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 mark a no-show, mark players as paid from the game and from the group, and check a player cannot see others' attendance.

### Epic: Accounts and safety

Strangers meet through public games (D2), and production is live (D14). These stories close the gaps that make the beta unsafe or legally weak. Patterns only: nothing copies another app's wording or design.

## STORY P13-S1 | Write the API contract for email confirmation and safe Google linking | backend | S | m4 | needs: P13-Q1, E2-S1

**Source:** gaps-playtomic.md gap 1 (USENIX Security 2022 account pre-hijacking study, Microsoft MSRC summary; `AuthService.signInWithGoogle`, `api/openapi.yaml` sign-up).
**Priority:** must for beta

**Why.** Email sign-up returns a session at once and nothing records whether the address was confirmed. Google sign-in then links to any account with the same email, so someone who signed up first with another person's address keeps a way in. Notification emails also go to unconfirmed addresses through the team's Workspace relay (D13).

**What to build.** In `api/openapi.yaml`, following `api/CONVENTIONS.md`:
- `Me.emailConfirmedAt` (UTC timestamp or `null`).
- `POST /api/v1/auth/email-confirmation` to send the link again (signed in, rate limited, always 202), and `POST /api/v1/auth/email-confirmation/confirm` with the token from the link.
- Problem types for an expired or used token.
- The description of `signInWithGoogle` states the rule the team picks in P13-Q1 for an account whose email was never confirmed.
- The description of notification delivery states that no notification email goes to an unconfirmed address. Push and the in-app list are not affected.

**Done when.**
- The contract lints and the Prism mock serves it, with examples.
- Agent B has reviewed the pull request.

## STORY P13-S2 | Confirm email addresses and link Google sign-in safely | backend | M | m4 | needs: P13-S1, E2-S3, E2-S4, E2-S5

**Source:** gaps-playtomic.md gap 1.
**Priority:** must for beta

**Why.** Proving that a person owns an address before linking it is the usual rule, and it protects the relay's reputation (D13).

**What to build.**
- **After email sign-up,** send a confirmation link in the account's language (D4). Reuse the password reset token design: single use, stored hashed, 1 hour.
- **Store when the email was confirmed.** Signing in with Google, or finishing a password reset, also confirms it, since both prove the address.
- **No notification emails** until the email is confirmed. Password reset and confirmation emails still go.
- **Google sign-in to an unconfirmed account** follows P13-Q1: refuse with a clear problem, or link and then remove the password and end every other session.
- **Existing accounts** start unconfirmed and see the line in Profile (P13-S3). The database is reset at the public launch anyway (D14).

**Done when.**
- Integration tests (Testcontainers) cover sign-up sending a link, confirming, an expired and a reused token, no notification email before confirmation, and Google sign-in to an unconfirmed account following P13-Q1.
- The emails are tested in Romanian and English.

## STORY P13-S3 | Build email confirmation on the website | web | S | m4 | needs: P13-S1, E2-S8

**Source:** gaps-playtomic.md gap 1.
**Priority:** must for beta

**Why.** A person needs to know their address is not confirmed yet, and to get the link again.

**What to build.**
- **The confirmation page** the link opens: confirmed, or a plain line when the link expired, with "Send the link again".
- **One plain line in Profile** while the email is not confirmed, saying notification emails start once it is, with "Send the link again".
- **The Google sign-in message** for P13-Q1, if the team picks "refuse".
- **Copy** in Romanian and English (D4), short and sentence case. A Romanian speaker on the team reviews it.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 cover confirming, an expired link and sending again.
- Keyboard and labels work, tap targets are at least 44 px.

## STORY P13-S4 | Write the API contract for reporting and blocking players | backend | S | m4 | needs: P13-Q2, E4-S1, E5-S1

**Source:** gaps-playtomic.md gap 4 (Playtomic block and report help page, Apple App Review Guideline 1.2).
**Priority:** must for beta

**Why.** Public games put strangers in one chat (D2), and nothing lets a player report or block someone. Apple's guideline 1.2 will require both for the later iOS app.

**What to build.** In `api/openapi.yaml`:
- `POST /api/v1/reports`: a report on a player or a chat message, with a reason from a short list and optional text (limited length).
- `PUT` and `DELETE /api/v1/me/blocks/{userId}`, and `GET /api/v1/me/blocks` (first name and initial only).
- What blocking does, in the descriptions, exactly as decided in P13-Q2.
- How the team suspends an account (for example a guarded endpoint or a server script), and what a suspended account sees.
- No response gives a reporter's identity to the reported person.

**Done when.**
- The contract lints and the Prism mock serves it.
- Agent B has reviewed the pull request.

## STORY P13-S5 | Implement reports, blocks and account suspension | backend | M | m4 | needs: P13-S4, E10-S7

**Source:** gaps-playtomic.md gap 4.
**Priority:** must for beta

**Why.** The team needs to hear about abuse and act on it, and players need a way to keep someone away.

**What to build.**
- **Reports** stored and emailed to the team the way "Blocks me" bug reports are (E10-S7, D13), with the reported message's text when it is a chat message.
- **Blocks** as decided in P13-Q2, applied in join requests, open games, Find a match and the feed.
- **Suspension:** a suspended account cannot sign in, its sessions end, and the rest follows P13-Q2.
- **Deleting an account** deletes its blocks and the reports it made; reports about it are kept only as long as E11-S6's retention rules allow.

**Done when.**
- Integration tests cover a report on a player and on a message, blocking with each effect of P13-Q2, unblocking, and suspension.
- A test checks that no response shows who reported whom.

## STORY P13-S6 | Build Report and Block on the website | web | M | m4 | needs: P13-S4, E4-S7, E5-S3

**Source:** gaps-playtomic.md gap 4.
**Priority:** must for beta

**Why.** Reporting and blocking must be one or two taps from where the problem happens.

**What to build.**
- **On a player's profile sheet:** Report and Block (Block with a confirm dialog that says what it does).
- **On a chat message:** Report, from the message's menu.
- **The report sheet:** the reasons, optional text, Send, then a plain confirmation.
- **Blocked people** listed in Profile settings, with Unblock.
- **Copy** in Romanian and English, plain and calm, no blame.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 cover reporting a player and a message, blocking and unblocking.
- Every icon-only button has a label, everything works with the keyboard.

## STORY P13-S7 | Build the privacy, terms and contact pages and link them | web | S | m5 | needs: E11-S6, D15

**Source:** gaps-playtomic.md gap 5 (GDPR Article 13, Apple guideline 1.2, Playtomic privacy policy as a pattern). D5 and D25 already require the policy to cover the stored location and the Google map.
**Priority:** must for beta

**Why.** E11-S6 writes the documents and says they are linked from sign-up and Profile, but no website story builds the pages or the links.

**What to build.**
- **Privacy and terms pages** in Romanian and English, with the text from E11-S6.
- **One line under the sign-up buttons** linking to both.
- **Links** in Profile settings and on the public invite page, and the contact address the team gives with E11-S6. No address is invented here; until the team gives one, the story stays blocked.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 reach both pages from sign-up, Profile and the invite page, signed in and signed out.
- The pages read well at 200% text zoom.

### Epic: Notifications organisers rely on

## STORY P13-S8 | Write the API contract for leave, join and removal notifications and game reminders | backend | S | m4 | needs: E9-S1

**Source:** gaps-playtomic.md gaps 2 and 3 (Spond event features, Meetup notifications and attendees, TeamSnap reminders); personas-padel.md organise finding 1; the dropout pain in every persona file and persona-volleyball.md.
**Priority:** must for beta

**Why.** The backend publishes `PlayerLeft`, `PlayerJoined` and `PlayerRemoved`, but `NotificationType` has no type for them and no reminder type exists.

**What to build.** In `api/openapi.yaml`, new `NotificationType` values, each with who gets it and an entry in notification settings:
- `player_left`: the organiser, with the position that opened;
- `player_joined`: the organiser, when someone joins straight from the link (D2);
- `removed_from_game`: the player the organiser removed;
- `game_reminder`: every accepted player and the organiser, before a game with a day and time;
- `confirm_reminder`: players of a repeating game still `to_confirm` (D8), and a count for the organiser.
- New chat system message keys for "{name} left" and "{name} joined", so the group sees a spot opened.

**Done when.**
- The contract lints and the Prism mock serves it.
- Agent B has reviewed the pull request.

## STORY P13-S9 | Tell the organiser when a player leaves or joins, and the player when removed | backend | S | m4 | needs: P13-S8

**Source:** gaps-playtomic.md gap 2; personas-padel.md organise finding 1; personas-tennis.md, personas-football.md and personas-basketball.md on late dropouts.
**Priority:** must for beta

**Why.** A dropout means finding someone else, so the organiser has to hear about it at once. The website's Leave dialog already promises "{name} gets a message and your spot opens up.", which is not true today.

**What to build.**
- `GameNotifications` listens to `PlayerLeft`, `PlayerJoined` and `PlayerRemoved` and sends the three new types, in Romanian and English, grouped in bursts like the chat's.
- The chat gets the matching system messages.
- A player who leaves their own game is not notified of it. An organiser who removes a player gets no `player_left`.

**Done when.**
- Integration tests cover each type, burst grouping, and the chat system messages.
- The Leave dialog's promise is true (checked by a test that leaving notifies the organiser).

## STORY P13-S10 | Send a reminder before each game | backend | M | m4 | needs: P13-S8, P13-Q5

**Source:** gaps-playtomic.md gap 3 (Meetup, Spond, TeamSnap); `docs/implementation-plan.md` lists reminders among the background jobs but no story builds them.
**Priority:** must for beta

**Why.** Reminders before a game are standard and cut no-shows. Players of a repeating game who have not confirmed this week are asked once and never again.

**What to build.**
- **A scheduled job,** safe to run twice, that sends `game_reminder` at the time chosen in P13-Q5, in Europe/Bucharest, correct across clock changes.
- **Only games with a day and time,** not cancelled, to accepted players and the organiser.
- **For repeating games,** one `confirm_reminder` to players still `to_confirm`, and a count to the organiser.
- Each reminder goes once per game and person, by push and email according to the settings.

**Done when.**
- Integration tests with a fixed clock cover a reminder, no reminder for a cancelled or untimed game, a daylight-saving week, and the `to_confirm` reminder.

## STORY P13-S11 | Show every notification type in the settings, and the new chat messages | web | S | m4 | needs: P13-S8, E9-S3

**Source:** gaps-playtomic.md gaps 2 and 8 (`SHOWN_TYPES` in `web/src/features/notifications/push-support.ts` hides `match_found` and `next_occurrence`, whose features are Done; `ChatSystemKey` in `api/openapi.yaml` lists only `chat_opened`, `payment_requested` and `payment_reminder`, and the website writes the text for each key).
**Priority:** must for beta

**Why.** Players get `match_found` and `next_occurrence` and cannot turn them off. The new types from P13-S8 need settings too. The chat's system messages are written by the website from their key, so the two new keys show nothing until the website knows them.

**What to build.**
- Notification settings list `match_found`, `next_occurrence` and the P13-S8 types (`player_left`, `player_joined`, `removed_from_game`, `game_reminder`, `confirm_reminder`), with labels in Romanian and English.
- The payment types are added with COURTAL-94, as planned.
- Notification taps for the new types open the game sheet; `confirm_reminder` opens it at the weekly confirm (D8).
- The chat sheet shows the two new system messages ("{name} left", "{name} joined") in the viewer's language. An unknown key never breaks the chat: it is skipped.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 turn each new type on and off, and show both new chat messages.
- Labels are reviewed by a Romanian speaker on the team.

## STORY P13-S62 | Show the group notification types in the settings and open the right sheet | web | S | m5 | needs: P12-S1, E9-S3, P12-S7, P12-S8

**Source:** review of P12-S1, which adds seven `NotificationType` values "each with an entry in notification settings (E9-S3)", while no P12 website story adds them to the settings or handles the taps for four of them; `SHOWN_TYPES` in `web/src/features/notifications/push-support.ts` (gaps-playtomic.md gap 8).
**Priority:** must for beta

**Why.** The website shows only the types in its own list, so the group notifications would arrive with no way to turn them off, and four of them would open nothing.

**What to build.**
- Notification settings list `group_join_request`, `group_invitation`, `group_request_accepted`, `sign_up_open`, `sign_up_result`, `spot_offer` and `spot_filled`, with labels in Romanian and English.
- Taps open: `group_join_request` the group sheet at "Want to join" (P12-S7); `group_invitation` the group link page with Accept and Decline (P12-S8); `group_request_accepted` the group sheet; `spot_filled` the game sheet. `sign_up_open`, `sign_up_result` and `spot_offer` stay as P12-S10 and P12-S12 build them.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7, against the Prism mock until the backend is merged, turn each type on and off and follow each tap to its sheet.

## Should

### Epic: Level survey per sport

The team owns `docs/level-survey.md`, `docs/level-survey.json` and `docs/level-survey.py` (COURTAL-125). The changes come from the simulations in each sport's persona file. Order matters: the contract, the backend loader and the website screens come before the per-sport content, so each sport's new questions go live only when the app can show them. No scoring values are proposed here; the team sets them.

## STORY P13-S12 | Agree the survey's shared shape and shared questions | team | S | m5 | needs: P13-Q9

**Source:** personas-tennis.md section 5, personas-padel.md section 5, personas-football.md section 5, personas-basketball.md section 5, research-volleyball-levels.md "What this means for the survey"; cross-sport findings above.
**Priority:** should

**Why.** The same four errors show in every sport: nothing asks when, another sport counts as this one, answers are not anchored to a normal game, and "kind of matches" mixes now with the past. Fixing them once keeps the five surveys consistent.

**What to build.** In `docs/level-survey.py`, regenerating the `.md` (the `.json` content stays as it is until P13-S14 is merged):
- **The shape,** from P13-Q9: how many questions a sport may have; **context questions** that are asked but not scored (format, position, other sports); **follow-up questions** shown only after a given answer; an answer that **sets the preferred position**.
- **Shared wording** each sport then adapts:
  - one line before the skill questions: "Think of a normal game against players at your level. If you are between two answers, pick the lower one.";
  - "When did you last play every week for a few months?" (now, within a year, 1 to 3 years ago, longer), and how it limits old years and coaching (for example as a cap);
  - "Highest level you ever played", separate from what you play now, with junior and senior apart and Romanian terms (legitimat, school and university teams);
  - the coaching and years questions name the sport;
  - "Where would you place yourself" gets one line of behaviour under each answer, or is replaced by a sport's own question;
  - a floor for active beginners: weekly play and "only with friends" must not lift someone who cannot yet play a full game near 2.0 (tennis lessons-only H, padel C, football H, basketball C). The tennis check "Have you played a full set with the score kept?" (P13-S16) is the model; each sport says what its full game is.
- **Results taken before the change:** keep their level, and the player may take the new survey (the stored answers are kept to rescore, `player_levels.answers`).

**Done when.**
- The shape and the shared wording are written in `docs/level-survey.md` and agreed by the team.
- Agent A has read it and can write P13-S13 from it.

## STORY P13-S13 | Write the API contract for context and follow-up questions in the survey | backend | S | m5 | needs: P13-S12

**Source:** P13-S12; `LevelSurvey`, `LevelSurveyQuestion` and `LevelSurveyAnswers` in `api/openapi.yaml`.
**Priority:** should

**Why.** Today every question is scored and every one must be answered once. The new surveys need questions that are not scored and questions shown only after one answer.

**What to build.** In `api/openapi.yaml`:
- `LevelSurveyQuestion.scored` (boolean) and `showIf` (a question id and the answers that show it).
- `LevelSurveyAnswer.positionId`, when choosing it sets the preferred position for the sport.
- `submitLevelSurvey` says that every question that is shown must be answered, and hidden ones must not be.
- `PlayerLevel.surveyVersion`, so the website can tell a result from an older survey.
- An example for football with the keeper follow-up and for tennis with the doubles follow-up.

**Done when.**
- The contract lints and the Prism mock serves it.
- Agent B has reviewed the pull request.

## STORY P13-S14 | Load surveys with context and follow-up questions | backend | M | m5 | needs: P13-S13, E8-S7

**Source:** P13-S12, P13-S13; `backend/.../level/LevelSurveys.java` (every question once, weighted average with caps).
**Priority:** should

**Why.** The team's new questions need the loader and the scoring to understand them before they go live.

**What to build.**
- **Read the new keys** from `docs/level-survey.json`: `scored`, `showIf`, an answer's `positionId`, and the survey's version. The current file, without them, keeps working unchanged.
- **Score** only the scored questions that were shown; context answers are stored with the others in `player_levels.answers`.
- **Validate** that every shown question is answered once and no hidden one is.
- **Preferred position:** an answer with `positionId` sets `preferredPositionId` for the sport, unless the player already chose one by hand.
- **Older results** keep their level; `surveyVersion` tells them apart.

**Done when.**
- Unit tests cover scoring with context questions, follow-ups shown and hidden, invalid answer sets, and the preferred position, using test fixtures.
- An integration test checks that a result from the current survey is unchanged after the release.

## STORY P13-S15 | Show context and follow-up questions on the survey screens | web | M | m5 | needs: P13-S13, E8-S8

**Source:** P13-S12, P13-S13; personas-padel.md survey change 8 (a line under each placement answer).
**Priority:** should

**Why.** The screens must show a follow-up only after its answer, and say that context questions do not change the level.

**What to build.**
- Follow-up questions appear after the answer that shows them, and disappear if the player goes back and changes it. The progress bar counts only questions that will be shown.
- Context questions say in one line that they do not change the level.
- An answer can carry a second line of description.
- The anchor line ("pick the lower one") on the first skill screen.
- A result from an older survey offers "Take the new survey" on the sport's level row.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7, against the Prism mock, cover a follow-up shown and hidden, going back, and an older result. One run at 200% text zoom.

## STORY P13-S16 | Rewrite the tennis survey questions | team | S | m5 | needs: P13-S14, P13-S15

**Source:** personas-tennis.md sections 3 and 5 (players B, C, E, F, H, I miss by 0.5 to 1.0; B, C and F change the games they match). Sources there: USTA NTRP guidelines, LTA, UTR, WTN, Sportya.
**Priority:** should

**Why.** The tennis survey over-rates a padel convert, a hitter who never keeps score, a lessons-only beginner and a returner, and marks down a baseliner for a style.

**What to build.** In `docs/level-survey.py`, then `python docs/level-survey.py .`:
- **Context:** "What do you mostly play? Singles, doubles or both", stored, not scored until P13-Q11 is settled. "Do you play another racket sport?" then "Answer the next questions for tennis only."
- **Replace the label question** with what the player's matches look like, from "lessons, no full set yet" to "licensed (legitimat) competitions".
- **Rally:** count shots and say what happens under pace. **Serve:** what happens in a service game. **Net:** what the player can do when drawn in, with "I stay back by choice, but I can volley a slow ball".
- **Doubles follow-up** for doubles and both players: positioning and moving with the partner.
- **Lessons-only check:** "Have you played a full set with the score kept?" A "No" keeps the level in the lowest bands.
- **Highest level ever,** in Romanian terms (friends, lessons or club group, amateur tournaments or leagues such as Sportya, licensed junior, licensed senior), and coaching split into adult lessons and junior club years, with when.
- **Not in the survey:** court surface (a venue detail, P13-S51).

**Done when.**
- `docs/level-survey.md` and `.json` are regenerated, and a Romanian speaker has reviewed the Romanian.
- The ten players of personas-tennis.md, re-run with the new questions, give no miss that changes the D24 ranges they match.

## STORY P13-S17 | Rewrite the padel survey questions | team | S | m5 | needs: P13-S14, P13-S15, P13-Q10

**Source:** personas-padel.md sections 3 and 5 (all seven misses are too high, up to +1.8 for a tennis player new to padel; `whatif_padel.py`). Sources there: Playtomic level and help pages (seen through search results), LTA padel rating, padel coaching sites, MATCHi levels.
**Priority:** should

**Why.** Tennis and squash years count as padel years, the top smash answer is easy to claim, and honest middle answers land half a level to a level above where Cluj players sit on Playtomic.

**What to build.**
- **History for padel only:** "How long have you been playing padel?", and a context question on tennis, squash or other racket sports that does not count as padel years.
- **Name padel** in coaching and competition, and add "Open matches with people I don't know, in an app or at my club".
- **Overhead:** what usually happens when a lob goes over you at the net, with "most of the time" in the strongest answer.
- **Walls:** split back glass from side and back glass, and use the defensive lob as a marker.
- **Moving with your partner,** as a fourth skill question or in place of one.
- **Recency:** "in the last three months" for frequency, and "When did you last play padel every week?"
- **Side,** unscored, on the last screen: right, left, both, not sure yet. It sets the preferred position.
- **Answer values** as decided in P13-Q10.

**Done when.**
- The files are regenerated and the Romanian reviewed.
- The ten players of personas-padel.md, re-run, put A, D and G back in the range of their assumed level.

## STORY P13-S18 | Rewrite the football survey questions | team | S | m5 | needs: P13-S14, P13-S15

**Source:** personas-football.md sections 3 and 5 (B +1.9, G +1.5, F +0.8; the keeper's number says nothing about goalkeeping). Sources there: Meetup group rules, FC Urban and Footy Addicts policies, Romanian league structure.
**Priority:** should

**Why.** An over-confident ball hog and a former Liga 4 player answering from 20 years ago both land in Advanced games, and a handball player's club years count as football coaching.

**What to build.**
- **Where you play,** unscored: in goal, at the back, in midfield, up front, anywhere. It sets the preferred position.
- **A keeper follow-up** in place of the ball question, from "I go in goal only when it is my turn" to "I have played in goal for a club", and fitness asked differently or skipped for keepers. Only if P13-Q13 says a keeper's level is about goalkeeping; otherwise the position stays context only.
- **Ball and reading the game** rewritten as what happens and what a teammate sees you do (this also catches the ball hog).
- **Fitness** about the last 10 minutes of an hour-long small-sided game.
- **Recency,** coaching that names football or futsal, and "kind of matches" with Romanian examples (company cups, minifootball and futsal leagues, Liga 4 and 5 or a youth squad, Liga 3 or higher as a senior), now or in the past.
- **No age or sex questions** (D15).

**Done when.**
- The files are regenerated and the Romanian reviewed.
- The ten players of personas-football.md, re-run, put B and G inside the range of their assumed level.

## STORY P13-S19 | Rewrite the basketball survey questions | team | S | m5 | needs: P13-S14, P13-S15

**Source:** personas-basketball.md sections 3 and 5 (H +1.4 by knowing the words, B +1.0, I -0.6 capped by "only friends", J -0.4). Sources there: European Meetup runs, pickup guides, 3la3.ro and FRB 3x3 rules, league division pages.
**Priority:** should

**Why.** The skill answers reward knowing the names of plays, defence has no question, pickup with strangers has no answer, and a former pro is capped by "only games with friends".

**What to build.**
- **Defence** as its own question, from "I mostly follow the ball" to "I guard the other team's best player and talk the defence through".
- **Team play** in actions, not play names; **dribbling** as what happens against a defender; **shooting** by what you make.
- **Coaching** names basketball; **recency**; **highest level ever** (never in a team, school or university, club youth, amateur or county league, national league or professional).
- **What you play now** with basketball's own answers, including pickup at a park or a rented hall and streetball or friendly tournaments.
- **Where you play on court,** unscored, setting the preferred position.
- A line of behaviour under each placement answer.

**Done when.**
- The files are regenerated and the Romanian reviewed.
- The ten players of personas-basketball.md, re-run, put H below the Intermediate range's floor of 2 or near it, and B and I within 0.5 of their assumed level.

## STORY P13-S20 | Rewrite the volleyball survey questions | team | S | m5 | needs: P13-S14, P13-S15

**Source:** research-volleyball-levels.md "What this means for the survey" (nine gaps, ambiguous wording, behaviour-based answer drafts); persona-volleyball.md (people who do not respect their level).
**Priority:** should

**Why.** Setting and attacking are one question, receiving merges easy and hard balls, there is no question on knowing where to be, and the survey does not say which game it rates.

**What to build.**
- **Which game,** unscored until P13-Q11: indoor 6 a side, beach 2 a side, 4 a side.
- **Main role,** unscored, setting the preferred position where the format has positions.
- **Serve out of 10,** passing an easy ball and passing a hard ball as separate questions, setting with hands or bumping, attack, knowing where to be (systems, coverage, calling the ball), and blocking and defence, within the question limit from P13-Q9.
- **Recency** and **highest level ever** in Romanian terms (school or university team, amateur tournaments, licensed junior, licensed senior in A2, A1 or abroad).
- **Mixed games and net height** only as optional context, and only if P13-Q14 allows it.

**Done when.**
- The files are regenerated and the Romanian reviewed.
- A volleyball run of the phase 1 simulation (`simulate_volleyball.py`) with the new questions is recorded in the pull request.

## STORY P13-S21 | Check survey levels against real players | team | M | m5 | needs: P13-S16, P13-S17, P13-S18, P13-S19, P13-S20

**Source:** every persona file's validation question (tennis open question 9, padel 9, football 9, basketball interviews); `docs/level-survey.md` "Still open".
**Priority:** should

**Why.** The simulations use assumed levels. Only a coach or an experienced organiser watching real players shows how far the survey is off.

**What to build.**
- For each sport, ask a coach or an experienced organiser to rate 10 to 20 people who took the survey, with each person's consent.
- Compare with their survey level, and make any change to values and caps as a pull request on `docs/level-survey.py` (the team owns the survey files, COURTAL-125), regenerating the `.md` and `.json`.
- For padel, note each person's Playtomic level when they have one.
- Record no names or contact details: each person is a letter, their survey answers and the two levels.

**Done when.**
- The comparison per sport is written in `docs/level-survey.md`, with the number within 0.3 and within 0.5.

### Epic: Organising across sports

What every sport asked for that the D12 group stories do not cover: a late time for games outside a group, a minimum to play, and seeing how strong the players already in are.

## STORY P13-S22 | Write the API contract for late cancelling, minimum players and players' levels | backend | M | m5 | needs: P12-S1

**Source:** personas-tennis.md organise findings 1 to 3, personas-padel.md 2 and 5, personas-football.md 1, 3 and 6, personas-basketball.md 3, 4 and 7; research-volleyball-organising.md patterns 2 and 7.
**Priority:** should

**Why.** These additions touch games, groups, open games, matches and join requests, so the website needs the contract first.

**What to build.** In `api/openapi.yaml`:
- **Late time for games outside a group:** `GameInput.lateCancelHours` (for example 2, 6, 12, 24 or 48 hours before the start, or none). Group games keep the group's `lateAfter` (P12-S1).
- **Left late:** on the organiser's roster, a player who left after the late time is listed with `leftLate: true`, using the `late_cancel` attendance value of P12-S3. A player sees only their own.
- **Minimum to play** for a group: `minPlayers` in the sign-up settings, and a new `NotificationType` `not_enough_players` for the organiser at `closesAt`, plus `sign_up_reminder` for members who have not answered.
- **Players' levels:** `OpenGame.playersLevel` and `Match.playersLevel` with the lowest and highest level of the players already in the game's sport (no names), or `null`. This shows nothing new: the game sheet of a game open to everyone already shows each player's level to anyone signed in (`getGameDetail`). D24 leaves "what else other players see of a level" open, so the span is computed only from the levels the game sheet already shows.
- **Order:** Find a match results are ordered by how close the players' levels are to mine, then by time. It does not change who matches (D7).
- **Join requests:** `JoinRequest.player` gains `preferredPositionId` in the game's sport.

**Done when.**
- The contract lints and the Prism mock serves it, with a tennis singles and a padel example.
- Agent B has reviewed the pull request.

## STORY P13-S23 | Record late cancelling in games outside a group | backend | S | m5 | needs: P13-S22, P12-S3

**Source:** personas-tennis.md organise finding 3, personas-padel.md 2, personas-basketball.md 3, personas-football.md 5.
**Priority:** should

**Why.** Ad hoc games (a tennis single, a padel four booked once) have no group, but the organiser still needs to know who left at the last moment.

**What to build.**
- `lateCancelHours` on a game outside a group, set when creating or editing it, only for games with a day and time.
- Leaving after it sets `late_cancel` (P12-S3), which the organiser can change, for example when the player found their own replacement.
- Shown to the organiser and to the player themselves only (P13-Q7 for anything wider).

**Done when.**
- Integration tests cover leaving before and after the late time, editing the time, and that no other player can read it.

## STORY P13-S24 | Add a minimum to play and a sign-up reminder to group games | backend | S | m5 | needs: P13-S22, P12-S4, P13-Q5

**Source:** personas-football.md organise finding 1, personas-basketball.md 4, research-volleyball-organising.md pattern 7.
**Priority:** should

**Why.** At the deadline the organiser must decide whether to play or cancel, and members who forgot to answer should get one nudge first.

**What to build.**
- **`minPlayers`** in the group's sign-up settings, optional.
- **At `closesAt`,** when fewer members have a spot than the minimum, the organiser gets `not_enough_players`, and chooses to play anyway or cancel (cancelling as today, E3-S3). Players are told as today.
- **`sign_up_reminder`** once, at the time chosen in P13-Q5, to members who have not answered.

**Done when.**
- Integration tests with a fixed clock cover a group below the minimum, at the minimum, and the reminder going only to members without an answer.

## STORY P13-S25 | Show the span of players' levels, order matches by it and add the requester's position | backend | S | m5 | needs: P13-S22

**Source:** personas-padel.md organise finding 5, personas-tennis.md organise findings 1 and 2, personas-football.md 3, personas-basketball.md 7.
**Priority:** should

**Why.** D24's ranges are wide: a 2.0 and a 4.9 both match an Intermediate game. In a singles or a four, players want to see how strong the others are. Organisers vetting a stranger also want to know where they play.

**What to build.**
- `playersLevel` on open games and match results: the lowest and highest level of the players already in, in the game's sport. Unleveled players and guests are left out; `null` when none has a level.
- Find a match results ordered by the gap between my level and the middle of that span, then by time. With no level of mine, order by time.
- Who matches is unchanged (D7).
- `JoinRequest.player.preferredPositionId` in the game's sport, from the requester's `MySport`, for the organiser only.

**Done when.**
- Integration tests cover the span with unleveled players and guests, the order, a player with no level, and a join request carrying the preferred position.

## STORY P13-S26 | Build the late time and leaving late on the website | web | M | m5 | needs: P13-S22, E4-S8

**Source:** personas-tennis.md organise finding 3, personas-padel.md 2, personas-basketball.md 3.
**Priority:** should

**Why.** Players need to know when leaving counts as late before they leave, and the organiser needs to see it.

**What to build.**
- **In Organise and Edit** for a game outside a group: "Cancelling is late" with the choices from the contract, and none by default.
- **The Leave dialog** after the late time says so plainly ("Cancelling now counts as late"), like P12-S10.
- **The organiser sheet** marks "Left late" on that player, for the organiser only.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 cover setting the time, leaving before and after it, and the organiser's mark.

## STORY P13-S27 | Build the minimum to play on the website | web | S | m5 | needs: P13-S22, P12-S9

**Source:** personas-football.md organise finding 1, personas-basketball.md 4.
**Priority:** should

**Why.** The organiser sets the minimum once and answers the deadline question in one tap.

**What to build.**
- "Play with at least" in the group's sign-up settings (P12-S9), optional.
- The `not_enough_players` notification opens the organiser sheet with "Play anyway" and "Cancel the game" (with a confirm dialog).
- `sign_up_reminder` opens the game sheet's sign-up (P12-S10).
- Both new types appear in notification settings, with labels in Romanian and English (as P13-S62 does for the group types).

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 cover setting the minimum, both answers, and turning both types off.

## STORY P13-S28 | Show players' levels on game cards, match results and join requests | web | M | m5 | needs: P13-S22

**Source:** personas-padel.md organise finding 5, personas-tennis.md 1 and 2, personas-football.md 3 and 6, personas-basketball.md 7.
**Priority:** should

**Why.** Players choose a game by who is in it, and organisers vet a stranger by level and experience before saying yes.

**What to build.**
- **Game cards and match results:** "Players 2.8 to 3.4" when `playersLevel` is set.
- **Join request rows:** the level with its band name or "Unleveled", "from the survey", games played, and the preferred position (for example "Plays in goal"). In a two-player game, the organiser's own level next to it.
- **Copy** in Romanian and English, no middle dots: separate facts with commas or on their own lines.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 cover a card with and without a span and a request row, with nothing overflowing at 360 px and at 200% text zoom.

### Epic: Profile and settings

## STORY P13-S30 | Set the preferred position per sport and preselect it when joining | web | S | m5 | needs: E8-S3

**Source:** gaps-playtomic.md gap 7 (`ProfileSheetsClient.tsx` and `level-data.ts` always save `null`); personas-padel.md organise finding 6 (side), personas-football.md 3 (keeper), personas-basketball.md survey change 9.
**Priority:** should

**Why.** Other players see the preferred position, but nobody can set it. Padel players join on their side, keepers want to be found.

**What to build.**
- In Profile, a position picker per sport that has positions in `seed.json` (football, volleyball 6v6, basketball 5v5, padel sides), with "No preference".
- Stop sending `null` over an existing choice when adding a sport or after the survey.
- "Pick your position" on the game sheet preselects the preferred one when it is open.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 set a position, keep it after the survey, and see it preselected.

## STORY P13-S31 | Let people choose the language by hand | web | S | m5 | needs: E1-S6, P13-S34

**Source:** gaps-playtomic.md gap 14 (the website follows the browser on every page and keeps `Me.language` in step with it, as the description of `updateMe` in `api/openapi.yaml` says); D4 sets only the default.
**Priority:** should

**Why.** A Romanian with an English phone, or a student with a Romanian one, cannot choose today.

**What to build.**
- A language row in Profile settings: Română, English.
- Choosing sends `language` and `languageSetByHand: true` (P13-S34). From then on the website no longer overwrites `Me.language` from the browser, on any device, and the chosen language wins on every page and in emails and notifications. Without a choice, the website keeps following the browser as today. Signed out, the browser decides, as D4 says.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 switch the language and check it survives a reload and a new sign-in.

## STORY P13-S32 | Ask a new player on Home to add a sport | web | S | m5 | needs: E4-S5

**Source:** gaps-playtomic.md gap 16 (D3 removed "About you"; Home says nothing, so the feed's matching games, D10, have nothing to match on).
**Priority:** should

**Why.** A new player lands on Home with no sport and no level, and nothing tells them.

**What to build.**
- One card on Home until the player has at least one sport: one plain sentence and "Add a sport". It keeps D3: no sign-up step.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 see the card for a new account and not after adding a sport.

## STORY P13-S33 | Build the notification list | web | M | m5 | needs: P13-Q4, E9-S1

**Source:** gaps-playtomic.md gap 9 (`GET /api/v1/me/notifications` and mark read exist; no website code calls them).
**Priority:** should

**Why.** A player who refused push and email cannot see that they were accepted except by opening the game.

**What to build.**
- A notification list sheet with the unread count, opened from where P13-Q4 says. The prototype has no such screen, so the pull request shows screenshots and the team approves the layout.
- Each item opens what its notification opens; opening the list marks them read.
- Empty state, per AGENTS.md section 4: one or two plain sentences and one action, "Notification settings".

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 cover unread counts, opening an item and the empty state.

## STORY P13-S34 | Write the API contract for account settings, a chosen language and a calendar file per game | backend | S | m5 | needs: P13-S1

**Source:** gaps-playtomic.md gaps 10, 13 and 14.
**Priority:** should

**Why.** People cannot change their email or password while signed in, cannot keep a language other than their browser's, and only the invite page has "Add to calendar".

**What to build.** In `api/openapi.yaml`:
- `POST /api/v1/me/email` (new address, confirmed by a link to it, building on P13-S1);
- `PUT /api/v1/me/password` (the current one, or setting one for a Google-only account);
- `Me.signInMethods` described for display;
- `Me.languageSetByHand` (boolean, settable through `PATCH /api/v1/me`), and the `updateMe` description changed: the website keeps `language` in step with the browser only while `languageSetByHand` is false;
- `GET /api/v1/games/{gameId}/calendar.ics` for the organiser and players with a spot.

**Done when.**
- The contract lints and the Prism mock serves it.
- Agent B has reviewed the pull request.

## STORY P13-S35 | Change email and password while signed in, and keep a chosen language | backend | S | m5 | needs: P13-S34, P13-S2

**Source:** gaps-playtomic.md gaps 13 and 14.
**Priority:** should

**Why.** Account settings people expect from any app.

**What to build.**
- Changing the email sends a confirmation link to the new address; the old one stays until it is confirmed, and gets a notice. An address another account already uses is refused without saying which account.
- Changing the password needs the current one and ends other sessions. A Google-only account can set one.
- `languageSetByHand` stored on the account (Flyway migration, false for existing accounts) and returned on `Me`.

**Done when.**
- Integration tests cover both changes, a wrong current password, a Google-only account setting a password, an address already in use, and storing `languageSetByHand`.

## STORY P13-S36 | Build the Account sheet | web | S | m5 | needs: P13-S34

**Source:** gaps-playtomic.md gap 13 (Profile settings are Notifications, Delete account and Sign out only).
**Priority:** should

**Why.** People need to see how they sign in and change it.

**What to build.**
- An "Account" sheet in Profile settings: the email (change it), the password (change or set), and the sign-in methods linked.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 cover changing the email and the password.

## STORY P13-S37 | Serve a calendar file for each of my games | backend | S | m5 | needs: P13-S34, E3-S9

**Source:** gaps-playtomic.md gap 10 (Spond calendar sync).
**Priority:** should

**Why.** Players who join from open games or Find a match, and the organiser, never see "Add to calendar".

**What to build.**
- The calendar file of E3-S9 for the organiser and players with a spot, signed in, for games with a day and time.

**Done when.**
- Integration tests cover a player, the organiser, someone not in the game (404) and an untimed game.

## STORY P13-S38 | Add "Add to calendar" to the game sheet | web | S | m5 | needs: P13-S34

**Source:** gaps-playtomic.md gap 10.
**Priority:** should

**Why.** The same button as the invite page, wherever a player is.

**What to build.**
- "Add to calendar" on the game sheet once you have a spot, and on the organiser sheet.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 download the file from both sheets.

## STORY P13-S39 | Write the API contract for profile photos | backend | S | m5 | needs: P13-Q3, P13-S4

**Source:** gaps-playtomic.md gap 6 (`Me.avatarUrl` accepts any https address; nothing uploads or hosts a photo).
**Priority:** should

**Why.** Photos help strangers recognise each other at the court. Letting people type any address also loads pictures from anywhere.

**What to build.** In `api/openapi.yaml`:
- `PUT` and `DELETE /api/v1/me/photo` (an image upload with a size limit);
- `avatarUrl` no longer settable through `PATCH /api/v1/me`;
- a photo address on `PlayerSummary`, `PlayerProfile` and chat senders only where P13-Q3 allows.

**Done when.**
- The contract lints and the Prism mock serves it.
- Agent B has reviewed the pull request.

## STORY P13-S40 | Upload and serve profile photos | backend | M | m5 | needs: P13-S39, P13-S5

**Source:** gaps-playtomic.md gap 6.
**Priority:** should

**Why.** Photos must be safe to store and show: resized, and without the GPS position phone photos carry.

**What to build.**
- Upload with a size limit, resized on the server, metadata stripped, stored in our own storage (the S3-style storage of bug reports).
- Served only to the people P13-Q3 allows. Deleting the photo or the account deletes the file.
- A reported photo reaches the team like other reports (P13-S5).

**Done when.**
- Integration tests cover upload, the metadata being removed, the size limit, who can see it, and deletion.

## STORY P13-S41 | Build profile photos on the website | web | M | m5 | needs: P13-S39

**Source:** gaps-playtomic.md gap 6 (the `Avatar` draws the initial only).
**Priority:** should

**Why.** The other half of P13-S40.

**What to build.**
- Change and remove the photo in Profile.
- Show photos in avatars where the API sends them; the initial stays the fallback.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 upload, replace and remove a photo.

## STORY P13-S42 | Write the help page answers | team | S | m5 | needs:

**Source:** gaps-playtomic.md gap 15 (Playtomic player FAQ, Plei listing); the padel persona's "Book the court first, then invite".
**Priority:** should

**Why.** Nothing explains invite links, approvals, levels, "Unleveled", the cost split, that Courtal never moves money (D9) and that it does not book courts.

**What to build.**
- 8 to 10 questions and answers in English and Romanian, plain and short, following the copy rules. At least: how invite links work and the organiser's approval (D2), what a level is and "Unleveled" (D24, D7), the cost split and that Courtal never moves money (D9), that Courtal does not book courts and where to book instead (the venue sheet), how to report a player once P13-S6 exists, and how to delete the account.
- Answers describe only what Courtal does today and what the decisions say. No promises of features that are not built.
- Written in `docs/help-answers.md`, which the website story copies into its translation files.

**Done when.**
- `docs/help-answers.md` is merged, and a Romanian speaker on the team has reviewed the Romanian.

## STORY P13-S43 | Build the help page | web | S | m5 | needs: P13-S42

**Source:** gaps-playtomic.md gap 15.
**Priority:** should

**Why.** One place to point players and organisers to.

**What to build.**
- One help page in both languages, with the text of `docs/help-answers.md` (P13-S42), linked from Profile settings and the invite page, signed in and signed out.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 reach the page from both places.

### Epic: Late leavers and game notes, after the team decides

These wait for P13-Q6 and P13-Q8. If the answer is no, the stories are dropped.

## STORY P13-S44 | Write the API contract for keeping a late leaver in the cost split | backend | S | m5 | needs: P13-Q6, P13-S22

**Source:** personas-tennis.md organise finding 3, personas-padel.md 4, personas-football.md 4, personas-basketball.md 6, research-volleyball-organising.md pattern 4.
**Priority:** should

**Why.** In every sport, the others pay more when someone leaves late, because the share is the price divided by the filled spots (E10-S3).

**What to build.** In `api/openapi.yaml`:
- `CostSplitPlayer.lateLeaver` and a way for the organiser to include or leave out a player who left after the late time.
- The description says it is a request only, never a charge (D9), with the wording from P13-Q6.

**Done when.**
- The contract lints and the Prism mock serves it.
- Agent B has reviewed the pull request.

## STORY P13-S45 | Keep a late leaver in the cost split | backend | S | m5 | needs: P13-S44, E10-S3, P13-S23

**Source:** as P13-S44.
**Priority:** should

**Why.** The organiser decides; Courtal only works out the shares and sends the requests.

**What to build.**
- When included, the late leaver counts in the split and gets the payment request and reminders like a player; the Paid mark stays by hand (D9).
- Only players who left after the late time of a group (P12-S4) or a game (P13-S23) can be included.

**Done when.**
- Integration tests cover the split with and without the late leaver, and that an early leaver cannot be included.

## STORY P13-S46 | Build including a late leaver in the cost split | web | S | m5 | needs: P13-S44, E10-S4

**Source:** as P13-S44.
**Priority:** should

**Why.** The other half of P13-S45.

**What to build.**
- In "Split the cost", a late leaver shows with "Left late" and a switch to include them, and the shares update.
- The late leaver sees their request like any player.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 include and leave out a late leaver.

## STORY P13-S47 | Write the API contract for notes for players | backend | S | m5 | needs: P13-Q8, E3-S1

**Source:** personas-football.md organise finding 8, personas-basketball.md 11.
**Priority:** should

**Why.** Every pickup group writes down its rules (no slide tackles, to 11, winners stay, a light and a dark shirt), and today the chat is the only place.

**What to build.**
- An optional `notes` on `GameInput`, `GameDetail` and the public invite, up to a short length, in the organiser's own words.
- A validation problem when the text looks like a phone number, an email address or a link.

**Done when.**
- The contract lints and the Prism mock serves it.
- Agent B has reviewed the pull request.

## STORY P13-S48 | Store notes for players | backend | S | m5 | needs: P13-S47

**Source:** as P13-S47.
**Priority:** should

**Why.** The rule that no contact details appear anywhere applies to notes too.

**What to build.**
- The field, its length limit and the contact-details check.
- Notes reach the team through Report (P13-S5) like chat messages.

**Done when.**
- Integration tests cover saving, editing, the check, and that strangers see notes only where they see the game.

## STORY P13-S49 | Show notes for players | web | S | m5 | needs: P13-S47

**Source:** as P13-S47.
**Priority:** should

**Why.** The other half of P13-S48.

**What to build.**
- "Notes for players" in Organise and Edit, and on the game sheet and the invite page.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 add, edit and read a note, with long text wrapping at 360 px.

### Epic: Research, venues and beta measures

## STORY P13-S50 | Interview organisers and players in each sport | team | M | m5 | needs:

**Source:** the interview lists in personas-tennis.md open question 9, personas-padel.md 9 and 10, personas-football.md 9, personas-basketball.md section 6, research-volleyball-organising.md "Open questions worth asking real organisers".
**Priority:** should

**Why.** Only one volleyball organiser has been interviewed. The tennis, padel, football and basketball personas are desk research, and their confidence is low to medium.

**What to build.**
- 3 to 5 organisers and 1 or 2 players per sport in Cluj, using each file's questions: how they fill a dropout, who pays when someone leaves late, minimums, keepers or setters, women's and mixed games, winter.
- 3 to 5 more volleyball organisers, to check whether the rotation is common.
- Each person agrees to the notes being kept. No names, phone numbers or other contact details go into the notes.
- A person checks Playtomic's exact rules (24 hours, 10 minutes, 85%, 12 hours, from personas-padel.md section 1) in a browser, since they came from search results.

**Done when.**
- The notes are in `kit/docs/research/`, next to the volleyball interview, with names left out. This story changes `kit/`, so the team approves its pull request (AGENTS.md section 2).
- The persona files' confidence lines are updated, and any answer that settles one of P13-Q6, P13-Q13, P13-Q14, P13-Q16 or P13-Q18 is noted on that question.

## STORY P13-S51 | Collect venue surface, cover, lights and booking rules | team | M | m5 | needs: E7-S8

**Source:** personas-tennis.md organise finding 7, personas-football.md 9, persona-volleyball.md (hall pains), gaps-playtomic.md gap 21.
**Priority:** should

**Why.** Romanian tennis courts are mostly clay and only covered courts work in winter. Free city pitches need an ID and allow one booking a week per sport. None of this is on the venue sheet.

**What to build.** During the venue review (E7-S10):
- for tennis and padel venues, the surface, whether courts are covered or indoor in winter, and floodlights;
- for halls and pitches, indoor or outdoor;
- free city pitches' booking rules in the venue's booking note.
From the venues' own pages, OpenStreetMap or by asking them; never from Google (D5, D25). Until P13-S59, the details go in the booking note, which the venue sheet already shows.

Where the data goes:
- the 47 Cluj-Napoca venues of COURTAL-85 live in `kit/data/seed.json`, so their changes are a pull request the team approves (AGENTS.md section 2);
- the venues across the country live in the backend's venue data (E7-S8), so the team sends the changes to agent A, as in E7-S10.

**Done when.**
- Every tennis and padel venue in Cluj-Napoca, and every football pitch with free city booking, has these details or is marked unknown, each with its source.

## STORY P13-S52 | Choose the numbers that show how the beta is going | team | S | m5 | needs:

**Source:** gaps-playtomic.md gap 18 (E11-S8 measures errors, not the product).
**Priority:** should

**Why.** The beta's purpose is to learn.

**What to build.**
- Pick five or six numbers, for example games created, games that fill, joins through a link, requests that get a match, groups with a weekly game.
- Each number is a count over a week from data Courtal already stores, never about one named person.
- Pick the team address the weekly email goes to.

**Done when.**
- The list and the address are written in `docs/beta-measures.md` and handed to agent A.

## STORY P13-S53 | Compute the beta numbers each week | backend | S | m5 | needs: P13-S52

**Source:** gaps-playtomic.md gap 18.
**Priority:** should

**Why.** Numbers from data we already hold.

**What to build.**
- A weekly scheduled job, safe to run twice, that computes P13-S52's numbers from the database and emails them to the address in `docs/beta-measures.md`, through the existing mail setup (D13). The address comes from configuration, not code.
- Counts only: no names, emails or ids in the email.
- No tracking scripts, so no cookie notice is needed (E11-S6).

**Done when.**
- Tests cover each number on seeded data, and the first report reaches the team.

## Later

### Epic: After the beta

## STORY P13-S54 | Write the API contract for the level filter, badge notifications and venue details | backend | S | m5 | needs: E4-S1, E7-S6

**Source:** gaps-playtomic.md gaps 21, 22 and 23.
**Priority:** later

**Why.** Small additions people coming from other apps notice.

**What to build.** In `api/openapi.yaml`:
- `GET /api/v1/open-games` gains a `myLevel` filter (D7's level rule: my level inside the game's range, Beginner games only when I have none). Other weeks need no change: the endpoint already takes any `from` and `to` dates;
- `NotificationType` `badge_earned`, push off by default;
- `VenueDetail` gains optional surface, covered or indoor, and floodlights, and `GET /api/v1/venues` filters on them.

**Done when.**
- The contract lints and the Prism mock serves it.
- Agent B has reviewed the pull request.

## STORY P13-S55 | Filter open games by my level | backend | S | m5 | needs: P13-S54

**Source:** gaps-playtomic.md gap 22 (Plei listing).
**Priority:** later

**Why.** The Games tab shows every level.

**What to build.** The `myLevel` filter of P13-S54, using D7's level rule, in the game's sport.

**Done when.**
- Integration tests cover the filter for a player with a level, a player with levels in two sports, and an unleveled player (Beginner games only, D7).

## STORY P13-S56 | Build the Games tab filters | web | S | m5 | needs: P13-S54

**Source:** gaps-playtomic.md gap 22.
**Priority:** later

**Why.** The other half of P13-S55.

**What to build.**
- A "My level" chip on the Games tab, next to the sport chips, using `myLevel`.
- "Next week" on the Games tab, which asks the existing `from` and `to` for the next 7 days; this part needs no API change and can be built at once.
- Dates are computed from today in Europe/Bucharest, never from the prototype's fixed week.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 use both, with the clock fixed across a week boundary.

## STORY P13-S57 | Notify players when they earn a badge | backend | S | m5 | needs: P13-S54, E8-S2

**Source:** gaps-playtomic.md gap 23 (E8-S2 planned it; `GameNotifications` does not listen to `BadgeEarned`).
**Priority:** later

**Why.** E8-S2 already promised it.

**What to build.** A low-key `badge_earned` notification, push off by default, in both languages. `GameNotifications` listens to `BadgeEarned`.

**Done when.**
- Integration tests cover the notification and its default setting.

## STORY P13-S63 | Show the badge notification in the settings | web | S | m5 | needs: P13-S54, E9-S3

**Source:** review: P13-S57 adds `badge_earned`, and the website shows only the types in its own list (`SHOWN_TYPES`, gaps-playtomic.md gap 8).
**Priority:** later

**Why.** Without it the new type cannot be turned on, since push is off by default.

**What to build.**
- `badge_earned` in notification settings, with labels in Romanian and English and push off by default.
- Its tap opens the Profile tab at the badges.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 turn it on and off and follow the tap.

## STORY P13-S58 | Link each notification email to its setting | backend | S | m5 | needs: E9-S2

**Source:** gaps-playtomic.md gap 26 (Google email sender guidelines; transactional mail is exempt, so this is a courtesy).
**Priority:** later

**Why.** Easier than the words that say where to turn emails off today.

**What to build.** A link straight to the notification settings in each notification email.

**Done when.**
- Tests check the link in each email type, in both languages.

## STORY P13-S59 | Serve venue surface, cover and lights | backend | S | m5 | needs: P13-S54, P13-S51

**Source:** personas-tennis.md organise finding 7, gaps-playtomic.md gap 21.
**Priority:** later

**Why.** Players choose clay or hard, and covered courts in winter.

**What to build.** The venue fields and filters of P13-S54, loaded from the team's data. Unknown stays empty; nothing is guessed.

**Done when.**
- Integration tests cover the fields and the filters with unknown values.

## STORY P13-S60 | Show venue surface, cover and lights and filter by them | web | M | m5 | needs: P13-S54

**Source:** as P13-S59.
**Priority:** later

**Why.** The other half of P13-S59.

**What to build.** The details on the venue sheet, and filters on the Courts tab.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 cover a venue with and without the details, and each filter.

## 4. Ideas not turned into stories

Recorded so they are not lost. Each needs organisers' views (P13-S50) or a decision first.

- Showing who plays with whom in tennis doubles (personas-tennis.md finding 6).
- A "Rained off" cancel reason, useful only if a dropout history (F8) is ever decided (personas-tennis.md finding 8).
- "Make teams" from levels with keepers split, for 11 or 13 players (personas-football.md finding 10).
- The padel hint in Organise, "Book the court first, then invite" (personas-padel.md finding 12). It is in the help page answers (P13-S42) for now.
- Saving favourite venues (gaps-playtomic.md gap 21).
- Showing an NTRP equivalent for tennis: not proposed, since no official conversion exists (personas-tennis.md open question 10).
- Two price tiers in the cost split, members and drop-ins (research-volleyball-organising.md pattern 8, personas-basketball.md finding 6). It would stay a request only (D9), but it changes the spec's split, like P13-Q6.
- The P1 and P2 features of the volleyball interview (F6 to F13: trial games, guests and handing over a spot, a dropout history, co-organisers, holiday pauses, inactivity checks, the hall sheet, tournaments). D12 leaves them undecided; gaps-playtomic.md gap 19 (co-organisers) waits for the same decision.

## 5. Review notes

Reviewed on 15 December 2026 against `docs/decisions.md` on `main` (D1 to D28), AGENTS.md, `docs/backlog/*.md`, `docs/agent-assignments.md`, `api/openapi.yaml` on `main`, `kit/data/seed.json` and the input files. No story contradicts a decision; the ideas that would (Q11 to Q13, Q16, Q17, Q21) stay as decision lines. The 13 D12 stories were checked line by line against `stories-d12.md` and are unchanged.

What changed:
- **Removed as duplicates.** P13-S29 (E6-S2, COURTAL-82, already runs matching when a game is created and tests it) and P13-S61 (the same thing as P13-Q19; the question now says its answer goes into COURTAL-126's description).
- **Added, missing from the list.**
  - P13-S62 (web, must for beta): the seven group notification types of P12-S1 in the settings, and where their taps go. No P12 website story did this, and the website only shows types in its own list.
  - P13-S63 (web, later): the `badge_earned` setting, the website half of P13-S57.
- **Gaps inside stories filled.**
  - P13-S11 also renders the new chat system keys `player_left` and `player_joined`, which the website writes from the key, and sends `confirm_reminder` taps to the weekly confirm.
  - P13-S25 now builds `JoinRequest.player.preferredPositionId`, which P13-S22 put in the contract and P13-S28 shows, but no backend story built.
  - P13-S27 adds `not_enough_players` and `sign_up_reminder` to the settings.
  - Choosing the language by hand (P13-S31) needs a contract change, since `updateMe` says the website keeps `language` in step with the browser: `Me.languageSetByHand` in P13-S34, stored in P13-S35. P13-S31 now needs P13-S34.
  - P13-S12 adds the floor for active beginners (cross-sport finding 6), which no survey story but tennis covered.
  - P13-Q13 covers volleyball setters as well as football keepers; the sport table says where volleyball lands.
- **Fixed against existing code.** `GET /api/v1/open-games` already takes any `from` and `to`, so P13-S54 and P13-S55 drop "any week" and P13-S56 builds "Next week" with no API change.
- **AGENTS.md rules.**
  - One "Done when, for every story" line in "How to read this" carries section 7 (tests at every phone size, 200% zoom, accessibility, privacy, Romanian review) and asks for screenshots and team approval of screens the prototype does not have.
  - P13-S33's empty state now has one action, as section 4 asks.
  - P13-S50 says it changes `kit/`, so the team approves its pull request (section 2), and asks for consent and no contact details in the notes. P13-S21 likewise.
  - D27 noted: agents may merge their own pull requests, contract pull requests still wait for agent B.
- **No invented facts.** P13-S7 no longer implies a contact address exists; it waits for the one the team gives with E11-S6, and needs D15. P13-S52 and P13-S53 name where the measures and the team address are written (`docs/beta-measures.md`), send counts only and take the address from configuration. Every number left in the file (pool sizes, clay courts, free city pitch rules, the 20 minutes a week, Playtomic's rules) was traced to its input file and that file's source.
- **Concrete enough to build.** P13-S42 lists the minimum answers and where the text lives (`docs/help-answers.md`); P13-S43 uses it. P13-S51 says where venue data goes: the 47 Cluj-Napoca venues in `kit/data/seed.json` with the team's approval, the national ones through agent A as in E7-S10. P13-S35 refuses an address already in use without naming the account.
- **Process.** The phase 1 research files and simulation scripts must be committed with the backlog pull request, since Source lines and the survey stories' Done when depend on them.
- **Ideas list.** Added two price tiers in the cost split and the undecided P1 and P2 interview features (F6 to F13).
- **Counts.** 74 stories: 25 must for beta, 41 should, 8 later. By owner: backend 34, web 29, team 11. Decisions: P13-Q1 to P13-Q25, unchanged in number.

Checked and left as they are:
- Every gap in `gaps-playtomic.md` (1 to 26) and every organise finding in the four persona files lands in a story, a decision line, "Already covered" or the ideas list.
- All five sports have a survey story (P13-S16 to P13-S20); D12's F1 to F5 are P12-S1 to P12-S13 for every sport.
- Showing the span of players' levels (P13-S22, P13-S25, P13-S28) shows nothing new to strangers: `getGameDetail` already shows each player's level to anyone signed in for a game open to everyone. The contract story now says so, given that D24 leaves "what else other players see of a level" open.
