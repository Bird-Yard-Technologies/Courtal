"""COURTAL-185: the phase 1 basketball players (docs/research/phase1/simulate_basketball.py) and the panel's extra
players, through the rewritten basketball survey. Run from the repository root:
python docs/research/survey-rewrite/simulate_basketball.py .
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import sim

# Answer positions (1 = weakest) for shoot, dribble, defence and team.
P = lambda pos, now, shoot, dribble, defence, team, rec, yrs, hi: dict(
    position=pos, now=now, shoot=str(shoot), dribble=str(dribble), defence=str(defence), team=str(team),
    recency=rec, years=yrs, highest=hi)

players = [
    # Phase 1 players, the same assumed levels (docs/research/phase1/personas-basketball.md).
    ("A. Ex junior club player, plays once a month, out of shape", 3.8, P("any", "friends", 4, 4, 3, 4, "older", "over5", "junior")),
    ("B. Outdoor 3x3 regular, self-taught, flashy dribbler, weak defence", 3.0, P("guard", "pickup", 3, 4, 2, 2, "now", "over5", "amateur")),
    ("C. Office-run newcomer, weekly for 6 months, modest", 1.6, P("any", "friends", 2, 2, 2, 2, "now", "under1", "friends")),
    ("D. Tall ex-volleyball player, 2 years of basketball, rebounds", 2.5, P("center", "friends", 2, 1, 3, 2, "now", "1to3", "friends")),
    ("E. Point guard in a county amateur league, trains twice a week", 4.9, P("guard", "county", 4, 4, 4, 5, "now", "over5", "junior")),
    ("F. School team player 15 years ago, back monthly, says beginner", 2.8, P("any", "friends", 2, 2, 2, 3, "older", "1to3", "school")),
    ("G. Spot-up shooter, weak handle, weekly office run", 3.0, P("any", "friends", 4, 2, 2, 3, "now", "over5", "friends")),
    ("H. Over-confident fan, a year of park games, knows the terms", 1.5, P("any", "pickup", 3, 3, 3, 4, "now", "1to3", "friends")),
    ("I. Former first-league pro, 45, weekly with old teammates", 5.3, P("any", "friends", 5, 4, 4, 5, "now", "over5", "lnb")),
    ("J. 3x3 regular at a park, 3 times a week for 4 years, says beginner", 3.3, P("any", "pickup", 2, 2, 2, 2, "now", "3to5", "friends")),
]

if __name__ == "__main__":
    sim.run(sys.argv[1] if len(sys.argv) > 1 else ".", "basketball", players)
