# Readable AI: how games show enemy intent, how much they reveal, and evidence it helps

Scope: intent and readability patterns for Turnfighter (simultaneous 2.3 s orders, own ghost path, per-turn and full-match replay, AI opponents that do not see player orders). Researched 2026-11-28. Every claim has a source; "secondary" means a summary or aggregator rather than the designer; "unverified" means not checked this session.

## Turn-based intent telegraphing: what games show, and why designers say they did it

### Takeaway
Turn-based games sit on a spectrum. Into the Breach shows the full committed enemy action (target tile plus effect). Slay the Spire shows the action type plus number for the next turn only. Frozen Synapse shows nothing of enemy plans, but lets the player plot hypothetical enemy orders and simulate them. Scramble: Battle of Britain, the closest relative to Turnfighter, has a per-aircraft switch: a "truth" AI plans first and draws its real path, and it can never use the cheating difficulty. Designers' stated reason is attributable failure ("every death your own fault"). The stated cost is design constraint: every attack has to be presentable.

### Cited Findings
**Into the Breach (Subset Games): full reveal of committed enemy actions**
- Justin Ma: "We wanted to make something where every death felt like your own fault," which "lead us to use of telegraphed enemy attacks as a core mechanic." With no random chance in your options, "the game starts to feel like a puzzle." — [Game Developer, Road to the IGF: Into the Breach](https://www.gamedeveloper.com/game-platforms/road-to-the-igf-subset-games-i-into-the-breach-i-)
- Ma, in a preview: "At the beginning of every turn, you know exactly what the enemy's going to do." — [Shacknews preview](https://www.shacknews.com/article/99108/into-the-breach-preview-ftls-creators-pit-mechs-against-aliens-in-post-apocalyptic-warfare) (seen as a search snippet only)
- Mechanism: the Vek move and aim on one turn, showing an attack trail and a red box on the tile that will be hit. The player acts. The attack resolves on the next turn. Side effects and enemy order are also shown. — [Subset Games forum post](https://subsetgames.com/forum/viewtopic.php?f=17&t=35024) (player post, secondary)
- Subset found that telegraphing also sped up the pace of battles. — [Wikipedia: Into the Breach](https://en.wikipedia.org/wiki/Into_the_Breach) (secondary; seen as a search snippet)
- Matthew Davis's GDC 2019 postmortem (slides: [GDC Vault PDF](https://media.gdcvault.com/gdc2019/presentations/Into%20the%20Breach%20Postmortem%20Final.pdf)). One write-up says it links telegraphing to two things: defending vulnerable objects, and weapons that push or redirect rather than kill. It also says showing each enemy's target and attack type limited which attacks could be shown clearly. — [dev.to analysis](https://dev.to/_9848c5582063b42abecb7/into-the-breach-show-the-threat-not-the-answer-3kdm) (secondary; I did not read the slides)
- Ma on balance: "A single additional enemy turns a battle from 'a fun challenge' to 'completely impossible'." — [Game Developer, Road to the IGF](https://www.gamedeveloper.com/game-platforms/road-to-the-igf-subset-games-i-into-the-breach-i-)

**Slay the Spire (Mega Crit): next-turn intent icons**
- The game first had a "next move" display. Playtesting with its Steam community made Mega Crit replace it with a more stream-friendly "intent" system. — [Ars Technica "War Stories" video description, via Dailymotion](https://www.dailymotion.com/video/x777ts6) (I read only the description, not the video)
- Per a search summary of older Wikipedia text: the "next turn" system made some buffs and debuffs easy to describe, but its UI broke down when several enemies were on screen. The first intent icons showed damage ranges, not exact numbers. — search snippet that copies Wikipedia; original cited to Rock Paper Shotgun, which I have not read. **Unverified.** Today intents show the action type (attack, block, buff, debuff, unknown) plus exact damage, from general knowledge; **unverified this session.**
- Giovannetti's GDC 2019 talk "Metrics Driven Design and Balance" has a segment titled "Predictable Enemy Attack Patterns: A Design Evolution." — [podwise episode summary](https://podwise.ai/episodes/1459444); [YouTube](https://www.youtube.com/watch?v=7rqfbvnO_H0) (I did not watch it)

**Frozen Synapse (Mode 7): simultaneous turns, no enemy reveal, player-built predictions**
- Both sides plan, then "prime"; about 5 s of combat resolves at once. Players can plot waypoints, aim and target-priority orders for enemy units to simulate what the opponent might do, then preview the result. — [Wikipedia: Frozen Synapse](https://en.wikipedia.org/wiki/Frozen_Synapse); [Jay is Games review](https://jayisgames.com/review/frozen-synapse.php) (secondary)
- In Prime's preview, enemies stand still unless you give them test moves. Hovering an enemy shows its viewing range. — [PSNProfiles Prime guide](https://psnprofiles.com/guide/2022-frozen-synapse-prime-trophy-guide) (secondary)
- Frozen Synapse 2 keeps this: you set waypoint plans for both your units and theirs, but "you won't know the outcome" until you prime. — [bit-tech FS2 review](https://www.bit-tech.net/reviews/gaming/pc/frozen-synapse-2-review/1/) (secondary)

**Scramble: Battle of Britain: "AIShowTruth" (checked this session in the local decompile at ../scramble_re/decomp)**
- `enum AIShowTruth { HideTruth, ShowTruth }` — `ScrambleGame.AISystem/AIShowTruth.cs:6`. It is a per-aircraft default (`Aircraft.cs:432`), stored per scenario plane slot (`ScenarioAirplaneSlotDefinition.cs:39`), and can be overridden globally in AI options (`AIManager.cs:438-445`, `AIOptionsWidget.cs:75`).
- Truth and cheating cannot both be on. `CanCheat` returns true only for `AIDifficulty.VeryHard` (`AIManager.cs:446-453`). In the plane AI editor, choosing VeryHard sets the truth slider to Hide, and choosing ShowTruth on a VeryHard plane drops difficulty to 2 (= Hard) (`PlaneAIWidget.cs:40-50`; enum order Easy, Medium, Hard, VeryHard at `AIDifficulty.cs:6-11`).
- Truth bots plan first. AI processing runs a "Process Truth Aircraft" batch, then clears the pre-planning flag, then runs "Process Hidden Move Aircraft" (`AIManager.cs:618-660`). `HasReceivedPrePlanningRemoteBots` waits until every live ShowTruth, non-cheating bot has set its controls (`AIManager.cs:311-326`). So a truth bot commits before the player and cannot react to the player's orders.
- What the player sees: an enemy ghost uses the bot's real `ControlInputCommands` if it is a truth bot, and its previous turn's inputs (`PrevControlInputs`) otherwise (`Ghost.cs:232-241`). Flight-path drawing has the same truth check (`FlightPathManager.cs:497`). Truth bots fly their stored plan (`BotPlayerManager.cs:58-60`).
- The debug AI panel shows "Show Truth"/"Hidden", personality, difficulty, current target and "Escaping?" per plane (`AIManagerUIPlaneEntry.cs:211`). That is a target-plus-mode readout, but in a debug panel.
- Shipped scenarios mostly set planes to `HideTruth` (e.g. `ScenarioDefinition.cs:511,563,653,687,843,907,992,1034`).

**XCOM, Battletech, Gears Tactics, Darkest Dungeon**
- XCOM is often contrasted with Into the Breach: in XCOM, moving a soldier can trigger surprises (pod activations, hit-chance swings). — [Subset forum post](https://subsetgames.com/forum/viewtopic.php?f=17&t=35024) (player opinion)
- I did not verify, from designer sources, the XCOM overwatch and alert indicators, Battletech's enemy-turn display, Gears Tactics' enemy overwatch cones, or Darkest Dungeon's turn-order and intent display. See Gaps.

### Inferences
- Three reveal tiers fit Turnfighter: (a) Into the Breach style, the exact committed action; (b) Slay the Spire style, action category plus magnitude for one step ahead; (c) Frozen Synapse style, no reveal, but tools to build your own prediction.
- Scramble's design shows a fairness rule for simultaneous turns: if you show the AI's true plan, the AI must commit before seeing the player's orders, and it must not get cheat information. The game enforces this in the UI. Turnfighter's AI already does not see player orders, so a truth-ghost mode is fair by Scramble's logic.
- Scramble's hidden mode extrapolates last turn's inputs. That honest "predicted" ghost reveals nothing new, but readability depends on the AI's behaviour staying fairly continuous from turn to turn.
- Into the Breach's lesson: full telegraphing turns combat into a puzzle, and it limits enemy design to actions you can draw. A 6DoF dogfight with exact enemy paths shown would likely become path-dodging. Showing target and role instead keeps uncertainty in how the enemy executes.

### Gaps
- I did not read the Into the Breach postmortem slides or watch the Slay the Spire GDC or Ars videos. The constraints and the next-move-to-intent history above are secondary.
- No designer source checked for XCOM 2, Battletech, Gears Tactics or Darkest Dungeon intent displays. Their mechanics above are general knowledge and **unverified**.
- I found no Scramble developer statement on why AIShowTruth exists. The intent above comes from code structure only.

## Real-time readability: barks, visible AI states, telegraphed attacks

### Takeaway
In real-time games, designers say directly that AI the player does not notice is wasted. Orkin: "If the AI didn't say it, it didn't happen." Isla's Halo 2 rule is that an untrained observer must be able to guess the AI's internal state and predict its actions. The main tools are barks and dialogue that announce intent, and clear behaviour states and roles.

### Cited Findings
- Orkin (F.E.A.R.): "If the AI didn't say it, it didn't happen." Squad members hold 2-3 line canned dialogues that "broadcast mental state and intentions to the player" instead of lone barks. Players remembered the coordinated squad behaviour, not the planner. — [Orkin, "Combat Dialogue in FEAR: The Illusion of Communication", Game AI Pro 2](https://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter02_Combat_Dialogue_in_FEAR_The_Illusion_of_Communication.pdf) (primary; text extracted this session)
- Same chapter: dialogue explains inaction. "Get out of there!" / "I've got nowhere to go!" shows the AI knows about the threat but has no better position. Without it the AI looks broken. AI that refuse to enter regions where comrades died say "Advance!" / "No f***ing way!" so a stalemate reads as intent, not failure.
- Same chapter: the "I need reinforcements!" bark led reviewers to credit the AI with calling reinforcements. "We never wrote any code for the AI to call in reinforcements, but the reviews said we did!" Hit-status dialogue ("What's your status?" / "I'm hit!") tells the player they scored a hit and hints at enemy health.
- F.E.A.R. architecture: three FSM states (Goto, Animate, UseSmartObject) plus GOAP planning. Squad behaviours include Get-to-Cover with one member laying suppression fire, Advance-Cover, Orderly-Advance and Search in pairs. Mixing squad and individual decisions can "create the illusion of more complex squad behavior than what actually exists." — [Orkin, "Three States and a Plan", GDC 2006](http://www.madwomb.com/tutorials/gamedesign/prototyping/gdc2006_JeffOrkin_AI_FEAR.pdf) (primary; via search summary)
- Halo 2 (Isla), the "transparency" requirement: "given the AI's outward stance, it must be possible for the untrained observer to make reasonable guesses as to the AI's internal state as well as explain and predict the AI's actions." He also lists avoiding dithering, i.e. rapid switching between actions. — [Isla, GDC 2005 "Handling Complexity in the Halo 2 AI", Game Developer](https://www.gamedeveloper.com/programming/gdc-2005-proceeding-handling-complexity-in-the-i-halo-2-i-ai) (primary; quote via search summary)
- Halo playtest: in an A/B test of weaker vs tougher enemies, testers who said the enemies felt intelligent rose from 8% to 43%. — cited by [Ciugurean et al., RoCHI 2018](https://rochi.utcluj.ro/articole/6/RoCHI2018-Ciugurean.pdf) from Bungie's GDC 2002 talk "The Illusion of Intelligence" (secondary; I could not open the original talk page)
- Halo's Covenant have readable social roles: Grunts flee when their Elite dies. — [Yu-kai Chou blog](https://yukaichou.com/gamification-analysis/ai-gamification-current-applications-games/) (secondary blog). Halo's "kung-fu" system lets only a couple of surrounding enemies engage at once. — [VICE oral history](https://www.vice.com/en/article/the-complete-untold-history-of-halo-an-oral-history/) (secondary)
- The Last of Us: human enemies have skills including flank, advance and investigate, and share the player's position with nearby NPCs. — [Game Developer, "Endure and Survive"](https://www.gamedeveloper.com/design/endure-and-survive-the-ai-of-the-last-of-us); [arXiv 2207.00682](https://arxiv.org/pdf/2207.00682). Orkin says The Last of Us used "similar dialogue tricks" to F.E.A.R. [McIntosh 15] — [Game AI Pro 2 ch.2](https://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter02_Combat_Dialogue_in_FEAR_The_Illusion_of_Communication.pdf). I did not read McIntosh's own chapter.
- Action-game telegraphing: good anticipation means a unique warning animation before an attack (Cuphead as the model). — [GDKeys, "Anatomy of an Attack"](https://gdkeys.com/keys-to-combat-design-1-anatomy-of-an-attack/) (design article)

### Inferences
- For Turnfighter, F.E.A.R.-style text or voice callouts during planning ("Blue 2: bracketing left", "Red 1: breaking off") are the real-time equivalent of intent icons. They show the goal without the exact orders.
- Orkin's "explain inaction" point applies directly. A replay label such as "dodging: under fire" makes odd-looking AI turns read as intentional.
- Isla's anti-dithering rule matters more in turn-based play: if a ship's mode label flips every turn, readability is gone. Add hysteresis to mode changes.

### Gaps
- I could not reach the Bungie GDC 2002 Halo AI talk (Butcher and Griesemer). The 8%→43% figure is secondhand.
- Not covered: Left 4 Dead special-infected audio cues, and McIntosh's Last of Us chapter text.

## Partial vs full intent: how designers choose what to reveal, and "AI cheating" perception

### Takeaway
Little was written on choosing between revealing a target or role and revealing an exact plan. Most material says what to reveal, not why that amount. The clearest evidence on fairness: players who notice AI using information they lack (seeing through walls) call it cheating, and that hurts the experience even when everything else is good. Designers treat unreadable behaviour as looking "stupid".

### Cited Findings
- Interview study with 17 commercial-game AI practitioners: an AAA AI designer said enemies had to die without breaking immersion, which "required the player to be able to anticipate an enemy's moves." Designers struggle to show internal state subtly and use barks to fake complex reasoning. An AAA AI engineer reported viewers reacting to odd behaviour with "That just looks really stupid." — [Jacob, Devlin & Hofmann 2020, arXiv 2009.00541](https://arxiv.org/html/2009.00541.pdf). The fetch summary found no cheating-perception statements in that paper.
- Small playtest (n=10, prototype stealth/combat AI). With the crudest vision system (the AI saw through walls), "the players felt that the AI was cheating, which downgraded the experience," even with all other components at their best. The authors conclude there is no room for vision cheating "especially in a game where player planning is a game play feature." Their survey item "How well could you read what the AI was thinking?" (1-9) went into a composite score: 2.4 for the simplest components vs 7.2 for the most advanced. Per-question results were not reported. Enemy combat communication "had a similar strong impression." — [Ciugurean, Maxim & Gorgan, RoCHI 2018](https://rochi.utcluj.ro/articole/6/RoCHI2018-Ciugurean.pdf) (primary; text extracted this session; weak study design)
- Same paper: feedback from the AI character was "highly related to player interaction, but not to the perceived behavioral cleverness" of the enemy.
- Pattern write-up: full enemy intent turns combat into a complete-information optimisation puzzle each turn. Randomness moves from what the enemy will do to what resources the player has. The telegraph can be an icon, a tile colour or a wind-up animation. — [game-mechanics wiki, "Enemy intent telegraph"](https://saschb2b.github.io/game-mechanics/concepts/enemy-intent-telegraph) (secondary, community)
- Scramble enforces "show truth ⇒ no cheat" in its editor (see section 1, `PlaneAIWidget.cs:40-50`). It is a design-level answer to the fairness question, shown by code; there is no developer statement.

### Inferences
- A reveal ladder for Turnfighter, least to most: (1) role and mode labels only ("bracketing", "covering", "approach", "dodging"); (2) plus a target line to who it is hunting; (3) plus a coarse intent cone or region it is heading for; (4) the full truth ghost, Scramble style, as an easy or teaching option. Levels 1-2 match Slay the Spire's category-not-exact approach. Level 4 matches Into the Breach.
- Revealing true intent is fair only if the intent is real. Labels must come from the AI's actual decision state (the target and role it actually picked), not be painted on afterwards, or players who check replays will find mismatches and read them as lies or cheating.
- The cheating finding is about information asymmetry. Turnfighter's AI not seeing player orders is a fairness property players cannot see. Showing it in replay (e.g. "AI predicted you here" vs where you went) would make it visible. This is my inference; no source tested it.

### Gaps
- I found no designer statement comparing partial and full reveal in the same game, and no A/B data on reveal level vs fun or difficulty.
- Slay the Spire's move from ranges to exact numbers, and its unknown-intent icon, could show partial vs full trade-offs, but I did not verify either from a primary source.

## Space and flight games: wingman and enemy intent displays

### Takeaway
Space and flight games mostly show intent as "who is targeting whom": FreeSpace's attacker triangles, lock warnings and dots for wingmates on a target, and Nebulous's own-ship "Enemy Fire Control Lock" status. That is target-level intent with no exact maneuvers, the partial tier.

### Cited Findings
- FreeSpace 2: hollow red triangles point toward hostiles currently attacking (targeting) you, with a key to target the nearest attacker. One indicator flashes when a hostile fires primaries at you, another when it tries to get missile lock, with a warning tone. Yellow triangles show incoming missiles, and the beeping speeds up as they close. The target box shows dots for wingmates assigned to that target (guarding a friendly, attacking a hostile). No "target of target" readout was found. — [Hard Light wiki, FreeSpace 2 Tactical](https://wiki.hard-light.net/index.php/FreeSpace_2_Tactical); [FS1 manual (Steam)](http://cdn.akamai.steamstatic.com/steam/apps/273600/manuals/freespace_manual.pdf?t=1399407627) (via search summary)
- Nebulous: Fleet Command: the own-ship status icon cycles Untracked, Pinged, Tracked, Locked and flashes on change (`Game.UI/TrackedStatusIcon.cs:40-86`, read this session in ../nebulous_re/src). My earlier notes record the tooltips "Pinged by Enemy Burnthrough", "Tracked by Enemy Active Sensors", "Enemy Fire Control Lock", and say the game grants this status omnisciently, with no sensor of yours needed (`SensorTrackableObject.cs:249-286`). Source: ../nebulous_re/NFC-INFOWAR.md line 89. I did not re-check the omniscience claim this session.

### Inferences
- Lock and attacker warnings are a proven, low-reveal intent channel: "you are its target." For Turnfighter, a planning-phase "Red 2 → you" target line, plus a replay marker for when the AI switched target, matches the FreeSpace and Nebulous level.
- Nebulous giving lock status omnisciently shows designers will break the sensor model to make enemy intent readable. That is a precedent for showing target intent even when the player's ship could not physically know it.

### Gaps
- Homeworld formation and tactics display, Elite Dangerous or X-series wingman orders, and Ace Combat or Project Wingman lock warnings were not researched (no calls left).
- No designer statements found for FreeSpace or Nebulous on why they show attacker or lock status.

## User studies on telegraphing and readability

### Takeaway
I found no rigorous, peer-reviewed controlled study of telegraphing or intent display vs player experience. The available evidence is industry interviews, one small RoCHI 2018 playtest, a secondhand Bungie A/B figure, and student theses. Designer testimony (Orkin, Isla, Ma) is strong and consistent but anecdotal.

### Cited Findings
- Jacob et al. 2020, interviews with 17 practitioners: readability seen as necessary; barks are the main tool. — [arXiv 2009.00541](https://arxiv.org/html/2009.00541.pdf)
- Ciugurean et al. 2018, n=10: seeing through walls was perceived as cheating; composite score 2.4 → 7.2. — [RoCHI 2018](https://rochi.utcluj.ro/articole/6/RoCHI2018-Ciugurean.pdf)
- Välimaa 2026 bachelor's thesis, FPS readability playtests: missing directional indicators made attacks hard to track; combat-feedback scores rose (to 2.75 per the search summary) after the UI and VFX fixes. — [Theseus thesis](https://www.theseus.fi/server/api/core/bitstreams/59fcf6d7-2fec-4f12-90f5-d41a7147b61c/content) (via search summary; scale and baseline not checked)
- Minenko thesis: a "readability and attributable failure" heuristic with telegraph-window thresholds, applied to Hades by frame analysis, with no participants. — [Theseus thesis](https://www.theseus.fi/bitstream/handle/10024/900621/Thesis_Minenko_Egor.pdf) (via search summary)
- A 2026 meta-analysis on enjoyment of human vs computer opponents exists — [arXiv 2607.24749](https://arxiv.org/pdf/2607.24749). I did not read it, and it may not address readability.

### Inferences
- The evidence is too thin to promise a measured effect size. Turnfighter would have to test it itself, e.g. A/B the reveal ladder with "could you tell what the enemy was trying to do?" (the Ciugurean question) plus win rate and perceived fairness.

### Gaps
- No CHI PLAY, FDG or AIIDE paper on AI intent legibility in games was found in the searches I ran. Explainable-AI-for-games work (e.g. Zhu et al. "Explainable AI for Designers", or legibility in robotics, Dragan et al.) was not searched. These are leads, **unverified** as relevant.
