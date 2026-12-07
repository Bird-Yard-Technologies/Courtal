# Courtal

Courtal helps people in Cluj-Napoca find players for a game, organise a game with friends and find a court.

One backend serves three frontends:
1. **The website**, for phones and desktops. Built first.
2. **The Android app**, once the website is hosted.
3. **The iOS app**, at the same stage.

## Repository layout

| Path | What it holds |
|---|---|
| `api/` | The API contract (`openapi.yaml`) that the backend and every client are generated from |
| `backend/` | Spring Boot backend (Java 21, PostgreSQL) |
| `web/` | Next.js website |
| `infra/` | Local services and deployment files |
| `kit/` | The build kit: approved prototype, screenshots, brand, research and seed data |
| `docs/` | Implementation plan, decisions log and the Jira backlog source |
| `AGENTS.md` | Rules for coding agents and contributors (`CLAUDE.md` points to it) |

New here? Open `kit/prototype/courtal-prototype.html` in a browser and click through it, then read `AGENTS.md` and `docs/implementation-plan.md`.

## Running it locally

Not available yet. Local services arrive in COURTAL-35, the backend in COURTAL-34 and the website in COURTAL-37. Each of those stories adds its instructions here.

## How work is tracked

- **Jira:** all work is in the `COURTAL` project, board 34, ranked in build order.
- **Branches and pull requests** start with the Jira key, for example `COURTAL-34-spring-boot-skeleton`, so they show up on the issue.
- **Commits** start with the key too.
- **Rules:** see `AGENTS.md` sections 5 and 7.
