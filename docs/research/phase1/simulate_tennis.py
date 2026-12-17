"""Run synthetic tennis players through Courtal's real survey scoring (docs/level-survey.py).

Usage: python simulate_tennis.py C:/BirdYard/Projects/Courtal/Courtal
Read only: the survey module runs its main() on import, so sys.argv points it at a temp folder first.
"""
import contextlib, importlib.util, io, os, sys, tempfile
sys.stdout.reconfigure(encoding="utf-8")
repo = sys.argv[1]
_t = tempfile.mkdtemp(); os.makedirs(os.path.join(_t, "docs")); sys.argv = ["level-survey.py", _t]  # main() writes into the temp folder, never the repo
spec = importlib.util.spec_from_file_location("ls", f"{repo}/docs/level-survey.py"); ls = importlib.util.module_from_spec(spec)
with contextlib.redirect_stdout(io.StringIO()):  # hide main()'s own report
    spec.loader.exec_module(ls)
qs = getattr(ls, "survey_v1", ls.survey)("tennis")  # version 1, as phase 1 ran it

# Answers are indexes, weakest = 0, per question id:
#   placement: new, beginner, intermediate, advanced, competitive
#   rally/serve/net: the five skill answers, weakest to strongest
#   years: never, under1, 1to3, 3to5, over5
#   coaching: no, past, now, years
#   frequency: yearly, monthly, weekly, often
#   competition: friends, friendly, amateur, federation, pro
# "true" is the level an experienced coach or club organiser would give after watching a match:
# a hypothesis for the test, not a measurement. Rough anchor used (our assumption, not an official conversion):
# NTRP 2.5 ~ 1.8 to 2.0, 3.0 ~ 2.5 to 2.8, 3.5 ~ 3.2 to 3.5, 4.0 ~ 3.9 to 4.2, 4.5 ~ 4.5 to 4.8, 5.0 ~ 5.2, 5.5+ ~ 5.8 and up.
players = [
  ("A. Ex-junior, licensed at a club as a teen, now plays monthly with friends", 4.6,
   dict(placement=3, rally=3, serve=3, net=2, years=4, coaching=3, frequency=1, competition=0)),
  ("B. Padel player for 2 years, tennis for 6 months, strong at the net", 1.8,
   dict(placement=2, rally=1, serve=1, net=3, years=1, coaching=0, frequency=2, competition=0)),
  ("C. Weekly hitter, rallies but never plays scored matches, says Advanced", 2.5,
   dict(placement=3, rally=3, serve=2, net=2, years=3, coaching=0, frequency=2, competition=0)),
  ("D. Modest: clinic and club doubles twice a week for 4 years, says Beginner", 3.3,
   dict(placement=1, rally=2, serve=2, net=2, years=3, coaching=2, frequency=3, competition=1)),
  ("E. Doubles specialist, 55, serve and volley, weak from the baseline (singles view)", 3.4,
   dict(placement=2, rally=1, serve=3, net=4, years=4, coaching=1, frequency=3, competition=1)),
  ("F. Coached for 10 years as a child, 15-year break, back 2 months ago", 2.6,
   dict(placement=2, rally=2, serve=2, net=1, years=4, coaching=3, frequency=2, competition=0)),
  ("G. Amateur weekend tournament regular, trains with a coach", 4.3,
   dict(placement=4, rally=3, serve=3, net=2, years=4, coaching=2, frequency=3, competition=2)),
  ("H. Adult beginner, 6 lessons so far, coach feeds the ball", 0.8,
   dict(placement=0, rally=1, serve=0, net=0, years=1, coaching=2, frequency=2, competition=0)),
  ("I. Steady baseliner 3 times a week, never comes to the net", 3.8,
   dict(placement=3, rally=3, serve=2, net=0, years=4, coaching=1, frequency=3, competition=0)),
  ("J. Former licensed senior in national club competitions, weekly now", 5.5,
   dict(placement=4, rally=4, serve=4, net=3, years=4, coaching=3, frequency=2, competition=3)),
]

print(f"{'player':76} true  survey  diff  band")
misses = 0
for name, true, ans in players:
    choice = {q["id"]: q["answers"][ans[q["id"]]]["id"] for q in qs}
    lvl = ls.score(qs, choice)
    flag = "  MISS" if abs(lvl - true) > 0.3 else ""
    misses += bool(flag)
    print(f"{name:76} {true:4.1f}  {lvl:5.1f}  {lvl-true:+4.1f}  {ls.band(lvl)[1]}{flag}")
    if flag:  # show each answer's value, to see which answers pulled the level away
        parts = []
        for q in qs:
            a = q["answers"][ans[q["id"]]]
            parts.append(f"{q['id']}={a['value']:.1f}" + (f"(cap {a['cap']:.1f})" if "cap" in a else ""))
        print("      " + ", ".join(parts))
print(f"\n{len(players)} players, {len(players)-misses} within 0.3, {misses} miss by more than 0.3")
