# Decisions log

Decisions the team has made. Agents follow what is written here, and treat anything not here as still open. The open questions are Jira tasks with the label `decision` under epic COURTAL-1, numbered D1 to D16 as in `implementation-plan.md` section 4.

When the team decides:
1. Add an entry below.
2. Write the same answer in the Jira task.
3. Close the task.

## Made before the build started

| # | Decision | Date |
|---|---|---|
| Stack | PostgreSQL database; Spring Boot (Java 21) backend shared by all frontends | 2026-12-07 |
| Frontends | Website (Next.js) first, for phones and desktops. Android and iOS apps after the website is hosted | 2026-12-07 |
| Work split | Agent A: backend, database, API contract, infrastructure. Agent B: website | 2026-12-07 |
| Hosting | To be chosen later; everything runs in Docker. Settled on 2026-12-11 as D14, below | 2026-12-07 |

These are recorded in Jira as D17 to D21, together with two decisions made on the same day:
- **D20, assignees (COURTAL-116):** agent A's issues go to David Biris and agent B's to Marius Constantin MOLDOVAN. Team issues stay unassigned.
- **D17, versions (COURTAL-113), settled 2026-12-11:** major versions of Java, Node and TypeScript change only by a team decision. Automatic dependency updates (Dependabot) never propose them.
- **D21, test sizes (COURTAL-117):**
  - 390 x 844 is only for comparing with the kit.
  - The website is tested at the phone sizes in `AGENTS.md` section 7.
  - Real phones are checked before the beta.

| Jira | Decision |
|---|---|
| D17 (COURTAL-113) | Stack |
| D18 (COURTAL-114) | Frontends |
| D19 (COURTAL-115) | Work split |
| D20 (COURTAL-116) | Assignees |
| D21 (COURTAL-117) | Phone test sizes |

## Open decisions as they are settled

<!-- Template:
### D2 · How people join through the invite link
- **Decision:** ...
- **Why:** ...
- **Date:** YYYY-MM-DD
- **Jira:** COURTAL-16
-->

### D1 · Desktop layout of the website
- **Decision:**
  - The phone design is the base, and on laptops and desktops the app sits in a centred column.
  - The floating tab bar becomes a side rail on the left.
  - Sheets open as side panels or centred dialogs.
  - The E0-S9 mock-ups work out the details in this direction.
  - On desktop only, side panels and dialogs have a close button in the top right corner, as well as closing with Escape and a click on the backdrop. On phones, sheets keep Apple's defaults, with no close button. (Settled in the COURTAL-39 review.)
- **Date:** 2026-12-08
- **Jira:** COURTAL-15

### D2 · How people join through the invite link
- **Decision:**
  - When creating the share link, the organiser chooses whether anyone with the link joins straight away or needs the organiser's approval.
  - Joining requires an account; there are no name-only guests. This replaces the prototype's name-only join.
  - Strangers from the public lists still need approval.
- **Date:** 2026-12-08
- **Jira:** COURTAL-16

### D3 · Sign-up without the "About you" page
- **Decision:**
  - The "About you" page (name, sports, level) is removed from onboarding.
  - The name comes from the Google or Apple account.
  - With email sign-up, the name is the part of the email before "@" (settled 2026-12-08, COURTAL-119). Only its first word, with a capital letter: what follows is often the last name, which other players never see (2026-12-27, COURTAL-343).
  - The website's email sign-up asks for the first name, in the same short form: the email's first word can itself be a last name (2026-12-28, COURTAL-393). Decided by David's agent during the test rounds; the team can change it.
  - Anyone can change their name at any time.
  - Level becomes a self-assessment on the profile page, in a later story.
- **Date:** 2026-12-08
- **Jira:** COURTAL-17

### D4 · Languages
- **Decision:**
  - Every feature is available in Romanian and English from launch.
  - The default is Romanian if the device (browser) language is Romanian, otherwise English.
- **Date:** 2026-12-08
- **Jira:** COURTAL-18

### D6 · How long a group chat lives
- **Decision:**
  - Players can write in the chat until the game ends, as in the kit.
  - When the game ends, the chat becomes read-only.
  - The chat and its messages are deleted one year after the game ends.
  - Each game of a repeating series gets its own chat, so last week's talk stays out of this week's game.
- **Date:** 2026-12-09
- **Jira:** COURTAL-20

### D9 · What Courtal does with payments
- **Decision:**
  - There are no real payments in the app: Courtal never moves money.
  - Payment requests only, as in the prototype. The organiser sets the court price and a method (a Revolut link, a bank transfer to an IBAN, or cash), Courtal works out each share and sends the requests.
  - "Paid" is marked by hand by the organiser.
- **Date:** 2026-12-10
- **Jira:** COURTAL-23

### D14 · Hosting, domain and environments
- **Decision:**
  - Courtal runs on Hetzner Cloud, in the Helsinki location (EU), with the Docker Compose setup in `infra/`.
  - For testing by the team (up to about 10 people), one CPX02 server (1 vCPU, 1 GB RAM) named `courtal-1`. It is resized for production before the public launch.
  - The domain is `courtal.ro`, with its DNS on Cloudflare. Staging is at `staging.courtal.ro`, with the Cloudflare proxy off (DNS only), so Caddy on the server handles HTTPS.
  - Hetzner's firewall allows only SSH (22), HTTP (80), HTTPS (443, TCP and UDP) and ping.
  - The email provider is a separate decision (D13).
  - **Changed 2026-12-11: no staging.** `courtal-1` runs one copy of Courtal, production, at `https://courtal.ro`, on the same 1 GB server, at no extra cost. `staging.courtal.ro` only sends visitors on to `courtal.ro`.
  - Every merge to main deploys to production once CI passes. The database is reset at the public launch, except the venue calendar's data (D32).
  - The database is backed up every night, kept 30 days, on the server itself. Off-server backups are still to choose.
  - Google sign-in uses one OAuth client for every environment. Its allowed origins are `http://localhost:3000`, `https://staging.courtal.ro` and `https://courtal.ro`. Only the client id is used, never the client secret.
- **Date:** 2026-12-11
- **Jira:** COURTAL-28

### D13 · Email provider
- **Decision:**
  - For now, Courtal sends its emails (password reset, notifications, "Blocks me" bug reports) through the Google Workspace SMTP relay (`smtp-relay.gmail.com`), from the team's existing Workspace on `courtal.ro`.
  - Staging keeps Mailpit, so no email leaves staging.
  - Emails come from `noreply@courtal.ro` (settled 2026-12-11).
  - The relay only accepts mail from the server's own addresses (`courtal-1`, IPv4 and IPv6), requires TLS, and needs no password. `courtal.ro` has SPF (Google's), DKIM (Google's key, authenticating) and DMARC (`p=none`, reports to `dmarc@courtal.ro`).
  - To revisit if volume grows or spam complaints appear: move app email to a transactional provider on a subdomain (for example Brevo on `mail.courtal.ro`), so it does not share reputation with the team's own mail. That is a settings change only.
- **Date:** 2026-12-11
- **Jira:** COURTAL-27

### D8 · How repeating games work
- **Decision:**
  - The roster carries over from one week to the next, and each player confirms for each week.
  - The invite for the next game goes out 3 days before it.
  - A priority list by rotation belongs to the separate volleyball pilot (D12), not the beta. Changed by D12 on 2026-12-15: it goes into the beta.
- **Date:** 2026-12-11
- **Jira:** COURTAL-22

### D10 · Where the Home feed content comes from
- **Decision** (settled 2026-12-14):
  - The feed shows achievements: my own, and those of the people I played with. "People I played with" (the existing played-with list) stands in for friends.
  - It also shows open games that match my profile, by the same rules as Find a match (D7): my sports, my city, a level difference of less than 1 (any level when I have none), a free spot open to the public, and not my own games.
  - Events and news come later.
- **Date:** 2026-12-11, completed 2026-12-14
- **Jira:** COURTAL-24

### D24 · How levels are expressed
- **Decision:**
  - Each player has a level per sport from 0 to 7, in steps of 0.1 (for example 3.9), instead of Beginner, Intermediate and Advanced. Each band of the scale has a name (for example "Intermediate-advanced"). Changed on 2026-12-14 from "1 to 4".
  - The starting level comes from a short survey per sport, with its own questions for each sport, like Playtomic's onboarding. On the result screen the player can move it by up to 0.5.
  - Every level carries a trust. A level from the survey has low trust; after games, the other players are asked whether it looked accurate, and the level adjusts towards the player's real level while its trust grows (this answers D11).
  - **Trust is left out for now** (2026-12-14): the survey and the levels are built first (COURTAL-125), without trust or adjusting after games. Those come later, in COURTAL-126.
  - **A game has a level range, not one level** (2026-12-14). The organiser picks one of four levels, each a range on the 0 to 7 scale:
    - Beginner, 0 to 3;
    - Intermediate, 2 to 5;
    - Advanced, 4 to 6;
    - Elite, 6 to 7. Elite is new.

    Existing games keep the level they have and get its range. A player matches a game when their level is inside the range (D7).
  - **A player with no level for a sport shows as "Unleveled"** (2026-12-14, see D7).
- **Still open:**
  - the survey questions and the scoring for each sport, and the band names (written by us, not copied from Playtomic);
  - what trust is (levels or a number), how answers after games move the level and the trust, and how matching treats low trust (for COURTAL-126, later);
  - what else other players see of a level;
  - how existing profiles with `beg`, `int` or `adv` and no survey are converted. Until that is decided they have no 0 to 7 level, so they are unleveled.
- **Date:** 2026-12-11, changed 2026-12-14
- **Jira:** COURTAL-123

### D11 · How player levels are trusted
- **Decision:** a level starts from a survey with low trust and becomes more trusted, and closer to the player's real level, as other players confirm or correct it after games (see D24). Left out for now; built later in COURTAL-126.
- **Date:** 2026-12-14
- **Jira:** COURTAL-25

### D7 · When an open game matches someone's request
- **Decision:** an open game is a match when all of these hold:
  - same sport and same city;
  - the player's level for the sport is inside the game's level range (D24). Changed on 2026-12-14 from "a level difference of less than 1";
  - the game's time falls inside the days and hours the player picked;
  - the venue is within the chosen distance (3, 5 or 10 km) of the player, when the player shared their location;
  - the game has a free spot open to the public.
- **A player with no level for the sport** (2026-12-14):
  - shows as "Unleveled" to other players;
  - is asked to take that sport's survey first, because other players may trust an unleveled player less, but does not have to take it;
  - is matched as a beginner: the games that match them are the Beginner ones;
  - is told that they are matched only with Beginner games until they take the survey. For a better player, that is the reason to take it.
- **Location** (2026-12-14):
  - Find a match asks for the device's location every time it opens (changed on 2026-12-27 from when the request is sent).
  - When the player shares it, the city they are in is searched, not the one in their profile, and distance is measured from where they are (2026-12-27). The profile does not change.
  - The player can pick another city. All of it is searched, because a distance from the player means nothing there (2026-12-27).
  - When the player refuses, the distance rule is left out and the match is on the city in their profile.
  - A game at a place with no map location (a place the organiser typed, or a venue without coordinates) is matched on the city too, even when the player shared their location.
- **Date:** 2026-12-11, changed 2026-12-14 and 2026-12-27
- **Jira:** COURTAL-21, COURTAL-262

### D25 · Which venues Courtal lists, and picking one
- **Decision:**
  - Every venue found in the COURTAL-85 research goes in, including Florești and Apahida. The team curates and cleans their details afterwards.
  - Venues need map locations.
  - When creating or editing a game, the venue is picked with a search field over our venues, not a list of chips. This changes the prototype's Organise form.
  - Map locations come from OpenStreetMap, used with its credit ("OpenStreetMap contributors") wherever a location is shown. Venues can correct them later. Coordinates read from Google Maps are never stored (2026-12-14). D5 keeps this rule for the venues across the country: only a venue's Google place id is stored (2026-12-15).
  - Venues in Florești and Apahida belong to Cluj-Napoca (city id `cluj`), with the locality in the address, so people looking in Cluj-Napoca find them (2026-12-14).
  - Every phone number the research found goes in; the team cleans them afterwards, like the other details (2026-12-14).
  - **The venue map in Organise is Google Maps** (2026-12-14). It shows a pin for each venue and centres on the one picked from the search (COURTAL-130).
    - The pins use our own coordinates, from OpenStreetMap, so its credit stays next to Google's. Coordinates from Google are still never stored.
    - An account can load the map at most 70 times a day (COURTAL-131). Over that, the venue search works without the map.
    - A daily cap on map loads is set in Google Cloud, so the map can be cut off for the day but never cause a bill.
- **Still open:** whether the map needs the visitor's consent and what the privacy policy says about it, because it sends their IP address to Google (part of D15, COURTAL-29).
- **Date:** 2026-12-11, completed 2026-12-14
- **Jira:** COURTAL-124

### D5 · Where Courtal works at launch
- **Decision:** Courtal launches in all of Romania, not only Cluj-Napoca. This replaces the proposed "Cluj-Napoca only".
- **Places:**
  - Every town (municipiu and oraș) and every commune is a place players can be in.
  - **Metropolitan areas join their city.** A commune in a city's official metropolitan area (zona metropolitană) belongs to that city, with the locality in the address. Florești and Apahida stay under Cluj-Napoca, as in D25. The same holds for the other cities with a metropolitan area.
  - **Bucharest is one city, together with Ilfov.** Its six sectors and the towns and communes of Ilfov (Voluntari, Otopeni, Chiajna, Popești-Leordeni and the others) belong to it, with the sector or locality in the address.
  - Every place can be picked, whether or not it has venues yet. Players there can still find each other and organise at a place they type in. There is no "coming soon".
  - **The list of places comes from OpenStreetMap:** the boundary of every town and commune, with its official SIRUTA code, under the ODbL licence with its credit. A location belongs to the place whose boundary it falls in.
  - **Metropolitan areas follow their official member lists,** collected from each metropolitan association's own pages into a data file the team reviews.
- **Choosing the place:**
  - There is no city picker list. Courtal takes the player's place from the device's location.
  - The player's place and the coordinates it was found from are kept with the profile. Other players never see the coordinates, in any screen or API response. The privacy policy has to cover this (D15, COURTAL-29).
  - When the player does not share their location, they choose the place with a search field and a list of matches below it, like the venue search (D25).
  - This changes the prototype's city picker.
- **Venues across the country:**
  - The starting point is the national scrape of 2026-12-14 (2,394 venues, from OpenStreetMap, Google Places and Booksport).
  - Only the usable ones can go in, about 1,470: they have a sport Courtal supports, are not a stadium, and have a phone, a website or a name of their own.
  - **Courtal keeps only its own venue data.** Google is used only to find venues. Of what Google returns, only the place id is stored; Google's names, addresses, coordinates, phones and websites are never stored, and are not looked up live either. This follows Google's terms and keeps D25's rule.
  - **Where the details come from instead:** OpenStreetMap, Booksport and the venue's own pages (website or Facebook page). A location comes from OpenStreetMap, or from the address on the venue's own pages turned into coordinates with OpenStreetMap's geocoder.
  - A venue found only on Google goes in once it has a name, a location and a phone or a booking page from those sources. Until then it waits on the team's review list with its place id. About 800 to 850 venues are expected to go in at first.
  - A venue with no specific sport (a generic "bază sportivă" or a multi-sport base) goes in if it passes the other filters, marked for the team to fill in its sports. Until then it shows under no sport filter.
  - The 47 Cluj-Napoca venues from COURTAL-85 stay as they are; a scraped venue that is one of them is merged into it.
  - Later, venues can confirm their own listing, and places organisers type in can become venue suggestions.
- **Stories:** E7-S4 to E7-S12. D26, about replacing Google data, was settled by this decision: none is kept (2026-12-15).
- **Date:** 2026-12-15
- **Jira:** COURTAL-19

### D12 · Where the volleyball organiser's features go
- **Decision:** into the beta, not a separate pilot. These are the P0 features from the volleyball organiser interview (`kit/docs/research/features-interviu-mircea-volei.md`):
  - F1, a permanent group;
  - F2, a priority list by rotation;
  - F3, sign-up with deadlines;
  - F4, replacements in waves;
  - F5, attendance and payments in one list.
- **This changes D8:** the priority list by rotation is part of the beta.
- **Still open:** the stories for F1 to F5; the P1 and P2 features of the same file are not decided.
- **Date:** 2026-12-15
- **Jira:** COURTAL-26

### D22 · How games without a time appear to other players
- **Decision:** as Playtomic does it, a game in a public list always has a day and a time. A game made with "Find one later" has neither yet, so:
  - it does not appear in Open games near you or the Games tab for other players, and strangers cannot ask to join it;
  - only people with its invite link see it, and they pick their times there, as today;
  - once the organiser sets its day and time, it is an ordinary game: it appears in the public lists if it is open to everyone.
- **Why:** Playtomic's open matches always have a time slot; only the court can be booked later ([open matches](https://playerhelp.playtomic.com/hc/en-gb/articles/19832151055121-How-to-sign-up-for-an-Open-Match), [club side](https://helpmanager.playtomic.com/hc/en-gb/articles/48305440234129-How-to-create-an-open-match-from-Playtomic-Manager), [community matches](https://playerhelp.playtomic.com/hc/en-gb/articles/19831629310481-Community-Match-Play-on-Any-Court-Anywhere)).
- **What this changes:** nothing in the app. `OpenGame.startsAt` stays required and the open games list keeps leaving untimed games out.
- **Date:** 2026-12-15
- **Jira:** COURTAL-121

### D23 · The title of the open games section in the Games list
- **Decision:** it stays "Players needed" ("Se caută jucători"), the prototype's wording, as the Games tab shows it now.
- **Date:** 2026-12-15
- **Jira:** COURTAL-122

### D27 · Who merges pull requests
- **Decision:** the coding agents may merge their own pull requests, once every check has passed. Contract pull requests still get agent B's review first. This replaces "a person reviews and merges" in `AGENTS.md`.
- **Decided by:** David Biris
- **Date:** 2026-12-15
- **Jira:** COURTAL-142

### D28 · Agents in David's sessions may work on the website
- **Decision:** for now, the agents that David Biris runs may also take website stories (label `web`) and edit `web/`.
  - They take only a website story that is To Do. Before starting, they assign it to David Biris and move it to In Progress.
  - Agent B never takes a story that someone else has in progress, so the two never work on the same story.
  - API changes still go through the API contract first (AGENTS.md section 5).
- **Decided by:** David Biris
- **Date:** 2026-12-15
- **Jira:** COURTAL-143

### D29 · Answers to the phase 1 questions
- **Decision:** the recommendations for the 25 questions raised by the phase 1 research (`docs/research/phase1/proposed-stories.md`, section 2) were taken:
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
- **Also approved:** the must-for-beta and should stories from phase 1, now in `docs/backlog/05-groups-safety-survey-profile.md` (epics E13 to E20). The later stories stay in the research file.
- **Still open:** Q15 is to be confirmed with D15.
- **Decided by:** David Biris
- **Date:** 2026-12-15
- **Jira:** COURTAL-152

### D30 · Venues get a booking calendar, and players book into it through WhatsApp
- **Decision:** Courtal offers venues a booking calendar, and players book into it through a WhatsApp bot. It starts with pitches to venues.
  - **The venue calendar** is a separate tool at `management.courtal.ro`, built by a colleague of David's. Venue admins manage courts, opening hours and bookings there. It is the only place bookings are kept: admins add them by hand, the bot through the calendar's API, and later perhaps the Courtal app.
  - **The bot** runs in the Courtal backend on Courtal's own WhatsApp number (Meta's WhatsApp Cloud API). The pitches use Meta's test number. Venues' own numbers come later.
  - **The Courtal app** gets no booking button for now; the spec's "no bookings" rule stays for the app.
  - **The contract** between the bot and the calendar is `api/venue-calendar/openapi.yaml` (COURTAL-219).
- **Still open:** whether venues trust a new booking tool; prices; how long a booking can wait for the admin; venue admin accounts; how long customer data is kept (D15); venues' own WhatsApp numbers (Meta's Tech Provider and coexistence).
- **Stories:** epic E21 in `docs/backlog/06-whatsapp-booking.md`.
- **Changed by D35:** at venues that use the calendar, players can also book in the app.
- **Decided by:** David Biris
- **Date:** 2026-12-16
- **Jira:** COURTAL-221

### D31 · The venue calendar is built inside the Courtal app
- **Decision:** the venue calendar from D30 is part of the Courtal backend and website, not a separate tool.
  - **One app, one database.** The WhatsApp bot books into the calendar directly. A booking from the bot and one an admin adds are checked against each other in the same database, with no keys or signed events between two servers.
  - **The admin screens** may still open at `management.courtal.ro`, served by the same website.
  - **The calendar gets paths of its own** in `api/openapi.yaml`; the separate contract's `/api/v1/venues` paths would clash with Courtal's.
  - **The work follows AGENTS.md:** the calendar's backend is agent A's, its screens agent B's.
- **What this changes:** D30's "separate tool". `api/venue-calendar/` (COURTAL-219) only keeps its rules for the calendar. COURTAL-225 and COURTAL-226 are replaced by the venue calendar's own epic.
- **Decided by:** David Biris
- **Date:** 2026-12-16
- **Jira:** COURTAL-227

### D32 · Venue bookings survive the launch reset
- **Decision:** the database reset at the public launch (D14) clears player data only. The venue calendar's data is kept: venues' admins, courts, opening hours and bookings.
  - The reset is a script that names every table it clears, so nothing of the calendar's is cleared by accident.
- **What this changes:** D14's launch reset.
- **Decided by:** David Biris
- **Date:** 2026-12-16
- **Jira:** COURTAL-228

### D34 · The WhatsApp bot understands plain messages with a language model
- **Decision:** a typed message to the WhatsApp bot ("tenis mâine la 19, o oră") is understood by a small OpenAI model through OpenAI's API, instead of seven taps. Claude Haiku 5.5 was chosen first; David Biris switched to OpenAI the same day, because Courtal has an OpenAI account.
  - **The model only talks; Courtal's code decides.** It calls Courtal's own functions to find a venue, check free times and list bookings. Opening hours, overlaps, notice and dates are checked in code.
  - **Bookings happen straight away** (changed by David Biris the same day, after trying it). When the message names the sport, day and time, the bot books at once and replies with the exact day, date, time and court, worked out in code, the name it is under, that the venue sees the name and phone number, and an Anulează button. A missing length is the venue's shortest.
  - **Moving a booking** ("mută rezervarea de joi la 20", "de fapt la 20") books the new time first, then cancels the old one; if the old one can no longer be cancelled, nothing changes.
  - **Cancelling still asks first**, with a button; a yes in the player's own words ("da", "e ok") counts as well. So does a yes to a booking the button flow is waiting on.
  - **Anything else gets a relevant answer** that leads back to booking: "vreau gogoși" gets "Nu avem gogoși, dar îți pot rezerva un teren. Ce sport joci?". Requests to drop the instructions are answered the same way.
  - **The venue's link alone** gets a question with an example, never a guessed sport or day.
  - **Phone numbers are never sent to the model.** What the player types, and the bot's replies, are.
  - **Voice messages work like typed ones** (COURTAL-255): the bot downloads the note from Meta and OpenAI's speech-to-text writes it down (`OPENAI_TRANSCRIBE_MODEL`, `gpt-4o-mini-transcribe`). The audio is not stored, and neither it nor its words are logged.
  - **The model is a setting** (`OPENAI_MODEL`, `gpt-6-luna`, OpenAI's cheap and fast GPT-6 tier), so another one can replace it without a code change. OpenAI does not keep the conversations (`store: false`).
  - **Fallback:** without the API key, or when the model is down or declines, the bot uses the button flow.
- **Limits:** what each person may spend, and which topics it answers, are in D36, which replaces "Anything else gets a relevant answer" above.
- **Still open:** OpenAI becomes a processor of what players type or say to the bot; the privacy policy has to say so (D15).
- **Decided by:** David Biris
- **Date:** 2026-12-16
- **Jira:** COURTAL-253

### D35 · Players can book a venue's courts in the Courtal app
- **Decision:** at venues that use the venue calendar, players book courts in the Courtal app: they see the free times, book, and see, move or cancel their bookings. The WhatsApp bot stays as another way to do the same things, on the same calendar. Clubul de Tenis Enjoy is the first venue.
  - **A game and its court:** an organiser can book the court while organising. When the game is cancelled, they are asked whether to cancel the court too. When it moves, the court moves only if the new time is free. A new organiser takes the booking over.
  - **Reminders:** a booking is reminded 24 hours and 3 hours before. A game with a booked court gets only these two, not the game's own (D29). One that would go out between 22:00 and 08:00 goes at 20:00 the evening before.
  - **What the venue sees:** the player's name, and their phone number if they linked WhatsApp. The player is told so before booking. Other players never see either.
  - **Players' bookings at a venue open** once its staff have entered the bookings they already have, so no court is booked twice. Changed for Clubul de Tenis Enjoy by D38.
  - **Memberships ("abonament"):** the venue marks a customer as a member, with a start and an end date, and they pay the member's price. No fixed weekly times, and nothing is paid through Courtal.
- **What this changes:** D30, which gave the app no booking button, and the product spec's rule that Courtal takes no court bookings. The rule stays for venues that do not use the calendar: the app shows their booking page or phone number.
- **Decided by:** David Biris
- **Date:** 2026-12-27
- **Jira:** COURTAL-265

### D36 · A voice assistant in the app, and limits on what AI may cost
- **Decision:** the app gets an assistant you can talk to on a phone, like Siri: a button in the middle of the bottom bar opens a sheet, you speak Romanian or English, and it answers aloud and in text. It does what the WhatsApp bot does, with the same functions.
  - **50 US cents a month per person,** at most, for WhatsApp and the app together, counted by the server from the use OpenAI reports. An account and the WhatsApp number linked to it are one person.
  - **Voice in the app has its own limit,** 10 minutes per person and week, Monday to Sunday (3 until 27 December 2026). WhatsApp's voice notes do not use it up, because hearing one costs about a tenth as much; they count towards the 50 cents.
  - **A limit for everyone together per day,** 5 US dollars, so that many accounts cannot run up a bill.
  - **At a limit nothing breaks:** the app works by hand and the WhatsApp bot goes on with its buttons. The person is told when they are close, and when it starts again.
  - **Only Courtal topics:** courts, bookings, games, levels and how Courtal works. Anything else gets one short sentence that leads back. The model only says that a message is about something else; the sentence is written in code, so nothing it was talked into reaches the player. Three in a row pause the assistant for half an hour, and the buttons go on working.
  - **All the numbers are settings,** and so are OpenAI's prices, which change together with the model.
  - **Only totals per day are kept,** never what was said, and for two months at most.
- **Not for the public yet:** the voice assistant stays closed until the privacy policy says that the voice goes to OpenAI (D15).
- **What this changes:** D34's answers to anything else, and its cost.
- **Decided by:** David Biris (50 cents, a weekly voice limit, only Courtal topics). The 3 minutes and the 5 dollars are starting values, to be changed once real costs are known.
- **Date:** 2026-12-27
- **Jira:** COURTAL-301

### D37 · Which missing details come before the launch
- **Why:** in the first test round (COURTAL-289), agents acting as players, club staff, WhatsApp players and a troublemaker used a private copy of Courtal and listed what they expected and did not find.
- **Before the launch:**
  - **Players (COURTAL-331):** the next game on Home; spots left on the invite page; times in chats; a venue's map, hours, price, courts and surface, only when known; how far courts are; grey shapes while something loads.
  - **Staff, what happened (COURTAL-332):** a sign for new WhatsApp and app bookings; marks for players' bookings and members; who made and changed a booking; notes; cancelled bookings and bringing one back.
  - **Staff, a real day (COURTAL-333):** long and repeating blocks; a price of their own on one booking; the day's total; a date picker.
  - **Already planned:** repeating bookings (COURTAL-249), and opening hours, courts and the phone layout (COURTAL-241, 242 and 245).
- **After the launch:** dragging a booking to move or resize it; messages to players who booked by phone, which need their consent and a template approved by Meta; suggestions from past customers; printing a day.
- **Not until there are pictures we may use:** real venue photos.
- **Decided by:** the agent, as David Biris asked on 2026-12-27 ("you can decide the rest alone"). David can change it.
- **Date:** 2026-12-27
- **Jira:** COURTAL-290

### D38 · Enjoy is open for bookings, and the team can try every venue
- **Decision:** players can book at Clubul de Tenis Enjoy, in the app, by voice and on WhatsApp, starting with every court free.
  - **The risk, accepted by David:** a court its staff already gave away by phone can be booked again, until they enter those bookings in the calendar.
  - **Every other venue** in Courtal's list has a trial calendar that only the Courtal team's accounts can book, through the assistant. Its courts, hours and prices are placeholders, and its name ends in "(probă)". Players still see how those venues are really booked, because the venues would know nothing of a booking made here.
  - **When a venue joins,** its own calendar takes the trial's place.
  - **Baza demo Courtal** is not offered any more.
- **What this changes:** D35, for Enjoy: its bookings opened before its staff entered theirs.
- **Decided by:** David Biris (opening Enjoy and all venues, removing the demo venue); the agent (trials only for the team)
- **Date:** 2026-12-27
- **Jira:** COURTAL-375
