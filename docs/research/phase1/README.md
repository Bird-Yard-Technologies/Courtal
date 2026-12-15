# Phase 1 research (15 December 2026)

Personas for every sport, a gap list against Playtomic and similar apps, and the stories that came out of them. The stories approved from it are in `docs/backlog/05-groups-safety-survey-profile.md` (epics E13 to E20); the answers to the questions it raised are decision D29.

**How far to trust it.** One volleyball organiser was interviewed (4 December 2026). Everything else is desk research, with low to medium confidence; the persona files say which. The levels given to the invented players in the simulations are assumptions, so a miss shows where the survey is weak, not its exact size. Reddit and Facebook groups could not be read.

| File | What it holds |
|---|---|
| `proposed-stories.md` | Every proposed story (including the later ones), the 25 questions answered in D29, the cross-sport findings and the reviewer's notes |
| `persona-volleyball.md`, `research-volleyball-organising.md`, `research-volleyball-levels.md` | The volleyball organiser persona from the interview, and the research on how volleyball is organised and rated |
| `personas-tennis.md`, `personas-padel.md`, `personas-football.md`, `personas-basketball.md` | Each sport's personas, sources, simulation and Organise findings |
| `gaps-playtomic.md` | 26 gaps against Playtomic and similar apps, with sources |
| `stories-d12.md` | The stories for the volleyball organiser's features (D12), as first written |
| `simulate_*.py`, `simulate_*.out.txt`, `whatif_padel.py` | The survey simulations and their output |

**Running a simulation.** From the repository root: `python docs/research/phase1/simulate_tennis.py .` (or another sport). The scripts import `docs/level-survey.py`, whose import step regenerates its output; they point that output at a temporary folder so the repository is not changed. Run them again after the survey questions change.
