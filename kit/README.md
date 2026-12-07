# Courtal build kit

Everything a developer or a coding agent needs to build Courtal from the clickable prototype.

Courtal is a mobile app for Cluj-Napoca that helps people find players for a game, organise a game with friends and find a court. Tennis leads. Football, volleyball, padel and basketball are also supported.

## Start here

1. Open `prototype/courtal-prototype.html` in a browser (Chrome or Safari) and click through it. Everything is clickable.
2. Read `AGENTS.md`. If you use a coding agent (Claude Code, Cursor, Codex and so on), point it at this file first.
3. Read `docs/01-product-spec.md`, then `docs/02-design-system.md` and `docs/03-data-model.md`.
4. Settle the open questions in `docs/04-open-decisions.md` before writing production code.

## What is inside

| Folder | What it holds |
|---|---|
| `AGENTS.md`, `CLAUDE.md` | Instructions for a coding agent: rules, build order, how to use the prototype (same text, two names, so Claude Code and other agents pick it up) |
| `docs/01-product-spec.md` | Every screen, flow and rule in the prototype |
| `docs/02-design-system.md` | Colours, type, radii, shadows, components and copy rules |
| `docs/03-data-model.md` | Entities, fields and states the app needs |
| `docs/04-open-decisions.md` | What is not decided yet (stack, payments, chat, booking and more) |
| `docs/research/` | Research so far: venue interviews, the player survey, the volleyball organiser interview |
| `prototype/courtal-prototype.html` | The working prototype in one file. Works offline |
| `prototype/design-source/` | Source of the prototype from the Claude design canvas (`Main.dc.html` holds all screens and logic) |
| `screenshots/` | One PNG per screen, at iPhone size (390 x 844, 2x) |
| `assets/brand/` | Brand book PDF, logo symbol and wordmark as SVG |
| `assets/images/` | Court images per sport and the stylised Cluj map (dark and light) |
| `data/seed.json` | Sports, formats, positions, venues, levels, cities, weekdays, invite templates, badges and sample data from the prototype (see `data/README.md`) |

## Jump to a screen in the prototype

Add a hash to the file URL, for example `courtal-prototype.html#organise`.

`welcome`, `signup`, `home`, `sportmenu`, `find`, `findperday`, `searching`, `results`, `organise`, `share`, `invite`, `courts`, `venue`, `games`, `gamedetail`, `organiser`, `chat`, `chats`, `profile`, `bug`

Reload the page after changing the hash.

## Important

The prototype is a design reference, not production code. Data is fake, nothing is saved, and some actions (accepting a join request, sending payment requests) are simulated with a timer or a toast. Rebuild it properly in the chosen stack. Do not ship the prototype HTML.
