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

Reference data is loaded from `kit/data/seed.json` in COURTAL-40 (E0-S10).
