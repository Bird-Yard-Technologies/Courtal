# api

The API contract, `openapi.yaml`. It is the single source of truth for every endpoint:
- the backend generates its interfaces from it;
- the website, and later the mobile apps, generate their clients from it.

The rules every endpoint follows are in `CONVENTIONS.md`.

`venue-calendar/` holds a second, separate contract: the API the venue calendar at `management.courtal.ro` offers to Courtal's WhatsApp booking bot, with a guide for building it (`venue-calendar/README.md`). Decision D31 replaced it: the calendar is part of this app, and its calls are in `openapi.yaml` under `/api/v1/management`. The folder goes away with COURTAL-251.

**Owner:** agent A (backend). Agent B never edits this folder. To ask for a change, comment on the Jira story.

## Commands

Run `npm install` in this folder once. Then:

| Command | What it does |
|---|---|
| `npm run mock` | Starts a Prism mock server on http://localhost:4010 that answers every endpoint with the examples from the contract |
| `npm run mock:dynamic` | The same, with generated data instead of the examples |
| `npm run mock:calendar` | Starts a Prism mock of the venue calendar's API on http://localhost:4020 |
| `npm run lint` | Checks that both contracts are valid OpenAPI 3.1 |

The backend generates its code during `./gradlew build` in `backend/`. The generated `*Api` interfaces and `*Dto` models land in `backend/build/generated/openapi` and are never committed.
