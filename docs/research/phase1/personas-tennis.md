# Tennis personas for Courtal

Desk research, personas, a test of the tennis level survey, and what it means for the app. Written 15 December 2026 for the team. Tennis is Courtal's lead sport, but no tennis player or organiser has been interviewed yet, so everything here is a hypothesis to check.

## 1. Sources and confidence

### How to read this

- **How common:** findings are tagged *one-off* (one source), *recurring* (2 to 4 independent sources) or *very common* (5 or more, or the default everywhere I looked). The tags describe this sample, not the world.
- **Paraphrased:** there are no long quotes. Numbers are only those the sources give.
- **From a search summary:** a few sources could not be opened (403 errors or pages built in the browser). Where a point comes only from a search engine's summary of a page, it says so.
- **Gaps:**
  - **Reddit and Facebook could not be reached.** Romanian tennis groups most likely live in Facebook and WhatsApp groups, so the Romanian player's own voice is missing.
  - **No interview.** The only first-hand Cluj material is the venue talks of 23 November 2026 (`kit/docs/research/sinteza-discutii-baze-cluj.md`), which include six tennis venues.
  - **Prices:** I found no current, reliable court prices for Cluj. Older Romanian articles give prices from 2014 and earlier, so none are used here.
- **Most of the rules found are from the UK, the US and Playtomic.** The European examples are the LTA (UK), the German federation's LK system, Playtomic and MATCHi. The Romanian ones are Sportya and the venue talks.

### What the research found

**Finding a partner**
- **Partners come from clubs, leagues, apps and regulars at the same court and time.** The LTA sends people to its leagues, its Play Tennis app communities, free park sessions, group classes, or a club that pairs players of a similar level. *Very common.* (LTA, grass.camp, Meetup)
- **Reliability matters more than strength.** A partner who always turns up beats a stronger one who cancels; a big level gap means nobody has fun and there is no second game. *Recurring.* (grass.camp, Doyouplay, Playy listing)
- **Partner apps are many and thin.** TennisPAL, Play Tennis, Tennis Round, GTN, UTR Sports, Kort, TennisWin, SmatchMe, Tennistry. Several limit free use (TennisPAL: one search a day) or exist only in a few cities (Spin). Reviews mention crashes and empty areas. *Very common.* (grass.camp, App Store listings)
- **Doubles:** clubs often take sign-ups one by one and put people on a court of four, or run round robins where partners change each round; some services match doubles partners for a fee. *Recurring.* (club pages in the UK, New Zealand, Canada; Metro Boston Tennis League)

**Ladders and leagues**
- **Box leagues are the European standard for amateurs.** The LTA's Local Tennis Leagues group players by World Tennis Number into small groups; each pair arranges its own match within a round of several weeks, shares the court cost, both bring balls, and the winner reports the score. *Recurring.* (LTA rules, UTR Flex, TennisPAL Flex)
- **Ladders** use challenges: a challenged player answers within 48 hours, a challenge lapses after 7 days, a no-show is a loss. *Recurring.* (ladder rule pages)
- **Romania:** Sportya runs amateur tennis and padel tournaments, friendly matches and weekly national rankings per level, for Romania and some events in Bulgaria. Its levels run from 4 to 9, separately for singles and doubles, and move with results. Its predecessor circuit, Tenis Partener, had about 4,000 players in 73 clubs and 43 cities in 2010, with a leg in Cluj. *Context.* (sportya.net, Jurnalul 2010, ProSport 2014)
- **Cluj:** I found no public amateur ladder or league page for Cluj. Two Cluj venues in our seed book through Sportya and Booksport (`kit/data/seed.json`).

**No-shows and cancellations**
- **24 hours' notice is the norm.** Under that, the match may be a walkover and the player who cancelled pays the unused court (LTA). In UTR Flex, under 12 hours may be a default and under an hour usually is. Playtomic open matches lock 24 hours before. *Very common.*
- **Lateness:** 30 minutes late is a walkover in LTA and UTR rules; Playtomic counts 10 minutes late or leaving 10 minutes early as reportable (search summary). *Recurring.*
- **Penalties:** a no-show reimburses half the court (TennisPAL); three protests or conduct reports lead to a ban (UTR Flex); on Playtomic a no-show can be reported and the result is voided so no level changes (search summary). *Recurring.*
- **Weather:** rain before a match means the whole match is rescheduled (LTA). *One-off,* but every outdoor clay court has the problem.
- **Cluj venues:** Unirea refunds a tennis booking cancelled at least 6 hours before; Clujana and Hoia let people book without paying, and people who paid call to move the hour; no venue has a fix for empty hours. *First-hand, venue talks.*

**Paying**
- **Players split the court and each brings a can of new balls.** In TennisPAL the winner keeps the second can. *Very common.*
- **The person who books pays the venue,** then collects. Venues take online card payment (Clujana via Netopia), payment at the desk, or a subscription (abonament). Ciprian Porumb has two courts and many subscriptions; Enjoy sees the same people constantly. *First-hand, venue talks.*
- **Prepaying as a no-show deterrent** is how Playtomic works. Courtal cannot do this (D9).

**Levels**
- **NTRP (US):** 1.0 to 7.0 in half steps; most club players are 2.5 to 4.0. Self-rating uses descriptions, but the USTA sets minimum levels from past competition and age (a former college or ranked junior cannot rate low), and says players new to tennis with competitive experience in another racket sport should not rate below 3.0. If you are between two levels, pick the lower one. Underrating is punished in leagues. (USTA guidelines PDF, March 2025; NTRP characteristics)
- **UTR:** 1 to 16.5, from match results only, the same for men and women; separate singles and doubles ratings, which often differ by more than 1.0. (tennisnerd, UTR support)
- **WTN (ITF):** 40 (beginner) to 1, from results, separate for singles and doubles, used by the LTA, USTA and 170 or more countries. New players start at low confidence. (LTA, ITF, USTA)
- **ITN (older ITF):** 10 to 1, set by an on-court test of depth, accuracy, serve and mobility. (ITF assessment guide, search summary)
- **Germany:** LK 25 to 1; hobby players are LK 22 to 25 and need a first placement. (WTB Hobbyrunde 2026, search summary)
- **MATCHi:** 1 to 10 with plain descriptions; level 3 sustains slow rallies, level 6 handles baseline rallies and may enter local tournaments.
- **Playtomic:** 0 to 7, a starting questionnaire, then each competitive match moves the level, more while reliability is low. An open match takes players from 0.25 below to 0.75 above the first player's level; others can decline someone outside it (search summary).
- **Comparison with Courtal's 0 to 7:** there is no official conversion between any of these, and published tables disagree (tennisnerd, Bounce converter, UTR support). For the test in section 3 I used my own rough anchor: NTRP 2.5 is about 1.8 to 2.0 on our scale, 3.0 about 2.5 to 2.8, 3.5 about 3.2 to 3.5, 4.0 about 3.9 to 4.2, 4.5 about 4.5 to 4.8, 5.0 about 5.2, and 5.5 and up about 5.8 and higher. **This anchor is an assumption.**

**How players misjudge their level**
- **Ego and old reputation:** players want a higher number, and former players rate themselves at the level they had decades ago. Others claim a lower level to win easily. (New York Tennis Magazine, 2025; Palo Alto TC)
- **Match play hides weaknesses and practice flatters:** rallying with a friend is not a scored match. (New York Tennis Magazine; NTRP descriptions)
- **Doubles is a different game:** singles is played from the baseline, doubles needs net play; players should rate on the format they play best. (computerratings blog, Palo Alto TC, UTR)
- **Women and men:** ratings are compared within the same sex; a woman generally needs to be half a point to a point higher to be evenly matched with a man (Palo Alto TC). *One-off.*

**Clay and hard courts**
- **Romania is a clay country.** Most courts are clay, hard courts are rare; a 2014 club president called clay easier for learning because it is slower (ProSport). A former national player said hard courts can be counted on one hand (sport.ro, about 2022).
- **Clay is slower with a higher bounce, longer rallies and an advantage for baseliners;** hard courts bounce truer and favour big serves (Red Bull, On). So a level earned on clay transfers to hard courts imperfectly.
- **Winter:** courts are covered with balloons or played indoors, at a much higher price (ProSport, search summary). Cluj venue details on covered courts were not found.

**Coaches**
- **Adults are grouped by level when they book a class** (beginner, intermediate, advanced, and "rusty rackets" for returning players) and match play is part of the sessions (LTA, club pages). *Recurring.*
- **A beginner needs about 9 to 10 lessons before playing with a friend** (one Bucharest club, 2014). *One-off.*
- How coaches pair students as hitting partners was not described anywhere I looked.

## 2. Personas

Names are invented. No persona is a real person.

### Radu, the after-work singles player

> Wants a match tonight against someone at his level, not a warm-up.

- **Who:** 34, works in IT in Cluj-Napoca. Plays singles once or twice a week, April to October, on clay. About NTRP 3.5 (about 3.3 on our scale).
- **Partners:** two or three regulars from work and an old club. When they travel or get injured, he has no game.
- **Court:** books it himself online in the evening (Clujana or Unirea style) and pays up front; splits it 50/50; each brings a can of balls.
- **What he wants:** one partner, at his level, for a given evening slot, found within an hour or two; a real match with the score kept.
- **What hurts:**
  1. A cancellation on the day leaves him with a paid court.
  2. A partner far from his level: either a beginner who cannot rally or someone who crushes him. Neither wants a second game.
  3. He cannot judge a stranger's level from a label like "Intermediate".
- **Yes if** Courtal finds a close match for tonight and tells him clearly who is coming. **No if** it shows him players two levels away, or charges to search.
- **Based on:** LTA partner page and league rules, UTR and TennisPAL flex league rules, grass.camp, Playtomic open matches, the Cluj venue talks.
- **Confidence:** medium on the needs (consistent across many sources); low on the Cluj details (no Cluj player interviewed).

### Ioana, the doubles organiser

> Keeps a Saturday four going every week, and the pairs even.

- **Who:** 48. Runs a weekly doubles game for a pool of about 8 to 10 regulars, of whom 4 play each time. Plays too.
- **Court:** a season subscription for one court at a small club that books by phone and keeps many subscriptions (Ciprian Porumb style). She pays up front and collects per game in cash or by transfer.
- **How she runs it:** a WhatsApp message on Wednesday, the first four to confirm play, she pairs them so the teams are even and rotates partners.
- **What hurts:**
  1. A dropout on Friday night: she messages the pool and waits. Three people means "Canadian doubles" or no game.
  2. Uneven pairs make a one-sided game, and people stop coming.
  3. Collecting money is a small pain, as for the volleyball organiser.
  4. Winter: fewer courts, higher prices, or a break.
- **Yes if** Courtal fills the fourth spot from her pool first, then from people near her group's level, and the group stays hers. **No if** it opens her game to strangers without her say.
- **Based on:** the venue talks (subscriptions, the same people every week, Unirea promoting free hours in a WhatsApp group), club social tennis pages (individual sign-up to a court of four, round robins with changing partners), and the volleyball organiser interview, whose group pattern D12 brings into the beta.
- **Confidence:** medium-low. The pattern is common in clubs abroad; no Cluj tennis organiser has confirmed it.

### Cristina, the box league organiser

> Runs a spring-to-autumn league for 30 players from a spreadsheet.

- **Who:** 40, a club member who volunteers, or the admin of an informal group of 20 to 40 players.
- **How it works:** rounds of 4 to 6 weeks; groups of 5 or 6 by level; players arrange their own matches, share the court, bring balls, give 24 hours' notice or lose by walkover, and 30 minutes late is a walkover. The winner sends her the score; she updates the table and moves people up or down between rounds.
- **What hurts:**
  1. Chasing matches that were never arranged.
  2. Disputes over walkovers and late cancellations.
  3. Placing new players in the right group.
- **Yes if** an app keeps the groups, the deadlines and the scores. **No if** it charges each player, or needs her to retype everything.
- **Based on:** LTA Local Tennis Leagues rules, UTR Flex and TennisPAL Flex rules, ladder rule pages, Sportya's rankings per level.
- **Confidence:** low for Cluj (no public Cluj league found); high that this is how amateur leagues run in Europe. Courtal has no league feature (section 4).

### Mihai, the returning former junior

> Still hits a good ball, plays rarely, and hates being put with beginners.

- **Who:** 41. Trained for years at a club as a teenager and was licensed (legitimat) for junior federation tournaments. Stopped at 18. Now plays a few times a month with old friends.
- **What he wants:** hits with strong players, at short notice, a few times a month.
- **What hurts:** apps that judge him by how often he plays now; on the other hand, he also rates himself as the junior he was.
- **Based on:** USTA guidelines (past competition sets a minimum level, adjusted by age), New York Tennis Magazine on outdated self-image, Romanian club and federation context.
- **Confidence:** medium. Player A in the simulation.

### Elena, the adult beginner from lessons

> Can rally slowly with her coach, and wants to play outside lessons.

- **Who:** 29. Started lessons two months ago, once a week. Her coach says she can now keep slow rallies going. Her friends play padel and invite her.
- **What she wants:** other beginners to play with between lessons, without slowing anyone down; later, doubles with friends.
- **What hurts:** fear of being the weak one; she cannot judge her level and her coach's words ("good progress") do not map to any scale.
- **Her coach:** groups adults by level and sometimes pairs students; whether coaches would use Courtal is unknown.
- **Based on:** LTA adult coaching pathway and club level guides, MATCHi levels 1 to 3, the 2014 Bucharest article on lessons, USTA on racket sport experience.
- **Confidence:** medium-low. Player H in the simulation.

## 3. Simulation: the tennis survey against ten invented players

**Method.** A copy of the volleyball test, adapted to tennis: `simulate_tennis.py` (in this folder) loads `docs/level-survey.py` from the repository read-only, points its `main()` at a temporary folder, and scores each player with the real `survey("tennis")` and `score()`. The "true" level is what an experienced coach would give after watching a match. It is **an assumption for the test**, using the rough NTRP anchor in section 1, not a measurement. The answers are chosen the way that person would self-report.

Run: `python simulate_tennis.py C:/BirdYard/Projects/Courtal/Courtal`. Output saved in `simulate_tennis.out.txt`.

The last column shows which D24 game ranges the player would match (Beginner 0 to 3, Intermediate 2 to 5, Advanced 4 to 6), with the true level and with the survey's.

| Player | How they self-report | True | Survey | Diff | Ranges matched: true / survey |
|---|---|---|---|---|---|
| A. Former licensed junior, now plays monthly with friends | Honest skills, but plays rarely and only with friends | 4.6 | 4.0 | -0.6 | Int, Adv / Int, Adv |
| B. Padel player for 2 years, tennis for 6 months | Says Intermediate; padel volleys make him pick a strong net answer | 1.8 | 2.6 | +0.8 | Beg / Beg, Int |
| C. Weekly hitter who never keeps score | Over-confident: says Advanced, rates his rally as fast and spun | 2.5 | 3.5 | +1.0 | Beg, Int / Int |
| D. Clinic and club doubles twice a week for 4 years | Modest: says Beginner | 3.3 | 3.2 | -0.1 | Int / Int |
| E. Doubles specialist, 55, serve and volley | Position-specific: top net and placed serve, weak rally | 3.4 | 3.9 | +0.5 | Int / Int |
| F. Coached for 10 years as a child, back after 15 years | Out of practice: answers years and coaching from long ago | 2.6 | 3.2 | +0.6 | Beg, Int / Int |
| G. Amateur weekend tournament regular, trains with a coach | Says "I compete regularly" | 4.3 | 4.5 | +0.2 | Int, Adv / Int, Adv |
| H. Adult beginner, 6 lessons | Honest; lessons count as "training now" | 0.8 | 1.4 | +0.6 | Beg / Beg |
| I. Steady baseliner, 3 times a week, never at the net | Says Advanced; weakest net answer | 3.8 | 3.3 | -0.5 | Int / Int |
| J. Former licensed senior in national club competitions | Accurate | 5.5 | 5.4 | -0.1 | Adv / Adv |

**3 of 10 within 0.3; 7 miss by more than 0.3.** Three misses (B, C, F) change which games the player is matched with; the other four stay in the same ranges, because D24's ranges are wide.

### Why each one misses

- **A, -0.6, former junior playing rarely.** Plays monthly (2.3) and only with friends (2.0) pull the average down, though his skills and coaching answers are high. The survey measures how much he plays now, not the highest level he reached. Also, his true level is itself uncertain: a rusty former junior varies a lot from day to day.
- **B, +0.8, padel convert.** "Intermediate" (3.0, weight 2) and the net answer "I come in on purpose and finish with volleys" (4.8, weight 2) are padel skills that he reports as tennis. The 1-year cap (3.0) does not bite. Note: USTA says new players with competitive racket-sport experience should not rate below NTRP 3.0 (about 2.6 here) because they improve fast, which would make the survey right and my assumption wrong; B is recreational, not competitive, so I kept 1.8.
- **C, +1.0, over-confident hitter.** "Advanced" (4.5) and "I change pace and spin and hold long, fast rallies" (4.8) are judged against a friend in practice. Nothing asks whether he plays scored matches; "Only games with friends" caps at 4.9, too high to help. This is the miss that matters most: he loses the Beginner games he belongs in.
- **E, +0.5, doubles specialist.** The top net answer (6.2) and a placed serve (4.8) lift him; one weak rally answer cannot offset two strong doubles skills. Judged on doubles alone, his level might be close to 3.9, so whether this is a miss depends on whether a tennis level is for singles or doubles (open question 1).
- **F, +0.6, returning after 15 years.** "More than 5 years" (4.5) and "for years at a club" (5.0) describe his childhood. Nothing asks how recent it was.
- **H, +0.6, lessons-only beginner.** "Yes, I train now" (3.5) and "Every week" (3.3) are worth more than his skills (0.5 to 2.0). Weekly lessons look like weekly play. No answer caps a player who has never played a set.
- **I, -0.5, baseliner.** "I hardly ever go to the net" (0.5, weight 2) drags down a steady rally and a decent serve. The net question measures a style as much as a level; on clay many 3.5 to 4.0 players rarely come in.

### What this test does not show

- The true levels are my assumptions. The test shows **where the survey and an expert can disagree, and why**, not how often. The real check is a coach rating 10 to 20 people who took the survey (open question 9).
- With D24's wide game ranges, a 0.5 error rarely changes the games a player matches. It matters more for singles, where two players face each other, and later for COURTAL-126.

## 4. Organise findings

What each persona needs, what Courtal does today (spec, decisions, backlog), and what is proposed. Owners: backend (agent A), web (agent B), team. Nothing here moves money (D9), shows an untimed game publicly (D22) or stores Google data (D5, D25). Where an idea needs a decision changed, it is listed as an open question instead.

| # | Need (persona) | Courtal today | Proposal | Owner |
|---|---|---|---|---|
| 1 | A singles partner close to my level (Radu, Mihai) | Game levels are four fixed ranges (D24); Intermediate spans 2 to 5. Find a match matches when my level is inside the range (D7). In a 2-player game a 2.1 and a 4.9 both match. The game sheet already lists players with their level (spec 4.10). | Keep the rule, but **sort** tennis singles results in Find a match and the Games list by how close the organiser's level is to mine, so the closest comes first. Sorting does not change who matches. A narrower range for singles needs D24 changed: open question 2. | backend |
| 2 | Know who is coming before saying yes (Radu, Ioana) | The organiser sees each request's name, position and level and accepts or declines (spec 4.11, D2). Strangers always need approval. | No change. For singles, show the requester's level next to the organiser's own on the request row, so the gap is visible at a glance. | web |
| 3 | A late dropout should not leave the others paying (Radu, Ioana) | A player can leave at any time; the spot reopens and the organiser is told (E4-S3, `leaveGame`). The cost split divides the price by the filled spots (spec 5, E10-S3), so a late leaver drops out and the others pay more. | (a) The organiser sets a notice time for the game (24 hours suggested, the European norm). Leaving inside it shows a confirm dialog that says so, and the organiser sees "Left late". (b) The organiser may keep a late leaver in the payment list. Courtal still only sends requests (D9). (b) changes the spec's cost split rule: open question 3. | backend+web |
| 4 | Fill the fourth spot fast (Ioana) | The organiser can open free spots to everyone; matching runs again when a game gets a free spot back and tells matching requests (E6-S2). F4 "replacements in waves" is in the beta (D12), its stories not yet written. | Write the F4 stories so they cover tennis doubles: when an accepted player leaves within 48 hours, the organiser gets one action, "Find a replacement": first the group or the people they played with (E3-S10) inside the game's range, then the public. | team |
| 5 | A pool of 8 to 10 for 4 spots, every week (Ioana) | Weekly games carry the roster over and each player confirms each week; the invite goes out 3 days before (D8). F1 permanent group, F2 rotation and F3 deadlines are in the beta (D12), stories not written. | When writing F1 to F3, include the case of a pool larger than the spots, with first-to-confirm or rotation, and test it on a tennis doubles group as well as volleyball. | team |
| 6 | Even pairs in doubles (Ioana) | Tennis doubles has 4 generic "player" spots (seed); no teams. | Low priority: let the organiser show who plays with whom in the organiser sheet and the chat. Ask the team before building. | team |
| 7 | Clay or hard, covered in winter, lights (Radu, Ioana) | Venues hold sports, booking method, location, phone, booking link and photos (V12, seed). No surface, no covered court, no floodlights. Most Romanian courts are clay; in winter only covered courts work. | Collect surface (clay, hard, other), covered in winter (yes or no) and floodlights for tennis venues during the venue review (E7-S10). Add them as optional venue fields, show them on the venue sheet and as a filter on Courts. | backend+web |
| 8 | Rain on an outdoor clay court (Radu, Ioana) | The organiser can cancel (players are told) or edit the day and time; players already in keep their spots (E3-S3). | Add "Rained off" as a cancel reason, so that a later dropout history (F8, not decided) never counts it against anyone. Low priority. | backend+web |
| 9 | A level that follows results (Radu, Cristina, Mihai) | Survey level only; adjusting from games and trust are COURTAL-126, To Do (D24, D11). | For COURTAL-126, use tennis's objective result: after a singles game, ask both players for the set scores and treat a score both confirm as an input, as UTR, WTN, Playtomic and Sportya do. Needs the team's design of COURTAL-126. | team |
| 10 | Singles and doubles are different games (Ioana, E in the test) | One level per sport (D24). The default tennis format is doubles (seed). UTR, WTN and Sportya keep separate singles and doubles levels. | Open question 1. Meanwhile the survey asks which format the player mostly plays (section 5) and the backend stores the answer, without changing the score. | team |
| 11 | Ladders and box leagues (Cristina) | Nothing in the spec, decisions or backlog. Sportya already runs Romanian amateur rankings and friendlies. | Not for the beta. Open question 5. If ever, it builds on F1 groups and on recorded scores (row 9). | team |
| 12 | Beginners finding beginners (Elena) | Unleveled players match Beginner games only and are asked to take the survey (D7). Beginner covers 0 to 3. | No change in matching. The survey fix for lessons-only players (section 5, change 9) keeps her near 1 instead of 1.4. | backend |
| 13 | Coaches pairing students or filling a cancelled lesson (Elena's coach) | Not in Courtal; paid lessons are outside the spec. | Do not build. Open question 8. | team |
| 14 | Things that already fit | Lengths of 60, 90 and 120 minutes (best of three needs about 2 hours, LTA); private by default; strangers need approval (D2); no contact details shown; payment requests with Revolut, transfer or cash (D9); the group chat for "who brings balls". | Nothing to change. | team |

## 5. Survey changes

Proposed changes to the tennis questions in `docs/level-survey.py`, described by what a player can observe. No scoring values here; the team and agent A set them after the team agrees on the wording. Each change names the players in section 3 it should help.

1. **Ask which game first:** "What do you mostly play? Singles / Doubles / Both." Stored with the level. It does not change the score until open question 1 is settled. (E)
2. **Anchor every answer to a scored match.** One line on the first screen: "Think of a normal match, with the score kept, against someone at your level. If you are between two answers, pick the lower one." The second sentence is USTA's own rule. (C, B)
3. **Replace the label question.** "Beginner, Intermediate, Advanced" invites the over-rating seen in B and C and repeats what the skill questions measure. Replace it with what the player's matches look like:
   - I take lessons and have not played a full set yet.
   - I play sets with friends; most points end after a few shots.
   - I play sets regularly; most points are rallies of several shots.
   - I play matches in a club, a league or amateur tournaments.
   - I play licensed (legitimat) competitions.
4. **Rally: count shots and say what happens under pace.**
   - I rarely keep the ball in for more than two or three shots.
   - From the back of the court, I keep a slow rally going for a few shots.
   - I keep a medium-paced rally going for ten shots or more, and can send it to my opponent's backhand when I want.
   - I change pace, spin and depth on purpose, and rarely miss a medium-paced ball.
   - I hold fast rallies and finish points with deep or angled shots.
5. **Serve: what happens in a service game.**
   - I often double fault, or serve underarm.
   - My first serve is soft; I double fault in many service games.
   - I have a reliable second serve; double faults are rare.
   - I place my first serve and use spin on my second.
   - My serve wins free points against good players.
6. **Net: ask what the player can do when they have to, not what they choose.** "When you are drawn to the net or have to volley..." with answers from "I usually miss" to "I finish with volleys and smashes". Add "I stay back by choice, but I can volley a slow ball" as a middle answer, so a baseliner is not marked down for a style. (I, B)
7. **A doubles question, shown to doubles and both players:** "In doubles..."
   - I am not sure where to stand.
   - We play one up and one back.
   - I know where to stand when we serve and when we receive, and I move with my partner.
   - We switch between attacking side by side at the net and defending, and I poach when it is on.
   (These follow NTRP's doubles descriptions at 2.0, 3.0, 3.5 and 4.0.) (E)
8. **Recency:** "When did you last play at least once a week for a few months? This year / 1 to 3 years ago / More than 3 years ago / More than 10 years ago." Years and coaching from long ago then count for less. (F, A)
9. **A lessons-only check:** "Have you played a full set with the score kept?" A "No" keeps the level in the lowest bands, whatever the lessons and frequency answers. (H)
10. **Highest level ever, separate from today, in Romanian terms:**
    - Only with friends.
    - Lessons or a club group.
    - Amateur tournaments or leagues (for example Sportya).
    - Licensed (legitimat) at a club, junior tournaments.
    - Licensed as a senior, national or international competitions.
    This replaces "What kind of matches do you play?", which mixes today with the past and uses "federation" and "pro" in ways Romanian players read differently. (A, J)
11. **Split coaching:** "Lessons as an adult" is different from "trained at a club for years as a junior". Ask what kind and how long ago. (H, F)
12. **Other racket sports:** "Do you play another racket sport? Padel / Squash / Badminton / Table tennis / No." Then: "Answer the next questions for tennis only." Padel volleys and walls should not count as tennis net play; whether racket experience should raise a beginner's level (as USTA says) is open question 11. (B)
13. **Surface is context, not level:** do not add it to the survey. A preference for clay, hard or covered courts belongs in Find a match once venues carry it (section 4, row 7).

## 6. Open questions

1. **Is a tennis level for singles, doubles or both?** D24 gives one level per sport. UTR, WTN and Sportya keep two. The default tennis format in Courtal is doubles.
2. **Should tennis singles have a narrower level range than D24's four ranges?** Playtomic uses 0.25 below to 0.75 above the first player. This would change D24.
3. **Late leaving and the cost split:** may the organiser keep a late leaver in the payment list? This changes the spec's rule (price divided by filled spots); it does not touch D9, since Courtal still moves no money. Who sets the notice time, and is 24 hours the right default for Cluj?
4. **Scores for COURTAL-126:** should tennis games record set scores that both players confirm, as input to adjusting levels?
5. **Ladders and leagues:** ever in scope? Sportya already runs Romanian amateur rankings, friendlies and tournaments.
6. **F1 to F5 stories (D12):** will they be written for any sport, including a tennis doubles pool larger than four spots?
7. **Venue surface, covered courts and lights:** may the team collect them during E7-S10, and do Cluj clubs cover courts in winter?
8. **Coaches:** may coaches use Courtal to pair students or fill group sessions? Paid lessons are outside the spec.
9. **Validation:** interview 3 to 5 Cluj tennis players and 1 or 2 organisers (the groups are on Facebook and WhatsApp, which desk research cannot reach), and ask a coach to rate 10 to 20 people who took the survey.
10. **The NTRP anchor** in section 1 is ours. Should Courtal ever show "about NTRP x"? I suggest not: there is no official conversion.
11. **Padel and other racket sports:** should experience in them raise a tennis beginner's starting level, as USTA's rule does, or only be noted?
12. **Women and men in one range:** one source says a woman needs half a point to a point more to be evenly matched with a man. Does Courtal leave this to the players, as now?

## 7. Sources

Repository (read only):
- `kit/docs/01-product-spec.md`, `kit/data/seed.json`, `kit/docs/research/sinteza-discutii-baze-cluj.md`, `kit/docs/research/features-interviu-mircea-volei.md`
- `docs/decisions.md` (main, including D12, D22, D23, D27), `docs/level-survey.py`, `docs/agent-assignments.md`, `docs/backlog/03-games-chat-notifications.md`, `docs/backlog/04-find-courts-profile-extras-launch-mobile.md`
- `api/openapi.yaml` (`leaveGame`), `backend/src/main/resources/db/migration/V12__venue_details.sql`

Levels and ratings:
- USTA General Experience Player Guidelines, March 2025: https://www.usta.com/content/dam/usta/2025-pdfs/general-experience-player-guidelines-3-5-25-.pdf
- USTA, Understanding NTRP ratings: https://www.usta.com/en/home/coach-organize/tennis-tool-center/run-usta-programs/national/understanding-ntrp-ratings.html
- NTRP characteristics (copy): https://www.cis.umassd.edu/~hxu/alink/UICTennis/NTRP.html
- Tennisnerd, rating systems explained: https://www.tennisnerd.net/tennis-tools/player-rating-systems-in-tennis-explained-ntrp-utr-wtn/63569
- UTR support, unrated players: https://support.universaltennis.com/en/support/solutions/articles/9000210550-i-am-unrated-how-do-you-know-what-group-to-place-me-in-
- UTR support, doubles algorithm: https://support.universaltennis.com/support/solutions/articles/9000183289-faq-doubles-algorithm
- Bounce rating converter (search summary): https://www.bounce.game/tennis-rating-converter
- LTA, World Tennis Number: https://www.lta.org.uk/play-compete/competing/player-ratings-rankings/world-tennis-number/
- ITF, the rise of the World Tennis Number: https://itftennis.com/en/news-and-media/articles/taking-centre-court-the-rise-of-the-world-tennis-number
- USTA, ITF World Tennis Number FAQs (search summary): https://customercare.usta.com/hc/en-us/articles/4414716969492-ITF-World-Tennis-Number-FAQs
- ITN on-court assessment guide (search summary): https://www.scribd.com/document/461794738/ITN-on-Court-Assessment-pdf
- WTB Hobbyrunde 2026 (search summary): https://www.wtb-tennis.de/fileadmin/wtb/user_upload/Hobbyrunde_2026.pdf
- MATCHi skill levels: https://matchi.se/levels
- Playtomic level system (search summary): https://playerhelp.playtomic.com/hc/en-gb/articles/43310980754193-How-the-Playtomic-level-system-works
- Palo Alto Tennis Club, ratings: https://patc.wildapricot.org/ratings
- Computer ratings blog, separate NTRP for doubles (search summary): https://computerratings.blogspot.com/2014/03/should-there-be-separate-ntrp-ratings.html
- New York Tennis Magazine, July 2025: https://newyorktennismagazine.com/?p=37648

Finding partners, leagues and ladders:
- LTA, how to find a tennis partner: https://lta.org.uk/play/how-to-find-a-tennis-partner
- LTA, Local Tennis Leagues rules: https://www.lta.org.uk/compete/adult/local-tennis-leagues/local-tennis-leagues-rules/
- UTR Flex Leagues rules: https://support.universaltennis.com/en/support/solutions/articles/9000191418-utr-flex-leagues-rules-and-regulations
- TennisPAL Flex League rules: https://tennispal.com/flex-league-rules/
- Tennis Austin, Tennis League Network cancellation (search summary): https://www.tennis-austin.com/info/rules
- Ladder rules (search summary): https://tennisladder-web.pages.dev/rules-faq/ and https://sites.google.com/view/candssinglesladders/rules
- grass.camp, tennis partner apps 2026 (written by an app maker): https://grass.camp/blog/how-to-find-a-tennis-partner-apps-2026
- Davenport LTC social tennis (search summary): https://clubspark.lta.org.uk/DavenportLTC/Adults/SocialTennis
- Mangawhai Tennis Club, Thursday mixed doubles (search summary): https://clubspark.kiwi/mangawhaitennisclub/PlayTennis/ThursdayNights
- Metro Boston Tennis League (search summary): https://www.meetup.com/metro-boston-tennis-league/
- LTA adult coaching examples (search summary): https://clubspark.lta.org.uk/PangbourneTennisClub/Play/AdultCoaching
- App listings (search summary): TennisWin https://apps.apple.com/ro/app/tenniswin/id1589032960, Kort https://apps.apple.com/app/id1524701746, SmatchMe https://apps.apple.com/it/app/smatchme/id1154060537?l=en-GB, Playy https://apps.apple.com/il/app/id6755482440, Doyouplay https://doyouplay.vercel.app/tennis-partner

No-shows and cancellations:
- Playtomic, cancellation policy for open matches (search summary): https://playerhelp.playtomic.com/hc/en-gb/articles/19831672824465-Cancellation-Policy-for-Open-Matches-Padel-Tennis
- Playtomic, when a player does not show up (search summary): https://playerhelp.playtomic.com/hc/en-gb/articles/43240624037393-What-happens-if-a-player-doesn-t-show-up
- Playtomic, friendly and competitive open matches (search summary): https://helpmanager.playtomic.com/hc/en-gb/articles/20535188135185-Friendly-vs-Competitive-Open-Matches
- Playtomic Trustpilot reviews (search summary): https://ca.trustpilot.com/review/www.playtomic.io

Romania and Cluj:
- Sportya: https://sportya.net/en/
- Jurnalul, Tenis Partener in Cluj, June 2010: https://jurnalul.ro/sport/marele-slem-continua-la-cluj-napoca-545964.html
- ProSport, tennis for amateurs, 2014: https://www.prosport.ro/?p=12401231
- Sport.ro, hard courts in Romania, about 2022: https://www.sport.ro/tenis/cate-terenuri-de-tenis-pe-ciment-are-romania-in-2022.html
- Actual de Cluj, the city's new booking app, January 2026: https://actualdecluj.ro/primaria-cluj-napoca-lanseaza-o-noua-aplicatie-pentru-rezervarile-la-bazele-sportive-din-gheorgheni-si-manastur/
- Playtomic, Smash Sports Center Cluj (padel, memberships cancel up to 24 hours before): https://playtomic.com/clubs/smash-sports-center

Clay and hard courts:
- Red Bull, court surfaces: https://www.redbull.com/int-en/tennis-court-surfaces-grass-clay-hard-court
- On, types of tennis courts: https://www.on.com/en-in/stories/types-of-tennis-courts
