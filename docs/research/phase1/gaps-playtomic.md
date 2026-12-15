# What Courtal is missing compared with Playtomic and similar apps

Desk research and code check for a complete, polished beta. Done on 15 December 2026.

## How to read this

- **Compared with:** Playtomic, Sportya, Spond, Plei, MATCHi, TeamSnap and Meetup, from their help pages, store listings and product pages. Apple's App Store rules are added where they set a hard requirement for the later iOS app.
- **Checked in Courtal:** `kit/docs/01-product-spec.md`, `docs/decisions.md`, `api/openapi.yaml`, the backend under `backend/src/main/java/app/courtal`, the website under `web/src` (routes, features, `i18n/en.json`), `docs/backlog/*.md` and `docs/agent-assignments.md`. Each gap says where.
- **A gap is listed only** when the feature is really missing or clearly incomplete. Things already in the backlog (Apple sign-in COURTAL-52, the cost split screen COURTAL-94, monitoring COURTAL-102, the quality pass COURTAL-105, trust and level changes after games COURTAL-126) are not repeated.
- **Decisions respected:** no court booking and no money through Courtal (D9), public games keep a day and time (D22 is still open, nothing here depends on it), no Google data is stored (D25, D5). Where an idea touches an open decision (D12, D15) or extends a settled one (D7), it is written as a question for the team, with owner `team`.
- **Patterns only.** Nothing here copies another app's wording or design.
- **Sources that could not be read:** Playtomic's player help site (playerhelp.playtomic.com) and Meetup's help site answer 403 to my tools, so for those I rely on the search engine's summaries of the article, and give the article's address. Reddit and Facebook were not used. Sportya's site (sportya.net) was readable; no Sportya help pages turned up.
- **Priority:** *must for beta* means the beta is unsafe, misleading or legally weak without it. *Should* means a player or organiser coming from these apps will notice it is missing. *Later* means after the beta.
- **Size:** S is up to about two days for one agent, M up to a week, L more than a week.

## Summary table

| # | Gap | Owner | Size | Priority | Main sources |
|---|---|---|---|---|---|
| 1 | Email sign-up is never verified, and Google sign-in then merges into that account | backend+web | M | must for beta | [USENIX 2022, pre-hijacked accounts](https://www.usenix.org/conference/usenixsecurity22/presentation/sudhodanan), [MSRC](https://msrc.microsoft.com/blog/2022/05/pre-hijacking-attacks) |
| 2 | The organiser is not told when a player leaves or joins straight from the link, and a removed player is not told either | backend | S | must for beta | [Spond event features](https://help.spond.com/app/en/articles/129730-features-in-events), [Meetup attendees](https://help.meetup.com/hc/en-us/articles/9389668230541) |
| 3 | No reminder before a game | backend+web | M | must for beta | [Meetup notifications](https://help.meetup.com/hc/en-us/articles/40708711818637-What-notifications-Meetup-can-send), [Spond event features](https://help.spond.com/app/en/articles/129730-features-in-events), [TeamSnap reminders](https://helpme.teamsnap.com/article/258-send-availability-reminders) |
| 4 | No way to report or block a player, or report a chat message | backend+web | M | must for beta | [Playtomic block and report](https://playerhelp.playtomic.com/hc/en-gb/articles/19831797811729-How-to-block-and-or-report-a-Player), [Apple guideline 1.2](https://developer.apple.com/app-store/review/guidelines/) |
| 5 | No privacy policy, terms or contact address anywhere on the website | web | S | must for beta | [Apple guideline 1.2](https://developer.apple.com/app-store/review/guidelines/), [GDPR Art. 13](https://gdpr-info.eu/art-13-gdpr/) |
| 6 | No profile photo upload (the API stores an `avatarUrl`, nothing uploads one) | backend+web | M | should | [Playtomic change your info](https://playerhelp.playtomic.com/hc/en-gb/articles/19832098474129-How-to-change-your-personal-info) |
| 7 | The preferred position can never be set, although other players see it | web | S | should | [Playtomic profile sections](https://playerhelp.playtomic.com/hc/en-gb/articles/19831576375313) |
| 8 | Notification settings hide four of the ten types, two of them for features that are live | web | S | should | [Playtomic store listing](https://apps.apple.com/ro/app/playtomic/id1242321076), [TeamSnap preferences](https://helpme.teamsnap.com/article/271-manage-personal-notification-preferences) |
| 9 | The in-app notification list exists in the API but the website never shows it | web | M | should | [Meetup notifications](https://help.meetup.com/hc/en-us/articles/40708711818637-What-notifications-Meetup-can-send) |
| 10 | "Add to calendar" only on the invite page, not in the game sheet | backend+web | S | should | [Spond calendar sync](https://help.spond.com/app/en/articles/115529-calendar-synchronisation) |
| 11 | No waiting list when a game or position is full | team | M | should | [Spond event features](https://help.spond.com/app/en/articles/129730-features-in-events), [Meetup waitlist](https://help.meetup.com/hc/en-us/articles/41229648295181-How-to-Join-an-Event-Waitlist-on-Meetup), [MATCHi reviews](https://apps.apple.com/se/app/matchi/id720782039?l=en-GB) |
| 12 | Two players with matching requests are never matched with each other | team | L | should | [Sportya](https://sportya.net/en), [Playtomic store listing](https://apps.apple.com/ro/app/playtomic/id1242321076) |
| 13 | No change of email or password while signed in, and sign-in methods are not shown | backend+web | S | should | [Playtomic change your info](https://playerhelp.playtomic.com/hc/en-gb/articles/19832098474129-How-to-change-your-personal-info) |
| 14 | No way to choose the language by hand | web | S | should | D4 in `docs/decisions.md` |
| 15 | No help page or FAQ | web | S | should | [Plei store listing](https://apps.apple.com/us/app/id1225575821), [Playtomic player FAQ](https://playerhelp.playtomic.com/hc/en-gb/articles/19831519179281-FAQ-Players-Playtomic) |
| 16 | A new player is never asked on Home to add their sports and level | web | S | should | [Playtomic create your account](https://playerhelp.playtomic.com/hc/en-gb/articles/19831938095633-How-to-create-your-account-in-Playtomic) |
| 17 | No copy of my data (access and portability) | team | S | should | [GDPR Art. 15](https://gdpr-info.eu/art-15-gdpr/), [GDPR Art. 20](https://gdpr-info.eu/art-20-gdpr/) |
| 18 | No numbers on how the beta is going | team | S | should | E11-S8 in `docs/backlog/04-...md` |
| 19 | Groups of regulars and co-organisers | team | L | should | [Spond event features](https://help.spond.com/app/en/articles/129730-features-in-events), [Meetup leadership roles](https://help.meetup.com/hc/ja/articles/360002879411) |
| 20 | Attendance and no-shows | team | M | later | [Meetup attendees](https://help.meetup.com/hc/en-us/articles/9389668230541), [Playtomic no-shows](https://playerhelp.playtomic.com/hc/en-gb/articles/43240624037393) |
| 21 | Venue details players filter on (indoor or outdoor, surface, lights, hours) and favourite venues | team | M | later | [MATCHi store listing](https://apps.apple.com/se/app/matchi/id720782039?l=en-GB), persona notes |
| 22 | Games tab cannot filter by level and shows one week only | backend+web | S | later | [Plei store listing](https://apps.apple.com/us/app/id1225575821) |
| 23 | No badge notification, although the badge story planned one | backend | S | later | E8-S2 in `docs/backlog/04-...md` |
| 24 | Match results and scores | team | L | later | [Playtomic upload results](https://playerhelp.playtomic.com/hc/en-gb/articles/19831532392081-How-to-upload-results-from-matches-played-outside-Playtomic) |
| 25 | Players cannot pass an open game on to a friend | team | S | later | [Plei store listing](https://apps.apple.com/us/app/id1225575821) |
| 26 | Notification emails have no direct link to their setting | backend | S | later | [Google sender FAQ](https://support.google.com/mail/answer/14229414?hl=en) |

---

## The gaps in detail

### 1. Email sign-up is never verified, and Google sign-in then merges into that account

- **What others do.** The usual rule is to prove that a person owns an email address before the account can be used or linked. A 2022 study of 75 popular services found 35 open to "account pre-hijacking". The most common form, the classic-federated merge, works like this: the attacker signs up with the victim's email and a password, the victim later signs in with Google, and the service merges the two, so the attacker keeps a way in. *Sources:* [USENIX Security 2022 paper](https://www.usenix.org/conference/usenixsecurity22/presentation/sudhodanan), [Microsoft MSRC summary](https://msrc.microsoft.com/blog/2022/05/pre-hijacking-attacks).
- **Courtal today.**
  - `POST /api/v1/auth/sign-up` returns a session straight away. No email is sent and nothing records whether the address was confirmed. Checked: `api/openapi.yaml` lines 111 to 153, `backend/.../auth/AuthService.java`, E2-S3 in `docs/backlog/02-accounts-and-core-loop.md`.
  - `AuthService.signInWithGoogle` links Google to any existing account with the same email when Google says the email is verified (lines 87 to 124). It does not check that the existing account ever proved the address, and it does not end that account's password or sessions. This is exactly the merge described above.
  - Notification emails go to the unconfirmed address too, through the team's Google Workspace relay (D13), so typos or someone else's address put the domain's reputation at risk.
- **Proposal.**
  - After email sign-up, send a confirmation link. Reuse the password reset token design (single use, stored hashed, 1 hour).
  - Store when the email was confirmed. Until then, send no notification emails, and show one plain line in the app asking to confirm.
  - When Google signs in to an account whose email was never confirmed, do not keep the old password: either refuse with a clear message, or link and then remove the password and sign out every other session. The team picks which.
  - Website: the confirmation page, the reminder line, and "Send the link again".
- **Owner, size, priority:** backend+web, M, **must for beta**.

### 2. The organiser is not told when a player leaves or joins straight from the link, and a removed player is not told either

- **What others do.** Spond pushes a message to the next person when someone withdraws. Meetup shows hosts a live list of who is going. Organisers expect to hear about dropouts at once, because a dropout means finding someone else. *Sources:* [Spond, features in events](https://help.spond.com/app/en/articles/129730-features-in-events), [Meetup, manage attendees](https://help.meetup.com/hc/en-us/articles/9389668230541). The Cluj volleyball persona names last-minute cancellations as his first pain (`docs/research/phase1/persona-volleyball.md`).
- **Courtal today.**
  - The backend publishes `PlayerLeft`, `PlayerJoined` and `PlayerRemoved` (`backend/.../game/GameEvents.java` lines 44 to 58). `GameNotifications.java` listens to none of them. Only the chat roster is updated (`ChatLifecycle.java` lines 54 to 72), with no system message in the chat.
  - The `NotificationType` enum has no type for them (`api/openapi.yaml` line 3305).
  - The website promises otherwise. The Leave dialog says "{name} gets a message and your spot opens up." (`web/src/i18n/en.json`, `profile.leaveBody`). This text is not true today.
  - A player the organiser removes finds out only when the game disappears from their list.
- **Proposal.**
  - Add notification types for "a player left your game", "a player joined your game" (instant link joins, decision D2) and "you were removed from a game", with settings like the others. Group bursts as the chat does.
  - Add matching system messages in the game chat, so the group sees the spot is open again.
  - The website then shows the new types in the settings (see gap 8).
- **Owner, size, priority:** backend, S (plus a small web follow-up for the setting labels), **must for beta**.

### 3. No reminder before a game

- **What others do.** Reminders before the event are standard. Meetup sends timed reminders to people who said yes. Spond reminds people who have not answered, 48 hours after the invite or 48 hours before the start. TeamSnap sends a reminder two days before each game by default, and each member can change or turn it off. *Sources:* [Meetup notifications](https://help.meetup.com/hc/en-us/articles/40708711818637-What-notifications-Meetup-can-send), [Spond, features in events](https://help.spond.com/app/en/articles/129730-features-in-events), [TeamSnap availability reminders](https://helpme.teamsnap.com/article/258-send-availability-reminders), [TeamSnap personal preferences](https://helpme.teamsnap.com/article/271-manage-personal-notification-preferences).
- **Courtal today.**
  - No reminder type exists (`NotificationType` in `api/openapi.yaml`). The scheduled jobs are the chat closer, the game finisher, the series scheduler and the notification delivery only (`@Scheduled` in the backend).
  - `docs/implementation-plan.md` line 33 lists "reminders" among the background jobs, but no story builds them.
  - Players of a repeating game who have not confirmed this week (`to_confirm`, D8) are asked once, when the game is created, and never again.
- **Proposal.**
  - A reminder to every accepted player and the organiser before the game, with its own push and email setting. The team picks the time (for example the evening before, or a few hours before).
  - For repeating games, one reminder to players still `to_confirm`, and a line to the organiser with how many have not confirmed.
  - No reminder for games without a set time.
- **Owner, size, priority:** backend+web, M, **must for beta**.

### 4. No way to report or block a player, or report a chat message

- **What others do.** Playtomic lets a player block or report another from their profile, and lists blocked accounts under privacy settings. Apple's guideline 1.2 requires any app with user content (Courtal has chat, names and, with gap 6, photos) to have a way to report offensive content, a way to block abusive users, a filter, and published contact details. *Sources:* [Playtomic, block and report a player](https://playerhelp.playtomic.com/hc/en-gb/articles/19831797811729-How-to-block-and-or-report-a-Player), [Apple App Review Guidelines 1.2](https://developer.apple.com/app-store/review/guidelines/).
- **Courtal today.** Nothing in the contract, backend or website. The only channel is the bug report ("Something not working?"), which is about the app, not about people. Public games put strangers in the same chat (decision D2), so the beta will need this. Checked: `api/openapi.yaml`, `web/src/features/game/PlayerSheet.tsx`, `web/src/features/chat/ChatSheet.tsx`, the backlog.
- **Proposal.**
  - "Report" on a player's profile sheet and on a chat message, with a short reason and optional text. Reports reach the team the way "Blocks me" bug reports do (emailed, D13).
  - "Block" on a player's profile sheet.
  - A way for the team to suspend an account.
  - **Question for the team:** what blocking does in Courtal. For example: the blocked person's join requests to my games are declined without notice, and we are never matched or shown each other's open games. The team should write the rule before agent A builds it.
- **Owner, size, priority:** backend+web, M, **must for beta**.

### 5. No privacy policy, terms or contact address anywhere on the website

- **What others do.** Every app compared links its privacy policy and terms from sign-up and settings. GDPR Article 13 requires telling people what is collected when it is collected, and Apple 1.2 requires contact details people can find. *Sources:* [GDPR Art. 13](https://gdpr-info.eu/art-13-gdpr/), [Apple guideline 1.2](https://developer.apple.com/app-store/review/guidelines/), [Playtomic privacy policy](https://playtomic.com/privacy-policy).
- **Courtal today.**
  - No privacy, terms or contact text in `web/src/i18n/en.json` and no route for them under `web/src/app/[lang]`. Sign-up has no line about them.
  - E11-S6 (team) writes the documents and says they are "linked from sign-up and Profile", but no website story builds the pages or the links. D15 is open.
  - D5 and D25 already need the policy to cover the player's stored location and the Google map.
- **Proposal.** A website story: privacy and terms pages in both languages, a line under the sign-up buttons linking to them, links in Profile settings and on the invite page, and a contact address. It waits for the documents from E11-S6.
- **Owner, size, priority:** web, S, **must for beta** (content from the team under D15).

### 6. No profile photo upload

- **What others do.** Playtomic, Spond, Meetup and Plei all show player photos. Playtomic lets players replace their picture from the profile (it cannot be removed, only replaced). Photos help strangers recognise each other at the court. *Source:* [Playtomic, change your personal info](https://playerhelp.playtomic.com/hc/en-gb/articles/19832098474129-How-to-change-your-personal-info).
- **Courtal today.**
  - `Me.avatarUrl` exists, and `PATCH /api/v1/me` accepts any https address for it (`api/openapi.yaml` lines 4289 and 4457). Nothing uploads a picture, and nothing hosts one.
  - The website's `Avatar` draws the initial only (`web/src/features/profile/ProfileScreen.tsx` line 146).
  - `PlayerProfile` and chat senders carry no photo, so other players could not see one anyway.
  - The backend already has S3-style storage for bug report screenshots (`backend/.../common/storage`, `bugreport/BugReports.java`), which an upload could reuse.
- **Proposal.**
  - An upload endpoint: size limit, resized on the server, metadata stripped (phone photos carry the GPS position), stored in our own storage. Remove the free https field, so no page loads pictures from addresses people type.
  - Change and remove in Profile.
  - **Question for the team (D15):** who sees the photo. For example, only people in the same game and organisers looking at a join request. It also needs the report path from gap 4.
- **Owner, size, priority:** backend+web, M, **should**.

### 7. The preferred position can never be set, although other players see it

- **What others do.** Playtomic's profile has player preferences: best hand, court position, match type and preferred times. *Source:* [Playtomic, sections of the player profile](https://playerhelp.playtomic.com/hc/en-gb/articles/19831576375313).
- **Courtal today.**
  - The API stores `preferredPositionId` per sport (`MySport`), and the player sheet shows it to others (`web/src/features/game/detail.ts` line 204, spec 4.14).
  - The website always saves `preferredPositionId: null`: when adding a sport (`ProfileSheetsClient.tsx` line 101) and after the survey (`level-data.ts` line 85). So it is always empty.
- **Proposal.** In Profile, a position picker per sport, for sports with positions (football, volleyball 6v6, basketball 5v5, padel sides, from `seed.json` `POSITIONS`). Preferred hand is not in the seed; leave it for later.
- **Owner, size, priority:** web, S, **should**.

### 8. Notification settings hide four of the ten types

- **What others do.** Players choose which alerts they get, per kind. *Sources:* [Playtomic store listing](https://apps.apple.com/ro/app/playtomic/id1242321076), [TeamSnap personal preferences](https://helpme.teamsnap.com/article/271-manage-personal-notification-preferences).
- **Courtal today.** The backend has ten types. The website lists six (`SHOWN_TYPES` in `web/src/features/notifications/push-support.ts`). Its comment says the others belong to features "the website does not have yet", but Find a match results (COURTAL-84) and repeating games (COURTAL-92) are Done. So `match_found` and `next_occurrence` arrive and cannot be turned off. The payment types wait for COURTAL-94.
- **Proposal.** Show `match_found` and `next_occurrence` now with labels in both languages; add the payment types with COURTAL-94, and the new types from gaps 2 and 3 when they exist.
- **Owner, size, priority:** web, S, **should**.

### 9. The in-app notification list is never shown

- **What others do.** Meetup and Playtomic keep a list of past notifications in the app, so a missed push is not lost. *Source:* [Meetup notifications](https://help.meetup.com/hc/en-us/articles/40708711818637-What-notifications-Meetup-can-send).
- **Courtal today.** `GET /api/v1/me/notifications` and "mark read" exist and work (E9-S1, COURTAL-78 Done). No website code calls them (searched `web/src`). A player who refused push and email has no way to see that they were accepted, except by opening the game.
- **Proposal.** A notification list sheet with the unread count, opened from the header. The prototype has no such screen (the header has the chat icon only), so the team should approve where it goes before agent B builds it.
- **Owner, size, priority:** web, M, **should**.

### 10. "Add to calendar" only on the invite page

- **What others do.** Spond syncs every event to the phone's calendar. Meetup and TeamSnap offer calendar links on every event. *Source:* [Spond, calendar synchronisation](https://help.spond.com/app/en/articles/115529-calendar-synchronisation).
- **Courtal today.** The only calendar file is `GET /api/v1/public/invites/{code}/calendar.ics` (`api/openapi.yaml` line 793), and only the invite page shows "Add to calendar" (`web/src/features/invite/InviteView.tsx`). Players who join from open games or Find a match, and the organiser, never see it. The game sheet has no calendar button.
- **Proposal.** A calendar file per game for its members (signed in), and "Add to calendar" in the game sheet once you are in, and in the organiser sheet. A subscribable feed of all my games can come later.
- **Owner, size, priority:** backend+web, S, **should**.

### 11. No waiting list when a game or position is full

- **What others do.** The default almost everywhere. Spond caps an event, puts later sign-ups on a waiting list and offers a freed spot to the first in line by push. Meetup has a waitlist the host can promote from. MATCHi reviewers complain that its app lacks one. *Sources:* [Spond, features in events](https://help.spond.com/app/en/articles/129730-features-in-events), [Meetup, join a waitlist](https://help.meetup.com/hc/en-us/articles/41229648295181-How-to-Join-an-Event-Waitlist-on-Meetup), [MATCHi App Store listing](https://apps.apple.com/se/app/matchi/id720782039?l=en-GB), and the volleyball research (`docs/research/phase1/research-volleyball-organising.md`, section 1).
- **Courtal today.** Joining a full game or position answers `game-full` or `position-full`, and the invite page says "This game is full." (`api/openapi.yaml` line 4689, `invite.gameFull`). Nothing keeps the person's interest.
- **Question for the team.** D12 (open) covers "replacements in waves" and the rotation priority list for the volleyball pilot. A plain first-come waiting list for public and invite-link games is smaller, but it touches the same question. Decide whether a simple waiting list goes into the beta or waits for D12. If yes: a waiting list per position, the first in line offered the spot by notification with a short time to accept, then the next.
- **Owner, size, priority:** team (decision), then backend+web, M, **should**.

### 12. Two players with matching requests are never matched with each other

- **What others do.** Sportya lets a player show a time-limited "looking for a match" status. Playtomic recommends players and lets people follow and chat with partners. For tennis singles, finding one person is the whole task. *Sources:* [Sportya home page](https://sportya.net/en), [Playtomic App Store listing](https://apps.apple.com/ro/app/playtomic/id1242321076).
- **Courtal today.** Matches are open games only (D7; `listMatches` in `api/openapi.yaml` line 1730). Two tennis players who both send a request for Tuesday evening within 5 km are never told about each other. Each gets "No one yet" and "Organise it yourself". The spec's own summary says Find a match matches you "with open games and players" (spec section 1).
- **Question for the team.** This extends D7. Should two open requests that fit each other (same sport and city, levels inside one game level range, an overlapping hour, distance) be matched, and if so, what does each player see of the other (first name and level only, per AGENTS.md)? One simple form: when two requests fit, offer each player "Organise it with {name}", which creates a private game with both in it.
- **Owner, size, priority:** team (decision), then backend+web, L, **should**.

### 13. No change of email or password while signed in

- **What others do.** Account settings let people change their email, password and personal details. *Source:* [Playtomic, change your personal info](https://playerhelp.playtomic.com/hc/en-gb/articles/19832098474129-How-to-change-your-personal-info).
- **Courtal today.** The only way to change a password is the reset email. There is no way to change the email. `Me.signInMethods` is returned but never shown (searched `web/src`), so a person cannot see whether Google is linked. Profile settings are Notifications, Delete account and Sign out only (`ProfileScreen.tsx` lines 360 to 395).
- **Proposal.** An "Account" sheet in Profile: email (change it with a confirmation link to the new address, which builds on gap 1), password (change it with the current one, or set one for a Google-only account), and the linked sign-in methods.
- **Owner, size, priority:** backend+web, S, **should**.

### 14. No way to choose the language by hand

- **What others do.** Apps follow the phone's language and let people change it in settings.
- **Courtal today.** D4 makes Romanian the *default* when the browser is Romanian. The website rewrites every page to the browser's language (`web/src/proxy.ts` lines 15 to 47) and keeps `Me.language` in step with the browser (`PATCH /me` description). A Romanian with an English phone, or an Erasmus student with a Romanian one, cannot choose. Emails follow whichever browser was used last.
- **Proposal.** A language row in Profile settings (Română, English). Once chosen, it wins over the browser for that account, for pages, emails and notifications. This fits D4, which only sets the default.
- **Owner, size, priority:** web, S (the API already accepts `language`), **should**.

### 15. No help page or FAQ

- **What others do.** Playtomic and Spond have help centres; Plei offers support in the app by message or phone. *Sources:* [Playtomic player FAQ](https://playerhelp.playtomic.com/hc/en-gb/articles/19831519179281-FAQ-Players-Playtomic), [Plei App Store listing](https://apps.apple.com/us/app/id1225575821).
- **Courtal today.** Only the bug report. Nothing explains how invite links, approvals, levels, "Unleveled" or the cost split work, or that Courtal never moves money (D9) and does not book courts.
- **Proposal.** One short help page in both languages, linked from Profile and the invite page, with 8 to 10 questions. The team writes the answers.
- **Owner, size, priority:** web, S, **should**.

### 16. A new player is never asked on Home to add their sports and level

- **What others do.** Playtomic asks for the sport and level when the account is created. *Source:* [Playtomic, create your account](https://playerhelp.playtomic.com/hc/en-gb/articles/19831938095633-How-to-create-your-account-in-Playtomic).
- **Courtal today.** D3 removed "About you" from sign-up, so a new player lands on Home with no sports and no level. Home shows nothing about it (`home.*` strings); only Profile says "Add the sports you play and set your level." and Find a match offers the survey (COURTAL-129). Until then the "Open games that match you" part of the feed (D10) has nothing to match on.
- **Proposal.** A single card on Home, shown until the player has at least one sport: one sentence and one button to Add a sport. This keeps D3 (no sign-up step).
- **Owner, size, priority:** web, S, **should**.

### 17. No copy of my data

- **What others do.** GDPR gives people the right to a copy of their data (Article 15) and to take it with them (Article 20). *Sources:* [GDPR Art. 15](https://gdpr-info.eu/art-15-gdpr/), [GDPR Art. 20](https://gdpr-info.eu/art-20-gdpr/).
- **Courtal today.** Account deletion exists (`DELETE /api/v1/me`). There is no export. D15 is open.
- **Question for the team (D15).** For the beta, a request by email to the contact address (gap 5), answered by hand within the legal time, is probably enough. A "Download my data" button can come later.
- **Owner, size, priority:** team, S, **should**.

### 18. No numbers on how the beta is going

- **What others do.** Not a player feature. The point is that the beta's purpose is to learn.
- **Courtal today.** E11-S8, the beta checklist, has monitoring for errors but no measures of the product: how many games are created, how many fill, how many people join through a link, how many requests get a match. Checked: `docs/backlog/04-find-courts-profile-extras-launch-mobile.md`, E11-S4 and E11-S8.
- **Proposal.** The team picks five or six numbers; agent A computes them from the database each week (no tracking scripts, so no cookie notice is needed, which E11-S6 hopes to avoid).
- **Owner, size, priority:** team (then backend), S, **should**.

### 19. Groups of regulars and co-organisers

- **What others do.** Spond and Meetup are built around groups: a fixed set of members, events invited to the group, and several admins. Meetup has co-organisers and event organisers. *Sources:* [Spond, features in events](https://help.spond.com/app/en/articles/129730-features-in-events), [Meetup leadership roles](https://help.meetup.com/hc/ja/articles/360002879411).
- **Courtal today.** The played-with list and repeating games cover part of it. There is no group, and the organiser cannot hand a game to someone else: they can only cancel it (`organiser-cannot-leave`). The interview's F1 (permanent group) and F9 (co-organisers) wait for D12.
- **Question for the team (D12).** Settle D12, then decide whether a basic group and a co-organiser go into the beta.
- **Owner, size, priority:** team, L, **should** (decision first).

### 20. Attendance and no-shows

- **What others do.** Meetup hosts mark members as no-show or excused and see their attendance history. Playtomic has a no-show policy for open matches. Spond logs who came. *Sources:* [Meetup, manage attendees](https://help.meetup.com/hc/en-us/articles/9389668230541), [Playtomic, no-shows](https://playerhelp.playtomic.com/hc/en-gb/articles/43240624037393), [Spond, attendees](https://help.spond.com/en/articles/25877-how-to-track-and-trace-event-attendees).
- **Courtal today.** Nothing. The interview's F5 and F8 are in D12.
- **Question for the team.** Part of D12 and of COURTAL-126 (feedback after games). Not for the beta.
- **Owner, size, priority:** team, M, **later**.

### 21. Venue details players filter on, and favourite venues

- **What others do.** MATCHi shows favourite venues and filters venues by availability. Players and organisers care about indoor or outdoor, surface, lights and opening hours; the volleyball persona lists lights, low ceilings and slippery floors as pains. *Sources:* [MATCHi App Store listing](https://apps.apple.com/se/app/matchi/id720782039?l=en-GB), `docs/research/phase1/persona-volleyball.md`.
- **Courtal today.** `VenueDetail` has name, sports, booking method and note, address, location, booking URL, phone and photos (`api/openapi.yaml` line 2856). Photos are empty. No favourites.
- **Proposal.** The team collects indoor or outdoor per sport and surface from the venues' own pages and OpenStreetMap (never Google, D5 and D25), then a backend and website story adds them, plus "Save venue". No invented details.
- **Owner, size, priority:** team (data first), M, **later**.

### 22. Games tab cannot filter by level and shows one week only

- **What others do.** Plei lists games across skill levels and Playtomic filters open matches by level. *Source:* [Plei App Store listing](https://apps.apple.com/us/app/id1225575821).
- **Courtal today.** `GET /api/v1/open-games` filters by city, sport and dates only; the Games tab shows this week with sport chips (`api/openapi.yaml` line 882, `GamesScreen.tsx`). Find a match does the level matching, so this is minor.
- **Proposal.** A "My level" filter (by D7's level rule) and a way to see the next week.
- **Owner, size, priority:** backend+web, S, **later**.

### 23. No badge notification

- **Courtal today.** E8-S2 says a badge event is "used by the feed ... and for a notification". The feed uses it; `GameNotifications.java` does not listen to `BadgeEarned`.
- **Proposal.** A low-key notification when a badge is earned, push off by default.
- **Owner, size, priority:** backend, S, **later**.

### 24. Match results and scores

- **What others do.** Playtomic records set scores for competitive matches; the other players confirm the result and levels move from it. *Source:* [Playtomic, upload results](https://playerhelp.playtomic.com/hc/en-gb/articles/19831532392081-How-to-upload-results-from-matches-played-outside-Playtomic).
- **Courtal today.** None. D24 moves levels from other players' answers after games (COURTAL-126, later), not from scores.
- **Question for the team.** Whether results belong in Courtal at all; tennis and padel players may ask for them. After COURTAL-126.
- **Owner, size, priority:** team, L, **later**.

### 25. Players cannot pass an open game on to a friend

- **What others do.** Plei lets players bring friends as guests. *Source:* [Plei App Store listing](https://apps.apple.com/us/app/id1225575821).
- **Courtal today.** Only the organiser has the share sheet. Games are private by default and only open positions are public, so any sharing by players needs a privacy rule.
- **Question for the team.** For games that are open to everyone, may a player share a link to the open positions? It would still go through the organiser's approval.
- **Owner, size, priority:** team, S, **later**.

### 26. Notification emails have no direct link to their setting

- **What others do.** Google requires one-click unsubscribe only for marketing mail; transactional mail is exempt. *Source:* [Google email sender guidelines FAQ](https://support.google.com/mail/answer/14229414?hl=en).
- **Courtal today.** Each email says where to turn them off, in words (`NotificationTexts.email`). That is enough for now.
- **Proposal.** Later, a link straight to the notification settings in each email.
- **Owner, size, priority:** backend, S, **later**.

---

## What Courtal already does well

These match or beat what the compared apps do. No change needed.

- **Privacy by default.** Games are private; strangers only see the positions the organiser opened; no other player's email, phone or last name appears in any schema (`Me` and `PlayerProfile` in `api/openapi.yaml`). Playtomic needed a separate "private account" switch for this.
- **The invite link works without an account until joining,** with a link preview (`generateMetadata` and Open Graph in `web/src/app/[lang]/(public)/g/[code]/page.tsx`) and the organiser's choice between instant join and approval (D2).
- **Repeating games with weekly confirmation** (D8): the roster carries over and each player confirms, which is how Spond's recurring events and the Cluj volleyball group work.
- **One chat per game,** read-only after the game and deleted after a year (D6), with live updates and unread counts.
- **Notifications done carefully:** push and email per type, bursts grouped, push asked for at a useful moment rather than on first visit, and a clear hint for iPhones where web push needs the Home Screen (E9-S3).
- **Levels per sport from a short survey,** 0 to 7, with "Unleveled" and a clear reason to take the survey (D24, D7). This is close to Playtomic's onboarding without copying it.
- **Find a match** keeps requests open and lets players mark hours per day, which none of the compared apps offers in this form.
- **Cost split without moving money** (D9): shares, a method and Paid marks, with reminders only to who has not paid. Spond and Meetup take payments; Courtal avoids the risk entirely.
- **Account deletion in the app,** with a confirm dialog, already meets Apple's rule 5.1.1(v).
- **Bilingual from day one** (D4), and an in-app bug report on every screen.
- **Installable website:** a web app manifest and Home Screen icon exist (`web/src/app/manifest.ts`).
- **Courts tab** shows how each venue takes bookings and sends players to the venue's own page or phone, with our own venue data only (D5, D25).

## Open questions for the team, collected

1. Gap 1: on a Google sign-in to an unconfirmed email account, refuse, or link and drop the password?
2. Gap 4: what blocking does.
3. Gap 6: who sees a profile photo (D15).
4. Gap 9: where the notification list goes, since the prototype has none.
5. Gap 11: a simple waiting list in the beta, or wait for D12.
6. Gap 12: extend D7 so two open requests can match each other.
7. Gap 17: data copies by email request for the beta (D15).
8. Gap 19: settle D12, then groups and co-organisers.
