# Agent assignments

Which agent takes which Jira issue. Generated from Jira by `python docs/backlog/create_jira_issues.py assignments`; regenerate it whenever issues are added or reordered. Jira (project `COURTAL`, board 34) is the live source for status; the status column below is a snapshot from 2026-12-15.

## Who is who

| Owner | Works in | Takes issues labelled | Runs as |
|---|---|---|---|
| **Agent A: backend** | `api/`, `backend/`, `infra/` | `backend` | Run by David Biris. Jira assignee: **David Biris** |
| **Agent B: website** | `web/` | `web` | Run by Marius Constantin MOLDOVAN. Jira assignee: **Marius Constantin MOLDOVAN** |
| **Team** | decisions, data collection, legal | `team`, `decision` | People on the team. Unassigned until the team picks someone |

Every issue that is not Done is already assigned in Jira to the person behind its owner. New issues get the same treatment with `python docs/backlog/create_jira_issues.py assign`.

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
   - check the issue is assigned to your Jira assignee (see the table above), and assign it if not;
   - move it to **In Progress**;
   - only then create the branch `COURTAL-<number>-<short-name>` from an up-to-date `main`.
2. **Work:** commits start with the key; one pull request per issue, titled `COURTAL-<number> <title>`.
3. **Merged:** move the issue to **Done** right away, with a comment linking the pull request, before starting anything else.

## All issues, in board order

127 issues: 58 for agent A, 37 for agent B, 32 for the team.


### M0 Foundations

| Jira | Plan id | Title | Owner | Assignee | Status | Blocked by |
|---|---|---|---|---|---|---|
| COURTAL-31 | E0-S1 | Set up the monorepo and the agent rules | Agent A | David Biris | Done | none |
| COURTAL-32 | E0-S2 | Fix the inconsistencies in the seed data | Agent A | David Biris | Done | COURTAL-31 |
| COURTAL-110 | E0-S11 | Write the agent assignment file | Agent A | David Biris | Done | none |
| COURTAL-111 | E0-S12 | Assign every open issue to the person who implements it | Agent A | David Biris | Done | COURTAL-110 |
| COURTAL-112 | E0-S13 | Test the website at real phone sizes, not only the kit's | Agent A | David Biris | Done | COURTAL-110 |
| COURTAL-118 | E0-S14 | Update the stories to match decisions D1 to D4 | Agent A | David Biris | Done | COURTAL-15, COURTAL-16, COURTAL-17, COURTAL-18 |
| COURTAL-119 | E0-S15 | Record how email sign-up gets a name | Agent A | David Biris | Done | COURTAL-118 |
| COURTAL-33 | E0-S3 | Fix the design documents and agent notes in the kit | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-31 |
| COURTAL-34 | E0-S4 | Create the Spring Boot backend skeleton | Agent A | David Biris | Done | COURTAL-31 |
| COURTAL-35 | E0-S5 | Set up the local development environment | Agent A | David Biris | Done | COURTAL-31 |
| COURTAL-36 | E0-S6 | Set up the API contract and code generation | Agent A | David Biris | Done | COURTAL-34 |
| COURTAL-37 | E0-S7 | Create the Next.js website skeleton | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-31, COURTAL-36 |
| COURTAL-38 | E0-S8 | Set up continuous integration on GitHub | Agent A | David Biris | Done | COURTAL-34, COURTAL-37 |
| COURTAL-39 | E0-S9 | Propose the desktop layout of the website | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-37 |
| COURTAL-40 | E0-S10 | Load the reference data from the build kit | Agent A | David Biris | Done | COURTAL-32, COURTAL-34 |
| COURTAL-41 | E1-S1 | Add design tokens and the Outfit font to the website | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-37 |
| COURTAL-113 | D17 | Choose the database and backend | Team | David Biris | Done | none |
| COURTAL-114 | D18 | Choose the website framework and the order of the frontends | Team | David Biris | Done | none |
| COURTAL-115 | D19 | Split the work between the two coding agents | Team | David Biris | Done | none |
| COURTAL-116 | D20 | Decide who issues are assigned to in Jira | Team | David Biris | Done | COURTAL-115 |
| COURTAL-117 | D21 | Decide the screen sizes the website is tested at | Team | David Biris | Done | none |

### M1 Accounts

| Jira | Plan id | Title | Owner | Assignee | Status | Blocked by |
|---|---|---|---|---|---|---|
| COURTAL-15 | D1 | Decide the desktop layout of the website | Team | David Biris | Done | COURTAL-39 |
| COURTAL-17 | D3 | Decide one level or a level per sport at sign-up | Team | David Biris | Done | none |
| COURTAL-18 | D4 | Decide the app language | Team | David Biris | Done | none |
| COURTAL-27 | D13 | Choose the email provider | Team | David Biris | Done | none |
| COURTAL-42 | E1-S2 | Build the form controls | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-41 |
| COURTAL-43 | E1-S3 | Build the iOS-style sheet | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-41 |
| COURTAL-44 | E1-S4 | Build toasts, confirm dialogs, the tab bar and header pills | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-41 |
| COURTAL-45 | E1-S5 | Build the game card, venue card and avatars | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-42 |
| COURTAL-46 | E1-S6 | Build the app shell, routing and the component gallery | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-44, COURTAL-18 |
| COURTAL-47 | E2-S1 | Write the API contract for accounts and profile | Agent A | David Biris | Done | COURTAL-36 |
| COURTAL-48 | E2-S2 | Create the user and sport profile tables | Agent A | David Biris | Done | COURTAL-34, COURTAL-40 |
| COURTAL-49 | E2-S3 | Implement sign-up and sign-in with email and password | Agent A | David Biris | Done | COURTAL-47, COURTAL-48 |
| COURTAL-50 | E2-S4 | Implement sign-in with Google | Agent A | David Biris | Done | COURTAL-49 |
| COURTAL-51 | E2-S5 | Implement password reset by email | Agent A | David Biris | Done | COURTAL-49 |
| COURTAL-52 | E2-S6 | Implement sign-in with Apple | Agent A | David Biris | To Do | COURTAL-49 |
| COURTAL-53 | E2-S7 | Implement the profile API | Agent A | David Biris | Done | COURTAL-48 |
| COURTAL-54 | E2-S8 | Build the Welcome, Create account and Sign in screens | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-17, COURTAL-42, COURTAL-43, COURTAL-47 |
| COURTAL-55 | E2-S9 | Handle the signed-in session on the website | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-47, COURTAL-46 |
| COURTAL-120 | E0-S16 | Add the Romanian text to the seed data | Agent A | David Biris | Done | COURTAL-40 |

### M2 Core loop

| Jira | Plan id | Title | Owner | Assignee | Status | Blocked by |
|---|---|---|---|---|---|---|
| COURTAL-16 | D2 | Decide how people join through the invite link | Team | David Biris | Done | none |
| COURTAL-56 | E3-S1 | Write the API contract for games and invites | Agent A | David Biris | Done | COURTAL-47 |
| COURTAL-57 | E3-S2 | Create the game and membership tables | Agent A | David Biris | Done | COURTAL-48 |
| COURTAL-58 | E3-S3 | Implement creating, editing and cancelling a game | Agent A | David Biris | Done | COURTAL-56, COURTAL-57 |
| COURTAL-59 | E3-S4 | Build the invite message in Romanian and English | Agent A | David Biris | Done | COURTAL-57, COURTAL-32 |
| COURTAL-60 | E3-S5 | Build the Organise a game sheet | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-56, COURTAL-42, COURTAL-43 |
| COURTAL-61 | E3-S6 | Build the Share sheet | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-60, COURTAL-59 |
| COURTAL-62 | E3-S7 | Implement the public invite API | Agent A | David Biris | Done | COURTAL-16, COURTAL-58 |
| COURTAL-63 | E3-S8 | Build the public invite page | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-16, COURTAL-56, COURTAL-55 |
| COURTAL-64 | E3-S9 | Provide a calendar file for each game | Agent A | David Biris | Done | COURTAL-57 |
| COURTAL-65 | E3-S10 | List the people you played with | Agent A | David Biris | Done | COURTAL-57 |
| COURTAL-66 | E4-S1 | Write the API contract for open games, join requests and my games | Agent A | David Biris | Done | COURTAL-56 |

### M3 Games and chat

| Jira | Plan id | Title | Owner | Assignee | Status | Blocked by |
|---|---|---|---|---|---|---|
| COURTAL-20 | D6 | Decide how long a group chat lives | Team | unassigned | Done | none |
| COURTAL-28 | D14 | Choose hosting, domain and environments | Team | David Biris | Done | none |
| COURTAL-67 | E4-S2 | Implement the open games list | Agent A | David Biris | Done | COURTAL-66, COURTAL-58 |
| COURTAL-68 | E4-S3 | Implement join requests and roster changes | Agent A | David Biris | Done | COURTAL-66, COURTAL-58 |
| COURTAL-69 | E4-S4 | Implement my games and player profiles | Agent A | David Biris | Done | COURTAL-68 |
| COURTAL-70 | E4-S5 | Build Home | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-66, COURTAL-45 |
| COURTAL-71 | E4-S6 | Build the Games tab | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-66, COURTAL-45 |
| COURTAL-72 | E4-S7 | Build the game sheet and the join flow | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-66 |
| COURTAL-73 | E4-S8 | Build the organiser sheet | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-72 |
| COURTAL-74 | E5-S1 | Write the API contract for the group chat | Agent A | David Biris | Done | COURTAL-66 |
| COURTAL-75 | E5-S2 | Build the group chat backend | Agent A | David Biris | Done | COURTAL-20, COURTAL-74, COURTAL-68 |
| COURTAL-76 | E5-S3 | Build the chat sheet | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-74 |
| COURTAL-77 | E5-S4 | Build the Chats inbox and the unread badge | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-76 |
| COURTAL-78 | E9-S1 | Create notification events and the in-app list | Agent A | David Biris | Done | COURTAL-68 |
| COURTAL-79 | E9-S2 | Deliver notifications by email and web push | Agent A | David Biris | Done | COURTAL-78, COURTAL-27 |
| COURTAL-80 | E9-S3 | Add web push and notification settings to the website | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-79 |
| COURTAL-99 | E11-S1 | Prepare production containers and configuration | Agent A | David Biris | Done | COURTAL-38 |
| COURTAL-100 | E11-S2 | Set up the staging environment | Agent A | David Biris | Done | COURTAL-28, COURTAL-99, COURTAL-63 |
| COURTAL-121 | D22 | Decide how games without a time appear to other players | Team | unassigned | To Do | none |
| COURTAL-122 | D23 | Decide the title of the open games section in the Games list | Team | unassigned | To Do | none |

### M4 Find and courts

| Jira | Plan id | Title | Owner | Assignee | Status | Blocked by |
|---|---|---|---|---|---|---|
| COURTAL-19 | D5 | Decide the cities at launch | Team | unassigned | In Progress | none |
| COURTAL-21 | D7 | Decide the matching rules for Find a match | Team | David Biris | Done | none |
| COURTAL-25 | D11 | Decide how player levels are trusted | Team | David Biris | Done | none |
| COURTAL-81 | E6-S1 | Write the API contract for match requests | Agent A | David Biris | Done | COURTAL-66 |
| COURTAL-83 | E6-S3 | Build the Find a match sheet | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-81 |
| COURTAL-84 | E6-S4 | Build searching, results and Your requests | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-83 |
| COURTAL-85 | E7-S1 | Collect and confirm the venue details | Team | David Biris | Done | none |
| COURTAL-82 | E6-S2 | Implement match requests and the matching service | Agent A | David Biris | Done | COURTAL-21, COURTAL-85, COURTAL-81, COURTAL-67, COURTAL-123, COURTAL-127 |
| COURTAL-86 | E7-S2 | Implement the venues API | Agent A | David Biris | Done | COURTAL-40 |
| COURTAL-87 | E7-S3 | Build the Courts tab and the venue sheet | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-86 |
| COURTAL-88 | E8-S1 | Compute player stats and history | Agent A | David Biris | Done | COURTAL-68 |
| COURTAL-89 | E8-S2 | Implement badges | Agent A | David Biris | Done | COURTAL-88 |
| COURTAL-90 | E8-S3 | Build the Profile tab | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-88, COURTAL-89 |
| COURTAL-123 | D24 | Decide how player and game levels are expressed | Team | David Biris | Done | none |
| COURTAL-124 | D25 | Decide which venues Courtal lists and how people pick one | Team | David Biris | Done | none |
| COURTAL-125 | E8-S5 | Build the level survey per sport | Team | unassigned | Done | none |
| COURTAL-127 | E8-S7 | Implement the level survey in the backend | Agent A | David Biris | Done | none |
| COURTAL-128 | E8-S8 | Build the level survey screens | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-127 |
| COURTAL-129 | E6-S5 | Show unleveled players, offer the survey and ask for location in Find a match | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-82 |
| COURTAL-130 | E3-S11 | Guide people through Find a match and Organise, and pick the venue with a search and a map | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-131 |
| COURTAL-131 | E3-S12 | Limit map loads per account per day | Agent A | David Biris | Done | none |
| COURTAL-133 | E7-S4 | Extend the national venue scrape to every town | Agent A | David Biris | To Do | COURTAL-19 |
| COURTAL-134 | E7-S5 | Load Romania's towns, communes and metropolitan areas | Agent A | David Biris | To Do | COURTAL-19 |
| COURTAL-135 | E7-S6 | Write the API contract for places and venues across the country | Agent A | David Biris | To Do | COURTAL-19 |
| COURTAL-136 | E7-S7 | Implement place search, location lookup and the player's place | Agent A | David Biris | To Do | COURTAL-134, COURTAL-135 |
| COURTAL-137 | E7-S8 | Turn the national scrape into Courtal venues | Agent A | David Biris | To Do | COURTAL-133, COURTAL-134 |
| COURTAL-138 | E7-S9 | Serve venues across the country | Agent A | David Biris | To Do | COURTAL-135, COURTAL-136, COURTAL-137 |
| COURTAL-139 | E7-S10 | Review the national venues | Team | unassigned | To Do | COURTAL-137 |
| COURTAL-140 | E7-S11 | Take the player's place from their location or a search | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-135 |
| COURTAL-141 | E7-S12 | Show venues across the country on the website | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-135, COURTAL-140 |

### M5 Public beta of the website

| Jira | Plan id | Title | Owner | Assignee | Status | Blocked by |
|---|---|---|---|---|---|---|
| COURTAL-22 | D8 | Decide how repeating games work | Team | David Biris | Done | none |
| COURTAL-23 | D9 | Decide what Courtal does with payments | Team | unassigned | Done | none |
| COURTAL-24 | D10 | Decide where Home feed content comes from | Team | David Biris | Done | none |
| COURTAL-26 | D12 | Decide where the volleyball pilot features go | Team | unassigned | To Do | none |
| COURTAL-29 | D15 | Settle data protection and the privacy policy | Team | unassigned | To Do | none |
| COURTAL-91 | E10-S1 | Implement repeating games in the backend | Agent A | David Biris | Done | COURTAL-22, COURTAL-58 |
| COURTAL-92 | E10-S2 | Build repeating games on the website | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-91 |
| COURTAL-93 | E10-S3 | Implement the cost split and payment requests in the backend | Agent A | David Biris | Done | COURTAL-23, COURTAL-68 |
| COURTAL-94 | E10-S4 | Build the cost split on the website | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-93 |
| COURTAL-95 | E10-S5 | Implement the Home feed in the backend | Agent A | David Biris | Done | COURTAL-24, COURTAL-89 |
| COURTAL-96 | E10-S6 | Build the Home feed on the website | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-95 |
| COURTAL-97 | E10-S7 | Implement bug reports in the backend | Agent A | David Biris | Done | COURTAL-35 |
| COURTAL-98 | E10-S8 | Build the bug report on the website | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-97 |
| COURTAL-101 | E11-S3 | Set up production and backups | Agent A | David Biris | Done | COURTAL-100 |
| COURTAL-102 | E11-S4 | Add monitoring and error tracking | Agent A | David Biris | To Do | COURTAL-100 |
| COURTAL-103 | E11-S5 | Harden security | Agent A | David Biris | Done | COURTAL-100 |
| COURTAL-104 | E11-S6 | Prepare privacy, terms and data retention | Team | unassigned | To Do | COURTAL-29 |
| COURTAL-105 | E11-S7 | Do a quality pass on the website | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-100 |
| COURTAL-106 | E11-S8 | Complete the beta launch checklist | Team | unassigned | To Do | COURTAL-101, COURTAL-104, COURTAL-105 |
| COURTAL-132 | D26 | Decide whether and when Google venue data is replaced | Team | unassigned | To Do | COURTAL-19 |

### M6 Mobile apps

| Jira | Plan id | Title | Owner | Assignee | Status | Blocked by |
|---|---|---|---|---|---|---|
| COURTAL-30 | D16 | Choose the mobile app technology | Team | unassigned | To Do | none |
| COURTAL-107 | E12-S1 | Prepare the backend for the mobile apps | Agent A | David Biris | To Do | COURTAL-30, COURTAL-101 |
| COURTAL-108 | E12-S2 | Plan and build the Android app | Agent B (to confirm with D16) | Marius Constantin MOLDOVAN | To Do | COURTAL-30, COURTAL-107 |
| COURTAL-109 | E12-S3 | Plan and build the iOS app | Agent B (to confirm with D16) | Marius Constantin MOLDOVAN | To Do | COURTAL-30, COURTAL-107 |

### m?

| Jira | Plan id | Title | Owner | Assignee | Status | Blocked by |
|---|---|---|---|---|---|---|
| COURTAL-126 | E8-S6 | Adjust levels from games, with trust | Team | unassigned | To Do | COURTAL-125 |
