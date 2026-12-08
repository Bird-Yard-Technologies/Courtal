# EPIC E2 | Accounts | m1

People can create an account, sign in and tell Courtal what they play:
- with email and password, Google or Apple;
- with no onboarding questions: the name comes from the Google or Apple account, and sports and level are set later in Profile (decision D3);
- with profile basics, password reset and account deletion.

The backend supports cookies for the website and bearer tokens for the future mobile apps from the start, so the apps need no auth rework later.

## STORY E2-S1 | Write the API contract for accounts and profile | backend | S | m1 | needs: E0-S6

**Why.** Agent B can only build the sign-up and sign-in screens once the endpoints are agreed. Writing the contract first lets both agents work in parallel.

**What to add to `api/openapi.yaml`.**
- **Endpoints:**
  - Sign up with email and password.
  - Sign in with email and password.
  - Sign in with Google (sends the Google ID token).
  - Sign in with Apple (sends the Apple identity token).
  - Refresh the session.
  - Sign out.
  - Request and confirm a password reset.
  - Get and update "me".
  - Set my sports and levels.
  - Delete my account.
- **Schemas:**
  - Me: id, first name, last name, city, main sport, language (`ro` or `en`), avatar URL, sports with level and preferred position.
    - The level can be empty (decision D3).
    - No other players' contact details ever appear in any schema.
  - Session.
  - Validation errors.

Agent B reviews the pull request before it is merged.

**Done when.**
- The contract is merged.
- The Prism mock returns realistic examples for every endpoint.

## STORY E2-S2 | Create the user and sport profile tables | backend | S | m1 | needs: E0-S4, E0-S10

**Why.** Every other feature (games, chat, matching, badges) refers to users and to their level in each sport.

**What to build.**
- **`users` table:**
  - id, first name, last name, email (unique, case-insensitive), auth provider(s);
  - city (default Cluj-Napoca), main sport (`all` or a sport);
  - language (`ro` or `en`) for emails and notifications. It is set from the browser language at sign-up (decision D4).
  - optional avatar URL, notification settings;
  - created and updated times.
- **`sport_profiles` table.** One row per user and sport, with:
  - level (beginner, intermediate or advanced), empty until the player sets it in Profile (decision D3);
  - an optional preferred position.
- **`user_identities` table** for linked sign-in methods (email/password, Google subject id, Apple subject id). One person can use several.
- **Deletion.** Deleting a user removes or anonymises their personal data. The exact rule is decided with D15, so for now design for it.

**Done when.**
- Flyway migrations create the tables.
- Repository tests save and read a user with two sport profiles.

## STORY E2-S3 | Implement sign-up and sign-in with email and password | backend | M | m1 | needs: E2-S1, E2-S2

**Why.** Email and password is the sign-in method that works for everyone, and it sets up the session system the other methods reuse.

**What to build.**
- **Sign-up** with email and password. The first name is set to the part of the email before "@" (decision D3); the person can change it at any time.
  - passwords hashed with a strong algorithm (Argon2id or bcrypt);
  - a sensible minimum length and a check against common passwords.
- **Sign-in:**
  - returns a short-lived access token (about 15 minutes) and a long-lived refresh token;
  - refresh tokens rotate on every use and are stored hashed, so a stolen old one is useless.
- **Two ways to deliver the session:**
  - For the website: secure, httpOnly, SameSite cookies, with CSRF protection on requests that change data.
  - For future apps: the same tokens returned in the response body, used as a bearer token.
- **Sign-out** revokes the refresh token.
- **Rate limiting** on sign-in and sign-up, to slow down password guessing.

**Done when.**
- Integration tests cover:
  - sign-up, sign-in, refresh, sign-out;
  - a wrong password;
  - reuse of an old refresh token (rejected);
  - both cookie and bearer modes.

## STORY E2-S4 | Implement sign-in with Google | backend | M | m1 | needs: E2-S3

**Why.** "Continue with Google" is the fastest way in for most people on Android and desktop.

**What to build.**
- The website gets a Google ID token from Google's sign-in button and sends it to the backend.
- The backend verifies it: signature, audience (our client id), issuer and expiry.
- If the Google account's verified email matches an existing Courtal account, link it. Otherwise create a new account with the name from Google.
- Return a session exactly like email sign-in.
- Configuration: the Google client ids come from environment variables. The team creates the Google Cloud OAuth client for local, staging and production.

**Done when.**
- Tests with a signed test token cover a new user, an existing user being linked, and an invalid token.

## STORY E2-S5 | Implement password reset by email | backend | S | m1 | needs: E2-S3

**Why.** "Forgot password?" is on the sign-in screen. People who signed up with email need a safe way back in.

**What to build.**
- **Request a reset** by email address. The answer is always the same ("If this email has an account, we sent a link") so nobody can find out which emails are registered.
- **The link:** a single-use token stored hashed, valid for 1 hour. Using it sets a new password and signs out all other sessions.
- **Email sending** goes through a small interface, so the provider (decision D13) can be plugged in later. Locally, emails go to Mailpit.
- **Email text:** short, in the kit's tone, no exclamation marks, in the person's language (Romanian or English, decision D4).

**Done when.**
- An integration test requests a reset, reads the email from the test mail server, follows the link and signs in with the new password.
- A second use of the same link fails.

## STORY E2-S6 | Implement sign-in with Apple | backend | M | m1 | needs: E2-S3

**Why.** The prototype offers "Continue with Apple". It is also required in the iOS app later if Google sign-in is offered there (check the current App Store rules).

**What to build.**
- Verify the Apple identity token: signature using Apple's public keys, audience, issuer and expiry.
- Handle Apple specifics:
  - the name is only sent the first time, so store it then;
  - the email can be a private relay address;
  - users can stop using Apple sign-in for our app.
- Link to an existing account by verified email when possible.

**Team task.** An Apple Developer account and a Services ID for the website are needed. Until they exist, this story is blocked.

**Done when.**
- Tests with a signed test token pass.
- With real credentials, signing in with Apple on the staging website works.

## STORY E2-S7 | Implement the profile API | backend | S | m1 | needs: E2-S2

**Why.** Sign-up no longer asks for sports or level (decision D3). People set them later in Profile, and change their main sport and city from Home and Profile.

**What to build.**
- **Me:** read and update first and last name, city, main sport, language and avatar. The name can be changed at any time, whatever it was set from (decision D3). The website keeps the language in step with the browser language (decision D4).
- **My sports:** set the list of sports, each with an optional level and an optional preferred position.
- **Validation:** only sports, levels, cities and positions that exist in the reference data.
- **Delete my account:**
  - asks the client to confirm;
  - removes personal data according to D15 (until then: delete the user, sport profiles and sessions, and replace their name in games with "Former player").

**Done when.**
- Integration tests cover each endpoint, including invalid sports or levels and account deletion.

## STORY E2-S8 | Build the Welcome, Create account and Sign in screens | web | M | m1 | needs: D3, E1-S2, E1-S3, E2-S1

**Why.** This is the first thing a new person sees. It must look exactly like the prototype and get people playing quickly.

**What to build** (wording from the prototype, screenshots `01-welcome` and `02-signup`):
- **Welcome.**
  - Dark Abyss background with the stylised dark Cluj map, a city pill at the top, the wordmark and the tagline "Find your game."
  - Buttons: Get started (green) and I have an account.
- **Create account.** A sheet with Continue with Apple, Continue with Google, or email and password, then Continue.
- **No "About you" step (decision D3).**
  - After creating the account the person lands straight on Home (or back on the invite link they came from).
  - The name comes from the Google or Apple account.
  - Sports and level are set later in Profile.
  - The prototype's step 2 is not built.
- **Email sign-up.** Only email and password; there is no name field. The name is the part of the email before "@" and can be changed at any time in Profile (decision D3).
- **Sign in, "Welcome back".** Sign in with Apple, Sign in with Google, or email and password, plus "Forgot password?" which starts the reset flow.
- **Reset password page.** For the link in the email.
- **Errors** appear next to the field, in short sentence-case text.

**Done when.**
- A new person can sign up with Google locally and lands straight on Home, with their name from the Google account.
- A new person can sign up with email and lands straight on Home, with the part of their email before "@" as their name.
- Every screen shows in Romanian or English, following the browser language (decision D4).
- The screens match the screenshots at 390 x 844.
- They work at every phone size in `AGENTS.md`, including with the keyboard open on each field.

## STORY E2-S9 | Handle the signed-in session on the website | web | S | m1 | needs: E2-S1, E1-S6

**Why.** People should stay signed in, never see a broken page when their session expires, and land back where they were after signing in. This last point matters most for invite links.

**What to build.**
- Pages that need an account check the session on the server and send signed-out visitors to Welcome, remembering where they wanted to go.
- After sign-in or sign-up, return to that page, for example back to an invite link or a game.
- Silent session refresh before the access token expires, and a clean sign-out that clears everything.
- If the session can no longer be refreshed, show Sign in with a short message instead of an error page.

**Done when.**
- Playwright tests cover:
  - opening a protected page signed out, signing in and landing on it;
  - session expiry;
  - sign-out.

# EPIC E3 | Organise a game, share and invite | m2

The core loop of Courtal and the first thing the research points to:

1. An organiser sets up a game.
2. They get a link and a ready-made message in Romanian or English.
3. They send it to friends on WhatsApp.
4. A friend opens the link on their phone, signs in or creates an account, and takes a spot. Depending on the organiser's choice, they join straight away or ask and wait for the organiser (decision D2).

This epic ends with milestone M2: the loop works end to end on a real phone.

## STORY E3-S1 | Write the API contract for games and invites | backend | S | m2 | needs: E2-S1

**Why.** The organise form, the share screen and the public invite page all depend on these endpoints. Writing them first lets agent B start immediately.

**What to add to `api/openapi.yaml`.**
- **Organiser endpoints:**
  - Create a game, read it (organiser view), edit it, cancel it.
  - Get the invite message in a given language.
  - Get the calendar file.
  - List "people you played with".
- **Public endpoint** (no account): read an invite by code.
- **Join from an invite** (account needed, decision D2): take a spot, or ask for one when the organiser wants to approve people.
- **Schemas:**
  - Game: sport, format, positions on or off, level, city, venue or custom venue name, court status ("I have a court" or "Find one later"), start, length, repeat, visibility, open positions, how people with the link join (straight away or after approval, decision D2), invite code, status, created by.
  - Roster: spots per position, with who holds each.
  - Public invite: only what a stranger may see, meaning first names and open spots, never contact details.

Agent B reviews before merge.

**Done when.**
- The contract is merged.
- The mock answers every new endpoint with realistic data (for example the Football 6v6 at Făget Sport Arena from the screenshots).

## STORY E3-S2 | Create the game and membership tables | backend | M | m2 | needs: E2-S2

**Why.** Games and who plays in them are the centre of the data model. Every later feature (open games, requests, chat, payments, badges) builds on these tables.

**What to build** (starting from `kit/docs/03-data-model.md`):
- **`games` table:**
  - organiser, sport, format, positions enabled;
  - level, city, venue or custom venue name;
  - court status (`have` or `later`), start time, length (60, 90 or 120 minutes);
  - series id (for repeating games later);
  - visibility (`private` by default, or `open`), the positions open to the public;
  - how people with the invite link join: `instant` or `approval` (decision D2);
  - invite code, status (scheduled, cancelled, finished);
  - optional price and payment method;
  - timestamps.
- **`memberships` table.** One row per spot:
  - the game;
  - a user, or a guest name for people the organiser added by name. People who join from the invite link always have an account (decision D2);
  - position, role (organiser or player);
  - status (requested, accepted, declined, removed, left);
  - source (invite link, public, added by organiser);
  - paid flag and time.
- **Times when players can play,** for "Find one later" games, where players pick times instead of a fixed start.
- **Invite codes:**
  - short (like `7KQ2`) and unique;
  - built from characters that cannot be confused (no 0/O or 1/I/L);
  - generated without guessable patterns.

**Done when.**
- Migrations run.
- Repository tests create a game with positions and spots and read it back.

## STORY E3-S3 | Implement creating, editing and cancelling a game | backend | M | m2 | needs: E3-S1, E3-S2

**Why.** This is the organiser's main action, and it has to enforce the rules in the spec so every client gets them for free.

**What to build.**
- **Create a game** with all fields from the Organise form. Rules:
  - The venue must offer the chosen sport.
  - Start time is between 06:00 and 23:30, in 30-minute steps. Length is 60, 90 or 120 minutes.
  - "Play with positions" only for formats that have positions (football, volleyball 6v6, basketball 5v5, padel sides). When off, all spots are generic.
  - The organiser takes the first spot. They can add other people by name into specific spots.
  - Visibility is private unless "Open to everyone" is on. Then only the ticked positions with free spots are public.
  - The organiser chooses how people with the invite link join: straight away, or by asking and waiting for the organiser's approval (decision D2).
  - "Find one later" games have candidate days and time windows instead of a start time.
- **Edit a game.** Same rules. Changes are recorded so players can be notified once notifications exist (E9).
- **Cancel a game:**
  - status becomes cancelled;
  - the game leaves all lists;
  - a hook is ready for notifications and closing the chat.
- **Who can do what.** Only the organiser can edit or cancel.

**Done when.**
- Integration tests cover each rule above, including a venue that does not host the sport and an invalid time.
- The organiser view returns the roster per position with "filled of total".

## STORY E3-S4 | Build the invite message in Romanian and English | backend | S | m2 | needs: E3-S2, E0-S2

**Why.** The ready-made message is what people actually paste into WhatsApp, so its wording matters. It lives in the backend so the website and the future apps produce exactly the same text.

**What to build.** A message builder following section 4.7 of the spec and the prototype's logic.
- **Romanian:**

  ```
  {Sport format}, {zi} la {ora}. Cine vine?
  La {bază}, nivel {nivel}.
  Lipsesc {n} {poziție}, ... și {n} {poziție}.
  Intră aici: {link}
  ```

- **English:**

  ```
  {Sport format}, {day} at {time}. Who's in?
  At {venue}, {level} level.
  Need {n} {position}, ... and {n} {position}.
  Join here: {link}
  ```

- **Singular and plural** in both languages ("1 portar", "3 fundași"; "1 goalkeeper", "3 defenders").
- **Formats without positions** say how many spots are left ("Mai sunt 3 locuri libere", "3 spots left").
- **Day phrasing:** "azi" / "today" and "mâine" / "tomorrow".
- **Repeating games:** "în fiecare miercuri" / "every Wednesday", and "o dată la două săptămâni, miercuri" / "every other Wednesday".
- **"Find one later" games** use the variant from the prototype ("... săptămâna asta. Cine vine? Pot ... Alege ora aici: {link}").
- **A full game** says so ("Complet" / "Full").
- Texts come from `INVITE_TEMPLATES` in the seed (E0-S2), not hard-coded strings.
- Never a middle dot, em dash, en dash or exclamation mark.

**Done when.**
- A unit test reproduces the spec's example word for word: "Fotbal 6v6, sâmbătă la 19:00. Cine vine? La Făget Sport Arena, nivel mediu. Lipsesc 1 portar, 3 fundași, 2 mijlocași și 3 atacanți. Intră aici: courtal.app/g/7KQ2"
- Tests cover the English version, a repeating game, a game without positions and a "Find one later" game.

## STORY E3-S5 | Build the Organise a game sheet | web | L | m2 | needs: E3-S1, E1-S2, E1-S3

**Why.** This is the form organisers use every week. It must be quick to fill in and exactly as designed (screenshot `09-organise`).

**What to build.** The fields in this order, with the prototype's wording:
1. **Sport:** chips.
2. **Format:** segmented control per sport (for example Football 5v5, 6v6, 7v7), showing the total number of players.
3. **Play with positions:** a switch, on by default. Only shown for formats with positions.
4. **Level.**
5. **Players:**
   - one row per position with "filled of total";
   - the organiser is "You";
   - tap + to add a name to a spot, and tap a name to remove it.
6. **Invite people you played with:** quick-add chips that fill the first free spot. Hidden when the list is empty.
7. **Where:** city, then chips of venues that host the sport, or a field to type a venue name.
8. **Court:** I have a court, or Find one later. With "Find one later" the day and time fields are replaced by days and time windows.
9. **Day:** the next 7 days.
10. **Start:** every hour from 06:00 to 23:00, plus :00 or :30.
11. **Length:** 60, 90 or 120 min.
12. **Repeat:** Once, Weekly or Biweekly, with the confirmation line ("Every Wednesday at 19:00. Your players get the invite each time."). It is stored now, but creating the actual series comes in E10.
13. **Who can join:**
    - "Open to everyone" is off by default, with the line "Only people with your invite link can join".
    - When on: "Anyone on Courtal can ask for the spots below", with a checkbox row per position that has free spots ("{n} left").
    - **New (decision D2):** a choice for people with the invite link: they join straight away, or they ask and the organiser approves them.
      - The prototype does not have it, so the wording follows the copy rules in `AGENTS.md` and the team checks it in the pull request.
      - Ask the team which option is the default.
14. **Create game:** disabled until the form is complete. Then the toast "Game created. Your group chat is ready." appears and the Share sheet opens.

**Also.**
- The sport is preselected from the main sport on Home.
- The venue is preselected when the sheet opens from a venue (E7).
- **Edit mode** opens the same sheet prefilled, from the organiser sheet (E4-S8).

**Done when.**
- An organiser can create the game shown in the screenshots and see it in the Share sheet.
- Playwright covers the full form, positions on and off, and "Find one later".

## STORY E3-S6 | Build the Share sheet | web | M | m2 | needs: E3-S5, E3-S4

**Why.** Right after creating a game, the organiser needs to get the link to their friends with as few taps as possible (screenshot `10-share`).

**What to build.**
- **Header:** "Your game is ready." with a summary card of the game (image, title, day and time, venue and level, which positions are missing).
- **Link:** the invite link `courtal.app/g/{code}` with a Copy button that briefly shows "Copied".
- **Message:**
  - a RO / EN switch showing the invite message from the backend (E3-S4);
  - Romanian by default, as in the prototype.
- **Share invite:**
  - uses the phone's own share sheet (Web Share API) with the message and link;
  - where that does not exist (most desktops), shows a small menu: copy message, WhatsApp (opens `wa.me` with the text), email.
- **Open the group chat:** shown now, works once E5 is done.
- **See what players get:** opens the invite page (E3-S8) in preview mode.

**Done when.**
- On an iPhone and an Android phone, Share invite opens the system share sheet with the message in the chosen language.
- On desktop, the fallback menu appears and copying works.

## STORY E3-S7 | Implement the public invite API | backend | M | m2 | needs: D2, E3-S3

**Why.** The invite link must work for people who do not have Courtal yet. The backend needs endpoints that work without an account but reveal as little as possible.

**What to build.**
- **Read an invite by code:**
  - game title, organiser's first name, day, time, venue, level;
  - open spots per position, and the first names of people already in;
  - for "Find one later" games, the candidate days and times.
  - No emails, phone numbers or last names.
- **Join from the invite** (an account is needed, decision D2):
  - a spot, or the times the person can play for "Find one later" games;
  - the spot is linked to the person's account. There are no name-only guests;
  - if the organiser chose `instant`, the person is in straight away;
  - if they chose `approval`, it creates a request. The organiser accepts or declines it with the request flow from E4-S3; until that exists, requests wait.
- **Safety:**
  - rate limit per IP and per code;
  - reject joining a full position or a cancelled or past game;
  - two people taking the last spot at the same time cannot both succeed.
- **Cancelled games:** an invite to a cancelled game answers clearly, so the page can say so.

**Done when.**
- Integration tests cover:
  - reading an invite;
  - joining straight away and asking to join;
  - a signed-out join attempt (rejected);
  - a full spot, a cancelled game and the rate limit;
  - no personal data beyond first names in the response.

## STORY E3-S8 | Build the public invite page | web | L | m2 | needs: D2, E3-S1, E2-S9

**Why.** This is the page the organiser's friends open from WhatsApp, often on a phone without the app and without an account. It is the first impression Courtal makes on most new users, so it must be fast and simple (screenshot `11-invite`).

**What to build** at `courtal.app/g/{code}`, rendered on the server:
- **Link preview.** Title, description and the sport's court image as link preview tags, so WhatsApp, Messages and others show a proper card (for example "Football 6v6, Saturday at 19:00. Who's in?").
- **Content:**
  - "{Organiser} invited you", the game card, date, venue and level.
  - **Pick your spot:** radio rows of positions with "{n} open". For "Find one later" games, "When can you play?" with tiles to pick from instead.
  - **Join game** (decision D2):
    - A signed-out visitor is sent to create an account or sign in. They come back to this page with their spot still picked (E2-S9). There is no name-only join.
    - When the organiser chose approval, the button asks to join instead, and the confirmation says the organiser will confirm.
- **Language.** Romanian or English, following the visitor's browser language (decision D4).
- **Confirmation:**
  - "You're in." with Add to calendar (downloads the `.ics` file from E3-S9) and Open in Google Maps (`https://www.google.com/maps/search/?api=1&query={venue}, Cluj-Napoca`);
  - for "Find one later" games, "{Organiser} will confirm the time."
- **Get the app.** A small prompt, kept hidden until the apps exist.
- **Edge cases:**
  - a code that does not exist;
  - a cancelled game;
  - a game in the past;
  - a full game.

  Each gets one or two plain sentences, no illustrations.
- **Speed.** It must load quickly on a mid-range phone on mobile data.

**Done when.**
- Opening the link of a game created in E3-S5 on a real phone shows the page.
- A friend without an account can create one from the link, come back to the page and join.
- The organiser then sees them in the roster, or in the requests when approval is on.
- The link preview shows correctly when pasted into WhatsApp.

## STORY E3-S9 | Provide a calendar file for each game | backend | S | m2 | needs: E3-S2

**Why.** "Add to calendar" appears after joining and on the game sheet. A standard calendar file works on every phone and computer.

**What to build.**
- An endpoint returning an `.ics` file for a game:
  - title, start and end in the `Europe/Bucharest` time zone;
  - venue name as the location;
  - the invite link in the description;
  - a stable unique id, so adding it twice updates rather than duplicates.
- It works for anyone with the invite code.

**Done when.**
- The file imports correctly into Apple Calendar, Google Calendar and Outlook (checked by hand once).
- A unit test checks the times across a daylight-saving change.

## STORY E3-S10 | List the people you played with | backend | S | m2 | needs: E3-S2

**Why.** "Invite people you played with" lets organisers fill spots in one tap with people they already know.

**What to build.**
- An endpoint that returns the people the user has played with in past games, most recent and most frequent first, up to about 12.
- First name, initial and Courtal user id only.
- Guests without an account are left out.
- For new users the list is empty, and the website hides the section.

**Done when.**
- Integration tests with a few finished games return the expected people in the right order.
- Nobody the user never played with appears.
