# Agent assignments

Which agent takes which Jira issue. Generated from Jira by `python docs/backlog/create_jira_issues.py assignments`; regenerate it whenever issues are added or reordered. Jira (project `COURTAL`, board 34) is the live source for status; the status column below is a snapshot from 2026-12-07.

## Who is who

| Owner | Works in | Takes issues labelled | Runs as |
|---|---|---|---|
| **Agent A: backend** | `api/`, `backend/`, `infra/` | `backend` | Claude Code, run by David Biris. Jira assignee: David Biris |
| **Agent B: website** | `web/` | `web` | Not started yet. The team sets its Jira assignee when it starts |
| **Team** | decisions, data collection, legal | `team`, `decision` | People on the team |

Each issue has exactly one owner. An agent never takes an issue owned by the other agent or by the team, even if it is free. If an issue looks like it belongs to someone else, say so in a Jira comment instead of taking it.

## How an agent picks its next issue

1. Go down the list below, in order.
2. Take the first issue that:
   - belongs to you;
   - is not Done;
   - has every blocker Done. A blocker owned by the team is usually a decision: if it is open, skip the issue and comment on it.
3. If nothing of yours is free, say so and stop. Never work around an open decision.

## How to start and finish an issue

1. **Start:**
   - assign the issue to your Jira assignee (see the table above);
   - move it to **In Progress**;
   - only then create the branch `COURTAL-<number>-<short-name>` from an up-to-date `main`.
2. **Work:** commits start with the key; one pull request per issue, titled `COURTAL-<number> <title>`.
3. **Merged:** move the issue to **Done** right away, with a comment linking the pull request, before starting anything else.

## All issues, in board order

96 issues: 45 for agent A, 32 for agent B, 19 for the team.


### M0 Foundations

| Jira | Plan id | Title | Owner | Status | Blocked by |
|---|---|---|---|---|---|
| COURTAL-31 | E0-S1 | Set up the monorepo and the agent rules | Agent A | Done | none |
| COURTAL-32 | E0-S2 | Fix the inconsistencies in the seed data | Agent A | Done | COURTAL-31 |
| COURTAL-110 | E0-S11 | Write the agent assignment file | Agent A | In Progress | none |
| COURTAL-33 | E0-S3 | Fix the design documents and agent notes in the kit | Agent B | To Do | COURTAL-31 |
| COURTAL-34 | E0-S4 | Create the Spring Boot backend skeleton | Agent A | To Do | COURTAL-31 |
| COURTAL-35 | E0-S5 | Set up the local development environment | Agent A | To Do | COURTAL-31 |
| COURTAL-36 | E0-S6 | Set up the API contract and code generation | Agent A | To Do | COURTAL-34 |
| COURTAL-37 | E0-S7 | Create the Next.js website skeleton | Agent B | To Do | COURTAL-31, COURTAL-36 |
| COURTAL-38 | E0-S8 | Set up continuous integration on GitHub | Agent A | To Do | COURTAL-34, COURTAL-37 |
| COURTAL-39 | E0-S9 | Propose the desktop layout of the website | Agent B | To Do | COURTAL-37 |
| COURTAL-40 | E0-S10 | Load the reference data from the build kit | Agent A | To Do | COURTAL-32, COURTAL-34 |
| COURTAL-41 | E1-S1 | Add design tokens and the Outfit font to the website | Agent B | To Do | COURTAL-37 |

### M1 Accounts

| Jira | Plan id | Title | Owner | Status | Blocked by |
|---|---|---|---|---|---|
| COURTAL-15 | D1 | Decide the desktop layout of the website | Team | To Do | COURTAL-39 |
| COURTAL-17 | D3 | Decide one level or a level per sport at sign-up | Team | To Do | none |
| COURTAL-18 | D4 | Decide the app language | Team | To Do | none |
| COURTAL-27 | D13 | Choose the email provider | Team | To Do | none |
| COURTAL-42 | E1-S2 | Build the form controls | Agent B | To Do | COURTAL-41 |
| COURTAL-43 | E1-S3 | Build the iOS-style sheet | Agent B | To Do | COURTAL-41 |
| COURTAL-44 | E1-S4 | Build toasts, confirm dialogs, the tab bar and header pills | Agent B | To Do | COURTAL-41 |
| COURTAL-45 | E1-S5 | Build the game card, venue card and avatars | Agent B | To Do | COURTAL-42 |
| COURTAL-46 | E1-S6 | Build the app shell, routing and the component gallery | Agent B | To Do | COURTAL-44, COURTAL-18 |
| COURTAL-47 | E2-S1 | Write the API contract for accounts and profile | Agent A | To Do | COURTAL-36 |
| COURTAL-48 | E2-S2 | Create the user and sport profile tables | Agent A | To Do | COURTAL-34, COURTAL-40 |
| COURTAL-49 | E2-S3 | Implement sign-up and sign-in with email and password | Agent A | To Do | COURTAL-47, COURTAL-48 |
| COURTAL-50 | E2-S4 | Implement sign-in with Google | Agent A | To Do | COURTAL-49 |
| COURTAL-51 | E2-S5 | Implement password reset by email | Agent A | To Do | COURTAL-49 |
| COURTAL-52 | E2-S6 | Implement sign-in with Apple | Agent A | To Do | COURTAL-49 |
| COURTAL-53 | E2-S7 | Implement the profile and onboarding API | Agent A | To Do | COURTAL-48 |
| COURTAL-54 | E2-S8 | Build the Welcome, Create account and Sign in screens | Agent B | To Do | COURTAL-17, COURTAL-42, COURTAL-43, COURTAL-47 |
| COURTAL-55 | E2-S9 | Handle the signed-in session on the website | Agent B | To Do | COURTAL-47, COURTAL-46 |

### M2 Core loop

| Jira | Plan id | Title | Owner | Status | Blocked by |
|---|---|---|---|---|---|
| COURTAL-16 | D2 | Decide how people join through the invite link | Team | To Do | none |
| COURTAL-56 | E3-S1 | Write the API contract for games and invites | Agent A | To Do | COURTAL-47 |
| COURTAL-57 | E3-S2 | Create the game and membership tables | Agent A | To Do | COURTAL-48 |
| COURTAL-58 | E3-S3 | Implement creating, editing and cancelling a game | Agent A | To Do | COURTAL-56, COURTAL-57 |
| COURTAL-59 | E3-S4 | Build the invite message in Romanian and English | Agent A | To Do | COURTAL-57, COURTAL-32 |
| COURTAL-60 | E3-S5 | Build the Organise a game sheet | Agent B | To Do | COURTAL-56, COURTAL-42, COURTAL-43 |
| COURTAL-61 | E3-S6 | Build the Share sheet | Agent B | To Do | COURTAL-60, COURTAL-59 |
| COURTAL-62 | E3-S7 | Implement the public invite API | Agent A | To Do | COURTAL-16, COURTAL-58 |
| COURTAL-63 | E3-S8 | Build the public invite page | Agent B | To Do | COURTAL-16, COURTAL-56 |
| COURTAL-64 | E3-S9 | Provide a calendar file for each game | Agent A | To Do | COURTAL-57 |
| COURTAL-65 | E3-S10 | List the people you played with | Agent A | To Do | COURTAL-57 |
| COURTAL-66 | E4-S1 | Write the API contract for open games, join requests and my games | Agent A | To Do | COURTAL-56 |

### M3 Games and chat

| Jira | Plan id | Title | Owner | Status | Blocked by |
|---|---|---|---|---|---|
| COURTAL-20 | D6 | Decide how long a group chat lives | Team | To Do | none |
| COURTAL-28 | D14 | Choose hosting, domain and environments | Team | To Do | none |
| COURTAL-67 | E4-S2 | Implement the open games list | Agent A | To Do | COURTAL-66, COURTAL-58 |
| COURTAL-68 | E4-S3 | Implement join requests and roster changes | Agent A | To Do | COURTAL-66, COURTAL-58 |
| COURTAL-69 | E4-S4 | Implement my games and player profiles | Agent A | To Do | COURTAL-68 |
| COURTAL-70 | E4-S5 | Build Home | Agent B | To Do | COURTAL-66, COURTAL-45 |
| COURTAL-71 | E4-S6 | Build the Games tab | Agent B | To Do | COURTAL-66, COURTAL-45 |
| COURTAL-72 | E4-S7 | Build the game sheet and the join flow | Agent B | To Do | COURTAL-66 |
| COURTAL-73 | E4-S8 | Build the organiser sheet | Agent B | To Do | COURTAL-72 |
| COURTAL-74 | E5-S1 | Write the API contract for the group chat | Agent A | To Do | COURTAL-66 |
| COURTAL-75 | E5-S2 | Build the group chat backend | Agent A | To Do | COURTAL-20, COURTAL-74, COURTAL-68 |
| COURTAL-76 | E5-S3 | Build the chat sheet | Agent B | To Do | COURTAL-74 |
| COURTAL-77 | E5-S4 | Build the Chats inbox and the unread badge | Agent B | To Do | COURTAL-76 |
| COURTAL-78 | E9-S1 | Create notification events and the in-app list | Agent A | To Do | COURTAL-68 |
| COURTAL-79 | E9-S2 | Deliver notifications by email and web push | Agent A | To Do | COURTAL-78, COURTAL-27 |
| COURTAL-80 | E9-S3 | Add web push and notification settings to the website | Agent B | To Do | COURTAL-79 |
| COURTAL-99 | E11-S1 | Prepare production containers and configuration | Agent A | To Do | COURTAL-38 |
| COURTAL-100 | E11-S2 | Set up the staging environment | Agent A | To Do | COURTAL-28, COURTAL-99 |

### M4 Find and courts

| Jira | Plan id | Title | Owner | Status | Blocked by |
|---|---|---|---|---|---|
| COURTAL-19 | D5 | Decide the cities at launch | Team | To Do | none |
| COURTAL-21 | D7 | Decide the matching rules for Find a match | Team | To Do | none |
| COURTAL-25 | D11 | Decide how player levels are trusted | Team | To Do | none |
| COURTAL-81 | E6-S1 | Write the API contract for match requests | Agent A | To Do | COURTAL-66 |
| COURTAL-83 | E6-S3 | Build the Find a match sheet | Agent B | To Do | COURTAL-81 |
| COURTAL-84 | E6-S4 | Build searching, results and Your requests | Agent B | To Do | COURTAL-83 |
| COURTAL-85 | E7-S1 | Collect and confirm the venue details | Team | To Do | none |
| COURTAL-82 | E6-S2 | Implement match requests and the matching service | Agent A | To Do | COURTAL-21, COURTAL-85, COURTAL-81, COURTAL-67 |
| COURTAL-86 | E7-S2 | Implement the venues API | Agent A | To Do | COURTAL-40 |
| COURTAL-87 | E7-S3 | Build the Courts tab and the venue sheet | Agent B | To Do | COURTAL-86 |
| COURTAL-88 | E8-S1 | Compute player stats and history | Agent A | To Do | COURTAL-68 |
| COURTAL-89 | E8-S2 | Implement badges | Agent A | To Do | COURTAL-88 |
| COURTAL-90 | E8-S3 | Build the Profile tab | Agent B | To Do | COURTAL-88, COURTAL-89 |

### M5 Public beta of the website

| Jira | Plan id | Title | Owner | Status | Blocked by |
|---|---|---|---|---|---|
| COURTAL-22 | D8 | Decide how repeating games work | Team | To Do | none |
| COURTAL-23 | D9 | Decide what Courtal does with payments | Team | To Do | none |
| COURTAL-24 | D10 | Decide where Home feed content comes from | Team | To Do | none |
| COURTAL-26 | D12 | Decide where the volleyball pilot features go | Team | To Do | none |
| COURTAL-29 | D15 | Settle data protection and the privacy policy | Team | To Do | none |
| COURTAL-91 | E10-S1 | Implement repeating games in the backend | Agent A | To Do | COURTAL-22, COURTAL-58 |
| COURTAL-92 | E10-S2 | Build repeating games on the website | Agent B | To Do | COURTAL-91 |
| COURTAL-93 | E10-S3 | Implement the cost split and payment requests in the backend | Agent A | To Do | COURTAL-23, COURTAL-68 |
| COURTAL-94 | E10-S4 | Build the cost split on the website | Agent B | To Do | COURTAL-93 |
| COURTAL-95 | E10-S5 | Implement the Home feed in the backend | Agent A | To Do | COURTAL-24, COURTAL-89 |
| COURTAL-96 | E10-S6 | Build the Home feed on the website | Agent B | To Do | COURTAL-95 |
| COURTAL-97 | E10-S7 | Implement bug reports in the backend | Agent A | To Do | COURTAL-35 |
| COURTAL-98 | E10-S8 | Build the bug report on the website | Agent B | To Do | COURTAL-97 |
| COURTAL-101 | E11-S3 | Set up production and backups | Agent A | To Do | COURTAL-100 |
| COURTAL-102 | E11-S4 | Add monitoring and error tracking | Agent A | To Do | COURTAL-100 |
| COURTAL-103 | E11-S5 | Harden security | Agent A | To Do | COURTAL-100 |
| COURTAL-104 | E11-S6 | Prepare privacy, terms and data retention | Team | To Do | COURTAL-29 |
| COURTAL-105 | E11-S7 | Do a quality pass on the website | Agent B | To Do | COURTAL-100 |
| COURTAL-106 | E11-S8 | Complete the beta launch checklist | Team | To Do | COURTAL-101, COURTAL-104, COURTAL-105 |

### M6 Mobile apps

| Jira | Plan id | Title | Owner | Status | Blocked by |
|---|---|---|---|---|---|
| COURTAL-30 | D16 | Choose the mobile app technology | Team | To Do | none |
| COURTAL-107 | E12-S1 | Prepare the backend for the mobile apps | Agent A | To Do | COURTAL-30, COURTAL-101 |
| COURTAL-108 | E12-S2 | Plan and build the Android app | Agent B (to confirm with D16) | To Do | COURTAL-30, COURTAL-107 |
| COURTAL-109 | E12-S3 | Plan and build the iOS app | Agent B (to confirm with D16) | To Do | COURTAL-30, COURTAL-107 |
