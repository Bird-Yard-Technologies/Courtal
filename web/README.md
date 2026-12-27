# web

The Courtal website (Next.js, TypeScript), for phones and desktops. It also serves the public invite page `courtal.app/g/{code}`.

**Owner:** agent B (website). Rules for every change are in the root `AGENTS.md`. `web/AGENTS.md` is written by Next.js itself and points to the docs bundled with this Next.js version.

## Running it

You need Node.js 24.15 or later.

1. Run `npm install` once, here and in `api/`.
2. Start the API, either:
   - the **real backend** on http://localhost:8080 (see the root `README.md`), then `npm run dev`; or
   - the **mock server**: `npm run mock` in one terminal, then `npm run dev:mock` in another.
3. Open http://localhost:3000.

The browser never calls the backend directly. It calls `/api/...` on the website, which forwards to `COURTAL_API_URL`, so the session cookies stay on the website's own address.

| Variable | Default | What it is |
|---|---|---|
| `COURTAL_API_URL` | `http://localhost:8080` | The backend, or the mock server at `http://localhost:4010`. Read when the website is built and when it starts. Put it in `web/.env.local` to change it locally |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | not set | The OAuth client id from Google Cloud, for "Continue with Google" (decision in `docs/decisions.md`: one client for every environment). It is public: browsers see it. Read when the website is built, and by `npm run dev`; put it in `web/.env.local` locally. The backend needs the same id in `GOOGLE_CLIENT_IDS`. Not set: the Google button says it is not available |
| `NEXT_PUBLIC_GOOGLE_MAPS_KEY` | not set | The Maps JavaScript API key from Google Cloud, for the venue map in Organise (decision D25). It is public: browsers see it, so it must be restricted to the website's address and capped in Google Cloud. Read when the website is built, and by `npm run dev`; put it in `web/.env.local` locally. Not set: Organise has no map, only the venue search, and Google is never contacted |
| `COURTAL_VERSION` | not set | The build's name, such as `sha-1a2b3c4`. Read when the website is built, and sent with bug reports after the package's version ("0.1.0 sha-1a2b3c4"), so the team can tell which build a report came from. Without it a report says only "0.1.0". |
| `COURTAL_SCRIPT_POLICY` | `report` | Read when the website runs. `enforce` blocks scripts that do not belong to a page (`src/lib/script-policy.ts`), as the Playwright tests do; anything else only writes them to the browser's console |
| `COURTAL_GALLERY` | not set | `on` serves the component gallery in a production build, as the Playwright tests do. `npm run dev` always serves it |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server on http://localhost:3000, against `COURTAL_API_URL` |
| `npm run dev:mock` | The same, against the mock server |
| `npm run mock` | Starts the Prism mock server from `api/` |
| `npm run build`, `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, strict |
| `npm run format`, `npm run format:check` | Prettier |
| `npm test` | Unit tests (Vitest), `src/**/*.test.ts(x)` |
| `npm run e2e` | End-to-end tests (Playwright). Starts the mock server and a production build itself |
| `npm run e2e:real` | The main journeys against the real backend, on the private test copy (`infra/test-copy`), which must be running |
| `npm run e2e:install` | Downloads the Chromium and WebKit browsers Playwright needs, once |
| `npm run api:generate` | Regenerates `src/lib/api/schema.ts` from `api/openapi.yaml` |
| `npm run api:check` | Fails if `src/lib/api/schema.ts` is out of date with the contract (for CI) |

## The API client

`src/lib/api/schema.ts` is generated from the contract; never edit it by hand. `createApiClient()` in `src/lib/api/client.ts` gives a typed client for every endpoint:

```ts
const api = createApiClient(apiUrl()); // on the server; in the browser use createApiClient("")
const { data, error } = await api.GET("/api/v1/version");
```

When the contract changes, run `npm run api:generate` and commit the result.

## App shell, languages and the gallery

- **Pages:** `src/app/[lang]/`.
  - **The four tabs** (`(app)/`): Home at `/`, `/courts`, `/games` and `/profile`, inside `AppShell` (`src/components/shell`). Until their screens are built, each shows its title and a sample sheet.
  - **Public pages** (`(public)/`): Welcome at `/welcome` with the Create account and Welcome back sheets, `/reset-password` (see "Welcome and sign-in") and the invite page `/g/{code}` (see "The invite page"). `src/proxy.ts` sends signed-out visitors from the tabs to Welcome (see "The signed-in session").
  - **Anything else** shows a not-found page in the visitor's language.
- **Layout:**
  - **Phones:** the page fills the width, at most 640 px, with the floating tab bar.
  - **1024 px and wider (decision D1, the COURTAL-39 mock-ups):** a 640 px column in the middle with the side rail on the left. When a side panel opens, the column moves left to stay clear of it.
- **Languages (decision D4):**
  - **Same addresses in both languages:** `src/proxy.ts` rewrites `/games` to `/ro/games` or `/en/games` from the `Accept-Language` header: Romanian when the browser's first language is Romanian, otherwise English. Both are built ahead.
  - **Picked by hand (COURTAL-196):** a signed-in person can pick the language on the Account sheet. It is saved with the account (`Me.language` with `languageSetByHand`) and kept in the website's own cookie, `courtal_language`, which the proxy reads before the browser's language. `LanguageKeeper` brings a choice made on another device here. Without a choice it tells the account the browser's language, so emails and notifications match the website. Signing out removes the cookie: signed out, the browser decides.
  - **Texts:** every text is in `src/i18n/en.json` and `src/i18n/ro.json`. The English file has the prototype's wording.
    - Server Components read them with `getMessages()` from `@/i18n/server`.
    - Client Components read them with `useMessages()` from `@/i18n/client`.
    - `format()` fills `{name}` placeholders.
  - **Checks:** `src/i18n/messages.test.ts` fails when a key is missing in one language or a text breaks the copy rules.
  - **Caching:** Next marks these pages as cacheable but drops `Vary: Accept-Language`. A shared cache or CDN in front of the website must therefore keep the two languages apart, or not cache pages.
- **Gallery:** http://localhost:3000/gallery lists every gallery page and the components on each, and shows whether the API answered.
  - **Where it is served:** in development only, or in a build made with `COURTAL_GALLERY=on`. It is in English and never indexed.
  - **Completeness:** `catalogue.test.ts` fails when a component in `src/components` is missing from `catalogue.ts`.

## Welcome and sign-in

- **Where:** `src/features/auth/`. Welcome is `src/app/[lang]/(public)/welcome/page.tsx` (screenshot 01-welcome); Get started opens Create account as `?sheet=signup` and I have an account opens Welcome back as `?sheet=signin` (`AuthSheets.tsx`, screenshot 02-signup). There is no "About you" step (decision D3).
- **After signing in or up:** `enterApp()` in `auth-api.ts` loads the page the person came for, or else Home, afresh and in the sheet's place in the history (see "The signed-in session").
- **Email and password:** `POST /api/v1/auth/sign-up` (with the page's language) and `/auth/sign-in`. The website checks the email's shape and, for a new password, 10 characters, before sending (`validate.ts`). Errors show right under their field, inside the card (`errors.ts`); too many attempts and other failures show under the card. The backend's own messages are in English only, so the website shows its own texts.
- **Google:** Google's own button (Google Identity Services), which gives the ID token for `POST /api/v1/auth/google`.
  - `google.ts` loads `https://accounts.google.com/gsi/client?hl={language}` only once a sheet opens, so looking at Welcome never contacts Google. It needs `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, and the page's address among the client's allowed origins (`http://localhost:3000` locally, so run the website on port 3000 to try it).
  - Google draws its button 40 px high and at most 400 px wide. `GoogleButton.tsx` scales it, proportions kept, to the height of the prototype's buttons (54 px), and never wider than the sheet.
  - When Google cannot be used (no client id, the script blocked or offline) the prototype's white button stands in and says "Sign in with Google is not available right now." The same toast shows when the backend answers 501 (no `GOOGLE_CLIENT_IDS`).
- **Apple:** not shown. The prototype has a Sign in with Apple button, but the team has no Apple developer account yet. It comes back with COURTAL-52; the `--color-apple` and `--shadow-apple` tokens stay for it.
- **Forgot password?** sends the reset link to the email typed in the field (`POST /api/v1/auth/password-reset`) and shows the prototype's "Reset link sent". With no email typed, the field asks for one.
- **Reset password page:** `/reset-password?token=...`, where the email's link leads (`ResetPasswordForm.tsx`). It sends the token and the new password to `/auth/password-reset/confirm`, then leads to Sign in. A used, expired or missing token says so. The kit has no design for this page.
- **Tests:** `validate.test.ts`, `errors.test.ts`, `auth-api.test.ts`, `google.test.ts` and `e2e/auth.spec.ts`. The end-to-end tests answer the sign-in calls themselves and stand in for Google's script, so no test contacts Google; the build they run has a made-up client id (`playwright.config.ts`).
- **Not working yet:** signing in with a real Google account needs the backend running with `GOOGLE_CLIENT_IDS`. A signed-in person who opens `/welcome` still sees Welcome.

## The signed-in session

- **Where:** `src/proxy.ts` on the server, `src/lib/session.ts` in the browser, and `src/lib/session-paths.ts` for what both need: which pages need an account and the address to return to.
- **The backend's cookies:** signing in sets two httpOnly cookies. `courtal_session` is the access token; it goes with every request and lasts about 15 minutes. `courtal_refresh` gets a new pair; it is only sent to `/api/v1/auth`, so pages never see it. A refresh token works once, and using an old one signs the person out everywhere.
- **The website's own cookie:** `courtal_signed_in=1` says that this browser signed in and has not signed out. It holds no secret. It is what lets a page open the next day, when the access token is long gone and only the refresh cookie is left. The server sets it again, for 400 days, with every tab a signed-in person opens; the browser sets it right after signing in and clears it on sign-out or when the session ends.
- **Pages that need an account:** the four tabs (`/`, `/games`, `/courts`, `/profile`). Without either cookie, `src/proxy.ts` answers with a redirect to `/welcome?next=...`, where `next` is the page asked for, sheets included. Welcome, the reset page, the gallery and pages that do not exist open for everyone. The cookies are not checked there: the proxy only decides which page to show, the pages hold no personal data, and the backend checks the session on every API call.
- **Back to the page:** after signing in or up, `enterApp()` opens `next`. `safeNext()` only accepts a path on this website, never another website, Welcome or the API.
- **Refreshing:** `browserApi()` uses `sessionFetch()`. A call answered 401 gets a new session (`POST /api/v1/auth/refresh`) and is made once more; a call made after the access token ran out gets the new session first. `SessionKeeper` (in the app layout) refreshes about a minute before the access token runs out while a tab is open and visible; a tab in the background waits until it is looked at again. When that is comes from the answer's `accessTokenExpiresAt` and its own `Date`, so a phone with a wrong clock still refreshes on time. It is kept in `localStorage` (`courtal.session`), for reloads and other tabs.
- **One refresh at a time:** calls in one tab share one refresh, and tabs take turns through a Web Lock (`courtal-session-refresh`); a tab that waited and finds that another one refreshed skips its own. The chat uses the same refresh.
- **A session that cannot be refreshed:** when the refresh answers 401, the browser forgets the session and opens `/welcome?session=expired&next=...&sheet=signin`: Welcome back, with "Your session ended. Sign in again." above the buttons. Signing in returns to the page. A refresh that gets no answer (offline, a 5xx) keeps the session and is tried again.
- **Signing out:** Sign out and Delete account call the backend, which clears its cookies, then `forgetSession()` clears the website's cookie and `localStorage`, and Welcome is loaded afresh, so nothing of the account stays in memory. Other open tabs notice and go to Welcome too.
- **Tests:** `proxy.test.ts`, `session-paths.test.ts`, `session.test.ts` and `e2e/session.spec.ts`. Every other end-to-end test starts signed in: `e2e/fixtures.ts` sets `courtal_session`; a test for signed-out visitors says `test.use({ signedIn: false })`.
- **With the mock server:** signing in sets no cookies there, and the mock answers 401 to calls without `courtal_session`. After signing in locally the tabs open (the website's own cookie), but to see them with data, add a `courtal_session` cookie with any value in the browser's developer tools.

## Organise a game

- **Where:** `src/features/organise/`. The sheet opens from Home's "Organise a game" button and lives in the tabs' layout, so `?sheet=organise` opens it on any tab.
- **The form:** `form.ts` holds the form's state, its changes and `toGameInput()`, which turns it into the API's `GameInput`. `form.test.ts` covers them.
- **One part at a time (COURTAL-130):** from the venue down, a part is greyed out until the part above it is complete, and says what to do first: Venue, Day, Start, Length, Repeat and Who can join with a court; Days, Times and Who can join with "Find one later" (`partsOf()` and `missingIn()` in `form.ts`). Create game can always be pressed: with something missing it sends nothing, marks every incomplete part in red with a line saying what is missing, and scrolls to and focuses the first. A 400 from the API that names a field shows on that field's part the same way (`partOfField()`). See "Form controls" for how this is built. Not in the kit, where every part can be filled in any order and the button is disabled until the form is complete.
- **The venue (COURTAL-130):** `VenueSearch.tsx` is a search field in place of the kit's venue chips. From the first letter it suggests the venues that host the sport in the city, each with its full name, from `GET /api/v1/venues?cityId=&sportId=&q=`, which ignores case and accents. It is a combobox with a listbox: the arrow keys move through the suggestions, Enter chooses one, Escape puts them away and leaves the sheet open. A place that is not in the list stays as typed and is sent as `customVenueName`. A chosen venue is dropped when the sport or the city changes, unless it hosts the sport there.
- **Across the country (COURTAL-141, decision D5):** the search suggests the game's city first, then the rest of the country (`cityId=all`), each venue with its city under the name. A venue that is picked brings its city into the form, so the game is in the venue's city. The form keeps what it needs of the venue in `venueFacts`: the reference data only has the seed's venues.
- **The venue map (COURTAL-130, decision D25):** `VenueMap.tsx` shows Google's map above the search, with a pin for each venue of the sport and city that has a location. Choosing a venue centres the map on it (a jump with Reduce Motion), and a tap on a pin chooses that venue.
  - **The area on screen (COURTAL-141).** The map opens on the city's venues and, each time it stops moving, loads the pins of its area (`GET /api/v1/venue-pins`). An area wider than 2 degrees, or with more venues than the API gives, says to zoom in. When the pins cannot be loaded (the backend answers 501 until COURTAL-138), the city's stay.
  - **Off without a key.** It needs `NEXT_PUBLIC_GOOGLE_MAPS_KEY`; without it there is no map and nothing else changes. Whether showing it needs the visitor's consent is decision D15, which is still open: do not set the key in production before it is made.
  - **Nothing of Google's is loaded early.** The count and Google's script are asked for only once the venue step is on screen, and only when a venue has a location. Our own venues are read when the sheet opens, so the map's place is kept before the step is reached and the search field does not move under a finger.
  - **Counted first.** `google-maps.ts` asks `POST /api/v1/me/map-loads` before it loads Google's script. On 429 the sheet shows "The map is back tomorrow. You can still search for your venue." and Google is not contacted. The map is made once per page and moved to where it is shown next, so opening the sheet again, changing the sport or opening Edit game does not count another load.
  - **Our coordinates.** The pins use the locations from the venues API (OpenStreetMap), credited under the map next to Google's own credit. Nothing is read back from Google.
  - **No fonts from Google.** Google's script adds a stylesheet from fonts.googleapis.com to the page. The Maps JavaScript API has no setting against it, so `google-maps.ts` stops stylesheets from Google Fonts being added to the page's head.
  - **Kept small.** Only the map and its pins are shown: Google's own buttons are smaller than a tap target. One finger scrolls the sheet and two move the map. The pins are the older `google.maps.Marker`, which needs no map id from Google Cloud; Google has deprecated it without an end date, and the newer markers need a map id.
- **Reference data:** sports, formats, positions, levels, cities, venues and time windows come from `kit/data/seed.json`, which `src/lib/reference/seed.ts` imports, so the build puts the seed into the website. The website must therefore be built from the whole repository, not from `web/` alone (`next.config.ts` sets the build's root to the repository for this). Never read the kit from disk while serving a page: the production image has no `kit/` folder, and a page made per visitor, as the invite page is, would fail there.
- **Dates:** the day buttons show the next seven days in `Europe/Bucharest`, worked out in the browser (`src/lib/dates.ts`), so the build never fixes a date.
- **Notes for players (COURTAL-214, decision D29 Q8):** an optional note of up to 200 characters, shown as plain text with its lines, never as links, on the game sheet and the invite page. The backend refuses a phone number, an email or a link, and the form then says so in the page's language. An edit always sends the notes it loaded, or they would be cleared. Anyone but the organiser can report them (`?sheet=report:notes:{gameId}`).
- **Creating the game:** `POST /api/v1/games` with the CSRF header (`src/lib/api/browser.ts`). Then the toast shows and the Share sheet (`src/features/share/`) takes the Organise sheet's place, as `?sheet=share:{gameId}`.
- **Signing in:** creating a game needs a session. The end-to-end tests set the `courtal_session` cookie that the mock server checks; without it the sheet says to sign in.
- **Opened with choices made:** `preset.ts` reads them from the sheet's parameter. `?sheet=organise:have:tennis:clujana` is "I have a court" at a venue (the venue sheet), `?sheet=organise:find_later:football` is "Find one later" (the Courts tab's empty search), and `?sheet=organise:find_later:tennis::2026-12-12.2026-12-14:evening.morning` adds the days and time windows ("Organise it yourself" on a request with no match).
- **Editing a game:** the same component with `edit`, mounted a second time as `?sheet=edit:{gameId}`, so it keeps its own form and a game you were about to create stays as you left it. Each time it opens it loads `GET /api/v1/games/{gameId}` and fills the form in from it (`edit.ts`, covered by `edit.test.ts`); Save changes sends `PUT /api/v1/games/{gameId}`, shows "Game updated" and goes back to the organiser sheet, which loads the game again. How a game of a series repeats is not changed here (E10-S2), so Repeat is left out for such a game.
- **Editing is limited for now:** an edit replaces the players the organiser added with the list it sends, and keeps the players who joined by themselves without their being sent. The contract's roster does not say which players with an account are which, so sending them could double someone and leaving them out could remove someone. Until the roster says it, a game is only editable while its other players were all added by name; otherwise Edit game says "Editing a game that players have joined is being built." (`editable()` in `edit.ts`, `canEditYet()` in `src/features/game/organiser.ts`).

## Find a match

- **Where:** `src/features/find/`. The sheet opens from Home's "Find a match" button as `?sheet=find`, and lives in the tabs' layout. `?sheet=find:{requestId}` opens an open request to edit.
- **The form:** `form.ts` holds the state, its changes, `missingIn()` (a request needs a day and a time, or an hour on every day with "Per day" on) and `toInput()`, which builds the contract's `MatchRequestInput`. `form.test.ts` covers them.
- **One part at a time (COURTAL-130):** Times is greyed out until a day is picked and Distance until a time is, each with a line saying what to do first; the "Per day" switch beside the Times label works all along. Send request can always be pressed: with something missing it sends nothing, marks every incomplete part in red with a line saying what is missing, and scrolls to and focuses the first. A 400 from the API that names a field shows on that field's part the same way. See "Form controls" for how this is built. Not in the kit, where the button is disabled until the request is complete.
- **Reference data:** `reference.ts` adds the seed's `HOURS` and `WINDOW_HOURS` (the hour grid, and which hours each time tile covers) to the Organise sheet's sports, cities and time windows, and the Beginner level's name for the texts below.
- **The hour grid:** `HourGrid.tsx`, with the geometry in `drag.ts`. A tap or a click picks an hour; a mouse drags in any direction; a finger drags sideways (or holds a cell for a moment) to start selecting, as in the iPhone Photos app, and a drag up or down scrolls the sheet. A finger that lands between two cells counts as on the nearest one, and a second finger ends the drag. A drag picks the rectangle from where it started, and the sheet scrolls near its edges. Every cell is a button, so the keyboard works too.
- **No level to pick (decisions D7 and D24):** a game matches when the player's own level for the sport is inside the game's range, so the sheet has no level picker and sends no `levelId`.
- **A player with no level for the sport** (`isUnleveled()` in `form.ts`: no 0 to 7 level from the survey, whatever they set before it) sees a card under the sports: "You have no tennis level yet", that other players may trust an unleveled player less, and that only Beginner games match them until they take the survey. "Take the survey" opens the level sheet on top (`?sheet=level:{sportId}`); "Skip for now" leaves one line saying the same, with a link to the survey. The form works either way, the offer follows the sport chips, and skipping is not remembered. After sending, the results say it again, with the same link.
- **Where and the location (decision D7, COURTAL-262):** opening the sheet asks the browser for the device's location (`use-here.ts`, `location.ts`), and `POST /api/v1/places/locate` finds its city. Where shows that city, unless the player picks another; a picked city is never replaced by a late answer, and a request being edited keeps its own. In the city the player is in, the location goes in `near` and Distance applies. In any other, or without a location (refused, blocked, slower than 10 seconds, outside Romania), `near` is `null`, the whole city is searched and Distance does not show (`whereIn()` in `form.ts`). Until the device answers, Where shows the player's own city. Nothing is kept: the profile's city stays, also after "Use my location" here, and the next opening asks again.
- **Sending:** `POST /api/v1/me/match-requests`, or `PUT /api/v1/me/match-requests/{requestId}` when editing. Then the sheet closes and Home shows "Finding your match" and the request's results (see "Searching, results and Your requests"). While a request to edit loads, the form cannot be used; until the player has loaded, the form is marked busy.
- **Tests:** `e2e/find.spec.ts`; finger drags come from `e2e/find-touch.ts` (real touch input in Chromium, touch events in WebKit). Real phones are still needed (E11-S7).

## Searching, results and Your requests

- **Where:** `src/features/requests/`. A request's results are a state of Home, in the URL as `/?request={requestId}` (`results-url.ts`), so a reload keeps them, the back button returns to Home and the Home tab leaves them. The page itself stays the same for everyone: the request is read in the browser.
- **Your requests:** `requests-data.ts` loads `GET /api/v1/me/match-requests` each time Home shows and shares the list with the results and the Find a match sheet, so a request sent, changed or cancelled in one shows in the others at once. `YourRequests.tsx` shows a card per open request: the sport and your level, the days and times, and how many games fit. Tapping it opens the results; Cancel asks first. Home shows the section only while there is a request.
- **Searching:** after Send request, `ResultsScreen.tsx` shows "Finding your match" for 3.2 seconds, as the prototype does, with the request in one line, Home's header and the tab bar. The symbol pulses; with Reduce Motion it stays still inside one ring.
- **Results:** `GET /api/v1/me/match-requests/{requestId}/matches`, as the same game cards as the Games tab, so Join opens the game sheet and asks no one. With no game: "No one yet.", and "Organise it yourself" opens Organise on "Find one later" with the request's sport, days and time windows. Cancel request asks first, then returns to Home.
- **The dropdowns:** `FilterBar.tsx`, one menu at a time under the row. Sport, Days (Today, Tomorrow, This weekend, This week, or "Choose days and hours", which opens the Find a match sheet on the request), Time and Where. A pick saves the whole request with `PUT` (`withFilter()` in `request.ts`) and the games load again. It does not ask for the device's location again: the place stays as it was sent, except in another city, where it is dropped.
- **No level dropdown (decisions D7 and D24):** a request has no level of its own, so there is nothing to change. Your own level for the sport shows in the request's title ("Tennis, level 3.4", or "Tennis, unleveled"), and an unleveled player is told that only Beginner games match them, with a link to the survey. After the survey the request and its games load again.
- **Texts:** `request.ts` writes the title, the days and times ("Thu and Sat in the evening", "Thu 18-20, Sat any time") and the counts in both languages; `request.test.ts` covers it.
- **Tests:** `e2e/requests.spec.ts`, against a stand-in for the endpoints that keeps requests, saves and cancels (`e2e/requests-fixtures.ts`).

## Share a game

- **Where:** `src/features/share/`. The Share sheet opens after Create game as `?sheet=share:{gameId}`, and a reload loads the game again from the API.
- **The game card:** `summary.ts` writes its lines (date, venue and level, who is still needed) in the page's language, from the game and the seed (`shareReference()` in `src/lib/reference/seed.ts`). `summary.test.ts` covers them.
- **The message:** `GET /api/v1/games/{gameId}/invite-message`, Romanian first as in the prototype. The mock server always answers with its Romanian example, so the end-to-end tests answer it themselves in both languages.
- **Share invite:** the phone's own share sheet (`navigator.share`) with the message, which holds the link. Where there is none, as on most desktops, `ShareMenu.tsx` offers WhatsApp (`wa.me`), email (`mailto:`) and Copy message, in the look of the prototype's share panel.
- **Open the group chat** opens the chat sheet on top (see Chat). **See what players get** is a link to the game's invite page.

## The invite page

- **Where:** `src/app/[lang]/(public)/g/[code]/page.tsx` and `src/features/invite/`. It is what the organiser's friends open from WhatsApp, with or without an account (screenshot 11-invite).
- **Rendered on the server**, in the visitor's language:
  - The page reads `GET /api/v1/public/invites/{code}` as a signed-out visitor, once for the link preview and the page. The page's HTML is the same for everyone.
  - It passes the visitor's `X-Forwarded-For` on, because the API limits invite reads per address and would otherwise count every visitor as the website itself.
  - A code the API could not have made (`validCode()`) shows "Game not found" without asking the API.
- **Link preview:** `generateMetadata` writes the title, the description and the sport's court image as Open Graph tags. `preview.ts` writes the texts with the first lines of the seed's invite message (`INVITE_TEMPLATES`), so the card reads like the message above it: "Football 6v6, Saturday at 19:00. Who's in?". Next sends the tags in the `<head>` to apps that do not run scripts, WhatsApp included. Invite pages are private, so they carry `noindex`.
- **A signed-in visitor:** the browser reads the invite again (`InviteView.tsx`), and the answer says whether they are already in, asked to join or organise the game.
- **Joining (decision D2):** there is no name to type.
  - Signed out, Join game opens `/welcome?next=/g/{code}?spot=def&sheet=signup`. After signing up or in, the visitor is back on the page with the spot still picked (`inviteAddress()` and `pickFrom()` in `invite.ts`), and taps Join game.
  - Signed in, it calls `POST /api/v1/invites/{code}/join`. With approval on, the button is "Ask to join" and the page says who has to accept.
  - "Find one later" games show "When can you play?" with one tile per day and time of day. The API takes days and times of day as two lists, so the tiles are sent as every day and every time of day among them.
- **Is the game over?** The server only trusts the game's own status. The browser also checks its clock once the page runs: the API refuses to join from the game's start.
- **Not built:** the "Get the app" prompt, which stays hidden until the apps exist.
- **Tests:** `invite.test.ts`, `preview.test.ts` and `invite-api.test.ts`, and `e2e/invite.spec.ts`. The mock server has one example game, on 12 December 2026, so the end-to-end tests set the browser's clock before it.

## Chat

- **Where:** `src/features/chat/`. The chat sheet (screenshot `17-chat`) opens as `?sheet=chat:{gameId}`, on top of whatever is open, so closing it goes back there. Open it with `openChat(gameId)` from `open-chat.ts`. The Share sheet's "Open the group chat" uses it; the game sheet's Group chat and the rows of the Chats inbox use it too.
- **What it loads:** the header from `GET /api/v1/games/{gameId}/chat` each time it opens, then the newest messages. Older ones load as you scroll up. Opening the chat marks it read, and so does every new message while it stays open; one that arrives while the page is hidden is marked read when you come back. A first page that could not be loaded is asked for again by itself. Yours are the ones with your own user id, from `/api/v1/me`; until that answers no message is drawn, and the chat then opens at the newest one. System messages (`chat_opened`, `payment_requested`, `payment_reminder`) get their text from the `chat` block; one the website does not know is left out.
- **Sending:** `POST /api/v1/chats/{chatId}/messages`, never over the live connection. Enter or the arrow sends; the message shows faded until the server has it. If it fails, it goes back into the field, in front of anything typed since, with a short line; if the chat has closed meanwhile (409 `chat-closed`), the field gives way to the closed line.
- **A session that ran out:** a call answered 401 gets a new session (`POST /api/v1/auth/refresh`) and is made once more, so a message is not lost to it. The live connection does the same when the server says `unauthorized`; the two share the website's one refresh (see "The signed-in session"), which other tabs wait for.
- **No longer in the game:** when the server says the chat is not yours (404, or `chat-not-found` on the live connection), the messages and the field give way to one line.
- **Live:** `live.ts` keeps a STOMP connection (`api/CHAT.md`) on `/ws` while the chat is open. `next.config.ts` forwards `/ws` to the API like `/api`, so the session cookie goes with it, and `src/proxy.ts` leaves it alone. `stomp.ts` is the small part of STOMP 1.2 this needs; there is no library. The CSRF token is fetched before the socket opens, so CONNECT goes out at once. After every connect the sheet loads the newest pages and merges them by id, because the connection does not replay what it missed. When more was missed than five pages, the chat starts over from the newest and loads the rest as you scroll up, so nothing is skipped in between. It reconnects by itself after a drop (1, 2, 5, 10, then every 30 seconds), and at once when the browser is back online or the page is shown again. A connection that misses its heartbeats for 25 seconds counts as dead, which is noticed within 5 seconds more; a socket that is not connected 15 seconds after it was made is given up and tried again. The `closed` event turns the chat read-only.
- **The Chats inbox:** `ChatsSheet.tsx` (screenshot `18-chats`) opens as `?sheet=chats` from the chat button on Home (`InboxButton.tsx`, `openChats()`). One row per chat from `GET /api/v1/chats`, latest activity first: the sport's image, the title, the day in Cluj ("Today", "Tomorrow", "Sat 12 Dec"; none for a game without a time), the last message ("You: ..." for your own) and a green dot when unread. The chats that have closed stay for as long as the API returns them: they come after the others, under their own title, "Past chats", with greyed rows that screen readers call "Closed". A row opens its chat on top, so closing the chat comes back to the inbox.
- **The unread badge:** `inbox-store.ts` holds the inbox for Home's badge and the sheet's rows, and keeps it current for as long as Home or the inbox is on screen. `inbox.ts` is the logic, without the network.
  - **Live:** one connection subscribed to every chat that is still open (`connectChatsLive` in `live.ts`). A message moves its chat to the top and makes it unread, unless it is yours or you have that chat open. A system message ("Payment requests sent.") counts like any other: it also reminds the players.
  - **Loaded again:** when the page comes back into view, when the connection comes back after a drop, when the inbox opens and when the last sheet closes, because joining or organising a game adds a chat. Never twice within 3 seconds. A load that failed is tried again with growing waits, and an older list stays on screen meanwhile.
  - **Reading:** the chat sheet tells the store which chat is open; its dot goes at once, and the chat sheet tells the server. A list loaded before the server knows does not bring the dot back.
  - **A refused chat:** the server closes the whole connection when one chat is not yours any more, without saying which. The list is loaded again and the connection starts over, waiting longer if the same chats are refused again.
  - **Who organises:** the first message of a chat reads differently for the organiser, and `ChatSummary` does not say who organises. For a chat nobody wrote in yet, the chat's header is asked once (`GET /api/v1/games/{gameId}/chat`).
  - **How many:** the first 100 chats, the most the API gives at once. The badge uses the API's `unreadCount`, which counts them all.
- **Tests:** `stomp.test.ts`, `live.test.ts` (a fake WebSocket), `messages.test.ts`, `chat-api.test.ts`, `inbox.test.ts` and `inbox-store.test.ts`; `e2e/chats.spec.ts` covers the inbox and the badge, and `e2e/chat.spec.ts` plays the server's side of the WebSocket with `page.routeWebSocket`. With the mock server, `/ws` has nothing behind it and the sheet keeps retrying quietly. Two real browsers chatting needs the backend: run it with `infra/` docker-compose and start the website with `COURTAL_API_URL=http://localhost:8080`.

## Home

- **Where:** `src/features/home/`, shown by `src/app/[lang]/(app)/page.tsx` over the light Cluj map.
- **The user:** `src/lib/me.ts` loads `GET /api/v1/me` once and shares it: Home's greeting, initial and main sport, and the Organise sheet's preselected sport, all read it with `useMe()`.
- **The greeting:** good morning, afternoon or evening by the hour in Cluj, turning at 12:00 and 18:00 as in the prototype. It is filled in only in the browser, so a built page never fixes the time.
- **Main sport:** `SportMenu.tsx`, the button next to the greeting and its menu (All or one sport, with the seed's emoji). A pick shows at once and is saved with `PATCH /api/v1/me`; if saving fails, the sport goes back and a toast says so. It filters the open games and preselects the sport in Organise.
- **Add a sport (COURTAL-197):** until you have a sport on your profile, one card under the two buttons says why to add one and opens Profile's Add a sport sheet, which saves it and offers its level survey. It is not a sign-up step (decision D3), and it goes as soon as the sport is there.
- **Open games near you:** `GET /api/v1/open-games` for the city and main sport, as game cards in a carousel that snaps; See all goes to the Games tab. Each game becomes a card through `src/features/games/card.ts`, with dates in Cluj's time.
- **The chat button:** opens the Chats inbox, and its badge counts the chats with something new (see "Chat").
- **Your requests:** your open Find a match requests, between the two buttons and the open games (see "Searching, results and Your requests").
- **What's happening** (COURTAL-96, decision D10), the last section: `WhatsHappening.tsx`, with the logic in `feed.ts` and the loading in `use-feed.ts`.
  - **Matching games:** `GET /api/v1/feed/games`, the open games that match your profile, as a row of the same game cards at the top. Only the first page, filtered by the main sport in the browser. A game can also be under "Open games near you".
  - **Achievements:** `GET /api/v1/feed` for the main sport, yours and those of the people you played with, each with the badge, the backend's title and subtitle, and Cheer with its count. Show more loads the next page.
  - **Cheer:** shows at once, then `PUT` or `DELETE /api/v1/feed/{itemId}/cheer` saves it and the backend's count replaces the guess. If saving fails the count goes back and a toast says so. A second tap while the first is on its way waits its turn.
  - **When it shows:** once both lists are known, so the row does not push the achievements down, and not at all when both are empty. If the achievements cannot be loaded, one line says so.
  - **Not built:** event and news cards and Remind me, which D10 leaves for later.

## Courts tab

- **Where:** `src/features/courts/`, shown by `src/app/[lang]/(app)/courts/page.tsx`; the venue sheet sits in the tabs' layout.
- **Venues (COURTAL-141):** `GET /api/v1/venues` for your city, 20 at a time with Show more (`useVenueList()` in `use-venues.ts`). The search (`q`) and the sport chips ask the backend, so they cover the pages not loaded yet; the count stays the whole city's, "{n} venues in Cluj-Napoca". The chips start on your main sport. With a location saved with your place the list is sorted by distance and each card says how far it is, with OpenStreetMap's credit under the list (D25). The location itself is never sent.
- **A venue whose sports are not filled in yet (decision D5)** has no tags, is in no sport chip, and can be organised at with any sport.
- **Cards:** the court image of the chosen sport (or the venue's first), the booking badge from `bookingMethod`, and the sports, then the address when the API has one. No match shows "No venue found" (or "No {sport} venues yet") with Organise a game, which opens Organise on that sport with "Find one later".
- **Venue sheet:** `?sheet=venue:{venueId}`, or `venue:{venueId}:{sport}` from a sport chip. Name, sports, the booking line from `bookingNote`, and the address only when known. Open booking page opens `bookingUrl` in a new tab for online venues; Call venue dials `phone` for phone venues; venues that take both open the page, or are called when only the phone is known. A link or number the API does not have yet hides its button. After a reload the sheet loads the venue with `GET /api/v1/venues/{venueId}`.
- **Organise a game here:** replaces the venue sheet with Organise, preselected through the sheet's parameter, `?sheet=organise:have:{sport}:{venueId}` (`src/features/organise/preset.ts`).
- **Not shown yet:** venue photos (`photos`, still empty until COURTAL-85 collects them); every card uses the sport's court image.

## Games tab

- **Where:** `src/features/games/`, shown by `src/app/[lang]/(app)/games/page.tsx`.
- **The week:** seven days from today in Cluj, never the prototype's fixed December week. The open games come from `GET /api/v1/open-games` for that week, every sport, and the sport chips filter them in the browser.
- **Calendar** (the default): the week strip with a green dot for each open game (up to three) and a dark one on days you organise a game, then the chosen day's games under "Today", "Tomorrow, Fri 11 Dec" or "Saturday 12 December".
- **List:** "Organised by you", then "Players needed", this week's open games in time order.
- **Your games:** `GET /api/v1/me/games?role=organised`. The ones with a time this week show on their day and in the list, tagged with their requests. The ones without a time ("Find one later") show only in the list, under "Organised by you", as in the prototype: "Week" on the date tile over the first day they could be on, and "No court yet". How other players should see those is open (D22, COURTAL-121). Your games follow the sport filter like the open games. Their level and possible days come from `GET /api/v1/games/{gameId}`, because the list of your games has neither.
- **In the URL:** the view, sport and day (`?view=list&sport=tennis&day=2026-12-12`), so a reload keeps them; `games-query.ts` reads and writes them. Without a sport in the URL the filter starts on your main sport.
- **Cards:** `card.ts` turns open games and your games into game cards; Home uses it too. A repeating game of yours is tagged "Every Wed", and a spot kept from last time "Confirm" (see Repeating games). Tapping a game opens the game sheet; your own game opens it as the organiser sheet. Your games load again when one changes there (`src/features/game/my-games.ts`).

## Game sheet

- **Where:** `src/features/game/`. Tapping an open game's card on Home or the Games tab opens it as `?sheet=game:{gameId}` (`OpenGameCard.tsx`); your own game opens the same sheet as the organiser sheet (see below). `GameSheets.tsx` puts the game sheet and the player sheet in the app layout, with the seed in the page's language (`reference.ts`).
- **The game:** `GET /api/v1/games/{gameId}/detail`, loaded each time the sheet opens: the hero, When, Format, Level, Spots open, Open in Google Maps, Pick your position (only positions with a free spot) and "Organised by {name}" with the players. `detail.ts` writes every line and `detail.test.ts` covers it.
- **Joining:** Ask to join sends `POST /api/v1/games/{gameId}/join-requests` with the position. Waiting shows "Waiting for {organiser} to accept you" with Cancel; You're in shows Leave, which asks first, and Group chat. Cancel and Leave are `DELETE /api/v1/games/{gameId}/my-spot`, so Cancel loads the game again first: a request accepted a moment ago is not left without the question. A game that was cancelled, is over, is full or has no time yet says so at the bottom, with no picker and no button.
- **Add to calendar (COURTAL-203):** the organiser and the players with a spot get the game's `.ics` file (`GET /api/v1/games/{gameId}/calendar.ics`), under Open in Google Maps. It is the same event as on the invite page, so adding it from both keeps one. A game without a time has none.
- **Your position (COURTAL-195):** Pick your position starts at the one you prefer in the sport (Profile), when it has a free spot (`preferredPick()` in `detail.ts`).
- **The accept:** while you wait and the sheet is open, it asks the API again every 5 seconds and when you come back to the page (`use-game-detail.ts`). The games you wait for are kept in the browser (`my-status.ts`), so "{organiser} accepted you. You're in." shows once, live or the next time you open the sheet. A refresh that fails keeps the game on the sheet and the sheet goes on asking. The cards show your latest place in the game without loading the list again; a list loaded later takes over from what the sheet saw (`listLoaded`).
- **Players:** tapping a player opens their profile on top as `?sheet=player:{userId}:{sportId}` (`PlayerSheet.tsx`, `GET /api/v1/players/{userId}`), and closing it uncovers the game. Tapping yourself closes the sheets and goes to Profile. A profile that could not be loaded is tried again the next time it opens. A friend added by name has no profile and no level or games.
- **A player's level (decisions D7 and D24):** the rows, the organiser's join requests and the profile show the player's 0 to 7 level in the game's sport, "Level 3.9" (`playerLevel()` in `detail.ts`), and "Unleveled" for a player without one. What a player set before the surveys (`levelId`) is not shown as their level. The profile has seven bars, as on Profile.
- **Group chat** opens the chat sheet on top (see Chat), and closing it comes back to the game.

## Organiser sheet

- **Where:** `src/features/game/OrganiserView.tsx` and `organiser.ts` (covered by `organiser.test.ts`). It is the game sheet for a game whose `myStatus` is `organiser` (screenshot `16-organiser`), so `?sheet=game:{gameId}` opens it from the Games tab, from Profile's Organised list and its Manage button, and after a reload. The hero says "Organised by you" and the fourth box is Players, "3 of 12".
- **Requests and players:** Accept, Decline and Remove are `POST /api/v1/games/{gameId}/members/{membershipId}/{action}`; the answer is the game sheet after the change, which goes on the sheet at once, with the prototype's toast ("Andrei is in", "Andrei gets a message", "Vlad removed"). Remove asks first. A request whose position filled up shows "No spot left" and no Accept; an accept that arrives too late says so and shows the request as it is now. Tapping a name opens the player's profile; your own row goes to Profile. A friend added by name has no profile.
- **New requests:** while the sheet of a game still to be played is open, it asks the API again every 5 seconds and when you come back to the page, as the game sheet does while you wait (`use-game-detail.ts`). An answer that was asked for before an accept, decline or remove is older than that change and is dropped.
- **Cancel game** asks first ("Cancel this game?"), calls `POST /api/v1/games/{gameId}/cancel`, closes the sheet and takes the game off your lists. A game that was cancelled or is over can only be read.
- **Share invite** opens the Share sheet on top. **Group chat** opens the chat. The label beside it says "Private" or "Open to everyone".
- **Edit game** opens the Organise form filled in from the game, as `?sheet=edit:{gameId}` (see Organise a game).
- **A late leaver in the split (COURTAL-211, decision D29 Q6):** a player who left after the late time is listed with "Left late" and a switch, off until the organiser turns it on for this game (`PUT /cost-split/late-leavers/{membershipId}`). The answer has everyone's new share. Included, they see their request on the game sheet like any player (`myLeftLate`). It is a request, never a charge (D9).

## Repeating games

COURTAL-92, decision D8. Each game of a series is a game of its own, with its own date, chat and link. The prototype has no screens for the series, so where things go was decided on the story.

- **Where:** `src/features/game/series.ts` (covered by `series.test.ts`) and `use-own-game.ts`.
- **Only the organiser's API says a game repeats.** `GET /api/v1/games/{gameId}` has `series` and `repeat`; the game sheet's answer, the open games and "my games" do not. So the organiser sheet also loads that, each time it is on top, and the labels below show to the organiser only.
- **Starting one:** Weekly or Biweekly in Organise's Repeat field, on a new game or on a one-off game in Edit game. The backend adds the next game 3 days before it.
- **Labels:** `repeatOf()` says how a game repeats while its series goes on, also when paused, and only if the game is on the series' own weekday and time: a game moved with "Only this game" is not "every Wednesday".
  - **Organiser sheet:** When reads "Every Wednesday, 19:00-20:30" or "Every other Wednesday, ...", as the prototype writes it.
  - **Your own game's card** on the Games tab: the tag says "Every Wed" where "Your game" goes, also in the list. "2 requests" wins when requests wait. The prototype writes "Every Wed" for both weekly and biweekly.
- **The series block:** under Players on the organiser sheet (`SeriesBlock` in `OrganiserView.tsx`): "Every Wednesday at 19:00", then the day of the game that is added next or "Paused", with Pause or Resume and End series. End series asks first. Each is `PUT /api/v1/series/{seriesId}` with the new status and the last day as it was. An ended series has no block, and the game shows its own date again.
- **Editing a game of a series:** Edit game starts with "Apply changes to": "Only this game" (chosen each time it opens) or "This and the next ones", sent as `?scope=this` or `?scope=following`. Repeat shows only with "This and the next ones", where Once ends the series; with "Only this game" the edit sends how the game repeats unchanged (`edit.ts`).
- **Confirming each time (D8):** the next game keeps last time's players, each with `myStatus: to_confirm`.
  - **The player:** the card's tag says "Confirm", Profile's list says "Not confirmed yet", and the game sheet's bottom says the spot is kept, with Leave and "Confirm your spot" (`POST /api/v1/games/{gameId}/my-spot/confirm`). Leaving is how you say no.
  - **The organiser:** a player who has not confirmed has ", not confirmed yet" after the position, from the roster's `confirmed`. While someone has not, the sheet asks for the roster again each time it refreshes.
- **Tests:** `e2e/series.spec.ts` plays the backend and keeps the series.

## Bug report

COURTAL-98, screenshot `20-bug`.

- **Where:** `src/features/bug/`. `BugReport.tsx` is in the tabs' layout, so the "Something not working?" pill is on every in-app screen, also above open sheets, and not on Welcome or the invite page.
- **The form** opens as `?sheet=bug` on top of whatever is open, and closing or sending it uncovers that again. It starts empty each time.
  - **Where** starts on the screen the pill was tapped on: the top sheet's area, or the tab's (`areaOf()` in `report.ts`, from the prototype's `BUGWHERE`). A request's results on Home count as Find a match.
  - **What happened?** is needed. Without it Send report is greyed out; a tap on it says "Tell us what happened first" and marks the field.
  - **Add a screenshot** is on at the start.
- **The screenshot:** a website cannot take one by itself, so `capture.ts` copies the page into an image with the `modern-screenshot` library and draws it as a JPEG, at most twice the screen's size.
  - **Before the form opens.** The page is copied when the pill is tapped, which takes about a third of a second, and the form opens after that. Drawing it goes on while the person fills the form in.
  - **Sheets on top.** Open sheets are modal dialogs, which only the browser draws above everything else. In the copy they are moved to the end of the page, in the order they opened, and a scrolled page is moved up by as much as it was scrolled.
  - **Loaded when idle.** The library (about 26 kB, 10 kB compressed) is fetched once the page is idle, not with the page, so the first tap does not wait for it.
  - **When it fails** (the page could not be copied within 2.5 seconds, or the browser cannot draw it), the form says so and offers "Choose an image": PNG, JPEG or WebP, 5 MB at most. With neither, the report goes without a picture.
  - **Why not html2canvas,** which the story names as an example: it draws the page itself instead of letting the browser do it, and drew our sheets in the wrong place, under the tab bar and without their buttons.
- **Sent with it** (`POST /api/v1/bug-reports`, a `multipart/form-data` form): the area, the text, how much it gets in the way, the screen (`/games?sheet=game`: the tab and the open sheets by name, never an id), the device, operating system and browser (`device.ts`, from the user agent and, in Chromium, the browser's own details) and the website's version (see `COURTAL_VERSION`). The image goes under a name of ours, so a chosen file's own name is never sent.
- **Tests:** `e2e/bug.spec.ts` reads each report in the page before it is sent, with the screenshot's type and size.

## The venue calendar (management)

- **Its own address (decision D31):** https://management.courtal.ro, and http://management.localhost:3000 locally, next to Courtal on http://localhost:3000. `src/proxy.ts` goes by the `Host` header (`src/lib/management-host.ts`):
  - an address starting with `management.` shows only the pages in `src/app/[lang]/management/`, without `/management` in the link: `/settings` there is `management/settings`;
  - every other address answers those pages with the not-found page;
  - a server in front of the website must pass the `Host` header on, and a cache there must keep the two addresses apart.
- **Signing in:** Courtal's own Welcome, Welcome back sheet and reset page, with the same code (`WelcomeScreen` with `management`): a darker map, and only email and password, because the team creates these accounts.
  - **Which pages need an account:** all of them but `/welcome`, `/reset-password` and `/gallery` (`needsAccountOn` in `src/lib/management-host.ts`). A new page is closed unless it is added there.
  - **Sessions are separate** from Courtal's, as cookies belong to one address.
  - **Links in emails** (an invitation, a forgotten password) open the calendar's `/reset-password`; the website asks for that with `site: management`.
- **The venue:** `VenueGate` loads it once, before any page shows. An account without one reads so and can sign out. With no courts yet, Bookings leads to Settings, to add the first one.
- **Pages:** Bookings (`/`) and Settings (`/settings`). Settings is empty until its story.
- **The day and the week (`src/features/management/calendar`):** the day has a column per court, the week a column per day of one court (`TimeGrid.tsx`). Both go from the first opening to the last closing, with the time now as a line.
  - **The address** keeps the date, the view and the court (`/?date=2026-12-18&view=week&court=<id>`), each left out when it is the usual one: today in `Europe/Bucharest`, the day, the first court. The arrows, "Azi" and the switches change it without a new step in the history. Changing between the day and the week keeps the date and the court.
  - **Where things go** is worked out in `day.ts`, which has its own tests: times in Bucharest, bookings past midnight, the hours to show, the closed parts and the empty spot under the mouse.
  - **Fresh bookings:** `useSchedule` in `schedule.ts` asks again every 30 seconds while the page is looked at, and as soon as it is looked at again, so WhatsApp bookings appear by themselves. A change made here shows at once; an answer from before it is dropped. When an answer does not come, what is shown stays and the page says so.
  - **Cards:** a booking or a blocked time opens its card (`cards.tsx`). A booking changed by someone else meanwhile is never overwritten: the card says so and the day loads again.
  - **The side panel (`BookingPanel.tsx`)** adds a booking from an empty spot or "Rezervare", changes one from "Modifică", and blocks a time with "Blocare" at the top. The calendar follows the date chosen in it and shows the time being chosen, in red when the court is taken then. A change sends only what changed, with the `version`.
  - **The search (`BookingSearch.tsx`, COURTAL-240)** finds a booking by a part of the name or the phone number, from two letters on, with `POST /management/bookings/search`: what is typed is in the body, never in an address. Up to 10 bookings show under the field, those to come first. Choosing one opens its day with its card, or in the week its court's week. The approved design has the field, not the results.
- **Look:** the approved design, `docs/venue-calendar/approved-design.pdf`. Its colours and shapes are in `src/features/management/ui/theme.module.css` and only apply inside the management pages, so Courtal's tokens and components stay as they are. Controls are 44 px high.
- **Parts (`src/features/management/ui`):** `Button`, `IconButton`, `TextField`, `ListField`, `ChoiceRow`, `SidePanel`, `SmallCard` and `Notice`.
  - **Panel and card** are not modal: the calendar next to them stays in use. X, Escape and a click outside close them, and that click still does what it was for (`use-dismiss.ts`).
  - **The message** stays 8 seconds, or as long as the mouse or the keyboard is on it, so "Renunță" can be reached.
- **Test page:** http://management.localhost:3000/gallery shows every part, in the same cases as Courtal's gallery. `e2e/management.spec.ts` and the `e2e/calendar*.spec.ts` files run at computer sizes; phones and tablets come with COURTAL-245.

## Design tokens and type

- **Tokens:** `src/styles/tokens.css` holds every colour, radius, shadow, glass and motion value from `kit/docs/02-design-system.md` as CSS variables (`--color-abyss`, `--radius-button`, `--shadow-card`, `--duration-sheet`...). Use the variables; never write a hex value or a radius in a component.
- **One-off colours:** the prototype's one-off colours are tokens too, named after the one place they belong (`--color-date-tile`, `--color-chevron`...). Use them only there.
- **Sun yellow:** it is for marketing only, so it is not a token.
- **Glass:** `.glass` (tab bar, header pills, menus) and `.glass-sheet` (sheets) apply the two glass materials.
- **Type:** `src/styles/type.css` has the text styles, from `.text-hero` to `.text-micro`. Sizes are in rem, so they follow the browser's text size.
- **Font:** Outfit, weights 400 to 700, through `next/font` in `src/app/[lang]/layout.tsx`. It is downloaded when the site is built and served by the website, so browsers never contact Google; the build itself needs internet access.
- **Reduce Motion:** with it on, the motion durations drop to 0.01ms and every animation and transition is cut to nothing.
- **Test page:** http://localhost:3000/gallery/tokens shows every token and text style. `src/styles/tokens.test.ts` checks the tokens against the design system document.

## Form controls

- **Where:** `src/components/controls`, imported from `@/components/controls`: `Button`, `RowButton`, `Chip`, `SegmentedControl`, `Switch` and `SwitchRow`, `CheckboxRow` in a `RowGroup`, `RadioGroup`, `DayButton`, `TimeTile`, `TextInput`, `TextArea` and `FormPart`.
- **Forms filled in one part at a time (COURTAL-130):** `FormPart` is one part of such a form: its label, one line under it when there is something to say, and its controls.
  - **Greyed out** (`locked`): the controls sit in a disabled `fieldset`, so a tap, the keyboard and a screen reader all find them unavailable, and the line says what to do first. The label and a control beside it stay usable.
  - **Missing** (`error`): a red frame, the line in the danger colour, `aria-invalid`, and the line as the part's description, so it never depends on colour. The frame takes no room, so nothing moves when it comes and goes.
  - **The order and the marks:** `useFormSteps()` in `src/lib/use-form-steps.ts`, with the logic in `src/lib/form-steps.ts`. A form gives it its parts in order and what each still needs; it says which parts are greyed out (every part after the first incomplete one), marks the incomplete parts when the form's button is pressed, moves the focus to the first, takes a mark off when its part is complete, and shows a message from the API on a part until that part changes.
  - **Nothing moves under a finger:** a line that comes or goes changes the height of the form. While a finger or the mouse is down the lines stay as they were, and change when it lifts, so a drag across the hours is not thrown off.
  - **The first missing part stays on screen:** it is scrolled to the middle, or to its top when it is taller than half the screen, such as the hour grid, so its label and its line show. If it grows in the next two seconds, as the venue part does when its map arrives, it is put back in place, unless the person has touched the page.
- **No built-in text:** every label comes from the caller, so the controls work in Romanian and English.
- **Tap targets:** every control is at least 44 x 44 px. Where the kit's shape is smaller (chips 38 px, segments 34 px, row buttons 36 px, the switch 32 px), the button around it is 44 px and a negative margin keeps the layout as in the prototype.
- **Segmented control with four options:** up to three options share the width equally, as in the prototype. With four or more, such as the four levels of decision D24, each segment is as wide as its label needs, so "Intermediate" is not broken in two on a 360 px phone. The gallery shows both.
- **Screen readers:** chips, day buttons, time tiles and toggling row buttons announce pressed or not; the segmented control is a radio group with arrow keys; the switch is a switch; checkbox and radio rows are native inputs.
- **Test page:** http://localhost:3000/gallery/controls shows each control next to the matching part of `kit/screenshots/`. Those parts are cut by `node scripts/crop-kit-references.mjs`.

## Sheets

- **Where:** `src/components/sheet`. Put a `<Sheet name="game" title=... closeLabel=...>` on the page, and open it with `openSheet("game:42")`. `closeSheet()` closes the top one.
- **In the URL:** open sheets are `sheet` parameters, top one last (`?sheet=game:42&sheet=player:7`). A reload keeps them open, a link opens them, and the back button closes the top one. Closing from the page goes back through the history entry the sheet added, or replaces the URL if the sheet came with the page.
- **Closing:** swipe down from the grabber (finger or mouse) or from the content once it is scrolled to the top, tap the backdrop, or press Escape. No back or close buttons on phones (kit rule).
- **Stacking:** a sheet opened from another covers it; closing it uncovers the first one, as it was.
- **Focus:** each sheet is a native modal `<dialog>`, named by its title. Focus moves in when it opens, stays inside, and goes back to what opened it when it closes.
- **Desktop (D1):** from 1024 px wide, `desktop="panel"` (the default) opens a 440 px side panel and `desktop="dialog"` a centred dialog, both with a close button.
- **Reduce Motion:** a 0.2 s fade instead of the slide.
- **Test page:** http://localhost:3000/gallery/sheets has a sheet, a sheet opened from it and a dialog.

## Chrome: toasts, confirm dialogs, tab bar and header pills

- **Where:** `src/components/chrome`. Every piece takes its text from the caller, in the page's language.
- **Toast:** mount `<Toaster />` once per page and call `showToast("Game link copied")`. It shows at the top for 1.8 s, a new one replaces the current one, and screen readers announce it.
- **Confirm dialog:** `<ConfirmDialog open title body cancelLabel confirmLabel onCancel onConfirm />`, before destructive actions. Focus starts on the neutral button, Escape is the neutral button, and a tap outside does nothing (as on iOS).
- **Tab bar:** `<TabBar items current label />`, with links to the four tabs. Leave room for it at the bottom of the page with `var(--tab-bar-clearance)`.
- **Header pills:** `CityPill`, `ChatButton` (with the unread badge) and `ProfileButton`, for the top of Home.
- **Corner slot:** `<CornerSlot>` holds the "Something not working?" pill (`BugReportPill`) in the top right corner. The pill opens the bug report (see Bug report).
- **Above sheets:** sheets are modal dialogs, which cover the page and make it unusable. So the toast and the corner slot are drawn inside the top open sheet (`useTopLayerHost()` in `top-layer.ts`), and the pill keeps working there.
- **Test page:** http://localhost:3000/gallery/chrome shows each piece next to the kit's screenshots.

## Cards and avatars

- **Where:** `src/components/cards`: `GameCard`, `VenueCard` and `Avatar`. Every text comes from the caller, in the page's language.
- **Game card:** the court image, title, venue, date tile, spot dots, level and a tag for the state: `join`, `pending`, `in`, or `organiser` for your own game with the number of join requests.
- **Venue card:** the court image with the booking badge ("Book online", "Online and phone", "Phone only"), the name and the sports.
- **One tap target:** each card is a single link (`href`) or button (`onClick`).
- **Its name is its own text,** so voice control finds a card by what you see. A game card's name starts with its `label`, such as "Football 6v6 at Făget Sport Arena, Wednesday 2 December, 20:30", then its spots, level and tag.
- **Avatar:** the first letter of a name, 32, 36 or 68 px. Fresh for other players, Abyss with a green letter for you, green for the organiser. Next to a written name it is hidden from screen readers; on its own, give it a `label`.
- **Photos (COURTAL-206):** `Avatar` takes a `photo`, the `avatarUrl` the API sends only to those who may see it (decision D29, Q3): the players of a game, the requests waiting for its organiser, and the player sheet. The initial stays under it, for when there is none or it does not load. It is a plain `<img>`: the address needs the person's session, so Next's image server must not fetch or keep it.
- **Images:** one court image per sport, copied from `kit/assets/images/`. They are placeholders until real venue photos arrive.
- **Test page:** http://localhost:3000/gallery/cards shows each card and avatar next to the kit's screenshots.

## Profile tab

- **Where:** `src/features/profile/`, shown by `src/app/[lang]/(app)/profile/page.tsx`. Its sheets are mounted in the app layout through `ProfileSheets.tsx`.
- **Data:** `GET /api/v1/me` (name, city, sports and levels), `/me/stats`, `/me/badges`, `/me/history` and `/me/games?role=joined` or `organised`. Each part shows as soon as it arrives; a part that cannot be loaded says so and the rest still shows. If `/me` itself cannot be loaded, or you are signed out, the page says so instead of showing empty sections.
- **Top:** your initial, name and city, and Games played, Organised and New players. The pencil opens the Your name sheet (`?sheet=profile-name`), which saves with `PATCH /api/v1/me` (decision D3).
- **Photo (COURTAL-206):** a tap on your avatar opens `?sheet=profile-photo`, to add, change or remove your photo (`PUT` and `DELETE /api/v1/me/photo`, `photo.ts`). JPEG and PNG only; one over 5 MB is made smaller in the browser first, and a file's own name is never sent.
- **Level:** every sport on your profile or in your stats, in the seed's order, with the games played. A sport whose level survey you took shows that level and its band's name, "3.4 Intermediate", on seven bars, one per whole level (decision D24). The others show "Unleveled" on seven empty bars, whatever was set before the surveys (decision D7). A tap opens the sport's level sheet (see Level survey). Add a sport (`?sheet=profile-sport`) lists the sports not shown yet, saves with `PUT /api/v1/me/sports` and opens the new sport's survey in its place.
- **Preferred position (COURTAL-195):** one row for each of those sports that has positions in the seed (football, volleyball, padel, basketball), with your position or "No preference". A tap opens `?sheet=profile-position:{sportId}`. The API replaces the whole list of sports, and a position that differs from the saved one counts as chosen by hand, so `changeSports()` reads `GET /api/v1/me` first and changes that list: a position a survey answer set is never sent back as `null`. After a survey, `refreshPositions()` shows the position its answers set. The kit has no design for this part.
- **Badges:** the six from the backend, earned ones with their date in Cluj's time, the others with a bar and "4 of 5".
- **Your games:** Joined shows "Waiting for {organiser}" with Cancel, or "Confirmed" with Leave, which asks first. Both use `DELETE /api/v1/games/{gameId}/my-spot`, so Cancel first reads the game (`/detail`): if the request was accepted in the meantime it asks as Leave does, instead of leaving without a question. A row goes as soon as you are out, only the joined list loads again, and the rest of the page stays. When there is nothing left to cancel or leave (404 or 409), the row goes with a message. Organised shows the requests waiting, with Manage. Opening a game opens its sheet: the game sheet for a game you joined, the organiser sheet for your own, which Manage opens too. The Organised list loads again when a game changes on the organiser sheet.
- **History:** past games from `/me/history`; Organised keeps the ones you organised and shows whether they were full.
- **Account (COURTAL-201):** the first row of the settings opens `?sheet=account` (`src/features/account/`), with the email, the password and how you sign in (`Me.signInMethods`).
  - **The email** changes with a link sent to the new address (`POST /api/v1/me/email`). Until it is opened the account keeps its old email; the link opens `/confirm-email`, as the one sent after signing up.
  - **The password** changes with the current one (`PUT /api/v1/me/password`), or is set for an account that only signs in with Google. The answer is a new session for this browser; every other device is signed out.
- **Settings:** Notifications opens the notification settings (see below). Delete account asks first, then calls `DELETE /api/v1/me?confirm=true`; Sign out calls `POST /api/v1/auth/sign-out`. Both then forget the session in the browser and load Welcome afresh.
- **Helpers:** `profile.ts` turns the API's answers into what each row shows, with unit tests in `profile.test.ts`; `profile-data.ts` loads and saves, with unit tests in `profile-data.test.ts`. The end-to-end tests are `e2e/profile.spec.ts`, with their data in `e2e/profile-fixtures.ts`.

## Level survey

- **Where:** `src/features/level/` (COURTAL-128, decision D24): `LevelSheet.tsx`, opened as `?sheet=level:{sportId}` from Profile's Level card and after adding a sport. Trust and adjusting levels from games are not built (COURTAL-126).
- **The survey:** `GET /api/v1/level-surveys/{sportId}` gives the questions in your language. The sheet starts with a short introduction, then shows one question per screen with "Question 3 of 8" and a progress bar. Next waits for an answer; Back goes to the question before, keeping what you answered. The last question's button is "See your level", which sends every answer with `POST /api/v1/me/levels/{sportId}/survey`. Closing the sheet drops the answers: it starts again each time it opens.
- **Your level:** the number, its band's name and description, as the API gives them, and a slider that moves the level by up to 0.5, less where the scale ends. The number follows the slider at once; the level is saved with `PATCH /api/v1/me/levels/{sportId}` a moment after the slider rests, or when you tap Done or close the sheet, and the band follows once it is saved. If saving fails, the slider goes back. "Take the survey again" starts from the first question; the new result replaces the old one.
- **A sport whose survey you took** opens at your level. `GET /api/v1/me/levels` is loaded once per account and shared with Profile (`level-data.ts`), so a new or moved level shows on the Level card at once.
- **Elsewhere:** a game still has one of the named levels (Beginner, Intermediate, Advanced, and Elite once the seed has it), which stands for a range of the scale. Players show their 0 to 7 level or "Unleveled" (see Game sheet and Find a match). What else other players see of a level and how the old levels convert are open in D24.
- **Helpers:** `level.ts` (the slider's range, the level as text, the bars), with unit tests in `level.test.ts`. The end-to-end tests are `e2e/level.spec.ts`; `e2e/level-fixtures.ts` plays the backend with the team's first survey (a frozen copy, `e2e/level-survey-v1.json`, so rewriting a sport does not change the tests) and a small football survey in the new shape (COURTAL-181) for follow-ups and context questions.

## Push and notification settings

- **Where:** `src/features/notifications/` (COURTAL-80). The service worker's script is `service-worker.ts`, served at `/sw.js` by `src/app/sw.js/route.ts`.
- **The service worker** only handles push: it shows each `PushMessage` from the backend with its `text`, and its `tag` so an update of a grouped notification replaces the earlier one. A tap opens the chat for a chat message and the game's sheet for anything else about a game: in a Courtal tab that is already open (`PushLinks.tsx` hears the message and opens the sheet on top of the page), or else in a new one at `/?sheet=game:{gameId}`. A push without a game opens the address the backend sent. It caches nothing and has no `fetch` handler, so the website works the same with or without it. It is registered only when someone turns push on.
- **Turning push on** (`push.ts`): the browser asks its own question, the service worker is registered, the browser signs up with the server's public key from `GET /api/v1/me/notification-settings`, and the sign-up goes to `POST /api/v1/me/push-subscriptions`. Turning it off, and signing out, calls `DELETE /api/v1/me/push-subscriptions?endpoint=...` and ends the browser's sign-up. When the app opens, a sign-up the browser already has is sent again, so the backend follows a changed address or another account in the same browser.
- **Asking at a useful moment** (`PushAsk.tsx`): "Get told when people ask to join?" in the Share sheet right after you create a game, and "Get told when you are accepted?" in the game sheet right after you ask to join. Never on a visit. The card shows only when a tap can turn push on: not when it is on, blocked or impossible in this browser, and not after "Not now" or after you turned push off yourself (remembered in the browser).
- **The list (COURTAL-198, decision D29 Q4):** the bell on Home, next to the chat button, opens `?sheet=notification-list` (`NotificationListSheet.tsx`) and counts what is unread. The latest comes first, 20 at a time with Show more. Opening the list marks everything read (`POST /api/v1/me/notifications/read`); the rows keep their green dot until it closes. A tap opens the sheet a push opens (`sheetOf()` in `list.ts`, as `sheetFor()` in the service worker). `list-store.ts` loads them on Home, when the page comes back into view and when the last sheet closes; nothing arrives live. The kit has no design for it.
- **Settings** (`NotificationsSheet.tsx`, `?sheet=notifications`, opened from Profile): push on this device, then each kind of notification by push and by email, saved one switch at a time with `PATCH /api/v1/me/notification-settings`. In the place of the switch it says what is wrong when the browser blocks notifications (with how to allow them), when the browser cannot do push, or when the server sends none (`pushPublicKey` is null). The list shows the kinds the website has today (`SHOWN_TYPES`); matches, payments and repeating games join it with their features.
- **iPhone:** web push only works there once the site is on the Home Screen. In a browser tab the settings show how to add it instead of a switch, and the question after creating or joining a game stays away. `src/app/manifest.ts` and `src/app/apple-icon.png` make the Home Screen version open on its own, which is what gives it push.
- **Icons:** `node scripts/generate-icons.mjs` makes the PNGs in `src/features/notifications/icons/` and `src/app/apple-icon.png` from `src/app/icon.svg`. Run it again when the icon changes.
- **Nothing in `public/`:** the production image only has the build (`.next`), so the service worker and the icons are part of it: a route and imported images.
- **Tests:** unit tests next to the code, with `service-worker.test.ts` running the service worker's script against a stand-in for the browser. The end-to-end tests are `e2e/notifications.spec.ts`, plus the question's tests in `organise.spec.ts` and `game-sheet.spec.ts`; `e2e/push-fixtures.ts` stands in for the browser's push, which no test browser can sign up for. A real push, from a join request to the notification on a phone, is tried on staging.

## End-to-end tests

Playwright runs every test at each size in `AGENTS.md` section 7, plus one run at 200% text zoom:

| Project | Size (screen, then viewport under the browser's bars) | Engine |
|---|---|---|
| `android-small` | 360 x 800, viewport 360 x 724 | Chromium |
| `iphone-small` | 375 x 667, viewport 375 x 548 | WebKit |
| `iphone-kit-size` | 390 x 844, viewport 390 x 664 (iPhone 13) | WebKit |
| `android-large` | 412 x 915, viewport 412 x 839 (Pixel 7) | Chromium |
| `iphone-large` | 430 x 932, viewport 430 x 739 (iPhone 15 Plus) | WebKit |
| `desktop` | 1440 x 900 | Chromium |
| `text-zoom-200` | Pixel 7 at 200% text size | Chromium |
| `kit` | exactly 390 x 844 at 2x, the size of `kit/screenshots/` | WebKit |

- Import `test` and `expect` from `e2e/fixtures.ts`, not from `@playwright/test`, so the text zoom applies and the test starts signed in.
- Call `expectLayoutOk(page)` from `e2e/layout.ts` on every screen. It fails if the page scrolls sideways, if a control stays hidden under a fixed bar, or if a tap target is smaller than 44 px.
- **No test reaches Google.** `e2e/fixtures.ts` gives every page a stand-in for Google's sign-in script and for its map script (`e2e/google.ts`). The map stand-in draws each pin as a button and keeps what the website asked of the map in `window.__maps`.
- **The venue map needs a key in the build.** `playwright.config.ts` gives its own build a made-up `NEXT_PUBLIC_GOOGLE_MAPS_KEY`. A build without it has no map, and `e2e/venue-map.spec.ts` skips: that is the case in CI until `.github/workflows/web.yml` gives its build the same made-up key.
- **What's happening is empty by default.** `e2e/fixtures.ts` answers the two feed lists with nothing, so the mock server's examples do not add an achievement and a second row of games to every test that opens Home. `e2e/feed.spec.ts` answers them itself.
- **Venues in Organise:** `e2e/venues-fixtures.ts` stands in for `GET /api/v1/venues`, searching as the API does, because the mock server always answers with its one example venue.
- Screen comparisons with the kit go in `*.kit.spec.ts` files. They run only in the `kit` project.
- **Every night** GitHub runs `e2e:real` and every test at every size (`.github/workflows/nightly.yml`). Start it by hand before a release: Actions, Nightly, Run workflow.
- To test against a running backend instead of the mock: `E2E_API_URL=http://localhost:8080 npm run e2e`.
