"""COURTAL-182: the phase 1 tennis players (docs/research/phase1/simulate_tennis.py) and the panel's extra players,
through the rewritten tennis survey. Run from the repository root: python docs/research/survey-rewrite/simulate_tennis.py .
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import sim

S, D, B = "singles", "doubles", "both"
P = lambda fmt, now, rally, serve, net, freq, rec, yrs, hi, dbl=None: dict(
    format=fmt, now=now, rally=str(rally), serve=str(serve), net=str(net), frequency=freq, recency=rec, years=yrs,
    highest=hi, **({"doubles": str(dbl)} if dbl else {}))

players = [
    # Phase 1 players, the same assumed levels (NTRP anchor in docs/research/phase1/personas-tennis.md).
    ("A. Former licensed junior, now monthly with friends", 4.6, P(B, "sets", 4, 4, 4, "monthly", "older", "over5", "junior", 3)),
    ("B. Padel player for 2 years, tennis for 6 months", 1.8, P(D, "sets", 2, 2, 4, "weekly", "now", "under1", "friends", 3)),
    ("C. Weekly hitter, never keeps score, says advanced", 2.5, P(S, "hit", 4, 3, 3, "weekly", "now", "3to5", "friends")),
    ("D. Modest: clinic and club doubles twice a week for 4 years", 3.3, P(D, "sets", 2, 3, 2, "often", "now", "3to5", "group", 3)),
    ("E. Doubles specialist, 55, serve and volley, weak rally", 3.4, P(D, "sets", 2, 4, 5, "often", "now", "over5", "amateur", 4)),
    ("F. Coached 10 years as a child, 15-year break, back 2 months", 2.6, P(S, "sets", 3, 3, 2, "weekly", "back", "over5", "junior")),
    ("G. Amateur weekend tournament regular, trains with a coach", 4.3, P(S, "league", 4, 4, 4, "often", "now", "over5", "amateur")),
    ("H. Adult beginner, 6 lessons", 0.8, P(S, "lessons", 2, 1, 1, "weekly", "now", "under1", "group")),
    ("I. Steady baseliner 3 times a week, never at the net", 3.8, P(S, "sets", 4, 3, 3, "often", "now", "over5", "group")),
    ("J. Former licensed senior, weekly now", 5.5, P(B, "league", 5, 5, 4, "weekly", "now", "over5", "senior", 4)),
]

if __name__ == "__main__":
    sim.run(sys.argv[1] if len(sys.argv) > 1 else ".", "tennis", players)
