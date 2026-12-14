# Level survey

The questions and scoring that give a player's starting level in each sport (COURTAL-125, decision D24). **A draft for the team to review.** The Romanian needs a Romanian speaker's check, like the other texts. The same content, for building it, is in [`level-survey.json`](level-survey.json). Both are made by [`level-survey.py`](level-survey.py): change the questions there and run `python docs/level-survey.py .`

## How it works

- One question per screen, with a progress bar, like Playtomic's onboarding. The wording here is ours.
- Each sport has 8 questions: where you would place yourself, three about the sport's own skills, then how long, how often and how seriously you play.
- No age or other personal questions: they are not needed for the level, and asking less is better for privacy (D15).
- The result screen shows the level, its band's name and description, and a slider to move it by up to 0.5, within 0 to 7.
- A level from the survey has **low trust** (D24); games and the other players' answers adjust it later.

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

## Tennis

**1. Where would you place yourself in tennis?** / *Unde te-ai situa la tenis?* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I am just starting | Sunt la început | 0.5 |  |
| Beginner | Începător | 1.5 |  |
| Intermediate | Intermediar | 3.0 |  |
| Advanced | Avansat | 4.5 |  |
| I compete regularly | Concurez în mod regulat | 5.8 |  |

**2. In a rally from the baseline...** / *În schimburile de pe linia de fund...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I rarely get the ball back over the net | Rar trimit mingea înapoi peste fileu | 0.5 |  |
| I keep short rallies going at a slow pace | Țin schimburi scurte într-un ritm lent | 2.0 |  |
| I rally steadily with forehand and backhand, and can aim | Țin schimburi constante cu forehand și backhand și pot ținti | 3.5 |  |
| I change pace and spin, and hold long, fast rallies | Schimb ritmul și efectul și țin schimburi lungi și rapide | 4.8 |  |
| I build points and finish them with heavy, precise shots | Construiesc punctele și le închid cu lovituri puternice și precise | 6.2 |  |

**3. On the serve...** / *La serviciu...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I serve underarm or often miss | Servesc de jos sau greșesc des | 0.5 |  |
| I get a simple first serve in, without much pace | Pun în teren un prim serviciu simplu, fără multă viteză | 2.0 |  |
| I serve with some pace and have a reliable second serve | Servesc cu ceva viteză și am un al doilea serviciu sigur | 3.5 |  |
| I place my serve and use slice or kick | Îmi plasez serviciul și folosesc slice sau kick | 4.8 |  |
| My serve wins free points, even against good players | Serviciul îmi aduce puncte directe, chiar și cu jucători buni | 6.2 |  |

**4. At the net...** / *La fileu...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I hardly ever go to the net | Aproape că nu urc la fileu | 0.5 |  |
| I volley only when the ball comes straight to me | Fac voleu doar când mingea vine direct la mine | 2.0 |  |
| I volley forehand and backhand, with some mistakes | Fac voleu din forehand și backhand, cu unele greșeli | 3.5 |  |
| I come in on purpose and finish with volleys and smashes | Urc intenționat și închid punctul cu voleuri și smash-uri | 4.8 |  |
| I play serve and volley and cover the net with confidence | Joc serviciu-voleu și acopăr fileul cu încredere | 6.2 |  |

**5. How long have you been playing tennis?** / *De cât timp joci tenis?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I have never played | Nu am jucat niciodată | 0.0 | 1.0 |
| Less than a year | Mai puțin de un an | 1.2 | 3.0 |
| 1 to 3 years | Între 1 și 3 ani | 2.5 | 4.5 |
| 3 to 5 years | Între 3 și 5 ani | 3.5 |  |
| More than 5 years | Mai mult de 5 ani | 4.5 |  |

**6. Have you trained with a coach or at a club?** / *Te-ai antrenat cu un antrenor sau la un club?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| No | Nu | 1.5 |  |
| Yes, in the past | Da, în trecut | 3.0 |  |
| Yes, I train now | Da, mă antrenez acum | 3.5 |  |
| Yes, for years, at a club or academy | Da, ani la rând, la un club sau o academie | 5.0 |  |

**7. How often do you play?** / *Cât de des joci?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| A few times a year | De câteva ori pe an | 1.0 |  |
| Once or twice a month | O dată sau de două ori pe lună | 2.3 |  |
| Every week | În fiecare săptămână | 3.3 |  |
| Several times a week | De mai multe ori pe săptămână | 4.3 |  |

**8. What kind of matches do you play?** / *Ce fel de meciuri joci?* (weight 1.5)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| Only games with friends | Doar meciuri cu prietenii | 2.0 | 4.9 |
| Friendly tournaments | Turnee amicale | 3.5 | 5.4 |
| Amateur leagues | Ligi de amatori | 4.5 |  |
| Federation competitions | Competiții federale | 5.7 |  |
| Professional or semi-professional | Profesionist sau semiprofesionist | 6.7 |  |


## Padel

**1. Where would you place yourself in padel?** / *Unde te-ai situa la padel?* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I am just starting | Sunt la început | 0.5 |  |
| Beginner | Începător | 1.5 |  |
| Intermediate | Intermediar | 3.0 |  |
| Advanced | Avansat | 4.5 |  |
| I compete regularly | Concurez în mod regulat | 5.8 |  |

**2. At the net...** / *La fileu...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I prefer to stay at the back | Prefer să stau în spate | 0.5 |  |
| I get the ball back, but often lose the point | Returnez mingea, dar pierd des punctul | 2.0 |  |
| I volley forehand and backhand and keep the ball low | Fac voleu din forehand și backhand și țin mingea joasă | 3.5 |  |
| I hold the net and choose where each volley goes | Țin fileul și aleg unde merge fiecare voleu | 4.8 |  |
| I control the net with deep, fast volleys that win points | Controlez fileul cu voleuri adânci și rapide care câștigă puncte | 6.2 |  |

**3. With the walls...** / *Cu pereții...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I hit the ball before it reaches the wall | Lovesc mingea înainte să ajungă la perete | 0.5 |  |
| I let it come off the back wall, often too late | O las să iasă din peretele din spate, de multe ori prea târziu | 2.0 |  |
| I return balls off the back wall; two walls are still hard | Returnez mingile din peretele din spate; cele din doi pereți îmi sunt încă grele | 3.5 |  |
| I read balls off two walls and return them under pressure | Citesc mingile din doi pereți și le returnez sub presiune | 4.8 |  |
| I attack off the walls with fast exits, forehand and backhand | Atac din pereți cu ieșiri rapide, din forehand și backhand | 6.2 |  |

**4. With high balls...** / *La mingile înalte...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I let them go or hit them any way I can | Le las sau le lovesc cum pot | 0.5 |  |
| I play a simple overhead to stay in the point | Dau o lovitură simplă de deasupra capului ca să rămân în punct | 2.0 |  |
| I play a controlled bandeja to keep the net | Joc o bandeja controlată ca să păstrez fileul | 3.5 |  |
| I choose between bandeja, víbora and smash | Aleg între bandeja, víbora și smash | 4.8 |  |
| I win points with smashes that bounce out of the court | Câștig puncte cu smash-uri care ies din teren | 6.2 |  |

**5. How long have you been playing padel or another racket sport?** / *De cât timp joci padel sau alt sport cu racheta?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I have never played | Nu am jucat niciodată | 0.0 | 1.0 |
| Less than a year | Mai puțin de un an | 1.2 | 3.0 |
| 1 to 3 years | Între 1 și 3 ani | 2.5 | 4.5 |
| 3 to 5 years | Între 3 și 5 ani | 3.5 |  |
| More than 5 years | Mai mult de 5 ani | 4.5 |  |

**6. Have you trained with a coach or at a club?** / *Te-ai antrenat cu un antrenor sau la un club?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| No | Nu | 1.5 |  |
| Yes, in the past | Da, în trecut | 3.0 |  |
| Yes, I train now | Da, mă antrenez acum | 3.5 |  |
| Yes, for years, at a club or academy | Da, ani la rând, la un club sau o academie | 5.0 |  |

**7. How often do you play?** / *Cât de des joci?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| A few times a year | De câteva ori pe an | 1.0 |  |
| Once or twice a month | O dată sau de două ori pe lună | 2.3 |  |
| Every week | În fiecare săptămână | 3.3 |  |
| Several times a week | De mai multe ori pe săptămână | 4.3 |  |

**8. What kind of matches do you play?** / *Ce fel de meciuri joci?* (weight 1.5)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| Only games with friends | Doar meciuri cu prietenii | 2.0 | 4.9 |
| Friendly tournaments | Turnee amicale | 3.5 | 5.4 |
| Amateur leagues | Ligi de amatori | 4.5 |  |
| Federation competitions | Competiții federale | 5.7 |  |
| Professional or semi-professional | Profesionist sau semiprofesionist | 6.7 |  |


## Football

**1. Where would you place yourself in football?** / *Unde te-ai situa la fotbal?* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I am just starting | Sunt la început | 0.5 |  |
| Beginner | Începător | 1.5 |  |
| Intermediate | Intermediar | 3.0 |  |
| Advanced | Avansat | 4.5 |  |
| I compete regularly | Concurez în mod regulat | 5.8 |  |

**2. With the ball...** / *Cu mingea...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I find it hard to control the ball | Îmi e greu să controlez mingea | 0.5 |  |
| I stop and pass the ball when I have time | Opresc și pasez mingea când am timp | 2.0 |  |
| I control the ball and pass well, even under some pressure | Controlez mingea și pasez bine, chiar și sub presiune | 3.5 |  |
| I receive in tight spaces and get past a player | Primesc mingea în spații mici și trec de un adversar | 4.8 |  |
| I make the difference with my first touch, dribbling and vision | Fac diferența prin preluare, dribling și viziune | 6.2 |  |

**3. Reading the game...** / *Cum citești jocul...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I am not sure where to stand | Nu știu sigur unde să mă poziționez | 0.5 |  |
| I follow the ball and help where I can | Urmăresc mingea și ajut unde pot | 2.0 |  |
| I keep my position and move to be a passing option | Îmi păstrez poziția și mă mișc ca să fiu o opțiune de pasă | 3.5 |  |
| I see the play early and organise the players around me | Văd faza din timp și îi organizez pe cei din jurul meu | 4.8 |  |
| I read the game ahead and decide it | Anticipez jocul și îl decid | 6.2 |  |

**4. In a game of 60 to 90 minutes...** / *Într-un meci de 60 până la 90 de minute...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I need long breaks | Am nevoie de pauze lungi | 0.5 |  |
| I keep going at a slow pace | Rezist într-un ritm lent | 2.0 |  |
| I keep a steady pace for the whole game | Țin un ritm constant tot meciul | 3.5 |  |
| I press and sprint until the end | Presez și sprintez până la final | 4.8 |  |
| I train for it, at a competitive level | Mă antrenez pentru asta, la nivel competitiv | 6.2 |  |

**5. How long have you been playing football?** / *De cât timp joci fotbal?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I have never played | Nu am jucat niciodată | 0.0 | 1.0 |
| Less than a year | Mai puțin de un an | 1.2 | 3.0 |
| 1 to 3 years | Între 1 și 3 ani | 2.5 | 4.5 |
| 3 to 5 years | Între 3 și 5 ani | 3.5 |  |
| More than 5 years | Mai mult de 5 ani | 4.5 |  |

**6. Have you trained with a coach or at a club?** / *Te-ai antrenat cu un antrenor sau la un club?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| No | Nu | 1.5 |  |
| Yes, in the past | Da, în trecut | 3.0 |  |
| Yes, I train now | Da, mă antrenez acum | 3.5 |  |
| Yes, for years, at a club or academy | Da, ani la rând, la un club sau o academie | 5.0 |  |

**7. How often do you play?** / *Cât de des joci?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| A few times a year | De câteva ori pe an | 1.0 |  |
| Once or twice a month | O dată sau de două ori pe lună | 2.3 |  |
| Every week | În fiecare săptămână | 3.3 |  |
| Several times a week | De mai multe ori pe săptămână | 4.3 |  |

**8. What kind of matches do you play?** / *Ce fel de meciuri joci?* (weight 1.5)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| Only games with friends | Doar meciuri cu prietenii | 2.0 | 4.9 |
| Friendly tournaments | Turnee amicale | 3.5 | 5.4 |
| Amateur leagues | Ligi de amatori | 4.5 |  |
| Federation competitions | Competiții federale | 5.7 |  |
| Professional or semi-professional | Profesionist sau semiprofesionist | 6.7 |  |


## Volleyball

**1. Where would you place yourself in volleyball?** / *Unde te-ai situa la volei?* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I am just starting | Sunt la început | 0.5 |  |
| Beginner | Începător | 1.5 |  |
| Intermediate | Intermediar | 3.0 |  |
| Advanced | Avansat | 4.5 |  |
| I compete regularly | Concurez în mod regulat | 5.8 |  |

**2. On the serve...** / *La serviciu...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I often miss the serve | Greșesc des serviciul | 0.5 |  |
| I get an underarm or easy serve in | Pun în teren un serviciu de jos sau unul ușor | 2.0 |  |
| I serve overarm, and it usually goes in | Servesc de sus și de obicei intră în teren | 3.5 |  |
| I place a float or a jump serve | Plasez un serviciu flotant sau din săritură | 4.8 |  |
| My serve puts the other team under pressure | Serviciul meu pune echipa adversă sub presiune | 6.2 |  |

**3. Receiving the ball...** / *La preluare...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| The ball often gets away from me | Mingea îmi scapă des necontrolat | 0.5 |  |
| I keep easy balls in play | Țin în joc mingile ușoare | 2.0 |  |
| I pass most serves to the setter | Pasez majoritatea serviciilor spre ridicător | 3.5 |  |
| I receive hard serves and dig attacks | Preiau servicii grele și apăr atacuri | 4.8 |  |
| I pass accurately under any pressure | Pasez precis sub orice presiune | 6.2 |  |

**4. Setting and attacking...** / *La ridicare și atac...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I mostly just send the ball back over | De obicei doar trimit mingea înapoi peste fileu | 0.5 |  |
| I set an easy ball or place it over the net | Ridic o minge ușoară sau o plasez peste fileu | 2.0 |  |
| I set, or attack after a proper approach | Ridic sau atac după un elan corect | 3.5 |  |
| I attack hard and choose where to hit | Atac puternic și aleg unde lovesc | 4.8 |  |
| I attack against a block, or run the attack as setter | Atac în fața blocajului sau conduc atacul ca ridicător | 6.2 |  |

**5. How long have you been playing volleyball?** / *De cât timp joci volei?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I have never played | Nu am jucat niciodată | 0.0 | 1.0 |
| Less than a year | Mai puțin de un an | 1.2 | 3.0 |
| 1 to 3 years | Între 1 și 3 ani | 2.5 | 4.5 |
| 3 to 5 years | Între 3 și 5 ani | 3.5 |  |
| More than 5 years | Mai mult de 5 ani | 4.5 |  |

**6. Have you trained with a coach or at a club?** / *Te-ai antrenat cu un antrenor sau la un club?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| No | Nu | 1.5 |  |
| Yes, in the past | Da, în trecut | 3.0 |  |
| Yes, I train now | Da, mă antrenez acum | 3.5 |  |
| Yes, for years, at a club or academy | Da, ani la rând, la un club sau o academie | 5.0 |  |

**7. How often do you play?** / *Cât de des joci?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| A few times a year | De câteva ori pe an | 1.0 |  |
| Once or twice a month | O dată sau de două ori pe lună | 2.3 |  |
| Every week | În fiecare săptămână | 3.3 |  |
| Several times a week | De mai multe ori pe săptămână | 4.3 |  |

**8. What kind of matches do you play?** / *Ce fel de meciuri joci?* (weight 1.5)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| Only games with friends | Doar meciuri cu prietenii | 2.0 | 4.9 |
| Friendly tournaments | Turnee amicale | 3.5 | 5.4 |
| Amateur leagues | Ligi de amatori | 4.5 |  |
| Federation competitions | Competiții federale | 5.7 |  |
| Professional or semi-professional | Profesionist sau semiprofesionist | 6.7 |  |


## Basketball

**1. Where would you place yourself in basketball?** / *Unde te-ai situa la baschet?* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I am just starting | Sunt la început | 0.5 |  |
| Beginner | Începător | 1.5 |  |
| Intermediate | Intermediar | 3.0 |  |
| Advanced | Avansat | 4.5 |  |
| I compete regularly | Concurez în mod regulat | 5.8 |  |

**2. Dribbling...** / *La dribling...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I lose the ball when I dribble | Pierd mingea când driblez | 0.5 |  |
| I dribble with my stronger hand | Driblez cu mâna mai bună | 2.0 |  |
| I dribble with both hands and keep my head up | Driblez cu ambele mâini și țin capul sus | 3.5 |  |
| I change direction and pace to get past a defender | Schimb direcția și ritmul ca să trec de un apărător | 4.8 |  |
| I create my own shot against any defender | Îmi creez aruncarea în fața oricărui apărător | 6.2 |  |

**3. Shooting...** / *La aruncare...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I rarely score | Înscriu rar | 0.5 |  |
| I score close to the basket | Înscriu de aproape de coș | 2.0 |  |
| I make layups with either hand and some mid-range shots | Reușesc lay-up-uri cu ambele mâini și câteva aruncări de la semidistanță | 3.5 |  |
| I shoot steadily from mid-range and from three | Arunc constant de la semidistanță și de trei puncte | 4.8 |  |
| I score from anywhere, also under pressure | Înscriu de oriunde, și sub presiune | 6.2 |  |

**4. Playing as a team...** / *Jocul în echipă...* (weight 2)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I am still learning the rules and positions | Încă învăț regulile și pozițiile | 0.5 |  |
| I pass, move and help in defence | Pasez, mă mișc și ajut în apărare | 2.0 |  |
| I play pick and roll and guard my player | Joc pick and roll și îmi apăr adversarul direct | 3.5 |  |
| I read the help defence and set up my teammates | Citesc ajutoarele în apărare și îmi pun colegii în poziții bune | 4.8 |  |
| I run the plays and lead the team on court | Conduc fazele și echipa pe teren | 6.2 |  |

**5. How long have you been playing basketball?** / *De cât timp joci baschet?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| I have never played | Nu am jucat niciodată | 0.0 | 1.0 |
| Less than a year | Mai puțin de un an | 1.2 | 3.0 |
| 1 to 3 years | Între 1 și 3 ani | 2.5 | 4.5 |
| 3 to 5 years | Între 3 și 5 ani | 3.5 |  |
| More than 5 years | Mai mult de 5 ani | 4.5 |  |

**6. Have you trained with a coach or at a club?** / *Te-ai antrenat cu un antrenor sau la un club?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| No | Nu | 1.5 |  |
| Yes, in the past | Da, în trecut | 3.0 |  |
| Yes, I train now | Da, mă antrenez acum | 3.5 |  |
| Yes, for years, at a club or academy | Da, ani la rând, la un club sau o academie | 5.0 |  |

**7. How often do you play?** / *Cât de des joci?* (weight 1)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| A few times a year | De câteva ori pe an | 1.0 |  |
| Once or twice a month | O dată sau de două ori pe lună | 2.3 |  |
| Every week | În fiecare săptămână | 3.3 |  |
| Several times a week | De mai multe ori pe săptămână | 4.3 |  |

**8. What kind of matches do you play?** / *Ce fel de meciuri joci?* (weight 1.5)

| Answer | Răspuns | Value | Cap |
|---|---|---|---|
| Only games with friends | Doar meciuri cu prietenii | 2.0 | 4.9 |
| Friendly tournaments | Turnee amicale | 3.5 | 5.4 |
| Amateur leagues | Ligi de amatori | 4.5 |  |
| Federation competitions | Competiții federale | 5.7 |  |
| Professional or semi-professional | Profesionist sau semiprofesionist | 6.7 |  |

## Still open

- **Trust:** what it is (steps or a number) and how answers after games move the level and the trust (D24).
- **Checking the levels:** after the first players take it, compare their survey level with how they play, and tune the values and caps.
- **Romanian:** a Romanian speaker's review of every text here.
