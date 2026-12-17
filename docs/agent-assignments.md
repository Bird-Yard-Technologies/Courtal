# Agent assignments

Which agent takes which Jira issue. Generated from Jira by `python docs/backlog/create_jira_issues.py assignments`; regenerate it whenever issues are added or reordered. Jira (project `COURTAL`, board 34) is the live source for status; the status column below is a snapshot from 2026-12-16.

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

230 issues: 103 for agent A, 72 for agent B, 55 for the team.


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
| COURTAL-121 | D22 | Decide how games without a time appear to other players | Team | unassigned | Done | none |
| COURTAL-122 | D23 | Decide the title of the open games section in the Games list | Team | unassigned | Done | none |

### M4 Find and courts

| Jira | Plan id | Title | Owner | Assignee | Status | Blocked by |
|---|---|---|---|---|---|---|
| COURTAL-19 | D5 | Decide the cities at launch | Team | unassigned | Done | none |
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
| COURTAL-134 | E7-S5 | Load Romania's towns, communes and metropolitan areas | Agent A | David Biris | Done | COURTAL-19 |
| COURTAL-135 | E7-S6 | Write the API contract for places and venues across the country | Agent A | David Biris | Done | COURTAL-19 |
| COURTAL-136 | E7-S7 | Implement place search, location lookup and the player's place | Agent A | David Biris | Done | COURTAL-134, COURTAL-135 |
| COURTAL-137 | E7-S8 | Turn the national scrape into Courtal venues | Agent A | David Biris | To Do | COURTAL-133, COURTAL-134 |
| COURTAL-138 | E7-S9 | Serve venues across the country | Agent A | David Biris | To Do | COURTAL-135, COURTAL-136, COURTAL-137 |
| COURTAL-139 | E7-S10 | Review the national venues | Team | unassigned | To Do | COURTAL-137 |
| COURTAL-140 | E7-S11 | Take the player's place from their location or a search | Agent B | David Biris | In Progress | COURTAL-135 |
| COURTAL-141 | E7-S12 | Show venues across the country on the website | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-135, COURTAL-140 |
| COURTAL-142 | D27 | Decide who merges pull requests | Team | unassigned | Done | none |
| COURTAL-143 | D28 | Decide whether agents in David's sessions may work on the website | Team | unassigned | Done | none |
| COURTAL-152 | D29 | Answer the questions raised by the phase 1 research | Team | unassigned | Done | none |
| COURTAL-166 | P13-S1 | Write the API contract for email confirmation and safe Google linking | Agent A | David Biris | Done | COURTAL-152, COURTAL-47 |
| COURTAL-167 | P13-S2 | Confirm email addresses and link Google sign-in safely | Agent A | David Biris | Done | COURTAL-166, COURTAL-49, COURTAL-50, COURTAL-51 |
| COURTAL-168 | P13-S3 | Build email confirmation on the website | Agent B | David Biris | Done | COURTAL-166, COURTAL-54 |
| COURTAL-169 | P13-S4 | Write the API contract for reporting and blocking players | Agent A | David Biris | Done | COURTAL-152, COURTAL-66, COURTAL-74 |
| COURTAL-170 | P13-S5 | Implement reports, blocks and account suspension | Agent A | David Biris | Done | COURTAL-169, COURTAL-97 |
| COURTAL-171 | P13-S6 | Build Report and Block on the website | Agent B | David Biris | In Progress | COURTAL-169, COURTAL-72, COURTAL-76 |
| COURTAL-173 | P13-S8 | Write the API contract for leave, join and removal notifications and game reminders | Agent A | David Biris | Done | COURTAL-78 |
| COURTAL-174 | P13-S9 | Tell the organiser when a player leaves or joins, and the player when removed | Agent A | David Biris | Done | COURTAL-173 |
| COURTAL-175 | P13-S10 | Send a reminder before each game | Agent A | David Biris | Done | COURTAL-173, COURTAL-152 |
| COURTAL-176 | P13-S11 | Show every notification type in the settings, and the new chat messages | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-173, COURTAL-80 |

### M5 Public beta of the website

| Jira | Plan id | Title | Owner | Assignee | Status | Blocked by |
|---|---|---|---|---|---|---|
| COURTAL-22 | D8 | Decide how repeating games work | Team | David Biris | Done | none |
| COURTAL-23 | D9 | Decide what Courtal does with payments | Team | unassigned | Done | none |
| COURTAL-24 | D10 | Decide where Home feed content comes from | Team | David Biris | Done | none |
| COURTAL-26 | D12 | Decide where the volleyball pilot features go | Team | unassigned | Done | none |
| COURTAL-29 | D15 | Settle data protection and the privacy policy | Team | unassigned | To Do | none |
| COURTAL-91 | E10-S1 | Implement repeating games in the backend | Agent A | David Biris | Done | COURTAL-22, COURTAL-58 |
| COURTAL-92 | E10-S2 | Build repeating games on the website | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-91 |
| COURTAL-93 | E10-S3 | Implement the cost split and payment requests in the backend | Agent A | David Biris | Done | COURTAL-23, COURTAL-68 |
| COURTAL-94 | E10-S4 | Build the cost split on the website | Agent B | David Biris | Done | COURTAL-93 |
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
| COURTAL-132 | D26 | Decide whether and when Google venue data is replaced | Team | unassigned | Done | COURTAL-19 |
| COURTAL-153 | P12-S1 | Write the API contract for groups and fair sign-up | Agent A | David Biris | Done | COURTAL-26 |
| COURTAL-154 | P12-S2 | Implement groups and their members | Agent A | David Biris | Done | COURTAL-153, COURTAL-65 |
| COURTAL-155 | P12-S3 | Record attendance next to payments | Agent A | David Biris | Done | COURTAL-153, COURTAL-93 |
| COURTAL-156 | P12-S4 | Implement sign-up with deadlines for group games | Agent A | David Biris | In Progress | COURTAL-154, COURTAL-91 |
| COURTAL-157 | P12-S5 | Implement the rule for who plays | Agent A | David Biris | To Do | COURTAL-155, COURTAL-156 |
| COURTAL-158 | P12-S6 | Implement replacements in waves | Agent A | David Biris | To Do | COURTAL-156 |
| COURTAL-159 | P12-S7 | Build the group sheet and its members | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-153, COURTAL-73 |
| COURTAL-160 | P12-S8 | Build joining a group through its link | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-153, COURTAL-159, COURTAL-63 |
| COURTAL-161 | P12-S9 | Build the group's sign-up settings and link repeating games to it | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-159, COURTAL-92 |
| COURTAL-162 | P12-S10 | Build signing up for a group game | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-153, COURTAL-72 |
| COURTAL-163 | P12-S11 | Build the organiser's list for each game | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-153, COURTAL-73 |
| COURTAL-164 | P12-S12 | Build taking an offered spot | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-153, COURTAL-80 |
| COURTAL-165 | P12-S13 | Build the attendance and payments list | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-153, COURTAL-94 |
| COURTAL-172 | P13-S7 | Build the privacy, terms and contact pages and link them | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-104, COURTAL-29 |
| COURTAL-177 | P13-S62 | Show the group notification types in the settings and open the right sheet | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-153, COURTAL-80, COURTAL-159, COURTAL-160 |
| COURTAL-178 | P13-S12 | Agree the survey's shared shape and shared questions | Team | unassigned | To Do | COURTAL-152 |
| COURTAL-179 | P13-S13 | Write the API contract for context and follow-up questions in the survey | Agent A | David Biris | To Do | COURTAL-178 |
| COURTAL-180 | P13-S14 | Load surveys with context and follow-up questions | Agent A | David Biris | To Do | COURTAL-179 |
| COURTAL-181 | P13-S15 | Show context and follow-up questions on the survey screens | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-179 |
| COURTAL-182 | P13-S16 | Rewrite the tennis survey questions | Team | unassigned | To Do | COURTAL-180, COURTAL-181 |
| COURTAL-183 | P13-S17 | Rewrite the padel survey questions | Team | unassigned | To Do | COURTAL-180, COURTAL-181, COURTAL-152 |
| COURTAL-184 | P13-S18 | Rewrite the football survey questions | Team | unassigned | To Do | COURTAL-180, COURTAL-181 |
| COURTAL-185 | P13-S19 | Rewrite the basketball survey questions | Team | unassigned | To Do | COURTAL-180, COURTAL-181 |
| COURTAL-186 | P13-S20 | Rewrite the volleyball survey questions | Team | unassigned | To Do | COURTAL-180, COURTAL-181 |
| COURTAL-187 | P13-S21 | Check survey levels against real players | Team | unassigned | To Do | COURTAL-182, COURTAL-183, COURTAL-184, COURTAL-185, COURTAL-186 |
| COURTAL-188 | P13-S22 | Write the API contract for late cancelling, minimum players and players' levels | Agent A | David Biris | In Progress | COURTAL-153 |
| COURTAL-189 | P13-S23 | Record late cancelling in games outside a group | Agent A | David Biris | To Do | COURTAL-188, COURTAL-155 |
| COURTAL-190 | P13-S24 | Add a minimum to play and a sign-up reminder to group games | Agent A | David Biris | To Do | COURTAL-188, COURTAL-156, COURTAL-152 |
| COURTAL-191 | P13-S25 | Show the span of players' levels, order matches by it and add the requester's position | Agent A | David Biris | To Do | COURTAL-188 |
| COURTAL-192 | P13-S26 | Build the late time and leaving late on the website | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-188, COURTAL-73 |
| COURTAL-193 | P13-S27 | Build the minimum to play on the website | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-188, COURTAL-161 |
| COURTAL-194 | P13-S28 | Show players' levels on game cards, match results and join requests | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-188 |
| COURTAL-195 | P13-S30 | Set the preferred position per sport and preselect it when joining | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-90 |
| COURTAL-196 | P13-S31 | Let people choose the language by hand | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-46, COURTAL-199 |
| COURTAL-197 | P13-S32 | Ask a new player on Home to add a sport | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-70 |
| COURTAL-198 | P13-S33 | Build the notification list | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-152, COURTAL-78 |
| COURTAL-199 | P13-S34 | Write the API contract for account settings, a chosen language and a calendar file per game | Agent A | David Biris | To Do | COURTAL-166 |
| COURTAL-200 | P13-S35 | Change email and password while signed in, and keep a chosen language | Agent A | David Biris | To Do | COURTAL-199, COURTAL-167 |
| COURTAL-201 | P13-S36 | Build the Account sheet | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-199 |
| COURTAL-202 | P13-S37 | Serve a calendar file for each of my games | Agent A | David Biris | To Do | COURTAL-199, COURTAL-64 |
| COURTAL-203 | P13-S38 | Add "Add to calendar" to the game sheet | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-199 |
| COURTAL-204 | P13-S39 | Write the API contract for profile photos | Agent A | David Biris | To Do | COURTAL-152, COURTAL-169 |
| COURTAL-205 | P13-S40 | Upload and serve profile photos | Agent A | David Biris | To Do | COURTAL-204, COURTAL-170 |
| COURTAL-206 | P13-S41 | Build profile photos on the website | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-204 |
| COURTAL-207 | P13-S42 | Write the help page answers | Team | unassigned | To Do | none |
| COURTAL-208 | P13-S43 | Build the help page | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-207 |
| COURTAL-209 | P13-S44 | Write the API contract for keeping a late leaver in the cost split | Agent A | David Biris | To Do | COURTAL-152, COURTAL-188 |
| COURTAL-210 | P13-S45 | Keep a late leaver in the cost split | Agent A | David Biris | To Do | COURTAL-209, COURTAL-93, COURTAL-189 |
| COURTAL-211 | P13-S46 | Build including a late leaver in the cost split | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-209, COURTAL-94 |
| COURTAL-212 | P13-S47 | Write the API contract for notes for players | Agent A | David Biris | To Do | COURTAL-152, COURTAL-56 |
| COURTAL-213 | P13-S48 | Store notes for players | Agent A | David Biris | To Do | COURTAL-212 |
| COURTAL-214 | P13-S49 | Show notes for players | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-212 |
| COURTAL-215 | P13-S50 | Interview organisers and players in each sport | Team | unassigned | To Do | none |
| COURTAL-216 | P13-S51 | Collect venue surface, cover, lights and booking rules | Team | unassigned | To Do | COURTAL-137 |
| COURTAL-217 | P13-S52 | Choose the numbers that show how the beta is going | Team | unassigned | To Do | none |
| COURTAL-218 | P13-S53 | Compute the beta numbers each week | Agent A | David Biris | To Do | COURTAL-217 |
| COURTAL-219 | E21-S1 | Write the venue calendar API contract for the WhatsApp booking bot | Agent A | David Biris | Done | COURTAL-221 |
| COURTAL-221 | D30 | Decide whether Courtal takes court bookings through a WhatsApp bot | Team | unassigned | Done | none |
| COURTAL-222 | E21-S2 | Write the API contract for the WhatsApp bot's addresses | Agent A | David Biris | Done | COURTAL-221 |
| COURTAL-223 | E21-S3 | Receive and send WhatsApp messages | Agent A | David Biris | Done | COURTAL-222 |
| COURTAL-224 | E21-S4 | Book a court in a WhatsApp chat | Agent A | David Biris | Done | COURTAL-223, COURTAL-219 |
| COURTAL-225 | E21-S5 | Build the venue calendar at management.courtal.ro | Team | unassigned | Done | COURTAL-219 |
| COURTAL-226 | E21-S6 | Connect the bot to the venue calendar and try it on phones | Agent A | David Biris | Done | COURTAL-224, COURTAL-225 |
| COURTAL-227 | D31 | Decide whether the venue calendar is built inside the Courtal app | Team | unassigned | Done | COURTAL-221 |
| COURTAL-228 | D32 | Decide whether venue bookings survive the launch reset | Team | unassigned | Done | COURTAL-227 |
| COURTAL-230 | D33 | Decide how bookings that need the venue's approval work | Team | unassigned | To Do | none |
| COURTAL-231 | E22-S1 | Write the API contract for the venue calendar | Agent A | David Biris | To Do | COURTAL-227 |
| COURTAL-232 | E22-S2 | Add the management part of the website | Agent B | Marius Constantin MOLDOVAN | Done | COURTAL-227 |
| COURTAL-233 | E22-S3 | Store courts, hours and bookings, with no double bookings | Agent A | David Biris | To Do | COURTAL-231 |
| COURTAL-234 | E22-S4 | Create the management accounts for a venue | Agent A | David Biris | To Do | COURTAL-233 |
| COURTAL-235 | E22-S5 | Sign in to the calendar with Courtal's sign-in page | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-232, COURTAL-231 |
| COURTAL-236 | E22-S6 | Build the bookings API for the calendar's screens | Agent A | David Biris | To Do | COURTAL-234 |
| COURTAL-250 | E22-S20 | Build the settings API for courts, hours and WhatsApp | Agent A | David Biris | To Do | COURTAL-234 |
| COURTAL-237 | E22-S7 | Build the day view and the quick check | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-235 |
| COURTAL-238 | E22-S8 | Build the side panel for new bookings, editing and blocking | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-237 |
| COURTAL-239 | E22-S9 | Build the week view | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-238 |
| COURTAL-240 | E22-S10 | Find a booking by name or phone | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-237 |
| COURTAL-241 | E22-S11 | Build the courts in Setări | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-235 |
| COURTAL-242 | E22-S12 | Set opening hours, closed days and WhatsApp bookings | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-241 |
| COURTAL-243 | E22-S13 | Let the WhatsApp bot book into the calendar | Agent A | David Biris | To Do | COURTAL-233, COURTAL-224 |
| COURTAL-244 | E22-S14 | Tell the bot when the venue changes a WhatsApp booking | Agent A | David Biris | To Do | COURTAL-236, COURTAL-243 |
| COURTAL-251 | E22-S21 | Remove the old setup for a calendar on another server | Agent A | David Biris | To Do | COURTAL-243, COURTAL-244 |
| COURTAL-252 | E22-S22 | Write the launch reset script | Agent A | David Biris | To Do | COURTAL-228, COURTAL-234 |
| COURTAL-245 | E22-S15 | Make the calendar work on phones and tablets | Agent B | Marius Constantin MOLDOVAN | To Do | COURTAL-239, COURTAL-240, COURTAL-242 |
| COURTAL-246 | E22-S16 | Put the calendar online at management.courtal.ro | Agent A | David Biris | To Do | COURTAL-235 |
| COURTAL-247 | E22-S17 | Check everything together for the first pitch | Team | unassigned | To Do | COURTAL-238, COURTAL-242, COURTAL-244, COURTAL-246, COURTAL-250 |
| COURTAL-248 | E22-S18 | Let the venue approve WhatsApp bookings | Team | unassigned | To Do | COURTAL-230, COURTAL-238, COURTAL-244 |
| COURTAL-249 | E22-S19 | Add bookings that repeat every week | Team | unassigned | To Do | COURTAL-238 |
| COURTAL-253 | D34 | Decide whether the WhatsApp bot understands plain messages with a language model | Team | unassigned | Done | none |
| COURTAL-254 | E21-S7 | Understand booking messages with a language model | Agent A | David Biris | In Progress | COURTAL-253, COURTAL-224 |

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
