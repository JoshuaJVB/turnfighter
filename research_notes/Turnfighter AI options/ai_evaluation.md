# Evaluating and tuning Turnfighter's combat AI: harnesses, metrics, difficulty, fun

Scope: how to measure whether a change to the squadron/pilot/manoeuvre AI helps, how to catch degenerate play (the current 3v3 stalemate with asteroid cover), and how to set difficulty without the AI feeling like it cheats. Written for a hobby project with a deterministic seeded JS sim and headless Node tests.

Local context, checked this session: `turnfighter/test_scenarios.mjs` already plays every scenario AI-vs-AI on 4 seeds (`s1`..`s4`) for at most 45 turns, using `buildMatch(sc, {seed, rocks})`, `planShip`, `S.resolveTurn` and `evaluate`. It prints WIN, LOSS or "unfinished". Baseline outputs are in `checks/` (for example `baseline_3v3_ai.txt`). The harness ideas below extend that loop; they do not replace it.

## Q1. Statistically comparing AI versions in self-play (sample sizes, CIs, SPRT)

### Takeaway
Chess engines settled this problem: play many seeded game pairs with sides swapped, score win=1, draw=0.5, loss=0, and use a sequential test (SPRT) with alpha=beta=0.05 and bounds suited to how strong the engine is. Weak engines use wide bounds like [0,10] Elo. For Turnfighter that means a few hundred to about a thousand paired matches to resolve a 5-percentage-point difference. Four seeds is a smoke test, not a comparison.

### Cited Findings
- SPRT is a sequential hypothesis test, "generally regarded as the most important process in modern engine development". It tests H0 (Elo difference = Elo0) against H1 (Elo difference = Elo1), with alpha (false positive) and beta (false negative) rates, and keeps playing until the log-likelihood ratio crosses one of two bounds — [Chessprogramming wiki: SPRT](https://chessprogramming.org/Sequential_Probability_Ratio_Test)
- Bounds by engine strength (gainer / non-regression): Stockfish LTC [0.5, 2.5] / [-1.75, 0.25]; Stockfish STC [0, 2] / [-1.75, 0.25]; top-30 engines [0, 3] / [-3, 1]; top-200 engines [0, 5] / [-5, 0]; all other engines [0, 10] / [-10, 0]. "Bounds are generally looser for weaker engines and tighter for stronger engines." — [Chessprogramming wiki: SPRT](https://chessprogramming.org/Sequential_Probability_Ratio_Test)
- The wiki advises setting a very large maximum game count (for example 999999) so the test does not stop before SPRT decides. Its examples use `-rounds 15000` — [Chessprogramming wiki: SPRT](https://chessprogramming.org/Sequential_Probability_Ratio_Test)
- Fishtest's SPRT calculator: with alpha=beta=0.05, if the true Elo is below Elo0 the test passes less than 5% of the time, and if it is above Elo1 it passes more than 95% of the time — [Fishtest SPRT calculator](https://tests.stockfishchess.org/sprt_calc)
- Fishtest analyses results as game pairs with five outcomes (LL, LD, DD/WL, WD, WW), the "pentanomial" model. It is more accurate than win/draw/loss counts and gives a "substantial saving of testing resources". The gap between the pentanomial and trinomial results is used to estimate how biased the openings are — [Fishtest Mathematics](https://official-stockfish.github.io/docs/fishtest-wiki/Fishtest-Mathematics.html)
- Fishtest uses a Generalized SPRT, which plugs maximum-likelihood estimates into the unknown parameters. It expresses bounds in "normalized Elo", so expected test length depends only on the bounds and not on draw rate or opening book — [Fishtest Mathematics](https://official-stockfish.github.io/docs/fishtest-wiki/Fishtest-Mathematics.html)
- The fast-chess tool is recommended because it supports pentanomial statistics, "which can make tests finish faster". Balanced openings are recommended for weaker engines and deliberately unbalanced openings for strong engines, to lower the draw rate — [Chessprogramming wiki: SPRT](https://chessprogramming.org/Sequential_Probability_Ratio_Test)
- Fishtest's bounds have changed over the years. GitHub issue #865 discusses moving STC from {-0.25, 1.25} to {-0.2, 1.15}. A DeepWiki summary of the code gives LTC as [0, 1.0], which conflicts with the wiki's [0.5, 2.5]. Exact current values are unverified; Turnfighter only needs the wide weak-engine bounds anyway — [fishtest issue #865](https://github.com/glinscott/fishtest/issues/865); [DeepWiki fishtest](https://deepwiki.com/official-stockfish/fishtest/5.1-creating-and-managing-tests)
- In air-combat research, people choose and compare agents by win rate or wins-minus-losses over many seeded matches. Lockheed's AlphaDogfight agent was picked for its "Wins-Losses delta over the three representative evaluation opponents". Their curriculum added harder opponents once win/loss passed 50% — [Pope et al., arXiv 2105.00990](https://arxiv.org/pdf/2105.00990)
- JHU APL's "Coliseum" self-play framework scores each new agent by its win ratio against a pool. Once an agent reaches a target win ratio it is frozen into the pool as a historical opponent — [DeMay et al., JHU APL Tech Digest 36(2)](https://secwww.jhuapl.edu/techdigest/content/techdigest/pdf/V36-N02/36-02-DeMay.pdf)
- Other dogfight papers use 1000 simulations per win-ratio estimate and report 95% confidence intervals — [MDPI Aerospace 12(3):265](https://www.mdpi.com/2226-4310/12/3/265). Another reports win, loss and tie rates over 400 randomly initialised scenarios, for example 85.75% wins / 9.25% losses / 5% ties — [arXiv 2407.01571](https://arxiv.org/pdf/2407.01571)

### Inferences
These are my own calculations from the standard binomial formulas, not taken from a source.
- **Confidence interval on a win rate near 50%:** the 95% half-width is about 1.96 x sqrt(0.25/n). That gives ±9.8 pp at n=100, ±4.9 pp at n=400 and ±3.1 pp at n=1000. Count draws as 0.5, or report win/draw/loss separately. For small n or extreme rates, use a Wilson interval.
- **Converting to Elo:** near 50%, 1 pp of score is about 7 Elo (slope 400 / (ln10 x 0.25) ≈ 695 Elo per unit of score). So 55% ≈ +35 Elo and 60% ≈ +70 Elo.
- **Fixed-n test:** detecting 55% vs 50% with two-sided alpha=0.05 and 80% power needs about (1.96+0.84)^2 x 0.25 / 0.05^2 ≈ 784 games. A 60% vs 50% difference needs about 196.
- **Run matches in pairs:** play each seed twice, with the A and B AIs swapping sides and spawn positions. This is the Turnfighter version of "each opening with both colours". It cancels spawn and layout bias, and the pair becomes the unit for a pentanomial or paired analysis. If both games of a pair often have the same outcome, the effective sample is smaller than the game count suggests, and you can measure that.
- **A suggested SPRT setting for a hobby engine:** the "all other engines" setting, [0, 10] Elo gainer and [-10, 0] non-regression, alpha=beta=0.05. The standard Wald stopping bounds are LLR = ln(beta/(1-alpha)) ≈ -2.94 and ln((1-beta)/alpha) ≈ +2.94 (textbook Wald SPRT; the wiki says the bounds come from alpha and beta but does not print the formula). Each 3v3 match is cheap, so a few thousand headless matches is probably minutes of Node time (unverified; time the runner on this machine).
- **Draws need special handling.** "Unfinished after 45 turns" is currently a draw. A high draw rate shrinks the measurable score difference and hides stalemates, so draw rate should be its own metric (Q3), not just folded in as 0.5. Chess deals with high draw rates by using unbalanced starts; the Turnfighter equivalent would be asymmetric scenarios such as one side starting with an energy or position advantage.
- **Do not reuse seeds for tuning and judging.** Keep a tuning seed set and a separate held-out evaluation seed set, so a change is not tuned to `s1`..`s4`.

### Gaps
- I did not open the GSPRT formulas (fishtest `stat_util.py`, `sprta.pdf`), so these notes contain no copy-paste LLR code. A simple trinomial or pentanomial GSPRT in JS can be ported from fishtest's `stat_util.py` (link from the search results: https://github.com/official-stockfish/fishtest/blob/master/server/fishtest/stats/stat_util.py). Not yet read.
- I found no source on how much paired (side-swapped) matches reduce variance in multi-agent shooters specifically. That has to be measured on Turnfighter.

## Q2. Behaviour metrics for shooter and dogfight AI

### Takeaway
Published dogfight AI work mostly reports outcome metrics: win rate, kill ratio, time to win, ties. Shooter-AI postmortems care about damage *rate* and *pacing* (L4D's intensity, Ocio's hit-delay control). No source I found gave a standard named list like "time in enemy weapons zone". Those engagement metrics have to be defined by us and logged from the sim's events.

### Cited Findings
- One dogfight RL paper uses win ratio (WR), Shooting Down Ratio (SDR), Time of Win (TOW), and an average proportional loss from cross-play matrices with 95% CIs — [MDPI Aerospace 12(3):265](https://www.mdpi.com/2226-4310/12/3/265)
- Another reports win, loss **and tie** rates as separate numbers — [arXiv 2407.01571](https://arxiv.org/pdf/2407.01571)
- AlphaDogfight agents were tracked per opponent rather than with one pooled number, and selected on wins-minus-losses — [Pope et al., arXiv 2105.00990](https://arxiv.org/pdf/2105.00990)
- In shooters, multiple AIs can hit the player in the same frame and cause "unexpected damage spikes". Ocio's chapter controls *time between hits* rather than damage numbers. The delay is a base value times rule multipliers for distance, stance, cover, facing and velocity. Base 0.5 s gives 2.0 s for a crouched player behind cover 30 m away, and 0.1875 s for a player running at the AI from 10 m — [Ocio Barriales, Game AI Pro 3 ch.33](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter33_Using_Your_Combat_AI_Accuracy_to_Balance_Difficulty.pdf)
- L4D estimates each survivor's "emotional intensity". It rises with damage taken, incapacitation, ledge grabs, and nearby infected deaths (more for closer ones). It decays over time, but not while infected are actively engaging. The Director then cycles Build Up, Sustain Peak (3-5 s), Peak Fade and Relax (30-45 s) — [Booth, "The AI Systems of Left 4 Dead", Valve 2009](https://steamcdn-a.akamaihd.net/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf)
- Booth's slides say "constant, unchanging combat is fatiguing" and "long periods of inactivity are boring". The goal is unpredictable peaks and valleys of intensity, as in Counter-Strike — [Booth 2009](https://steamcdn-a.akamaihd.net/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf)

### Inferences
This is a proposed metric set for the Turnfighter runner. Each metric is per match, aggregated over the seed set and reported per side.
- **Outcome:** win / loss / draw (unfinished), kills per side, ships surviving, turns to result.
- **Engagement:**
  - *Turns to first shot.* First turn any ship fires; the time-to-engage proxy.
  - *Turns to first hit.*
  - *Fraction of turns with any shot fired.*
  - *Shots fired, hits, and hit ratio,* per weapon type.
  - *Damage per turn,* both the per-side mean and the distribution. Spikes matter, as in Ocio's chapter.
- **Geometry, logged from sim state each tick:**
  - *Gun-line time.* Fraction of time each ship has an enemy inside its own firing cone and range, and fraction of time it sits inside an enemy's.
  - *Mutual-exposure time.* Both inside each other's cones, i.e. a joust.
  - *Mean and min range to nearest enemy.*
  - *Line-of-sight blocked fraction.* Rock between the pair.
  - *Closing speed.*
- **Pacing:** an L4D-style intensity trace per match, e.g. damage taken plus near misses, decaying. Report peak count and longest quiet stretch. A stalemate shows as a flat, near-zero trace; a kamikaze-fest as one early spike.
- Log these from the sim's event stream (`resolveTurn` already returns `events`; `test_scenarios.mjs` already counts `type === 'rock'`). Then the metrics come from the running sim, not from the AI's intentions.

### Gaps
- I found no published "standard" engagement-metric set for dogfight game AI (time on tail, weapons-engagement-zone time). The MDPI paper's metric section was not read in full. These metrics are our own definitions.

## Q3. Detecting degenerate behaviour (stalemate, kamikaze, jousting)

### Takeaway
No source gives ready-made detectors, so detectors are thresholds on the Q2 metrics, checked on every evaluation run. The useful lesson from the sources is to report draws and ties separately and track behaviour per opponent, because a win-rate gain can hide a degenerate strategy.

### Cited Findings
- Dogfight evaluations report ties separately from wins and losses (5% ties in one paper's best agent) — [arXiv 2407.01571](https://arxiv.org/pdf/2407.01571)
- A test that only asserts the bigger side wins (for example 10 vs 5) "can fail in a million ways" and doesn't tell you what broke. Skarupke prefers specific scenario tests that state what should happen — [Skarupke, Game AI Pro Online 2021 ch.1](https://www.gameaipro.com/GameAIProOnlineEdition2021/GameAIProOnlineEdition2021_Chapter01_Automated_AI_Testing_Simple_tests_will_save_you_time.pdf)
- Skarupke warns that AI can behave differently against other AI than against the player, which matters when designing test scenarios — [Skarupke ch.1](https://www.gameaipro.com/GameAIProOnlineEdition2021/GameAIProOnlineEdition2021_Chapter01_Automated_AI_Testing_Simple_tests_will_save_you_time.pdf)

### Inferences
These are proposed detectors. The thresholds are placeholders; sweep them against matches you have watched and labelled.
- **Stalemate:**
  - Draw (unfinished) rate above some X%.
  - Or turns-to-first-shot past half the turn limit.
  - Or mutual gun-line time near zero while range stays inside weapon range for long stretches.
  - The current 3v3-with-rocks problem would show up as a high draw rate plus a low fraction of turns with shots fired.
  - Run the same seeds with `norocks` (already an argv option in `test_scenarios.mjs`) as a control. If stalemates vanish without rocks, it is the cover logic.
- **Kamikaze:**
  - Ship-rock and ship-ship impact counts (rock impacts are already counted).
  - Deaths with no damage dealt.
  - Very short matches where most losses happen at close range with high closing speed.
- **Jousting:**
  - Mutual-exposure time high and short.
  - Most kills during head-on passes, i.e. angle between the two ships' forward vectors above about 150° at the kill.
  - Repeated passes with no turning fight afterwards.
  - Jousting is not necessarily bad, but if it is the *only* kill geometry the manoeuvre tier is not producing variety.
- **Turtling or fleeing:**
  - Distance to nearest enemy trending up.
  - Or time spent hugging rocks while healthy.
- **Make detectors fail the run, not just print.** A candidate AI that wins more but trips a degeneracy detector should not count as a pass. Gate on both the win-rate test (Q1) and detector thresholds. This copies the gainer/non-regression split from fishtest, applied to behaviour.
- **Test against more than one opponent.** Keep the old AI version, a scripted dumb opponent, and a "brain-dead target" as fixed pool members, as the AlphaDogfight and APL setups do. Only checking new-vs-old can reward strategies that exploit one opponent.

### Gaps
- No source found with thresholds for stalemate or kamikaze detection in AI-vs-AI combat games. They must be tuned locally.

## Q4. Difficulty: fair knobs vs cheating, dynamic difficulty, telegraphing and readability

### Takeaway
Shipped games mostly tune difficulty by **limiting how often the AI lands damage** (accuracy tokens, deliberate misses that look dramatic) and by **pacing** (L4D changes frequency, not amplitude). Hidden help for the player is common (XCOM) but tends to be found and resented once noticed. Readability means making AI state visible: Halo playtests, F.E.A.R. barks. For Turnfighter that suggests knobs like decision quality, aim spread, reaction delay and token-limited firing, plus visible intent, rather than stat boosts.

### Cited Findings
- Ocio lists the options as: adjust AI weapon damage, add heuristics that change damage by time since last hit or number of attackers, or make the AI less accurate so it only really hits every few shots. The chapter uses the accuracy route — [Ocio, Game AI Pro 3 ch.33](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter33_Using_Your_Combat_AI_Accuracy_to_Balance_Difficulty.pdf)
- **Token systems.** Only token holders may hit. With one global token, only one AI shoots at a time. Gating the *firing* itself looks unbelievable, because AIs sit in perfect spots "clearly waiting for their turn". The fix is to let everyone fire but have only the token holder's shots connect. A global timer hands out the token, and the "most relevant" agent gets it based on distance, target exposure and weapon — [Ocio ch.33](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter33_Using_Your_Combat_AI_Accuracy_to_Balance_Difficulty.pdf)
- **Deliberate misses must still read as threat.** Use 3D-positioned sound and tracers so the player feels under fire. Aim misses at visible things near the player (the top of cover, the ground beside the peek side, tracers past eye level, destructibles in view). Keep shots that hit nothing to a minimum — [Ocio ch.33](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter33_Using_Your_Combat_AI_Accuracy_to_Balance_Difficulty.pdf)
- **L4D adjusts pacing, not difficulty:** "Amplitude (difficulty) is not changed, frequency (pacing) is." Boss encounters are deliberately excluded from adaptive pacing. A crude intensity estimate still produces pacing that works — [Booth 2009](https://steamcdn-a.akamaihd.net/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf)
- Valve built the Director because scripted encounters were memorised and didn't help replayability — [Wikipedia: Left 4 Dead](https://en.wikipedia.org/wiki/Left_4_Dead)
- **XCOM 2 hidden help, from community readings of `XComGameCore.ini`:**
  - Aim assist applies only to shots already above 50%, and never pushes a shot above 95%.
  - After a miss, the next shot gets a hidden +10 aim (Rookie/Veteran) or +15 (Commander, `MissStreakChanceAdjustment=15`), stacking.
  - Players reported this and tuned it out.
  - These are secondary community sources. I did not verify them against the ini, and no Jake Solomon primary quote was found.
  - [r/XCOM2 thread](https://libredd.it/r/XCOM2/comments/45u81x/yes_xcom_2s_rng_cheats_in_your_favor_heres_how/); [Giant Bomb blog](https://www.giantbomb.com/profile/mirado/blog/xcom-2-is-un-fair/112632/)
- **Hunicke's DDA study (Hamlet, Half-Life SDK).** It starts from the conventional wisdom that players feel "cheated" if games adjust during play. It then reports preliminary results that challenge that view; the snippets suggest adjustment correlated with enjoyment for novices. I only saw fragments of the paper — [Hunicke 2005, ACM ACE](https://dl.acm.org/doi/pdf/10.1145/1178477.1178573)
- **DDA cautions:**
  - "Some players, when they find out about DDA, hate it."
  - Players learn to exploit it by playing badly on purpose, for example sandbagging the levels before a hard one. Rubber-band racing AI is the classic example of adjustment players notice.
  - [GameDev.net, "A Different Approach to Difficulty"](https://www.gamedev.net/articles/game-design/game-design-and-theory/game-design-a-different-approach-to-difficulty-r4992/); [Wikipedia: Dynamic game difficulty balancing](https://en.wikipedia.org/wiki/Dynamic_game_difficulty_balancing)
  - Heuristic-parameter DDA "often turns out to be very noticeable, e.g. as rubber-banding" — [Pfau et al., CHI 2020](https://dl.acm.org/doi/abs/10.1145/3313831.3376423)
- **Intentional mistakes.** Lidén argues for tuning "artificial stupidity" so the player can win without the AI "looking unintelligent" (via [Wikipedia: Artificial stupidity](https://en.wikipedia.org/wiki/Artificial_stupidity), citing Lidén, AI Game Programming Wisdom 2, 2003). Primary text not read; a copy is linked there.
- **Halo readability (Butcher & Griesemer, GDC 2002, "The Illusion of Intelligence"), as quoted by secondary sources:**
  - The smartest AI doesn't matter if the player can't understand what it is doing.
  - An AI may have abilities the player lacks, as long as they are recognisable and their limits predictable.
  - Players had more fun when they could see the AI's state.
  - Playtesters judged tougher enemies as more intelligent.
  - [AiGameDev review](http://aigamedev.com/open/review/halo-ai/); [blog summary](https://henryfinalproject.blogspot.com/2019/04/the-illusion-of-intelligence-talk-by.html); [U. Arkansas thesis](https://scholarworks.uark.edu/cgi/viewcontent.cgi?article=1095&context=csceuht)
  - Original slides not read.
- **F.E.A.R. barks.** Soldiers' vocalisations are written as dialogue between two soldiers. Dialogue also explains a *lack* of action ("I've got nowhere to go!"). A lone survivor calls for reinforcements the game doesn't actually send, and players believe the call worked. Squads are a proximity-grouped manager issuing suppress and move-to-cover orders, creating the illusion of cooperation — [Orkin, "Three States and a Plan", GDC 2006](https://pages.cs.wisc.edu/~dyer/cs540/handouts/gdc2006_orkin_jeff_fear.pdf). Follow-up: [Orkin, "Combat Dialogue in FEAR", Game AI Pro 2 ch.2](https://gameaipro.com/GameAIPro2/GameAIPro2_Chapter02_Combat_Dialogue_in_FEAR_The_Illusion_of_Communication.pdf)
- Smart barks that call out specific locations read as good AI, but repetition quickly turns into annoyance. Use them, but don't overuse them — [Game AI Pro Online 2021 ch.11, "You had me at AAAAHHH"](https://www.gameaipro.com/GameAIProOnlineEdition2021/GameAIProOnlineEdition2021_Chapter11_You_had_me_at_AAAAHHH_On_the_importance_of_reactions_in_game_AI.pdf)

### Inferences
- **Knobs that read as fair in a turn-based simultaneous-orders game:**
  - *Decision quality:* planner search depth or samples, how often a pilot picks the best manoeuvre versus a weighted-random good one.
  - *Aim error:* turret lead error, a cone sized by range and target angular rate.
  - *Information latency:* plans use enemy state from one turn earlier. This is the turn-based analogue of reaction delay.
  - *Squadron-tier fire discipline:* an Ocio-style token limiting how many AI ships *land* hits on the player in one turn, while all of them still fire visibly.
- **Knobs likely to read as cheating:** extra HP, damage or thrust, or perfect knowledge of the player's queued orders. That last one breaks the simultaneous-orders premise. By the Halo rule it would only be acceptable if visible and predictable.
- **No hidden dynamic difficulty for ~4 known players.** They talk to each other and will spot rubber-banding. If anything adapts, make it L4D-style pacing (when the next wave or engagement starts), not hidden accuracy changes. Or offer explicit difficulty presets.
- **Readability for Turnfighter specifically:** show AI intent during the planning phase. Squadron orders ("Red 2: suppress", "breaking for cover"), target lines, manoeuvre names like "high yo-yo" or "breaking right". F.E.A.R.-style text barks give the tier redesign a direct showcase: squadron-tier decisions become visible messages. Barks also explain *non-action*, which helps when the AI holds range: "No shot, repositioning around the rock" reads as tactics, whereas silent range-holding reads as a stalemate bug.
- **Measure difficulty with the harness too:** run a "player-proxy" AI (the current AI with human-like limits) against each difficulty preset. Check that win rate is monotonic across presets and that turns-to-result and peak damage per turn stay in a target band.

### Gaps
- No primary Jake Solomon / Firaxis source was found on XCOM's hidden aim help; the numbers are community readings of the config file.
- The Halo talk wording is from secondary quotes; the original slides were not opened.
- Hunicke 2005's actual numeric results were only partially visible in snippets.
- No source found specifically on difficulty in *simultaneous-turn* tactical games such as Frozen Synapse or Laser Squad Nemesis.

## Q5. Regression testing with deterministic seeds and golden-match replays

### Takeaway
Skarupke's practical advice is to prefer many small, specific scenario tests ("condition becomes true within X seconds", usually two characters) over big "the bigger side wins" tests. With a deterministic sim, add golden-match hashes so any behaviour change is noticed, and keep the statistical tournament separate for deciding whether the change is an improvement.

### Cited Findings
- **Most AI bugs need few actors.** Skarupke claims, by analogy with concurrency and distributed-systems studies, that most AI bugs reproduce with two characters. He cites 96% of concurrency bugs reproducing with two threads (Lu 2008), and 84% of distributed bugs with two machines and 98% with three (Yuan 2014) — [Skarupke ch.1](https://www.gameaipro.com/GameAIProOnlineEdition2021/GameAIProOnlineEdition2021_Chapter01_Automated_AI_Testing_Simple_tests_will_save_you_time.pdf)
- **Tests wait for a condition within a timeout.** AI tests can't be frame-exact, so they check that a condition becomes true within X seconds. His example: an armed character kills a brain-dead one within 30 s. Timeouts make debugging harder, so he adds pause, cancel, restart and run-on-repeat to catch rare failures — [Skarupke ch.1](https://www.gameaipro.com/GameAIProOnlineEdition2021/GameAIProOnlineEdition2021_Chapter01_Automated_AI_Testing_Simple_tests_will_save_you_time.pdf)
- **Specific tests beat generic ones.** Smoke tests are easy but unspecific and should run on every commit. Specific tests (perception through walls and glass, losing sight then investigating) cut debugging time. Writing and running a test should be faster than checking the same thing in-game — [Skarupke ch.1](https://www.gameaipro.com/GameAIProOnlineEdition2021/GameAIProOnlineEdition2021_Chapter01_Automated_AI_Testing_Simple_tests_will_save_you_time.pdf)
- **Autoplay agents for tuning.** Borovikov uses autoplay agents to tune difficulty before launch. In a match-3 case study, relative level difficulty did not depend on which autoplay heuristic was used. This suggests bot-measured *relative* difficulty can be robust to the bot (search-result summary; chapter not read in full) — [Borovikov, Game AI Pro Online 2021 ch.10](https://www.gameaipro.com/GameAIProOnlineEdition2021/GameAIProOnlineEdition2021_Chapter10_AI-Driven_Autoplay_Agents_for_Prelaunch_Game_Tuning.pdf)

### Inferences
Three layers fit the existing Node tests.
1. **Specific behaviour tests.** Skarupke-style, 1v1 or 1v2, assert within N turns. For example:
   - Pilot with a clear shot fires within 2 turns.
   - Pilot with a rock between it and the target moves to a firing position within K turns.
   - Squadron with a 3v1 advantage closes rather than holding range.
   - Pilot never plots through a rock.
   These map directly to the squadron, pilot and manoeuvre tiers and say exactly which tier broke.
2. **Golden matches.** A fixed list of (scenario, seed, AI version) runs. Store a hash of the final state plus a compact per-turn summary: positions rounded, hp, events. Any diff means behaviour changed. That is not necessarily a bug, but it should be acknowledged and the golden files re-recorded on purpose. This depends on the sim being bit-deterministic across Node versions and machines. JS float math is deterministic for + - * /, but `Math.sin`, `Math.exp` and similar are not guaranteed identical across engines (my own knowledge, unverified for the current V8). Round before hashing, and re-check when Node is upgraded.
3. **Tournament or SPRT run** (Q1) plus degeneracy detectors (Q3), run only when an AI change is proposed.
- A failing golden or SPRT run should print the seed, so the match can be replayed in the browser viewer. `tools/patch_matchreplay.py` suggests replay support exists; unverified what it does.
- Tests must never modify their inputs. Freeze seed lists and scenario data, and record baseline outputs in `checks/`, which the project already does.

### Gaps
- I found no published account specifically on golden-replay regression for game AI. Layer 2 is my own synthesis from general deterministic-lockstep practice, not from a cited source.

## Q6. Tools: OSS frameworks for tournaments and ratings in JS or Python

### Takeaway
For a 3v3 team game in Node, use `openskill` on npm (Weng-Lin, MIT, team- and multiplayer-aware) for a rating table across AI versions and difficulty presets. Use plain win rate with Wilson CIs, or an SPRT, for go/no-go on a change. The chess tools (fast-chess, fishtest) are worth borrowing *math* from, not running.

### Cited Findings
- `openskill` (npm) is a JavaScript implementation of Weng-Lin rating, latest version 5.0.1 as of the search, MIT-licensed, `npm i openskill`. Ratings are {mu, sigma}. `ordinal()` defaults to mu - 3 sigma. It handles ranks or scores for multi-team games, with ties as equal rank or score — [openskill on npm](https://www.npmjs.com/package/openskill)
- The author says it is unencumbered by patents, an order of magnitude faster than TrueSkill, and competitively accurate. Tested on 2727 multiplayer 18xx games. BradleyTerry and PlackettLuce variants had nearly the same accuracy — [philihp.com, "Openskill vs TrueSkill"](https://www.philihp.com/2020/openskill.html)
- `openskill.py` (pip) has five Weng-Lin models; PlackettLuce is the recommended default (mu=25, sigma=25/3) — [openskill.py manual](https://openskill.me/en/latest/manual.html). In the OpenSkill paper, PlackettLuce was about 3x faster than a TrueSkill implementation, with slightly lower prediction accuracy on Overwatch data (87.56% vs 92.44% for players with 2 or more matches) — [arXiv 2401.05451](https://arxiv.org/pdf/2401.05451)
- fast-chess supports pentanomial SPRT for engine-vs-engine testing — [Chessprogramming wiki: SPRT](https://chessprogramming.org/Sequential_Probability_Ratio_Test). Fishtest's statistics code is open source in `stat_util.py` — [fishtest repo](https://github.com/official-stockfish/fishtest/blob/master/server/fishtest/stats/stat_util.py)

### Inferences
- **The AI version is the "player", not individual ships.** Each AI version (or difficulty preset) is one player. In a 3v3, either treat the side as a single player per match (simplest, a two-player rating), or use openskill's team API with three copies of that version's rating. The first is cleaner when both teams use one AI each.
- **Ratings are for the table, the test is for the decision.** Online ratings like Elo, Glicko and openskill are order-dependent and drift. For deciding "is v7 better than v6", the paired win-rate CI or SPRT from Q1 is the right tool. Use openskill or a Bradley-Terry fit for a leaderboard across many versions, presets and scripted bots.
- **Writing a few lines of JS is enough.** Wilson interval, Elo-from-score, and a trinomial SPRT are short enough to write in the runner, which avoids an extra dependency.
- **Glicko and TrueSkill bring nothing here.** Their extra machinery is for players whose skill changes over time and who play rarely. Frozen AI versions don't change, so plain Bradley-Terry (equivalently Elo fitted on all games at once) is enough.

### Gaps
- I did not check whether `openskill` 5.x's API changed from the README examples, or whether it ships ESM-only. Check with `npm view openskill` before adopting.
- No JS port of fishtest's GSPRT was found; one would have to be written.
