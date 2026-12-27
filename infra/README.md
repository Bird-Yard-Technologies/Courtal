# infra

Local services, Dockerfiles and deployment files.

**Owner:** agent A (backend).

## Local services

`docker-compose.yml` runs everything the backend needs on a developer machine. Start it from the repository root:

```
docker compose -f infra/docker-compose.yml up -d
```

| Service | Image | Ports | What it is for |
|---|---|---|---|
| `postgres` | `postgres:16-alpine` | 5432 | The database. Data is kept in the `postgres-data` volume |
| `s3` | `rustfs/rustfs` | 9000 (S3 API), 9001 (console) | S3-compatible storage for bug report screenshots and venue photos. Data is kept in the `s3-data` volume |
| `s3-init` | `amazon/aws-cli` | none | Creates the bucket, then exits |
| `mailpit` | `axllent/mailpit` | 1025 (SMTP), 8025 (web page) | Catches every email the backend sends |

- **Why RustFS:** the plan said MinIO, but MinIO no longer publishes community Docker images. RustFS speaks the same S3 API. The backend uses the plain AWS S3 SDK, so any S3-compatible store works, including the one used in production (decision D14).
- **Settings:** every setting has a local default. To change them, copy `../.env.example` to `infra/.env`.

## Production

`docker-compose.prod.yml` runs the whole stack on one machine. Decision D14 runs it on a Hetzner Cloud server; see [courtal.ro](#courtalro) for how that server is set up.

```
cp infra/production.env.example infra/.env    # then fill it in
docker compose -f infra/docker-compose.prod.yml up -d
```

| Service | Image | What it does |
|---|---|---|
| `proxy` | `caddy` | The only public ports (80 and 443). Sends `/api/*` and the chat's `/ws` to the backend and everything else to the website, so both share one address and the session cookies stay first-party. With a domain name in `SITE_ADDRESS`, it gets and renews the HTTPS certificate by itself |
| `web` | `courtal-web` | The website (`next start`) |
| `backend` | `courtal-backend` | The API and the chat's live connection |
| `postgres` | `postgres:16-alpine` | The database, kept in the `postgres-data` volume |
| `s3`, `s3-init` | `rustfs/rustfs`, `amazon/aws-cli` | Storage on the same machine, only with the `bundled-storage` profile. With a hosted S3-compatible service, leave the profile out and set `S3_ENDPOINT` |

- **Settings:** only environment variables. [`production.env.example`](production.env.example) lists every one, with what it is for and which are required.
- **Images:** `infra/docker/backend.Dockerfile` and `infra/docker/web.Dockerfile`, built from the repository root. Both run as a non-root user and have a health check. They are not published anywhere: the [Deploy workflow](../.github/workflows/deploy.yml) builds them and sends them to the server, named `ghcr.io/bird-yard-technologies/courtal-backend` and `courtal-web` and tagged `sha-<short commit>`. GitHub's package storage is not used, because it costs money past the free allowance. The [Images workflow](../.github/workflows/images.yml) only checks they still build, on pull requests that change them. On a developer machine, add `--build`.
- **Database migrations:** Flyway runs them when the backend starts, before it reports ready. PostgreSQL's lock lets only one backend migrate at a time, and a failed migration stops the backend rather than starting it on a half-migrated database. Migrations are only ever added, never edited, so a new version starts on the old schema's data.
- **Health:** the backend is ready at `/actuator/health/readiness`, which is not public: the proxy only forwards `/api` and `/ws`. The website waits for a ready backend, and the proxy for a ready website.
- **One backend:** the chat's live connection keeps its subscribers in the backend's memory. Running several backends needs an external message broker first.
- **No registry:** only the public images (PostgreSQL, Caddy, RustFS) are downloaded; Courtal's own arrive with each deploy.

### Trying it on a developer machine

1. Copy `production.env.example` to `infra/.env`.
2. Fill in `POSTGRES_PASSWORD`, `AUTH_JWT_SECRET` (`openssl rand -base64 32`) and `S3_SECRET_KEY`.
3. If port 80 is taken, set `HTTP_PORT=8088` and `COURTAL_WEB_URL=http://localhost:8088`.
4. Run `docker compose -f infra/docker-compose.prod.yml up -d --build`.
5. Open `COURTAL_WEB_URL`. Emails go nowhere until `MAIL_HOST` points at a real mail server (decision D13: the Google Workspace relay).

## courtal.ro

https://courtal.ro runs this stack on a Hetzner Cloud CPX02 (1 vCPU, 1 GB) in Helsinki, named `courtal-1` (decision D14). There is no separate staging: every commit on main goes straight to courtal.ro once CI has passed on it, and the database is reset at the public launch, except the venue calendar's data (D32). `staging.courtal.ro`, the former staging address, sends visitors on to courtal.ro.

- **Email:** real email, through the Google Workspace relay from `noreply@courtal.ro` (D13). The relay knows the server by its IP addresses, so `MAIL_AUTH=false`.
- **Search engines:** the Caddyfile sends `X-Robots-Tag: noindex` until the public launch. There is no `robots.txt` block, because WhatsApp and other link preview crawlers must still read invite pages.
- **Signed-out visitors:** Home without a session goes to `/welcome`, until the website does this itself (COURTAL-55).
- **Memory:** Java is capped at 300 MB (`BACKEND_JAVA_OPTIONS`) and the server has a 2 GB swap file.
- **Storage:** RustFS on the same server (`bundled-storage`).
- **Deploys:** the [Deploy workflow](../.github/workflows/deploy.yml) deploys each commit on main once CI has passed on it. It connects as the `deploy` user, whose key may only run `courtal-deploy` ([`scripts/deploy-receive.sh`](scripts/deploy-receive.sh)). That command takes the image tag and a tar of the stack's files and the images, loads the images, then runs [`scripts/deploy.sh`](scripts/deploy.sh), which waits until every service is healthy, reloads Caddy and keeps the newest 3 versions of the images. To go back to an earlier version, revert the change on main: the revert deploys like any other commit. One of the last 3 versions can also be started by hand: `/opt/courtal/infra/scripts/deploy.sh sha-<commit>`.
- **Backups:** every night at 03:30 Cluj time, [`scripts/backup.sh`](scripts/backup.sh) saves the database to `/opt/courtal/backups`, kept 30 days (a systemd timer, `courtal-backup.timer`). [`scripts/restore-check.sh`](scripts/restore-check.sh) loads a backup into a throwaway database to prove it restores. The copies are on the same server: off-server copies are still to choose (D14). Restoring production is in [`docs/production.md`](../docs/production.md).
- **Demo games:** `DEMO_PASSWORD=... python infra/scripts/demo-games.py https://courtal.ro` creates the seed's sample open games, from today, with demo organisers.

### management.courtal.ro

The venue calendar (decision D31, COURTAL-246) is the same website and backend on an address of its own. Caddy sends its API and live connection to the backend and everything else to the website, which shows the calendar's pages on that address. It is always hidden from search engines, and its sign-in cookies belong to it.

1. **DNS:** in Cloudflare, an `A` record for `management` pointing to `courtal-1`'s address, **DNS only** (no proxy), so Caddy can get the certificate.
2. **Settings:** in `/opt/courtal/infra/.env`:
   ```
   MANAGEMENT_ADDRESS=management.courtal.ro
   MANAGEMENT_URL=https://management.courtal.ro
   ```
   Then `docker compose -f docker-compose.prod.yml up -d proxy backend`.
3. **Check:** https://management.courtal.ro shows the calendar's sign-in page with a valid certificate.
4. **Venues and admins:** the team adds them with `python infra/scripts/add-venue.py` (COURTAL-234). Until a venue joins, only the team's accounts can book its trial calendar, made at start with placeholder courts, hours and prices (decision D38).

The calendar's tables are in the same database, so the nightly backup holds them; `scripts/restore-check.sh` lists them when it restores.

### Setting up a new server

1. Create an Ubuntu server with your SSH key and a firewall that only lets in 22, 80, 443 (TCP and UDP) and ping. Point the DNS name at it, without a proxy in front, so Caddy can get the certificate.
2. Make a deploy key (`ssh-keygen -t ed25519 -N "" -C courtal-deploy -f deploy_key`), then prepare the server with its public half:
   `ssh root@SERVER 'bash -s -- "$(cat deploy_key.pub)"' < infra/scripts/prepare-server.sh`
3. Install the deploy command: `scp infra/scripts/deploy-receive.sh root@SERVER:/usr/local/bin/courtal-deploy`, then `ssh root@SERVER chmod 755 /usr/local/bin/courtal-deploy`.
4. Write `/opt/courtal/infra/.env` (owned by `deploy`, mode 600) from [`production.env.example`](production.env.example), with new random secrets.
5. In the repository's Actions settings, set the variable `DEPLOY_HOST` and the secrets `DEPLOY_SSH_KEY` (the private half of the deploy key) and `DEPLOY_KNOWN_HOSTS` (`ssh-keyscan SERVER`). Then delete the local copy of the key.
6. Run the Deploy workflow ("Run workflow").

## Monitoring (COURTAL-102)

- **Logs:** in production the backend writes one JSON object per line (Elastic Common Schema). Every line of a call carries its `requestId`, which Caddy sets and the backend sends back as `X-Request-Id`. After each call, one line gives the method, route, status and `durationMs`. Routes are patterns such as `/api/v1/games/{gameId}`, so ids and invite codes stay out; query strings, headers and bodies are never logged. Read them on the server with `docker compose -p courtal-prod logs backend`.
- **Errors:** set `SENTRY_DSN` in `infra/.env` to send unexpected errors (500) to Sentry, with response times from 20% of calls. Without it, nothing is sent. No request bodies, cookies, IP addresses or user details leave the server.
- **Uptime:** checked from outside by UptimeRobot (set up in its dashboard): the website, `/actuator/health` and an invite page, with email alerts to the team.
