"""Run synthetic basketball players through Courtal's real survey scoring (docs/level-survey.py).

Usage: python simulate_basketball.py C:/BirdYard/Projects/Courtal/Courtal
The repository is only read: level-survey.py runs its main() on import, so sys.argv points it at a temp folder first.
"""
import importlib.util, os, sys, tempfile
sys.stdout.reconfigure(encoding="utf-8")
repo = sys.argv[1]
_t = tempfile.mkdtemp(); os.makedirs(os.path.join(_t, "docs")); sys.argv = ["level-survey.py", _t]
spec = importlib.util.spec_from_file_location("ls", f"{repo}/docs/level-survey.py"); ls = importlib.util.module_from_spec(spec); spec.loader.exec_module(ls)
qs = getattr(ls, "survey_v1", ls.survey)("basketball")  # version 1, as phase 1 ran it
order = [q["id"] for q in qs]
assert order == ["placement", "dribble", "shoot", "team", "years", "coaching", "frequency", "competition"], order

# Answers are indexes, weakest = 0. "true" is the level an experienced player who has watched them play twice would give:
# a hypothesis for the test, not a measurement. Each player answers the way that kind of person tends to self-report.
players = [
  ("A. Ex junior club player, plays once a month, out of shape", 3.8,
   dict(placement=3, dribble=3, shoot=3, team=3, years=4, coaching=3, frequency=1, competition=0)),
  ("B. Outdoor 3x3 regular, self-taught, flashy dribbler, weak defence", 3.0,
   dict(placement=3, dribble=4, shoot=3, team=1, years=4, coaching=0, frequency=3, competition=1)),
  ("C. Office-run newcomer, weekly for 6 months, modest", 1.6,
   dict(placement=1, dribble=1, shoot=1, team=1, years=1, coaching=0, frequency=2, competition=0)),
  ("D. Tall ex-volleyball club player, 2 years of basketball, rebounds", 2.5,
   dict(placement=2, dribble=1, shoot=1, team=2, years=2, coaching=3, frequency=2, competition=0)),
  ("E. Point guard in a county amateur league, trains twice a week", 4.9,
   dict(placement=4, dribble=3, shoot=3, team=4, years=4, coaching=2, frequency=3, competition=2)),
  ("F. School team player 15 years ago, back monthly, says Beginner", 2.8,
   dict(placement=1, dribble=2, shoot=2, team=2, years=2, coaching=1, frequency=1, competition=0)),
  ("G. Spot-up shooter, weak handle, weekly office run", 3.0,
   dict(placement=2, dribble=1, shoot=3, team=1, years=4, coaching=0, frequency=2, competition=0)),
  ("H. Over-confident fan, a year of park games, knows the terms", 1.5,
   dict(placement=2, dribble=2, shoot=2, team=2, years=2, coaching=0, frequency=1, competition=0)),
  ("I. Former first-league pro, 45, weekly with old teammates", 5.3,
   dict(placement=3, dribble=3, shoot=4, team=4, years=4, coaching=3, frequency=2, competition=0)),
  ("J. Gheorgheni 3x3 regular, 3 times a week for 4 years, says Beginner", 3.3,
   dict(placement=1, dribble=2, shoot=2, team=2, years=3, coaching=0, frequency=3, competition=0)),
]

print(f"{'player':70} true  survey  diff  survey band")
within = 0
for name, true, ans in players:
    choice = {q["id"]: q["answers"][ans[q["id"]]]["id"] for q in qs}
    lvl = ls.score(qs, choice)
    within += abs(lvl - true) <= 0.3
    picked = ", ".join(f"{q['id']}={q['answers'][ans[q['id']]]['en']}" for q in qs)
    print(f"{name:70} {true:4.1f}  {lvl:5.1f}  {lvl-true:+4.1f}  {ls.band(lvl)[1]}")
    print(f"    {picked}")
print(f"\nwithin 0.3: {within} of {len(players)}")
