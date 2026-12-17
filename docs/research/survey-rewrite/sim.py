"""Shared helper for the survey rewrite simulations (COURTAL-182 to COURTAL-186).

Loads docs/level-survey.py read-only (its main() writes into a temporary folder, never the repository), scores invented
players with the real survey and score(), and prints how far each lands from the level assumed for them. The assumed
levels are hypotheses for the test, not measurements.
"""
import contextlib, importlib.util, io, os, sys, tempfile

sys.stdout.reconfigure(encoding="utf-8")


def load(repo):
    t = tempfile.mkdtemp(); os.makedirs(os.path.join(t, "docs"))
    argv, sys.argv = sys.argv, ["level-survey.py", t]
    spec = importlib.util.spec_from_file_location("ls", os.path.join(repo, "docs", "level-survey.py"))
    ls = importlib.util.module_from_spec(spec)
    with contextlib.redirect_stdout(io.StringIO()):
        spec.loader.exec_module(ls)
    sys.argv = argv
    return ls


def run(repo, sport, players, ranges=((0, 3, "Beg"), (2, 5, "Int"), (4, 6, "Adv"), (6, 7, "Eli"))):
    """players: (label, assumed level, {question id: answer id}) with only the questions that player is shown."""
    ls = load(repo)
    qs = ls.survey(sport)
    within, worst = 0, 0.0
    print(f"{'player':70} true  survey  diff  ranges true / survey")
    for label, true, ans in players:
        lvl = ls.score(qs, ans)
        diff = lvl - true
        within += abs(diff) <= 0.3 + 1e-9
        worst = max(worst, abs(diff))
        r = lambda x: ",".join(n for lo, hi, n in ranges if lo <= x <= hi)
        flag = "" if abs(diff) <= 0.3 + 1e-9 else "  MISS"
        print(f"{label[:70]:70} {true:4.1f}  {lvl:5.1f}  {diff:+4.1f}  {r(true)} / {r(lvl)}{flag}")
    print(f"\n{len(players)} players, {within} within 0.3, largest miss {worst:.1f}")
    return within, worst
