"""COURTAL-186: the phase 1 volleyball players (docs/research/phase1/simulate_volleyball.py) and the panel's extra
players, through the rewritten volleyball survey. Run from the repository root:
python docs/research/survey-rewrite/simulate_volleyball.py .
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import sim

# Answer positions (1 = weakest) for serve, easy, hard, set, attack and court. Round 3 added a fourth step to the
# hard ball question, so a top answer (4) given in round 2 is written as 5 below. The role hides set for middles and
# attack for setters and liberos (round 2); beach players answer "everywhere".
SET_ROLES = {"everywhere", "outside", "opp", "setter"}
ATTACK_ROLES = {"everywhere", "outside", "opp", "middle"}
P = lambda fmt, role, serve, easy, hard, set_, attack, court, rec, hi: dict(
    format=fmt, role=role, serve=str(serve), easy=str(easy), hard=str(5 if hard == 4 else hard), court=str(court), recency=rec,
    highest=hi, **({"set": str(set_)} if role in SET_ROLES else {}),
    **({"attack": str(attack)} if role in ATTACK_ROLES else {}))

players = [
    # Phase 1 players, the same assumed levels (docs/research/phase1/simulate_volleyball.py).
    ("A. Newcomer from the big group, school volleyball only, says intermediate", 1.8, P("indoor", "everywhere", 2, 2, 2, 2, 2, 2, "never", "school")),
    ("B. Beginner-session regular, a year in, bumps everything", 2.0, P("indoor", "everywhere", 2, 2, 2, 2, 2, 2, "now", "course")),
    ("C. Medium group regular, overhand serve, passes to the setter", 3.0, P("indoor", "everywhere", 3, 3, 2, 3, 3, 2, "now", "course")),
    ("D. Advanced group, junior club player as a teen, now weekly with friends", 4.3, P("indoor", "outside", 4, 4, 3, 3, 4, 4, "now", "cadet")),
    ("E. Big hitter, poor passer, calls himself advanced", 2.8, P("indoor", "outside", 4, 2, 2, 2, 4, 2, "now", "amateur")),
    ("F. Setter in an amateur league, average passer, rarely attacks", 4.0, P("indoor", "setter", 3, 3, 3, 5, 2, 4, "now", "amateur")),
    ("G. Libero type: excellent passer, never attacks", 3.8, P("indoor", "libero", 3, 4, 4, 2, 1, 4, "now", "amateur")),
    ("H. Beach player trying indoor: strong platform, little hand setting", 3.0, P("indoor", "everywhere", 4, 4, 3, 2, 3, 2, "now", "amateur")),
    ("I. Ex-federation junior, plays a few times a year now", 4.6, P("indoor", "outside", 4, 4, 4, 3, 4, 4, "older", "juniorfinal")),
    ("J. Modest: twice a week for 3 years, says beginner", 3.0, P("indoor", "everywhere", 3, 3, 2, 2, 2, 2, "now", "course")),
]

# Players the panel added in round 1, with the level that reviewer gave (answers from their reviews, moved to the
# round 2 questions).
panel = [
    ("K1. Libero who picks the best defence (coach)", 4.8, P("indoor", "libero", 3, 4, 4, 2, 1, 5, "now", "cadet")),
    ("L1. Ex-A2 outside hitter, ten years off, weekly again (coach)", 5.0, P("indoor", "outside", 4, 4, 4, 4, 5, 5, "back", "a2")),
    ("K2. Quiet regular, best passer in the room, school team (organiser)", 4.0, P("indoor", "everywhere", 3, 3, 3, 3, 2, 3, "now", "school")),
    ("L2. Footballer, 8 months, big hitter, poor passer (organiser)", 2.3, P("indoor", "outside", 4, 3, 2, 2, 3, 3, "now", "friends")),
    ("K3. Ex-junior answering as at 17, two or three times a year (former player)", 3.2, P("indoor", "outside", 4, 4, 3, 4, 4, 4, "older", "cadet")),
    ("K4. Beach only, three summers, amateur draws (beach)", 4.1, P("beach", "everywhere", 4, 4, 3, 4, 4, 3, "now", "beachranked")),
    ("L4. Former junior finalist, second sand summer (beach)", 3.3, P("beach", "everywhere", 5, 4, 3, 3, 5, 4, "new", "juniorfinal")),
    ("K5. Weekly medium group, adult course (adult learner)", 2.9, P("indoor", "everywhere", 2, 3, 2, 3, 2, 2, "now", "course")),
    ("L5. Footballer, two beach summers, hits hard, passes badly (adult learner)", 2.6, P("beach", "everywhere", 4, 3, 3, 2, 4, 3, "new", "amateur")),
]

if __name__ == "__main__":
    repo = sys.argv[1] if len(sys.argv) > 1 else "."
    print("Phase 1 players"); sim.run(repo, "volleyball", players)
    print("\nPlayers the panel added"); sim.run(repo, "volleyball", panel)
