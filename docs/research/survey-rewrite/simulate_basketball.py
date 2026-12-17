"""COURTAL-185: the phase 1 basketball players (docs/research/phase1/simulate_basketball.py) and the panel's extra
players, through the rewritten basketball survey. Run from the repository root:
python docs/research/survey-rewrite/simulate_basketball.py .
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import sim

# Answer positions (1 = weakest) for shoot, dribble, defence and team. Centers skip dribbling. The free throw count
# of round 2 was dropped in round 3; its position stays in each line below and is ignored.
P = lambda pos, now, shoot, ft, dribble, defence, team, rec, yrs, hi: dict(
    position=pos, now=now, shoot=str(shoot), defence=str(defence), team=str(team),
    recency=rec, years=yrs, highest=hi, **({} if pos == "center" else {"dribble": str(dribble)}))

players = [
    # Phase 1 players, the same assumed levels (docs/research/phase1/personas-basketball.md). Free throw counts are
    # added for round 2, from each player's description.
    ("A. Ex junior club player, plays once a month, out of shape", 3.8, P("any", "runs", 4, 4, 4, 3, 4, "older", "over5", "junior")),
    ("B. Outdoor 3x3 regular, self-taught, flashy dribbler, weak defence", 3.0, P("guard", "events", 3, 3, 4, 2, 2, "now", "over5", "events")),
    ("C. Office-run newcomer, weekly for 6 months, modest", 1.6, P("any", "runs", 2, 2, 2, 2, 2, "now", "under1", "friends")),
    ("D. Tall ex-volleyball player, 2 years of basketball, rebounds", 2.5, P("center", "runs", 2, 2, 1, 3, 2, "now", "1to3", "friends")),
    ("E. Point guard in a county amateur league, trains twice a week", 4.9, P("guard", "county", 4, 4, 4, 4, 5, "now", "over5", "county")),
    ("F. School team player 15 years ago, back monthly, says beginner", 2.8, P("any", "runs", 2, 3, 2, 2, 3, "older", "1to3", "school")),
    ("G. Spot-up shooter, weak handle, weekly office run", 3.0, P("any", "runs", 4, 4, 2, 2, 3, "now", "over5", "friends")),
    ("H. Over-confident fan, a year of park games, knows the terms", 1.5, P("any", "runs", 3, 2, 3, 3, 4, "now", "1to3", "friends")),
    ("I. Former first-league pro, 45, weekly with old teammates", 5.3, P("any", "runs", 5, 5, 4, 4, 5, "now", "over5", "lnb")),
    ("J. 3x3 regular at a park, 3 times a week for 4 years, says beginner", 3.3, P("any", "runs", 2, 3, 2, 2, 2, "now", "3to5", "friends")),
]

# Players the panel added in round 1, with the level that reviewer gave. Answers are mapped from each reviewer's
# description of the player to the round 2 questions (research/survey-rewrite/basketball.md).
panel = [
    ("K1. Regular weekly run, self-taught, quiet (organiser)", 3.2, P("forward", "runs", 3, 3, 3, 3, 3, "now", "over5", "friends")),
    ("L1. Ex national junior, stopped 3+ years ago (former player)", 4.6, P("guard", "runs", 4, 4, 4, 4, 4, "older", "over5", "cn")),
    ("K2. Flashy 3x3 regular, weak defence (streetball)", 3.4, P("guard", "events", 4, 3, 5, 2, 3, "now", "over5", "events")),
    ("K3. Returning ex-junior who answers modestly (referee)", 4.2, P("forward", "runs", 3, 4, 3, 3, 3, "back", "over5", "junior")),
    ("L3. Open-event enthusiast, plays every streetball event (referee)", 2.6, P("guard", "events", 3, 2, 4, 3, 3, "now", "3to5", "events")),
]

if __name__ == "__main__":
    repo = sys.argv[1] if len(sys.argv) > 1 else "."
    print("Phase 1 players"); sim.run(repo, "basketball", players)
    print("\nPlayers the panel added"); sim.run(repo, "basketball", panel)
