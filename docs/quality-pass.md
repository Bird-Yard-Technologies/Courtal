# Quality pass on the website

The checks before the public beta (COURTAL-105). This file records the performance budget, what each check found and what was done about it.

The automated part was done on 18 December 2026, by the website agent in David Biris's session, against a production build of `main` and the Prism mock server. **The real-phone check is still to do** (see [Real phones](#real-phones)); until then this story is not done.

## Performance budget

Lighthouse 13.9 on a phone over slow mobile data (its default: 4x slower CPU, about 1.6 Mbps, 150 ms round trips). The median of three runs must stay within the budget:

| Page | Performance score | Largest paint | Blocking time | Layout shift | Total download | Scripts |
|---|---|---|---|---|---|---|
| Invite page | at least 90 | at most 2.5 s | at most 300 ms | at most 0.1 | at most 350 KiB | at most 220 KiB |
| Welcome | at least 90 | at most 2.5 s | at most 300 ms | at most 0.1 | at most 400 KiB | at most 220 KiB |
| Home and Games | at least 85 | at most 2.5 s | at most 500 ms | at most 0.1 | at most 550 KiB | at most 350 KiB |

Welcome and Home have 50 KiB more since COURTAL-259: the map behind them, our own drawing of the player's city (about 55 to 130 KiB compressed, Cluj-Napoca 76 KiB), which loads after the page.

The invite page has the strictest budget: people open it from a chat, often on mobile data, before they have an account.

**Run it** against a production build:

```
npm run build && npm run start          # in web/, against the mock server or a backend
npm run lighthouse                      # in web/; or: npm run lighthouse -- http://localhost:3121 --runs=1
```

`web/scripts/lighthouse.mjs` exits with 1 when a page is over budget. It is not in CI: Lighthouse on GitHub's shared runners varies too much from run to run to fail a pull request on.

### Results

| Page | Performance | First paint | Largest paint | Blocking time | Layout shift | Total download | Scripts | Requests |
|---|---|---|---|---|---|---|---|---|
| Invite (`/g/<code>`) | 99 | 1.2 s | 1.3 s | 106 ms | 0 | 303 KiB | 190 KiB | 17 |
| Welcome | 100 | 1.2 s | 1.2 s | 42 ms | 0 | 284 KiB | 192 KiB | 17 |
| Home | 97 | 1.4 s | 1.4 s | 116 ms | 0.021 | 430 KiB | 301 KiB | 53 |
| Games | 91 | 1.2 s | 1.2 s | 322 ms | 0.074 | 413 KiB | 301 KiB | 44 |

Every page is within the budget. Accessibility scored 100 on all four.

What Lighthouse flagged, and why it stays:

- **No meta description on Home, Games and Welcome.** Home and Games need an account, so search engines never see them. Welcome is the public front page and should have one; it needs a text from the team (logged below).
- **No meta description on the invite page.** It has one. Next.js 16 streams page metadata into the body for browsers, and Lighthouse looks only in the head. Link previews (WhatsApp, Facebook) get it in the head, which is what matters for an invite; the invite pages are also kept out of search engines.
- **Errors in the console on Home.** The chat's live connection (`/ws`) does not exist on the mock server. It does in production.

## Accessibility

| Check | How it is covered | Result |
|---|---|---|
| Labels on icon buttons | axe in 43 of the browser test files, on every screen and sheet; Lighthouse | No violation |
| 44 px tap targets | `expectLayoutOk` (`web/e2e/layout.ts`) on every screen and sheet | No violation |
| Keyboard | Keyboard tests (Tab, arrows, Escape, focus returning to the control that opened it) on 40 of the test files; this pass added them for the four screens that had none | Pass |
| Reading order in sheets | Sheets are modal dialogs: focus moves in and stays, the content reads in DOM order. To hear it, see [Real phones](#real-phones) | Pass in tests; VoiceOver and TalkBack to do |
| Colour contrast | axe, including the glass chrome on its own (`shell.spec.ts`) | No violation |
| Reduce Motion | One rule in `web/src/styles/tokens.css` stops every CSS animation and transition; the scripted movements check it too | Pass |
| Text zoom to 200% | The `text-zoom-200` Playwright project | See [Every size](#every-size) |

## Copy

Every text in `web/src/i18n/en.json` and `ro.json`, the code and the seed was checked for the middle dot, the em and en dash, the exclamation mark and title case. None was found; "Open in Google Maps" keeps the product's name. `web/src/i18n/messages.test.ts` already fails on any of them in either language.

## Every size

Since 11 December, CI runs the browser tests at one size only (Large Android, Chromium), to keep pull requests fast. For this pass the whole suite ran at the other five sizes in AGENTS.md section 7 and at 200% text zoom, against a production build and the mock server, with one retry:

| Size | Engine | Passed | Flaky (passed on retry) | Failed | Skipped |
|---|---|---|---|---|---|
| Small Android, 360 x 800 | Chromium | 577 | 2 | 0 | 39 |
| Small iPhone, 375 x 667 | WebKit | 581 | 0 | 0 | 37 |
| Kit iPhone, 390 x 844 | WebKit | 611 | 2 | 2 | 7 |
| Large iPhone, 430 x 932 | WebKit | 575 | 3 | 3 | 41 |
| Desktop, 1440 x 900 | Chromium | 615 | 1 | 0 | 6 |
| 200% text, Pixel 7 | Chromium | 611 | 2 | 0 | 9 |

Skipped tests are the ones written for other sizes, such as the desktop dialogs or touch dragging.

The machine ran at full load for the whole run (six browsers at once). Every test that failed passed three times in a row when run again on an idle machine, at the size where it failed, and every flaky one passed on its retry:

- the bug report, "sends what you wrote with a screenshot" (failed at the two larger iPhones, flaky at three other sizes): see the findings below;
- the others, once or twice each (the level survey, the Organise sheet's layout check, the calendar's undo message, the app shell's accessibility check, signing up from an invite and a few more): the page was still settling when the test looked, or a message that closes itself had closed while the accessibility scan ran.

**Keyboard tests added in this pass**, for the screens that had none: the Account sheet, the Photo sheet, the language choice and joining from the invite page. They pass at every size.

## Compared with the kit

16 of the 20 screens in `kit/screenshots/` were captured at the screenshots' size (390 x 844 at 2x, WebKit) and put next to them. The other four (Find a match per day, Searching, Results and the Organiser sheet) are reached through several steps and are covered by their own tests.

Layout, order, wording and spacing match. The differences are all deliberate:

- **Continue with Apple is gone** from Create account (COURTAL-54).
- **The bell** sits next to the chat button on Home (decision D29, COURTAL-198).
- **Dates** follow today, not the prototype's fixed week of 1 to 7 December.
- **Added by later stories:** the level survey card on Find a match, Your groups on Games, Add to calendar and Notes for players on the game sheet, the address on the venue sheet, Preferred position and Add a sport on Profile, the photo button and Change place on Profile, the OpenStreetMap credit on Courts.
- **The bug report** says "Your device, browser and app version" rather than the prototype's "Your phone model, iOS version", which suits a website.
- **The invite** is a page, not a sheet, so a link from a chat opens straight on it.

The names, numbers and the "already happened" invite come from the mock server's sample data.

**Glass in the tests:** Playwright's WebKit on Windows does not draw `backdrop-filter`, so in those captures the sheets, menus and tab bar look see-through, with the content behind them sharp. The same screens in Chromium have the blur, as in the kit, and every rule has its `-webkit-` prefix for Safari before 18. The blur on Safari is checked on a real iPhone.

## Not done here, for the team

Logged on COURTAL-105, for the team to decide or turn into stories:

1. **A description for Welcome.** The public front page has no meta description, which search results show under the name. It needs a text in Romanian and English from the team.
2. **A script policy with a nonce** (from COURTAL-103). Caddy sends a baseline Content-Security-Policy. A `script-src` with a per-request nonce would also block injected scripts, but Next.js can only add the nonce to pages it renders for each request, so every page would lose its pre-built part. That is a trade of speed for safety for the team to decide.
3. **A smaller website image** (from COURTAL-99). `output: "standalone"` would take the image from about 760 MB to about 200 MB, but the Dockerfile must switch to the standalone server in the same change, which is agent A's.
4. **The bug report's screenshot on a slow phone.** Copying the page waits at most a second for each image and font. On a fully loaded machine the copy sometimes failed and the report went without a screenshot, as designed. Worth trying on a slow Android phone; if it happens there, the wait could be longer.
5. **The other sizes in CI.** Only Large Android runs on each pull request. A run at every size once a night, or before each release, would catch what this pass had to look for by hand. It costs GitHub Actions minutes, so it is the team's call.

## Real phones

Playwright only simulates phones. Still to do by a person, before the public beta:

- an iPhone with Safari: a recent model and a small one (iPhone SE or another 375 px wide model);
- an Android phone with Chrome: a mid-range 360 px wide model and a large one;
- desktop Chrome, Safari and Firefox.

On each phone: the keyboard on forms and in chat, scrolling inside sheets, the address bar hiding and showing, the notch and the home indicator, VoiceOver or TalkBack reading a sheet, and the glass blur on sheets, menus and the tab bar. A device cloud can stand in for phones the team does not have. Record here which phones and browsers were used.
