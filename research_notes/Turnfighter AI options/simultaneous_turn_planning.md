# AI for simultaneous-move, plan-then-resolve turn games (for Turnfighter 6DoF)

Scope note: research done 2026-11-28. Web sources plus the local Scramble decompile at
`../scramble_re/decomp` (cited as file:line; read this session). Two papers
(Goodman & Lucas 2020; Tak, Lanctot & Winands 2014) were read as full text extracted from their PDFs.
Nothing here has been tried in Turnfighter; the costs given for Turnfighter are estimates.

## 1. How shipped simultaneous-turn games do AI (Frozen Synapse, Laser Squad Nemesis, Scramble, others)

### Takeaway
The only shipped game whose AI internals could be read is Scramble, and it was read directly from its code. Its AI:
- predicts opponents by repeating their last controls at Easy/Medium;
- at Hard, runs its own planner for the opponent (a "level-1" best response);
- at VeryHard, cheats by reading the player's committed inputs;
- refines its moves by blending and extrapolating its top 3 candidates.

No public material on the Frozen Synapse or Laser Squad Nemesis planning algorithms was found; only their infrastructure and marketing descriptions are public.

### Cited Findings
**Scramble: Battle of Britain (decompiled C#, local):**
- Easy/Medium enemy prediction: `PredictEnemyMoves` simulates each enemy aircraft with `aircraft.PrevControlInputs` (last turn's inputs), repeated for `_maxPredictionDepth` turns and chained from the end state. This is "repeat last controls" over several turns. — `scramble_re/decomp/ScrambleGame/AIManager.cs:851-860`; default `_maxPredictionDepth = 3` at `ScrambleGame.AISystem/AISettings.cs`
- Hard: before planning its own planes, the AI runs the full bot planner on each enemy aircraft: `DecideAircraftStrategy`, then the move-set search plus refinement. The results go into a separate `_advancedEnemyMoveIndex`. Hard bots score their moves against those predictions: `GetMoveDataForOtherAircraft` returns `GetAdvancedEnemyMove` when difficulty == Hard. Bombers and drones are excluded. — `AIManager.cs:588-612, 818-849, 883-901`
- VeryHard: `CanCheat` is true only for VeryHard. `AICheaterThread` runs after the player commits. It re-predicts every plane with its actual `ControlInputCommands` (the player's committed orders) and replans with `stepsToPredict = 1`. — `AIManager.cs:447-454, 697-726, 992`
- Refinement: after each search pass, the AI takes the top 3 moves and adds new candidates for the next pass:
  - the mean of the three inputs;
  - for each pair, the midpoint plus two extrapolations `v1 + 1.5·(v2−v1)` and `v2 − 1.5·(v2−v1)`;
  - the best children's follow-on inputs reused for turns 2 and 3.
  The number of passes is `_refinementCount` (3 per personality); Easy bots get 1 (`_refinementLevelsForEasyBots`). — `AIManager.cs:73-130, 175-182, 427-431`; `AIPlayerPersonality.cs`; `AISettings.cs`
- Lookahead: the search is a 3-turn tree (primary, secondary and tertiary inputs). Moves are ranked by `GetDeepHeuristicScore(0, _maxPredictionDepth)`. Heuristics such as HasAShot discount later generations: `1 − generation/_maxPredictionDepth`. — `AIManager.cs:89, 766, 1009-1019`; `ScrambleGame.AISystem/HeursiticHasAShot.cs:33`
- "ShowTruth" is a per-aircraft and global option. When it is on, the player's projected flight path for that enemy uses the enemy's real `ControlInputCommands` instead of `PrevControlInputs`. In effect the AI reveals its committed plan to the player, a handicap or aid. ShowTruth bots are planned first, in the pre-planning phase, so their plans exist before the player plans. — `ScrambleGame/FlightPath.cs:421-428`; `AIManager.cs:316-320, 624-640`

**Frozen Synapse (Mode 7):**
- The AI, "Charon", runs as a separate headless copy of the game in a background process. The game talks to it over TCP and sends it the turn file. Because turns are simultaneous, it starts computing while the player plans. It runs at low priority and is raised to high priority if the player finishes first. — [Mode 7 blog "Background AI processing", 2011](http://www.mode7games.com/blog/2011/03/15/background-ai-processing/) (page could not be fetched this session; content via search snippet)
- The game lets players issue test orders to enemy units to predict them. Turns are 5 s, simultaneous. — [Game Developer, Road to the IGF: Frozen Synapse](https://www.gamedeveloper.com/design/road-to-the-igf-mode-7-games-i-frozen-synapse-i-)
- Player speculation (unconfirmed) is that the AI simulates and randomizes opponent movement, and may know hidden positions in "dark" mode. — [Steam discussion](https://steamcommunity.com/app/98200/discussions/0/622954302090172070/)

**Laser Squad Nemesis (Codo, 2002):**
- WEGO: orders from both sides are resolved at once as a 10 s replay. The single-player AI was added in 2004. Gollop said they spent "the last six months developing an advanced AI computer opponent". There were 3 difficulty levels. No algorithmic detail was found. — [Worthplaying 2004](https://worthplaying.com/article/2004/4/9/news/16351-laser-squad-nemesis-gets-single-player-campaign/); [Wikipedia](https://en.wikipedia.org/wiki/Laser_Squad_Nemesis)

### Inferences
- Turnfighter's current scheme (simulate about 167 candidates against "opponent repeats last inputs") is close to Scramble's Easy/Medium tier. Scramble's two cheap upgrades are:
  - Hard: model the opponent with your own planner;
  - refinement: blend and extrapolate the top 3 candidates.
  Neither needs game-theory machinery.
- Frozen Synapse shows that the player's planning time can be spent on AI compute. In a browser that would mean a Web Worker that starts planning when the turn opens, which would loosen the "<1 s" budget.

### Gaps
- No Frozen Synapse or LSN talk or postmortem describing the planning algorithm was found. The Mode 7 ModDB dev diaries were not located.
- Battlefleet Gothic-style games and other WEGO space games were not researched; no sources were found in the time available.

## 2. Simultaneous-move search: SM-MCTS, DUCT, regret matching, Exp3, double oracle, robust planning, best response to hypotheses

### Takeaway
The game-theoretic SM-MCTS variants need thousands of joint-action samples per node. No variant wins everywhere: DUCT is the safest overall, and regret matching wins only in games where mixing matters. With about 167 actions and an expensive sim, the practical form is a small payoff matrix. Rows are our top K candidates, columns are about 3-8 opponent hypotheses. Pick by maximin, by expected value, or with a few regret-matching iterations on that matrix.

### Cited Findings
- Tak, Lanctot & Winands (CIG 2014) compared DUCT, Sequential UCT, Exp3 and regret matching (RM) on 9 GGP simultaneous games. Overall win rates were DUCT 68.3%, SUCT 63.4%, Exp3 38.8%, RM 29.5%.
  - RM is a "polar choice": it is best in Oshi-Zumo but loses heavily in Battle, Chinook, Pawn Whopping, Racetrack Corridor and Tron.
  - The best parameters vary a lot by game. Rankings are intransitive.
  - Their conclusion: "Decoupled UCT does seem to perform best overall." — [Tak, Lanctot, Winands 2014 PDF](https://dke.maastrichtuniversity.nl/m.winands/documents/cig14-smmctsggp.pdf)
- In Goofspiel, RM and Online Outcome Sampling performed best. DUCT does not converge to Nash, while the Exp3/RM variants do. — [Lanctot, Lisý, Winands WCG 2013](https://mlanctot.info/files/papers/wcg13-smmcts.pdf)
- In Tron, RM beat Exp3, DUCT(max) and DUCT(mix). — [Lanctot et al. BNAIC 2013](https://mlanctot.info/files/papers/sm-tron-bnaic2013.pdf)
- Convergence theory: an ε-Hannan-consistent selection rule (RM, Exp3) plus enough exploration makes SM-MCTS converge to an approximate Nash equilibrium. RM is preferred for its better convergence bound. — [Lisý et al., NIPS 2013](https://arxiv.org/pdf/1310.8613)
- RM must store the average outcome of every joint action at a node (|A|×|B| cells), unlike DUCT and Exp3. — [Lanctot et al. BNAIC 2013 (via search summary)](https://mlanctot.info/files/papers/sm-tron-bnaic2013.pdf)
- Double-oracle with serialized alpha-beta (Bošanský et al., IJCAI 2013) solves each stage's matrix game incrementally, adding best-response strategies only as needed, and prunes with alpha-beta bounds. The survey is Bošanský, Lisý, Lanctot, Čermák, Winands, "Algorithms for computing strategies in two-player simultaneous move games", AIJ 237, 2016. — [Semantic Scholar entry](https://www.semanticscholar.org/paper/Using-Double-Oracle-Method-and-Serialized-Search-in-Bosansk%C3%BD-Lis%C3%BD/838a99b8a2054916021b33a0bcbf6aaca1dd2e2c); [ResearchGate](https://www.researchgate.net/publication/299836655_Algorithms_for_Computing_Strategies_in_Two-Player_Simultaneous_Move_Games)
- Rolling Horizon Coevolution (Liu, Perez-Liebana, Lucas, CIG 2016) evolves one population of plans per player.
  - Fitness is the average over SubPopSize = 3 randomly sampled opponent plans, not the minimum. Settings were population 10, horizon 10, budget 10 ms per move.
  - It was tested in a two-player space battle game, where it was "best or second-best in all the games".
  - Against random it won 93.5%, against OneStep 87%, and against open-loop MCTS 50%. — [arXiv 1607.01730](https://arxiv.org/html/1607.01730v1)

### Inferences
- Cost estimate, Turnfighter-specific and untested:
  - Full SM-MCTS over continuous 6DoF inputs needs |ours|×|theirs| sims per node, which is about 167×167 ≈ 28k per ship pair, far over a <1 s JS budget for 6-10 ships.
  - A K×M matrix costs K·M sims per ship pair. For example, top K=20 after the existing 167-sample screen times M=5 opponent hypotheses = 100 extra sims per ship. That is about the same order as the current per-ship cost.
- Choosing from the matrix:
  - maximin is cheap and robust but tends to be timid;
  - expected value over weighted hypotheses is greedier;
  - 50-200 iterations of regret matching on a 20×5 matrix cost microseconds (no sims) and give a mixed strategy, which also acts as principled randomness.
- Double-oracle maps naturally onto "add an opponent hypothesis only if it is a best response that hurts us". In practice: after picking our move, search the opponent's best reply (reuse our own planner), add it as a column, and repeat 1-2 times. This is Scramble's Hard tier iterated once more.
- Multi-ship (6-10 ships) makes joint opponent hypotheses explode. Hypotheses should be per enemy ship (each enemy independently keeps controls, turns hard toward us, or evades), with the score taken against the most relevant threat or threats. This is an inference; no source covers N-ship WEGO.

### Gaps
- No source benchmarked these methods with continuous actions and an expensive physics forward model at a sub-second budget.
- Bošanský 2016 survey results were not read in full; the abstract only.

## 3. Opponent modelling: cost of "opponent repeats last controls" vs a small hypothesis set; hedging

### Takeaway
Evidence from Goodman & Lucas (2020) is that a single wrong opponent model can be worse than a naive one for evolutionary or sampling planners. In their tests, RHEA assuming a do-nothing opponent beat every RHEA with a fixed heuristic model head-to-head. The robust hedge is to model the opponent with your own planner, or to evaluate against several hypotheses.

### Cited Findings
- Goodman & Lucas, "Does it matter how well I know what you're thinking? Opponent Modelling in an RTS game" (WCCI 2020), Ground War RTS:
  - RHEA with an opponent model beats RHEA without one only when the model's Offence parameter is near the true one (9-10). For lower values, RHEA does better with no model, i.e. assuming "the enemy will sit still".
  - In the round-robin, plain RHEA had the best average (57.0%) and beat every RHEA+H? variant head-to-head. — [arXiv 2006.08659](https://arxiv.org/pdf/2006.08659) (Table II, Sec. V)
  - MCTS is much more tolerant: "MCTS is almost always better with an opponent model, however inaccurate, while RHEA only benefits from an accurate opponent model".
  - Best MCTS overall was MCTS+MCTS, which uses MCTS to model the opponent: 54.5% average, best against every MCTS+H? agent bar one. — [same, Table III](https://arxiv.org/pdf/2006.08659)
  - Abstract recommendation: with an unknown opponent and a low budget, use no explicit opponent model with RHEA, or model the opponent inside the MCTS tree. — [arXiv abs](https://arxiv.org/abs/2006.08659)
- RHEA with opponent model learning (Q-learning or policy-gradient opponent models with one-step lookahead) has been applied to a real-time fighting game, where actions are effectively simultaneous. — [arXiv 2003.13949](https://arxiv.org/pdf/2003.13949) (abstract via search only)
- Scramble hedges by difficulty tier: last-inputs repeat (Easy/Medium), its own planner as the opponent model (Hard), and true orders (VeryHard). — `AIManager.cs:851-860, 883-901, 697-726` (see section 1)

### Inferences
- Turnfighter's sampled-candidate planner is closer to RHEA or random shooting than to MCTS, so the Goodman & Lucas sensitivity result probably applies. "Repeat last controls" is the analogue of their naive model: it is not obviously bad, and swapping in one sharper guess, such as "opponent always turns toward me", could make the AI worse against players who don't do that.
- A cheap hedge is a small hypothesis set scored by mean plus a worst-case term, e.g. `score = mean − λ·(mean − min)`. Hypotheses:
  - keep last controls;
  - max-rate turn toward us;
  - max-rate break or evade;
  - continue coasting with zero input;
  - "own planner's pick for them".
  The last one is Scramble Hard and MCTS+MCTS, the best-performing option in the paper. λ is a natural difficulty and personality knob.
- Weights could be learned online, per player, by counting which hypothesis best matched the player's actual inputs in past turns. The fighting-game paper is precedent; this is untested here.

### Gaps
- No quantitative data on prediction error of "repeat last controls" specifically in Newtonian 6DoF. It could be measured in Turnfighter by logging predicted vs actual end-of-turn positions of player ships.

## 4. Refinement / local search around best candidates (CEM, CMA-ES-lite, hill climbing)

### Takeaway
Iterative refinement is cheap and proven. For the same sample budget, CEM beats pure random shooting, and iCEM-style tricks need 2.7-22× fewer samples. Scramble ships a three-pass, top-3 blend-and-extrapolate refiner. For Turnfighter, 2-3 CEM iterations over the input vector, warm-started from last turn's elites, are an obvious step.

### Cited Findings
- Chua et al. (PETS, 2018): with equal budgets of 2500 samples, CEM (5 iterations × 500, refit Gaussian to elites) "performs significantly better" than random shooting. Uniform random search suffers in high dimensions. — [arXiv 1805.12114](https://arxiv.org/pdf/1805.12114)
- iCEM (Pinneri et al., CoRL 2020) adds temporally correlated (colored) noise and keeps a fraction of elites from the previous step, shifted in time. It needs 2.7-22× fewer samples, gives a 1.2-10× performance gain, and is the only method that does well at very low budgets. — [ar5iv 2008.06389](https://ar5iv.labs.arxiv.org/html/2008.06389)
- CEM can be inefficient for high-dimensional actions. — [Bharadhwaj et al., L4DC 2020](https://proceedings.mlr.press/v120/bharadhwaj20a/bharadhwaj20a.pdf)
- dsCEM (ACC 2026) replaces random samples with deterministic ones and beats iCEM at low sample counts, but only on two small benchmarks. — [arXiv 2510.05706](https://arxiv.org/html/2510.05706v2)
- Scramble's refiner takes the top 3, then tries the mean, pairwise midpoints, and ±1.5× extrapolations. That is about 10 new candidates per pass. Hard and normal bots run 3 passes; Easy runs 1. — `AIManager.cs:73-130, 175-182, 427-431`
- RHEA, the evolutionary alternative: mutate the best plan and re-evaluate within the budget; plans persist across steps. — [Gaina et al., RHEA for GVGP, IEEE ToG](https://arxiv.org/abs/2003.12331)

### Inferences
- Turnfighter's control vector for one turn is low-dimensional, roughly 6 continuous inputs held for 2.3 s. That is far below the dimensions where CEM struggles, so a few CEM iterations should converge fast.
- Suggested split: about 60 broad samples, then 3 iterations of about 35 drawn from a Gaussian fitted to the top 8. That keeps the current ~167 sims per ship and spends most of them near good aim solutions.
- Warm start (iCEM memory): seed with last turn's chosen input and its neighbours.
- Aim is a narrow optimum. A final 1-2 step coordinate hill-climb, or a Scramble-style midpoint and extrapolation pass on the top 3, is cheap for polishing the shot.
- The refinement count is a clean difficulty knob, exactly as in Scramble (Easy = 1 pass).

### Gaps
- No game-AI paper measured CEM vs random shooting specifically for aim-in-dogfight. The benefit for Turnfighter is unverified until the hit rate is measured in-game.

## 5. Fairness: AI that sees committed player orders vs not

### Takeaway
Scramble openly makes "sees your committed orders" its top difficulty (VeryHard). It also offers the reverse handicap, ShowTruth, which shows the player the AI's real plan. Player-perception research suggests that players rarely detect cheating and judge difficulty poorly. So the honest non-cheating route plus hypothesis hedging is viable, and peeking can be kept as an explicit, labelled mode.

### Cited Findings
- Scramble VeryHard (`CanCheat`) replans after the player commits, using the player's actual `ControlInputCommands`. — `AIManager.cs:447-454, 697-726`
- Scramble ShowTruth: the enemy projection shown to the player uses the AI's committed inputs instead of the last-turn repeat. — `FlightPath.cs:421-428`
- Game AI Pro 3, ch. 4 (study with about two dozen strategy-game AIs):
  - players are bad at working out AI strategies and at detecting randomness and cheating;
  - perceived difficulty correlated with realism more than with actual difficulty;
  - players did not notice AIs cheating in their favour. — [Game AI Pro 3 ch. 4 PDF](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter04_Player_Perception_of_AI_Opponents.pdf)
- Players perceive superhuman AI as unfair; capping inputs is common (e.g. the AlphaStar APM limit). — [arXiv 2503.15514](https://arxiv.org/pdf/2503.15514)
- Frozen Synapse players suspected the AI of reading hidden positions (unconfirmed). — [Steam discussion](https://steamcommunity.com/app/98200/discussions/0/622954302090172070/)

### Inferences
- In a simultaneous game, reading committed orders turns the game into "AI moves second", which removes the core guessing mechanic. It is best kept as a labelled top tier, as Scramble does, rather than the default.
- A non-cheating AI that can start planning before the player commits (Frozen Synapse model) also removes any suspicion. The AI's plan is provably fixed before the player's orders exist.

### Gaps
- No player study specific to WEGO peeking was found.

## 6. Making the AI beatable / difficulty

### Takeaway
The shipped knobs are refinement passes, lookahead depth, and opponent-model quality (Scramble). Others are reaction delay and noise (real-time games). In a planner, the cleanest levers are search budget, opponent-model tier, and sampling from the top-k instead of taking the argmax. The regret-matching or softmax mixed strategy gives principled randomness.

### Cited Findings
- Scramble difficulty levers:
  - Easy: 1 refinement pass instead of the personality's 3;
  - Medium: last-inputs opponent model;
  - Hard: planner-modelled opponents;
  - VeryHard: reads committed orders.
  Personalities choose the strategy stack and heuristic weights. — `AIManager.cs:427-431, 588-612, 883-901`; `AIPlayerPersonality.cs`
- Blade & Soul pro-level RL AI: an average 230 ms delay was added to match pro reaction time; reaction time was "the most important factor". — [arXiv 1904.03821](https://arxiv.org/pdf/1904.03821)
- A suboptimal AI (delayed reactions, pathfinding noise) may raise perceived fairness; players survived slightly longer against it. This is a weaker source (MSc thesis). — [YSU thesis](https://etd.ohiolink.edu/acprod/odb_etd/ws/send_file/send?accession=ysu1786448341566405&disposition=inline)
- Players judge AI difficulty poorly; realism drives perceived difficulty. — [Game AI Pro 3 ch. 4](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter04_Player_Perception_of_AI_Opponents.pdf)
- Rubber-banding is detectable and feels unfair once noticed. This is a weak blog source. — [Abratabia](https://www.abratabia.com/game-ai-npc/difficulty-balancing.php)

### Inferences
Turnfighter-ready knobs, each a single parameter, untested:
1. Samples or refinement passes per ship.
2. Opponent model tier: repeat-last, hypothesis set, own-planner, peek.
3. Prediction horizon (1 vs 2-3 turns, as in Scramble's depth 3).
4. Softmax temperature over candidate scores, or top-k random pick.
5. Aim noise added to the chosen input vector.
6. "Reaction delay" by using the opponent state from one turn earlier when predicting. This is the turn-based analogue of human reaction delay.

Knobs 4-5 also stop players from learning to exploit a deterministic AI.

### Gaps
- No source compared these knobs in a WEGO game for player enjoyment; tuning would need playtests.
