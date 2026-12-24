"""Builds docs/level-survey.json and docs/level-survey.md (COURTAL-125, D24) from one definition, and checks the
scoring with worked examples. Edit the questions here, then run from the repository root:

    python docs/level-survey.py .
"""
import json
import pathlib
import sys

SPORTS = {
    "tennis": ("tennis", "tenis"),
    "padel": ("padel", "padel"),
    "football": ("football", "fotbal"),
    "volleyball": ("volleyball", "volei"),
    "basketball": ("basketball", "baschet"),
}

BANDS = [
    (0.0, "New to the sport", "Nou în acest sport",
     "You are just starting, or have only tried it a few times.",
     "Abia începi sau ai încercat doar de câteva ori."),
    (1.0, "Beginner", "Începător",
     "You know the rules and the basic moves, and you can take part in an easy game.",
     "Știi regulile și mișcările de bază și poți juca într-un meci ușor."),
    (2.0, "Improver", "În progres",
     "You play regularly and hold your own in relaxed games, with plenty of mistakes.",
     "Joci des și te descurci în meciuri relaxate, cu destule greșeli."),
    (3.0, "Intermediate", "Intermediar",
     "You control most situations at a steady pace and start to play with a plan.",
     "Controlezi majoritatea situațiilor într-un ritm constant și începi să joci cu un plan."),
    (4.0, "Advanced", "Avansat",
     "You have every skill of the game, keep a high pace and make few unforced mistakes.",
     "Ai toate abilitățile jocului, ții un ritm ridicat și faci puține greșeli neforțate."),
    (5.0, "Expert", "Expert",
     "You compete in leagues or tournaments and adapt your game to the opponent.",
     "Joci în ligi sau turnee și îți adaptezi jocul după adversar."),
    (6.0, "Elite", "Elită",
     "You compete at a high level, in federation competitions or semi-professionally.",
     "Joci la nivel înalt, în competiții federale sau semiprofesionist."),
]

# Every sport asks these five, with the sport's name in the question. Answers: (id, en, ro, value, cap or None).
COMMON = [
    {"id": "placement", "weight": 2.0,
     "en": "Where would you place yourself in {sport}?", "ro": "Unde te-ai situa la {sport}?",
     "answers": [
         ("new", "I am just starting", "Sunt la început", 0.5, None),
         ("beginner", "Beginner", "Începător", 1.5, None),
         ("intermediate", "Intermediate", "Intermediar", 3.0, None),
         ("advanced", "Advanced", "Avansat", 4.5, None),
         ("competitive", "I compete regularly", "Concurez în mod regulat", 5.8, None)]},
    {"id": "years", "weight": 1.0,
     "en": "How long have you been playing {sport}?", "ro": "De cât timp joci {sport}?",
     "answers": [
         ("never", "I have never played", "Nu am jucat niciodată", 0.0, 1.0),
         ("under1", "Less than a year", "Mai puțin de un an", 1.2, 3.0),
         ("1to3", "1 to 3 years", "Între 1 și 3 ani", 2.5, 4.5),
         ("3to5", "3 to 5 years", "Între 3 și 5 ani", 3.5, None),
         ("over5", "More than 5 years", "Mai mult de 5 ani", 4.5, None)]},
    {"id": "coaching", "weight": 1.0,
     "en": "Have you trained with a coach or at a club?", "ro": "Te-ai antrenat cu un antrenor sau la un club?",
     "answers": [
         ("no", "No", "Nu", 1.5, None),
         ("past", "Yes, in the past", "Da, în trecut", 3.0, None),
         ("now", "Yes, I train now", "Da, mă antrenez acum", 3.5, None),
         ("years", "Yes, for years, at a club or academy", "Da, ani la rând, la un club sau o academie", 5.0, None)]},
    {"id": "frequency", "weight": 1.0,
     "en": "How often do you play?", "ro": "Cât de des joci?",
     "answers": [
         ("yearly", "A few times a year", "De câteva ori pe an", 1.0, None),
         ("monthly", "Once or twice a month", "O dată sau de două ori pe lună", 2.3, None),
         ("weekly", "Every week", "În fiecare săptămână", 3.3, None),
         ("often", "Several times a week", "De mai multe ori pe săptămână", 4.3, None)]},
    {"id": "competition", "weight": 1.5,
     "en": "What kind of matches do you play?", "ro": "Ce fel de meciuri joci?",
     "answers": [
         ("friends", "Only games with friends", "Doar meciuri cu prietenii", 2.0, 4.9),
         ("friendly", "Friendly tournaments", "Turnee amicale", 3.5, 5.4),
         ("amateur", "Amateur leagues", "Ligi de amatori", 4.5, None),
         ("federation", "Federation competitions", "Competiții federale", 5.7, None),
         ("pro", "Professional or semi-professional", "Profesionist sau semiprofesionist", 6.7, None)]},
]

SKILL_VALUES = [0.5, 2.0, 3.5, 4.8, 6.2]

# Three skill questions per sport, weight 2 each. Answers go from weakest to strongest, scored with SKILL_VALUES.
SKILLS = {
    "tennis": [
        ("rally", "In a rally from the baseline...", "În schimburile de pe linia de fund...", [
            ("I rarely get the ball back over the net", "Rar trimit mingea înapoi peste fileu"),
            ("I keep short rallies going at a slow pace", "Țin schimburi scurte într-un ritm lent"),
            ("I rally steadily with forehand and backhand, and can aim", "Țin schimburi constante cu forehand și backhand și pot ținti"),
            ("I change pace and spin, and hold long, fast rallies", "Schimb ritmul și efectul și țin schimburi lungi și rapide"),
            ("I build points and finish them with heavy, precise shots", "Construiesc punctele și le închid cu lovituri puternice și precise")]),
        ("serve", "On the serve...", "La serviciu...", [
            ("I serve underarm or often miss", "Servesc de jos sau greșesc des"),
            ("I get a simple first serve in, without much pace", "Pun în teren un prim serviciu simplu, fără multă viteză"),
            ("I serve with some pace and have a reliable second serve", "Servesc cu ceva viteză și am un al doilea serviciu sigur"),
            ("I place my serve and use slice or kick", "Îmi plasez serviciul și folosesc slice sau kick"),
            ("My serve wins free points, even against good players", "Serviciul îmi aduce puncte directe, chiar și cu jucători buni")]),
        ("net", "At the net...", "La fileu...", [
            ("I hardly ever go to the net", "Aproape că nu urc la fileu"),
            ("I volley only when the ball comes straight to me", "Fac voleu doar când mingea vine direct la mine"),
            ("I volley forehand and backhand, with some mistakes", "Fac voleu din forehand și backhand, cu unele greșeli"),
            ("I come in on purpose and finish with volleys and smashes", "Urc intenționat și închid punctul cu voleuri și smash-uri"),
            ("I play serve and volley and cover the net with confidence", "Joc serviciu-voleu și acopăr fileul cu încredere")]),
    ],
    "padel": [
        ("volley", "At the net...", "La fileu...", [
            ("I prefer to stay at the back", "Prefer să stau în spate"),
            ("I get the ball back, but often lose the point", "Returnez mingea, dar pierd des punctul"),
            ("I volley forehand and backhand and keep the ball low", "Fac voleu din forehand și backhand și țin mingea joasă"),
            ("I hold the net and choose where each volley goes", "Țin fileul și aleg unde merge fiecare voleu"),
            ("I control the net with deep, fast volleys that win points", "Controlez fileul cu voleuri adânci și rapide care câștigă puncte")]),
        ("walls", "With the walls...", "Cu pereții...", [
            ("I hit the ball before it reaches the wall", "Lovesc mingea înainte să ajungă la perete"),
            ("I let it come off the back wall, often too late", "O las să iasă din peretele din spate, de multe ori prea târziu"),
            ("I return balls off the back wall; two walls are still hard", "Returnez mingile din peretele din spate; cele din doi pereți îmi sunt încă grele"),
            ("I read balls off two walls and return them under pressure", "Citesc mingile din doi pereți și le returnez sub presiune"),
            ("I attack off the walls with fast exits, forehand and backhand", "Atac din pereți cu ieșiri rapide, din forehand și backhand")]),
        ("overhead", "With high balls...", "La mingile înalte...", [
            ("I let them go or hit them any way I can", "Le las sau le lovesc cum pot"),
            ("I play a simple overhead to stay in the point", "Dau o lovitură simplă de deasupra capului ca să rămân în punct"),
            ("I play a controlled bandeja to keep the net", "Joc o bandeja controlată ca să păstrez fileul"),
            ("I choose between bandeja, víbora and smash", "Aleg între bandeja, víbora și smash"),
            ("I win points with smashes that bounce out of the court", "Câștig puncte cu smash-uri care ies din teren")]),
    ],
    "football": [
        ("ball", "With the ball...", "Cu mingea...", [
            ("I find it hard to control the ball", "Îmi e greu să controlez mingea"),
            ("I stop and pass the ball when I have time", "Opresc și pasez mingea când am timp"),
            ("I control the ball and pass well, even under some pressure", "Controlez mingea și pasez bine, chiar și sub presiune"),
            ("I receive in tight spaces and get past a player", "Primesc mingea în spații mici și trec de un adversar"),
            ("I make the difference with my first touch, dribbling and vision", "Fac diferența prin preluare, dribling și viziune")]),
        ("reading", "Reading the game...", "Cum citești jocul...", [
            ("I am not sure where to stand", "Nu știu sigur unde să mă poziționez"),
            ("I follow the ball and help where I can", "Urmăresc mingea și ajut unde pot"),
            ("I keep my position and move to be a passing option", "Îmi păstrez poziția și mă mișc ca să fiu o opțiune de pasă"),
            ("I see the play early and organise the players around me", "Văd faza din timp și îi organizez pe cei din jurul meu"),
            ("I read the game ahead and decide it", "Anticipez jocul și îl decid")]),
        ("fitness", "In a game of 60 to 90 minutes...", "Într-un meci de 60 până la 90 de minute...", [
            ("I need long breaks", "Am nevoie de pauze lungi"),
            ("I keep going at a slow pace", "Rezist într-un ritm lent"),
            ("I keep a steady pace for the whole game", "Țin un ritm constant tot meciul"),
            ("I press and sprint until the end", "Presez și sprintez până la final"),
            ("I train for it, at a competitive level", "Mă antrenez pentru asta, la nivel competitiv")]),
    ],
    "volleyball": [
        ("serve", "On the serve...", "La serviciu...", [
            ("I often miss the serve", "Greșesc des serviciul"),
            ("I get an underarm or easy serve in", "Pun în teren un serviciu de jos sau unul ușor"),
            ("I serve overarm, and it usually goes in", "Servesc de sus și de obicei intră în teren"),
            ("I place a float or a jump serve", "Plasez un serviciu flotant sau din săritură"),
            ("My serve puts the other team under pressure", "Serviciul meu pune echipa adversă sub presiune")]),
        ("receive", "Receiving the ball...", "La preluare...", [
            ("The ball often gets away from me", "Mingea îmi scapă des necontrolat"),
            ("I keep easy balls in play", "Țin în joc mingile ușoare"),
            ("I pass most serves to the setter", "Pasez majoritatea serviciilor spre ridicător"),
            ("I receive hard serves and dig attacks", "Preiau servicii grele și apăr atacuri"),
            ("I pass accurately under any pressure", "Pasez precis sub orice presiune")]),
        ("attack", "Setting and attacking...", "La ridicare și atac...", [
            ("I mostly just send the ball back over", "De obicei doar trimit mingea înapoi peste fileu"),
            ("I set an easy ball or place it over the net", "Ridic o minge ușoară sau o plasez peste fileu"),
            ("I set, or attack after a proper approach", "Ridic sau atac după un elan corect"),
            ("I attack hard and choose where to hit", "Atac puternic și aleg unde lovesc"),
            ("I attack against a block, or run the attack as setter", "Atac în fața blocajului sau conduc atacul ca ridicător")]),
    ],
    "basketball": [
        ("dribble", "Dribbling...", "La dribling...", [
            ("I lose the ball when I dribble", "Pierd mingea când driblez"),
            ("I dribble with my stronger hand", "Driblez cu mâna mai bună"),
            ("I dribble with both hands and keep my head up", "Driblez cu ambele mâini și țin capul sus"),
            ("I change direction and pace to get past a defender", "Schimb direcția și ritmul ca să trec de un apărător"),
            ("I create my own shot against any defender", "Îmi creez aruncarea în fața oricărui apărător")]),
        ("shoot", "Shooting...", "La aruncare...", [
            ("I rarely score", "Înscriu rar"),
            ("I score close to the basket", "Înscriu de aproape de coș"),
            ("I make layups with either hand and some mid-range shots", "Reușesc lay-up-uri cu ambele mâini și câteva aruncări de la semidistanță"),
            ("I shoot steadily from mid-range and from three", "Arunc constant de la semidistanță și de trei puncte"),
            ("I score from anywhere, also under pressure", "Înscriu de oriunde, și sub presiune")]),
        ("team", "Playing as a team...", "Jocul în echipă...", [
            ("I am still learning the rules and positions", "Încă învăț regulile și pozițiile"),
            ("I pass, move and help in defence", "Pasez, mă mișc și ajut în apărare"),
            ("I play pick and roll and guard my player", "Joc pick and roll și îmi apăr adversarul direct"),
            ("I read the help defence and set up my teammates", "Citesc ajutoarele în apărare și îmi pun colegii în poziții bune"),
            ("I run the plays and lead the team on court", "Conduc fazele și echipa pe teren")]),
    ],
}

# Padel players often come from tennis: their years count any racket sport.
OVERRIDES = {("padel", "years"): ("How long have you been playing padel or another racket sport?",
                                  "De cât timp joci padel sau alt sport cu racheta?")}


# ------------------------------------------------------------------------------------------------------------------
# The new shape (COURTAL-178, decision D29 questions Q9 to Q11). A sport moves to it when its own questions are
# written (COURTAL-182 to COURTAL-186): put its definition in NEW and it gets survey version 2. Until then it keeps the
# survey above (version 1). See "The new shape" in level-survey.md for the rules this code follows.

MAX_SHOWN = 10  # D29 Q9: no player answers more than 10 questions in one sport

# What one full game is called in each sport (en, ro), for the shared wording.
GAME = {"_": ("[game]", "[meci]"), "tennis": ("match", "meci"), "padel": ("match", "meci"), "football": ("game", "meci"),
        "volleyball": ("match", "meci"), "basketball": ("game", "meci")}

# Preferred positions an answer may set (kit/data/seed.json POSITIONS, by the formats of each sport).
POSITIONS = {"tennis": set(), "padel": {"right", "left"}, "football": {"gk", "def", "mid", "fwd"},
             "volleyball": {"setter", "outside", "middle", "opp"}, "basketball": {"guard", "bfwd", "center"}}

# Questions a "limit" on the recency answers applies to: old history counts for less (D29 Q9).
HISTORY = ["years", "highest"]


def a(id, en, ro, value=None, cap=None, limit=None, position=None, desc=None, limit_on=None, floor=None):
    """An answer. value: the level it points to (scored questions only). cap: the most the level can be. limit: the
    most the values of the questions in limit_on (by default the history: years and highest) can be. position: the
    preferred position it sets. desc: (en, ro) second line. floor: the least the level can be, from past competition;
    a limit on its question lowers it too."""
    out = {"id": id, "en": en, "ro": ro}
    if desc:
        out["descriptionEn"], out["descriptionRo"] = desc
    if value is not None:
        out["value"] = value
    if cap is not None:
        out["cap"] = cap
    if floor is not None:
        out["floor"] = floor
    if limit is not None:
        out["limit"] = {"questions": list(limit_on or HISTORY), "max": limit}
    if position is not None:
        out["positionId"] = position
    return out


def q(id, en, ro, answers, weight=1.0, scored=True, show_if=None, note=None):
    """A question. scored=False makes it a context question: stored, never scored. show_if=(question id, [answer ids])
    makes it a follow-up, shown only after one of those answers. note=(en, ro): a line shown above the question."""
    out = {"id": id, "scored": scored}
    if scored:
        out["weight"] = weight
    out["en"], out["ro"] = en, ro
    if note:
        out["noteEn"], out["noteRo"] = note
    if show_if:
        out["showIf"] = {"question": show_if[0], "answers": list(show_if[1])}
    out["answers"] = answers
    return out


def names(sport):
    """The sport's name (en, ro); "_" stands for any sport in the shared wording."""
    return ("[sport]", "[sport]") if sport == "_" else SPORTS[sport]


def anchor(sport):
    """The line above the first skill question, in every sport."""
    (en_s, ro_s), (en_g, ro_g) = names(sport), GAME[sport]
    return (f"Think of a normal {en_g} against players at your level. If you are between two answers, pick the one "
            f"that rates you lower. Answer for {en_s} only: other sports do not count here.",
            f"Gândește-te la un {ro_g} obișnuit cu jucători de nivelul tău. Dacă ești între două răspunsuri, alege-l "
            f"pe cel care te plasează mai jos. Răspunde doar pentru {ro_s}: alte sporturi nu contează aici.")


def frequency(sport, weight=1.0):
    en_s, ro_s = names(sport)
    return q("frequency", f"In the last three months, how often have you played {en_s}?",
             f"În ultimele trei luni, cât de des ai jucat {ro_s}?", [
                 a("rarely", "Once or twice, or not at all", "O dată sau de două ori, sau deloc", 1.0),
                 a("monthly", "About once or twice a month", "Cam o dată sau de două ori pe lună", 2.3),
                 a("weekly", "About once a week", "Cam o dată pe săptămână", 3.3),
                 a("often", "Twice a week or more", "De două ori pe săptămână sau mai des", 4.3)], weight=weight)


def recency(sport, back=3.5, one_to_three=4.5, older=3.5, never=2.5, caps=None):
    """Weight 0: it moves no average, it only limits how much the years and highest level ever can count. caps: a
    sport may also cap the whole level for some answers, by answer id, when rust matters more than history."""
    caps = caps or {}
    en_s, ro_s = names(sport)
    return q("recency", f"When did you last play {en_s} every week for a few months?",
             f"Când ai jucat ultima dată {ro_s} în fiecare săptămână, câteva luni la rând?", [
                 a("now", "I still do", "Încă joc în fiecare săptămână", cap=caps.get("now")),
                 a("back", "I do again now, after a break of a year or more",
                   "Joc din nou în fiecare săptămână, după o pauză de un an sau mai mult", limit=back,
                   cap=caps.get("back")),
                 a("year", "Within the last year", "În ultimul an", cap=caps.get("year")),
                 a("1to3", "1 to 3 years ago", "Acum 1 până la 3 ani", limit=one_to_three, cap=caps.get("1to3")),
                 a("older", "More than 3 years ago", "Acum mai mult de 3 ani", limit=older, cap=caps.get("older")),
                 a("never", "I never have", "Nu am jucat niciodată regulat", limit=never, cap=caps.get("never"))],
             weight=0.0)


def years(sport, weight=1.0, under1_cap=3.0):
    en_s, ro_s = names(sport)
    return q("years", f"How long have you played {en_s}, in total?", f"De cât timp joci {ro_s}, în total?", [
        a("under1", "Less than a year", "Mai puțin de un an", 1.2, cap=under1_cap),
        a("1to3", "1 to 3 years", "Între 1 și 3 ani", 2.5, cap=4.5),
        a("3to5", "3 to 5 years", "Între 3 și 5 ani", 3.5),
        a("over5", "More than 5 years", "Mai mult de 5 ani", 4.5)],
        weight=weight, note=("Count only the time you were playing, not the breaks.",
                             "Socotește doar perioadele în care ai jucat, fără pauze."))


# Highest level ever: separate from today, junior and senior apart, in Romanian terms. Each sport adapts the answers.
HIGHEST = [
    ("friends", "Only with friends or family", "Doar cu prieteni sau în familie", 2.0),
    ("group", "Lessons, a club group, or a school or university team",
     "Lecții, o grupă la un club sau echipa școlii sau a facultății", 3.0),
    ("amateur", "Amateur leagues or tournaments", "Ligi sau turnee de amatori", 4.0),
    ("junior", "Licensed (legitimat) at a club, as a junior", "Legitimat la un club, la juniori", 4.5),
    ("senior", "Licensed (legitimat) as a senior, in national competitions",
     "Legitimat la seniori, în competiții naționale", 5.5),
    ("top", "The top national league, professional or abroad",
     "Prima ligă națională, profesionist sau în străinătate", 6.5),
]


def highest(sport, answers=HIGHEST, weight=1.0):
    """answers: (id, en, ro, value) or (id, en, ro, value, floor)."""
    en_s, ro_s = names(sport)
    return q("highest", f"What is the highest level of {en_s} you have ever played?",
             f"Care este cel mai înalt nivel la care ai jucat vreodată {ro_s}?",
             [a(x[0], x[1], x[2], x[3], floor=x[4] if len(x) > 4 else None) for x in answers], weight=weight)


def history(sport):
    """The four shared history questions, in the order they are asked, last in every sport."""
    return [frequency(sport), recency(sport), years(sport), highest(sport)]


def skill(id, en, ro, answers, values, weight=2.0, note=None, show_if=None):
    """A skill question: answers (en, ro) or (en, ro, (desc en, desc ro)) from weakest to strongest, with their values."""
    assert len(answers) == len(values), id
    return q(id, en, ro, [a(str(i + 1), x[0], x[1], v, desc=x[2] if len(x) > 2 else None)
                          for i, (x, v) in enumerate(zip(answers, values))],
             weight=weight, note=note, show_if=show_if)


def spread(questions, k, centre, clip=None, clip_on=()):
    """Moves every answer value away from the centre by a factor k, kept within 0 to 7 and rounded to 0.1. A weighted
    average of several answers lands nearer the middle than the answers themselves, so strong players come out too low
    and weak ones too high; one factor per sport corrects that without retuning each value. Caps, floors and limits
    are levels, not answer values, and stay as written. clip: the most a value of the questions in clip_on can be after
    that, so one over-claimed skill answer cannot lift a player a whole band."""
    for x in questions:
        for y in x["answers"]:
            if "value" in y:
                v = centre + k * (y["value"] - centre)
                if clip is not None and x["id"] in clip_on:
                    v = min(v, clip)
                y["value"] = round(min(max(v, 0.0), 7.0) + 1e-9, 1)
    return questions


def tennis(sport):
    """COURTAL-182. Research, panel reviews and simulations: research/survey-rewrite/tennis.md. Tennis drops the shared
    frequency question for a return of serve question: the panel found frequency measures exposure, not level."""
    skills = ["rally", "serve", "return", "net"]
    return spread([
        q("format", "Do you mostly play singles or doubles?", "Ce joci de obicei, simplu sau dublu?", [
            a("singles", "Singles", "Simplu"), a("doubles", "Doubles", "Dublu"),
            a("both", "Both", "Și simplu, și dublu")], scored=False),
        q("now", "What kind of tennis do you play now?", "Ce fel de tenis joci acum?", [
            a("lessons", "I only take lessons, and have not played a full set with the score kept",
              "Iau doar lecții și nu am jucat încă un set întreg, cu scor", 0.8, cap=2.5),
            a("hit", "I hit with friends, but we rarely keep score", "Bat mingea cu prietenii, dar rar ținem scorul",
              1.8, limit=4.5, limit_on=skills),
            a("sets", "I play sets with the score kept, with friends or at a club",
              "Joc seturi cu scor, cu prietenii sau la un club", 3.3, limit=4.5, limit_on=skills),
            a("league", "I play matches in a league or in amateur tournaments",
              "Joc meciuri în ligi sau în turnee de amatori", 3.6, limit=4.5, limit_on=skills),
            a("licensed", "I play federation competitions, with a licence (legitimație)",
              "Joc în competiții ale federației (FRT), cu legitimație", 5.0)], weight=1.0),
        skill("rally", "From the back of the court, against a ball at medium pace...",
              "De pe linia de fund, la o minge cu ritm mediu...", [
                  ("I often miss after two or three shots", "Greșesc des după două sau trei lovituri"),
                  ("I keep a slow rally going, but I cannot choose where the ball goes",
                   "Țin un schimb lent, dar nu pot alege încotro merge mingea"),
                  ("I keep the rally going and can place the ball, for example to my opponent's backhand",
                   "Țin schimbul și pot plasa mingea, de exemplu spre backhandul adversarului"),
                  ("I keep the ball deep in most rallies and rarely miss a medium ball",
                   "Țin mingea lungă în majoritatea schimburilor și rar greșesc o minge medie"),
                  ("I change pace and spin on purpose, and handle high balls",
                   "Schimb ritmul și efectul intenționat și mă descurc cu mingile înalte"),
                  ("I handle pace and finish points with deep or angled shots",
                   "Fac față mingilor rapide și termin punctele cu lovituri lungi sau în unghi")],
              [0.5, 1.8, 3.0, 4.0, 4.8, 5.6], weight=2.5, note=anchor(sport)),
        skill("serve", "When you serve in a match...", "Când servești într-un meci...", [
            ("I serve underarm, or most of my serves do not go in",
             "Servesc de jos sau majoritatea serviciilor nu intră"),
            ("My serves go in slowly, but I still double fault in some games",
             "Servesc încet și tot fac duble greșeli în unele ghemuri"),
            ("My second serve goes in reliably; double faults are rare",
             "Al doilea serviciu intră sigur; dublele greșeli sunt rare"),
            ("I place both serves and put spin on the second",
             "Îmi plasez ambele servicii și îi dau efect celui de-al doilea"),
            ("My serve wins free points against strong players, also under pressure",
             "Câștig puncte directe din serviciu cu jucători buni, și sub presiune")],
              [0.5, 1.8, 3.0, 4.2, 5.6]),
        skill("return", "When you return a serve...", "Când returnezi un serviciu...", [
            ("I miss most returns, even of slow serves", "Ratez majoritatea retururilor, chiar și la servicii lente"),
            ("I get slow serves back, but rarely where I want", "Trimit înapoi serviciile lente, dar rar unde vreau"),
            ("I return medium serves deep or cross-court most of the time",
             "De cele mai multe ori returnez serviciile medii lung sau în diagonală"),
            ("I return fast serves, and attack a weak second serve",
             "Returnez servicii rapide și atac al doilea serviciu când e slab"),
            ("My return puts strong servers under pressure", "Cu returul pun presiune pe jucători buni la serviciu")],
              [0.5, 1.8, 3.0, 4.2, 5.5], weight=1.5),
        skill("net", "When you come to the net, or have to...", "Când urci la fileu sau ești nevoit să urci...", [
            ("I usually miss the volley", "De obicei ratez voleul"),
            ("I can volley a ball hit straight at me", "Pot face voleu la o minge trimisă direct la mine"),
            ("I stay back by choice, but I can volley a slow ball on both sides",
             "Stau în spate din alegere, dar pot face voleu la o minge lentă pe ambele părți"),
            ("I volley on both sides with control and put away easy smashes",
             "Fac voleu controlat pe ambele părți și dau smash la mingile ușoare"),
            ("I follow a good shot to the net and usually win the point there",
             "Urc la fileu după o lovitură bună și de obicei câștig punctul acolo"),
            ("I finish points at the net with volleys and smashes, even against pace",
             "Termin punctele la fileu cu voleuri și smash-uri, chiar și la mingi rapide")],
              [0.6, 1.8, 3.0, 3.6, 4.4, 5.4], weight=1.0,
              note=("Volleys in padel do not count here.", "Voleurile din padel nu contează aici.")),
        skill("doubles", "In doubles...", "La dublu...", [
            ("I am often not sure where to stand, or I stay at the back",
             "Adesea nu știu unde să stau sau rămân în spate"),
            ("We play one up and one back and mostly stay there",
             "Jucăm unul la fileu și unul în spate și cam rămânem așa"),
            ("I move with my partner, and lob over the net player when I am in trouble",
             "Mă mișc împreună cu partenerul și dau lob peste jucătorul de la fileu când sunt în dificultate"),
            ("I poach at the net when it is on, and we switch sides when we are lobbed",
             "Intru pe mingea de la fileu când se poate și schimbăm partea când primim lob"),
            ("We play to a plan: we close the net together and finish points there",
             "Jucăm după un plan: urcăm împreună la fileu și terminăm punctele acolo")],
              [0.8, 2.2, 3.3, 4.2, 5.2], weight=1.5, show_if=("format", ["doubles", "both"])),
        recency(sport, back=4.8, one_to_three=4.8, older=4.5, never=3.0),
        years(sport, weight=0.5, under1_cap=2.5),
        highest(sport, [
            ("friends", "Only with friends", "Doar cu prietenii", 2.0),
            ("group", "Lessons or a club group, never licensed", "Lecții sau o grupă la club, fără legitimație", 3.0),
            ("amateur", "Amateur tournaments or leagues", "Turnee sau ligi de amatori", 3.4),
            ("junior", "Licensed as a junior, a few federation tournaments",
             "Am avut legitimație la juniori și am jucat câteva turnee ale federației", 3.8, 3.0),
            ("ranked", "Ranked as a junior, or national junior championships",
             "Cu clasament național la juniori sau la campionatele naționale de juniori", 4.8, 4.5),
            ("senior", "Licensed as a senior, in national competitions",
             "Am avut legitimație la seniori și am jucat în competiții naționale", 5.3, 5.0),
            ("top", "A national senior ranking, or international (ITF) tournaments",
             "Cu clasament național la seniori sau în turnee internaționale (ITF)", 6.3, 5.5)], weight=1.5),
    ], k=1.25, centre=2.8, clip=5.8, clip_on=skills + ["doubles"])


def padel(sport):
    """COURTAL-183. Values near the common 0 to 7 padel scale (D29 Q10), without naming any app. Research, panel
    reviews and simulations: research/survey-rewrite/padel.md. Padel drops the shared frequency question for a
    volley question, as tennis did: the panel found frequency measures exposure, not level."""
    return spread([
        q("racket", "Have you played tennis, squash or another racket sport regularly?",
          "Ai jucat regulat tenis, squash sau alt sport cu rachetă?", [
              a("no", "No", "Nu"), a("fun", "Yes, for fun", "Da, de plăcere"),
              a("club", "Yes, at a club or in competitions", "Da, la un club sau în competiții")], scored=False),
        q("now", "How do you play padel now?", "Cum joci padel acum?", [
            a("classes", "I am learning in classes and have not played a full match yet",
              "Învăț la cursuri și nu am jucat încă un meci întreg", 0.5, cap=1.5),
            a("friends", "I play with the same friends or colleagues", "Joc cu aceiași prieteni sau colegi", 1.9,
              cap=3.0),
            a("open", "I play open matches with people I don't know, at a club or in an app",
              "Joc meciuri deschise (open match) cu oameni pe care nu îi cunosc, la un club sau într-o aplicație",
              2.6),
            a("club", "I play in club tournaments or a league, with a draw",
              "Joc în turnee de club sau într-o ligă, cu tablou (grupe și eliminatorii)", 3.2),
            a("national", "I play national circuit tournaments", "Joc în turnee din circuitul național", 4.0)],
          weight=1.25),
        q("glass", "When the ball comes back off the back glass...", "Când mingea revine din geamul din spate...", [
            a("1", "I try to hit it before it reaches the glass", "Încerc să o lovesc înainte să ajungă la geam", 0.7,
              cap=2.0),
            a("2", "I let it come off the glass, but I am often late", "O las să revină din geam, dar ajung des târziu",
              1.6, cap=2.8),
            a("3", "I return it, usually with a lob", "O returnez, de obicei cu un lob", 2.5),
            a("4", "I return balls off the side and back glass, and lob so we can go up to the net",
              "Returnez mingile din geamul lateral și din spate și dau lob ca să urcăm la fileu", 3.3),
            a("5", "I handle hard balls and the corner, where the ball comes off both glasses, and sometimes attack",
              "Mă descurc cu mingile tari și cu colțul, unde mingea revine din ambele geamuri, și uneori atac", 4.1),
            a("6", "I attack off the glass with fast balls, forehand and backhand",
              "Atac din geam cu mingi rapide, și cu forehand, și cu backhand", 4.6)],
          weight=2.5, note=anchor(sport)),
        skill("overhead", "In padel, when a lob goes over your head at the net...",
              "În padel, când primești un lob peste cap la fileu...", [
                  ("I let it go and we lose the net", "O las să treacă și pierdem fileul"),
                  ("I hit it back any way I can, often with a hard flat smash",
                   "O trimit înapoi cum pot, de multe ori cu un smash plat și tare"),
                  ("I let it bounce and play it off the back glass, or try a bandeja that works about half the time",
                   "O las să sară și o joc după ce revine din geamul din spate sau încerc o bandeja care îmi iese cam o dată din două"),
                  ("I play a bandeja (a sliced overhead that keeps the net), and it usually works",
                   "Joc o bandeja (o lovitură de sus, tăiată, care păstrează fileul) și de obicei îmi iese"),
                  ("I choose between bandeja and víbora (faster, with side spin) by the ball",
                   "Aleg între bandeja și víbora (mai rapidă, cu efect lateral) după minge"),
                  ("When the lob is short, I usually win the point with a smash",
                   "Când lobul e scurt, de obicei câștig punctul cu un smash")],
              [0.8, 1.8, 2.3, 3.1, 4.0, 4.4]),
        skill("volley", "In padel, when a medium ball comes at you at the net...",
              "În padel, când o minge medie vine spre tine la fileu...", [
                  ("I let it bounce or step back", "O las să sară sau mă retrag"),
                  ("I punch it flat, and it often goes long or comes back off the glass",
                   "Dau un voleu plat și de multe ori iese lung sau revine din geam"),
                  ("I play a controlled volley to their feet or the open side",
                   "Fac un voleu controlat la picioarele lor sau în partea liberă"),
                  ("I play low, sliced volleys that keep the net", "Fac voleuri joase, tăiate, care păstrează fileul")],
              [1.0, 1.8, 3.0, 3.9], weight=1.0),
        skill("pair", "With your partner...", "Cu partenerul tău...", [
            ("I mostly stay where I am", "Rămân de obicei unde sunt"),
            ("We often end up one at the net and one at the back",
             "Ajungem des unul la fileu și unul în spate"),
            ("We go to the net and back together", "Urcăm la fileu și ne retragem împreună"),
            ("After a good lob we go up to the net together and keep it",
             "După un lob bun urcăm împreună la fileu și îl păstrăm"),
            ("We adapt our game to the opponents during the match",
             "Ne adaptăm jocul după adversari, în timpul meciului")],
              [0.8, 1.7, 2.8, 3.6, 4.3]),
        recency(sport, back=4.0, one_to_three=4.0, older=3.5, never=2.5, caps={"1to3": 3.8, "older": 3.4}),
        q("years", "How long have you played padel, in total?", "De cât timp joci padel, în total?", [
            a("under1", "Less than a year", "Mai puțin de un an", 1.0, cap=2.8),
            a("1to3", "1 to 3 years", "Între 1 și 3 ani", 2.0, cap=4.0),
            a("3to5", "3 to 5 years", "Între 3 și 5 ani", 3.0),
            a("over5", "More than 5 years", "Mai mult de 5 ani", 3.6)],
          weight=0.5, note=("Count only the time you were playing padel, not other racket sports or the breaks.",
                            "Socotește doar perioadele în care ai jucat padel, fără alte sporturi cu rachetă și fără pauze.")),
        highest(sport, [
            ("friends", "Only with friends", "Doar cu prietenii", 1.6),
            ("open", "Classes or open matches", "Cursuri sau meciuri deschise", 2.4),
            ("club", "Club tournaments or leagues, with a draw", "Turnee de club sau ligi, cu tablou (grupe și eliminatorii)",
             3.2),
            ("national", "National circuit tournaments", "Turnee din circuitul național", 3.8),
            ("top", "The strongest category of the national circuit", "Cea mai puternică categorie din circuitul național",
             5.0, 3.5)], weight=0.75),
        q("side", "Which side do you usually play?", "Pe ce parte joci de obicei?", [
            a("right", "Right", "Dreapta", position="right"), a("left", "Left", "Stânga", position="left"),
            a("both", "Both", "Amândouă"), a("unsure", "Not sure yet", "Încă nu știu")], scored=False),
    ], k=1.1, centre=2.4, clip=4.8, clip_on=["glass", "overhead", "volley", "pair"])


def football(sport):
    """COURTAL-184. Research, panel reviews and simulations: research/survey-rewrite/football.md. The position is
    context only: D29 Q13 keeps one level per sport and does not make a keeper's level about goalkeeping."""
    skills = ["ball", "reading"]
    return spread([
        q("position", "Where do you usually play?", "Unde joci de obicei?", [
            a("gk", "In goal: it is my place", "În poartă: e locul meu", position="gk"),
            a("def", "At the back", "În apărare", position="def"),
            a("mid", "In midfield", "La mijloc", position="mid"), a("fwd", "Up front", "În atac", position="fwd"),
            a("any", "Wherever I am needed", "Pe unde e nevoie")], scored=False),
        q("now", "How do you play football now?", "Cum joci fotbal acum?", [
            a("few", "I have only played a few times, never a full game", "Am jucat doar de câteva ori, niciodată un meci întreg",
              0.5, cap=1.5),
            a("friends", "Games with friends, colleagues or a group anyone can join",
              "Meciuri între prieteni, colegi sau într-un grup unde poate veni oricine", 2.2, limit=4.8, limit_on=skills),
            a("cups", "Friendly tournaments, such as cups between companies",
              "Turnee amicale, de exemplu cupe între firme", 3.1, limit=5.0, limit_on=skills),
            a("league", "A team in an amateur or company league", "O echipă într-o ligă de amatori sau între firme", 3.6),
            a("youth", "A club's youth squad, at county level", "Lotul de juniori al unui club, la nivel județean", 4.0),
            a("liga5", "Liga 5", "Liga 5", 4.4),
            a("federation", "A minifootball or futsal championship that qualifies for the national stage",
              "Un campionat de minifotbal sau futsal care califică la faza națională", 4.6),
            a("liga4", "Liga 4, or a national junior championship (U17, U19)",
              "Liga 4 sau un campionat național de juniori (U17, U19)", 5.1),
            a("higher", "Liga 3 or higher", "Liga 3 sau mai sus", 6.0)], weight=1.2),
        skill("ball", "When the ball comes to you...", "Când mingea vine la tine...", [
            ("I often lose control of it", "Îmi scapă des mingea"),
            ("I need several touches and some space before I pass",
             "Am nevoie de mai multe atingeri și de puțin spațiu înainte să pasez"),
            ("I control it with one or two touches and pass about 10 metres with either foot; in goal, I catch it and throw it to a teammate",
             "O preiau din una sau două atingeri și pasez cam 10 metri cu ambele picioare; în poartă, o prind și o arunc la un coleg"),
            ("I keep it under pressure and pass it on, or get past a player when it is on; in goal, I start attacks quickly",
             "O păstrez sub presiune și o pasez mai departe sau driblez când se poate; în poartă, pornesc atacul repede"),
            ("In most games, the other team puts two players on me; in goal, I win most one-on-ones",
             "În majoritatea meciurilor mă dublează adversarii; în poartă, câștig cele mai multe dueluri unu la unu")],
              [0.6, 1.8, 3.2, 4.4, 5.8], note=anchor(sport)),
        skill("reading", "What would teammates say you do on the pitch?", "Ce ar spune colegii că faci pe teren?", [
            ("I am not sure where to stand", "Nu prea știu unde să mă pun"),
            ("I run after the ball", "Alerg după minge"),
            ("I move into space to get the ball, and pass to the free player",
             "Mă demarc ca să primesc mingea și o pasez jucătorului liber"),
            ("I look around before the ball comes, and know my next pass",
             "Mă uit în jur înainte să vină mingea și știu deja următoarea pasă"),
            ("I cover for teammates and keep our team in shape",
             "Îi acopăr pe colegi și țin echipa așezată"),
            ("I set the tempo: teammates give me the ball when we need to keep it",
             "Eu dau ritmul: colegii îmi dau mingea când trebuie să o păstrăm")],
              [0.6, 1.8, 3.2, 4.0, 4.6, 5.1]),
        skill("fitness", "In the last 10 minutes of a game, when everyone is tired...",
              "În ultimele 10 minute ale unui meci, când toți sunt obosiți...", [
                  ("I walk most of it", "Merg la pas aproape tot timpul"),
                  ("I run when the ball is near me", "Alerg când mingea e aproape de mine"),
                  ("I still track back every time", "Încă mă întorc în apărare de fiecare dată"),
                  ("I press and sprint until the end", "Presez și sprintez până la final")],
              [1.0, 2.2, 3.6, 4.8], weight=1.0, show_if=("position", ["def", "mid", "fwd", "any"])),
        q("frequency", "In the last three months, how often have you played football?",
          "În ultimele trei luni, cât de des ai jucat fotbal?", [
              a("rarely", "Once or twice, or not at all", "O dată sau de două ori, sau deloc", 1.0, cap=3.0),
              a("monthly", "About once or twice a month", "Cam o dată sau de două ori pe lună", 2.3, cap=3.2),
              a("weekly", "About once a week", "Cam o dată pe săptămână", 3.3),
              a("often", "Twice a week or more", "De două ori pe săptămână sau mai des", 4.3)], weight=0.5,
          note=("If your season is on a break, answer for the last three months you played.",
                "Dacă sezonul tău e în pauză, răspunde pentru ultimele trei luni în care ai jucat.")),
        recency(sport, back=4.6, one_to_three=4.2, older=3.4, never=3.0, caps={"older": 4.0}),
        q("years", "How long have you played football, in total?", "De cât timp joci fotbal, în total?", [
            a("under1", "Less than a year", "Mai puțin de un an", 1.2, cap=2.4),
            a("1to3", "1 to 3 years", "Între 1 și 3 ani", 2.5, cap=3.0),
            a("3to5", "3 to 5 years", "Între 3 și 5 ani", 3.3),
            a("over5", "More than 5 years", "Mai mult de 5 ani", 3.8)],
          weight=0.5, note=("Count only the time you were playing, not the breaks.",
                            "Socotește doar perioadele în care ai jucat, fără pauze.")),
        highest(sport, [
            ("friends", "Only with friends or in open groups", "Doar cu prietenii sau în grupuri deschise", 1.8),
            ("school", "School or university teams, or friendly tournaments",
             "Echipa școlii sau a facultății, ori turnee amicale", 2.8),
            ("amateur", "Amateur or company leagues", "Ligi de amatori sau între firme", 3.4),
            ("youth", "A club's youth squad (juniori), with a licence (legitimație)",
             "Juniori la un club, cu legitimație", 3.8, 2.6),
            ("liga5", "Liga 5 as a senior", "Liga 5 la seniori", 4.5),
            ("federation", "Minifootball or futsal that qualifies for the national stage",
             "Minifotbal sau futsal, într-un campionat cu calificare la faza națională", 4.6, 3.2),
            ("nationaljunior", "A national junior championship (U17, U19) or a professional club's academy",
             "Un campionat național de juniori (U17, U19) sau academia unui club profesionist", 4.8, 3.6),
            ("liga4", "Liga 4 as a senior", "Liga 4 la seniori", 5.1, 3.4),
            ("liga3", "Liga 3", "Liga 3", 5.8, 5.0),
            ("pro", "Liga 1 or 2, or professional abroad", "Liga 1 sau 2, ori profesionist în străinătate", 6.6, 6.0)],
            weight=0.8),
    ], k=1.1, centre=2.8)


def basketball(sport):
    """COURTAL-185. Skill answers describe actions, not the names of plays. Weak defence caps the level, centers skip
    the dribbling question. Research, panel reviews and simulations: research/survey-rewrite/basketball.md."""
    skills = ["shoot", "dribble", "defence", "team"]
    return spread([
        q("position", "Where do you usually play on court?", "Unde joci de obicei pe teren?", [
            a("guard", "Guard: I bring the ball up", "Fundaș: duc mingea în jumătatea adversă", position="guard"),
            a("forward", "Forward: on the wing", "Extremă: pe aripă", position="bfwd"),
            a("center", "Center: near the basket", "Pivot: aproape de coș", position="center"),
            a("any", "Anywhere", "Oriunde")], scored=False),
        q("now", "How do you play basketball now?", "Cum joci baschet acum?", [
            a("few", "I have only played a few times, never a full game", "Am jucat doar de câteva ori, niciodată un meci întreg",
              0.5, cap=1.5),
            a("paused", "I am not playing at the moment", "Acum nu joc", 2.3, limit=4.0, limit_on=skills),
            a("runs", "Games with friends, colleagues or a regular pickup run, in a hall or at a park",
              "Meciuri cu prieteni, colegi sau la un grup de pick-up, în sală sau în parc", 2.3),
            a("events", "Open 3x3 or streetball events", "Turnee deschise de 3x3 sau streetball", 2.9),
            a("league", "An amateur league", "O ligă de amatori", 3.4),
            a("county", "The county championship, a club's second team or a club's youth team",
              "Campionatul județean, echipa a doua sau echipa de juniori a unui club", 4.2),
            a("liga1", "Liga 1", "Liga 1", 5.4),
            a("lnb", "The Liga Națională", "Liga Națională", 6.3)], weight=1.25),
        skill("shoot", "When you shoot in a game...", "Când arunci la coș într-un meci...", [
            ("I rarely score, even close to the basket", "Înscriu rar, chiar și de aproape de coș"),
            ("I make layups with my stronger hand when nobody is on me",
             "Reușesc lay-up-uri cu mâna mai bună când nu mă marchează nimeni"),
            ("I make layups with either hand, and open shots from near the free throw line",
             "Reușesc lay-up-uri cu ambele mâini și aruncări nemarcate de lângă linia de aruncări libere"),
            ("My open threes go in often enough that defenders must close out on me, or I finish through contact near the basket",
             "Aruncările mele de trei, când sunt nemarcat, intră destul de des încât apărătorii trebuie să iasă la mine, sau finalizez sub coș chiar și cu contact"),
            ("I score when closely guarded: off the dribble, or over taller players near the basket",
             "Înscriu și când sunt marcat strâns: din dribling sau peste jucători mai înalți, sub coș")],
              [0.5, 1.6, 2.9, 4.1, 5.3], note=anchor(sport)),
        skill("dribble", "When a defender comes at you with the ball...", "Când un apărător vine la tine și ai mingea...", [
            ("I lose the ball or stop dribbling", "Pierd mingea sau mă opresc din dribling"),
            ("I keep it with my stronger hand if I have space", "O păstrez cu mâna mai bună dacă am spațiu"),
            ("I dribble with either hand without looking at the ball",
             "Driblez cu ambele mâini fără să mă uit la minge"),
            ("I change pace or direction to get past my defender, even when pressed",
             "Schimb ritmul sau direcția ca să trec de apărătorul meu, chiar și când sunt presat"),
            ("I get past pressure from any defender, with either hand",
             "Trec de presiunea oricărui apărător, cu oricare mână")],
              [0.5, 1.6, 2.9, 4.0, 5.0], weight=1.5, show_if=("position", ["guard", "forward", "any"])),
        q("defence", "In defence...", "În apărare...", [
            a("1", "I mostly follow the ball", "Mai mult urmăresc mingea", 0.5, cap=2.8),
            a("2", "I stay with my player when someone reminds me", "Rămân cu omul meu când cineva îmi amintește", 1.6,
              cap=3.6),
            a("3", "I stay between my player and the basket, and box out",
              "Stau între omul meu și coș și fac box-out la recuperare", 2.9, cap=4.6),
            a("4", "I help when a teammate is beaten, and get back to my player in time",
              "Ajut când un coleg e depășit și revin la timp la omul meu", 4.1),
            a("5", "I guard the other team's best player and direct our defence",
              "Îl apăr pe cel mai bun jucător advers și organizez apărarea noastră", 5.3)], weight=2.0),
        skill("team", "How do you play with your teammates?", "Cum joci cu colegii?", [
            ("I am still learning where to stand", "Încă învăț unde să stau"),
            ("I pass and then mostly stand", "Pasez și apoi mai mult stau"),
            ("I pass and cut, set screens and fill the open space",
             "Pasez și tai spre coș, pun blocaje și ocup spațiul liber"),
            ("Coming off a screen, I find the teammate rolling to the basket or the open shooter",
             "După un blocaj, îl găsesc pe coechipierul care intră spre coș sau pe cel nemarcat la aruncare"),
            ("Even when we are pressed, I find the open teammate on most possessions",
             "Chiar și sub presiune, îl găsesc pe coechipierul nemarcat în majoritatea atacurilor")],
              [0.5, 1.6, 2.9, 4.0, 4.9], weight=1.25),
        recency(sport, back=4.6, one_to_three=4.4, older=4.0, never=3.0),
        years(sport, weight=0.5),
        highest(sport, [
            ("friends", "Only with friends or in pickup games", "Doar cu prietenii sau la pick-up", 2.2),
            ("school", "A school or university team", "Echipa școlii sau a facultății", 2.9),
            ("events", "Open 3x3 or streetball events", "Turnee deschise de 3x3 sau streetball", 2.8),
            ("amateur", "An amateur league", "O ligă de amatori", 3.4),
            ("junior", "A club's youth team, with a licence (legitimație)", "Juniori la un club, cu legitimație", 3.8, 2.6),
            ("county", "The county championship", "Campionatul județean", 4.0, 3.0),
            ("cn", "National junior championships (U16, U18)", "Campionatele naționale de juniori (U16, U18)", 4.6, 3.7),
            ("liga1", "Liga 1 as a senior", "Liga 1 la seniori", 5.6, 4.5),
            ("lnb", "The Liga Națională, or professional abroad", "Liga Națională sau profesionist în străinătate", 6.5,
             5.4)]),
    ], k=1.15, centre=2.4, clip=5.4, clip_on=["shoot", "dribble", "defence", "team"])


def history_only(question, ids):
    """The recency question with its limits on these questions only, for a sport that does not ask them all."""
    for y in question["answers"]:
        if "limit" in y:
            y["limit"]["questions"] = list(ids)
    return question


def volleyball_recency(sport):
    """Recency for the game picked first (indoor, beach or 4 a side): a long break caps the whole level, and a player
    new to this game though not to volleyball says so (Diana's first-sand-season players)."""
    question = history_only(recency(sport, back=4.6, one_to_three=4.4, older=3.6, never=3.0), ["highest"])
    question["en"] = "When did you last play this game (the one you picked first) every week for a few months?"
    question["ro"] = ("Când ai jucat ultima dată acest tip de joc (cel ales la început) în fiecare săptămână, câteva luni "
                      "la rând?")
    by_id = {y["id"]: y for y in question["answers"]}
    by_id["older"]["cap"] = 4.4
    by_id["never"]["cap"] = 3.4
    question["answers"].insert(1, a("new", "I do now, but I started this game less than a year ago",
                                    "Da, dar am început acest tip de joc acum mai puțin de un an", limit=3.4,
                                    limit_on=["highest"], cap=3.6))
    return question


def volleyball(sport):
    """COURTAL-186. Within 10 questions: the format and the role are context. The role, still unscored, hides the
    skill a player's role does not use (a libero is not asked about attacking, a middle about setting), as football's
    keepers skip fitness. Recency and the highest level stay (D29 Q9); years and "what you play now" are left out.
    Research, panel reviews and simulations: research/survey-rewrite/volleyball.md."""
    en_a, ro_a = anchor(sport)
    return spread([
        q("format", "Which game do you mostly play?", "Ce joci de obicei?", [
            a("indoor", "Indoor, 6 a side", "În sală, 6 la 6"), a("beach", "Beach, 2 a side", "Pe plajă, 2 la 2"),
            a("four", "4 a side, anywhere", "4 la 4, oriunde")], scored=False),
        q("role", "What is your main role?", "Care e rolul tău principal?", [
            a("everywhere", "I play everywhere", "Joc peste tot"),
            a("outside", "Mostly attacker on the side", "Mai ales atacant pe extremă", position="outside"),
            a("opp", "Opposite", "Universal", position="opp"),
            a("middle", "Middle or blocker", "Centru sau blocaj", position="middle"),
            a("setter", "Mostly setter", "Mai ales ridicător", position="setter"),
            a("libero", "Mostly defence or libero", "Mai ales apărare sau libero")], scored=False,
          note=("On the beach, pick \"I play everywhere\".", "Pe plajă, alege „Joc peste tot”.")),
        skill("serve", "Out of 10 serves in a normal game...", "Din 10 servicii într-un meci obișnuit...", [
            ("Fewer than half go over and in", "Mai puțin de jumătate trec și intră în teren"),
            ("Five or six go in, underarm or a soft overarm", "Din 10, cinci sau șase intră, de jos sau de sus, ușor"),
            ("Seven or eight go in, overarm", "Din 10, șapte sau opt intră, de sus"),
            ("Nine or ten go in, and I can aim at a zone or a player",
             "Din 10, nouă sau zece intră și pot ținti o zonă sau un jucător"),
            ("Nearly all go in, aimed, and the other side often cannot pass them well",
             "Aproape toate intră, țintite, și adversarii de multe ori nu le pot prelua bine")],
              [0.6, 1.9, 3.0, 4.0, 4.8], weight=1.5,
              note=(en_a + " On the beach, think of a normal day with some wind.",
                    ro_a + " Pe plajă, gândește-te la o zi obișnuită, cu puțin vânt.")),
        q("easy", "When an easy ball comes over the net, or an easy serve...",
          "Când primești o minge ușoară peste fileu sau un serviciu ușor...", [
              a("1", "It often goes off my arms in any direction", "Îmi sare des de pe brațe în orice direcție", 0.6,
                cap=2.2),
              a("2", "It stays on our side, but someone has to chase it",
                "Rămâne la noi, dar cineva trebuie să alerge după ea", 1.9, cap=3.2),
              a("3", "Most land where a teammate can set them without moving far",
                "Majoritatea ajung unde un coleg le poate ridica fără să se miște mult", 3.1),
              a("4", "Almost every one lands on the spot we want, easy to set",
                "Aproape fiecare ajunge unde vrem, ușor de ridicat", 4.2)], weight=1.5),
        q("hard", "When a hard serve or a hard attack comes to you...",
          "Când primești un serviciu puternic sau un atac tare...", [
              a("1", "I rarely keep it in play", "Rar o țin în joc", 1.0, cap=2.6),
              a("2", "I keep it in play on our side", "O țin în joc, pe partea noastră", 2.3, cap=3.4),
              a("3", "I usually pass it to where it can be set", "De obicei o preiau unde poate fi ridicată", 3.6),
              a("4", "I pass most hard serves to target, and dig hard attacks I can reach",
                "Preiau la țintă majoritatea serviciilor puternice și scot atacurile tari la care ajung", 4.2),
              a("5", "I pass even jump serves and hard attacks to target, most of the time",
                "Preiau la țintă chiar și servicii din săritură și atacuri tari, de cele mai multe ori", 4.6)],
          weight=2.0),
        skill("set", "When you make the second touch...", "Când faci a doua atingere...", [
            ("I just send it up or over", "Doar o trimit în sus sau peste fileu"),
            ("I bump set, but it is often hard to hit", "O ridic din antebrațe, dar de multe ori e greu de atacat"),
            ("I set with my hands, or bump accurately, on good passes",
             "Ridic cu degetele sau precis din antebrațe la pasele bune"),
            ("I set every attacker indoors, or put any pass where my partner wants it on the beach",
             "Ridic la orice atacant în sală sau pun orice pasă unde o vrea partenerul pe plajă"),
            ("I make hittable sets from bad passes, and change their height and speed",
             "Fac ridicări bune de atacat din pase proaste și le schimb înălțimea și viteza")],
              [0.8, 1.9, 3.1, 4.2, 5.3], weight=1.25,
              show_if=("role", ["everywhere", "outside", "opp", "setter"])),
        skill("attack", "When you attack...", "Când ataci...", [
            ("I push or tip the ball over", "Împing sau plasez mingea peste fileu"),
            ("I swing at good sets; about half land in", "Lovesc la ridicările bune; cam jumătate intră"),
            ("I use a run-up and hit most good sets into the court",
             "Îmi iau elan și lovesc în teren majoritatea ridicărilor bune"),
            ("I hit where I choose, line, angle or tip, on good sets",
             "Lovesc unde aleg, pe linie, în diagonală sau plasat, la ridicările bune"),
            ("I score from imperfect sets and against a block", "Înscriu din ridicări imperfecte și în fața blocajului")],
              [0.8, 1.9, 3.1, 4.2, 4.9], weight=1.25,
              show_if=("role", ["everywhere", "outside", "opp", "middle"])),
        skill("court", "When you do not have the ball...", "Când nu ai mingea...", [
            ("I am often not sure where to stand; we sometimes run into each other",
             "Adesea nu știu unde să stau; uneori ne ciocnim"),
            ("We get three touches in most rallies, and I go where I am needed",
             "Facem trei atingeri în majoritatea fazelor și merg unde e nevoie"),
            ("I know where to stand when we receive and defend, and I call the ball",
             "Știu unde să stau la preluare și în apărare și strig mingea"),
            ("I move to cover before the ball is hit, and block or defend by the attacker",
             "Mă mut să acopăr atacul înainte de lovire și blochez sau apăr după atacant"),
            ("I read the other side's attack before contact, and move before the hitter swings",
             "Citesc atacul advers înainte de lovire și mă mut înainte ca atacantul să lovească")],
              [0.6, 1.9, 3.2, 4.2, 5.2], weight=1.25),
        volleyball_recency(sport),
        highest(sport, [
            ("friends", "Only with friends or at open sessions", "Doar cu prietenii sau la sesiuni deschise", 2.0),
            ("course", "A weekly group or a course for adults", "O grupă săptămânală sau un curs pentru adulți", 2.5),
            ("school", "A school team", "Echipa școlii", 2.6),
            ("university", "A university team", "Echipa facultății", 3.0),
            ("amateur", "Amateur leagues or tournaments", "Ligi sau turnee de amatori", 3.4),
            ("beachranked", "Beach tournaments with points in the national beach ranking",
             "Turnee pe plajă cu puncte în clasamentul național de volei pe plajă", 3.8),
            ("cadet", "Licensed with a club, as a cadet or junior", "Legitimație la un club, la cadeți sau juniori", 3.9,
             2.8),
            ("juniorfinal", "A national junior final tournament", "Un turneu final național de juniori", 4.8, 3.6),
            ("beach", "The national beach championship, open category",
             "Campionatul național de volei pe plajă, categoria open", 4.9, 3.6),
            ("a2", "Licensed as a senior, in Divizia A2", "Legitimație la seniori, în Divizia A2", 5.3, 4.2),
            ("a1", "Divizia A1, or abroad at a similar level", "Divizia A1 sau în străinătate la un nivel similar", 6.3,
             5.5)]),
    ], k=1.25, centre=2.4, clip=5.6, clip_on=["serve", "easy", "hard", "set", "attack", "court"])


# Each rewritten sport: a function returning its questions in the order they are asked. Filled by COURTAL-182 to 186.
NEW = {"tennis": tennis, "padel": padel, "football": football, "basketball": basketball, "volleyball": volleyball}
VERSION_NEW = 2


def is_shown(question, choice, by_id):
    """A follow-up is shown when its parent is shown and was answered with one of the listed answers."""
    cond = question.get("showIf")
    if not cond:
        return True
    parent = by_id[cond["question"]]
    return is_shown(parent, choice, by_id) and choice.get(parent["id"]) in cond["answers"]


def shown(questions, choice):
    by_id = {x["id"]: x for x in questions}
    return [x for x in questions if is_shown(x, choice, by_id)]


def check(sport, questions):
    """The rules of the new shape, checked on every run (see "The new shape" in level-survey.md)."""
    ids = [x["id"] for x in questions]
    assert len(ids) == len(set(ids)), f"{sport}: question ids repeat"
    seen = {}
    for x in questions:
        for k in ("en", "ro"):
            assert x[k].strip(), f"{sport}.{x['id']}: missing {k}"
        aids = [y["id"] for y in x["answers"]]
        assert len(aids) == len(set(aids)) and len(aids) >= 2, f"{sport}.{x['id']}: answer ids"
        cond = x.get("showIf")
        if cond:
            assert cond["question"] in seen, f"{sport}.{x['id']}: follow-up of a later or unknown question"
            parent = seen[cond["question"]]
            assert set(cond["answers"]) <= {y["id"] for y in parent["answers"]}, f"{sport}.{x['id']}: unknown answer"
        for y in x["answers"]:
            if "positionId" in y:
                assert y["positionId"] in POSITIONS[sport], f"{sport}.{x['id']}.{y['id']}: unknown position"
            if x["scored"]:
                assert x["weight"] >= 0, f"{sport}.{x['id']}: negative weight"
                assert x["weight"] == 0 or "value" in y, f"{sport}.{x['id']}.{y['id']}: scored answer needs a value"
                for t in y.get("limit", {}).get("questions", []):
                    assert t in ids, f"{sport}.{x['id']}.{y['id']}: limit on unknown question {t}"
            else:
                assert not {"value", "cap", "limit", "floor"} & set(y), \
                    f"{sport}.{x['id']}.{y['id']}: context answers are unscored"
        seen[x["id"]] = x
    assert any(x["scored"] and x.get("weight", 0) > 0 and not x.get("showIf") for x in questions), \
        f"{sport}: needs a scored question every player sees"
    # Every path through the follow-ups: try each answer of each question that some follow-up depends on.
    parents = [x for x in questions if any(y.get("showIf", {}).get("question") == x["id"] for y in questions)]
    paths = [{}]
    for p in parents:
        paths = [dict(c, **{p["id"]: ans["id"]}) for c in paths for ans in p["answers"]]
    most = max(len(shown(questions, c)) for c in paths)
    assert most <= MAX_SHOWN, f"{sport}: a player can see {most} questions, more than {MAX_SHOWN}"
    return most


def survey(sport):
    """The survey a sport serves now: the new shape when it has been rewritten, otherwise version 1."""
    if sport in NEW:
        questions = NEW[sport](sport)
        check(sport, questions)
        return questions
    return survey_v1(sport)


def version(sport):
    return VERSION_NEW if sport in NEW else 1


def survey_v1(sport):
    en_name, ro_name = SPORTS[sport]
    questions = []
    for q in COMMON:
        en, ro = OVERRIDES.get((sport, q["id"]), (q["en"].format(sport=en_name), q["ro"].format(sport=ro_name)))
        questions.append({"id": q["id"], "weight": q["weight"], "en": en, "ro": ro, "answers": [
            {"id": a, "en": e, "ro": r, "value": v, **({"cap": c} if c is not None else {})}
            for a, e, r, v, c in q["answers"]]})
    for qid, en, ro, answers in SKILLS[sport]:
        questions.append({"id": qid, "weight": 2.0, "en": en, "ro": ro, "answers": [
            {"id": str(i + 1), "en": e, "ro": r, "value": SKILL_VALUES[i]} for i, (e, r) in enumerate(answers)]})
    # The placement question comes first, the skill questions after the experience ones.
    order = ["placement"] + [q[0] for q in SKILLS[sport]] + ["years", "coaching", "frequency", "competition"]
    questions.sort(key=lambda q: order.index(q["id"]))
    return questions


def score(questions, choice):
    """The level for these answers ({question id: answer id}), for both shapes (level-survey.md, "Scoring" and "The
    new shape"):
    1. Only the questions shown count; every shown question needs an answer, a hidden one must have none.
    2. Context questions (scored false) are stored, never scored.
    3. Limits: a chosen answer's limit lowers the values of the questions it names to at most its max.
    4. Level = the weighted average of the scored answers' values, at least the highest floor they set (each floor at
       most its question's limit), then at most the lowest cap, kept within 0 to 7 and rounded to 0.1."""
    visible = shown(questions, choice)
    ids = {x["id"] for x in visible}
    assert set(choice) <= {x["id"] for x in questions}, f"unknown questions {set(choice) - {x['id'] for x in questions}}"
    assert ids <= set(choice), f"unanswered: {ids - set(choice)}"
    assert set(choice) <= ids, f"answered but hidden: {set(choice) - ids}"
    chosen = {x["id"]: next(y for y in x["answers"] if y["id"] == choice[x["id"]]) for x in visible}
    scored = [x for x in visible if x.get("scored", True)]
    limit = {}
    for x in scored:
        lim = chosen[x["id"]].get("limit")
        for t in (lim or {}).get("questions", []):
            limit[t] = min(limit.get(t, 7.0), lim["max"])
    total = weight = floor = 0.0
    cap = 7.0
    for x in scored:
        y = chosen[x["id"]]
        if x["weight"] > 0:
            total += x["weight"] * min(y["value"], limit.get(x["id"], 7.0))
            weight += x["weight"]
        cap = min(cap, y.get("cap", 7.0))
        floor = max(floor, min(y.get("floor", 0.0), limit.get(x["id"], 7.0)))
    level = min(max(total / weight, floor), cap)
    return round(min(max(level, 0.0), 7.0) + 1e-9, 1)


def band(level):
    return [b for b in BANDS if level >= b[0]][-1]


def render(sport, questions):
    """A sport's questions in the new shape, as markdown."""
    by_id = {x["id"]: x for x in questions}
    md = []
    for n, x in enumerate(questions, 1):
        md += [f"**{n}. {x['en']}** / *{x['ro']}*", ""]
        kind = f"Scored, weight {x['weight']:g}." if x["scored"] else "Context: stored, not scored."
        if x["scored"] and x["weight"] == 0:
            kind = "Scored with weight 0: it only sets caps and limits."
        cond = x.get("showIf")
        if cond:
            parent = by_id[cond["question"]]
            names = ", ".join(f'"{y["en"]}"' for y in parent["answers"] if y["id"] in cond["answers"])
            kind += f" Follow-up: shown only after {names} to \"{parent['en']}\"."
        md += [kind, ""]
        if "noteEn" in x:
            md += [f"Line above it: {x['noteEn']} / *{x['noteRo']}*", ""]
        if x["scored"]:
            md += ["| Answer | Răspuns | Value | Cap | Floor | Limit |", "|---|---|---|---|---|---|"]
        else:
            md += ["| Answer | Răspuns | Sets position |", "|---|---|---|"]
        for y in x["answers"]:
            en, ro = y["en"], y["ro"]
            if "descriptionEn" in y:
                en, ro = f"{en}<br>*{y['descriptionEn']}*", f"{ro}<br>*{y['descriptionRo']}*"
            if x["scored"]:
                value = f"{y['value']:.1f}" if "value" in y else ""
                cap = f"{y['cap']:.1f}" if "cap" in y else ""
                flo = f"{y['floor']:.1f}" if "floor" in y else ""
                lim = y.get("limit")
                lim = f"{', '.join(lim['questions'])} at most {lim['max']:.1f}" if lim else ""
                md.append(f"| {en} | {ro} | {value} | {cap} | {flo} | {lim} |")
            else:
                md.append(f"| {en} | {ro} | {y.get('positionId', '')} |")
        md.append("")
    return md


def illustration(sport="tennis"):
    """A made-up survey that shows every rule of the new shape, using tennis's version 1 skill questions. It is not
    tennis's survey: that is written in COURTAL-182."""
    skills = []
    for i, (qid, en, ro, answers) in enumerate(SKILLS[sport]):
        skills.append(q(qid, en, ro, [a(str(k + 1), e, r, SKILL_VALUES[k]) for k, (e, r) in enumerate(answers)],
                        weight=2.0, note=anchor(sport) if i == 0 else None))
    return [
        q("format", "What do you mostly play?", "Ce joci de obicei?", [
            a("singles", "Singles", "Simplu"), a("doubles", "Doubles", "Dublu"), a("both", "Both", "Amândouă")],
          scored=False),
        q("now", "What do your tennis matches look like now?", "Cum arată acum meciurile tale de tenis?", [
            a("lessons", "I take lessons and have not played a full set yet",
              "Iau lecții și încă nu am jucat un set întreg", 0.5, cap=1.5),
            a("friends", "I play sets with friends", "Joc seturi cu prietenii", 2.0,
              desc=("Most points end after a few shots.", "Majoritatea punctelor se termină după câteva lovituri.")),
            a("rallies", "I play sets regularly", "Joc seturi des", 3.3,
              desc=("Most points are rallies of several shots.",
                    "Majoritatea punctelor sunt schimburi de mai multe lovituri.")),
            a("club", "I play matches in a club, a league or amateur tournaments",
              "Joc meciuri la un club, într-o ligă sau în turnee de amatori", 4.5),
            a("licensed", "I play licensed (legitimat) competitions", "Joc în competiții ca legitimat", 5.8)],
          weight=1.5),
        *skills,
        q("doubles", "In doubles...", "La dublu...", [
            a("1", "I am not sure where to stand", "Nu știu sigur unde să stau", 1.0),
            a("2", "We play one up and one back", "Jucăm unul la fileu și unul în spate", 2.5),
            a("3", "I know where to stand when we serve and receive, and I move with my partner",
              "Știu unde să stau când servim și când primim și mă mișc odată cu partenerul", 3.5),
            a("4", "We switch between attacking at the net and defending, and I poach when it is on",
              "Trecem de la atac la fileu la apărare și interceptez când se poate", 4.5)],
          weight=2.0, show_if=("format", ["doubles", "both"])),
        *history(sport),
    ]


# Players for the illustration: (label, answers by question id).
ILLUSTRATED = [
    ("Adult beginner, six lessons, has never played a set", dict(
        format="singles", now="lessons", rally="2", serve="1", net="1", frequency="weekly", recency="now",
        years="under1", highest="group")),
    ("Coached at a club as a junior, 15 years off, back two months", dict(
        format="singles", now="friends", rally="3", serve="3", net="2", frequency="weekly", recency="back",
        years="over5", highest="junior")),
    ("Weekly doubles player for years, friendly club tournaments", dict(
        format="doubles", now="club", rally="2", serve="3", net="4", doubles="3", frequency="often",
        recency="now", years="over5", highest="amateur")),
    ("Former licensed senior, stopped five years ago, plays now and then", dict(
        format="both", now="friends", rally="4", serve="4", net="3", doubles="3", frequency="monthly",
        recency="older", years="over5", highest="senior")),
]


def new_shape_md():
    """The section of level-survey.md that proposes the new shape (COURTAL-178)."""
    template = history("_")
    shown_most = check("illustration", illustration())
    md = [
        "",
        "## The new shape",
        "",
        "Proposed in COURTAL-178 from decision D29 (questions Q9 to Q11) and the phase 1 research in "
        "[`research/phase1/`](research/phase1/README.md). Written by an agent at David Biris's request "
        "(17 December 2026). Each sport moves to it when its own questions are rewritten (COURTAL-182 to "
        "COURTAL-186) and keeps version 1, further down, until then. The contract (COURTAL-179), the backend "
        "(COURTAL-180) and the screens (COURTAL-181) come first, so a sport's new questions go live only when the "
        "app can show them. **The Romanian needs a Romanian speaker's review (D4).**",
        "",
        "### Why it changes",
        "",
        "Phase 1 ran ten invented players per sport through version 1 and placed too many too high: within 0.3 of "
        "the assumed level were 3 of 10 in tennis and padel and 5 of 10 in football and basketball. The same causes "
        "showed in every sport:",
        "",
        "- nothing asks when, so a player who stopped years ago answers from their past;",
        "- another sport counts as this one (handball years as football coaching, tennis years as padel years);",
        "- answers are not anchored to a normal game, so over-confident players pick the top ones;",
        "- \"What kind of matches do you play?\" mixes now and the past, and \"Beginner, Intermediate, Advanced\" "
        "invites over-rating;",
        "- weekly play lifts beginners who cannot yet play a full game to about 2.",
        "",
        "### Question types",
        "",
        "| Type | Scored | What it is | Examples |",
        "|---|---|---|---|",
        "| Skill | Yes, weight 2 by default | What happens in a normal game, from weakest to strongest | Rally, "
        "serve, passing |",
        "| What you play now | Yes, weight 1.5 by default | The sport's own answers for the games the player "
        "plays today. The first is always \"not yet a full game\", with a cap below 2 | Lessons only, sets with "
        "friends, league matches |",
        "| History | Yes, weight 1; recency weight 0 | The four shared questions below | How often, when, how "
        "long, highest level |",
        "| Context | No | Asked and stored with the answers, never changes the level. The screen says so in one line "
        "| Singles or doubles, indoor or beach, position, other sports |",
        "| Follow-up | Either | Shown only after given answers to an earlier question. Changing that answer hides "
        "it again and drops its answer | Tennis doubles, football keeper |",
        "",
        "Rules for every sport:",
        "",
        f"- **At most {MAX_SHOWN} questions for any one player** (D29 Q9), follow-ups included. A sport may hold "
        "more in total when follow-ups take each other's place (a keeper question in place of the ball question). "
        "`level-survey.py` checks every path through the follow-ups.",
        "- **One level per sport** (D24, D29 Q11). The format (tennis singles or doubles, volleyball indoor or "
        "beach) and the position are context questions, never a second level.",
        "- **Another sport never counts** (D29 Q9). The anchor line says so; a sport may ask about other sports "
        "only as a context question.",
        "- **An answer can set the preferred position** for the sport (a position from the seed), unless the player "
        "already chose one by hand.",
        "- **An answer can have a second line** that says what it looks like in a game. Questions that place the "
        "player use it.",
        "- **A question can have a line above it.** The first skill question carries the anchor line.",
        "- **A follow-up's question comes earlier.** It may itself be a follow-up.",
        "- **Scored answers have values;** a question of weight 0 only carries caps and limits. Context answers "
        "have no value, cap or limit.",
        "- **No age, gender or other personal questions** (D15, D29 Q14).",
        "",
        "### Order of the screens",
        "",
        "1. Context questions the sport uses: format, position, other sports.",
        "2. What you play now.",
        "3. The skill questions, the first with the anchor line, each follow-up after its question.",
        "4. History: how often in the last three months, when you last played every week, how long in total, the "
        "highest level ever.",
        "",
        "### Shared wording",
        "",
        "Every sport uses these with its own name; [sport] and [game] stand for it. A sport's story may adapt "
        "the answers (the highest level above all, with the sport's own leagues) and tune the values.",
        "",
        "**Anchor line,** above the first skill question:",
        "",
        f"- {anchor('_')[0]}",
        f"- *{anchor('_')[1]}*",
        "",
        "Each sport says what a normal game is for it (for tennis, a match with the score kept).",
        "",
    ]
    md += render("_", template)
    md += [
        "**What you play now** replaces \"Where would you place yourself\" and \"What kind of matches do you play\". "
        "Each sport writes its own answers, from \"I have not played a full [game] yet\" to its licensed "
        "(legitimat) competitions, with one line of what it looks like under the answers that need it. The first "
        "answer caps the level at 1.5: weekly play and lessons must not lift someone who cannot yet play a full "
        "game to about 2. Each sport says what its full game is (tennis: a set with the score kept).",
        "",
        "**Coaching** is no longer a shared question. Lessons, club groups and junior club years are answers of "
        "the highest level ever, and recency limits them like the rest of the history. A sport that needs a "
        "coaching question asks it within its 10 and names the sport in it.",
        "",
        "### Scoring",
        "",
        "1. Only the questions shown count. Every shown question is answered once; a hidden one has no answer.",
        "2. Context questions are stored with the answers and never scored.",
        "3. **Limits:** an answer can limit the values of other questions. The recency answers limit how long "
        "and the highest level ever, so old years and old competitions count for less: back after a break of a "
        "year or more, 3.5; 1 to 3 years ago, 4.5; more than 3 years ago, 3.5; never, 2.5.",
        "4. **Level = the weighted average** of the scored answers' values, after limits, over the questions with a "
        "weight above 0.",
        "5. **Floors:** an answer about past competition can set the least the level can be, as USTA's self-rating "
        "guidelines set minimums from past competition (added in COURTAL-182). A limit on its question lowers the "
        "floor too, so old competition counts for less.",
        "6. **Caps:** the lowest cap among the chosen answers is the most the level can be. A cap wins over a floor.",
        "7. Kept within 0 and 7 and rounded to 0.1. On the result screen the player can move it by up to 0.5 (D24).",
        "",
        "### Illustration",
        "",
        "The rules at work on a made-up survey that borrows tennis's version 1 skill questions. **It is not "
        f"tennis's survey;** that comes in COURTAL-182. A player sees at most {shown_most} of its questions.",
        "",
        "| Player | Questions seen | Level | Band |",
        "|---|---|---|---|",
    ]
    ill = illustration()
    for label, choice in ILLUSTRATED:
        lvl = score(ill, choice)
        md.append(f"| {label} | {len(shown(ill, choice))} | {lvl:.1f} | {band(lvl)[1]} |")
    md += [
        "",
        "The beginner cannot go above 1.5, the cap on the first answer of \"what you play now\", whatever the lessons and weekly play. The returner's junior years and "
        "the former senior's licensed years count for at most 3.5. The singles players never see the doubles "
        "question.",
        "",
        "<details><summary>The illustration's questions</summary>",
        "",
        *render("tennis", ill),
        "</details>",
        "",
        "### Keys in level-survey.json",
        "",
        "For the contract (COURTAL-179) and the loader (COURTAL-180). A file without them, like today's, is "
        "version 1 throughout and scores as before.",
        "",
        "| Where | Key | Meaning |",
        "|---|---|---|",
        "| Root | `versions` | Sport id to survey version. Missing means 1 |",
        "| Question | `scored` | False for a context question. Missing means true |",
        "| Question | `weight` | Scored questions only; 0 allowed |",
        "| Question | `noteEn`, `noteRo` | Optional line above the question |",
        "| Question | `showIf` | A follow-up: `{\"question\": id, \"answers\": [ids]}` |",
        "| Answer | `value` | Scored questions with a weight above 0 |",
        "| Answer | `cap` | Optional, the most the level can be |",
        "| Answer | `floor` | Optional, the least the level can be; a limit on its question lowers it |",
        "| Answer | `limit` | Optional, `{\"questions\": [ids], \"max\": number}` |",
        "| Answer | `positionId` | Optional, the preferred position it sets |",
        "| Answer | `descriptionEn`, `descriptionRo` | Optional second line |",
        "",
        "The API serves the text in the player's language as today, plus whether a question is scored, its "
        "follow-up rule, its line above, and an answer's second line and position. Values, caps and limits stay on "
        "the server.",
        "",
        "### Results from version 1",
        "",
        "- They keep their level and their stored answers (`player_levels.answers`), marked as version 1.",
        "- When a sport moves to version 2, its level row offers to take the new survey (COURTAL-181). Nothing is "
        "rescored automatically: version 1 answers do not map one to one onto the new questions.",
        "- Taking the new survey gives a new level, as taking the survey again does today.",
        "",
        "### Where this differs from the story",
        "",
        "- The anchor line says \"pick the one that rates you lower\" rather than \"pick the lower one\": the "
        "answers are listed from weakest to strongest, so the lower answer on the screen is the stronger one.",
        "- Recency has \"I do now, after a break of a year or more\": the returner in phase 1 (tennis F) plays every "
        "week again, so \"I do now\" alone would not catch them.",
        "- Coaching is folded into the highest level ever, to leave room for each sport's own questions within 10.",
        "- Each sport's \"what you play now\" replaces \"Where would you place yourself\".",
        "",
        "Values and caps here are a starting point: each sport's story tunes them by simulation, and COURTAL-187 "
        "checks them against real players.",
    ]
    return md


def main(repo):
    data = {
        "description": "Level survey per sport (COURTAL-125, D24). A draft for the team to review; Romanian to be "
                       "checked by a Romanian speaker.",
        "scale": {"min": 0.0, "max": 7.0, "step": 0.1, "selfAdjust": 0.5},
        "scoring": "level = min(sum(weight * value) / sum(weight), lowest cap of the chosen answers), "
                   "kept between 0 and 7, rounded to 0.1",
        "bands": [{"from": f, "en": en, "ro": ro, "descriptionEn": de, "descriptionRo": dr}
                  for f, en, ro, de, dr in BANDS],
        "sports": {s: survey(s) for s in SPORTS},
    }
    if NEW:  # the file stays exactly as it was until the first sport is rewritten (COURTAL-178)
        data["scoring"] = ("only the questions shown count; context questions (scored false) never do; a chosen "
                           "answer's limit lowers the named questions' values to at most its max; level = "
                           "min(sum(weight * value) / sum(weight), lowest cap of the chosen answers), kept between 0 "
                           "and 7, rounded to 0.1")
        data["versions"] = {s: version(s) for s in SPORTS}
    path = pathlib.Path(repo) / "docs" / "level-survey.json"
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")

    # Worked examples, the same for every sport: choices by answer position (0 = first answer).
    # Answer positions in question order: placement, the 3 skills, years, coaching, frequency, kind of matches.
    examples = [
        ("Never played, picks the weakest answers", [0, 0, 0, 0, 0, 0, 0, 0]),
        ("Plays with friends once a month, for a year or two", [1, 1, 1, 1, 2, 0, 1, 0]),
        ("Weekly player, coached in the past, friendly tournaments", [2, 2, 2, 2, 3, 1, 2, 1]),
        ("Strong club player in an amateur league, trains now", [3, 3, 3, 3, 4, 2, 3, 2]),
        ("Says advanced, but only plays with friends", [3, 3, 3, 3, 4, 0, 2, 0]),
        ("Federation player, trained for years", [4, 4, 4, 4, 4, 3, 3, 3]),
    ]
    md = [
        "# Level survey",
        "",
        "The questions and scoring that give a player's starting level in each sport (COURTAL-125, decision D24). "
        "**A draft for the team to review.** The Romanian needs a Romanian speaker's check, like the other texts. "
        "The same content, for building it, is in [`level-survey.json`](level-survey.json). Both are made by [`level-survey.py`](level-survey.py): change the questions there and run `python docs/level-survey.py .`",
        "",
        "## How it works",
        "",
        "- One question per screen, with a progress bar, like Playtomic's onboarding. The wording here is ours.",
        "- Each sport has 8 questions: where you would place yourself, three about the sport's own skills, then how "
        "long, how often and how seriously you play.",
        "- No age or other personal questions: they are not needed for the level, and asking less is better for "
        "privacy (D15).",
        "- The result screen shows the level, its band's name and description, and a slider to move it by up to 0.5, "
        "within 0 to 7.",
        "- Trust, and adjusting levels from games, are left out for now (D24); they come later in COURTAL-126.",
        "",
        "## Scoring",
        "",
        "Every answer has a **value** on the 0 to 7 scale, the level it points to, and every question a **weight**:",
        "",
        "| Question | Weight |",
        "|---|---|",
        "| Where you place yourself | 2 |",
        "| Each of the three skill questions | 2 |",
        "| How seriously you play (kind of matches) | 1.5 |",
        "| How long, coaching, how often | 1 each |",
        "",
        "1. **Level = the weighted average** of the chosen answers' values. The skill questions count for almost half.",
        "2. **Caps:** a few answers set the most the level can be, so an optimistic self-rating cannot run away. "
        "Never played: at most 1.0. Less than a year: 3.0. 1 to 3 years: 4.5. Only games with friends: 4.9. "
        "Friendly tournaments: 5.4. The lowest cap wins.",
        "3. Kept between 0 and 7 and rounded to 0.1. Then the player may move it by up to 0.5.",
        "",
        "Skill answers are worth 0.5, 2.0, 3.5, 4.8 and 6.2, from the first to the last.",
        "",
        "### Worked examples",
        "",
        "Computed from the tennis survey with the formula above; the other sports give the same results for the same "
        "answer positions, since their values match.",
        "",
        "| Player | Level | Band |",
        "|---|---|---|",
    ]
    tennis = survey_v1("tennis")
    for label, picks in examples:
        assert len(picks) == len(tennis)
        choice = {q["id"]: q["answers"][p]["id"] for q, p in zip(tennis, picks)}
        lvl = score(tennis, choice)
        md.append(f"| {label} | {lvl:.1f} | {band(lvl)[1]} |")
    lowest = score(tennis, {q["id"]: q["answers"][0]["id"] for q in tennis})
    highest = score(tennis, {q["id"]: q["answers"][-1]["id"] for q in tennis})
    md += ["", f"With every weakest answer the survey gives {lowest:.1f}; with every strongest, {highest:.1f}. "
           "So the top band (6 and up) cannot come from the survey alone: only from the slider's +0.5 and, later, "
           "from games. Proposed on purpose, for the team to confirm: a top level is earned on court."]
    md += ["", "## Bands", "", "| From | English | Romanian | Description (EN) | Descriere (RO) |", "|---|---|---|---|---|"]
    for f, en, ro, de, dr in BANDS:
        md.append(f"| {f:.1f} | {en} | {ro} | {de} | {dr} |")
    md += new_shape_md()
    for s in SPORTS:
        md += ["", f"## {SPORTS[s][0].capitalize()}", ""]
        if s in NEW:
            md += [f"Version {version(s)}, in the new shape. A player sees at most {check(s, survey(s))} questions.",
                   ""]
            md += render(s, survey(s))
            continue
        md += ["Version 1, from COURTAL-125. To be rewritten in the new shape.", ""]
        for n, q in enumerate(survey(s), 1):
            md += [f"**{n}. {q['en']}** / *{q['ro']}* (weight {q['weight']:g})", "",
                   "| Answer | Răspuns | Value | Cap |", "|---|---|---|---|"]
            for a in q["answers"]:
                cap = f"{a['cap']:.1f}" if "cap" in a else ""
                md.append(f"| {a['en']} | {a['ro']} | {a['value']:.1f} | {cap} |")
            md.append("")
    md += ["## Still open", "",
           "- **Trust and adjusting from games:** left out for now, for COURTAL-126 (D24).",
           "- **Checking the levels:** after the first players take it, compare their survey level with how they play, "
           "and tune the values and caps.",
           "- **Romanian:** a Romanian speaker's review of every text here.", ""]
    text = "\n".join(md)
    for bad in ["·", "—", "–", "!"]:
        assert bad not in text and bad not in json.dumps(data, ensure_ascii=False), f"forbidden character {bad!r}"
    (pathlib.Path(repo) / "docs" / "level-survey.md").write_text(text, encoding="utf-8", newline="\n")
    print(f"wrote {path} and level-survey.md")
    for label, picks in examples:
        for s in SPORTS:
            qs = survey_v1(s)
            choice = {q["id"]: q["answers"][p]["id"] for q, p in zip(qs, picks)}
            print(f"{s:10s} {score(qs, choice):.1f}  {label}")


main(sys.argv[1])
