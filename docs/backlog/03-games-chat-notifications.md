# EPIC E4 | Games | m3

Everything around a game after it exists:
- browsing open games near you;
- asking to join a public game and waiting for the organiser;
- the organiser accepting, declining and removing players;
- Home with the open games carousel;
- the Games tab with its calendar.

Rule from the spec: games are private by default. Strangers only see a game when the organiser turned on "Open to everyone", and only for the positions they ticked. Strangers always send a request the organiser approves.

## STORY E4-S1 | Write the API contract for open games, join requests and my games | backend | S | m2 | needs: E3-S1

**Why.** The Home carousel, the Games tab, the game sheet and the organiser sheet all need these endpoints. Writing them first lets agent B start the screens.

**What to add to `api/openapi.yaml`.**
- **Open games:** list by city, sport and day range, with paging.
- **Join requests:** ask to join with a position, cancel my request, leave a game.
- **Organiser actions:** accept or decline a request, remove a player.
- **My games:** the games I joined (with pending or accepted status) and the games I organised.
- **Game detail** in two views:
  - for players, showing the roster, organiser and my status;
  - for the organiser, adding the requests list.
- **Public player profile:** first name, initial, level in that sport, games played, preferred position. Never contact details.

**Done when.**
- The contract is merged.
- The mock has examples matching the sample games in the kit (Mara's tennis doubles, Vlad's football 6v6 and the others).

## STORY E4-S2 | Implement the open games list | backend | M | m3 | needs: E4-S1, E3-S3

**Why.** "Open games near you" on Home and the Games tab are how people find a game to join without organising one.

**What to build.**
- **Return only:**
  - games whose organiser turned on "Open to everyone";
  - that are scheduled, in the future and not full;
  - with at least one public position that still has a free spot.
- **Filters:** city (Cluj-Napoca by default), sport (or all), day or range of days.
- **For each game:**
  - sport, format, title, venue, day and time, level;
  - filled and total spots, the public positions with how many are left;
  - the organiser's first name;
  - my status if I already asked or joined.
- **Leave out** games I organise (they show separately as "Organised by you").
- **Sorting and paging:** sorted by start time, with paging.
- **Indexes** so the query stays fast with thousands of games.

**Done when.**
- Integration tests check that:
  - private games never appear;
  - only ticked positions are offered;
  - full and past games are excluded;
  - filters work.

## STORY E4-S3 | Implement join requests and roster changes | backend | L | m3 | needs: E4-S1, E3-S3

**Why.** This is the trust mechanism of Courtal. Strangers ask, organisers decide. It must be correct even when several people act at the same moment.

**What to build.** A clear set of statuses for each spot: requested, accepted, declined, removed, left.
- **Player:**
  - **Ask to join** with a position (or without, when positions are off). Allowed only for open positions with a free spot and only once per game.
  - **From the invite link** (decision D2): when the organiser chose approval for the link, people with the link can ask for any free spot, not only the public ones.
  - **Cancel my request** while it is pending.
  - **Leave** after being accepted. The spot opens up again.
- **Organiser:**
  - **Accept** a request. Fails cleanly if the position filled up in the meantime.
  - **Decline** a request.
  - **Remove** a player.
- **No overbooking.** When two people take the last spot at the same moment, only one succeeds (database lock or version check).
- **Events.** Every change produces an event (for notifications in E9 and chat membership in E5), for example "request received", "accepted", "declined", "removed", "left".
- **Who can do what.** Only the organiser can accept, decline or remove. Only the player can cancel or leave.

**Done when.**
- Integration tests cover every transition, the forbidden ones (for example accepting someone into a full position, or a player accepting themselves) and the race for the last spot.

## STORY E4-S4 | Implement my games and player profiles | backend | M | m3 | needs: E4-S3

**Why.** The Games tab, the profile's "Your games" and the game sheets need to know which games I am part of and who else plays.

**What to build.**
- **My games:**
  - **Joined:** pending and accepted, with the organiser's name.
  - **Organised:** with the number of waiting requests.
  - Upcoming games first.
- **Game detail:**
  - **For a player:** the hero data, the info grid (When, Format, Level, Spots open), the open positions, "Organised by {name}" and the players with level, number of games and position.
  - **For the organiser:** the same, plus the requests waiting and the visibility (Private or Open to everyone).
- **Public player profile:** initial, first name, level in the game's sport, games played and preferred position.
- **Missing level.** It is empty for players who have not set one yet (decision D3).
- **Privacy.** Last names, emails and phone numbers of other players never appear in any response. A test checks every response schema for this.

**Done when.**
- Integration tests cover both views and the privacy check.

## STORY E4-S5 | Build Home | web | M | m3 | needs: E4-S1, E1-S5

**Why.** Home is where people land every time. It has to show the two main actions and what is happening near them (screenshots `03-home` and `04-sportmenu`).

**What to build**, matching the prototype:
- **Map.** The light Cluj map behind the top of the screen.
- **Header:**
  - a city pill with the Courtal symbol;
  - a chat button with the unread badge (opens the Chats inbox from E5; shows no badge until then);
  - a profile button with the user's initial.
- **Greeting:** "Good morning / afternoon / evening, {first name}", using the time in Cluj.
- **Main sport menu.** On the same line, with All or one sport, each with its emoji or icon. It:
  - filters open games on Home and in Courts;
  - preselects the sport in Find a match and Organise;
  - is saved to the profile.
- **Headline and actions:** "Find your game." with Find a match (green) and Organise a game (Abyss).
- **Your requests** section (filled in by E6-S4).
- **Open games near you:**
  - a horizontal carousel of game cards filtered by the main sport;
  - See all goes to the Games tab;
  - tapping a card opens the game sheet (E4-S7).
- **Feed section** placeholder (E10).

**Done when.**
- Home matches the screenshots at 390 x 844 with real data from the backend.
- It works at every phone size in `AGENTS.md`.
- Changing the main sport updates the carousel and persists after reload.

## STORY E4-S6 | Build the Games tab | web | M | m3 | needs: E4-S1, E1-S5

**Why.** The Games tab is where people look for a game this week and see their own (screenshot `14-games`).

**What to build.**
- **Header:** "Open games", "Near you this week".
- **List / Calendar switch,** with Calendar as the default.
- **Sport filter chips.**
- **Calendar view:**
  - a week strip with a dot on each day that has games;
  - the cards for the chosen day under a title like "Tomorrow, Wed 2 Dec" and a count ("1 game");
  - "No open games this day." when empty.
- **List view:** all open games this week in time order.
- **Your own game:**
  - shows as an "Organised by you" card with the number of requests;
  - tapping it opens the organiser sheet (E4-S8).
- **Card states:** Join (opens the game sheet), Pending, You're in.
- **Dates** are always computed from today in Cluj. Nothing is hard-coded like the prototype's fixed December week.

**Done when.**
- The tab shows real games from the backend in both views.
- Filters and day selection work and survive a reload.

## STORY E4-S7 | Build the game sheet and the join flow | web | M | m3 | needs: E4-S1

**Why.** This is where a player decides to join a game and follows their request (screenshot `15-gamedetail`).

**What to build.**
- **Hero:** court image with date and time, the title and the venue.
- **Info grid:** When, Format, Level, Spots open.
- **Open in Google Maps** link.
- **Pick your position:** radio rows with "{n} open". This comes before the player list.
- **Organiser and players:**
  - "Organised by {name}", then the players with level, number of games and position;
  - tapping a player opens their profile sheet on top (closing it returns to the game);
  - this works before and after joining.
- **Join flow:**
  - **Ask:** the main button says "Ask to join as {position}", or "Pick a position first" until one is picked.
  - **Pending:** "Waiting for {organiser} to accept you", with Cancel.
  - **Accepted:** shown live or on the next visit, with the toast "{Organiser} accepted you. You're in."
  - **You're in:** with Leave (asks for confirmation: "Leave this game?") and Group chat.
- **Player profile sheet:** initial, name, level for the sport, games played and preferred position.
- **Missing level.** Players may not have set a level yet (decision D3). Ask the team how to show that if the prototype has no case for it.

**Done when.**
- A second test user can ask to join a public game.
- The organiser accepts in another browser, and the first user sees "You're in" without a manual refresh, or at the latest when they reopen the sheet.

## STORY E4-S8 | Build the organiser sheet | web | M | m3 | needs: E4-S7

**Why.** Organisers manage their game from here: requests, players, sharing and cancelling (screenshot `16-organiser`).

**What to build.**
- **Hero and info** as on the game sheet, plus Open in Google Maps.
- **Group chat button,** plus a label showing "Private" or "Open to everyone".
- **Want to join:** each request with name, position and level, and Decline or Accept. This includes requests from the invite link when the organiser chose approval (decision D2).
  - Tapping the name opens the player's profile sheet.
  - When a position is already full, Accept is not offered for it.
- **Players:**
  - each player with Remove, which asks for confirmation;
  - the organiser shows as "You, organiser" and cannot be removed.
- **Split the cost** (built in E10-S4; leave room for it).
- **Cancel game:** red text button. The confirm dialog says "Cancel this game?" and "Everyone who joined gets a message."
- **Footer:**
  - Share invite opens the Share sheet;
  - Edit game opens the Organise sheet prefilled.

**Done when.**
- An organiser can accept, decline and remove players, edit the game and cancel it.
- Each change shows the right toast and updates the lists.

# EPIC E5 | Group chat | m3

Every game gets a group chat:
- created automatically with the game;
- open to the organiser and accepted players only;
- closed when the game ends.

People reach it from the Share sheet, the organiser sheet, the game sheet once they are in, and the chat icon on Home. The Chats inbox lists every chat with an unread badge.

## STORY E5-S1 | Write the API contract for the group chat | backend | S | m3 | needs: E4-S1

**Why.** The chat uses REST for history and a live connection for new messages. Both need to be agreed before the two agents build their sides.

**What to add.**
- **REST:**
  - list my chats (with game title, image, day, last message and unread flag);
  - read a chat's messages (newest first, with paging);
  - send a message;
  - mark a chat as read.
- **Live connection:** a WebSocket (STOMP) endpoint with:
  - one topic per chat;
  - how the client authenticates (cookie for the website, bearer token for apps);
  - the message format pushed to clients.
- **Read-only chats.** A chat that has closed is read-only, and the contract says how clients learn that.

**Done when.**
- The contract and the live message format are documented and merged.

## STORY E5-S2 | Build the group chat backend | backend | L | m3 | needs: D6, E5-S1, E4-S3

**Why.** Organisers today coordinate in WhatsApp groups they have to create and clean up by hand. A chat per game that appears and disappears on its own is part of what makes Courtal useful.

**What to build.**
- **Chat, chat member and message tables**, as in `kit/docs/03-data-model.md`.
- **Lifecycle:**
  - A chat is created with every game, with the system message "Group chat for your game. It closes when the game ends."
  - Membership follows the game: the organiser and accepted players are members. Someone who leaves or is removed loses access.
- **Messages:**
  - send and read with paging;
  - unread counts per member from the last time they read;
  - live delivery to everyone connected to that chat.
- **Closing.** A scheduled job closes chats when the game ends and applies the rules from decision D6 (read-only, then deletion after the agreed time).
- **Limits.**
  - Message length limit and basic rate limit.
  - Messages are plain text only (no HTML).

**Done when.**
- Integration tests cover:
  - creating the chat with the game;
  - a non-member being refused;
  - live delivery to two connected clients;
  - unread counts;
  - closing at the end time.

## STORY E5-S3 | Build the chat sheet | web | M | m3 | needs: E5-S1

**Why.** Players use the chat to agree on details ("Who brings the ball?"). It should feel like a normal messaging app (screenshot `17-chat`).

**What to build.**
- **Header:** the game title, and "{n} players, until the game ends".
- **Messages:**
  - the system message at the top;
  - other people's messages in white bubbles on the left, with their name above;
  - my messages in Abyss bubbles on the right.
- **Input:** a text input with a send button. Enter sends on desktop.
- **Live:** new messages appear immediately. If the connection drops (a phone going to sleep, a tunnel), the sheet reconnects and fetches what it missed.
- **Older messages** load when scrolling up.
- **Closed chat:** after the game, the input is replaced by a short line saying the chat is closed.
- **Navigation.** Opening from another sheet (game, organiser, inbox) returns to it when closed.

**Done when.**
- Two browsers can chat live.
- Messages survive a reload.
- A closed chat cannot be written to.

## STORY E5-S4 | Build the Chats inbox and the unread badge | web | S | m3 | needs: E5-S3

**Why.** People are in several games at once and need one place to see which chats have something new (screenshot `18-chats`).

**What to build.**
- **Title:** "Chats", with "Every game gets one. It closes when the game ends."
- **One row per chat:** sport image, game title, day, last message ("You: ..." for your own), and a green dot when unread.
- **Reading.** Opening a chat marks it read and returns to the inbox when closed.
- **Empty state:** "No chats yet. Join or organise a game and its chat shows up here."
- **Badge.** The unread count on the Home chat button stays current while the app is open.

**Done when.**
- The badge and dots update when a message arrives in another browser.
- Opening the chat clears them.

# EPIC E9 | Notifications | m3

People need to know when something happens without keeping Courtal open:
- a join request arrives;
- they were accepted;
- a new match fits their request;
- a message arrived;
- a game changed or was cancelled.

This epic adds the notification system to the backend, with email and web push for the website. It is built so mobile push (Firebase and Apple) plugs in later without changes.

## STORY E9-S1 | Create notification events and the in-app list | backend | M | m3 | needs: E4-S3

**Why.** Every feature produces events that someone should hear about. One central system avoids each feature inventing its own.

**What to build.**
- **Notification types** (from `kit/docs/03-data-model.md`):
  - a join request arrives (to the organiser);
  - you were accepted or declined;
  - a new match fits your open request;
  - a new message in a game chat;
  - a payment request or reminder;
  - a game was changed or cancelled;
  - the next occurrence of a repeating game.
- **Storage.** Each notification is stored per user, with:
  - a type;
  - a short text in the kit's tone, in the user's language (Romanian or English, decision D4);
  - a link target (which game or chat);
  - read or unread.
- **Endpoints:** list my notifications and mark them read.
- **Noise control.** Group bursts, for example many chat messages become "3 new messages in Football 6v6".

**Done when.**
- Integration tests check that each feature event creates the right notification for the right people, and never for the person who caused it.

## STORY E9-S2 | Deliver notifications by email and web push | backend | M | m3 | needs: E9-S1, D13

**Why.** A notification only helps if it reaches the person. On the website that means email and browser push.

**What to build.**
- **Preferences:** which notification types go by email and which by push. Defaults:
  - join requests and accept/decline by push and email;
  - chat messages by push only.
- **Web push:**
  - store browser subscriptions per user;
  - send with VAPID keys;
  - remove subscriptions the browser reports as expired.
- **Email:**
  - short emails with one link, in the user's language (decision D4), sent through the provider from decision D13 (Mailpit locally);
  - respect quiet grouping (no email per chat message).
- **Later channels.** Firebase (Android) and Apple push (iOS) can be added later as extra channels without changing the events.

**Done when.**
- Locally, an organiser receives a push in a second browser and an email in Mailpit when someone asks to join.
- Turning a type off stops it.

## STORY E9-S3 | Add web push and notification settings to the website | web | M | m3 | needs: E9-S2

**Why.** Browsers only allow push after the person agrees, and asking at the wrong moment gets a permanent "no".

**What to build.**
- **Service worker** that receives push messages and opens the right game or chat when tapped.
- **Asking at a useful moment:** right after someone creates a game ("Get told when people ask to join?") or asks to join one ("Get told when you are accepted?"). Never on first visit.
- **Settings.** The Notifications row in Profile opens settings per type (push and email) and shows if push is blocked in the browser, with a short line on how to unblock.
- **iPhone.** Web push on iOS only works when the site is added to the Home Screen. Show a short hint there instead of a broken button.

**Done when.**
- On Android Chrome and desktop, a join request triggers a push that opens the organiser sheet.
- On an iPhone, the hint appears and push works once the site is added to the Home Screen.
