# backend

The Spring Boot backend (Spring Boot 4, Java 21, Gradle with the Kotlin DSL, PostgreSQL, Flyway). One backend serves the website and, later, the Android and iOS apps.

**Owner:** agent A (backend).

## Commands

Run them from this folder. Docker must be running, because the tests start PostgreSQL with Testcontainers.

| Command | What it does |
|---|---|
| `./gradlew build` | Checks formatting, compiles, runs every test and builds the jar |
| `./gradlew test` | Runs the tests only |
| `./gradlew spotlessApply` | Formats the code (Palantir Java Format). The build fails on unformatted code |
| `./gradlew bootRun` | Starts the app on port 8080 with the `local` profile |

## Profiles

| Profile | Used for | Database |
|---|---|---|
| `local` (default) | Development | `localhost:5432/courtal`, user and password `courtal`. Override with `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` |
| `test` | Tests | PostgreSQL 16 in a container, started by Testcontainers. No H2, ever |
| `prod` | Staging and production | Only from environment variables, with no defaults |

## Conventions

- **Package root:** `app.courtal`. Code shared by all features lives in `app.courtal.common`.
- **Migrations:** `src/main/resources/db/migration`, named `V<n>__<what>.sql`. A merged migration is never edited; add a new one.
- **Errors:** every error is problem+json (RFC 9457), built by `common/error/ProblemHandler`:
  - `type` is a `https://courtal.app/problems/...` URI;
  - `title`, `status` and `detail` are always present;
  - validation problems add `errors`, a list of `{field, message}`.
- **Health:** `GET /actuator/health`.
- **Integration tests:** extend `IntegrationTest`. It starts the whole app on a random port against PostgreSQL 16.

## Reference data

Sports, formats, positions, levels, cities, venues and badges come from `kit/data/seed.json`, the build kit's single source.
- **Packaging:** the build copies the file into the jar (`seed/seed.json`).
- **Loading:** `reference/ReferenceDataLoader` loads it into the tables from migration `V2` every time the backend starts.
  - It inserts new rows and updates a row only when a value changed. A second start logs "Reference data is up to date".
  - Rows removed from the seed stay in the database, because games may point at them. The loader logs a warning instead.
  - Sample data (`SAMPLE_*` keys) is never loaded.
- **Ids:** the seed's own ids (`football`, `6v6`, `int`, `cluj`) are the primary keys. A format is identified by sport and format id together, because `6v6` and `doubles` exist in two sports.
- **Changing the data:** change `seed.json` (with the team's approval, see `AGENTS.md` section 2) and restart. Never edit these tables by hand.

## Sign-in and security

Code in `auth/`. The rules for clients are in `api/CONVENTIONS.md`.

- **Access tokens:** JWTs signed with HS256 using `AUTH_JWT_SECRET` (base64, at least 32 bytes), valid 15 minutes. The subject is the user id; `CurrentUser.id()` reads it in a controller.
- **Refresh tokens:** random values, stored only as SHA-256 hashes (`refresh_tokens`), valid 30 days.
  - Every use rotates the token.
  - Using an old one again revokes its whole family, because only a thief would have it.
- **How tokens travel:**
  - **Website:** httpOnly cookies, `courtal_session` and `courtal_refresh`. The refresh cookie is only sent to `/api/v1/auth`.
  - **Apps:** `Courtal-Session: body` and `Authorization: Bearer`.
- **CSRF:** cookie requests that change data under `/api/` must send `X-XSRF-TOKEN`, the value of the `XSRF-TOKEN` cookie set by `GET /api/v1/auth/csrf`. Bearer and `Courtal-Session: body` requests carry no cookies and need none.
- **Passwords:** Argon2id. At least 10 characters, and refused if common (`resources/auth/common-passwords.txt`), a sequence, or containing the email's name part.
- **Rate limits:** in memory, per backend instance. Sign-in allows 10 tries per 5 minutes per IP and per email; sign-up allows 5 per IP. Change them with `courtal.auth.*`.
- **Google:** `POST /api/v1/auth/google` checks the ID token's signature against Google's published keys, its expiry, its issuer, and its audience, which must be one of `GOOGLE_CLIENT_IDS`. With no client ids configured, it answers 501.
  - A Google user already linked signs in to their account.
  - Otherwise the account with the same *verified* email gets Google linked.
  - Otherwise a new account is named after the Google profile.
- **Password reset:** `POST /api/v1/auth/password-reset` always answers 202. Email-and-password accounts get an email in their language.
  - The email links to `COURTAL_WEB_URL/reset-password?token=...`. The token is stored hashed, works once, and expires after 1 hour.
  - Confirming sets the new password, closes every other open link, and signs out every session.
- **Access rules:** `/api/**` needs a signed-in user except `/api/v1/auth/**` and `/api/v1/version`. A 401 or 403 is problem+json.

