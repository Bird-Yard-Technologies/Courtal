# Open questions from pull requests 61 to 64

Written on 11 December 2026 by agent B, after the second review of four website pull requests. Nothing here blocked merging them: each item says what the website does today, so it can be decided later.

| Pull request | Story | What it builds |
|---|---|---|
| [#61](https://github.com/Bird-Yard-Technologies/Courtal/pull/61) | COURTAL-83 (E6-S3) | Find a match sheet |
| [#62](https://github.com/Bird-Yard-Technologies/Courtal/pull/62) | COURTAL-90 (E8-S3) | Profile tab |
| [#63](https://github.com/Bird-Yard-Technologies/Courtal/pull/63) | COURTAL-72 (E4-S7) | Game sheet and join flow |
| [#64](https://github.com/Bird-Yard-Technologies/Courtal/pull/64) | COURTAL-76 (E5-S3) | Chat sheet |

How to use this file: answer an item in its Jira story (or in `docs/decisions.md` if it is a decision), then delete it here. Each item has an id (Q1, A1 and so on) to refer to.

## 1. Merging

- **Merged on 11 December 2026:** #61, #62 and #64.
- **#63 is the last one.** It has `main` merged in, with the one conflict resolved: #61 and #63 both changed the Home "Not working yet" line of `web/README.md`. This file comes with it.
- **After each merge:** move its story to Done in Jira with a comment linking the pull request (AGENTS.md section 5).
- **The same three commits were on all four branches:** `main` merged in, `schema.ts` regenerated for the repeating games contract (COURTAL-91), and the interim handling of `to_confirm` (see F1).

## 2. Questions for the team (product and design)

### Find a match (COURTAL-83, #61)

- **Q1. Seven days make the hour grid's columns narrower than 44 px.**
  - Today: cells are 44 px tall (the prototype's are 32). With six or seven days on a narrow phone the columns are about 38 px wide at 360 px. Those cells are marked `data-small-target-ok`; with up to five days the columns are at least 44 px and the layout test measures them.
  - Question: is that acceptable, or should seven days scroll sideways instead?
  - Asked on COURTAL-83 on 10 December. No answer yet.
- **Q2. Finger drags follow the iPhone Photos app, not the prototype.**
  - Today: a drag that starts sideways, or after holding a cell, selects hours. A drag that starts up or down scrolls the sheet. The prototype blocks scrolling over the whole grid, which makes the sheet hard to scroll on a small phone.
  - Question: is this the behaviour you want? It needs a try on real phones (see P1).
  - Asked on COURTAL-83 on 10 December. No answer yet.
- **Q3. Send request is disabled until the request is complete,** as the story says. Screenshot `05-find` shows it enabled with days and no time. Confirm the story wins.
- **Q4. Where distance is measured from.** A new request sends `near: null`; the sheet does not ask for the device's position. An edited request keeps the `near` it came with, and picking another city clears it. This waits on decision D7, which is open.
- **Q5. Editing an old request drops the days that have passed,** because the contract only takes today to six days ahead. If every day has passed, the request opens with no days. Confirm.
- **Q6. Arrow keys in the hour grid.** Every cell is its own tab stop today. Moving between cells with the arrow keys could be a follow-up. Wanted?

### Profile tab (COURTAL-90, #62)

- **Q7. Level by tap.** A tap moves to the next level, as in the prototype (Beginner, Intermediate, Advanced, Beginner again). A picker with all three would make a wrong tap less likely. Change it?
- **Q8. Removing a sport.** You can add a sport and not remove one; the story does not ask for it. Do we want Remove?
- **Q9. Notifications row.** The prototype shows a switch. E9-S3 says the row opens settings per type, so it is a row with a chevron. Confirm.
- **Q10. Badge language.** Badge titles come from the API in the language saved on the account (`Me.language`), not the page's language. They can differ until the website keeps `language` in step with the browser (decision D4).
- **Q11. No message after deleting the account.** You land on Welcome with no confirmation. Do you want one?
- **Q12. History loads up to 500 games at once.** Fine for now; a "Show more" would need a design.
- **Q13. Two controls the kit does not have:** the pencil next to the name, and the Add a sport row at the end of the Level card. Both come from decision D3. Confirm how they look.
- **Q14. Signed out on Profile.** The page says "Sign in to see your profile." Visitors should go to Welcome instead once COURTAL-55 is built. After Sign out or Delete account you cannot sign back in on the website until COURTAL-54 and COURTAL-55 are done.

### Game sheet (COURTAL-72, #63)

- **Q15. A player without a level (decision D3).** The prototype has no case for it.
  - Today: the player row shows only the games ("1 game"), and the player sheet shows no level name and no bars.
  - Question: how should a missing level look?
  - Asked on COURTAL-72 on 10 December. No answer yet.
- **Q16. Player sheet content.** The prototype shows Games, Badges, Organised and "Cluj-Napoca". The API gives games played, level and preferred position, so the sheet shows the Games tile alone and no city. Should the sheet show the rest? If yes, agent A adds it to `GET /api/v1/players/{userId}`. Asked on COURTAL-72 on 10 December.
- **Q17. Friends added by name** have no profile, level or games. Their row shows the name and position, has no chevron and cannot be tapped. Confirm. Asked on COURTAL-72 on 10 December.
- **Q18. Spots open** is the players in the game plus the free spots, because the detail endpoint gives no total. Confirm, or ask agent A for the total.
- **Q19. Games that take no requests.** A game that was cancelled, is over, is full or has no time yet shows one line at the bottom instead of the picker and the button. The lines reuse the error toasts' texts ("This game is full." and so on). Confirm the wording in that place.

### Chat sheet (COURTAL-76, #64)

- **Q20. Sending.** A message shows faded while it is being sent, and a failed one goes back into the field, in front of anything typed since. Not in the kit. Confirm.
- **Q21. Connection state.** Nothing on screen shows whether the chat is connected; reconnecting is silent, as the story describes. Confirm.
- **Q22. A closed chat's header** says "3 players", without "until the game ends". Confirm.
- **Q23. Wording of a payment message.** "Payment reminder sent to who has not paid." is the contract's wording (`ChatSystemKey` in `api/openapi.yaml`) and reads oddly. If it changes, it changes in the contract first.
- **Q24. No longer in the game.** When you leave or are removed, one line replaces the messages and the field: "You are no longer in this game, so you cannot see its chat." Confirm the wording and that nothing else should show.

## 3. Questions for agent A (API)

Each of these was posted on its Jira story on 11 December 2026.

- **A1. Cancel and Leave are the same call** (`DELETE /api/v1/games/{gameId}/my-spot`).
  - From: COURTAL-72 (#63) and COURTAL-90 (#62). Posted on COURTAL-72, and noted on COURTAL-90.
  - Problem: if the organiser accepts a request a moment before the player taps Cancel, the call takes the player out of the game without the Leave question.
  - Today: both screens load the game again before Cancel, and show the Leave question or You're in when the player was accepted. That narrows the gap and cannot close it.
  - Asked: could the call say which one is meant, and answer 409 when it does not match?
- **A2. A declined request looks like a cancelled one.**
  - From: COURTAL-72 (#63). Posted on COURTAL-72.
  - Problem: `myStatus` goes back to `null` on `GET /games/{gameId}/detail` in both cases, so the open sheet cannot say the request was declined.
  - Asked: is the `request_declined` notification the only place for that, or could the detail carry it?
- **A3. `candidateDays` is missing for a joined game without a time.**
  - From: COURTAL-90 (#62). Posted on COURTAL-90.
  - Problem: only the organiser's `GET /games/{gameId}` has the days a "Find one later" game may be on. `MyGame` and `GameDetail` do not.
  - Today: such a game in Your games, Joined, has an empty date tile.
  - Asked: could `MyGame` carry `candidateDays`?
- **A4. What a removed player receives on an open chat connection.**
  - From: COURTAL-76 (#64). Posted on COURTAL-76.
  - Problem: `api/CHAT.md` says the server ends the subscription and not what the client receives.
  - Today: the website handles an `ERROR` frame with `message:chat-not-found`, and otherwise finds out from a 404 on the next REST call.
  - Asked: could `CHAT.md` say what is sent at that moment?
- **A5. Player sheet fields** (see Q16): badges, games organised and city on `GET /api/v1/players/{userId}`, if the team wants them.

## 4. Waiting on other stories

- **F1. `to_confirm` shows as "You're in" (all four pull requests).**
  - The repeating games contract (COURTAL-91, decision D8) added the status `to_confirm`: a repeating game kept your spot and you have not confirmed this week.
  - Today: game cards show it as You're in (`web/src/features/games/card.ts`), and the game sheet treats it as a spot you hold, with Leave to say no (`web/src/features/game/GameSheet.tsx`, in #63). The website cannot make a repeating game yet, so nobody sees this.
  - To do in COURTAL-92 (repeating games on the website): its own tag and a Confirm action, and remove the two interim lines. Profile's Your games treats it as Confirmed for the same reason.
- **F2. One session refresh across tabs (COURTAL-76, #64).** The chat's REST calls and its live connection share one refresh, but two tabs can still refresh at the same moment. This belongs to the session handling of COURTAL-55.
- **F3. Signed out for good in the chat (COURTAL-76, #64).** When the refresh cookie is no longer valid, the chat keeps retrying quietly. What a signed-out user should see belongs to COURTAL-55.
- **F4. Buttons that still show "This screen is being built.":**
  - the game sheet's Group chat (#63): one line, `openChat(game.id)`, now that #64 is merged, with its test in `e2e/game-sheet.spec.ts`;
  - the Chats button on Home: the inbox, COURTAL-77;
  - tapping a game in Profile's Your games (#62): opens the game sheet once #63 is merged;
  - Manage on Profile, and cards of games you organise: the organiser sheet, COURTAL-73;
  - Notifications on Profile: COURTAL-80 (E9-S3).
- **F5. "Something not working?" pill on Profile** is missing until the bug report story, COURTAL-98.
- **F6. Small style follow-ups after the merges:**
  - the level bars in the player sheet (`web/src/features/game/game.module.css`) keep two raw values; switch them to `--radius-bar` and `--color-level-bar`, which #62 added;
  - the game sheet's hero gradient and one white hairline on the dark row button are raw values, each used once.

## 5. Romanian review

Decision D4 asks a Romanian speaker to review every Romanian text. All of it is in `web/src/i18n/ro.json`.

| Block | From | Look at in particular |
|---|---|---|
| `findMatch` | COURTAL-83, #61 | "Pe zile" for Per day and "Ore diferite pe zile" for its switch; the toasts ("Request sent. We'll tell you as soon as someone fits.", "This request was cancelled, so it can no longer be changed." and the others); the screen reader labels |
| `profile` | COURTAL-90, #62 | "Joci" / "Organizezi" for the Your games switch; "Insigne"; "Aștepți răspunsul lui {name}"; "Ieși din cont"; and the three new lines: "Meciul acesta nu mai este printre meciurile tale.", "Profilul tău nu a putut fi încărcat.", "Intră în cont ca să îți vezi profilul." |
| `gameSheet` | COURTAL-72, #63 | The whole block; "1 liber" and "{n} libere" for open spots, which also stands for 20 and more ("20 libere") |
| `chat` | COURTAL-76, #64 | The three player counts ("1 jucător", "9 jucători", "22 de jucători"); "Nu mai ești în acest meci, așa că nu îi mai poți vedea chatul."; "Cererile de plată au fost trimise."; "Reamintire de plată trimisă celor care nu au plătit." |

The English texts that are not the prototype's are listed in each pull request's description, under "New text".

## 6. To check by hand

- **P1. Find a match on real phones (#61):** drag, hold and scroll in the hour grid on a real iPhone and a real Android phone. Playwright only simulates them. This also answers Q2.
- **P2. The accept, against the real backend (#63):** a second user asks to join a public game, the organiser accepts in another browser, and the first user sees You're in within about 5 seconds, or when they reopen the sheet. It needs the organiser sheet (COURTAL-73) or a call to `members/{membershipId}/accept`.
- **P3. Chat on real phones (#64):** the keyboard pushing the message field up in iOS Safari and Android Chrome, and scrolling inside the sheet.
- **P4. A phone going to sleep with the chat open (#64):** the missed-heartbeat check handles it, and only unit tests cover it.
- **P5. Chat against a local backend (#64):** the backend's `courtal.chat.allowed-origins` comes from `COURTAL_WEB_URL` (default `http://localhost:3000`). A website on another port needs the backend started with that address, or the WebSocket handshake is refused.
- **P6. Glass blur on a real iPhone (all four):** the screenshots were taken in Chromium, because Playwright's WebKit on Windows accepts `backdrop-filter` and does not draw it.

All of these are part of the real-phone checks before the beta (milestone M3 and E11-S7).

## 7. About the tests

- **The second-review fixes on #63 and #64 were verified in CI, not locally.** The Windows test machine ran out of local network ports on 11 December (closed connections were not released), so the whole Playwright suite could not run there. CI ran it on every push and passed. A restart of that machine is needed before it can run browser tests again.
- **Eight chat tests in `e2e/chat.spec.ts` have only ever run in CI** (the long drop, `/me` answering late, the hidden page, the first page failing, the expired session, being removed, the payment messages). They passed there at every size.
