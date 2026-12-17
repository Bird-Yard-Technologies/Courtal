# Review of volleyball draft r2, Reviewer A (Radu, synthetic coach persona)

Opinion of a synthetic coach. Sources as in round 1 (panel file, levels research, Vlad's "about a band after ten years", Diana on sand, Urban Rec Victoria 10-year window).

## 1. Round 1 problems

- **No "not my role" answer in Q6 and Q7: fixed for setters, middles and hitters** (role relief). Setters skip Q7, middles skip Q6. Simulation F (setter) and L1 now close.
- **Beach bump setting scored as band 1: fixed.** Q6 option 3 and 4 now say "or bump accurately" and "put any pass where my partner wants it". Good.
- **Q8 too heavy and indoor-only wording: fixed.** Weight 1.25, words fit 2 a side. Digs moved to Q5, correct.
- **Counts in Q3: fixed.** "Eight or more", "nine or more".
- **Q10 coarse: mostly fixed.** School, university, cadet or junior, junior final and ranked beach are separate; A1 floor 5.5. Good.
- **Q9 limits: partly fixed.** 4.6, 4.4, 3.6, 3.0 are in a sensible order. But more than 3 years at 3.6 also lowers the floor of an ex-A2 or ex-A1 player to 3.6 (I asked 4.6 in round 1). The floor rarely binds, so the harm is small.
- **Ceiling: not fixed.** Skill values are clipped at 5.6 and Q10 is one question of weight 1, so the best possible average is about 5.7. Elite (6 to 7) is still unreachable, and the A1 floor is 5.5, below 6. The change log says Elite can now be reached; the numbers say no.
- **No brake on occasional over-confident players: not done.** The Cap column is empty in every question. The log says "the shape cannot make one answer cap another question". The scoring line of the draft itself says the level is at most the lowest cap, so an answer can cap the whole level. I read that as possible; if the engine really cannot, say so, but the simulation shows the cost (below).

## 2. New problems

- **Libero still sees the setting question** (Q6 shown after "defence or libero"). Libero K1 is 4.3 against 4.8 watched: they pick "I just send it up" (0.4) in a skill the role does not use. A libero sees 9 questions, so there is room: hide Q6 for the libero, or add "I rarely set, it is not my role" as a no-value answer.
- **Stretch makes errors larger at both ends.** Over-confident misses are now K3 +1.2, L4 +1.4, L5 +1.0; modest misses K2 -0.8, J -0.6, K5 -0.5. Nine added players give only 2 within 0.3, versus 8 of 10 for the phase 1 set: the phase 1 set was tuned, these are the real test.
- **K2 (quiet best passer, school team) at 3.2 against 4.0.** Q10 "school team" at 2.7 pulls down a player who passes like band 4. Q10 matters for floors and for recency, little as evidence of skill; weight 1 to 0.75 is my opinion.
- **"Ranked national beach tournaments" at 4.8 is too high.** Amateur and hobby categories at Sibiu Sands and Mons count in the Beach Volley România ranking (panel sources). I would put 4.2, floor 3.0. K4 at 4.2 shows the beach player is fine without it.
- **National junior final floor 3.6 is above L4's true 3.3** (second sand summer). I would accept 3.4 for a floor; format stays context only, so this is a trade off, low priority.
- **A1 value 7.0 in Q10** against the panel rule "7 is not reached from self-report". With weight 1 the effect is small, but set it to 6.5 so the answer table does not claim 7.
- **"A university team" 3.2 hides the national university championship** (panel: band 4 to 5, assumption). Fine at 3.2 for a faculty team; add the championship as a separate answer at 4.0 if room allows (answers are free, questions are not).

## 3. Romanian still wrong or weak

- Q8 option 4: "să acopăr" has no object. Use "să acopăr atacul înainte de lovire" ("acoperirea atacului" is the coach's term; the panel marks it a guess for the Romanian reviewer).
- Q3 option 2: "Cam jumătate până la șapte intră" reads oddly. Use "Între cinci și șapte din zece intră, de jos sau de sus, ușor".
- Q10: "Legitimație la un club, la cadeți sau juniori" and "Legitimație la seniori, în Divizia A2". Say "Am fost legitimat la un club, la cadeți sau juniori" and "Am fost legitimat la seniori, în Divizia A2"; people say "legitimat", not "legitimație la seniori".
- Q4: "minge ușoară peste fileu" is understood; in the gym we say "minge liberă" too (unverified, for the Romanian reviewer). Keep "ușoară" if Paul's plain-words rule wins.
- Q2: "alege asta" is fine and matches "alege-l pe cel" in Q3.
- Otherwise natural: "preiau" instead of "pasez" is right, "din săritură" correct, "ridic cu degetele" correct. No dashes, sentence case kept.

## 4. Remaining substantive problems, ranked

1. **Over-confident ex-players and occasional players are not braked.** K3 +1.2, L4 +1.4, L5 +1.0, all because their skill answers describe a past or other sport and no cap exists. Proposed level caps (opinion; the Cap column is free): Q5 "rarely keep it in play" cap 2.2, "keep it in play on our side" cap 3.2, "usually pass it to where it can be set" cap 4.8; Q9 never cap 3.4, more than 3 years cap 4.4, 1 to 3 years cap 4.8. The Q5 caps follow the passing-first rule (SCVC; Radu's own placement test) and stop the football hitter (L5 would land near 3.2 instead of 3.6, still high; add Q4 option 2 cap 3.0 and it lands near 3.0). Re-run the simulation before trusting the numbers.
2. **Elite unreachable.** A1 floor to 6.0 (panel table: A1 squad is band 6) and A2 stays at 4.2 floor; or let Q10 outweigh the clip for the two top answers.
3. **Libero scored in the setting question.** Hide Q6 for liberos or add a no-value answer.
4. **Modest players sit 0.5 to 0.8 low** (J, K2, K5). The "pick the lower one" line plus a stretch around 2.4 amplifies this. Consider lowering the weight of Q10 to 0.75, or keep the line and accept that modest players correct upward in play (the organiser can adjust). Judgement call, not a defect.
