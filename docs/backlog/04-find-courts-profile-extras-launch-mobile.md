# EPIC E6 | Find a match | m4

For players without a group:
1. They say when, where and at what level they want to play.
2. Courtal shows open games that fit.
3. The request stays open and they get told when something new fits.

A player can have several open requests. Each stays open until they cancel it.

## STORY E6-S1 | Write the API contract for match requests | backend | S | m4 | needs: E4-S1

**Why.** The Find a match sheet, the results screen and "Your requests" on Home all use these endpoints.

**What to add.**
- **Requests:** create, edit, list my open requests, cancel.
- **Matches:** list the matches for one request.
- **Request schema:**
  - sport, level, city, distance (3, 5 or 10 km);
  - days (real dates, not offsets);
  - **either** time windows (anytime, morning 08-12, midday 12-16, afternoon 16-19, evening 19-23) **or** hours per day when "Per day" is on.
- **Match schema:** an open game card plus why it matched, which the website can use later.

**Done when.**
- The contract is merged and the mock returns a request with two matches and one with none.

## STORY E6-S2 | Implement match requests and the matching service | backend | L | m4 | needs: D7, E7-S1, E6-S1, E4-S2

**Why.** Matching is what makes Find a match more than a search box. It keeps working for the player after they close the app.

**What to build.**
- **Store requests** with all their fields. Several can be open per user. A request ends only when its owner cancels it.
- **Matching rules** from decision D7. Proposed:
  - same sport and city;
  - level within one step;
  - game time inside the chosen days and hours;
  - venue within the chosen distance of the player (uses venue coordinates from E7-S1);
  - a public position with a free spot;
  - never the player's own games.
- **When matching runs:**
  - when a request is created or edited;
  - when an open game is created, changed or gets a free spot again.
- **Results.** Matches are stored per request, so the count on Home is instant. A notification is sent for each new match (E9).
- **Past dates.** Days in the past are ignored. When all of a request's days have passed, it stays open but shows no matches.

**Done when.**
- Integration tests cover each rule, a new game matching an existing request, and a cancelled request no longer matching.

## STORY E6-S3 | Build the Find a match sheet | web | L | m4 | needs: E6-S1

**Why.** This is how a player tells Courtal when they can play. It must be quick, especially the hour grid (screenshots `05-find` and `06-findperday`).

**What to build**, with the prototype's wording:
- **Sport:** chips, preselected from the main sport.
- **Where:** the city picker, with "Near you" as the subtitle.
- **Level:** Beginner, Intermediate or Advanced.
- **Days you can play:** the next 7 days as round day buttons, plus "Every day" (which becomes "Clear" when all are picked).
- **Times:** tiles for Anytime ("No restrictions, any hour"), Morning 08-12, Midday 12-16, Afternoon 16-19 and Evening 19-23.
- **Per day.** A switch that opens an hour grid for each picked day.
  - You tap or drag across hours like selecting photos in the iPhone Photos app.
  - Tapping a day header selects the whole day.
  - Drag must work with a finger and with a mouse.
  - Hints: "Pick your days first, then mark the hours for each one." and "Tap or drag across the hours you can play. Tap a day to select all of it."
- **Distance:** 3, 5 or 10 km.
- **Send request:** disabled until the request is complete.
- **Editing.** An existing request opens the same sheet prefilled.

**Done when.**
- Requests with time windows and with per-day hours can both be sent.
- Drag selection works on an iPhone, an Android phone and a desktop browser.

## STORY E6-S4 | Build searching, results and Your requests | web | M | m4 | needs: E6-S3

**Why.** After sending a request, the player wants to see what fits now and know the request keeps working (screenshots `07-searching` and `08-results`).

**What to build.**
- **Searching:**
  - the Courtal symbol pulses over the map, with "Finding your match" and a one-line summary of the request;
  - with Reduce Motion on, the symbol stays still;
  - the tab bar and header stay visible.
- **Results:**
  - Title "{n} matches", a "Request open" pill and a filter bar of dropdowns (sport, level, days, time, city) that edit the request in place.
  - Match cards with the court image, title, venue, date tile, spot dots, level and Join. Join opens the game sheet, where the normal request flow applies (never an instant join).
  - **Empty result:** "No one yet. Your request stays open. We'll tell you as soon as someone fits. You can also try another day or time above." with **Organise it yourself**, which opens Organise prefilled with the sport, days and times.
  - **Cancel request,** with a confirm dialog.
- **Your requests on Home:**
  - each open request with sport, level, days and times, and the number of matches;
  - tapping opens its results;
  - Cancel asks for confirmation.

**Done when.**
- A request that fits a public game shows it as a match.
- A request that fits nothing shows the empty text.
- Both appear on Home until cancelled.

# EPIC E7 | Courts | m4

Find a court:
- the venues in the city;
- the sports each one offers;
- how each one takes bookings.

Courtal does not take bookings in this version. It sends people to the venue's own booking page or phone number, as decided after the venue interviews.

## STORY E7-S1 | Collect and confirm the venue details | team | M | m4 | needs:

**Why.** The seed has 7 venues from the interviews, but no address, coordinates, booking link, phone number or photo. Without them the Courts tab cannot send anyone anywhere, and Find a match cannot measure distance.

**What to collect, for each venue in `kit/data/seed.json`:**
- the exact address;
- coordinates (latitude and longitude);
- the booking page URL (for online venues);
- the phone number for bookings;
- photos, used only with the venue's permission.

Record the source and the date checked for each.

**Also answer.**
- Why Match Ball (which books online) is not in the list.
- Whether Hoia Tenis Club, which currently runs at Clujana, should appear separately.
- Which venues contacted later (Club Transilvania, Cotton, Smash Sports Center) should be added.

**Done when.**
- The details are added to the seed (through agent A) and confirmed with each venue.
- The current court images stay as placeholders until real photos are allowed.

## STORY E7-S2 | Implement the venues API | backend | S | m4 | needs: E0-S10

**Why.** The Courts tab, the venue sheet and the venue chips in Organise all read venues from the backend.

**What to build.**
- **Contract and endpoints:**
  - list venues by city and sport;
  - search by name (accents ignored, so "faget" finds "Făget");
  - read one venue.
- **Venue data:** name, short name, sports, booking method (online, phone or both), the booking note ("Tennis online, football by phone"), address, coordinates, booking URL, phone and photos, when known.
- **Updates.** Venue data comes from the seed and is updated when the seed changes (E7-S1).

**Done when.**
- Integration tests cover filtering, accent-insensitive search and a venue with missing details.

## STORY E7-S3 | Build the Courts tab and the venue sheet | web | M | m4 | needs: E7-S2

**Why.** "Find a court" is one of the three things Courtal promises (screenshots `12-courts` and `13-venue`).

**What to build.**
- **Courts tab:**
  - "Courts", "{n} venues in Cluj-Napoca";
  - a search field and sport chips;
  - venue cards with an image and a booking badge (Book online, Online and phone, Phone only).
  - Empty search: "No venue found" (or "No {sport} venues yet" for a sport filter), with Organise a game.
- **Venue sheet:**
  - the name and the sports offered;
  - a Booking row showing how the venue takes bookings, and the address when known;
  - **Open booking page** for online venues (opens the venue's site in a new tab), or **Call venue** for phone venues (a `tel:` link);
  - **Organise a game here,** which opens Organise with this venue preselected.
- **Missing details.** If a venue's URL or phone is not known yet, hide that button rather than show a broken one.

**Done when.**
- The tab lists the venues from the backend.
- Search and chips filter them.
- The booking button and Organise a game here work.

## STORY E7-S4 | Extend the national venue scrape to every town | backend | M | m4 | needs: D5

**Why.** D5 opens Courtal to all of Romania. The national scrape of 2026-12-14 (`ro_sports_booking.py`, 2,394 venues) is the starting list, but it was written as a survey of how venues take bookings: Google was searched in only 74 places, 794 venues have no city, and its filter dropped some real venues.

**What to build.**
- **Into the repository:** move the script into `backend/tools/venues/` with a README. The Google key comes from `GOOGLE_MAPS_API_KEY` in the environment and is listed, without a value, in `.env.example`. The download cache stays out of git.
- **Every town:** run the Google search in every town (municipiu and oraș, about 320) and in Bucharest's sectors, not only the 74 places of the first run. Run `--dry-run` first and put the number of paid requests and their cost in the story for the team to approve before the paid run.
- **Keep the source:** for every venue, record where each detail came from (OpenStreetMap, Booksport, the venue's site) and the date.
- **Google is only for finding venues (D5).** Keep the Google place id of every venue found on Google, and nothing else from Google. Names, addresses, coordinates, phones and websites from Google Places are never committed or kept; the download cache is deleted after each run, and within 30 days at most.
- **Read the venue's own pages:** for every venue with a website or Facebook page, read its name, address, phones and booking page from there.
- **Fix the filter:** venues such as Complexul Tineretului, Complexul Studențesc Tei and Baza ASPOL in Bucharest were dropped as non-court places. Keep places whose Google type is `sports_complex` when their name says court, base or complex, and list what is still dropped.
- **Output:** the raw list (`venues.csv`) holds only data Courtal may keep: details from OpenStreetMap, Booksport and the venues' own pages, plus Google place ids. Turning it into Courtal venues is E7-S8.

**Done when.**
- The scrape runs again from the repository with one command and the cached downloads.
- The team has approved the cost and the full run is done.
- The report shows the number of venues per county, and the dropped venues named above are in.
- No key or token is committed, and nothing from Google but place ids is in the output.

## STORY E7-S5 | Load Romania's towns, communes and metropolitan areas | backend | M | m4 | needs: D5

**Why.** D5 makes every town and commune a place, with communes of a metropolitan area belonging to their city and Bucharest one city with Ilfov. The backend knows six cities today.

**What to build.**
- **Places from OpenStreetMap:** the boundary of every town and commune (UAT) in Romania, with its name (with diacritics), county, kind (municipiu, oraș or comună), SIRUTA code (`ref:siruta`), a centre point and population where OpenStreetMap has it. Boundaries may be simplified. The data is ODbL, credited as "OpenStreetMap contributors".
- **Metropolitan areas:** collect the official member communes of each metropolitan area from each metropolitan association's own pages into a data file, with the source and date for each. The team reviews the file in the pull request. Bucharest takes all of Ilfov.
- **The city a place belongs to:** a commune in a metropolitan area, or in Ilfov, belongs to its city; every other place is its own city. Florești and Apahida stay under Cluj-Napoca (D25).
- **Location to place:** find the place whose boundary contains a point, and its city. A point outside Romania has no place. PostGIS or an in-app geometry library, chosen in the pull request.
- **Existing data:** the current city ids (`cluj` and the others) keep working; venues, games, match requests and profiles that use them point to the matching places.
- **Refresh:** a documented, repeatable way to load a newer OpenStreetMap extract.

**Done when.**
- Integration tests: a point in Florești finds Florești and the city Cluj-Napoca; a point in Voluntari finds Bucharest; a point in a commune outside any metropolitan area finds that commune; a point in Hungary finds nothing.
- The number of places loaded matches the number of towns and communes in Romania, give or take the ones OpenStreetMap lacks, which are listed.
- Existing tests that use `cluj` still pass.

## STORY E7-S6 | Write the API contract for places and venues across the country | backend | S | m4 | needs: D5

**Why.** The website needs the place search, the location lookup and the national venue list before the backend has them (contract first, AGENTS.md section 5).

**What to build.** In `api/openapi.yaml`, following `api/CONVENTIONS.md`:
- **Places:**
  - search by name, accents ignored ("brasov" finds "Brașov"), towns before communes, then by population; each result shows the county so places with the same name can be told apart;
  - read one place, with its city;
  - find the place for a latitude and longitude.
- **The player's place:** the signed-in player sets their place from their location (place and coordinates kept, D5) or from the search (place only). Other players' coordinates never appear in any response.
- **Venues across the country:**
  - list venues of a city (including the communes that belong to it) or near a location, sorted by distance, with cursor paging;
  - search by name across the country, accents ignored;
  - venues in a map area, for the pins on the venue map (COURTAL-130);
  - each venue says where its location came from (OpenStreetMap or the venue), so the website can show OpenStreetMap's credit where it is needed, and its sports may be empty while the team fills them in.
- **City fields** in existing endpoints (profile, games, match requests) say how they map to places.

**Done when.**
- The contract lints and the Prism mock serves it.
- Agent B has reviewed the pull request.

## STORY E7-S7 | Implement place search, location lookup and the player's place | backend | M | m4 | needs: E7-S5, E7-S6

**Why.** Players get their place from their phone's location, or search for it, everywhere a city was picked before (D5).

**What to build.**
- The place endpoints of E7-S6.
- **The player's place:** stored with the profile, with the coordinates it was found from when it came from a location. The coordinates are personal data: they are never returned for other players, never logged, and deleted with the account.
- **Matching (D7):** "same city" means the same city after metropolitan areas and Ilfov are applied, so a player in Florești matches games in Cluj-Napoca.

**Done when.**
- Integration tests cover the accent-insensitive search, the location lookup, setting the place both ways, and Florești matching a Cluj-Napoca game.
- A test checks that no response about another player contains coordinates.

## STORY E7-S8 | Turn the national scrape into Courtal venues | backend | L | m4 | needs: E7-S4, E7-S5

**Why.** The scrape's rows are not yet venues Courtal can show: they have sports Courtal does not support, stadiums, duplicates, raw phone lists and no booking line.

**What to build.** A repeatable import from the scrape's output to venue data the backend loads, kept in `backend/` (not in `kit/data/seed.json`, which holds the 47 Cluj-Napoca venues):
- **Which venues (D5):** a sport Courtal supports, not a stadium, and a phone, a website or a name of its own. Venues with only badminton, squash, handball or table tennis are left out.
- **Own data only (D5):** a venue goes in only with a name, a location and a phone or a booking page from OpenStreetMap, Booksport or its own pages. A venue found only on Google without them goes to the review file with its place id, not into Courtal.
- **Location:** from OpenStreetMap, or the address on the venue's own pages turned into coordinates with OpenStreetMap's geocoder (Nominatim, within its usage policy of one request a second).
- **Sports:** soccer, football and futsal become football; volleyball and beach volleyball become volleyball; tennis, padel and basketball stay. A multi-sport or generic base goes in with no sports and a flag for the team (D5).
- **Duplicates:** venues less than 150 m apart with similar names, and pitches of one complex, become one venue. A scraped venue that is one of the 47 Cluj-Napoca venues is merged into it and does not change it.
- **Place:** every venue gets its place and city from its location (E7-S5), and the locality in the address when it is not the city itself.
- **Booking:** online when a booking platform or plugin was found, phone when only a phone is known, mixed when both. The booking page is kept apart from the home page when the scrape found one. The booking lines in English and Romanian come from a few fixed sentences ("Online", "By phone", "Online and by phone"); the Romanian ones go to the team's review (D4).
- **Phones:** written as +40 numbers, the booking number first and the others kept apart, as in the seed.
- **Names:** a short name for cards; generic names get the locality ("Teren de sport, Feleacu").
- **Ids and source:** stable ids that survive a new import; the source of each detail is kept, and the Google place id where there is one (D5).
- **Review file:** a CSV for the team with every venue and its flags: no sport, no phone, generic name, merged duplicates, a mobile number that may be personal, low confidence, and the venues waiting for data of their own.

**Done when.**
- The import loads in an integration test and the counts are in the pull request: venues in, left out by reason, merged, waiting for data.
- No detail in the venue data comes from Google, apart from place ids.
- The 47 Cluj-Napoca venues are unchanged.
- Every venue has a place and a city.

## STORY E7-S9 | Serve venues across the country | backend | M | m4 | needs: E7-S6, E7-S7, E7-S8

**Why.** With about 1,500 venues, the Courts tab, the venue search in Organise and the venue map cannot load every venue at once.

**What to build.**
- The venue endpoints of E7-S6: by city with paging, near a location by distance, search across the country, and by map area.
- Indexes so these stay fast with all the venues loaded.
- The location source of each venue, for OpenStreetMap's credit.
- Venues with no sports yet are listed but left out of sport filters.

**Done when.**
- Integration tests cover paging, distance order, a search that finds a venue in another county, the map area and a venue with no sports.
- Each endpoint answers in under 200 ms with the full national data in the test database.

## STORY E7-S10 | Review the national venues | team | M | m4 | needs: E7-S8

**Why.** D5 puts about 800 to 850 venues in with little checking, and leaves the venues found only on Google waiting for data of their own. Like the Cluj-Napoca list (E7-S1), the team cleans them afterwards.

**What to do,** working from the review file of E7-S8, starting with the largest cities:
- fill in the sports of multi-sport and generic bases;
- remove venues that are closed, private or do not take bookings;
- check that mobile numbers are meant for the public, not a person's own;
- review the Romanian booking lines (D4);
- give names people can tell apart;
- for venues waiting for data, find their details on their own pages or by contacting them. Never copy them from Google Maps (D5).

Send the changes to agent A, who updates the venue data.

**Done when.**
- Every venue in the ten largest cities has been checked.
- No venue with a possibly personal number is left unchecked.

## STORY E7-S11 | Take the player's place from their location or a search | web | M | m4 | needs: E7-S6

**Why.** D5 replaces the prototype's city picker: Courtal takes the place from the phone's location, and a player who does not share it searches for the place.

**What to build.**
- **Wherever a city was picked** (sign-up, Profile, Find a match, Courts), ask for the device's location and set the player's place from it.
- **Without a location:** a search field with a list of matches below it, like the venue search (D25). Each match shows its county.
- **Show the place** where the city was shown, with a way to change it.
- Texts in Romanian and English (D4), following AGENTS.md section 4.

**Done when.**
- Playwright tests: allowing location sets the place; refusing it shows the search; searching "brasov" finds Brașov.
- The tests pass at every size in AGENTS.md section 7.

## STORY E7-S12 | Show venues across the country on the website | web | M | m4 | needs: E7-S6, E7-S11

**Why.** The Courts tab, the venue search in Organise and the venue map were built for 47 venues in one city.

**What to build.**
- **Courts tab:** "{n} venues in {city}" for the player's city, loaded page by page, and sorted by distance when the location is known.
- **Venue search in Organise:** searches the whole country, with the city under each result.
- **Venue map (COURTAL-130):** loads the pins for the area on screen.
- **Credit:** "OpenStreetMap contributors" wherever a location from OpenStreetMap is shown (D25).
- **Venues with no sports yet** show without sport tags and are left out of sport filters.

**Done when.**
- Playwright tests cover paging, a search that finds a venue in another county, and the map loading pins as it moves.
- The tests pass at every size in AGENTS.md section 7.

# EPIC E8 | Profile and badges | m4

The player's own space:
- what they played and organised;
- their level per sport;
- badges that reward playing with new people and coming back every week;
- settings and sign out.

## STORY E8-S1 | Compute player stats and history | backend | M | m4 | needs: E4-S3

**Why.** The profile shows games played, games organised and "new players" (people met through Courtal), plus a history of past games. These numbers must be computed from real games, not invented.

**What to build.**
- **Stats:**
  - **Games played:** finished games where the user was an accepted player or the organiser.
  - **Organised:** games they organised.
  - **New players:** people they met for the first time in a game on Courtal.
- **Per sport:** level and number of games played.
- **History:** past games with sport, title, date, venue, number of players and "{n} new to you". For organised games, also "Full, 12 of 12 players" when full.
- **Finishing games.** A job marks games as finished after their end time, which also feeds badges (E8-S2).

**Done when.**
- Integration tests with a few finished games produce the expected stats.
- The "new to you" count is right when the same people play twice.

## STORY E8-S2 | Implement badges | backend | M | m4 | needs: E8-S1

**Why.** Badges reward the behaviour that makes Courtal work: playing, organising and meeting new people.

**What to build.** The six badges from the seed:
- **First game.**
- **First game organised.**
- **Full squad:** a game you organised filled every spot.
- **Three sports:** played three different sports.
- **5 games with new people.**
- **4 weeks in a row:** played at least once in each of four consecutive weeks.

Each badge has:
- progress ("4 of 5") for the ones with a target;
- the date it was earned;
- an event when earned (used by the feed in E10 and for a notification).

Badges are checked when games finish, not on every page load.

**Done when.**
- Unit tests cover each badge rule, including the week boundary for "4 weeks in a row" in the Cluj time zone.

## STORY E8-S3 | Build the Profile tab | web | M | m4 | needs: E8-S1, E8-S2

**Why.** The profile is where players see their progress and manage their games (screenshot `19-profile`).

**What to build.**
- **Top:** name and city, with stats for games played, organised and new players.
- **Change your name** at any time (decision D3). It starts as the name from Google or Apple, or the part of the email before "@".
- **Sports and level (decision D3).** Sign-up no longer asks, so this is where players add the sports they play and assess their own level.
  - Each sport shows a bar and the number of games played. Tapping it changes the level.
  - A sport without a level invites the player to set one.
  - A fuller self-assessment can come in a later story.
- **Badges:**
  - earned badges with their date;
  - badges in progress greyed out with "{have} of {target}";
  - "{n} of 6 earned".
- **Your games.** A Joined / Organised switch:
  - joined games show "Waiting for {organiser}" or "Confirmed" with Cancel or Leave;
  - organised games show requests waiting, with Manage.
  - Each opens its sheet.
  - Empty texts: "No games yet. Find one on Home." and "You have not organised a game yet."
- **History:** past games with "{n} new to you", with a Played / Organised switch.
- **Settings:** Notifications (E9-S3), Delete account (with a confirm dialog), Sign out.

**Done when.**
- The tab shows real stats, badges, games and history from the backend, and matches the screenshot.

# EPIC E10 | Extras | m5

The remaining features from the prototype:
- repeating games;
- splitting the court cost and tracking payments;
- the Home feed;
- the in-app bug report.

Each is split into a backend story and a website story so the two agents can work in parallel.

## STORY E10-S1 | Implement repeating games in the backend | backend | L | m5 | needs: D8, E3-S3

**Why.** Many groups play every week at the same time. Organisers should set the game up once (research: recurring groups are a top pain for organisers).

**What to build.**
- **A game series:** organiser, the game template, weekly or every two weeks, weekday and time, optional end date, paused or active.
- **Occurrences.** Each one is its own game, created by a scheduled job ahead of time (as decided in D8, proposed 5 days before).
- **Roster.** How players carry over and confirm follows D8. Proposed: last time's players are invited again and each confirms.
- **Invites and chats.** The invite and notification for each occurrence go out automatically. Each occurrence has its own chat if D6 says so.
- **Organiser controls:** pause, resume, end the series, and change a single occurrence without changing the rest.

**Done when.**
- Integration tests create a weekly series and run the job across several weeks.
- Tests check pausing and ending, and a daylight-saving change (the game stays at 19:00 local time).

## STORY E10-S2 | Build repeating games on the website | web | M | m5 | needs: E10-S1

**Why.** The Repeat field already exists in the Organise sheet (E3-S5). This story makes it real and lets organisers manage the series.

**What to build.**
- **Repeat field.** Once, Weekly or Biweekly in Organise now creates a series. The confirmation line reads "Every Wednesday at 19:00. Your players get the invite each time." (or "Every other Wednesday ...").
- **Labels.** Repeating games show "Every Wed" on cards and "Every Wednesday, 19:00-20:30" in the info grid.
- **Organiser sheet:** pause, resume or end the series, and a choice when editing ("Only this game" or "This and the next ones").

**Done when.**
- An organiser can create a weekly game, see the next occurrence appear, and pause or end the series.

## STORY E10-S3 | Implement the cost split and payment requests in the backend | backend | M | m5 | needs: D9, E4-S3

**Why.** Collecting money for the court is an awkward task for organisers. Courtal helps by computing each share and tracking who paid, without moving money itself (decision D9).

**What to build.**
- **Price and method.** The organiser sets the court price in RON and a payment method: Revolut, Transfer or Cash.
- **Each share** is the price divided by the number of filled spots, rounded up to the whole RON.
- **Payment requests:**
  - sending them creates a request per player (with the amount and method);
  - each request has a Paid / Not paid status the organiser can switch;
  - a reminder goes only to players who have not paid.
- **Delivery.** Requests and reminders reach players through notifications (E9) and as a system message in the game chat.
- **Payment details.** The organiser's Revolut link or IBAN is shown to players only inside their own request, never in public views.

**Done when.**
- Integration tests cover the rounding (200 RON split between 7 players is 29 RON each), Paid toggles, and reminders going only to unpaid players.

## STORY E10-S4 | Build the cost split on the website | web | M | m5 | needs: E10-S3

**Why.** Organisers manage payments from the organiser sheet. Players see what they owe.

**What to build.**
- **"Split the cost" in the organiser sheet:**
  - court price in RON;
  - "Each of {n} players pays" with the amount;
  - payment method segmented control (Revolut, Transfer, Cash);
  - each player with a Paid / Not paid toggle;
  - **Send payment requests,** which then becomes **Send a reminder.**
  - Toasts: "Requests sent, Revolut" and "Reminder sent to who has not paid".
- **Player side.** In the game sheet, the amount they owe, the method with the organiser's details, and whether the organiser marked them as paid.

**Done when.**
- An organiser can set a price, send requests and mark players as paid.
- A player sees their amount and status.

## STORY E10-S5 | Implement the Home feed in the backend | backend | M | m5 | needs: D10, E8-S2

**Why.** The feed gives Home some life: friends' achievements to cheer and, later, local sports events.

**What to build.**
- **Feed items** of type achievement (from badges and milestones like "Vlad organised his 10th game"), and, only after decision D10, event and news items.
- **Visibility.** Only show achievements of people the user has played with, filtered by the main sport.
- **Cheers.** Cheer an item and un-cheer it, with a count.
- **Reminders.** A "Remind me" reminder for events, which sends a notification the day before.
- **Curated items.** Event and news items need a simple way for the team to add and review them (an admin endpoint protected by a team role). They never appear without review.

**Done when.**
- Integration tests check that a badge earned by a teammate appears in the feed, cheers count correctly, and unreviewed items never appear.

## STORY E10-S6 | Build the Home feed on the website | web | M | m5 | needs: E10-S5

**Why.** The feed is the last section of Home in the prototype.

**What to build.**
- **Achievement cards** with the badge icon, text and a Cheer button showing the count. Cheered state in Abyss with green text.
- **Event cards** with a date tile, title and subtitle, a link and Remind me / Reminder on (toast: "We'll remind you the day before"). Only once D10 allows events.
- **News cards** with the source and date, opening the source in a new tab. Only once D10 allows news.
- **Filtering.** The feed follows the main sport.

**Done when.**
- Home shows real achievements from the backend.
- Cheering works and persists after reload.

## STORY E10-S7 | Implement bug reports in the backend | backend | S | m5 | needs: E0-S5

**Why.** During the beta, the fastest way to find problems is to let people report them from the exact screen where they happened.

**What to build.**
- **Endpoint** to submit a report:
  - area (home, find, organise, games, chat, courts, profile, other);
  - text (required);
  - severity: small thing, annoying or blocks me;
  - optional screenshot;
  - device, browser or OS version, app version, and the screen that was open.
- **Screenshots** are stored in object storage (an S3-compatible store; RustFS locally), with a size limit and image type check.
- **Team access.** A way for the team to see new reports: a simple list endpoint for a team role, plus an email to the team for "Blocks me" reports.

**Done when.**
- Integration tests submit a report with and without a screenshot, and reject a non-image file.

## STORY E10-S8 | Build the bug report on the website | web | M | m5 | needs: E10-S7

**Why.** The "Something not working?" pill is on every in-app screen of the prototype (screenshot `20-bug`).

**What to build.**
- **The pill.** In the top right corner of every in-app screen, also above open sheets, not on Welcome.
- **The form sheet:**
  - "Where": chips with the current screen preselected.
  - "What happened?": required text.
  - "How much does it get in the way?": Small thing, Annoying or Blocks me.
  - "Add a screenshot": a switch, on by default. Browsers cannot silently capture the screen, so this attaches an image of the page taken with a library such as html2canvas, or lets the person pick an image if that fails.
  - A note: "Your device, browser and app version are added automatically."
- **Sending.** "Send report" shows "Thanks. Report sent." and returns to the sheet that was open before. With empty text it says "Tell us what happened first".

**Done when.**
- A report sent from the game sheet arrives in the backend with the right area, device info and screenshot.
- The person lands back on the game sheet.

# EPIC E11 | Hosting and website launch | m5

Getting the website online:
- **Staging** first (milestone M3), so invite links can be tried on real phones.
- **Production** for the public beta (milestone M5).

Also covered: backups, monitoring, security, privacy and a final quality pass. The hosting provider is decided in D14. Everything here is written to work on any provider that runs Docker containers.

## STORY E11-S1 | Prepare production containers and configuration | backend | M | m3 | needs: E0-S8

**Why.** Whatever hosting is chosen, the backend and the website need to run as containers configured entirely from the environment.

**What to build.**
- **Dockerfiles** for the backend and the website:
  - small images that run as a non-root user;
  - a health check;
  - built in CI and published to the GitHub container registry.
- **Configuration** only through environment variables, documented in one list:
  - database, storage, email, push keys;
  - Google and Apple client ids;
  - public URL, cookie domain.
- **Migrations.** Database migrations run automatically and safely on deploy.
- **Production compose file** in `infra/` that runs the whole stack on one machine, usable for a VPS or as a reference for other providers.

**Done when.**
- CI publishes both images on every merge to `main`.
- The production compose file starts a working stack locally with only an `.env` file.

## STORY E11-S2 | Set up the staging environment | backend | M | m3 | needs: D14, E11-S1

**Why.** Invite links, WhatsApp previews, push notifications and Apple and Google sign-in only really work on a public HTTPS address. Testing them on real phones early avoids surprises at launch.

**What to build.**
- **Site.** A staging site on the chosen provider (D14), for example `staging.courtal.app`, with HTTPS.
- **Deploy.** Automatic deploy of `main` after CI passes.
- **Data.** A separate staging database with reference data and some demo games, plus storage and email (the email provider's test mode, or Mailpit behind a password).
- **Access.** Staging is not indexed by search engines and can be protected so only the team can see it.

**Done when.**
- A game created on staging can be shared to WhatsApp from a real phone, shows a link preview, and a second phone can join from the link.

## STORY E11-S3 | Set up production and backups | backend | M | m5 | needs: E11-S2

**Why.** The public beta needs a stable home and a guarantee that data is never lost.

**What to build.**
- **Production environment** at `courtal.app`, deployed from release tags (not from every merge).
- **Database.** Managed or self-run Postgres with daily backups kept for 30 days, in an EU region.
- **Restore test.** A documented restore procedure, tested once by actually restoring a backup into staging.
- **Rollback.** Zero-downtime deploys where the provider allows, and a documented rollback.

**Done when.**
- Production serves the website over HTTPS.
- A backup has been restored successfully.
- The steps are written in `docs/`.

## STORY E11-S4 | Add monitoring and error tracking | backend | S | m5 | needs: E11-S2

**Why.** In the beta, we need to know about errors before users report them, and have the details to fix them.

**What to build.**
- **Logs.** Structured logs from the backend, with a request id across a call. No passwords, tokens or message contents in logs.
- **Error tracking** (for example Sentry) for the backend and the website, with personal data scrubbed.
- **Uptime.** Checks on the website, the API health endpoint and the invite page, alerting the team by email.
- **Status view.** A simple view of request rate, error rate and response times.

**Done when.**
- A test error thrown on staging shows up in error tracking.
- Stopping the backend on staging triggers an uptime alert.

## STORY E11-S5 | Harden security | backend | M | m5 | needs: E11-S2

**Why.** Courtal stores personal data and is reachable by anyone on the internet. Basic protections must be in place before the public beta.

**What to check and add.**
- **Rate limits** on sign-in, sign-up, password reset, the public invite endpoints, chat and bug reports.
- **Headers and cookies.**
  - Strict CORS (only our website's origin).
  - Security headers (Content-Security-Policy, HSTS, frame protection).
  - Secure cookie flags and CSRF protection.
- **Secrets.** Only in the hosting provider's secret store, never in the repository.
- **Scanning.** Dependency and container scanning in CI, with alerts for known vulnerabilities.
- **Access checks.** A review that every endpoint checks who is calling, including a test suite that tries to read or change another user's game, chat and profile.

**Done when.**
- The checklist above is complete and the access tests pass.

## STORY E11-S6 | Prepare privacy, terms and data retention | team | M | m5 | needs: D15

**Why.** Courtal serves Romanian users, so GDPR applies. People must know what we store and be able to delete it.

**What to do.**
- **Privacy policy and terms,** written or reviewed by someone qualified, linked from sign-up and Profile.
- **Retention rules,** turned into scheduled jobs by agent A:
  - closed chats deleted after the period from D6;
  - bug report screenshots deleted after a set time;
  - finished games anonymised after a set time.
- **Account deletion** checked end to end, including guest names, chat messages and bug reports.
- **Cookie notice,** only if non-essential cookies or analytics are used. Session cookies alone do not need one.

**Done when.**
- The documents are published.
- The retention jobs run.
- A test account's data is fully gone after deletion.

## STORY E11-S7 | Do a quality pass on the website | web | M | m5 | needs: E11-S2

**Why.** Before inviting the public, the website should be fast, accessible and look right on the phones people in Cluj actually use.

**What to check and fix.**
- **Speed.** Lighthouse scores on Home, Games and the invite page, with a performance budget, especially for the invite page on mobile data.
- **Accessibility audit:**
  - labels on every icon button;
  - 44 px tap targets;
  - keyboard use;
  - screen reader reading order in sheets;
  - colour contrast;
  - Reduce Motion;
  - text zoom up to 200%.
- **Real phones.** Playwright only simulates phones, so every screen is also checked on real ones:
  - an iPhone with Safari: a recent model and a small one (iPhone SE or another 375 px wide model);
  - an Android phone with Chrome: a mid-range 360 px wide model and a large one;
  - desktop Chrome, Safari and Firefox.

  On each phone, check:
  - the keyboard on forms and in chat;
  - scrolling inside sheets;
  - the address bar hiding and showing;
  - the notch and the home indicator.

  A device cloud can stand in for phones the team does not have.
- **Copy.** Every user-facing text checked against the kit's copy rules (no middle dot, em dash, en dash or exclamation mark, sentence case).
- **Comparison.** Side-by-side check against every screenshot in `kit/screenshots/`.

**Done when.**
- Issues found are fixed or logged as stories.
- The budget and audit results are recorded in `docs/`, with the phones and browsers used.

## STORY E11-S8 | Complete the beta launch checklist | team | S | m5 | needs: E11-S3, E11-S6, E11-S7

**Why.** One final list so nothing is forgotten on launch day.

**What to check.**
- Production is up, backups run, and monitoring and alerts reach the team.
- Google and Apple sign-in work in production with the production client ids.
- The email domain is verified and emails do not land in spam.
- The privacy policy and terms are live.
- The venue details (E7-S1) are confirmed.
- Demo and test data are removed from production.
- **People ready to try it:**
  - a small group of organisers (for example the interviewed volleyball organiser);
  - a list of beta testers from the player survey who agreed to be contacted.
- **Feedback:** the bug report works in production and someone is responsible for reading reports.

**Done when.**
- Every item is ticked and the team agrees to open the beta.

# EPIC E12 | Mobile apps | m6

Android and iOS apps using the same backend, built once the website is hosted and working:
- **Technology** is decided in D16.
- **The backend** already supports bearer tokens and is designed for mobile push.
- **Links.** The invite link `courtal.app/g/{code}` opens the app when it is installed.

The detailed stories for each app are written at the start of milestone M6.

## STORY E12-S1 | Prepare the backend for the mobile apps | backend | M | m6 | needs: D16, E11-S3

**Why.** The apps need a few things the website does not: push through Firebase and Apple, links that open the app, and a stable API that old app versions keep working with.

**What to build.**
- **Bearer tokens.** Sign-in with bearer tokens tested end to end for every sign-in method, including Sign in with Apple native and Google native flows.
- **API versioning.** Old app versions keep working after backend changes, and there is a way to tell users of a too-old version to update.
- **Push channels:**
  - Firebase Cloud Messaging for Android;
  - Apple Push Notification service for iOS;
  - device token registration and cleanup.
- **App links.** iOS Universal Links (`apple-app-site-association`) and Android App Links (`assetlinks.json`), served by the website, so `courtal.app/g/{code}` opens the app when installed and the web page when not.

**Done when.**
- A test device receives a push from staging.
- The invite link opens a test build of the app.

## STORY E12-S2 | Plan and build the Android app | web | L | m6 | needs: D16, E12-S1

**Why.** A large part of the research audience in Cluj uses Android.

**What to do first.** With the technology chosen in D16, break this story into detailed stories, one per screen group, mirroring epics E1 to E10 of the website. Reuse the API contract and its generated client.

**Owner.** The owner of this story is decided together with D16. It may be agent B or a new agent.

**Done when.**
- The Android stories are written and estimated, and this story is replaced by them.

## STORY E12-S3 | Plan and build the iOS app | web | L | m6 | needs: D16, E12-S1

**Why.** The design follows Apple defaults and Liquid Glass, and many players in Cluj use iPhones.

**What to do first.**
- With the technology chosen in D16, break this story into detailed stories, mirroring the website epics.
- On iOS 26 and later, use the system glass materials instead of rebuilding them (kit design system).
- Check the current App Store review rules on sign-in options (Sign in with Apple when Google is offered).

**Done when.**
- The iOS stories are written and estimated, and this story is replaced by them.
