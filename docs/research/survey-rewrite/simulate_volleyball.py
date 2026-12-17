"""COURTAL-186: the phase 1 volleyball players (docs/research/phase1/simulate_volleyball.py) and the panel's extra
players, through the rewritten volleyball survey. Run from the repository root:
python docs/research/survey-rewrite/simulate_volleyball.py .
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import sim

# Answer positions (1 = weakest) for serve, easy, hard, set, attack and court. Beach players have no role question.
P = lambda fmt, role, serve, easy, hard, set_, attack, court, rec, hi: dict(
    format=fmt, serve=str(serve), easy=str(easy), hard=str(hard), set=str(set_), attack=str(attack),
    court=str(court), recency=rec, highest=hi, **({} if fmt == "beach" else {"role": role}))

players = [
    # Phase 1 players, the same assumed levels (docs/research/phase1/simulate_volleyball.py).
    ("A. Newcomer from the big group, school volleyball only, says intermediate", 1.8, P("indoor", "everywhere", 2, 2, 2, 2, 2, 2, "never", "school")),
    ("B. Beginner-session regular, a year in, bumps everything", 2.0, P("indoor", "everywhere", 2, 2, 2, 2, 2, 2, "now", "friends")),
    ("C. Medium group regular, overhand serve, passes to the setter", 3.0, P("indoor", "everywhere", 3, 3, 2, 3, 3, 2, "now", "friends")),
    ("D. Advanced group, junior club player as a teen, now weekly with friends", 4.3, P("indoor", "outside", 4, 4, 3, 3, 4, 4, "now", "junior")),
    ("E. Big hitter, poor passer, calls himself advanced", 2.8, P("indoor", "outside", 4, 2, 2, 2, 4, 2, "now", "amateur")),
    ("F. Setter in an amateur league, average passer, rarely attacks", 4.0, P("indoor", "setter", 3, 3, 3, 5, 2, 4, "now", "amateur")),
    ("G. Libero type: excellent passer, never attacks", 3.8, P("indoor", "libero", 3, 4, 4, 2, 1, 4, "now", "amateur")),
    ("H. Beach player trying indoor: strong platform, little hand setting", 3.0, P("indoor", "everywhere", 4, 4, 3, 2, 3, 2, "now", "amateur")),
    ("I. Ex-federation junior, plays a few times a year now", 4.6, P("indoor", "outside", 4, 4, 4, 3, 4, 4, "older", "junior")),
    ("J. Modest: twice a week for 3 years, says beginner", 3.0, P("indoor", "everywhere", 3, 3, 2, 2, 2, 2, "now", "friends")),
]

if __name__ == "__main__":
    sim.run(sys.argv[1] if len(sys.argv) > 1 else ".", "volleyball", players)
