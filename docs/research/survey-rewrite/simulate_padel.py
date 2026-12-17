"""COURTAL-183: the phase 1 padel players (docs/research/phase1/simulate_padel.py) and the panel's extra players,
through the rewritten padel survey. Run from the repository root: python docs/research/survey-rewrite/simulate_padel.py .
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import sim

P = lambda racket, now, glass, over, pair, freq, rec, yrs, hi, side="unsure": dict(
    racket=racket, now=now, glass=str(glass), overhead=str(over), pair=str(pair), frequency=freq, recency=rec,
    years=yrs, highest=hi, side=side)

players = [
    # Phase 1 players, the same assumed levels (docs/research/phase1/personas-padel.md).
    ("A. Tennis club player 15 years, padel for 3 months", 2.3, P("club", "friends", 2, 4, 2, "weekly", "now", "under1", "friends")),
    ("B. Former tennis competitor, padel 2 years, tournaments", 3.8, P("club", "club", 4, 4, 4, "often", "now", "1to3", "club")),
    ("C. Came through an Americano 4 months ago, modest", 1.3, P("no", "friends", 2, 2, 2, "weekly", "now", "under1", "friends")),
    ("D. A year in, twice a week with friends, smashes everything", 2.0, P("no", "friends", 3, 5, 3, "often", "now", "1to3", "friends")),
    ("E. Left side, strong bandeja and vibora, weak on two walls", 3.3, P("fun", "open", 3, 4, 4, "weekly", "now", "1to3", "club", "left")),
    ("F. Right-side defender, great off the glass, rarely smashes", 3.0, P("no", "open", 4, 2, 3, "weekly", "now", "3to5", "club", "right")),
    ("G. 4 years in Spain at about 4.0, now a few times a year", 3.3, P("no", "open", 4, 4, 4, "rarely", "1to3", "3to5", "club")),
    ("H. Squash player, padel for 6 months, reads walls", 2.2, P("club", "friends", 3, 2, 2, "weekly", "now", "under1", "friends")),
    ("I. Club women's league, trains now, says intermediate", 3.5, P("no", "club", 3, 3, 3, "often", "now", "1to3", "club")),
    ("J. Regular at about 4.2, trains weekly, local tournaments", 4.2, P("fun", "club", 4, 4, 4, "often", "now", "3to5", "club")),
]

if __name__ == "__main__":
    sim.run(sys.argv[1] if len(sys.argv) > 1 else ".", "padel", players)
