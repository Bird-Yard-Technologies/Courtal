"""Run synthetic volleyball players through Courtal's real survey scoring (docs/level-survey.py)."""
import importlib.util, json, sys
sys.stdout.reconfigure(encoding="utf-8")
repo = sys.argv[1]
import os, tempfile
_t = tempfile.mkdtemp(); os.makedirs(os.path.join(_t, "docs")); sys.argv = ["level-survey.py", _t]  # the module runs main on import: let it write into a temp folder
spec = importlib.util.spec_from_file_location("ls", f"{repo}/docs/level-survey.py"); ls = importlib.util.module_from_spec(spec); spec.loader.exec_module(ls)
qs = getattr(ls, "survey_v1", ls.survey)("volleyball")  # version 1, as phase 1 ran it
order = [q["id"] for q in qs]

# Answers are indexes, weakest = 0. "true" is the level an experienced organiser would give after watching two games:
# a hypothesis for the test, not a measurement.
players = [
  ("A. Newcomer from the big group, school volleyball only, says Intermediate", 1.8,
   dict(placement=2, serve=1, receive=1, attack=1, years=4, coaching=0, frequency=1, competition=0)),
  ("B. Beginner-session regular, a year in, bumps everything", 2.0,
   dict(placement=1, serve=1, receive=1, attack=1, years=1, coaching=0, frequency=2, competition=0)),
  ("C. Medium group regular, overhand serve, passes to the setter", 3.0,
   dict(placement=2, serve=2, receive=2, attack=2, years=3, coaching=0, frequency=2, competition=0)),
  ("D. Advanced group, junior club player as a teen, now weekly with friends", 4.3,
   dict(placement=3, serve=3, receive=3, attack=3, years=4, coaching=3, frequency=2, competition=0)),
  ("E. Big hitter, poor passer, calls himself Advanced", 2.8,
   dict(placement=3, serve=3, receive=1, attack=3, years=2, coaching=0, frequency=2, competition=1)),
  ("F. Setter in an amateur league, average passer, rarely attacks", 4.0,
   dict(placement=3, serve=2, receive=2, attack=4, years=4, coaching=1, frequency=3, competition=2)),
  ("G. Libero type: excellent passer, never attacks", 3.8,
   dict(placement=2, serve=2, receive=4, attack=1, years=4, coaching=1, frequency=2, competition=1)),
  ("H. Beach player trying indoor: strong platform, little hand setting", 3.0,
   dict(placement=3, serve=3, receive=3, attack=2, years=3, coaching=0, frequency=3, competition=1)),
  ("I. Ex-federation junior, plays a few times a year now", 4.6,
   dict(placement=3, serve=3, receive=3, attack=3, years=4, coaching=3, frequency=0, competition=3)),
  ("J. Modest: twice a week for 3 years, says Beginner", 3.0,
   dict(placement=1, serve=2, receive=2, attack=2, years=3, coaching=0, frequency=3, competition=0)),
]
print(f"{'player':78} true  survey  diff  band")
for name, true, ans in players:
    choice = {q["id"]: q["answers"][ans[q["id"]]]["id"] for q in qs}
    lvl = ls.score(qs, choice)
    print(f"{name:78} {true:4.1f}  {lvl:5.1f}  {lvl-true:+4.1f}  {ls.band(lvl)}")
