# Decisions log

Decisions the team has made. Agents follow what is written here, and treat anything not here as still open. The open questions are Jira tasks with the label `decision` under epic COURTAL-1, numbered D1 to D16 as in `implementation-plan.md` section 4.

When the team decides:
1. Add an entry below.
2. Write the same answer in the Jira task.
3. Close the task.

## Made before the build started

| # | Decision | Date |
|---|---|---|
| Stack | PostgreSQL database; Spring Boot (Java 21) backend shared by all frontends | 2026-12-07 |
| Frontends | Website (Next.js) first, for phones and desktops. Android and iOS apps after the website is hosted | 2026-12-07 |
| Work split | Agent A: backend, database, API contract, infrastructure. Agent B: website | 2026-12-07 |
| Hosting | To be chosen later; everything runs in Docker. Settled on 2026-12-11 as D14, below | 2026-12-07 |

These are recorded in Jira as D17 to D21, together with two decisions made on the same day:
- **D20, assignees (COURTAL-116):** agent A's issues go to David Biris and agent B's to Marius Constantin MOLDOVAN. Team issues stay unassigned.
- **D21, test sizes (COURTAL-117):**
  - 390 x 844 is only for comparing with the kit.
  - The website is tested at the phone sizes in `AGENTS.md` section 7.
  - Real phones are checked before the beta.

| Jira | Decision |
|---|---|
| D17 (COURTAL-113) | Stack |
| D18 (COURTAL-114) | Frontends |
| D19 (COURTAL-115) | Work split |
| D20 (COURTAL-116) | Assignees |
| D21 (COURTAL-117) | Phone test sizes |

## Open decisions as they are settled

<!-- Template:
### D2 · How people join through the invite link
- **Decision:** ...
- **Why:** ...
- **Date:** YYYY-MM-DD
- **Jira:** COURTAL-16
-->

### D1 · Desktop layout of the website
- **Decision:**
  - The phone design is the base, and on laptops and desktops the app sits in a centred column.
  - The floating tab bar becomes a side rail on the left.
  - Sheets open as side panels or centred dialogs.
  - The E0-S9 mock-ups work out the details in this direction.
  - On desktop only, side panels and dialogs have a close button in the top right corner, as well as closing with Escape and a click on the backdrop. On phones, sheets keep Apple's defaults, with no close button. (Settled in the COURTAL-39 review.)
- **Date:** 2026-12-08
- **Jira:** COURTAL-15

### D2 · How people join through the invite link
- **Decision:**
  - When creating the share link, the organiser chooses whether anyone with the link joins straight away or needs the organiser's approval.
  - Joining requires an account; there are no name-only guests. This replaces the prototype's name-only join.
  - Strangers from the public lists still need approval.
- **Date:** 2026-12-08
- **Jira:** COURTAL-16

### D3 · Sign-up without the "About you" page
- **Decision:**
  - The "About you" page (name, sports, level) is removed from onboarding.
  - The name comes from the Google or Apple account.
  - With email sign-up, the name is the part of the email before "@" (settled 2026-12-08, COURTAL-119).
  - Anyone can change their name at any time.
  - Level becomes a self-assessment on the profile page, in a later story.
- **Date:** 2026-12-08
- **Jira:** COURTAL-17

### D4 · Languages
- **Decision:**
  - Every feature is available in Romanian and English from launch.
  - The default is Romanian if the device (browser) language is Romanian, otherwise English.
- **Date:** 2026-12-08
- **Jira:** COURTAL-18

### D6 · How long a group chat lives
- **Decision:**
  - Players can write in the chat until the game ends, as in the kit.
  - When the game ends, the chat becomes read-only.
  - The chat and its messages are deleted one year after the game ends.
  - Each game of a repeating series gets its own chat, so last week's talk stays out of this week's game.
- **Date:** 2026-12-09
- **Jira:** COURTAL-20

### D9 · What Courtal does with payments
- **Decision:**
  - There are no real payments in the app: Courtal never moves money.
  - Payment requests only, as in the prototype. The organiser sets the court price and a method (a Revolut link, a bank transfer to an IBAN, or cash), Courtal works out each share and sends the requests.
  - "Paid" is marked by hand by the organiser.
- **Date:** 2026-12-10
- **Jira:** COURTAL-23

### D14 · Hosting, domain and environments
- **Decision:**
  - Courtal runs on Hetzner Cloud, in the Helsinki location (EU), with the Docker Compose setup in `infra/`.
  - For testing by the team (up to about 10 people), one CPX02 server (1 vCPU, 1 GB RAM) named `courtal-1`. It is resized for production before the public launch.
  - The domain is `courtal.ro`, with its DNS on Cloudflare. Staging is at `staging.courtal.ro`, with the Cloudflare proxy off (DNS only), so Caddy on the server handles HTTPS.
  - Hetzner's firewall allows only SSH (22), HTTP (80), HTTPS (443, TCP and UDP) and ping.
  - The email provider is a separate decision (D13).
- **Date:** 2026-12-11
- **Jira:** COURTAL-28

### D13 · Email provider
- **Decision:**
  - For now, Courtal sends its emails (password reset, notifications, "Blocks me" bug reports) through the Google Workspace SMTP relay (`smtp-relay.gmail.com`), from the team's existing Workspace on `courtal.ro`.
  - Staging keeps Mailpit, so no email leaves staging.
  - To revisit if volume grows or spam complaints appear: move app email to a transactional provider on a subdomain (for example Brevo on `mail.courtal.ro`), so it does not share reputation with the team's own mail. That is a settings change only.
- **Date:** 2026-12-11
- **Jira:** COURTAL-27
