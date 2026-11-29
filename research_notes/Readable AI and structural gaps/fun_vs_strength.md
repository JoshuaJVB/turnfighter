# Combat AI: goal (fun/believable/readable vs strongest) and how to evaluate it (humans vs AI-vs-AI)

How reliable each source is:
- **[PRIMARY-READ]**: I pulled the full text from the original PDF this session and quote it directly.
- **[ABSTRACT/SUMMARY]**: comes from search-engine summaries of the paper's abstract or of secondary pages. I did not read the full paper.
- **[SECONDARY]**: comes only from a third party citing the work.

## (a) Is a game AI's job to be fun, believable, readable and beatable rather than optimal? Do players judge AI by how realistic it seems more than by how strong it is?

### Takeaway
Strong support for both parts. Practitioners have said since at least 2002 that the goal is an AI that is intelligible, beatable and fun, not one that wins as much as possible. The one controlled study I found on a turn-based game (Wetzel & Anderson, Game AI Pro 3) shows that players misjudge actual strength badly. Perceived realism tracks *perceived* difficulty (r=0.81), not actual difficulty (r=0.54). Fun correlated with none of these.

### Cited Findings
- **Wetzel & Anderson, "What You See Is Not What You Get: Player Perception of AI Opponents", Game AI Pro 3 ch.4 (2017) [PRIMARY-READ]**: the closest analogue to Turnfighter (turn-based, symmetric, 22 AI opponents).
  - The opening frames the issue directly. Many developers aim for the "winningest" AI, but "From the perspective of the person spending money to buy the game, of course, an unbeatable AI is not such a great idea. The player just wants to have fun." — [GAP3 ch4](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter04_Player_Perception_of_AI_Opponents.pdf)
  - Design: 12 game-design students (final run of 4 repetitions; the authors say earlier runs were consistent) each played multiple games against 22 AIs in random order. After each AI they rated fun, realism and difficulty on a 5-point scale and wrote down what they thought its strategy was. — [GAP3 ch4](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter04_Player_Perception_of_AI_Opponents.pdf)
  - Correlation table (Table 4.6):
    - Perceived difficulty vs actual difficulty: 0.80
    - Perceived difficulty vs realism: 0.81
    - Perceived difficulty vs fun: 0.04
    - Actual difficulty vs realism: 0.54
    - Actual difficulty vs fun: -0.19
    - Realism vs fun: 0.18

    — [GAP3 ch4](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter04_Player_Perception_of_AI_Opponents.pdf)
  - Players ranked strength poorly:
    - The top-scoring AI was perceived as the second easiest to beat.
    - Players thought all but the worst AI were "of roughly equal difficulty", although the win/loss records showed otherwise.
    - A random-action AI was rated one of the most difficult, tied with Monte Carlo and "significantly ahead of the top two scoring AIs".

    — [GAP3 ch4](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter04_Player_Perception_of_AI_Opponents.pdf)
  - On complexity: "The most complicated AIs performed better than simple AIs ... However, players did not seem to notice." Also: "complicated strategies using multiple variables that require a lot of tuning might not produce results that the player will notice or appreciate." — [GAP3 ch4](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter04_Player_Perception_of_AI_Opponents.pdf)
  - Human-like traits taken from player-personality studies (revenge, persistence, "Wolf" pouncing on wounded units) did not score high on realism. The AI rated most realistic was Monte Carlo, "arguably the least human-like AI in the test". — [GAP3 ch4](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter04_Player_Perception_of_AI_Opponents.pdf)
  - On cheating:
    - Players did not notice the AIs that cheated *in their favour* ("hustling" AIs that nerf their own rolls when too far ahead).
    - Several players complained that AIs cheated *against* them, though no such AI existed.
    - Hustlers took the top 2 fun spots but also 2 of the bottom 3. A random AI tied for 2nd most fun.

    — [GAP3 ch4](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter04_Player_Perception_of_AI_Opponents.pdf)
  - The authors' conclusion: "perhaps we should worry less about optimizing the AI for winning and worry more about giving it the appearance of desires, motivations, biases, and back stories." They also note: "an intelligent AI is wasted on a game whose design does not allow the AI to be clever." — [GAP3 ch4](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter04_Player_Perception_of_AI_Opponents.pdf)
- **Butcher & Griesemer, "The Illusion of Intelligence", GDC 2002 (Halo) [PRIMARY-READ, slides]**
  - Stated design goals: "Intelligible / Interactive / Unpredictable", "Transparent thought process", "Obvious strategic goals", "Clear racial roles".
  - Under "Things to Avoid" the slides list "Subtlety", "Looking Broken" and "Insufficient Challenge".
  - Closing line: "But make sure it stays fun and comprehensible!"

  — [slides PDF](https://www.jmeiners.com/shamans/papers/ai/the_illusion_of_intelligence.pdf)
- **Halo playtest, "Smarter = Tougher / Tougher = Smarter" [PRIMARY-READ, slides]**: two groups played versions with weak enemies vs tough enemies (more health and damage, per a [secondary description](https://scholarworks.uark.edu/cgi/viewcontent.cgi?article=1095&context=csceuht)). Results:

  | Version | Too hard | About right | Too easy | Very intelligent | Somewhat intelligent | Not intelligent |
  |---|---|---|---|---|---|---|
  | Weak enemies | 12% | 52% | 36% | 8% | 72% | 20% |
  | Tough enemies | 7% | 92% | 0% | 43% | 57% | 0% |

  — [slides PDF](https://www.jmeiners.com/shamans/papers/ai/the_illusion_of_intelligence.pdf)
  - In a 2002 interview Butcher said the AI code on Legendary is "the same". Tougher enemies are "more likely to actually carry out their plan before you kill them". — [Bungie.org interview](http://halo.bungie.org/misc/interviews/getinthegame.butcher.010902/) [SECONDARY: search summary of the page]
- **Lidén, "Artificial Stupidity: The Art of Intentional Mistakes", AI Game Programming Wisdom 2 (2003, pp. 41-48) [SECONDARY]**
  - Argues for tuning "artificial stupidity" so that NPCs let the player win "without looking unintelligent".
  - Example: give NPCs bad aim so players feel they are dodging shots.

  — [Wikipedia: Artificial stupidity](https://en.wikipedia.org/wiki/Artificial_stupidity); [Lidén publications](https://sites.google.com/site/larsliden/publications). A course-hosted PDF exists (cs.drexel.edu/~santi/teaching/2012/CS680/papers/Intro-ArtificialStupidity.pdf) but I did not open it.
- **Mick West, "Intelligent Mistakes: How to Incorporate Stupidity Into Your AI Code" (Game Developer, 2009) [summary of the fetched article, produced by a small model]**
  - A perfect opponent is no fun, and neither is an obviously crippled one. "The AI needs to be more intelligent in order to appear less intelligent."
  - In his snooker AI, players read lucky cue-ball positions as deliberate strategy.

  — [Game Developer](https://www.gamedeveloper.com/programming/intelligent-mistakes-how-to-incorporate-stupidity-into-your-ai-code)
- **Soni & Hingston, "Bots trained to play like a human are more fun" (IEEE IJCNN 2008) [ABSTRACT/SUMMARY]**: Unreal Tournament bots trained on human play were rated more human-like, more fun, less predictable and more challenging than the scripted default bots. — [ResearchGate](https://www.researchgate.net/publication/4375703_Bots_trained_to_play_like_a_human_are_more_fun); [ECU author manuscript](https://ro.ecu.edu.au/cgi/viewcontent.cgi?article=1732&context=ecuworks)
- **2K BotPrize [ABSTRACT/SUMMARY]**: this contest judges bots on *humanness*, not win rate (UT2004, expert judges).
  - 2008: no bot passed. The best bot averaged 2.4/4 humanness; the human players averaged up to 3.8.
  - 2012: MirrorBot scored 52.2% humanness vs a 41.4% average for the human players.

  — [Hingston, "A Turing Test for Computer Game Bots"](https://www.researchgate.net/publication/224591894_A_Turing_Test_for_Computer_Game_Bots); [Wikipedia](https://en.wikipedia.org/wiki/Computer_game_bot_Turing_test)
- **Hunicke, "The Case for Dynamic Difficulty Adjustment in Games" (ACE 2005) [ABSTRACT/SUMMARY]**: the Hamlet DDA system in an FPS.
  - Adjustment showed no significant correlation with enjoyment for novices.
  - Some players reported no adjustment although they had been helped throughout.
  - The paper recommends "change-blind" adjustment.

  — [ACM PDF](https://dl.acm.org/doi/pdf/10.1145/1178477.1178573)
- **Related enjoyment studies [ABSTRACT/SUMMARY]**:
  - Cutting et al. 2023 (pre-registered, n=311): different difficulty-skill ratios had no significant effect on enjoyment. — [PMC](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC9890114/)
  - Klimmt et al. 2009: enjoyment in the moderate-difficulty condition was lower than in the easy one. — [ICEC 2009](https://dl.ifip.org/db/conf/iwec/icec2009/KlimmtBHVR09.pdf)

### Inferences
- Claim (a) is well supported in both parts:
  - "The goal is not optimal": consensus across Halo, Wetzel & Anderson, Lidén and West.
  - "Players judge by perceived realism/difficulty more than actual strength": Wetzel & Anderson and the Halo playtest.
- One nuance: "fun" was *not* predicted by realism either (r=0.18) in the only study that measured all three. So "make it seem realistic" is not a proven route to fun. It is a route to "seems smart".
- The Halo result suggests survivability or lifespan (letting the AI live long enough to show its plan) affects perceived intelligence more than decision quality does. For Turnfighter, that means how long an AI ship lasts and how visibly it pursues a plan may matter more than a few points of win rate.

### Gaps
- I did not read Lidén's chapter text directly, only secondary summaries.
- I did not locate or verify Damián Isla's Halo 2 talk, Mike Lewis or Dave Mark talks, Togelius et al. on human-like bots, or other Game AI Pro believability chapters.
- Wetzel & Anderson is n=12 design students in one game. Treat it as indicative, not definitive.

## (b) Can AI-vs-AI / self-play evaluation miss or reverse what matters against human players?

### Takeaway
Yes, and this is well documented in academic work:
- Self-play-optimised agents coordinate well with copies of themselves and poorly with humans (Overcooked).
- Humans strongly disliked a learned teammate whose *score* matched the rule-based one (Hanabi).
- Agents that beat superhuman bots lose to amateur humans, and humans in turn exploit "superhuman" bots (KataGo). AI-vs-AI strength is not transitive to strength against humans.

I found no published case of a *competitive game AI's* AI-vs-AI ranking being reversed in a human playtest. The closest is Wetzel & Anderson, where the win-rate ranking was not the perceived ranking.

### Cited Findings
- **Carroll et al., "On the Utility of Learning about Humans for Human-AI Coordination" (NeurIPS 2019) [ABSTRACT/SUMMARY]**
  - Self-play and population-based-training agents "coordinate with themselves" but do significantly worse when paired with a human model.
  - A user study with real humans showed the same pattern, less strongly.
  - Agents that assume an optimal or self-like partner converge on conventions humans don't understand.

  — [arXiv 1910.05789](https://arxiv.org/abs/1910.05789); [NeurIPS PDF](https://proceedings.neurips.cc/paper_files/paper/2019/file/f5b1b89d98b7286673128a5fb112cb9a-Paper.pdf)
- **Siu et al., "Evaluation of Human-AI Teams for Learned and Rule-Based Agents in Hanabi" (NeurIPS 2021) [ABSTRACT/SUMMARY]**
  - Humans clearly preferred the rule-based SmartBot over the RL "Other-Play" agent on nearly all subjective metrics (teamwork, interpretability, trust), "despite no statistical difference in the game score".
  - The authors had hypothesised the opposite.
  - The RL agent was described as confusing, frustrating and "random", and more expert players were more frustrated.

  — [arXiv 2107.07630](https://arxiv.org/abs/2107.07630); [NeurIPS PDF](https://proceedings.neurips.cc/paper/2021/file/86e8f7ab32cfd12577bc2619bc635690-Paper.pdf). The "random/confusing" wording is [SECONDARY], from a [review summary](https://liner.com/review/evaluation-of-humanai-teams-for-learned-and-rulebased-agents-in).
- **Wang et al., "Adversarial Policies Beat Superhuman Go AIs" (ICML 2023) [ABSTRACT/SUMMARY]**
  - The adversary wins >97% vs superhuman KataGo, "yet lose[s] to most amateur Go players".
  - Humans replicated the cyclic exploit without help. On KGS, one human won >90% against a top KataGo bot.
  - Bot-vs-bot strength is non-transitive.

  — [PMLR](https://proceedings.mlr.press/v202/wang23g.html); [arXiv 2211.00241](https://arxiv.org/abs/2211.00241)
- **OpenAI Five Arena, April 2019 [ABSTRACT/SUMMARY]**
  - 99.4% win rate over 7,257 games, but 3,140 of the 7,215 "wins" were human abandons, which OpenAI counted as wins.
  - 29 teams won 42 games; one team won 10.
  - Shows a large-scale human-exploitability test giving information that self-play numbers alone don't.

  — [arXiv 1912.06680](https://arxiv.org/pdf/1912.06680); [OpenAI tweet](https://twitter.com/OpenAI/status/1120421259274334209)
- **Wetzel & Anderson [PRIMARY-READ]**: in a turn-based game, the AI-vs-human win-rate ranking (the authors' "actual difficulty") did not match players' perceived ranking: the top-scoring AI was seen as second easiest. Complex AIs won more but were not rated more difficult, realistic or fun. — [GAP3 ch4](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter04_Player_Perception_of_AI_Opponents.pdf)

### Inferences
- The well-documented failures are mostly in *cooperative* settings (agent + human team). Their mechanism: conventions that work between copies of the bot do not transfer to humans. The adversarial mechanism (KataGo) is the reverse: bots have blind spots that humans find but other bots trained similarly don't probe.
- Both apply to a seeded Turnfighter harness:
  1. Against an identical AI, a squad tactic that relies on the opponent reacting "rationally" (e.g. bracketing forces a predictable dodge) may score neutral. Against a human it may work, or fail, for different reasons.
  2. A human may find a cheap exploit that the self-play population never tries.
- A neutral AI-vs-AI result for teamwork features is weak evidence about the human experience.
- "Tactics that confuse humans but not bots": the Hanabi result is the documented version of *bot behaviour that confuses humans and is rated badly even at equal score*. I found no direct study of "tactics that confuse humans but not bots" in competitive combat.

### Gaps
- No documented competitive combat-game case where human playtests *reversed* an AI-vs-AI ranking. I searched only briefly; this is not proof none exists.
- I did not find studio postmortems (e.g. AI War, Total War) describing self-play-tuned AI being worse against players. Unverified either way.

## (c) Does visible coordination (squads that appear to work together) improve player perception without higher win rates?

### Takeaway
Supported by strong practitioner testimony and one controlled study:
- F.E.A.R.'s designer says coordination that isn't communicated is wasted effort, and that callouts alone created perceived reinforcements and flanks.
- Wetzel & Anderson found players did *not* detect real silent team coordination (team-wide focus fire).
- Al Enezi & Verbrugge (AIIDE 2023) found contextual dialogue made a simple guard AI as enjoyable as a complex one.

No source I found measured win-neutral visible coordination in a competitive game and showed ratings rising. The Halo and F.E.A.R. evidence is anecdotal.

### Cited Findings
- **Orkin, "Three States and a Plan: The A.I. of F.E.A.R." (GDC 2006) [PRIMARY-READ]**
  - "There is no point in spending time and effort implementing squad behaviors if in the end the coordination of the A.I. is not apparent to the player. ... Having A.I. speak to each other allows us to cue the player in to the fact that the coordination is intentional."
  - "Vocalizing intentions can sometimes even be enough, without any actual implementation of the associated squad behavior." The "I need reinforcements" line had no mechanism behind it; players assumed later enemies were the reinforcements.
  - "we actually did not have any complex squad behaviors at all in F.E.A.R." Flanks and pincers emerged from simple move-to-cover plus level geometry and "create the illusion of more complex squad behavior than what actually exists!"
  - Dialogue explains lack of action ("I've got nowhere to go!") so the AI doesn't look dumb. Lines are written as two-way exchanges, not single announcements.
  - A player forum quote: "Not only do they give each other orders, but they actually DO what they're told!" Orkin: "all smoke and mirrors". Dialogue is chosen after the squad behaviour decides.

  — [Orkin GDC 2006 paper](https://pages.cs.wisc.edu/~dyer/cs540/handouts/gdc2006_orkin_jeff_fear.pdf); [GDC Vault](https://gdcvault.com/play/1013282/Three-States-and-a-Plan)
- **Butcher & Griesemer (Halo) [PRIMARY-READ, slides]**
  - Slides: "Discarded: Hidden States / Inform the Player / Language, Posture, Gesture / ... Communication of Intent".
  - "Combat Dialogue" was "Used for flavor only": 57 events, 166 dialogue types, 5,147 lines.
  - Grunts fleeing when their Elite dies: "Initially nobody noticed so we had to keep adding clues to make it more obvious". This wording comes from a [SECONDARY] search summary of the talk, not the slide text I extracted.

  — [slides PDF](https://www.jmeiners.com/shamans/papers/ai/the_illusion_of_intelligence.pdf)
- **Wetzel & Anderson [PRIMARY-READ]**
  - Players could not detect "even blatant and intentionally human-like behaviors such as having an entire team focus on the first person to attack them (TeamRevenge)", nor strategy switching.
  - The authors' belief, explicitly *not measured*: players "do appreciate when an AI explicitly shouts 'let's flank them' (the AI claiming it is behaving intelligently). In game AI, words sometimes speak louder than actions." They suspect an AI announcing "we can finish off that giant, everyone focus on him" "would have been perceived as significantly more intelligent".

  — [GAP3 ch4](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter04_Player_Perception_of_AI_Opponents.pdf)
- **Al Enezi & Verbrugge, "Investigating the Influence of Behaviors and Dialogs on Player Enjoyment in Stealth Games" (AIIDE 2023, poster) [ABSTRACT/SUMMARY]**: with simple dialogue, players enjoyed complex guard behaviour more. With *contextual* dialogue, simple behaviour matched complex behaviour in enjoyment. — [AAAI OJS](https://ojs.aaai.org/index.php/AIIDE/article/view/27512). I did not read the full text, so I don't have sample size or effect sizes.

### Inferences
- The strongest finding for Turnfighter: coordination that is *executed but not shown* is likely invisible to players. That is the Wetzel & Anderson TeamRevenge result, in a turn-based game with plenty of time to observe. Squad tactics that came out win-neutral and are also not signalled probably add nothing a player can perceive.
- Making the intent legible is what practitioners recommend: callouts or barks, UI markers for assigned targets or escort pairs, visible formation. Orkin's design rule is to pick dialogue from the squad layer's bird's-eye view *after* the decision.
- The quantitative support that legibility lifts ratings is thin: one poster-level study in a stealth game, plus author beliefs.

### Gaps
- No controlled study found in which visible squad coordination in a *competitive combat* game raised player ratings while win rate was held constant. The F.E.A.R. and Halo evidence is developer testimony and forum anecdotes.

## What practitioners recommend for evaluating combat AI in small hobby games (cross-cutting)

### Takeaway
Evaluate with humans on perceived difficulty, intelligence/realism and fun, plus whether players can describe what the AI was doing. Use AI-vs-AI win rate only as a regression and balance check, not as the quality metric.

### Cited Findings
- The Halo team used two-group playtests with questionnaires: difficulty (too hard / about right / too easy) and intelligence (very / somewhat / not). — [slides](https://www.jmeiners.com/shamans/papers/ai/the_illusion_of_intelligence.pdf)
- Wetzel & Anderson's protocol: randomised opponent order, several games per AI, 5-point ratings of fun, realism and difficulty, a free-text "what was its strategy?", and the actual win rate tracked alongside. — [GAP3 ch4](https://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter04_Player_Perception_of_AI_Opponents.pdf)
- BotPrize judges humanness by observation rather than win rate. — [Hingston](https://www.researchgate.net/publication/224591894_A_Turing_Test_for_Computer_Game_Bots)
- Human-AI research uses blinded human trials with subjective scales (trust, interpretability, teamwork) next to score, because score alone hid strong preferences. — [Siu et al.](https://arxiv.org/abs/2107.07630)
- Testing against human-like behaviour models (e.g. behaviour cloning on human play) is a cheaper proxy than live humans and closer to them than self-play. — [Carroll et al.](https://arxiv.org/abs/1910.05789)

### Inferences
These are my suggestions for Turnfighter, not taken from any one source:
- **Small blinded human sessions**: 2-4 players, A/B AI variants in random order, rated on 5-point difficulty, smartness and fun, plus "describe what the enemy squad was doing". The last item tests legibility directly.
- **Keep the seeded AI-vs-AI harness** as a floor: no regressions, no degenerate exploits.
- **Add a "scripted human-like" or recorded-human opponent** to the harness so that teamwork isn't evaluated only against itself.

### Gaps
- No source gives a validated minimum sample size for hobby-scale playtests. Wetzel & Anderson used n=12 and called it "not a huge sample size".
