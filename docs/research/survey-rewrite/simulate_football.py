"""COURTAL-184: the phase 1 football players (docs/research/phase1/simulate_football.py) and the panel's extra players,
through the rewritten football survey. Run from the repository root:
python docs/research/survey-rewrite/simulate_football.py .
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import sim

# Answer positions (1 = weakest) for ball, reading and fitness; ids for the rest.
# Keepers do not see the fitness question (round 2), so their fitness answer is dropped.
P = lambda pos, now, ball, reading, fit, freq, rec, yrs, hi: dict(
    position=pos, now=now, ball=str(ball), reading=str(reading), frequency=freq, recency=rec, years=yrs, highest=hi,
    **({} if pos == "gk" else {"fitness": str(fit)}))

players = [
    # Phase 1 players, the same assumed levels (docs/research/phase1/personas-football.md).
    ("A. Ex-academy junior, 38, weekly 6v6 with friends, slower", 3.8, P("mid", "friends", 4, 4, 2, "weekly", "now", "over5", "nationaljunior")),
    ("B. Over-confident: monthly, says advanced, dribbles, rarely passes", 2.3, P("fwd", "friends", 4, 3, 3, "monthly", "never", "over5", "friends")),
    ("C. Modest: twice a week for 4 years, says beginner", 3.2, P("any", "friends", 2, 2, 2, "often", "now", "3to5", "friends")),
    ("D. Goalkeeper by choice: good in goal, weak feet, barely runs", 3.5, P("gk", "cups", 3, 5, 1, "weekly", "now", "over5", "school")),
    ("E. Company league and futsal regular, 30, twice a week", 4.3, P("mid", "league", 4, 5, 3, "often", "now", "over5", "amateur")),
    ("F. Ex-club handball player, fit, poor first touch, 6 months in", 1.8, P("any", "friends", 2, 2, 4, "weekly", "now", "under1", "friends")),
    ("G. Ex-Liga 4 player, 45, a few games a year, answers from his past", 2.8, P("def", "friends", 4, 6, 1, "rarely", "older", "over5", "liga4")),
    ("H. Newcomer in a mixed group, about a year, modest", 1.5, P("any", "friends", 2, 2, 2, "weekly", "now", "1to3", "friends")),
    ("I. 18, in a club's U19 squad, trains now", 5.0, P("fwd", "liga4", 5, 4, 4, "often", "now", "over5", "nationaljunior")),
    ("J. Typical weekly regular, 5 years in the same group", 2.8, P("any", "friends", 3, 3, 2, "weekly", "now", "over5", "friends")),
]

# Players the panel added in round 1, with the level that reviewer would give after a game.
panel = [
    ("K1. Liga 5 village side and weekly 6v6 (coach)", 4.8, P("mid", "liga5", 4, 4, 4, "often", "now", "over5", "liga5")),
    ("L1. Never registered, futsal league, quiet holding midfielder (coach)", 4.2, P("mid", "league", 3, 5, 3, "often", "now", "over5", "amateur")),
    ("K2. Pickup regular back after a break, old county league career (organiser)", 4.0, P("fwd", "friends", 4, 3, 3, "weekly", "back", "over5", "liga5")),
    ("L2. Strong federation minifootball regular (organiser)", 5.0, P("mid", "federation", 4, 5, 4, "often", "now", "over5", "federation")),
    ("K3. Federation minifootball regular, never licensed (former player)", 4.8, P("mid", "federation", 4, 5, 4, "often", "now", "over5", "federation")),
    ("L3. Club youth keeper, now in goal in three groups (former player)", 3.8, P("gk", "friends", 3, 5, 2, "often", "now", "over5", "youth")),
    ("K4. Federation minifootball, Romanian Cup qualifiers (company cup regular)", 5.0, P("mid", "federation", 4, 5, 4, "often", "now", "over5", "federation")),
    ("L4. Ex Liga 4 and 5, stopped at 25, weekly 6v6 now (company cup regular)", 4.4, P("mid", "friends", 4, 5, 3, "weekly", "back", "over5", "liga4")),
    ("K5. Ex-Liga 5 keeper, keeper in a league team twice a week (goalkeeper)", 5.0, P("gk", "league", 4, 5, 2, "often", "now", "over5", "liga5")),
    ("L5. Rotation keeper in a weekly 6v6 (goalkeeper)", 1.8, P("gk", "friends", 2, 2, 2, "weekly", "now", "1to3", "friends")),
]

if __name__ == "__main__":
    repo = sys.argv[1] if len(sys.argv) > 1 else "."
    print("Phase 1 players"); sim.run(repo, "football", players)
    print("\nPlayers the panel added"); sim.run(repo, "football", panel)
