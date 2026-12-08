# Desktop layout proposal (COURTAL-39)

Mock-ups of the website on a laptop or desktop, in the direction decision D1 set: the phone design is the base, the app sits in a centred column, the tab bar becomes a side rail on the left, and sheets open as side panels or centred dialogs. The team approves or changes them, and what they settle is added to D1 in `docs/decisions.md`.

| Screen | Image | Page |
|---|---|---|
| Home | [home.png](home.png) | [home.html](home.html) |
| The Organise a game sheet | [organise.png](organise.png) | [organise.html](organise.html) |
| The Games tab with a game sheet open | [games.png](games.png) | [games.html](games.html) |
| The public invite page | [invite.png](invite.png) | [invite.html](invite.html) |

The images are 1280 x 800. The pages are static HTML built from the prototype's own styles and the seed's sample games; they are design files, not part of the website. To render the images again, run `node design/desktop/render.mjs` from `web/`. The pages load Outfit from Google Fonts, as the prototype does; the website itself will serve the font (COURTAL-41).

## What the mock-ups propose

### Layout

| Part | Proposal |
|---|---|
| When it applies | Windows 1024 px wide or more. Narrower windows (tablets, small laptop windows) get the phone layout, centred, with the bottom tab bar and bottom sheets, at most 640 px wide |
| Column | 640 px wide, 600 px of content between 20 px margins, the same margins as the phone. Centred in the window |
| Side rail | 84 px wide, 16 px from the window's edges, light glass with the tab bar's radius (32) and shadow. The Courtal symbol on top, then Home, Courts, Games and Profile, each a 72 x 64 item with the tab bar's icon and label. The current one gets the tab bar's highlight |
| Chats | The chat button and its unread badge stay in the Home header, as on the phone |
| Something not working? | Top right of the window, 36 px high instead of 26, since a mouse needs a bigger target than the prototype gives it. With a side panel open it moves left of the panel |
| Type, colours, radii | The same as on the phone. Nothing new |

### Using the width

The column is wider than a phone, so a few phone patterns change:
- **Find a match and Organise a game** sit side by side.
- **Open games near you** becomes a grid of two cards instead of a sideways scroller. Sideways scrolling is awkward with a mouse.
- **Chips wrap** onto a second line instead of scrolling sideways, as in the Organise a game sheet.

### Map backgrounds

The map is drawn for a phone screen (390 x 844). Stretched across a desktop window it is scaled more than 3 times and shows only empty roads. So the map sits behind the column, 60 px wider on each side, fades out at the sides and moves with the column. It is scaled about twice and moved down a little so the street grid stays behind the headline, as on the phone. The public invite page, which has no column, uses the map across the whole window.

### Sheets

| Becomes | Sheets | Why |
|---|---|---|
| Side panel on the right | Organise a game, Find a match, the game sheet, the organiser sheet, the venue sheet, a player's profile, the group chat, the Chats inbox | Long or scrolling, and tied to the page behind it: you open a game from a list, or a venue from Courts |
| Centred dialog | Create account and Sign in, the Share sheet, Something not working?, confirm dialogs (as the iOS alert) | Short and focused: one step to finish before going back |
| Popover by its button | The main sport menu on Home | Already a menu on the phone |
| A page of its own | The public invite page | Visitors come from a link, most of them without an account |

**Side panel:**
- 440 px wide, 8 px from the window's edges, the full height, with the sheet's glass and a radius of 30.
- It shows the phone sheet's content unchanged. The button at the bottom (Create game, Ask to join) stays fixed while the rest scrolls.
- There is no grabber, since there is no swipe on a desktop.
- The column moves left so it stays fully visible between the rail and the panel. The rest of the page dims a little (black at 16%, lighter than the phone's 28%), because it stays in view.

**Centred dialog:** at most 480 px wide, the sheet's glass and radius, centred over a backdrop of black at 28%, as on the phone.

**Closing and keyboard:**
- **Close button, desktop only** (decided by the team on 2026-12-08): every panel and dialog has a close button in its top right corner. It is a 36 px light glass circle with an Abyss cross, clickable over 44 px and labelled "Close". Over an image, as in the game sheet, it sits inside the image's corner. Phones keep Apple's sheets, with no close button.
- Escape or a click on the backdrop also closes a panel or dialog, as the story asks.
- When one opens, the focus moves into it and stays there. When it closes, the focus goes back to what opened it.
- The rail items are links, with the current one marked for screen readers.

### The four screens

- **Home** is the phone's Home in the column, with the changes above. "What's happening" is left out of the mock-up: its sample news is unchecked placeholder content (`AGENTS.md` section 6), and the layout is the same as the phone's.
- **Organise a game** is a side panel over Home.
- **Games tab:** the open game's card gets a 2 px Abyss ring, so you can see which game the panel shows. Clicking another card shows that game in the panel, without closing it first.
- **Public invite page:**
  - The game card on the left, larger, and Pick your spot with Join game on the right.
  - There is no rail or app header, because most visitors have no account yet.
  - Following decision D2 there is no name field: Join game sends a signed-out visitor to create an account or sign in, and brings them back with their spot still picked.

## Questions for the team

Settled so far: close buttons on desktop only (see Closing and keyboard). Still open:

1. **Widths.** Are the 640 px column and the 440 px panel right, and is 1024 px the right width to switch from the phone layout?
2. **Panel or dialog.** Is the split in the Sheets table right? Share and Find a match are the ones that could go either way.
3. **Hover.** The kit designs no hover states. The proposal is to darken buttons and cards slightly on hover, with no new colours.
