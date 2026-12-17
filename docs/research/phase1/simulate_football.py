"""Run synthetic small-sided football players (5v5 to 7v7 pickup) through Courtal's real survey scoring (docs/level-survey.py).

Usage: python simulate_football.py C:/BirdYard/Projects/Courtal/Courtal
Reads the repository only. level-survey.py runs its main() on import, so sys.argv points it at a temp folder first.
"""
import contextlib, importlib.util, io, os, sys, tempfile
sys.stdout.reconfigure(encoding="utf-8")
repo = sys.argv[1]
_t = tempfile.mkdtemp(); os.makedirs(os.path.join(_t, "docs")); sys.argv = ["level-survey.py", _t]  # main() writes into the temp folder, never the repo
spec = importlib.util.spec_from_file_location("ls", f"{repo}/docs/level-survey.py"); ls = importlib.util.module_from_spec(spec)
with contextlib.redirect_stdout(io.StringIO()):  # hide main()'s own worked examples
    spec.loader.exec_module(ls)
qs = getattr(ls, "survey_v1", ls.survey)("football")  # version 1, as phase 1 ran it
assert [q["id"] for q in qs] == ["placement", "ball", "reading", "fitness", "years", "coaching", "frequency", "competition"]

# Answers are indexes, weakest = 0.
# placement: new, beginner, intermediate, advanced, competitive
# ball / reading / fitness: the five skill answers, weakest first
# years: never, <1, 1-3, 3-5, >5 | coaching: no, past, now, years at a club | frequency: yearly, monthly, weekly, often
# competition: friends, friendly tournaments, amateur leagues, federation, pro
# "true" is the level an experienced organiser of a weekly 6v6 group would give after watching two games:
# a hypothesis for the test, not a measurement.
players = [
  ("A. Ex-academy junior, now 38, weekly 6v6 with the same friends, slower", 3.8,
   dict(placement=3, ball=3, reading=3, fitness=1, years=4, coaching=3, frequency=2, competition=0)),
  ("B. Over-confident: plays once a month, says Advanced, dribbles, rarely passes", 2.3,
   dict(placement=3, ball=4, reading=3, fitness=3, years=4, coaching=0, frequency=1, competition=0)),
  ("C. Modest: twice a week for 4 years, says Beginner", 3.2,
   dict(placement=1, ball=2, reading=2, fitness=2, years=3, coaching=0, frequency=3, competition=0)),
  ("D. Goalkeeper by choice: good in goal, weak feet, barely runs", 3.5,
   dict(placement=2, ball=1, reading=3, fitness=1, years=4, coaching=1, frequency=2, competition=1)),
  ("E. Company-league and futsal regular, 30, plays twice a week", 4.3,
   dict(placement=3, ball=3, reading=3, fitness=3, years=4, coaching=1, frequency=3, competition=2)),
  ("F. From another sport: ex-club handball player, fit, poor first touch, 6 months in", 1.8,
   dict(placement=1, ball=1, reading=1, fitness=3, years=1, coaching=3, frequency=2, competition=0)),
  ("G. Out of practice: ex-Liga 4 player, 45, a few games a year, answers from his past", 2.8,
   dict(placement=3, ball=3, reading=4, fitness=1, years=4, coaching=3, frequency=0, competition=3)),
  ("H. Newcomer in a mixed group, about a year, modest", 1.5,
   dict(placement=1, ball=1, reading=1, fitness=1, years=2, coaching=0, frequency=2, competition=0)),
  ("I. 18-year-old in a club's U19 squad, trains now", 5.0,
   dict(placement=4, ball=4, reading=3, fitness=4, years=4, coaching=3, frequency=3, competition=3)),
  ("J. Typical weekly regular, 5 years in the same group", 2.8,
   dict(placement=2, ball=2, reading=2, fitness=2, years=4, coaching=0, frequency=2, competition=0)),
]
print(f"{'player':84} true  survey  diff  band")
misses = 0
for name, true, ans in players:
    choice = {q["id"]: q["answers"][ans[q["id"]]]["id"] for q in qs}
    lvl = ls.score(qs, choice)
    flag = "  MISS" if abs(lvl - true) > 0.3 + 1e-9 else ""
    misses += bool(flag)
    print(f"{name:84} {true:4.1f}  {lvl:5.1f}  {lvl-true:+4.1f}  {ls.band(lvl)[1]}{flag}")
print(f"\n{len(players)} players, {len(players) - misses} within 0.3, {misses} miss by more than 0.3")
