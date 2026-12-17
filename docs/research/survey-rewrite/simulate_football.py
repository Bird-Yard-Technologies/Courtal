"""COURTAL-184: the phase 1 football players (docs/research/phase1/simulate_football.py) and the panel's extra players,
through the rewritten football survey. Run from the repository root:
python docs/research/survey-rewrite/simulate_football.py .
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import sim

P = lambda pos, now, ball, reading, fit, freq, rec, yrs, hi: dict(
    position=pos, now=now, ball=str(ball), reading=str(reading), fitness=str(fit), frequency=freq, recency=rec,
    years=yrs, highest=hi)

players = [
    # Phase 1 players, the same assumed levels (docs/research/phase1/personas-football.md).
    ("A. Ex-academy junior, 38, weekly 6v6 with friends, slower", 3.8, P("mid", "friends", 4, 4, 2, "weekly", "now", "over5", "youth")),
    ("B. Over-confident: monthly, says advanced, dribbles, rarely passes", 2.3, P("fwd", "friends", 4, 3, 3, "monthly", "never", "over5", "friends")),
    ("C. Modest: twice a week for 4 years, says beginner", 3.2, P("any", "friends", 2, 2, 2, "often", "now", "3to5", "friends")),
    ("D. Goalkeeper by choice: good in goal, weak feet, barely runs", 3.5, P("gk", "cups", 2, 4, 1, "weekly", "now", "over5", "school")),
    ("E. Company league and futsal regular, 30, twice a week", 4.3, P("mid", "league", 4, 4, 3, "often", "now", "over5", "amateur")),
    ("F. Ex-club handball player, fit, poor first touch, 6 months in", 1.8, P("any", "friends", 2, 2, 4, "weekly", "now", "under1", "friends")),
    ("G. Ex-Liga 4 player, 45, a few games a year, answers from his past", 2.8, P("def", "friends", 4, 5, 1, "rarely", "older", "over5", "county")),
    ("H. Newcomer in a mixed group, about a year, modest", 1.5, P("any", "friends", 2, 2, 2, "weekly", "now", "1to3", "friends")),
    ("I. 18, in a club's U19 squad, trains now", 5.0, P("fwd", "county", 5, 4, 4, "often", "now", "over5", "youth")),
    ("J. Typical weekly regular, 5 years in the same group", 2.8, P("any", "friends", 3, 3, 2, "weekly", "now", "over5", "friends")),
]

if __name__ == "__main__":
    sim.run(sys.argv[1] if len(sys.argv) > 1 else ".", "football", players)
