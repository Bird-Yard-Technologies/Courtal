# EPIC E13 | Groups and fair sign-up (D12) | m5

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

**Why.** A replacement only works if the offer is quick to take from a notification on the phone (F4).

**What to build.**
- **The `spot_offer` notification** opens the game sheet with the offer at the top: the game, the position, and "Take the spot", with when the offer ends.
- **Taking it:** "You're in" and the game's chat opens to them. When someone else was first: "Someone took this spot first." and the offer disappears.
- **An expired offer** shows a plain line and no button.

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 cover taking a spot, losing it to someone faster, and an expired offer.

## STORY P12-S13 | Build the attendance and payments list | web | M | m5 | needs: P12-S1, E10-S4

**Why.** Organisers want one list after the game: who came and who paid. It replaces the notepad they check against their bank app (F5).

**What to build.**
- **On the organiser sheet,** from the game's start, "Split the cost" (E10-S4) becomes one list: each player with Came, Did not come or Cancelled late, and Paid / Not paid. "Send payment requests" and "Send a reminder" stay as they are.
- **On the group sheet,** for the organiser: "Not paid yet", each member with their unpaid games, the amounts and the total, and Paid on each game.
- **A player** sees only their own amount, method and status, as in E10-S4.
- **Copy** says what Courtal does and does not do: it sends requests and keeps the list; the money goes from player to organiser outside Courtal (D9).

**Done when.**
- Playwright tests at every size in AGENTS.md section 7 mark a no-show, mark players as paid from the game and from the group, and check a player cannot see others' attendance.
