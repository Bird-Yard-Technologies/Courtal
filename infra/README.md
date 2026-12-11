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

`docker-compose.prod.yml` runs the whole stack on one machine. Decision D14 runs it on a Hetzner Cloud server; see [Staging](#staging) for how that server is set up.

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
- **Images:** `infra/docker/backend.Dockerfile` and `infra/docker/web.Dockerfile`, built from the repository root. Both run as a non-root user and have a health check. The [Images workflow](../.github/workflows/images.yml) publishes them to `ghcr.io/bird-yard-technologies/courtal-backend` and `courtal-web` on every merge to main, tagged `latest` and `sha-<short commit>`. Set `COURTAL_VERSION` to a `sha-` tag to pin a version. To build them on the machine instead, add `--build`.
- **Database migrations:** Flyway runs them when the backend starts, before it reports ready. PostgreSQL's lock lets only one backend migrate at a time, and a failed migration stops the backend rather than starting it on a half-migrated database. Migrations are only ever added, never edited, so a new version starts on the old schema's data.
- **Health:** the backend is ready at `/actuator/health/readiness`, which is not public: the proxy only forwards `/api` and `/ws`. The website waits for a ready backend, and the proxy for a ready website.
- **One backend:** the chat's live connection keeps its subscribers in the backend's memory. Running several backends needs an external message broker first.
- **Registry access:** the images are private while the repository is. Staging's deploys bring a short-lived token with each run; on another machine, sign in with `docker login ghcr.io` and a GitHub token that can read packages.

### Trying it on a developer machine

1. Copy `production.env.example` to `infra/.env`.
2. Fill in `POSTGRES_PASSWORD`, `AUTH_JWT_SECRET` (`openssl rand -base64 32`) and `S3_SECRET_KEY`.
3. If port 80 is taken, set `HTTP_PORT=8088` and `COURTAL_WEB_URL=http://localhost:8088`.
4. Run `docker compose -f infra/docker-compose.prod.yml up -d --build`.
5. Open `COURTAL_WEB_URL`. Emails go nowhere until `MAIL_HOST` points at a real mail server (decision D13: the Google Workspace relay).

## Staging

https://staging.courtal.ro runs on a Hetzner Cloud CPX02 (1 vCPU, 1 GB) in Helsinki, named `courtal-1` (decision D14). It is the production stack plus [`docker-compose.staging.yml`](docker-compose.staging.yml):

- **Email:** Mailpit catches every email; nothing is sent out. The inbox is https://staging.courtal.ro/mailpit/, with the user and password from `MAILPIT_UI_AUTH`.
- **Search engines:** [`Caddyfile.staging`](Caddyfile.staging) sends `X-Robots-Tag: noindex`. There is no `robots.txt` block, because WhatsApp and other link preview crawlers must still read invite pages. To let only the team in, turn on the `basic_auth` block in that file; link previews then stop working.
- **Memory:** Java is capped at 300 MB (`BACKEND_JAVA_OPTIONS`) and the server has a 2 GB swap file.
- **Storage:** RustFS on the same server (`bundled-storage`).
- **Push:** staging has its own VAPID key pair in `.env` (`PUSH_VAPID_PUBLIC_KEY`, `PUSH_VAPID_PRIVATE_KEY`), made on the server with the commands in `production.env.example`.
- **Deploys:** the [Deploy staging workflow](../.github/workflows/deploy-staging.yml) deploys each commit on main once CI has passed on it. It connects as the `deploy` user, whose key may only run `courtal-deploy` ([`scripts/deploy-receive.sh`](scripts/deploy-receive.sh)). That command takes the image tag, a short-lived registry token and the stack's files, then runs [`scripts/deploy.sh`](scripts/deploy.sh), which waits until every service is healthy. To go back to an earlier version, revert the change on main: the revert deploys like any other commit. Only images still on the server can be started by hand, since unused ones are removed after each deploy.
- **Demo games:** `DEMO_PASSWORD=... python infra/scripts/staging-demo.py https://staging.courtal.ro` creates the seed's sample open games, from today, with demo organisers.

### Setting up a new staging server

1. Create an Ubuntu server with your SSH key and a firewall that only lets in 22, 80, 443 (TCP and UDP) and ping. Point the DNS name at it, without a proxy in front, so Caddy can get the certificate.
2. Make a deploy key (`ssh-keygen -t ed25519 -N "" -C courtal-deploy -f deploy_key`), then prepare the server with its public half:
   `ssh root@SERVER 'bash -s -- "$(cat deploy_key.pub)"' < infra/scripts/prepare-server.sh`
3. Install the deploy command: `scp infra/scripts/deploy-receive.sh root@SERVER:/usr/local/bin/courtal-deploy`, then `ssh root@SERVER chmod 755 /usr/local/bin/courtal-deploy`.
4. Write `/opt/courtal/infra/.env` (owned by `deploy`, mode 600) from [`production.env.example`](production.env.example) with the changes in [`staging.env.example`](staging.env.example), and new random secrets.
5. In the repository's Actions settings, set the variable `STAGING_HOST` and the secrets `STAGING_SSH_KEY` (the private half of the deploy key) and `STAGING_KNOWN_HOSTS` (`ssh-keyscan SERVER`). Then delete the local copy of the key.
6. Run the Deploy staging workflow ("Run workflow").
