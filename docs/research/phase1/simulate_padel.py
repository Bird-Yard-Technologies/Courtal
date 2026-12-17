"""Run synthetic padel players through Courtal's real survey scoring (docs/level-survey.py).

Usage: python simulate_padel.py C:/BirdYard/Projects/Courtal/Courtal
Adapted from ../simulate_volleyball.py. The repository is only read: level-survey.py runs its main() on import,
so sys.argv is pointed at a temp folder first and its output files land there, not in the repository.
"""
import importlib.util, os, sys, tempfile
sys.stdout.reconfigure(encoding="utf-8")
repo = sys.argv[1]
_t = tempfile.mkdtemp(); os.makedirs(os.path.join(_t, "docs")); sys.argv = ["level-survey.py", _t]
spec = importlib.util.spec_from_file_location("ls", f"{repo}/docs/level-survey.py"); ls = importlib.util.module_from_spec(spec); spec.loader.exec_module(ls)
qs = getattr(ls, "survey_v1", ls.survey)("padel")  # version 1, as phase 1 ran it
order = [q["id"] for q in qs]
assert order == ["placement", "volley", "walls", "overhead", "years", "coaching", "frequency", "competition"], order

# Answers are indexes, weakest = 0, in the order above:
#   placement: 0 just starting, 1 beginner, 2 intermediate, 3 advanced, 4 compete regularly
#   volley:    0 stay at the back .. 4 control the net with deep, fast volleys
#   walls:     0 hit before the wall, 1 off the back wall often late, 2 back wall ok / two walls hard,
#              3 read two walls under pressure, 4 attack off the walls
#   overhead:  0 let them go, 1 simple overhead, 2 controlled bandeja, 3 choose bandeja/vibora/smash, 4 smash out of court
#   years (padel OR another racket sport): 0 never, 1 <1, 2 1-3, 3 3-5, 4 >5
#   coaching:  0 no, 1 past, 2 train now, 3 years at a club or academy
#   frequency: 0 few times a year, 1 monthly, 2 weekly, 3 several times a week
#   competition: 0 friends only, 1 friendly tournaments, 2 amateur leagues, 3 federation, 4 pro
# "true" is the level an experienced padel player or coach would give after watching two matches, on the same
# 0 to 7 scale as Playtomic's: a hypothesis for the test, not a measurement.
players = [
  ("A. Tennis club player 15 years, padel for 3 months, answers from tennis", 2.3,
   dict(placement=2, volley=3, walls=1, overhead=4, years=4, coaching=3, frequency=2, competition=2)),
  ("B. Former tennis competitor, padel 2 years, Rankedin tournaments", 3.8,
   dict(placement=3, volley=3, walls=3, overhead=3, years=4, coaching=1, frequency=3, competition=1)),
  ("C. Came through an Americano 4 months ago, modest", 1.3,
   dict(placement=0, volley=1, walls=1, overhead=1, years=1, coaching=0, frequency=2, competition=0)),
  ("D. A year in, twice a week with friends, smashes everything, says Advanced", 2.0,
   dict(placement=3, volley=2, walls=2, overhead=4, years=2, coaching=0, frequency=3, competition=0)),
  ("E. Left-side player: strong bandeja and vibora, weak on two walls", 3.3,
   dict(placement=2, volley=3, walls=2, overhead=3, years=2, coaching=1, frequency=2, competition=1)),
  ("F. Right-side defender: great off the glass, rarely smashes, modest", 3.0,
   dict(placement=1, volley=2, walls=3, overhead=1, years=3, coaching=0, frequency=2, competition=1)),
  ("G. Played 4 years in Spain at about 4.0, now a few times a year in Cluj", 3.3,
   dict(placement=3, volley=3, walls=3, overhead=3, years=4, coaching=1, frequency=0, competition=1)),
  ("H. Squash player, padel for 6 months, reads walls by instinct", 2.2,
   dict(placement=1, volley=1, walls=3, overhead=1, years=4, coaching=1, frequency=2, competition=0)),
  ("I. Plays the club's women's league, trains now, says Intermediate", 3.5,
   dict(placement=2, volley=2, walls=2, overhead=2, years=2, coaching=2, frequency=3, competition=2)),
  ("J. Playtomic 4.2 regular, trains weekly, local tournaments", 4.2,
   dict(placement=3, volley=3, walls=3, overhead=3, years=3, coaching=2, frequency=3, competition=1)),
]

print(f"{'player':76} true  survey  diff  band")
for name, true, ans in players:
    choice = {q["id"]: q["answers"][ans[q["id"]]]["id"] for q in qs}
    lvl = ls.score(qs, choice)
    flag = "  MISS" if abs(lvl - true) > 0.3 + 1e-9 else ""
    print(f"{name:76} {true:4.1f}  {lvl:5.1f}  {lvl-true:+4.1f}  {ls.band(lvl)[1]}{flag}")
