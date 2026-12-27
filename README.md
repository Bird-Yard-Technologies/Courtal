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

You need Docker and Java 21. Node comes with the website (COURTAL-37).

1. **Start the services** (PostgreSQL 16, S3-compatible storage, Mailpit):
   ```
   docker compose -f infra/docker-compose.yml up -d
   ```
   - The defaults work as they are. To change them, copy `.env.example` to `infra/.env`.
   - Data survives restarts. `docker compose -f infra/docker-compose.yml down -v` wipes it.
2. **Run the backend** on http://localhost:8080:
   ```
   cd backend
   ./gradlew bootRun
   ```
   - `http://localhost:8080/actuator/health` shows the database, mail and storage as UP.
   - To check email, run `./gradlew bootRun --args='--courtal.dev.test-email=you@example.com'` and open Mailpit.
   - `./gradlew build` runs every test. Docker must be running.
3. **Mock API (optional):** to work on the website without the backend, run `npm install` once in `api/`, then `npm run mock`. It answers every endpoint on http://localhost:4010 with the examples from `api/openapi.yaml`.
4. **Run the website:** instructions arrive with COURTAL-37.

| Service | Address | Login |
|---|---|---|
| Backend | http://localhost:8080 | |
| Mock API (Prism) | http://localhost:4010 | |
| PostgreSQL | `localhost:5432`, database `courtal` | `courtal` / `courtal` |
| S3 storage (RustFS) | http://localhost:9000, bucket `courtal-local` | `courtal` / `courtal-local-secret` |
| S3 web console | http://localhost:9001 | same as above |
| Mailpit (caught emails) | http://localhost:8025 | |

**The whole product with made-up people,** including the venue calendar and a pretend WhatsApp, starts with one command: see [`infra/test-copy/README.md`](infra/test-copy/README.md).

## How work is tracked

- **Jira:** all work is in the `COURTAL` project, board 34, ranked in build order.
- **Branches and pull requests** start with the Jira key, for example `COURTAL-34-spring-boot-skeleton`, so they show up on the issue.
- **Commits** start with the key too.
- **Rules:** see `AGENTS.md` sections 5 and 7.
