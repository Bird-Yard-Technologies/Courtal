# Security checklist

What protects Courtal, where it is set up, and how it is checked (COURTAL-103). Keep it up to date when something changes.

## Rate limits

Counted per client IP address behind the proxy (Caddy replaces any `X-Forwarded-For` the client sends, so it cannot be faked). A request over the limit gets `429` (`too-many-requests`).

| What | Limit | Where |
|---|---|---|
| Sign-in | 10 per IP per 5 minutes; with email and password, also 10 per email | `AuthController`, `courtal.auth.sign-in-limit` |
| Sign-up | 5 per IP, per 5 minutes | `courtal.auth.sign-up-limit` |
| Password reset and its confirmation | 10 per IP, per 5 minutes | `AuthController` |
| Public invite page and calendar file | 60 per IP, per 5 minutes | `InviteController`, `courtal.auth.invite-limit` |
| Joining from an invite link | 60 per IP and 60 per invite code, per 5 minutes | `InviteController` |
| Chat messages | 30 per person, per minute | `Chats`, `courtal.chat.send-limit` |
| Bug reports | 10 per person, per hour | `BugReports` |

Checked on the server (then staging.courtal.ro) on 2026-12-11: 11 failed sign-ins from one address got `429`, another address was not affected, and a made-up `X-Forwarded-For` did not get around it.

## Browsers

- **One address.** The website and the API share one origin (Caddy routes `/api` and `/ws`), so the session cookies are first-party.
- **CORS:** only `COURTAL_WEB_URL` may call the API cross-origin, with credentials. Any other origin's preflight gets `403` and no `Access-Control-Allow-*` headers (`SecurityConfig.cors`). The apps send no `Origin`.
- **Cookies:**
  - `courtal_session` and `courtal_refresh` are `HttpOnly`, `Secure` in production, `SameSite=Lax`, and readable by no JavaScript.
  - `XSRF-TOKEN` is `SameSite=Lax` and `Secure` in production. It's readable by the website on purpose: it echoes it in `X-XSRF-TOKEN`.
- **CSRF:** every API call that changes something and uses the cookies must carry the CSRF token. Bearer-token calls (the apps) don't need it, since they carry no cookies.
- **Live chat (`/ws`):** only browsers from `COURTAL_WEB_URL` may open it, with the same session and CSRF rules (`api/CHAT.md`).

## Headers

| Header | API answers (backend) | Website pages (Caddy) |
|---|---|---|
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | the same |
| `Content-Security-Policy` | `default-src 'none'; frame-ancestors 'none'` | `frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'` |
| `X-Frame-Options` | `DENY` | `DENY` |
| `X-Content-Type-Options` | `nosniff` | `nosniff` |
| `Referrer-Policy` | `no-referrer` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | | camera, payment and USB off; location only for Courtal itself, and the microphone too, on the public address, for the assistant |
| `Cache-Control` | `no-store` | the website's own |

The `Server` and `X-Powered-By` headers are removed. `infra/scripts/check-headers.sh` checks all of this with the real proxy settings, on every pull request.

**Scripts (COURTAL-293):** the website sends a policy of its own with each page, from `web/src/lib/script-policy.ts`:

- **On every page:** scripts only from Courtal, Google sign-in and Google's map. No inline handlers (`onerror="..."`) and no `eval`.
- **On pages that are wholly built ahead** (the app's tabs, Welcome, the whole venue calendar): no inline script except the page's own, which are allowed by their hashes. The hashes are read from the built page, so these pages stay as fast as they were.
- **On an invite, a group and a single booking:** inline script elements are still allowed, because Next.js finishes these pages for each request. A nonce would close this, but only by rendering every page for each request.
- **`COURTAL_SCRIPT_POLICY`:** `enforce` blocks, `report` only writes to the browser's console. Production and the browser tests run with `enforce`. If it ever blocks something of ours, set `COURTAL_SCRIPT_POLICY=report` in the server's `.env` and start `web` again.

## Secrets

- **None in the repository.** Configuration is environment variables only. `infra/production.env.example` lists them without values, and `.env` is ignored by git.
- **On the server:** the values live in `/opt/courtal/infra/.env`, owned by the `deploy` user, mode 600. They were made on the server and never sent anywhere.
- **CI:** the deploy key and host keys are GitHub Actions secrets. No registry token is needed: the images go to the server with the deploy.
- **Scanning for leaks:** the Security scan workflow checks every pull request for committed secrets.

## Scanning

- **Dependabot** (`.github/dependabot.yml`) opens update pull requests weekly for Gradle, npm (api, web), the Dockerfiles' base images, and GitHub Actions (monthly).
- **Trivy** (`.github/workflows/security.yml`):
  - on every pull request: npm dependencies, committed secrets and Dockerfile mistakes;
  - every Monday: the same, plus the backend and website images built from main, which include the Java libraries and the operating system packages;
  - a HIGH or CRITICAL finding with a fix available fails the run.
- **Repository settings:** these are the owner's to turn on, under Settings, Code security:
  - Dependabot alerts and security updates, for immediate pull requests on a known vulnerability;
  - Secret scanning with push protection, to block a push that contains a key.

## Access

- **Every endpoint checks who is calling.**
  - Organiser-only actions answer `404`, as if the game didn't exist, for everyone else, including the game's own players.
  - A private game doesn't exist for people outside it, and a chat doesn't exist for non-members.
  - "My" lists only ever show the caller's own items.
- **Tests:**
  - `AccessControlTest` has a stranger and a player try every endpoint on someone else's game, roster, payments, series, chat, notifications and profile. It checks each try is refused, doesn't leak the game, and changes nothing. It also checks that every private endpoint needs a session.
  - `PrivacyTest` checks that no response carries another player's email, phone or last name.
  - `SecurityHeadersTest` checks the API headers, CORS and the CSRF cookie.
- **Not public:**
  - `/actuator` is never routed by the proxy, and its health check is only reachable inside the stack.
  - Error answers never include stack traces or exception messages.
