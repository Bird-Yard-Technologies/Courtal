# Courtal design system

The full brand rules are in `assets/brand/Courtal_Brand_Book_v1.pdf`. This file lists the values the prototype actually uses, so the app matches it.

The brand book is older than this file and the prototype. Where they disagree, this file wins:
- buttons and chips are never full pills;
- no middle dot, em dash, en dash or exclamation mark;
- Courtal does not take court bookings in this version, so the brand book's booking screens are not built.

## Brand

- **Personality:**
  - Easy: booking a court should feel effortless.
  - Energetic: the moment before the game starts.
  - Open: every sport, every level.
  - Always a way: no court? Another one nearby. No partner? We find one.
- **Voice:** short sentences. Talk to "you". Friendly, never childish.
  - Yes: "Court free at 19:00. Who's in?"
  - No: "Reservation availability has been confirmed for the selected interval."
- **Logo:**
  - The C is a court, and the ball is the "o".
  - The ball is white outside and green inside, and as tall as the "u".
  - Files are in `assets/brand/`.
  - Never stretch, rotate, add shadows to, or recolour the logo outside the palette.

## Colours

| Token | Hex | Use |
|---|---|---|
| `abyss` | `#0F2E2A` | Text, dark buttons, selected chips, my chat bubbles, welcome background |
| `green` (Playin Green) | `#11D513` | Primary buttons, switches on, unread dots, small highlights. Text on green is always Abyss |
| `fresh` | `#DCF7D8` | Light surfaces, secondary green buttons (Group chat), avatars |
| `paper` | `#FAFAF7` | App background |
| `white` | `#FFFFFF` | Cards, inputs, other people's chat bubbles |
| `ink-2` | `#5B6E6A` | Secondary text, captions, hints |
| `danger` | `#C4122F` | Destructive text (Cancel game, Remove confirm) |
| `status-green` | `#0E8A10` | Status text on white cards ("Confirmed", "Open", "{n} requests waiting"). 4.5:1 on white |
| `date-green` | `#0E7A10` | Weekday on date tiles. 5.5:1 on white, 5.0:1 on the date tile fill |
| `sun` | `#FFD23F` | Marketing accent only. Never inside the app UI or the logo |

Lines and fills are Abyss at low opacity:
- Dividers: `rgba(15,46,42,.07)`.
- Track fills: `rgba(15,46,42,.06)`.
- Unselected switch: `rgba(15,46,42,.16)`.

Readable pairs from the brand book: Abyss on Paper, Green on Abyss, Abyss on Green. Never Playin Green text on white (it is only 2:1). Green text on a light surface uses `status-green` or `date-green`.

### One-off colours in the prototype

The prototype also uses these colours, each in one component. Use them only where the prototype does; anywhere else, use a token above. The team may later fold them into the tokens or drop them.

| Hex | Where |
|---|---|
| `#F2F5F1` | Date tile fill on game cards |
| `#F1F3F0` | Medal fill of a locked badge (Profile) |
| `#8A9A97` | Chevrons in pickers and rows, icon of a locked badge. 2.9:1 on white, just under the 3:1 WCAG asks for icons |
| `#5F716D` | Unselected tab bar label and icon. 5.2:1 on white |
| `#DDE7E4` | Venue line on game images |
| `#A7BDB8` | Secondary text on dark game cards |
| `#C9D6D3` | "{name} invited you" on the invite page header |
| `#000000` | Sign in with Apple button (Apple asks for a black, white or outlined button) |

`#9DB5AF` is in the source but never shown: it belongs to a dark tab bar variant that is switched off. Do not use it.

## Type

- **Family:** Outfit. Weights 400, 500, 600 (wordmark) and 700.
- **Sizes used:**

| Role | Size / weight / tracking |
|---|---|
| Hero headline ("Find your game.") | 36 / line 42 / 700 / -1.2 px |
| Screen and sheet title | 28 / 700 / -0.6 to -0.8 px |
| Card title on image | 24 / 700 / -0.5 px |
| Section title | 20 / 600 / -0.3 px |
| Field label | 15 / 600 |
| Body, buttons | 16-17 / 600 for buttons, 500 for body |
| Secondary | 13-14 / 500, colour `ink-2` |
| Caption, micro labels | 12 / 500, 10 / 600 uppercase with +0.5 px tracking (date tiles) |

- Sentence case everywhere. Capitals only for short labels such as the weekday on date tiles.

## Shape

| Element | Radius |
|---|---|
| Primary and secondary buttons (56 px high, or 48-52 px inside cards) | 14 |
| Chips (38 px high) | 12 |
| Segmented control track / segment | 12 / 9 |
| Small buttons inside rows (Accept, Remove, Paid) | 10 |
| Inputs | 12-14 |
| Cards | 22-24 (game, venue, stat and list cards); 26 for large image cards and menus; 18 for grouped form rows and inbox rows inside sheets |
| Sheets | 38, inset 8 px from the screen edges |
| Tab bar | 32 (floating, 64 px high, 18 px from the sides, 22 px from the bottom) |
| Avatars, day buttons, radio dots | round |

Buttons are never full pills. This was a deliberate design change.

## Elevation

Cards are white with a hairline and a soft shadow, so they read clearly on Paper:
- **Default card:** `0 0 0 1px rgba(15,46,42,.08), 0 8px 20px rgba(15,46,42,.10)`.
- **Stronger card** (game cards, Who can join): `0 0 0 1px rgba(15,46,42,.08), 0 10px 26px rgba(15,46,42,.12)`.
- **Small control:** `0 0 0 1px rgba(15,46,42,.06), 0 4px 12px rgba(15,46,42,.06)`.
- **Primary green button:** `inset 0 1px 0 rgba(255,255,255,.5), 0 10px 26px rgba(17,213,19,.28)`. When disabled it has 40% opacity and no shadow.

## Glass (Liquid Glass style)

Glass is used for the tab bar, header pills, the bug report pill, sheets, the share sheet and menus:
- **Light glass:** background `rgba(255,255,255,.55-.62)`, `backdrop-filter: blur(20px) saturate(180%)`, border `1px solid rgba(255,255,255,.85)`, shadow `inset 0 1px 0 rgba(255,255,255,.95), 0 8px 24px rgba(15,46,42,.10)`.
- **Sheet:** background `rgba(250,250,247,.88)`, `blur(30px) saturate(180%)`, radius 38, shadow `0 -4px 40px rgba(0,0,0,.18)`. Backdrop `rgba(0,0,0,.28)`.
- **Native builds:** on iOS 26 and later, use the system glass materials instead of rebuilding them by hand.

## Motion

- **Sheet:** slides up, `transform .45s cubic-bezier(.32,.72,0,1)`.
- **Switch knob:** `.22s cubic-bezier(.3,.7,.2,1)`.
- **Searching:** the Courtal symbol pulses.
- **Reduce Motion:** respect it and replace the pulse with a static state.

## Components (see screenshots)

- **Chip, light:**
  - Off: white with a hairline.
  - On: Abyss background with green text.
- **Chip, dark** (on Abyss backgrounds): off is translucent white, on is green with Abyss text.
- **Segmented control:** grey track, with the selected segment white with a shadow.
- **Day button:** a 42 px circle, white or Abyss.
- **Time tile:** a 64 px card. When selected it turns Fresh with a 1.5 px Abyss ring.
- **Radio row** (Pick your position): a full-width row with the position name, "{n} open", and a round radio on the right. One per row.
- **Checkbox row** (Open these spots): a 24 px rounded square. When on it is green with an Abyss check.
- **Switch:** 52 x 32. On is green, off is grey.
- **Spot dots:** 8 px circles, filled green for taken spots and outlined for free ones.
- **Date tile on cards:** weekday (10 px uppercase), day number and time.
- **Game card:** court image on the left, title, venue, date tile, dots, level and Join, Pending or You're in on the right.
- **Toast:** Abyss at 82% with blur, white text, at the top.
- **Confirm dialog:** iOS alert. The destructive action is in `danger`.

## Copy rules

- No "·" middot, no em dash and no en dash. Use commas, full stops or "to" for ranges in sentences. Times keep a plain hyphen, as in "19:00-20:30".
- No filler, no hype and no exclamation marks.
- Empty states are one or two plain sentences plus one action. No illustrations and no "Oops".
- Numbers as digits.
- **App UI:** English in the prototype. Invite messages are in Romanian and English. Whether the app UI also needs Romanian is an open decision.
