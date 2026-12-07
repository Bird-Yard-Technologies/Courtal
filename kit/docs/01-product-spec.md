# Courtal product spec

Version: prototype of 7 December 2026. Every screen below exists in `prototype/courtal-prototype.html`, and there is a screenshot of each in `screenshots/`.

## 1. What Courtal is

Courtal helps amateur players in Cluj-Napoca do three things:

1. **Find a match:** say when, where and at what level you want to play, and get matched with open games and players.
2. **Organise a game:** set up a game with your friends, invite them with a link, and only open the remaining spots to strangers if you want to.
3. **Find a court:** see the venues near you and how each one takes bookings, then go to their booking page or call.

Sports: tennis (lead), football, volleyball, padel, basketball.

Brand promise: "Every court. Every sport. One tap away." Tagline: "Find your game."

### What the research says (see `docs/research/`)

- **Venues:** half of the 10 venues interviewed already book online. The biggest barrier is trust that a platform will last, because several venues saw three platforms close. Empty hours and no-shows are unsolved.
- **Organisers:** the volleyball organiser interview points to recurring groups, last-minute dropouts, level mismatch and trust in new players as the real pains. Payments are a smaller pain.
- Courtal does **not** take court bookings in this version. It sends users to the venue's own booking method.

## 2. Navigation

- **Tab bar:** a floating glass bar with Home, Courts, Games and Profile.
- **Sheets:** everything else opens as an iOS sheet with a grabber. You close it by swiping down or tapping the dimmed background. There are no back or close buttons. When one sheet opens from another (a player profile from a game, a chat from the inbox), closing it returns to the previous sheet.
- **Toasts:** short confirmations at the top ("Game created. Your group chat is ready.").
- **Confirm dialogs:** iOS alert style, used for destructive actions (cancel game, remove player, leave game).
- **Bug report button:** a small "Something not working?" pill in the top right corner on every in-app screen. See 4.15.

## 3. Global state the user carries

- **Main sport:** the dropdown next to the greeting on Home, with "All" or one sport, each with its emoji or icon. It filters open games and courts, and preselects the sport in the Find a match and Organise forms.
- **City:** Cluj-Napoca by default. Other cities are Bucharest, Brașov, Timișoara, Iași and Baia Mare.
- **Level per sport:** Beginner, Intermediate or Advanced.

## 4. Screens and flows

### 4.1 Welcome (`#welcome`)
- Dark Abyss background with the stylised Cluj map, a city pill at the top, the wordmark and the tagline.
- Buttons: **Get started** (green) opens Create account. **I have an account** opens Sign in.

### 4.2 Create account and sign in (`#signup`)
- **Step 1:** Continue with Apple, Continue with Google, or email and password, then Continue.
- **Step 2, "About you":** "What do you play?" (pick one or more sports), then "Your level" for each sport picked, then **Start playing**.
- **Sign in:** "Welcome back". Sign in with Apple, Sign in with Google, or email and password. Forgot password?

### 4.3 Home (`#home`, `#sportmenu`)
- The light map sits behind the top of the screen.
- **Header:** city pill with the symbol, a chat icon with an unread badge (opens Chats), and a profile button showing the user's initial.
- "Good morning / afternoon / evening, {first name}", with the main sport dropdown on the same line.
- Headline "Find your game." Buttons **Find a match** (green) and **Organise a game** (Abyss).
- **Your requests:** each open Find a match request, with sport, level, days and times, and the number of matches found. Each one has **Cancel**. A request stays open until the user cancels it. The user can have more than one.
- **Open games near you:** a horizontal carousel of game cards, filtered by the main sport, with **See all** to the Games tab. Tapping a card opens the game sheet (4.10).
- **Feed:** events (for example the Transylvania Open), local sports news and friends' achievements, each with a Cheer button. Sample items are in `seed.json` under `SAMPLE_FEED`.

### 4.4 Find a match (`#find`, `#findperday`)
- **Sport:** chips.
- **Where:** city picker, with the subtitle "Near you".
- **Level:** Beginner, Intermediate or Advanced.
- **Days you can play:** the next 7 days as round day buttons, plus "Every day".
- **Times:**
  - Tiles: Anytime ("No restrictions, any hour"), Morning 08-12, Midday 12-16, Afternoon 16-19, Evening 19-23.
  - The **Per day** switch opens an hour grid for each picked day. You tap or drag across hours like selecting photos in the iPhone Photos app, and tapping a day header selects the whole day. Hints: "Pick your days first, then mark the hours for each one." and "Tap or drag across the hours you can play. Tap a day to select all of it."
- **Distance:** 3, 5 or 10 km.
- **Send request:** disabled until the request is complete.

### 4.5 Searching and results (`#searching`, `#results`)
- **Searching:** the Courtal symbol pulses over the map with "Finding your match" and a one-line summary of the request. The tab bar and header stay visible.
- **Results:**
  - Title "{n} matches", a "Request open" pill, and a filter bar of dropdowns for sport, level and days.
  - Match cards show the court image, title, venue, a date tile, filled spots as dots, the level and **Join**. Tapping the card opens the game sheet.
  - **Empty result:** plain text only: "No one yet. Your request stays open. We'll tell you as soon as someone fits. You can also try another day or time above." Plus **Organise it yourself**.
  - **Cancel request** ends the request.

### 4.6 Organise a game (`#organise`)
Fields, in order:
1. **Sport:** chips.
2. **Format:** segmented control per sport, for example Football 5v5, 6v6 or 7v7. The total number of players is shown.
3. **Play with positions:** switch, on by default. Shown only for formats with positions (football, volleyball 6v6, basketball 5v5, padel sides). When it is off, all spots are generic.
4. **Level.**
5. **Players:** one row per position with "filled of total". The organiser is "You". Tap + to add a name to a spot.
6. **Invite people you played with:** quick-add chips of past teammates. They fill the first free spot.
7. **Where:** city, then the venues that host the sport (chips), or type a venue name.
8. **Court:** I have a court, or Find one later. With "Find one later", players pick the time ("Players pick a time").
9. **Day:** the next 7 days.
10. **Start:** every hour from 06:00 to 23:00, plus minutes :00 or :30.
11. **Length:** 60, 90 or 120 min.
12. **Repeat:** Once, Weekly or Biweekly. When it repeats, a line confirms it: "Every Wednesday at 19:00. Your players get the invite each time."
13. **Who can join:**
    - **Open to everyone** is a switch, **off by default**.
    - Off: "Only people with your invite link can join".
    - On: "Anyone on Courtal can ask for the spots below", followed by checkbox rows for each position that still has free spots ("Open these spots", each with "{n} left"). The organiser unticks the positions they do not want strangers in.
14. **Create game:** a toast says "Game created. Your group chat is ready." and the share screen opens.

### 4.7 Share (`#share`)
- "Your game is ready." with a summary card of the game.
- The invite link (`courtal.app/g/{code}`) with **Copy**.
- **Message:** a RO / EN switch showing the invite message, built from the template below.
- **Open the group chat.**
- **See what players get** opens the invite page preview.
- **Share invite** opens the system share sheet. The prototype shows a custom one with WhatsApp, Messages, Instagram and Mail.

Invite message template:

```
RO
{Sport format}, {zi} la {ora}. Cine vine?
La {bază}, nivel {nivel}.
Lipsesc {n} {poziție}, ... și {n} {poziție}.
Intră aici: {link}

EN
{Sport format}, {day} at {time}. Who's in?
At {venue}, {level} level.
Need {n} {position}, ... and {n} {position}.
Join here: {link}
```

For a repeating game, the day becomes "în fiecare miercuri" / "every Wednesday", or "o dată la două săptămâni, miercuri" / "every other Wednesday".

Example: "Fotbal 6v6, sâmbătă la 19:00. Cine vine? La Făget Sport Arena, nivel mediu. Lipsesc 1 portar, 3 fundași, 2 mijlocași și 3 atacanți. Intră aici: courtal.app/g/7KQ2"

Position names in both languages are in `seed.json` under `POSITIONS`, and the templates above, with the repeating and "Find one later" variants, are under `INVITE_TEMPLATES`.

### 4.8 Invite page (`#invite`)
This is what someone sees when they open the link. They may not have the app, so it must work as a **web page**, with a prompt to get the app.
- "{Organiser} invited you", the game card, date, venue and level.
- **Pick your spot:** radio rows of positions with "{n} open". With "Find one later" games, it shows "When can you play?" instead.
- **Your name**, then **Join game**.
- Confirmation: "You're in." with **Add to calendar** and **Open in Google Maps**.

### 4.9 Games tab (`#games`)
- "Open games", "Near you this week".
- **List / Calendar** switch. Calendar is the default.
- Sport filter chips.
- **Calendar:**
  - A week strip, with dots on days that have games.
  - The cards for the chosen day ("Tomorrow, Wed 2 Dec", "1 game"), or "No open games this day."
- The user's own game shows as an "Organised by you" card with the number of requests. Tapping it opens the organiser sheet (4.11).
- **Card states:** Join, Pending, You're in.

### 4.10 Game sheet (`#gamedetail`)
- **Hero:** court image with the date and time, the title and the venue.
- **Info grid:** When, Format, Level, Spots open.
- **Open in Google Maps:** links to `https://www.google.com/maps/search/?api=1&query={venue}, Cluj-Napoca`.
- **Pick your position:** radio rows with "{n} open". This comes **before** the player list.
- "Organised by {name}", then the players with level, number of games and position. Tapping a player opens their profile sheet. This works both before and after joining.
- **Join flow:**
  - Primary button "Ask to join as {position}".
  - Then **Pending**, with Cancel.
  - When the organiser accepts: "{Organiser} accepted you. You're in." (the prototype simulates this after 4.5 s).
  - Then **You're in**, with Leave and **Group chat**.

### 4.11 Organiser sheet (`#organiser`)
- The same hero and info as the game sheet, plus **Open in Google Maps**.
- **Group chat** button, plus a label showing "Private" or "Open to everyone".
- **Want to join:** each request shows name, position and level, with **Decline** and **Accept**.
- **Players:** each player with **Remove** (asks for confirmation).
- **Split the cost:**
  - Court price in RON, then "Each of {n} players pays", with the amount rounded up.
  - Payment method: Revolut, Transfer or Cash.
  - Each player has a **Paid / Not paid** toggle.
  - **Send payment requests**. Once sent, the button becomes **Send a reminder**, which goes only to players who have not paid.
- **Cancel game:** red text button with a confirm dialog.
- **Footer:** Share invite and Edit game. Edit game opens the Organise form, prefilled.

### 4.12 Group chat (`#chat`) and Chats inbox (`#chats`)
- **Creation:** a chat is created automatically with every game. Members are the organiser and accepted players.
- **Closing:** the chat closes when the game ends. For a repeating game, each occurrence needs a rule (see `04-open-decisions.md`).
- **Chat screen:**
  - Header: the game title, and "{n} players, until the game ends".
  - A system message: "Group chat for your game. It closes when the game ends."
  - Other people's bubbles are white on the left, with their name above. Your bubbles are Abyss on the right.
  - Input with a send button. Enter sends.
- **Ways in:**
  - The share screen.
  - The organiser sheet.
  - The game sheet, once you are in.
  - The chat icon on Home.
- **Chats inbox:**
  - Title "Chats", with "Every game gets one. It closes when the game ends."
  - One row per chat: sport image, game title, day, last message, and a green dot when unread.
  - Opening a chat marks it read.
  - Empty state: "No chats yet. Join or organise a game and its chat shows up here."

### 4.13 Courts (`#courts`, `#venue`)
- **List:** "Courts", "{n} venues in Cluj-Napoca", a search field, sport chips, and venue cards with an image and a booking badge (Book online, Online and phone, Phone only).
- **Venue sheet:**
  - Name and the sports offered.
  - A "Booking" row showing how the venue takes bookings (for example "Online, card payment" or "By phone").
  - **Open booking page** for online venues, or a call button for phone venues.
  - **Organise a game here**, which opens Organise with the venue preselected.
- The venue list and booking methods come from the venue interviews (`seed.json` `VENUES`, `docs/research/sinteza-discutii-baze-cluj.md`). Real booking URLs and phone numbers still need to be collected and confirmed with each venue.

### 4.14 Profile (`#profile`)
- **Top:** name and city, plus stats for games played, organised and "new players" (people met through Courtal).
- **Level:** per sport, with a bar and the number of games played.
- **Badges:** earned and in progress, for example First game, First game organised, Full squad, Three sports, 5 games with new people, and 4 weeks in a row (see `BADGES`).
- **Your games:** Joined and Organised switch. Each game opens its sheet to manage it.
- **History:** past games with "{n} new to you".
- Notifications, Sign out.
- **Player profile sheet** (someone else's): initial, name, level for that sport, games played and preferred position.

### 4.15 Bug report (`#bug`)
- **Trigger:** the "Something not working?" pill in the top right corner of every in-app screen, also above open sheets. It is not shown on Welcome.
- **Form:**
  - "Where": chips with the current screen preselected (Home, Find a match, Organise, Games, Chat, Courts, Profile, Something else).
  - "What happened?": required text.
  - "How much does it get in the way?": Small thing, Annoying or Blocks me.
  - "Add a screenshot": switch, on by default.
  - A note: "Your phone model, iOS version and app version are added automatically."
- **Send report:** shows "Thanks. Report sent." and returns to the sheet that was open before.
- **On a real iPhone** the pill must sit below the status bar. In the prototype it sits where the clock would be.

## 5. Rules

### Visibility and joining
- Every game is **private by default**. Only people with the invite link can join.
- A game appears in public lists only if the organiser turns on **Open to everyone**, and then only for the positions they ticked.
- A stranger who joins through public lists sends a **request** that the organiser accepts or declines. Whether people who come through the invite link also need approval is an open decision.
- Players can leave, and organisers can remove players. Both ask for confirmation.

### Find a match requests
- A request stays open until the user cancels it, and the user can have more than one.
- The user should be notified when a new game fits. The matching rules are an open decision.

### Recurring games
- A game can repeat weekly or every two weeks, on the same day and at the same time.
- Players get the invite each time. How spots carry over between occurrences is open (see the priority list in the volleyball interview).

### Cost split
- Each player pays the court price divided by the number of filled spots, rounded up to the whole RON.
- Courtal sends payment requests and tracks who has paid, but does not move money in this version (see open decisions).

### Group chat
- One chat per game. Only the organiser and accepted players can read and write.
- The chat closes when the game ends.

## 6. Not in the prototype yet (from the volleyball organiser interview)

These came out of the interview with Mircea, a volleyball organiser, and are proposed but not approved:
- **P0:** a permanent group, a priority list by rotation, sign-up deadlines, replacements in waves, attendance and payments in one list.
- **P1 and P2** items are listed in `docs/research/features-interviu-mircea-volei.md`.

Ask the team before building any of them.
