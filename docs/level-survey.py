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


def survey(sport):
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
    """Weighted average of the chosen answers' values, then the lowest cap any answer sets, rounded to 0.1."""
    total = weight = 0.0
    cap = 7.0
    for q in questions:
        a = next(a for a in q["answers"] if a["id"] == choice[q["id"]])
        total += q["weight"] * a["value"]
        weight += q["weight"]
        cap = min(cap, a.get("cap", 7.0))
    level = min(total / weight, cap)
    return round(min(max(level, 0.0), 7.0) + 1e-9, 1)


def band(level):
    return [b for b in BANDS if level >= b[0]][-1]


def main(repo):
    data = {
        "description": "Level survey per sport (COURTAL-125, D24). A draft for the team to review; Romanian to be "
                       "checked by a Romanian speaker.",
        "scale": {"min": 0.0, "max": 7.0, "step": 0.1, "selfAdjust": 0.5, "startingTrust": "low"},
        "scoring": "level = min(sum(weight * value) / sum(weight), lowest cap of the chosen answers), "
                   "kept between 0 and 7, rounded to 0.1",
        "bands": [{"from": f, "en": en, "ro": ro, "descriptionEn": de, "descriptionRo": dr}
                  for f, en, ro, de, dr in BANDS],
        "sports": {s: survey(s) for s in SPORTS},
    }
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
        "- A level from the survey has **low trust** (D24); games and the other players' answers adjust it later.",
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
    tennis = survey("tennis")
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
    for s in SPORTS:
        md += ["", f"## {SPORTS[s][0].capitalize()}", ""]
        for n, q in enumerate(survey(s), 1):
            md += [f"**{n}. {q['en']}** / *{q['ro']}* (weight {q['weight']:g})", "",
                   "| Answer | Răspuns | Value | Cap |", "|---|---|---|---|"]
            for a in q["answers"]:
                cap = f"{a['cap']:.1f}" if "cap" in a else ""
                md.append(f"| {a['en']} | {a['ro']} | {a['value']:.1f} | {cap} |")
            md.append("")
    md += ["## Still open", "",
           "- **Trust:** what it is (steps or a number) and how answers after games move the level and the trust (D24).",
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
            qs = survey(s)
            choice = {q["id"]: q["answers"][p]["id"] for q, p in zip(qs, picks)}
            print(f"{s:10s} {score(qs, choice):.1f}  {label}")


main(sys.argv[1])
