"""COURTAL-183: the phase 1 padel players (docs/research/phase1/simulate_padel.py) and the panel's extra players,
through the rewritten padel survey. Run from the repository root: python docs/research/survey-rewrite/simulate_padel.py .
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import sim

# Answer positions (1 = weakest). Round 2: frequency gave way to a volley question; glass and overhead have six
# answers. The phase 1 players' round 1 positions were moved to the nearest new answer (research/survey-rewrite/padel.md).
P = lambda racket, now, glass, over, volley, pair, rec, yrs, hi, side="unsure": dict(
    racket=racket, now=now, glass=str(glass), overhead=str(over), volley=str(volley), pair=str(pair), recency=rec,
    years=yrs, highest=hi, side=side)

players = [
    # Phase 1 players, the same assumed levels (docs/research/phase1/personas-padel.md).
    ("A. Tennis club player 15 years, padel for 3 months", 2.3, P("club", "friends", 2, 2, 2, 2, "now", "under1", "friends")),
    ("B. Former tennis competitor, padel 2 years, tournaments", 3.8, P("club", "club", 4, 5, 3, 4, "now", "1to3", "club")),
    ("C. Came through an Americano 4 months ago, modest", 1.3, P("no", "friends", 2, 2, 2, 2, "now", "under1", "friends")),
    ("D. A year in, twice a week with friends, smashes everything", 2.0, P("no", "friends", 3, 6, 2, 3, "now", "1to3", "friends")),
    ("E. Left side, strong bandeja and vibora, weak on two walls", 3.3, P("fun", "open", 4, 5, 3, 4, "now", "1to3", "club", "left")),
    ("F. Right-side defender, great off the glass, rarely smashes", 3.0, P("no", "open", 4, 3, 3, 3, "now", "3to5", "club", "right")),
    ("G. 4 years in Spain at about 4.0, now a few times a year", 3.3, P("no", "open", 5, 5, 4, 4, "1to3", "3to5", "club")),
    ("H. Squash player, padel for 6 months, reads walls", 2.2, P("club", "friends", 3, 2, 2, 2, "now", "under1", "friends")),
    ("I. Club women's league, trains now, says intermediate", 3.5, P("no", "club", 4, 4, 3, 3, "now", "1to3", "club")),
    ("J. Regular at about 4.2, trains weekly, local tournaments", 4.2, P("fun", "club", 5, 5, 4, 4, "now", "3to5", "club")),
]

# Players the panel added in round 1, with the level that reviewer would give after a match.
panel = [
    ("K1. Ex-footballer, 8 months, over-confident (coach)", 2.6, P("no", "open", 4, 5, 2, 3, "now", "under1", "open", "left")),
    ("L1. Women's national circuit 4 years, modest (coach)", 4.4, P("no", "national", 4, 5, 4, 4, "now", "over5", "national", "left")),
    ("K2. Open matches weekly for 18 months, proud smash (organiser)", 2.5, P("no", "open", 3, 4, 2, 3, "now", "1to3", "open")),
    ("L2. Four years at 3.5, 18-month break, back 2 months (organiser)", 3.2, P("no", "friends", 4, 5, 3, 4, "back", "3to5", "club", "left")),
    ("K3. Lowest national category at two stops, 3 years (tournament player)", 3.5, P("no", "national", 4, 5, 3, 4, "now", "3to5", "national")),
    ("L3. Six years with the same friends, says his smash wins (tournament player)", 2.5, P("fun", "friends", 4, 6, 2, 3, "now", "over5", "friends")),
    ("K4. Tennis convert, 5 months, open matches twice a week (recreational)", 2.4, P("club", "open", 4, 4, 2, 3, "now", "under1", "open", "right")),
    ("L4. League second division, 3 years, trains with a coach (recreational)", 3.9, P("no", "club", 4, 5, 3, 4, "now", "3to5", "club", "left")),
    ("K5. Tennis 20 years, padel 14 months, one club tournament (convert coach)", 3.0, P("club", "club", 4, 6, 3, 4, "now", "1to3", "club")),
    ("L5. Two years, weekly class and a Sunday four, great defender (convert coach)", 2.8, P("no", "friends", 4, 3, 3, 3, "now", "1to3", "open", "left")),
]

if __name__ == "__main__":
    repo = sys.argv[1] if len(sys.argv) > 1 else "."
    print("Phase 1 players"); sim.run(repo, "padel", players)
    print("\nPlayers the panel added"); sim.run(repo, "padel", panel)
