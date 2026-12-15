# Padel personas, survey test and what Courtal needs

Desk research for Courtal's padel players and organisers, done the way the volleyball work was (`persona-volleyball.md`, `research-volleyball-organising.md`, `research-volleyball-levels.md`, `simulate_volleyball.py`). Researched 15 December 2026.

## 1. Sources and confidence

### How to read this

- **How common:** each finding is tagged *one-off* (one source), *recurring* (2 to 4 independent sources) or *very common* (5 or more, or the default everywhere I looked). The tags describe this sample, not the world.
- **Paraphrased:** everything is paraphrased. There are no direct quotes from players.
- **No interviews.** Nobody who plays padel in Cluj was interviewed for this. The only first-hand Cluj input is the venue talk with Casa de Padel (`kit/docs/research/sinteza-discutii-baze-cluj.md`), which is about the venue, not the players.

### Gaps in the sources

- **Reddit and Facebook were not used.** Romanian padel groups most likely live in Facebook groups and WhatsApp, which are not indexed.
- **Playtomic's help centre blocks automated reading.** Its pages (playerhelp, helpmanager) answered 403 to my fetch tool. What I report about Playtomic's rules comes from the text of those pages as the search engine showed it, plus pages I could open (the Playtomic blog, club pages, the product page for clubs). Every Playtomic rule below names its help article, so a person can check it in a browser. Treat the exact numbers (24 hours, 10 minutes, 85%) as "seen in search results, not opened".
- **Romania is thin.** I found the Cluj clubs and prices on Playtomic, a Cluj social tournament at Winners, the national federation (founded 2025, in Timișoara), and PadelPlay's national listing. I found no public page for a Cluj amateur padel group, league ladder or WhatsApp community.
- **Most organiser rules come from Meetup groups in Munich, Vienna and Palma,** and from UK and US coaching and app sites. They are closer to Cluj than US volleyball leagues were: small groups, one or two courts, a few players per court.

### What the research found, briefly

**Playtomic is the default for padel in Cluj and in Europe.** *Very common.*
- Every padel-only venue in Courtal's seed books through Playtomic (Casa de Padel, Casa de Padel Orăștiei, Smash, Paragon, Colina, MAT). Club Transilvania's 4 padel courts are also on Playtomic.
- Casa de Padel told the team that Playtomic is "worth it 100%" and pays both a subscription and a commission (venue talk).
- At Casa de Padel Orăștiei a court costs 150 lei an hour, or 130 lei for members (29 RON a month), and members book 10 days ahead instead of 5 ([Playtomic club page](https://playtomic.com/clubs/cdp3-orastiei)). The page itself disagrees on the members' cancellation limit (11 or 12 hours).

**How Playtomic open matches work.** *Recurring, one company's rules.*
- **Always a slot.** An open match has a day and time and a court that is held for it. The court is not held with one player; with two it is held if more than 12 hours remain ([cancellation policy](https://playerhelp.playtomic.com/hc/en-gb/articles/19831672824465-Cancellation-Policy-for-Open-Matches-Padel-Tennis)). This is the basis of Courtal's D22.
- **Pay to join.** Each player pays their share in the app when joining. The first player can pay for a partner ([sign-up](https://playerhelp.playtomic.com/hc/en-gb/articles/19832151055121-How-to-sign-up-for-an-Open-Match), [add my partner](https://intercom.help/getplaytomic/en/articles/8205773-add-my-partner)).
- **Friendly or competitive.**
  - **Friendly:** no level limit unless the creator narrows it during creation; the result does not change levels.
  - **Competitive:** the level range is set from the first player's level, and the result changes everyone's level.
  - A player outside the range can ask, and gets in if the players in the match agree ([friendly vs competitive](https://playerhelp.playtomic.com/hc/en-gb/articles/19831974052625), [manager version](https://helpmanager.playtomic.com/hc/en-gb/articles/20535188135185-Casual-vs-Competitive-Open-Matches)).
- **Gender.** A match is open, men, women or mixed; in mixed each pair is one man and one woman ([manager help](https://helpmanager.playtomic.com/hc/en-gb/articles/20535035123473-How-to-configure-Open-Matches-at-your-Club)).
- **Leaving.** Before the match is full you can leave at any time. Once it is full, only up to 24 hours before; after that you must ask the club ([cancellation policy](https://playerhelp.playtomic.com/hc/en-gb/articles/19831672824465-Cancellation-Policy-for-Open-Matches-Padel-Tennis)).
- **Converted bookings.** If you turn your private booking into a public match, you cannot cancel without paying for the court, even when nobody joins ([convert a booking](https://playerhelp.playtomic.com/hc/en-gb/articles/39545442764945-How-to-convert-a-Private-Booking-to-a-Public-Match)).
- **No-shows.** A player who did not cancel 24 hours ahead and then does not come, arrives 10 or more minutes late or leaves 10 or more minutes early can be reported by the others. The absent player is charged the court fee as a debt that blocks the app until paid. Reports go through customer care, within 7 days and before the result is confirmed ([no-show help](https://playerhelp.playtomic.com/hc/en-gb/articles/43240624037393-What-happens-if-a-player-doesn-t-show-up), [club side](https://helpmanager.playtomic.com/hc/en-gb/articles/50702064570513-No-Show-Policy-for-Open-Matches-what-clubs-need-to-know)).

**How Playtomic levels work.** *Recurring, one company's rules.*
- **Scale 0 to 7.** A short questionnaire on experience and ability sets a provisional level ([level system](https://playerhelp.playtomic.com/hc/en-gb/articles/43310980754193-How-the-Playtomic-level-system-works), [profile sections](https://playerhelp.playtomic.com/hc/en-gb/articles/19831576375313)). I could not find the questionnaire's questions anywhere public.
- **Only competitive results move it.** The update weighs the result against what the two pairs' average levels predicted; a partner with no level is left out of the average ([levels ups and downs](https://playerhelp.playtomic.com/hc/en-gb/articles/19831827459345-The-Playtomic-Levels-ups-downs), [algorithm](https://helpmanager.playtomic.com/hc/en-gb/articles/20563641264145-The-Playtomic-Levels-Algorithm)).
- **Reliability.** New players have low reliability, so their level moves fast at first. Reliability is set by the system only; neither the player nor support can change it. A result also fails to count if a player rejects it or the score is invalid.
- **Changing your level.** Players cannot raise their own level in the app. The ways up are:
  - a **levelling session** at a certified club, where a certified coach watches a short match, sets the level and sets reliability to 50% ([levelling clubs](https://playerhelp.playtomic.com/hc/en-gb/articles/19832024478097-Playtomic-Leveling-Clubs), [club process](https://helpmanager.playtomic.com/hc/en-gb/articles/30903256332177-Levelling-Process-for-Clubs), [coach certification](https://product.playtomic.com/en-us/new_leveling_process));
  - the **10-Match Challenge** for experienced players with confidence of 85% or more, where the next ten competitive results count several times over ([10-Match Challenge](https://playerhelp.playtomic.com/hc/en-gb/articles/42759192068369-What-is-the-10-Match-Challenge-and-how-does-it-work)).
- **What players say about it.** *Recurring, in a vocal minority* (Trustpilot shows 1.3 out of 5; the App Store shows 4.9 from about 11,800 ratings):
  - players avoid entering scores in casual games to protect their level, which distorts ratings ([Trustpilot](https://ca.trustpilot.com/review/www.playtomic.io));
  - some play with much stronger players to pull their own level up, and ask for individual levels ([search summary of reviews](https://ca.trustpilot.com/review/www.playtomic.io));
  - a player was charged for a no-show while ill, after telling the others three hours before; another lost money when the others in their first open match did not come;
  - unpaid shares from another player block new bookings;
  - the club and Playtomic send complaints to each other.

**How players judge their own level.** *Recurring.*
- **Ladders differ.** Playtomic and the LTA use 0 or 1 to 7; MATCHi and many Meetup groups use 1 to 10; Playtomic's own blog shows a 1 to 10 chart too. Players get confused when a group's number does not match the app's ([padelbrowser](https://www.padelbrowser.com/blog/padel-levels-explained-self-rating), [MATCHi](https://www.matchi.se/levels), [Playtomic blog](https://playtomic.com/blog/padel-levels), [padel.fyi](https://www.padel.fyi/articles/what-is-my-padel-level/)).
- **Tennis players start high and are still overrated.** The LTA says competent tennis and squash players new to padel usually sit at 3.5 on its 1 to 7 scale; padel.fyi says about 3.0 ([LTA](https://www.lta.org.uk/advantage-home/my-game/what-is-my-padel-rating/), [padel.fyi](https://www.padel.fyi/articles/what-is-my-padel-level/)). Coaches list what tennis players get wrong: they avoid the glass, hit too hard, stay at the back, and win early points with tennis skills, which hides the padel gaps ([The Padel School](https://thepadelschool.com/post/tennis-to-padel-series-part-2-challenges-for-tennis-players-transitioning-to-padel), [LTA Padel](https://ltapadel.org.uk/news/common-beginner-padel-mistakes-and-how-to-fix-them/), [padelspeed](https://padelspeed.com/blogs/news/stop-playing-padel-like-tennis-7-tactical-mistakes-new-players-make)).
- **The smash is overrated.** Beginners who smash often but rarely win the point with it are named as a common example of overrating ([padel.fyi](https://www.padel.fyi/articles/what-is-my-padel-level/)).
- **Organisers distrust labels.** An Americano guide tells hosts to ask how often people play and whether they can serve, return and hold a rally, instead of asking for a level ([Tennis Connected](https://tennisconnected.com/how-to-run-a-padel-americano-for-your-tennis-group/)). A social-play guide groups newcomers by "first time", "fewer than 10 sessions", "tennis background" and so on ([Bounce](https://www.bounce.game/blog/padel-social)).
- **Advice to pick the lower number when unsure,** because climbing is easier than dropping ([padelbrowser](https://www.padelbrowser.com/blog/padel-levels-explained-self-rating)). *One-off.*

**Sides.** *Recurring.*
- The right (drive) side builds the point; the left (revés) finishes it with overheads and covers more ground ([padelbrowser](https://www.padelbrowser.com/blog/left-side-vs-right-side-padel), [Red Bull](https://www.redbull.com/au-en/padel-positions-explained), [All for Padel](https://allforpadel.com/en/module-blog?id=439)).
- A left-hander usually plays the right, so both forehands cover the middle.
- Beginners are told to try both sides and specialise only at a solid intermediate level ([padelbrowser](https://www.padelbrowser.com/blog/left-side-vs-right-side-padel), [PadelUSA](https://padelusa.com/blogs/padel-blog/when-should-you-specialize-on-one-side-in-padel)).
- Playtomic's profile has "player preferences": hand, court position, match type and preferred time ([profile sections](https://playerhelp.playtomic.com/hc/en-gb/articles/19831576375313)).

**How amateurs organise.** *Recurring.*
- **Four is fragile.** One guide says a weekly four needs 6 to 8 people to draw from ([padelspeed](https://padelspeed.com/blogs/news/how-to-find-people-to-play-padel-with)).
- **WhatsApp is the main tool,** with groups of 200 or more where invitations get buried and nobody can tell who is actually playing; a French app pitches "one invite, closes at four, waitlist" as an add-on to WhatsApp ([Padel Magazine](https://padel-magazine.co.uk/a-solution-to-end-the-chaos-of-WhatsApp-groups-in-the-organization-of-padel/)). Clubs split WhatsApp groups by level ([Cambridge](https://www.sport.cam.ac.uk/padel/padel-whatsapp-communities), [padelspeed](https://padelspeed.com/blogs/news/how-to-find-people-to-play-padel-with)).
- **Cancellation deadlines are about a day:**
  - 24 hours ([Palma](https://www.meetup.com/palma-padel-meetup-group/));
  - 32 hours, so the waitlist has time ([Munich](https://www.meetup.com/munich-padel/));
  - 10 hours when there is a waitlist and 26 hours when there is not, with a 10 euro late fee given to charity ([Vienna](https://www.meetup.com/vienna-sports-meetup/events/313382248));
  - 24 hours at Playtomic.
- **Late cancellers find their own replacement** (Munich), or pay the full share (Vienna). *Recurring.*
- **Payment** is per person per session: 8.60 to 9.60 euros at reception (Palma), 16.50 euros (Munich), 17 to 20 euros by Revolut, PayPal, transfer or cash (Vienna). *Recurring.*
- **Levels per session:** a range such as 2.0 to 5.0 (Vienna), parallel courts by level (Vienna), or "all welcome, the organiser groups by level" (Munich, Palma). *Recurring.*
- **Americano and Mexicano nights:** rotating partners, 8 players on 2 courts, 12 on 3, 16 on 4; odd numbers sit out in turn; Mexicano re-pairs by score so mixed levels even out ([Tennis Connected](https://tennisconnected.com/how-to-run-a-padel-americano-for-your-tennis-group/), [Bounce](https://www.bounce.game/blog/padel-social), [Skedge](https://skedge-web.web.app/blog/run-a-padel-americano)). In Cluj, Winners ran a pairs tournament with Beginner and Advanced categories, 10 pairs each ([Zile și Nopți](https://zilesinopti.ro/?p=851470)). *Recurring.*
- **Romania:** a national federation since 2025, FIP tournaments in Timișoara, 120 clubs and about 375 courts on PadelPlay's list, 493 tournaments synced from Rankedin ([Sport.ro](https://www.sport.ro/sporturi/federatia-internationala-de-padel-confirma-ascensiunea-romaniei-in-circuitul-mondial-romania-este-hub-ul-padelului-din-europa-de-est.html), [PadelPlay](https://padelplay.ro/)). MAT Padel lists a women's league on Playtomic ([MAT](https://playtomic.com/clubs/mat)). *Context.*

---

## 2. Personas

Names are invented. No persona is a real person. Each says what it rests on and how sure I am.

### Vlad, the weekly four's organiser

> Based on: Meetup group rules from Munich, Vienna and Palma; Playtomic's open match and booking rules; the Cluj prices on Playtomic; padelspeed's "6 to 8 contacts for one four". **No Cluj organiser was interviewed.** Confidence: **medium**. The pattern is consistent across sources; the Cluj details are assumed.

- Books a court at Casa de Padel Orăștiei every Tuesday, 90 minutes, on Playtomic, usually 10 days ahead with a membership. He pays the whole court himself so the booking holds.
- Keeps a WhatsApp group of about 8 people for one game of 4. Plays the left side; two of his regulars play only the right.
- Collects the shares by Revolut or cash after the game. With 225 lei for 90 minutes, each pays about 57 lei.

**What he is trying to do**
1. Have four people of a similar level on court every week.
2. Not pay for the court alone when someone drops out.
3. Spend as little time as possible chasing replies.

**What hurts**
1. **The Monday-night dropout.** He has to find a fourth within hours and often posts in two or three groups.
2. **A replacement who is far stronger or weaker** ruins the game for everyone.
3. **Converting his booking to a public Playtomic match** means he cannot cancel without paying, and strangers join on Playtomic's terms, not his.
4. **Nobody knows who is in** until he writes the final four in the group.

**Says yes to Courtal if** the four stays his, a dropout tells him at once, and Courtal reaches people of the right level and side without him posting everywhere.
**Says no if** he must move the booking out of Playtomic, or strangers can take a spot without his approval.

### Corina, who hosts the social night

> Based on: Americano and social-play guides (Tennis Connected, Bounce, Skedge), the Munich Meetup's winners-stay format, the Winners Cluj pairs tournament, Palma's "we make the fours by level". Confidence: **low to medium**. The format is well documented; whether Cluj has regular hosts like her is not.

- Runs a monthly Americano or Mexicano for 8 to 16 people on 2 to 4 courts, often for newcomers and people without a fixed partner.
- Collects a fee per person that covers the courts and balls.
- Groups people by level for the first round from a quick question ("first time, a few months, tennis background").

**What she is trying to do**
1. Fill exactly a multiple of four, or plan rest rounds for an odd number.
2. Put people of similar levels together, at least for the first round.
3. Turn one-off guests into regulars.

**What hurts**
1. **Dropouts on the day** break the schedule of rounds.
2. **"Intermediate" means nothing** when people come from different apps and from tennis.
3. Keeping the list, the waitlist and the money straight across 12 people.

**Courtal today cannot serve her**: padel has only the doubles format of 4. See the Organise findings.

### Mihai, the tennis player who took up padel

> Based on: the LTA rating (tennis and squash players new to padel usually 3.5), padel.fyi (about 3.0), coaching sites on tennis-to-padel mistakes, and the simulation in section 3. Confidence: **medium to high**. This is the best documented pattern in the sample.

- Played club tennis for 15 years and a few amateur leagues. Took up padel three months ago with colleagues.
- Wins easy points at the net and with his smash, which often comes back off the glass. Lets back-wall balls go past him.
- Does not know yet which side he plays.

**What he is trying to do**
1. Play with people "at his level", which in his head is his tennis level.
2. Get better fast.

**What hurts**
1. Strong players do not accept him; beginners are too easy.
2. His Playtomic number dropped after his first competitive matches, and he thinks it is wrong.

**For Courtal** he is the player most likely to overrate himself in the survey (see player A in section 3), and to be the "wrong level" newcomer Vlad complains about.

### Andreea, the Playtomic regular

> Based on: Playtomic's level, open match and no-show rules; Trustpilot complaints; MAT Padel's women's league; the side and gender options in Playtomic. Confidence: **medium**. The rules are documented; her view of Courtal is an inference.

- Plays three times a week: competitive open matches on Playtomic, a women's league, and a Sunday game with friends. Her Playtomic level is in the mid 3s with high reliability. Plays the left side.
- Chooses open matches by the players' numbers, not by a label. Often plays women's or mixed matches.

**What she is trying to do**
1. Keep playing balanced matches that count.
2. Avoid no-shows and the fines that come with them.

**What hurts**
1. Open matches where one player is far off their number, or new with no level.
2. People who avoid entering results; a no-show who leaves her pair short.

**Says yes to Courtal** for the friends' game and for finding women or mixed partners outside her club.
**Says no** to a second level that disagrees with her Playtomic number, or to games that show only "Intermediate" with no players' levels.

### Dana, the newcomer

> Based on: social-play and beginner guides (Bounce, padelspeed), MATCHi's lower levels, Playtomic's levelling sessions, the Courtal decisions on unleveled players (D7). Confidence: **medium**.

- Had two lessons and one Americano four months ago. Plays weekly with two friends and sometimes needs a fourth.
- Modest: picks "I am just starting" even though she rallies well at low speed.

**What she is trying to do**
1. Find a fourth at her level without feeling she spoils a game.
2. Learn which side suits her.

**What hurts**
1. Fear of joining a game that is too strong.
2. Not knowing what "Beginner" or "2.0" means in practice.

**For Courtal** the D7 rules fit her: unleveled players are matched with Beginner games. The survey is slightly generous to her (player C in section 3), which is the safer error for a beginner.

---

## 3. Simulation

Script: `docs/research/phase1/simulate_padel.py`, a copy of `simulate_volleyball.py` adapted to `padel`. It imports the real `docs/level-survey.py` with its output pointed at a temp folder, so the repository is not touched. Run as `python simulate_padel.py C:/BirdYard/Projects/Courtal/Courtal`.

"True" is the level an experienced padel player or coach would give after watching two matches, on the same 0 to 7 scale as Playtomic. **It is an assumption for the test, not a measurement.** The answers are what that person would pick, with their typical bias.

| Player | How they self-report | True | Survey | Diff | Band | Miss |
|---|---|---|---|---|---|---|
| A. Tennis club player 15 years, padel 3 months | Answers history and competition from tennis; thinks his smash wins points | 2.3 | 4.1 | +1.8 | Advanced | yes |
| B. Former tennis competitor, padel 2 years, Rankedin tournaments | Honest about padel skills; "more than 5 years" counts tennis | 3.8 | 4.4 | +0.6 | Advanced | yes |
| C. Came through an Americano 4 months ago | Modest; plays weekly | 1.3 | 1.8 | +0.5 | Beginner | yes |
| D. A year in, twice a week with friends | Over-confident; says Advanced; claims the out-of-court smash | 2.0 | 3.7 | +1.7 | Intermediate | yes |
| E. Left-side player, strong bandeja and víbora, weak on two walls | Position-specific; honest | 3.3 | 3.7 | +0.4 | Intermediate | yes |
| F. Right-side defender, great off the glass, rarely smashes | Modest; position-specific | 3.0 | 3.0 | 0.0 | Intermediate | no |
| G. Played 4 years in Spain at about 4.0, now a few times a year | Out of practice; answers from memory | 3.3 | 4.1 | +0.8 | Advanced | yes |
| H. Squash player, padel 6 months | From another sport; "racket sport" years count squash | 2.2 | 2.8 | +0.6 | Improver | yes |
| I. Women's league player, trains now | Honest; says Intermediate | 3.5 | 3.5 | 0.0 | Intermediate | no |
| J. Playtomic 4.2 regular, trains weekly, local tournaments | Honest | 4.2 | 4.3 | +0.1 | Advanced | no |

**10 tested, 3 within 0.3. 7 miss, and every miss is too high.**

### Why they miss

1. **Tennis and squash years count as padel years (A, B, H).** The padel history question asks about "padel or another racket sport". A, B and H all pick "more than 5 years" for racket sports they barely played as padel, which also removes the cap that "less than a year" would set. In a scratch check (`whatif_padel.py`), answering history, coaching and competition for padel only brings A from 4.1 to 3.0 and H from 2.8 to 2.4. A is still 0.7 too high, because his skill answers are also tennis answers.
2. **Coaching and competition are answered from tennis (A).** "Have you trained with a coach or at a club?" and "What kind of matches do you play?" do not say "padel". A picks "years at a club" and "amateur leagues" from his tennis life.
3. **The top overhead answer is easy to claim (A, D).** "I win points with smashes that bounce out of the court" is picked by anyone who has done it once. D, with an honest "simple overhead" and "Intermediate" placement, would score 2.8 instead of 3.7. The literature names the smash as the classic beginner overrating.
4. **Self-placement drives a lot (D, G).** "Advanced" is weighted like a skill question. D says Advanced because he wins among his friends.
5. **Out of practice is barely seen (G).** "A few times a year" lowers only one answer; G answers the skill questions from memory of his best years.
6. **The skill answers sit high for padel (B, E).** Honest middle-to-upper answers ("I read balls off two walls", "I choose between bandeja, víbora and smash") land in the Advanced band. In Cluj, padel players compare any number with their Playtomic level, where those skills are a club-level 3 to 4. A Courtal "4.1 Advanced" next to a Playtomic 2.3 will make Courtal's level look wrong to padel players.
7. **The floor lifts beginners a little (C).** "No coaching" and "only games with friends" still carry values above the true level of a four-month beginner, and weekly play adds more. This error is small and on the safe side.

**What it means.** Wording changes (section 5) remove the biggest errors (A, H, D), but not all. Self-reports like D's and G's are only fixed by what other players see, which is COURTAL-126 (adjusting levels after games). The scoring values themselves may need a padel check; that is for the team (open question 1), and this report proposes no numbers.

---

## 4. Organise findings

What each persona needs, what Courtal does today (spec, decisions, backlog, the API contract on `main`), and what to change. Owners: **backend** (agent A), **web** (agent B), **team** (a decision or kit change first).

| # | Need (persona) | What Courtal does today | Proposal | Owner |
|---|---|---|---|---|
| 1 | Know at once when a player leaves (Vlad) | Leaving frees the spot and records a "left" event (E4-S3), but the contract has **no notification for the organiser** when someone leaves. The notification types are join request, accepted, declined, game changed, cancelled, chat, match found, payment and next occurrence. | Add a "player left" notification to the organiser, with the position that opened. If the game is open to everyone, the freed position shows in the open lists again as today. | backend+web |
| 2 | A cancellation deadline everyone knows (Vlad, Andreea) | Players can leave at any time until the game starts. Sign-up deadlines (F3) are in the beta by D12, but its stories are not written. | In the F3 stories, let the organiser set "Leave by" for a game (a choice of hours before the start). After it, Leave still works, but first asks the player to find a replacement and tells the organiser. Research norm: about a day. | team, then backend+web |
| 3 | Fill a last-minute spot with the right level and side (Vlad) | The organiser can open positions to everyone; players with matching requests get "match found" (D7). Replacements in waves (F4) are in the beta by D12, stories not written. | In the F4 stories, include padel: a "Find a replacement" action that offers the freed side first to people the organiser played with at that level, then opens it to everyone. | team, then backend+web |
| 4 | Not pay more because someone left late (Vlad) | Each share is the court price divided by the filled spots (E10-S3). A late leaver drops out of the split, so the other three pay more. D9: Courtal never moves money. | Let the organiser keep a player who left after "Leave by" in the cost split, marked "Left late", so the payment request still goes to them. Courtal still only sends requests (D9). | team, then backend+web |
| 5 | See how strong the players in a game are before asking to join (Andreea, Mihai) | Open game cards and match results carry only the game's level (Beginner 0 to 3, Intermediate 2 to 5, Advanced 4 to 6, Elite 6 to 7, D24). The game sheet shows each player's level. In a 4-player padel game, "Intermediate" can hold a 2.0 and a 4.9. | Show the levels of the players already in on the padel game card and in match results (for example "Players 2.8 to 3.4"). Narrower ranges for padel need a decision (open question 2). | backend+web |
| 6 | Join on my side (Andreea, Vlad's regulars) | Padel doubles has right and left positions (seed); "Ask to join as {position}" works per side; each player can store a preferred position per sport (`preferredPositionId`). | Preselect the player's preferred side in "Pick your position". Ask the side in the padel survey's last screen (section 5), with "Both" and "Not sure yet". Whether "Both" needs its own value is for the team. | team, then web |
| 7 | Come as a pair (Andreea, Dana) | Each person asks to join on their own and the organiser accepts each. | Proposed for the team: "Ask to join with a partner" for doubles, one request for two spots. Playtomic has it. Not urgent. | team |
| 8 | Women's or mixed games (Andreea) | Games and profiles have no gender. | Open question 4: it needs personal data (D15). Not proposed until the team decides. | team |
| 9 | Matches that count, with results (Andreea, Mihai) | Levels come from the survey; adjusting after games is COURTAL-126 (D24: other players say whether the level looked right). There are no results. | Open question 5 for COURTAL-126: padel players expect results to move levels, and know the problems (people avoid entering scores). | team |
| 10 | Run a social night for 8 to 16 (Corina) | Padel has one format, doubles for 4. | Proposed for the team: a padel "Americano" format of 8, 12 or 16 players without positions, as a seed change (needs the team's approval of the kit). A round schedule can come later. | team |
| 11 | A group of 6 to 8 for one weekly four (Vlad) | D8 carries the roster over and each confirms; D12 puts the permanent group (F1) and the rotation list (F2) in the beta. | Make sure the F1 and F2 stories allow a group larger than the game (8 people, 4 spots), which is the padel norm. | team |
| 12 | Book on Playtomic, organise on Courtal (Vlad) | Courtal does not book; the venue sheet links to each club's Playtomic page; "I have a court" games have a day and time (D22). | No change. Fits: padel players book first, then fill. In the Organise hint for padel, say "Book the court first, then invite" (copy for the team). | web |
| 13 | A newcomer is told where they stand (Dana) | Unleveled players are matched with Beginner games and offered the survey (D7). | No change. Fits padel. | none |

---

## 5. Survey changes

For the padel survey in `docs/level-survey.py` (COURTAL-125). Described by observable behaviour, with no scoring numbers. Each change names the simulated players it addresses.

1. **Ask about padel only in the history questions** (A, B, H).
   - "How long have you been playing padel?" instead of "padel or another racket sport".
   - Add one context question, "Have you played tennis, squash or another racket sport regularly?", with "No", "Yes, for fun" and "Yes, at a club or in competitions". It can lift a beginner a little, but should not count as padel years.
2. **Say "padel" in the coaching and competition questions** (A).
   - "Have you trained with a padel coach or at a padel club?"
   - "What kind of padel matches do you play?"
   - Add an answer between "only games with friends" and "friendly tournaments": "Open matches with people I don't know, in an app or at my club".
3. **Reword the overhead answers around what usually happens** (A, D).
   - Ask "When a lob goes over your head at the net, what do you usually do?"
   - Answers: "I let it go and run back"; "I hit it back any way I can, then go back"; "I play a bandeja and we keep the net"; "I choose bandeja or víbora by the ball, and smash only short lobs"; "I finish short lobs with a smash out over the wall, most of the time".
   - Put "most of the time" in the strongest answer, so one lucky smash does not count.
4. **Split the walls answers into one wall and two walls, and use the lob** (E, H).
   - "When the ball comes off the back glass, what do you usually do?"
   - Answers: "I try to hit it before the glass"; "I let it come off, but I'm often late"; "I return it, usually with a lob"; "I return balls off the side and back glass, and lob to win the net back"; "I attack off the glass with fast exits on both sides".
5. **Add a question on moving with your partner** (A, D), if the team accepts a fourth padel skill question or wants it in place of one.
   - "When you play with your partner, which is closest?"
   - Answers: "I stay where I am"; "We often end up one at the net and one at the back"; "We go to the net and back together"; "After a good lob we take the net and defend it together"; "We change our plan by the opponents".
   - Staying at the back and not moving as a pair are the most cited tennis habits.
6. **Ask how often "in the last three months"** (G). The out-of-practice player answers from memory. Add to the history group: "When did you last play padel every week?" with "Now", "Less than a year ago" and "More than a year ago", so a long break is visible.
7. **Tell players to answer for a normal game** (D, G). One line under the first skill question: "Pick what happens in most of your games, not your best day. If you're unsure, pick the lower answer."
8. **Explain the placement words** (D, C). Under "Where would you place yourself", show one line of behaviour per answer, for example "Intermediate: you rally at medium pace and use the lob, but your positioning has gaps". Otherwise "Advanced" means "the best of my friends".
9. **Ask the side, without scoring it** (all). Last screen: "Which side do you usually play?" with "Right", "Left", "Both" and "Not sure yet". It fills the preferred position (finding 6).

---

## 6. Open questions

1. **Padel scoring check.** In the test, honest middle answers land about half a level to a level above where padel players in Cluj would place the same skills on Playtomic's scale. Should padel get its own answer values, and who checks them against real players? (COURTAL-125 follow-up.)
2. **Game ranges for padel.** D24's four ranges are wide for a four-player game. Should a padel organiser be able to narrow the range, or should matching (D7) also look at the levels of the players already in? Both would change D24 or D7.
3. **Other apps' levels.** Should the survey ask "If you have a level in a padel app, what is it?" as an anchor? Can Courtal's screens name Playtomic? Nothing in the decisions forbids storing a number the player types, but it is a product and brand choice.
4. **Gender.** Women's and mixed games are common in padel (Playtomic, MAT's women's league). Does Courtal collect gender at all? This is part of D15.
5. **Results.** For COURTAL-126: should padel results move levels, as on Playtomic, or only the other players' "did the level look right" (D24)? Should there be friendly games that never move levels?
6. **Late leavers and money.** Is keeping a late leaver in the cost split acceptable under D9 and to players? What is the default "Leave by"?
7. **Formats.** Is an Americano or social-night format in scope for the beta, or after it? It changes the kit's seed.
8. **Pairs.** Is "join with a partner" worth building for padel and tennis doubles?
9. **Interviews.** This report has no Cluj padel player or organiser in it. Suggested: the Casa de Padel contact (who played for a long time) and 3 to 5 organisers of weekly fours, asking:
   - how they fill a dropout today and how long it takes;
   - whether they would use Courtal beside Playtomic, and for what;
   - whether they trust a Courtal level that differs from their Playtomic number;
   - who pays when someone leaves late.

---

## 7. Sources

### Courtal repository (read only)
- `docs/decisions.md` on `main` (D5, D7, D8, D9, D12, D22, D24, D25)
- `docs/level-survey.py`, `docs/level-survey.md`
- `kit/docs/01-product-spec.md`, `kit/data/seed.json` (padel format, positions, venues)
- `kit/docs/research/sinteza-discutii-baze-cluj.md` (Casa de Padel on Playtomic)
- `docs/venues-research.md` (Cluj padel venues)
- `docs/agent-assignments.md`, `docs/backlog/03-games-chat-notifications.md`, `docs/backlog/04-find-courts-profile-extras-launch-mobile.md`
- `api/openapi.yaml` on `main` (NotificationType, PlayerSummary, OpenGame, MySport, leaveGame, setCostSplit)

### Playtomic (help pages blocked to my fetch tool; content seen through search results unless marked opened)
- Level system: https://playerhelp.playtomic.com/hc/en-gb/articles/43310980754193-How-the-Playtomic-level-system-works
- Levels ups and downs: https://playerhelp.playtomic.com/hc/en-gb/articles/19831827459345-The-Playtomic-Levels-ups-downs
- Levels and algorithm, club side: https://helpmanager.playtomic.com/hc/en-gb/articles/20563641264145-The-Playtomic-Levels-Algorithm
- Profile sections: https://playerhelp.playtomic.com/hc/en-gb/articles/19831576375313
- How to change your level: https://playerhelp.playtomic.com/hc/en-gb/articles/19831855406609-How-to-change-your-level
- 10-Match Challenge: https://playerhelp.playtomic.com/hc/en-gb/articles/42759192068369-What-is-the-10-Match-Challenge-and-how-does-it-work
- Levelling clubs: https://playerhelp.playtomic.com/hc/en-gb/articles/19832024478097-Playtomic-Leveling-Clubs
- Levelling process for clubs: https://helpmanager.playtomic.com/hc/en-gb/articles/30903256332177-Levelling-Process-for-Clubs
- New levelling process for clubs (opened): https://product.playtomic.com/en-us/new_leveling_process
- Sign up for an open match: https://playerhelp.playtomic.com/hc/en-gb/articles/19832151055121-How-to-sign-up-for-an-Open-Match
- Friendly vs competitive: https://playerhelp.playtomic.com/hc/en-gb/articles/19831974052625
- Casual vs competitive, club side: https://helpmanager.playtomic.com/hc/en-gb/articles/20535188135185-Casual-vs-Competitive-Open-Matches
- Configure open matches: https://helpmanager.playtomic.com/hc/en-gb/articles/20535035123473-How-to-configure-Open-Matches-at-your-Club
- Add my partner: https://intercom.help/getplaytomic/en/articles/8205773-add-my-partner
- Cancellation policy for open matches: https://playerhelp.playtomic.com/hc/en-gb/articles/19831672824465-Cancellation-Policy-for-Open-Matches-Padel-Tennis
- Convert a private booking: https://playerhelp.playtomic.com/hc/en-gb/articles/39545442764945-How-to-convert-a-Private-Booking-to-a-Public-Match
- No-shows, player side: https://playerhelp.playtomic.com/hc/en-gb/articles/43240624037393-What-happens-if-a-player-doesn-t-show-up
- No-shows, club side: https://helpmanager.playtomic.com/hc/en-gb/articles/50702064570513-No-Show-Policy-for-Open-Matches-what-clubs-need-to-know
- Padel levels blog (opened): https://playtomic.com/blog/padel-levels
- Casa de Padel Orăștiei club page (opened): https://playtomic.com/clubs/cdp3-orastiei
- MAT Padel club page: https://playtomic.com/clubs/mat
- Trustpilot reviews (opened): https://ca.trustpilot.com/review/www.playtomic.io
- App Store listing: https://apps.apple.com/app/1242321076

### Levels and self-rating
- LTA padel rating (opened): https://www.lta.org.uk/advantage-home/my-game/what-is-my-padel-rating/
- MATCHi levels (opened): https://www.matchi.se/levels
- padelbrowser, levels and self-rating (opened): https://www.padelbrowser.com/blog/padel-levels-explained-self-rating
- padel.fyi, what is my padel level (opened): https://www.padel.fyi/articles/what-is-my-padel-level/
- The Padel School, tennis to padel: https://thepadelschool.com/post/tennis-to-padel-series-part-2-challenges-for-tennis-players-transitioning-to-padel
- LTA Padel, beginner mistakes: https://ltapadel.org.uk/news/common-beginner-padel-mistakes-and-how-to-fix-them/
- padelspeed, stop playing padel like tennis: https://padelspeed.com/blogs/news/stop-playing-padel-like-tennis-7-tactical-mistakes-new-players-make

### Sides
- padelbrowser, left vs right (opened): https://www.padelbrowser.com/blog/left-side-vs-right-side-padel
- Red Bull, padel positions: https://www.redbull.com/au-en/padel-positions-explained
- All for Padel, which side: https://allforpadel.com/en/module-blog?id=439
- PadelUSA, specialising: https://padelusa.com/blogs/padel-blog/when-should-you-specialize-on-one-side-in-padel

### Organising
- Munich padel Meetup (opened): https://www.meetup.com/munich-padel/
- Palma padel Meetup (opened): https://www.meetup.com/palma-padel-meetup-group/
- Vienna sports Meetup, padel event (opened): https://www.meetup.com/vienna-sports-meetup/events/313382248
- padelspeed, finding people to play with (opened): https://padelspeed.com/blogs/news/how-to-find-people-to-play-padel-with
- Padel Magazine, WhatsApp chaos (opened): https://padel-magazine.co.uk/a-solution-to-end-the-chaos-of-WhatsApp-groups-in-the-organization-of-padel/
- Cambridge padel WhatsApp communities (opened): https://www.sport.cam.ac.uk/padel/padel-whatsapp-communities
- Tennis Connected, running an Americano (opened): https://tennisconnected.com/how-to-run-a-padel-americano-for-your-tennis-group/
- Bounce, padel social (opened): https://www.bounce.game/blog/padel-social
- Skedge, Americano: https://skedge-web.web.app/blog/run-a-padel-americano

### Romania and Cluj
- PadelPlay (opened): https://padelplay.ro/
- Sport.ro on FIP and Romania: https://www.sport.ro/sporturi/federatia-internationala-de-padel-confirma-ascensiunea-romaniei-in-circuitul-mondial-romania-este-hub-ul-padelului-din-europa-de-est.html
- Winners Cluj, Padel and Party (opened): https://zilesinopti.ro/?p=851470
