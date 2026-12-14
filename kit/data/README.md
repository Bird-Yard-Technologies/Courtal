# seed.json

Fixed data taken from the prototype. Load it as seed data; never retype it. Keys marked "sample" are example content for demos and tests, never reference data for production.

## Reference data

| Key | What it holds |
|---|---|
| `SPORTS` | Each sport with `en` and `ro` names and its formats (`fm`). A format has `id`, `en` and `ro` (short label), `t` (English title), `r` (Romanian title) and `p`, a list of `[positionId, count]`. The counts add up to the format's total players (Football 6v6 is 12) |
| `DEFAULT_FORMAT` | The format preselected for each sport |
| `POSITIONS` | Names per position: `en` and `rl` (the English and Romanian label in pickers), `s` and `pl` (English singular and plural), `ro` and `rp` (Romanian singular and plural, used in invites). `g: 1` marks a generic spot (Players, Right side, Left side): invite messages then count free spots instead of naming positions |
| `VENUES` | The venues in and around Cluj-Napoca: the 7 from the interviews and the ones found by the COURTAL-85 research. `id`, `name`, `short`, `sports`, `book` (`online`, `phone` or `mixed`), `how` and `how_ro` (the booking line shown in the venue sheet, in English and Romanian) and `city` (a `CITIES` id) are always there. The details are there when known. See below |
| `LEVELS` | The levels an organiser picks for a game: `beg`, `int`, `adv`. `en` and `rl` (the English and Romanian label), `ro` (the lower-case Romanian word used in invites, "nivel mediu"), and `from` and `to`: the range of player levels, on the 0 to 7 scale, that the game is for (decision D24). The ranges overlap on purpose. A player matches a game when their level is inside its range (D7). D24 also has a fourth level, Elite (6 to 7); it is added here once the website can show it (COURTAL-129) |
| `CITIES` | City picker entries, with `en` and `ro` names ("Bucharest", "București"). Which are live at launch is decision D5 |
| `TIME_WINDOWS` | Anytime, morning, midday, afternoon, evening: `en` and `rl` (label), `h` and `h_ro` (hours label), `t` (a default start time used by the prototype), `ro` (Romanian word used in invites) and `ph` (English phrase used in invites) |
| `WEEKDAYS` | Monday to Sunday: `id`, `en` and `ro` (names; Romanian weekdays are lower case in a sentence), `short` and `short_ro` ("Mon", "Lun"). Used for day labels and invite messages |
| `HOURS`, `WINDOW_HOURS` | The hours in the Find a match hour grid (08 to 22, each meaning that hour to the next), and which hours each time window covers |
| `SPORT_EMOJI` | The emoji shown next to each sport in the main sport menu |
| `INVITE_TEMPLATES` | The invite message in Romanian (`ro`) and English (`en`). See below |
| `BADGES` | Badge definitions: `id`, `title` and `title_ro`, `target` (how many times the thing must happen) and `icon` (an SVG path in a 24 x 24 box) |
| `SHARE_APPS` | The apps in the prototype's custom share sheet: label and SVG icon path. On real devices the system share sheet is used instead |
| `SEARCH_PRESETS` | Quick picks for Find a match. **Not shown in the prototype; do not build them unless a story asks.** `days` is a rule, never fixed dates: `today`, `tomorrow`, `next_weekend` (the coming Saturday and Sunday; if today is Saturday or Sunday, today and the rest of that weekend) or `next_7_days`. `wins` lists time window ids. `en`/`ro` and `sub`/`sub_ro` are the labels |

**Languages (decision D4).** Every text the app shows has an English and a Romanian value. Where `ro` already holds the lower-case Romanian word used inside invite sentences, the Romanian label is `rl`. Romanian values were added in COURTAL-120.

## Venue details

Collected for COURTAL-85 from public web pages; `docs/venues-research.md` has the notes, the open questions and the venues left out. Nothing is confirmed with a venue yet, so the team cleans these as venues answer (decision D25).

| Key | Meaning |
|---|---|
| `city` | The city the venue is listed under. Venues in Florești and Apahida are under `cluj`, with the locality in `addr` (D25) |
| `addr` | Street and number as people write it, with the locality when it is not Cluj-Napoca |
| `lat`, `lng` | The map location, always both or neither. They come from OpenStreetMap only, so wherever a location is shown the credit "OpenStreetMap contributors" is shown too. Never store coordinates read from Google Maps |
| `osm` | The OpenStreetMap element `lat` and `lng` were taken from, for example `way/107942908`. Some are only the street or the village; the research file says which |
| `url` | The page where a court is booked. A full `https` address |
| `phone` | The number the venue gives for bookings, as people dial it. This is the one the app shows |
| `other_phones` | Other numbers found, each with `n` (the number) and `for` (what it is for). Not shown in the app; kept so the team can settle which number is right |
| `checked` | The date the details were last checked |
| `sources` | The pages the details came from |

The backend loads `city`, `addr`, `lat`, `lng`, `url` and `phone`, and refuses a seed with half a location or a `url` that is not a web address. Photos are not in the seed: the court images stay placeholders until venues allow real ones.

## Sample data

| Key | What it holds |
|---|---|
| `SAMPLE_OPEN_GAMES` | Open games for demos. `day` is days from today (0 is today). `level` is a level id. `players` rows are `[firstName, levelId, positionIndex, gamesPlayed]`, where `positionIndex` points into the format's `p` list |
| `SAMPLE_MATCHES` | Results the prototype shows for a Find a match request, per sport: `[title, venue, filledSpots, totalSpots]`. Called `MESSAGE_TEMPLATES` before COURTAL-32 |
| `SAMPLE_BADGE_PROGRESS` | One user's progress per badge: `badge` (id), `progress`, and `earnedOn` (date) when earned |
| `SAMPLE_FEED` | Home feed items. The news and event items have not been checked and must not ship as real content (decision D10) |
| `SAMPLE_HISTORY` | Past games for the profile history |

## Invite templates

Each language has:

- `fixed`: the message for a game with a set day and time.
- `later`: the message for a "Find one later" game, where players pick a time.
- `when`: how the day is written.
  - `today` and `tomorrow` are used for those two days.
  - `day` for any other single day.
  - `weekly` and `biweekly` for repeating games.
  - `{weekday}` is the weekday name from `WEEKDAYS` in that language.
- `need`: the line about free spots.
  - `positions` when the format has named positions.
  - `one_spot` or `spots` when the spots are generic (`g: 1`).
  - `full` when nothing is free.
- `position_item`: how one position is written in the `{list}`.
  - `one` uses the singular name, `many` the plural.
  - The list joins items with commas and the `and` word before the last ("1 portar, 3 fundași și 3 atacanți").
- `and` and `or`: the joining words.
  - `and` joins positions and days.
  - `or` joins time windows ("in the afternoon or in the evening").

Placeholders:

| Placeholder | Value |
|---|---|
| `{format}` | The format's Romanian title (`r`) or English title (`t`) |
| `{when}` | Built from `when` above |
| `{time}` | Start time, `19:00` |
| `{venue}` | The venue's full name, or the name the organiser typed |
| `{level}` | Romanian: the level's `ro` name (`mediu`). English: the level's `en` name in lower case (`intermediate`) |
| `{Level}` | English `later` only: the level's `en` name as written (`Intermediate`) |
| `{need}` | Built from `need` above |
| `{days}` | `later` only: the picked weekdays, in that language, joined with `and` |
| `{windows}` | `later` only: the picked time windows (`ro` word or `ph` phrase), joined with `or` |
| `{link}` | The invite link, `courtal.app/g/{code}` |

Example (spec section 4.7): Football 6v6 on Saturday at 19:00 at Făget Sport Arena, intermediate, with 1 goalkeeper, 1 defender and 1 forward already in:

```
Fotbal 6v6, sâmbătă la 19:00. Cine vine?
La Făget Sport Arena, nivel mediu.
Lipsesc 1 portar, 3 fundași, 2 mijlocași și 3 atacanți.
Intră aici: courtal.app/g/7KQ2
```
