# Level survey

The questions and scoring that give a player's starting level in each sport (COURTAL-125, decision D24). **A draft for the team to review.** The Romanian needs a Romanian speaker's check, like the other texts. The same content, for building it, is in [`level-survey.json`](level-survey.json). Both are made by [`level-survey.py`](level-survey.py): change the questions there and run `python docs/level-survey.py .`

## How it works

- One question per screen, with a progress bar, like Playtomic's onboarding. The wording here is ours.
- Each sport has 8 questions: where you would place yourself, three about the sport's own skills, then how long, how often and how seriously you play.
- No age or other personal questions: they are not needed for the level, and asking less is better for privacy (D15).
- The result screen shows the level, its band's name and description, and a slider to move it by up to 0.5, within 0 to 7.
- Trust, and adjusting levels from games, are left out for now (D24); they come later in COURTAL-126.

## Scoring

Every answer has a **value** on the 0 to 7 scale, the level it points to, and every question a **weight**:

| Question | Weight |
|---|---|
| Where you place yourself | 2 |
| Each of the three skill questions | 2 |
| How seriously you play (kind of matches) | 1.5 |
| How long, coaching, how often | 1 each |

1. **Level = the weighted average** of the chosen answers' values. The skill questions count for almost half.
2. **Caps:** a few answers set the most the level can be, so an optimistic self-rating cannot run away. Never played: at most 1.0. Less than a year: 3.0. 1 to 3 years: 4.5. Only games with friends: 4.9. Friendly tournaments: 5.4. The lowest cap wins.
3. Kept between 0 and 7 and rounded to 0.1. Then the player may move it by up to 0.5.

Skill answers are worth 0.5, 2.0, 3.5, 4.8 and 6.2, from the first to the last.

### Worked examples

Computed from the tennis survey with the formula above; the other sports give the same results for the same answer positions, since their values match.

| Player | Level | Band |
|---|---|---|
| Never played, picks the weakest answers | 0.8 | New to the sport |
| Plays with friends once a month, for a year or two | 1.9 | Beginner |
| Weekly player, coached in the past, friendly tournaments | 3.4 | Intermediate |
| Strong club player in an amateur league, trains now | 4.5 | Advanced |
| Says advanced, but only plays with friends | 4.0 | Advanced |
| Federation player, trained for years | 5.7 | Expert |

With every weakest answer the survey gives 0.8; with every strongest, 5.8. So the top band (6 and up) cannot come from the survey alone: only from the slider's +0.5 and, later, from games. Proposed on purpose, for the team to confirm: a top level is earned on court.

## Bands

| From | English | Romanian | Description (EN) | Descriere (RO) |
|---|---|---|---|---|
| 0.0 | New to the sport | Nou în acest sport | You are just starting, or have only tried it a few times. | Abia începi sau ai încercat doar de câteva ori. |
| 1.0 | Beginner | Începător | You know the rules and the basic moves, and you can take part in an easy game. | Știi regulile și mișcările de bază și poți juca într-un meci ușor. |
| 2.0 | Improver | În progres | You play regularly and hold your own in relaxed games, with plenty of mistakes. | Joci des și te descurci în meciuri relaxate, cu destule greșeli. |
| 3.0 | Intermediate | Intermediar | You control most situations at a steady pace and start to play with a plan. | Controlezi majoritatea situațiilor într-un ritm constant și începi să joci cu un plan. |
| 4.0 | Advanced | Avansat | You have every skill of the game, keep a high pace and make few unforced mistakes. | Ai toate abilitățile jocului, ții un ritm ridicat și faci puține greșeli neforțate. |
| 5.0 | Expert | Expert | You compete in leagues or tournaments and adapt your game to the opponent. | Joci în ligi sau turnee și îți adaptezi jocul după adversar. |
| 6.0 | Elite | Elită | You compete at a high level, in federation competitions or semi-professionally. | Joci la nivel înalt, în competiții federale sau semiprofesionist. |

## The new shape

Proposed in COURTAL-178 from decision D29 (questions Q9 to Q11) and the phase 1 research in [`research/phase1/`](research/phase1/README.md). Written by an agent at David Biris's request (17 December 2026). Each sport moves to it when its own questions are rewritten (COURTAL-182 to COURTAL-186) and keeps version 1, further down, until then. The contract (COURTAL-179), the backend (COURTAL-180) and the screens (COURTAL-181) come first, so a sport's new questions go live only when the app can show them. **The Romanian needs a Romanian speaker's review (D4).**

### Why it changes

Phase 1 ran ten invented players per sport through version 1 and placed too many too high: within 0.3 of the assumed level were 3 of 10 in tennis and padel and 5 of 10 in football and basketball. The same causes showed in every sport:

- nothing asks when, so a player who stopped years ago answers from their past;
- another sport counts as this one (handball years as football coaching, tennis years as padel years);
- answers are not anchored to a normal game, so over-confident players pick the top ones;
- "What kind of matches do you play?" mixes now and the past, and "Beginner, Intermediate, Advanced" invites over-rating;
- weekly play lifts beginners who cannot yet play a full game to about 2.

### Question types

| Type | Scored | What it is | Examples |
|---|---|---|---|
| Skill | Yes, weight 2 by default | What happens in a normal game, from weakest to strongest | Rally, serve, passing |
| What you play now | Yes, weight 1.5 by default | The sport's own answers for the games the player plays today. The first is always "not yet a full game", with a cap below 2 | Lessons only, sets with friends, league matches |
| History | Yes, weight 1; recency weight 0 | The four shared questions below | How often, when, how long, highest level |
| Context | No | Asked and stored with the answers, never changes the level. The screen says so in one line | Singles or doubles, indoor or beach, position, other sports |
| Follow-up | Either | Shown only after given answers to an earlier question. Changing that answer hides it again and drops its answer | Tennis doubles, football keeper |

Rules for every sport:

- **At most 10 questions for any one player** (D29 Q9), follow-ups included. A sport may hold more in total when follow-ups take each other's place (a keeper question in place of the ball question). `level-survey.py` checks every path through the follow-ups.
- **One level per sport** (D24, D29 Q11). The format (tennis singles or doubles, volleyball indoor or beach) and the position are context questions, never a second level.
- **Another sport never counts** (D29 Q9). The anchor line says so; a sport may ask about other sports only as a context question.
- **An answer can set the preferred position** for the sport (a position from the seed), unless the player already chose one by hand.
- **An answer can have a second line** that says what it looks like in a game. Questions that place the player use it.
- **A question can have a line above it.** The first skill question carries the anchor line.
- **A follow-up's question comes earlier.** It may itself be a follow-up.
- **Scored answers have values;** a question of weight 0 only carries caps and limits. Context answers have no value, cap or limit.
- **No age, gender or other personal questions** (D15, D29 Q14).

### Order of the screens

1. Context questions the sport uses: format, position, other sports.
2. What you play now.
3. The skill questions, the first with the anchor line, each follow-up after its question.
4. History: how often in the last three months, when you last played every week, how long in total, the highest level ever.

### Shared wording

Every sport uses these with its own name; [sport] and [game] stand for it. A sport's story may adapt the answers (the highest level above all, with the sport's own leagues) and tune the values.

**Anchor line,** above the first skill question:

- Think of a normal [game] against players at your level. If you are between two answers, pick the one that rates you lower. Answer for [sport] only: other sports do not count here.
- *Gândește-te la un [meci] obișnuit cu jucători de nivelul tău. Dacă ești între două răspunsuri, alege-l pe cel care te plasează mai jos. Răspunde doar pentru [sport]: alte sporturi nu contează aici.*

Each sport says what a normal game is for it (for tennis, a match with the score kept).

**1. In the last three months, how often have you played [sport]?** / *În ultimele trei luni, cât de des ai jucat [sport]?*

Scored, weight 1.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Once or twice, or not at all | O dată sau de două ori, sau deloc | 1.0 |  |  |  |
| About once or twice a month | Cam o dată sau de două ori pe lună | 2.3 |  |  |  |
| About once a week | Cam o dată pe săptămână | 3.3 |  |  |  |
| Twice a week or more | De două ori pe săptămână sau mai des | 4.3 |  |  |  |

**2. When did you last play [sport] every week for a few months?** / *Când ai jucat ultima dată [sport] în fiecare săptămână, câteva luni la rând?*

Scored with weight 0: it only sets caps and limits.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I still do | Încă joc în fiecare săptămână |  |  |  |  |
| I do again now, after a break of a year or more | Joc din nou în fiecare săptămână, după o pauză de un an sau mai mult |  |  |  | years, highest at most 3.5 |
| Within the last year | În ultimul an |  |  |  |  |
| 1 to 3 years ago | Acum 1 până la 3 ani |  |  |  | years, highest at most 4.5 |
| More than 3 years ago | Acum mai mult de 3 ani |  |  |  | years, highest at most 3.5 |
| I never have | Nu am jucat niciodată regulat |  |  |  | years, highest at most 2.5 |

**3. How long have you played [sport], in total?** / *De cât timp joci [sport], în total?*

Scored, weight 1.

Line above it: Count only the time you were playing, not the breaks. / *Socotește doar perioadele în care ai jucat, fără pauze.*

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Less than a year | Mai puțin de un an | 1.2 | 3.0 |  |  |
| 1 to 3 years | Între 1 și 3 ani | 2.5 | 4.5 |  |  |
| 3 to 5 years | Între 3 și 5 ani | 3.5 |  |  |  |
| More than 5 years | Mai mult de 5 ani | 4.5 |  |  |  |

**4. What is the highest level of [sport] you have ever played?** / *Care este cel mai înalt nivel la care ai jucat vreodată [sport]?*

Scored, weight 1.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Only with friends or family | Doar cu prieteni sau în familie | 2.0 |  |  |  |
| Lessons, a club group, or a school or university team | Lecții, o grupă la un club sau echipa școlii sau a facultății | 3.0 |  |  |  |
| Amateur leagues or tournaments | Ligi sau turnee de amatori | 4.0 |  |  |  |
| Licensed (legitimat) at a club, as a junior | Legitimat la un club, la juniori | 4.5 |  |  |  |
| Licensed (legitimat) as a senior, in national competitions | Legitimat la seniori, în competiții naționale | 5.5 |  |  |  |
| The top national league, professional or abroad | Prima ligă națională, profesionist sau în străinătate | 6.5 |  |  |  |

**What you play now** replaces "Where would you place yourself" and "What kind of matches do you play". Each sport writes its own answers, from "I have not played a full [game] yet" to its licensed (legitimat) competitions, with one line of what it looks like under the answers that need it. The first answer caps the level at 1.5: weekly play and lessons must not lift someone who cannot yet play a full game to about 2. Each sport says what its full game is (tennis: a set with the score kept).

**Coaching** is no longer a shared question. Lessons, club groups and junior club years are answers of the highest level ever, and recency limits them like the rest of the history. A sport that needs a coaching question asks it within its 10 and names the sport in it.

### Scoring

1. Only the questions shown count. Every shown question is answered once; a hidden one has no answer.
2. Context questions are stored with the answers and never scored.
3. **Limits:** an answer can limit the values of other questions. The recency answers limit how long and the highest level ever, so old years and old competitions count for less: back after a break of a year or more, 3.5; 1 to 3 years ago, 4.5; more than 3 years ago, 3.5; never, 2.5.
4. **Level = the weighted average** of the scored answers' values, after limits, over the questions with a weight above 0.
5. **Floors:** an answer about past competition can set the least the level can be, as USTA's self-rating guidelines set minimums from past competition (added in COURTAL-182). A limit on its question lowers the floor too, so old competition counts for less.
6. **Caps:** the lowest cap among the chosen answers is the most the level can be. A cap wins over a floor.
7. Kept within 0 and 7 and rounded to 0.1. On the result screen the player can move it by up to 0.5 (D24).

### Illustration

The rules at work on a made-up survey that borrows tennis's version 1 skill questions. **It is not tennis's survey;** that comes in COURTAL-182. A player sees at most 10 of its questions.

| Player | Questions seen | Level | Band |
|---|---|---|---|
| Adult beginner, six lessons, has never played a set | 9 | 1.4 | Beginner |
| Coached at a club as a junior, 15 years off, back two months | 9 | 3.0 | Intermediate |
| Weekly doubles player for years, friendly club tournaments | 10 | 3.8 | Intermediate |
| Former licensed senior, stopped five years ago, plays now and then | 10 | 3.6 | Intermediate |

The beginner cannot go above 1.5, the cap on the first answer of "what you play now", whatever the lessons and weekly play. The returner's junior years and the former senior's licensed years count for at most 3.5. The singles players never see the doubles question.

<details><summary>The illustration's questions</summary>

**1. What do you mostly play?** / *Ce joci de obicei?*

Context: stored, not scored.

| Answer | Răspuns | Sets position |
|---|---|---|
| Singles | Simplu |  |
| Doubles | Dublu |  |
| Both | Amândouă |  |

**2. What do your tennis matches look like now?** / *Cum arată acum meciurile tale de tenis?*

Scored, weight 1.5.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I take lessons and have not played a full set yet | Iau lecții și încă nu am jucat un set întreg | 0.5 | 1.5 |  |  |
| I play sets with friends<br>*Most points end after a few shots.* | Joc seturi cu prietenii<br>*Majoritatea punctelor se termină după câteva lovituri.* | 2.0 |  |  |  |
| I play sets regularly<br>*Most points are rallies of several shots.* | Joc seturi des<br>*Majoritatea punctelor sunt schimburi de mai multe lovituri.* | 3.3 |  |  |  |
| I play matches in a club, a league or amateur tournaments | Joc meciuri la un club, într-o ligă sau în turnee de amatori | 4.5 |  |  |  |
| I play licensed (legitimat) competitions | Joc în competiții ca legitimat | 5.8 |  |  |  |

**3. In a rally from the baseline...** / *În schimburile de pe linia de fund...*

Scored, weight 2.

Line above it: Think of a normal match against players at your level. If you are between two answers, pick the one that rates you lower. Answer for tennis only: other sports do not count here. / *Gândește-te la un meci obișnuit cu jucători de nivelul tău. Dacă ești între două răspunsuri, alege-l pe cel care te plasează mai jos. Răspunde doar pentru tenis: alte sporturi nu contează aici.*

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I rarely get the ball back over the net | Rar trimit mingea înapoi peste fileu | 0.5 |  |  |  |
| I keep short rallies going at a slow pace | Țin schimburi scurte într-un ritm lent | 2.0 |  |  |  |
| I rally steadily with forehand and backhand, and can aim | Țin schimburi constante cu forehand și backhand și pot ținti | 3.5 |  |  |  |
| I change pace and spin, and hold long, fast rallies | Schimb ritmul și efectul și țin schimburi lungi și rapide | 4.8 |  |  |  |
| I build points and finish them with heavy, precise shots | Construiesc punctele și le închid cu lovituri puternice și precise | 6.2 |  |  |  |

**4. On the serve...** / *La serviciu...*

Scored, weight 2.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I serve underarm or often miss | Servesc de jos sau greșesc des | 0.5 |  |  |  |
| I get a simple first serve in, without much pace | Pun în teren un prim serviciu simplu, fără multă viteză | 2.0 |  |  |  |
| I serve with some pace and have a reliable second serve | Servesc cu ceva viteză și am un al doilea serviciu sigur | 3.5 |  |  |  |
| I place my serve and use slice or kick | Îmi plasez serviciul și folosesc slice sau kick | 4.8 |  |  |  |
| My serve wins free points, even against good players | Serviciul îmi aduce puncte directe, chiar și cu jucători buni | 6.2 |  |  |  |

**5. At the net...** / *La fileu...*

Scored, weight 2.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I hardly ever go to the net | Aproape că nu urc la fileu | 0.5 |  |  |  |
| I volley only when the ball comes straight to me | Fac voleu doar când mingea vine direct la mine | 2.0 |  |  |  |
| I volley forehand and backhand, with some mistakes | Fac voleu din forehand și backhand, cu unele greșeli | 3.5 |  |  |  |
| I come in on purpose and finish with volleys and smashes | Urc intenționat și închid punctul cu voleuri și smash-uri | 4.8 |  |  |  |
| I play serve and volley and cover the net with confidence | Joc serviciu-voleu și acopăr fileul cu încredere | 6.2 |  |  |  |

**6. In doubles...** / *La dublu...*

Scored, weight 2. Follow-up: shown only after "Doubles", "Both" to "What do you mostly play?".

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I am not sure where to stand | Nu știu sigur unde să stau | 1.0 |  |  |  |
| We play one up and one back | Jucăm unul la fileu și unul în spate | 2.5 |  |  |  |
| I know where to stand when we serve and receive, and I move with my partner | Știu unde să stau când servim și când primim și mă mișc odată cu partenerul | 3.5 |  |  |  |
| We switch between attacking at the net and defending, and I poach when it is on | Trecem de la atac la fileu la apărare și interceptez când se poate | 4.5 |  |  |  |

**7. In the last three months, how often have you played tennis?** / *În ultimele trei luni, cât de des ai jucat tenis?*

Scored, weight 1.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Once or twice, or not at all | O dată sau de două ori, sau deloc | 1.0 |  |  |  |
| About once or twice a month | Cam o dată sau de două ori pe lună | 2.3 |  |  |  |
| About once a week | Cam o dată pe săptămână | 3.3 |  |  |  |
| Twice a week or more | De două ori pe săptămână sau mai des | 4.3 |  |  |  |

**8. When did you last play tennis every week for a few months?** / *Când ai jucat ultima dată tenis în fiecare săptămână, câteva luni la rând?*

Scored with weight 0: it only sets caps and limits.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I still do | Încă joc în fiecare săptămână |  |  |  |  |
| I do again now, after a break of a year or more | Joc din nou în fiecare săptămână, după o pauză de un an sau mai mult |  |  |  | years, highest at most 3.5 |
| Within the last year | În ultimul an |  |  |  |  |
| 1 to 3 years ago | Acum 1 până la 3 ani |  |  |  | years, highest at most 4.5 |
| More than 3 years ago | Acum mai mult de 3 ani |  |  |  | years, highest at most 3.5 |
| I never have | Nu am jucat niciodată regulat |  |  |  | years, highest at most 2.5 |

**9. How long have you played tennis, in total?** / *De cât timp joci tenis, în total?*

Scored, weight 1.

Line above it: Count only the time you were playing, not the breaks. / *Socotește doar perioadele în care ai jucat, fără pauze.*

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Less than a year | Mai puțin de un an | 1.2 | 3.0 |  |  |
| 1 to 3 years | Între 1 și 3 ani | 2.5 | 4.5 |  |  |
| 3 to 5 years | Între 3 și 5 ani | 3.5 |  |  |  |
| More than 5 years | Mai mult de 5 ani | 4.5 |  |  |  |

**10. What is the highest level of tennis you have ever played?** / *Care este cel mai înalt nivel la care ai jucat vreodată tenis?*

Scored, weight 1.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Only with friends or family | Doar cu prieteni sau în familie | 2.0 |  |  |  |
| Lessons, a club group, or a school or university team | Lecții, o grupă la un club sau echipa școlii sau a facultății | 3.0 |  |  |  |
| Amateur leagues or tournaments | Ligi sau turnee de amatori | 4.0 |  |  |  |
| Licensed (legitimat) at a club, as a junior | Legitimat la un club, la juniori | 4.5 |  |  |  |
| Licensed (legitimat) as a senior, in national competitions | Legitimat la seniori, în competiții naționale | 5.5 |  |  |  |
| The top national league, professional or abroad | Prima ligă națională, profesionist sau în străinătate | 6.5 |  |  |  |

</details>

### Keys in level-survey.json

For the contract (COURTAL-179) and the loader (COURTAL-180). A file without them, like today's, is version 1 throughout and scores as before.

| Where | Key | Meaning |
|---|---|---|
| Root | `versions` | Sport id to survey version. Missing means 1 |
| Question | `scored` | False for a context question. Missing means true |
| Question | `weight` | Scored questions only; 0 allowed |
| Question | `noteEn`, `noteRo` | Optional line above the question |
| Question | `showIf` | A follow-up: `{"question": id, "answers": [ids]}` |
| Answer | `value` | Scored questions with a weight above 0 |
| Answer | `cap` | Optional, the most the level can be |
| Answer | `floor` | Optional, the least the level can be; a limit on its question lowers it |
| Answer | `limit` | Optional, `{"questions": [ids], "max": number}` |
| Answer | `positionId` | Optional, the preferred position it sets |
| Answer | `descriptionEn`, `descriptionRo` | Optional second line |

The API serves the text in the player's language as today, plus whether a question is scored, its follow-up rule, its line above, and an answer's second line and position. Values, caps and limits stay on the server.

### Results from version 1

- They keep their level and their stored answers (`player_levels.answers`), marked as version 1.
- When a sport moves to version 2, its level row offers to take the new survey (COURTAL-181). Nothing is rescored automatically: version 1 answers do not map one to one onto the new questions.
- Taking the new survey gives a new level, as taking the survey again does today.

### Where this differs from the story

- The anchor line says "pick the one that rates you lower" rather than "pick the lower one": the answers are listed from weakest to strongest, so the lower answer on the screen is the stronger one.
- Recency has "I do now, after a break of a year or more": the returner in phase 1 (tennis F) plays every week again, so "I do now" alone would not catch them.
- Coaching is folded into the highest level ever, to leave room for each sport's own questions within 10.
- Each sport's "what you play now" replaces "Where would you place yourself".

Values and caps here are a starting point: each sport's story tunes them by simulation, and COURTAL-187 checks them against real players.

## Tennis

Version 2, in the new shape. A player sees at most 10 questions.

**1. Do you mostly play singles or doubles?** / *Ce joci de obicei, simplu sau dublu?*

Context: stored, not scored.

| Answer | Răspuns | Sets position |
|---|---|---|
| Singles | Simplu |  |
| Doubles | Dublu |  |
| Both | Și simplu, și dublu |  |

**2. What kind of tennis do you play now?** / *Ce fel de tenis joci acum?*

Scored, weight 1.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I only take lessons, and have not played a full set with the score kept | Iau doar lecții și nu am jucat încă un set întreg, cu scor | 0.3 | 2.5 |  |  |
| I hit with friends, but we rarely keep score | Bat mingea cu prietenii, dar rar ținem scorul | 1.6 |  |  | rally, serve, return, net at most 4.5 |
| I play sets with the score kept, with friends or at a club | Joc seturi cu scor, cu prietenii sau la un club | 3.4 |  |  | rally, serve, return, net at most 4.5 |
| I play matches in a league or in amateur tournaments | Joc meciuri în ligi sau în turnee de amatori | 3.8 |  |  | rally, serve, return, net at most 4.5 |
| I play federation competitions, with a licence (legitimație) | Joc în competiții ale federației (FRT), cu legitimație | 5.6 |  |  |  |

**3. From the back of the court, against a ball at medium pace...** / *De pe linia de fund, la o minge cu ritm mediu...*

Scored, weight 2.5.

Line above it: Think of a normal match against players at your level. If you are between two answers, pick the one that rates you lower. Answer for tennis only: other sports do not count here. / *Gândește-te la un meci obișnuit cu jucători de nivelul tău. Dacă ești între două răspunsuri, alege-l pe cel care te plasează mai jos. Răspunde doar pentru tenis: alte sporturi nu contează aici.*

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I often miss after two or three shots | Greșesc des după două sau trei lovituri | 0.0 |  |  |  |
| I keep a slow rally going, but I cannot choose where the ball goes | Țin un schimb lent, dar nu pot alege încotro merge mingea | 1.6 |  |  |  |
| I keep the rally going and can place the ball, for example to my opponent's backhand | Țin schimbul și pot plasa mingea, de exemplu spre backhandul adversarului | 3.1 |  |  |  |
| I keep the ball deep in most rallies and rarely miss a medium ball | Țin mingea lungă în majoritatea schimburilor și rar greșesc o minge medie | 4.3 |  |  |  |
| I change pace and spin on purpose, and handle high balls | Schimb ritmul și efectul intenționat și mă descurc cu mingile înalte | 5.3 |  |  |  |
| I handle pace and finish points with deep or angled shots | Fac față mingilor rapide și termin punctele cu lovituri lungi sau în unghi | 5.8 |  |  |  |

**4. When you serve in a match...** / *Când servești într-un meci...*

Scored, weight 2.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I serve underarm, or most of my serves do not go in | Servesc de jos sau majoritatea serviciilor nu intră | 0.0 |  |  |  |
| My serves go in slowly, but I still double fault in some games | Servesc încet și tot fac duble greșeli în unele ghemuri | 1.6 |  |  |  |
| My second serve goes in reliably; double faults are rare | Al doilea serviciu intră sigur; dublele greșeli sunt rare | 3.1 |  |  |  |
| I place both serves and put spin on the second | Îmi plasez ambele servicii și îi dau efect celui de-al doilea | 4.6 |  |  |  |
| My serve wins free points against strong players, also under pressure | Câștig puncte directe din serviciu cu jucători buni, și sub presiune | 5.8 |  |  |  |

**5. When you return a serve...** / *Când returnezi un serviciu...*

Scored, weight 1.5.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I miss most returns, even of slow serves | Ratez majoritatea retururilor, chiar și la servicii lente | 0.0 |  |  |  |
| I get slow serves back, but rarely where I want | Trimit înapoi serviciile lente, dar rar unde vreau | 1.6 |  |  |  |
| I return medium serves deep or cross-court most of the time | De cele mai multe ori returnez serviciile medii lung sau în diagonală | 3.1 |  |  |  |
| I return fast serves, and attack a weak second serve | Returnez servicii rapide și atac al doilea serviciu când e slab | 4.6 |  |  |  |
| My return puts strong servers under pressure | Cu returul pun presiune pe jucători buni la serviciu | 5.8 |  |  |  |

**6. When you come to the net, or have to...** / *Când urci la fileu sau ești nevoit să urci...*

Scored, weight 1.

Line above it: Volleys in padel do not count here. / *Voleurile din padel nu contează aici.*

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I usually miss the volley | De obicei ratez voleul | 0.1 |  |  |  |
| I can volley a ball hit straight at me | Pot face voleu la o minge trimisă direct la mine | 1.6 |  |  |  |
| I stay back by choice, but I can volley a slow ball on both sides | Stau în spate din alegere, dar pot face voleu la o minge lentă pe ambele părți | 3.1 |  |  |  |
| I volley on both sides with control and put away easy smashes | Fac voleu controlat pe ambele părți și dau smash la mingile ușoare | 3.8 |  |  |  |
| I follow a good shot to the net and usually win the point there | Urc la fileu după o lovitură bună și de obicei câștig punctul acolo | 4.8 |  |  |  |
| I finish points at the net with volleys and smashes, even against pace | Termin punctele la fileu cu voleuri și smash-uri, chiar și la mingi rapide | 5.8 |  |  |  |

**7. In doubles...** / *La dublu...*

Scored, weight 1.5. Follow-up: shown only after "Doubles", "Both" to "Do you mostly play singles or doubles?".

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I am often not sure where to stand, or I stay at the back | Adesea nu știu unde să stau sau rămân în spate | 0.3 |  |  |  |
| We play one up and one back and mostly stay there | Jucăm unul la fileu și unul în spate și cam rămânem așa | 2.1 |  |  |  |
| I move with my partner, and lob over the net player when I am in trouble | Mă mișc împreună cu partenerul și dau lob peste jucătorul de la fileu când sunt în dificultate | 3.4 |  |  |  |
| I poach at the net when it is on, and we switch sides when we are lobbed | Intru pe mingea de la fileu când se poate și schimbăm partea când primim lob | 4.6 |  |  |  |
| We play to a plan: we close the net together and finish points there | Jucăm după un plan: urcăm împreună la fileu și terminăm punctele acolo | 5.8 |  |  |  |

**8. When did you last play tennis every week for a few months?** / *Când ai jucat ultima dată tenis în fiecare săptămână, câteva luni la rând?*

Scored with weight 0: it only sets caps and limits.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I still do | Încă joc în fiecare săptămână |  |  |  |  |
| I do again now, after a break of a year or more | Joc din nou în fiecare săptămână, după o pauză de un an sau mai mult |  |  |  | years, highest at most 4.8 |
| Within the last year | În ultimul an |  |  |  |  |
| 1 to 3 years ago | Acum 1 până la 3 ani |  |  |  | years, highest at most 4.8 |
| More than 3 years ago | Acum mai mult de 3 ani |  |  |  | years, highest at most 4.5 |
| I never have | Nu am jucat niciodată regulat |  |  |  | years, highest at most 3.0 |

**9. How long have you played tennis, in total?** / *De cât timp joci tenis, în total?*

Scored, weight 0.5.

Line above it: Count only the time you were playing, not the breaks. / *Socotește doar perioadele în care ai jucat, fără pauze.*

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Less than a year | Mai puțin de un an | 0.8 | 2.5 |  |  |
| 1 to 3 years | Între 1 și 3 ani | 2.4 | 4.5 |  |  |
| 3 to 5 years | Între 3 și 5 ani | 3.7 |  |  |  |
| More than 5 years | Mai mult de 5 ani | 4.9 |  |  |  |

**10. What is the highest level of tennis you have ever played?** / *Care este cel mai înalt nivel la care ai jucat vreodată tenis?*

Scored, weight 1.5.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Only with friends | Doar cu prietenii | 1.8 |  |  |  |
| Lessons or a club group, never licensed | Lecții sau o grupă la club, fără legitimație | 3.1 |  |  |  |
| Amateur tournaments or leagues | Turnee sau ligi de amatori | 3.6 |  |  |  |
| Licensed as a junior, a few federation tournaments | Am avut legitimație la juniori și am jucat câteva turnee ale federației | 4.1 |  | 3.0 |  |
| Ranked as a junior, or national junior championships | Cu clasament național la juniori sau la campionatele naționale de juniori | 5.3 |  | 4.5 |  |
| Licensed as a senior, in national competitions | Am avut legitimație la seniori și am jucat în competiții naționale | 5.9 |  | 5.0 |  |
| A national senior ranking, or international (ITF) tournaments | Cu clasament național la seniori sau în turnee internaționale (ITF) | 7.0 |  | 5.5 |  |


## Padel

Version 2, in the new shape. A player sees at most 10 questions.

**1. Have you played tennis, squash or another racket sport regularly?** / *Ai jucat regulat tenis, squash sau alt sport cu rachetă?*

Context: stored, not scored.

| Answer | Răspuns | Sets position |
|---|---|---|
| No | Nu |  |
| Yes, for fun | Da, de plăcere |  |
| Yes, at a club or in competitions | Da, la un club sau în competiții |  |

**2. How do you play padel now?** / *Cum joci padel acum?*

Scored, weight 1.25.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I am learning in classes and have not played a full match yet | Învăț la cursuri și nu am jucat încă un meci întreg | 0.3 | 1.5 |  |  |
| I play with the same friends or colleagues | Joc cu aceiași prieteni sau colegi | 1.9 | 3.0 |  |  |
| I play open matches with people I don't know, at a club or in an app | Joc meciuri deschise (open match) cu oameni pe care nu îi cunosc, la un club sau într-o aplicație | 2.6 |  |  |  |
| I play in club tournaments or a league, with a draw | Joc în turnee de club sau într-o ligă, cu tablou (grupe și eliminatorii) | 3.3 |  |  |  |
| I play national circuit tournaments | Joc în turnee din circuitul național | 4.2 |  |  |  |

**3. When the ball comes back off the back glass...** / *Când mingea revine din geamul din spate...*

Scored, weight 2.5.

Line above it: Think of a normal match against players at your level. If you are between two answers, pick the one that rates you lower. Answer for padel only: other sports do not count here. / *Gândește-te la un meci obișnuit cu jucători de nivelul tău. Dacă ești între două răspunsuri, alege-l pe cel care te plasează mai jos. Răspunde doar pentru padel: alte sporturi nu contează aici.*

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I try to hit it before it reaches the glass | Încerc să o lovesc înainte să ajungă la geam | 0.5 | 2.0 |  |  |
| I let it come off the glass, but I am often late | O las să revină din geam, dar ajung des târziu | 1.5 | 2.8 |  |  |
| I return it, usually with a lob | O returnez, de obicei cu un lob | 2.5 |  |  |  |
| I return balls off the side and back glass, and lob so we can go up to the net | Returnez mingile din geamul lateral și din spate și dau lob ca să urcăm la fileu | 3.4 |  |  |  |
| I handle hard balls and the corner, where the ball comes off both glasses, and sometimes attack | Mă descurc cu mingile tari și cu colțul, unde mingea revine din ambele geamuri, și uneori atac | 4.3 |  |  |  |
| I attack off the glass with fast balls, forehand and backhand | Atac din geam cu mingi rapide, și cu forehand, și cu backhand | 4.8 |  |  |  |

**4. In padel, when a lob goes over your head at the net...** / *În padel, când primești un lob peste cap la fileu...*

Scored, weight 2.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I let it go and we lose the net | O las să treacă și pierdem fileul | 0.6 |  |  |  |
| I hit it back any way I can, often with a hard flat smash | O trimit înapoi cum pot, de multe ori cu un smash plat și tare | 1.7 |  |  |  |
| I let it bounce and play it off the back glass, or try a bandeja that works about half the time | O las să sară și o joc după ce revine din geamul din spate sau încerc o bandeja care îmi iese cam o dată din două | 2.3 |  |  |  |
| I play a bandeja (a sliced overhead that keeps the net), and it usually works | Joc o bandeja (o lovitură de sus, tăiată, care păstrează fileul) și de obicei îmi iese | 3.2 |  |  |  |
| I choose between bandeja and víbora (faster, with side spin) by the ball | Aleg între bandeja și víbora (mai rapidă, cu efect lateral) după minge | 4.2 |  |  |  |
| When the lob is short, I usually win the point with a smash | Când lobul e scurt, de obicei câștig punctul cu un smash | 4.6 |  |  |  |

**5. In padel, when a medium ball comes at you at the net...** / *În padel, când o minge medie vine spre tine la fileu...*

Scored, weight 1.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I let it bounce or step back | O las să sară sau mă retrag | 0.9 |  |  |  |
| I punch it flat, and it often goes long or comes back off the glass | Dau un voleu plat și de multe ori iese lung sau revine din geam | 1.7 |  |  |  |
| I play a controlled volley to their feet or the open side | Fac un voleu controlat la picioarele lor sau în partea liberă | 3.1 |  |  |  |
| I play low, sliced volleys that keep the net | Fac voleuri joase, tăiate, care păstrează fileul | 4.1 |  |  |  |

**6. With your partner...** / *Cu partenerul tău...*

Scored, weight 2.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I mostly stay where I am | Rămân de obicei unde sunt | 0.6 |  |  |  |
| We often end up one at the net and one at the back | Ajungem des unul la fileu și unul în spate | 1.6 |  |  |  |
| We go to the net and back together | Urcăm la fileu și ne retragem împreună | 2.8 |  |  |  |
| After a good lob we go up to the net together and keep it | După un lob bun urcăm împreună la fileu și îl păstrăm | 3.7 |  |  |  |
| We adapt our game to the opponents during the match | Ne adaptăm jocul după adversari, în timpul meciului | 4.5 |  |  |  |

**7. When did you last play padel every week for a few months?** / *Când ai jucat ultima dată padel în fiecare săptămână, câteva luni la rând?*

Scored with weight 0: it only sets caps and limits.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I still do | Încă joc în fiecare săptămână |  |  |  |  |
| I do again now, after a break of a year or more | Joc din nou în fiecare săptămână, după o pauză de un an sau mai mult |  |  |  | years, highest at most 4.0 |
| Within the last year | În ultimul an |  |  |  |  |
| 1 to 3 years ago | Acum 1 până la 3 ani |  | 3.8 |  | years, highest at most 4.0 |
| More than 3 years ago | Acum mai mult de 3 ani |  | 3.4 |  | years, highest at most 3.5 |
| I never have | Nu am jucat niciodată regulat |  |  |  | years, highest at most 2.5 |

**8. How long have you played padel, in total?** / *De cât timp joci padel, în total?*

Scored, weight 0.5.

Line above it: Count only the time you were playing padel, not other racket sports or the breaks. / *Socotește doar perioadele în care ai jucat padel, fără alte sporturi cu rachetă și fără pauze.*

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Less than a year | Mai puțin de un an | 0.9 | 2.8 |  |  |
| 1 to 3 years | Între 1 și 3 ani | 2.0 | 4.0 |  |  |
| 3 to 5 years | Între 3 și 5 ani | 3.1 |  |  |  |
| More than 5 years | Mai mult de 5 ani | 3.7 |  |  |  |

**9. What is the highest level of padel you have ever played?** / *Care este cel mai înalt nivel la care ai jucat vreodată padel?*

Scored, weight 0.75.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Only with friends | Doar cu prietenii | 1.5 |  |  |  |
| Classes or open matches | Cursuri sau meciuri deschise | 2.4 |  |  |  |
| Club tournaments or leagues, with a draw | Turnee de club sau ligi, cu tablou (grupe și eliminatorii) | 3.3 |  |  |  |
| National circuit tournaments | Turnee din circuitul național | 3.9 |  |  |  |
| The strongest category of the national circuit | Cea mai puternică categorie din circuitul național | 5.3 |  | 3.5 |  |

**10. Which side do you usually play?** / *Pe ce parte joci de obicei?*

Context: stored, not scored.

| Answer | Răspuns | Sets position |
|---|---|---|
| Right | Dreapta | right |
| Left | Stânga | left |
| Both | Amândouă |  |
| Not sure yet | Încă nu știu |  |


## Football

Version 2, in the new shape. A player sees at most 9 questions.

**1. Where do you usually play?** / *Unde joci de obicei?*

Context: stored, not scored.

| Answer | Răspuns | Sets position |
|---|---|---|
| In goal: it is my place | În poartă: e locul meu | gk |
| At the back | În apărare | def |
| In midfield | La mijloc | mid |
| Up front | În atac | fwd |
| Wherever I am needed | Pe unde e nevoie |  |

**2. How do you play football now?** / *Cum joci fotbal acum?*

Scored, weight 1.2.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I have only played a few times, never a full game | Am jucat doar de câteva ori, niciodată un meci întreg | 0.3 | 1.5 |  |  |
| Games with friends, colleagues or a group anyone can join | Meciuri între prieteni, colegi sau într-un grup unde poate veni oricine | 2.1 |  |  | ball, reading at most 4.8 |
| Friendly tournaments, such as cups between companies | Turnee amicale, de exemplu cupe între firme | 3.1 |  |  | ball, reading at most 5.0 |
| A team in an amateur or company league | O echipă într-o ligă de amatori sau între firme | 3.7 |  |  |  |
| A club's youth squad, at county level | Lotul de juniori al unui club, la nivel județean | 4.1 |  |  |  |
| Liga 5 | Liga 5 | 4.6 |  |  |  |
| A minifootball or futsal championship that qualifies for the national stage | Un campionat de minifotbal sau futsal care califică la faza națională | 4.8 |  |  |  |
| Liga 4, or a national junior championship (U17, U19) | Liga 4 sau un campionat național de juniori (U17, U19) | 5.3 |  |  |  |
| Liga 3 or higher | Liga 3 sau mai sus | 6.3 |  |  |  |

**3. When the ball comes to you...** / *Când mingea vine la tine...*

Scored, weight 2.

Line above it: Think of a normal game against players at your level. If you are between two answers, pick the one that rates you lower. Answer for football only: other sports do not count here. / *Gândește-te la un meci obișnuit cu jucători de nivelul tău. Dacă ești între două răspunsuri, alege-l pe cel care te plasează mai jos. Răspunde doar pentru fotbal: alte sporturi nu contează aici.*

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I often lose control of it | Îmi scapă des mingea | 0.4 |  |  |  |
| I need several touches and some space before I pass | Am nevoie de mai multe atingeri și de puțin spațiu înainte să pasez | 1.7 |  |  |  |
| I control it with one or two touches and pass about 10 metres with either foot; in goal, I catch it and throw it to a teammate | O preiau din una sau două atingeri și pasez cam 10 metri cu ambele picioare; în poartă, o prind și o arunc la un coleg | 3.2 |  |  |  |
| I keep it under pressure and pass it on, or get past a player when it is on; in goal, I start attacks quickly | O păstrez sub presiune și o pasez mai departe sau driblez când se poate; în poartă, pornesc atacul repede | 4.6 |  |  |  |
| In most games, the other team puts two players on me; in goal, I win most one-on-ones | În majoritatea meciurilor mă dublează adversarii; în poartă, câștig cele mai multe dueluri unu la unu | 6.1 |  |  |  |

**4. What would teammates say you do on the pitch?** / *Ce ar spune colegii că faci pe teren?*

Scored, weight 2.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I am not sure where to stand | Nu prea știu unde să mă pun | 0.4 |  |  |  |
| I run after the ball | Alerg după minge | 1.7 |  |  |  |
| I move into space to get the ball, and pass to the free player | Mă demarc ca să primesc mingea și o pasez jucătorului liber | 3.2 |  |  |  |
| I look around before the ball comes, and know my next pass | Mă uit în jur înainte să vină mingea și știu deja următoarea pasă | 4.1 |  |  |  |
| I cover for teammates and keep our team in shape | Îi acopăr pe colegi și țin echipa așezată | 4.8 |  |  |  |
| I set the tempo: teammates give me the ball when we need to keep it | Eu dau ritmul: colegii îmi dau mingea când trebuie să o păstrăm | 5.3 |  |  |  |

**5. In the last 10 minutes of a game, when everyone is tired...** / *În ultimele 10 minute ale unui meci, când toți sunt obosiți...*

Scored, weight 1. Follow-up: shown only after "At the back", "In midfield", "Up front", "Wherever I am needed" to "Where do you usually play?".

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I walk most of it | Merg la pas aproape tot timpul | 0.8 |  |  |  |
| I run when the ball is near me | Alerg când mingea e aproape de mine | 2.1 |  |  |  |
| I still track back every time | Încă mă întorc în apărare de fiecare dată | 3.7 |  |  |  |
| I press and sprint until the end | Presez și sprintez până la final | 5.0 |  |  |  |

**6. In the last three months, how often have you played football?** / *În ultimele trei luni, cât de des ai jucat fotbal?*

Scored, weight 0.5.

Line above it: If your season is on a break, answer for the last three months you played. / *Dacă sezonul tău e în pauză, răspunde pentru ultimele trei luni în care ai jucat.*

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Once or twice, or not at all | O dată sau de două ori, sau deloc | 0.8 | 3.0 |  |  |
| About once or twice a month | Cam o dată sau de două ori pe lună | 2.3 | 3.2 |  |  |
| About once a week | Cam o dată pe săptămână | 3.4 |  |  |  |
| Twice a week or more | De două ori pe săptămână sau mai des | 4.5 |  |  |  |

**7. When did you last play football every week for a few months?** / *Când ai jucat ultima dată fotbal în fiecare săptămână, câteva luni la rând?*

Scored with weight 0: it only sets caps and limits.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I still do | Încă joc în fiecare săptămână |  |  |  |  |
| I do again now, after a break of a year or more | Joc din nou în fiecare săptămână, după o pauză de un an sau mai mult |  |  |  | years, highest at most 4.6 |
| Within the last year | În ultimul an |  |  |  |  |
| 1 to 3 years ago | Acum 1 până la 3 ani |  |  |  | years, highest at most 4.2 |
| More than 3 years ago | Acum mai mult de 3 ani |  | 4.0 |  | years, highest at most 3.4 |
| I never have | Nu am jucat niciodată regulat |  |  |  | years, highest at most 3.0 |

**8. How long have you played football, in total?** / *De cât timp joci fotbal, în total?*

Scored, weight 0.5.

Line above it: Count only the time you were playing, not the breaks. / *Socotește doar perioadele în care ai jucat, fără pauze.*

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Less than a year | Mai puțin de un an | 1.0 | 2.4 |  |  |
| 1 to 3 years | Între 1 și 3 ani | 2.5 | 3.0 |  |  |
| 3 to 5 years | Între 3 și 5 ani | 3.4 |  |  |  |
| More than 5 years | Mai mult de 5 ani | 3.9 |  |  |  |

**9. What is the highest level of football you have ever played?** / *Care este cel mai înalt nivel la care ai jucat vreodată fotbal?*

Scored, weight 0.8.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Only with friends or in open groups | Doar cu prietenii sau în grupuri deschise | 1.7 |  |  |  |
| School or university teams, or friendly tournaments | Echipa școlii sau a facultății, ori turnee amicale | 2.8 |  |  |  |
| Amateur or company leagues | Ligi de amatori sau între firme | 3.5 |  |  |  |
| A club's youth squad (juniori), with a licence (legitimație) | Juniori la un club, cu legitimație | 3.9 |  | 2.6 |  |
| Liga 5 as a senior | Liga 5 la seniori | 4.7 |  |  |  |
| Minifootball or futsal that qualifies for the national stage | Minifotbal sau futsal, într-un campionat cu calificare la faza națională | 4.8 |  | 3.2 |  |
| A national junior championship (U17, U19) or a professional club's academy | Un campionat național de juniori (U17, U19) sau academia unui club profesionist | 5.0 |  | 3.6 |  |
| Liga 4 as a senior | Liga 4 la seniori | 5.3 |  | 3.4 |  |
| Liga 3 | Liga 3 | 6.1 |  | 5.0 |  |
| Liga 1 or 2, or professional abroad | Liga 1 sau 2, ori profesionist în străinătate | 7.0 |  | 6.0 |  |


## Volleyball

Version 2, in the new shape. A player sees at most 10 questions.

**1. Which game do you mostly play?** / *Ce joci de obicei?*

Context: stored, not scored.

| Answer | Răspuns | Sets position |
|---|---|---|
| Indoor, 6 a side | În sală, 6 la 6 |  |
| Beach, 2 a side | Pe plajă, 2 la 2 |  |
| 4 a side, anywhere | 4 la 4, oriunde |  |

**2. What is your main role?** / *Care e rolul tău principal?*

Context: stored, not scored.

Line above it: On the beach, pick "I play everywhere". / *Pe plajă, alege „Joc peste tot”.*

| Answer | Răspuns | Sets position |
|---|---|---|
| I play everywhere | Joc peste tot |  |
| Mostly attacker on the side | Mai ales atacant pe extremă | outside |
| Opposite | Universal | opp |
| Middle or blocker | Centru sau blocaj | middle |
| Mostly setter | Mai ales ridicător | setter |
| Mostly defence or libero | Mai ales apărare sau libero |  |

**3. Out of 10 serves in a normal game...** / *Din 10 servicii într-un meci obișnuit...*

Scored, weight 1.5.

Line above it: Think of a normal match against players at your level. If you are between two answers, pick the one that rates you lower. Answer for volleyball only: other sports do not count here. On the beach, think of a normal day with some wind. / *Gândește-te la un meci obișnuit cu jucători de nivelul tău. Dacă ești între două răspunsuri, alege-l pe cel care te plasează mai jos. Răspunde doar pentru volei: alte sporturi nu contează aici. Pe plajă, gândește-te la o zi obișnuită, cu puțin vânt.*

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Fewer than half go over and in | Mai puțin de jumătate trec și intră în teren | 0.2 |  |  |  |
| Five or six go in, underarm or a soft overarm | Din 10, cinci sau șase intră, de jos sau de sus, ușor | 1.8 |  |  |  |
| Seven or eight go in, overarm | Din 10, șapte sau opt intră, de sus | 3.2 |  |  |  |
| Nine or ten go in, and I can aim at a zone or a player | Din 10, nouă sau zece intră și pot ținti o zonă sau un jucător | 4.4 |  |  |  |
| Nearly all go in, aimed, and the other side often cannot pass them well | Aproape toate intră, țintite, și adversarii de multe ori nu le pot prelua bine | 5.4 |  |  |  |

**4. When an easy ball comes over the net, or an easy serve...** / *Când primești o minge ușoară peste fileu sau un serviciu ușor...*

Scored, weight 1.5.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| It often goes off my arms in any direction | Îmi sare des de pe brațe în orice direcție | 0.2 | 2.2 |  |  |
| It stays on our side, but someone has to chase it | Rămâne la noi, dar cineva trebuie să alerge după ea | 1.8 | 3.2 |  |  |
| Most land where a teammate can set them without moving far | Majoritatea ajung unde un coleg le poate ridica fără să se miște mult | 3.3 |  |  |  |
| Almost every one lands on the spot we want, easy to set | Aproape fiecare ajunge unde vrem, ușor de ridicat | 4.7 |  |  |  |

**5. When a hard serve or a hard attack comes to you...** / *Când primești un serviciu puternic sau un atac tare...*

Scored, weight 2.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I rarely keep it in play | Rar o țin în joc | 0.7 | 2.6 |  |  |
| I keep it in play on our side | O țin în joc, pe partea noastră | 2.3 | 3.4 |  |  |
| I usually pass it to where it can be set | De obicei o preiau unde poate fi ridicată | 3.9 |  |  |  |
| I pass most hard serves to target, and dig hard attacks I can reach | Preiau la țintă majoritatea serviciilor puternice și scot atacurile tari la care ajung | 4.7 |  |  |  |
| I pass even jump serves and hard attacks to target, most of the time | Preiau la țintă chiar și servicii din săritură și atacuri tari, de cele mai multe ori | 5.2 |  |  |  |

**6. When you make the second touch...** / *Când faci a doua atingere...*

Scored, weight 1.25. Follow-up: shown only after "I play everywhere", "Mostly attacker on the side", "Opposite", "Mostly setter" to "What is your main role?".

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I just send it up or over | Doar o trimit în sus sau peste fileu | 0.4 |  |  |  |
| I bump set, but it is often hard to hit | O ridic din antebrațe, dar de multe ori e greu de atacat | 1.8 |  |  |  |
| I set with my hands, or bump accurately, on good passes | Ridic cu degetele sau precis din antebrațe la pasele bune | 3.3 |  |  |  |
| I set every attacker indoors, or put any pass where my partner wants it on the beach | Ridic la orice atacant în sală sau pun orice pasă unde o vrea partenerul pe plajă | 4.7 |  |  |  |
| I make hittable sets from bad passes, and change their height and speed | Fac ridicări bune de atacat din pase proaste și le schimb înălțimea și viteza | 5.6 |  |  |  |

**7. When you attack...** / *Când ataci...*

Scored, weight 1.25. Follow-up: shown only after "I play everywhere", "Mostly attacker on the side", "Opposite", "Middle or blocker" to "What is your main role?".

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I push or tip the ball over | Împing sau plasez mingea peste fileu | 0.4 |  |  |  |
| I swing at good sets; about half land in | Lovesc la ridicările bune; cam jumătate intră | 1.8 |  |  |  |
| I use a run-up and hit most good sets into the court | Îmi iau elan și lovesc în teren majoritatea ridicărilor bune | 3.3 |  |  |  |
| I hit where I choose, line, angle or tip, on good sets | Lovesc unde aleg, pe linie, în diagonală sau plasat, la ridicările bune | 4.7 |  |  |  |
| I score from imperfect sets and against a block | Înscriu din ridicări imperfecte și în fața blocajului | 5.5 |  |  |  |

**8. When you do not have the ball...** / *Când nu ai mingea...*

Scored, weight 1.25.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I am often not sure where to stand; we sometimes run into each other | Adesea nu știu unde să stau; uneori ne ciocnim | 0.2 |  |  |  |
| We get three touches in most rallies, and I go where I am needed | Facem trei atingeri în majoritatea fazelor și merg unde e nevoie | 1.8 |  |  |  |
| I know where to stand when we receive and defend, and I call the ball | Știu unde să stau la preluare și în apărare și strig mingea | 3.4 |  |  |  |
| I move to cover before the ball is hit, and block or defend by the attacker | Mă mut să acopăr atacul înainte de lovire și blochez sau apăr după atacant | 4.7 |  |  |  |
| I read the other side's attack before contact, and move before the hitter swings | Citesc atacul advers înainte de lovire și mă mut înainte ca atacantul să lovească | 5.6 |  |  |  |

**9. When did you last play this game (the one you picked first) every week for a few months?** / *Când ai jucat ultima dată acest tip de joc (cel ales la început) în fiecare săptămână, câteva luni la rând?*

Scored with weight 0: it only sets caps and limits.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I still do | Încă joc în fiecare săptămână |  |  |  |  |
| I do now, but I started this game less than a year ago | Da, dar am început acest tip de joc acum mai puțin de un an |  | 3.6 |  | highest at most 3.4 |
| I do again now, after a break of a year or more | Joc din nou în fiecare săptămână, după o pauză de un an sau mai mult |  |  |  | highest at most 4.6 |
| Within the last year | În ultimul an |  |  |  |  |
| 1 to 3 years ago | Acum 1 până la 3 ani |  |  |  | highest at most 4.4 |
| More than 3 years ago | Acum mai mult de 3 ani |  | 4.4 |  | highest at most 3.6 |
| I never have | Nu am jucat niciodată regulat |  | 3.4 |  | highest at most 3.0 |

**10. What is the highest level of volleyball you have ever played?** / *Care este cel mai înalt nivel la care ai jucat vreodată volei?*

Scored, weight 1.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Only with friends or at open sessions | Doar cu prietenii sau la sesiuni deschise | 1.9 |  |  |  |
| A weekly group or a course for adults | O grupă săptămânală sau un curs pentru adulți | 2.5 |  |  |  |
| A school team | Echipa școlii | 2.7 |  |  |  |
| A university team | Echipa facultății | 3.2 |  |  |  |
| Amateur leagues or tournaments | Ligi sau turnee de amatori | 3.7 |  |  |  |
| Beach tournaments with points in the national beach ranking | Turnee pe plajă cu puncte în clasamentul național de volei pe plajă | 4.2 |  |  |  |
| Licensed with a club, as a cadet or junior | Legitimație la un club, la cadeți sau juniori | 4.3 |  | 2.8 |  |
| A national junior final tournament | Un turneu final național de juniori | 5.4 |  | 3.6 |  |
| The national beach championship, open category | Campionatul național de volei pe plajă, categoria open | 5.5 |  | 3.6 |  |
| Licensed as a senior, in Divizia A2 | Legitimație la seniori, în Divizia A2 | 6.0 |  | 4.2 |  |
| Divizia A1, or abroad at a similar level | Divizia A1 sau în străinătate la un nivel similar | 7.0 |  | 5.5 |  |


## Basketball

Version 2, in the new shape. A player sees at most 9 questions.

**1. Where do you usually play on court?** / *Unde joci de obicei pe teren?*

Context: stored, not scored.

| Answer | Răspuns | Sets position |
|---|---|---|
| Guard: I bring the ball up | Fundaș: duc mingea în jumătatea adversă | guard |
| Forward: on the wing | Extremă: pe aripă | bfwd |
| Center: near the basket | Pivot: aproape de coș | center |
| Anywhere | Oriunde |  |

**2. How do you play basketball now?** / *Cum joci baschet acum?*

Scored, weight 1.25.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I have only played a few times, never a full game | Am jucat doar de câteva ori, niciodată un meci întreg | 0.2 | 1.5 |  |  |
| I am not playing at the moment | Acum nu joc | 2.3 |  |  | shoot, dribble, defence, team at most 4.0 |
| Games with friends, colleagues or a regular pickup run, in a hall or at a park | Meciuri cu prieteni, colegi sau la un grup de pick-up, în sală sau în parc | 2.3 |  |  |  |
| Open 3x3 or streetball events | Turnee deschise de 3x3 sau streetball | 3.0 |  |  |  |
| An amateur league | O ligă de amatori | 3.6 |  |  |  |
| The county championship, a club's second team or a club's youth team | Campionatul județean, echipa a doua sau echipa de juniori a unui club | 4.5 |  |  |  |
| Liga 1 | Liga 1 | 5.9 |  |  |  |
| The Liga Națională | Liga Națională | 6.9 |  |  |  |

**3. When you shoot in a game...** / *Când arunci la coș într-un meci...*

Scored, weight 2.

Line above it: Think of a normal game against players at your level. If you are between two answers, pick the one that rates you lower. Answer for basketball only: other sports do not count here. / *Gândește-te la un meci obișnuit cu jucători de nivelul tău. Dacă ești între două răspunsuri, alege-l pe cel care te plasează mai jos. Răspunde doar pentru baschet: alte sporturi nu contează aici.*

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I rarely score, even close to the basket | Înscriu rar, chiar și de aproape de coș | 0.2 |  |  |  |
| I make layups with my stronger hand when nobody is on me | Reușesc lay-up-uri cu mâna mai bună când nu mă marchează nimeni | 1.5 |  |  |  |
| I make layups with either hand, and open shots from near the free throw line | Reușesc lay-up-uri cu ambele mâini și aruncări nemarcate de lângă linia de aruncări libere | 3.0 |  |  |  |
| My open threes go in often enough that defenders must close out on me, or I finish through contact near the basket | Aruncările mele de trei, când sunt nemarcat, intră destul de des încât apărătorii trebuie să iasă la mine, sau finalizez sub coș chiar și cu contact | 4.4 |  |  |  |
| I score when closely guarded: off the dribble, or over taller players near the basket | Înscriu și când sunt marcat strâns: din dribling sau peste jucători mai înalți, sub coș | 5.4 |  |  |  |

**4. When a defender comes at you with the ball...** / *Când un apărător vine la tine și ai mingea...*

Scored, weight 1.5. Follow-up: shown only after "Guard: I bring the ball up", "Forward: on the wing", "Anywhere" to "Where do you usually play on court?".

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I lose the ball or stop dribbling | Pierd mingea sau mă opresc din dribling | 0.2 |  |  |  |
| I keep it with my stronger hand if I have space | O păstrez cu mâna mai bună dacă am spațiu | 1.5 |  |  |  |
| I dribble with either hand without looking at the ball | Driblez cu ambele mâini fără să mă uit la minge | 3.0 |  |  |  |
| I change pace or direction to get past my defender, even when pressed | Schimb ritmul sau direcția ca să trec de apărătorul meu, chiar și când sunt presat | 4.2 |  |  |  |
| I get past pressure from any defender, with either hand | Trec de presiunea oricărui apărător, cu oricare mână | 5.4 |  |  |  |

**5. In defence...** / *În apărare...*

Scored, weight 2.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I mostly follow the ball | Mai mult urmăresc mingea | 0.2 | 2.8 |  |  |
| I stay with my player when someone reminds me | Rămân cu omul meu când cineva îmi amintește | 1.5 | 3.6 |  |  |
| I stay between my player and the basket, and box out | Stau între omul meu și coș și fac box-out la recuperare | 3.0 | 4.6 |  |  |
| I help when a teammate is beaten, and get back to my player in time | Ajut când un coleg e depășit și revin la timp la omul meu | 4.4 |  |  |  |
| I guard the other team's best player and direct our defence | Îl apăr pe cel mai bun jucător advers și organizez apărarea noastră | 5.4 |  |  |  |

**6. How do you play with your teammates?** / *Cum joci cu colegii?*

Scored, weight 1.25.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I am still learning where to stand | Încă învăț unde să stau | 0.2 |  |  |  |
| I pass and then mostly stand | Pasez și apoi mai mult stau | 1.5 |  |  |  |
| I pass and cut, set screens and fill the open space | Pasez și tai spre coș, pun blocaje și ocup spațiul liber | 3.0 |  |  |  |
| Coming off a screen, I find the teammate rolling to the basket or the open shooter | După un blocaj, îl găsesc pe coechipierul care intră spre coș sau pe cel nemarcat la aruncare | 4.2 |  |  |  |
| Even when we are pressed, I find the open teammate on most possessions | Chiar și sub presiune, îl găsesc pe coechipierul nemarcat în majoritatea atacurilor | 5.3 |  |  |  |

**7. When did you last play basketball every week for a few months?** / *Când ai jucat ultima dată baschet în fiecare săptămână, câteva luni la rând?*

Scored with weight 0: it only sets caps and limits.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| I still do | Încă joc în fiecare săptămână |  |  |  |  |
| I do again now, after a break of a year or more | Joc din nou în fiecare săptămână, după o pauză de un an sau mai mult |  |  |  | years, highest at most 4.6 |
| Within the last year | În ultimul an |  |  |  |  |
| 1 to 3 years ago | Acum 1 până la 3 ani |  |  |  | years, highest at most 4.4 |
| More than 3 years ago | Acum mai mult de 3 ani |  |  |  | years, highest at most 4.0 |
| I never have | Nu am jucat niciodată regulat |  |  |  | years, highest at most 3.0 |

**8. How long have you played basketball, in total?** / *De cât timp joci baschet, în total?*

Scored, weight 0.5.

Line above it: Count only the time you were playing, not the breaks. / *Socotește doar perioadele în care ai jucat, fără pauze.*

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Less than a year | Mai puțin de un an | 1.0 | 3.0 |  |  |
| 1 to 3 years | Între 1 și 3 ani | 2.5 | 4.5 |  |  |
| 3 to 5 years | Între 3 și 5 ani | 3.7 |  |  |  |
| More than 5 years | Mai mult de 5 ani | 4.8 |  |  |  |

**9. What is the highest level of basketball you have ever played?** / *Care este cel mai înalt nivel la care ai jucat vreodată baschet?*

Scored, weight 1.

| Answer | Răspuns | Value | Cap | Floor | Limit |
|---|---|---|---|---|---|
| Only with friends or in pickup games | Doar cu prietenii sau la pick-up | 2.2 |  |  |  |
| A school or university team | Echipa școlii sau a facultății | 3.0 |  |  |  |
| Open 3x3 or streetball events | Turnee deschise de 3x3 sau streetball | 2.9 |  |  |  |
| An amateur league | O ligă de amatori | 3.6 |  |  |  |
| A club's youth team, with a licence (legitimație) | Juniori la un club, cu legitimație | 4.0 |  | 2.6 |  |
| The county championship | Campionatul județean | 4.2 |  | 3.0 |  |
| National junior championships (U16, U18) | Campionatele naționale de juniori (U16, U18) | 4.9 |  | 3.7 |  |
| Liga 1 as a senior | Liga 1 la seniori | 6.1 |  | 4.5 |  |
| The Liga Națională, or professional abroad | Liga Națională sau profesionist în străinătate | 7.0 |  | 5.4 |  |

## Still open

- **Trust and adjusting from games:** left out for now, for COURTAL-126 (D24).
- **Checking the levels:** after the first players take it, compare their survey level with how they play, and tune the values and caps.
- **Romanian:** a Romanian speaker's review of every text here.
