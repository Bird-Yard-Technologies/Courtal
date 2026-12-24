"""COURTAL-182: the phase 1 tennis players (docs/research/phase1/simulate_tennis.py) and the panel's extra players,
through the rewritten tennis survey. Run from the repository root: python docs/research/survey-rewrite/simulate_tennis.py .
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import sim

S, D, B = "singles", "doubles", "both"
# rally has six answers since round 3 (research/survey-rewrite/tennis.md); the others keep their round 2 positions.
P = lambda fmt, now, rally, serve, ret, net, rec, yrs, hi, dbl=None: dict(
    format=fmt, now=now, rally=str(rally), serve=str(serve), net=str(net), recency=rec, years=yrs, highest=hi,
    **{"return": str(ret)}, **({"doubles": str(dbl)} if dbl else {}))

players = [
    # Phase 1 players, the same assumed levels (NTRP anchor in docs/research/phase1/personas-tennis.md).
    ("A. Former licensed junior, now monthly with friends", 4.6, P(B, "sets", 5, 4, 4, 4, "older", "over5", "junior", 3)),
    ("B. Padel player for 2 years, tennis for 6 months", 1.8, P(D, "sets", 2, 2, 2, 4, "now", "under1", "friends", 3)),
    ("C. Weekly hitter, never keeps score, says advanced", 2.5, P(S, "hit", 5, 3, 3, 3, "now", "3to5", "friends")),
    ("D. Modest: clinic and club doubles twice a week for 4 years", 3.3, P(D, "sets", 2, 3, 3, 2, "now", "3to5", "group", 3)),
    ("E. Doubles specialist, 55, serve and volley, weak rally", 3.4, P(D, "sets", 2, 4, 3, 5, "now", "over5", "amateur", 4)),
    ("F. Coached 10 years as a child, 15-year break, back 2 months", 2.6, P(S, "sets", 3, 3, 3, 2, "back", "over5", "junior")),
    ("G. Amateur weekend tournament regular, trains with a coach", 4.3, P(S, "league", 4, 4, 4, 4, "now", "over5", "amateur")),
    ("H. Adult beginner, 6 lessons", 0.8, P(S, "lessons", 2, 1, 1, 1, "now", "under1", "group")),
    ("I. Steady baseliner 3 times a week, never at the net", 3.8, P(S, "sets", 4, 3, 3, 3, "now", "over5", "group")),
    ("J. Former licensed senior, weekly now", 5.5, P(B, "league", 6, 5, 5, 5, "now", "over5", "senior", 4)),
]

# Players the panel added in round 1 (research/survey-rewrite/tennis.md), with the level that reviewer would give.
panel = [
    ("K1. Modest club doubles regular, 51, 7 years (coach)", 3.4, P(D, "sets", 2, 3, 3, 3, "now", "over5", "amateur", 3)),
    ("L1. Former 4.0 league captain, weekly on clay (coach)", 4.1, P(B, "league", 4, 4, 4, 5, "now", "over5", "amateur", 4)),
    ("K2. Former licensed senior, hits without score twice a month (former player)", 4.8, P(S, "hit", 5, 3, 4, 3, "older", "over5", "senior")),
    ("L2. Club kid licensed three seasons, back weekly for a year (former player)", 3.0, P(B, "sets", 3, 3, 3, 3, "back", "over5", "junior", 3)),
    ("X. Doubles tournament entrant, low draws, twice a week (doubles regular)", 3.0, P(D, "league", 3, 3, 2, 4, "now", "3to5", "amateur", 3)),
    ("Y. Seasonal club doubles player, answering in winter (doubles regular)", 3.1, P(D, "sets", 2, 3, 3, 3, "now", "over5", "amateur", 3)),
    ("K3. Over-confident league entrant (league captain)", 3.4, P(B, "league", 5, 4, 4, 4, "now", "3to5", "amateur", 4)),
    ("L3. Two years of group lessons, never a full set (league captain)", 2.4, P(D, "lessons", 2, 2, 2, 2, "now", "1to3", "group", 2)),
    ("K4. First-year tournament entrant, lost both first rounds (organiser)", 1.9, P(S, "league", 2, 2, 2, 2, "now", "1to3", "amateur")),
    ("L4. Quiet former ranked junior, modest answers (organiser)", 4.8, P(S, "sets", 3, 3, 3, 3, "now", "over5", "ranked")),
]

if __name__ == "__main__":
    repo = sys.argv[1] if len(sys.argv) > 1 else "."
    print("Phase 1 players"); sim.run(repo, "tennis", players)
    print("\nPlayers the panel added"); sim.run(repo, "tennis", panel)
