# Design lessons for homing weapons and missiles (player experience)

Scope note: designer-authored writing that is specifically about homing weapons is thin. No GDC talk or postmortem was found that is devoted to missile or lock-on design. The strongest primary sources are: Riot's counterplay article and GDC 2013 talk, the Into the Breach designers, MechWarrior Online's official 2019 patch-note design rationale, the official Star Fleet Battles rules plus Mongoose's adaptation blog, a Game Developer blog on 2D space shooters, and a Halo: Reach sandbox interview. Everything else is community or forum material and is labeled that way. Each bullet below is tagged as one of these:
- **[Principle]**: a general claim from a designer.
- **[Rule/Data]**: a concrete game rule or number.
- **[Anecdote/Community]**: a player opinion or one-off story.

## 1. What design writing covers homing weapons, lock-on and counterplay?

### Takeaway
No dedicated missile-design GDC talk turned up. The usable designer material is general counterplay and telegraphing theory (Riot, Into the Breach, GDKeys), plus game-specific balance rationale from MWO's patch notes, SFB's rules and Halo's sandbox. These sources agree on one thing: a homing weapon is only interesting if the target can see it coming and do something about it.

### Cited Findings
- [Principle] Riot defines counterplay as an "action, choice, or strategy a player can use to mitigate or overcome an enemy threat." Its two benefits are **fairness**, which means less frustration and a clear response to aim for, and **depth**, which turns fights into back-and-forth exchanges instead of one-and-done moments. — [Riot, Quick Gameplay Thoughts: May 14](https://www.leagueoflegends.com/en-au/news/dev/quick-gameplay-thoughts-may-14/)
- [Principle] Riot splits counterplay into **tactical** and **strategic**. Tactical counterplay is in-the-moment: dodging skillshots, interrupting channels, using long windups to prepare, or standing behind allies or minions to block attacks. Strategic counterplay happens out of combat: counter items, team composition, avoiding fights. — [Riot](https://www.leagueoflegends.com/en-au/news/dev/quick-gameplay-thoughts-may-14/)
- [Principle] "Stronger effects benefit from more counterplay." Riot's example is Ashe's R, whose stun gets longer the farther the projectile travels, which also gives the target more time to dodge. — [Riot](https://www.leagueoflegends.com/en-au/news/dev/quick-gameplay-thoughts-may-14/)
- [Principle] Riot prefers tactical counterplay that is "universally accessible," meaning every opponent can respond, not only those carrying a specific ability. It also warns that "too much can actually be a bad thing," because the attacker's kit then feels clunky or unreliable. — [Riot](https://www.leagueoflegends.com/en-au/news/dev/quick-gameplay-thoughts-may-14/)
- [Principle] A weakness should create a moderate disadvantage, not a hard counter: "if there is no chance of winning against a counter too much agency is lost." — [Riot](https://www.leagueoflegends.com/en-au/news/dev/quick-gameplay-thoughts-may-14/)
- [Principle, secondhand] Tom Cadwell's GDC 2013 talk, "Counterplay and Teamplay in Multiplayer Game Design", as summarized by a fan wiki. It reportedly called Evelynn's original full invisibility "too binary, no satisfaction for either player." It praised Caitlyn's Ace in the Hole, a homing ultimate that a teammate can body-block to "take one for the team," as an ability with immense counterplay. — [LoL Fandom summary of GDC 2013 talk](https://leagueoflegends.fandom.com/wiki/User_blog:JAlbor/GDC_2013:_Teamplay_and_Counterplay_in_League_of_Legends). Only the search snippet was available; the page returned HTTP 402.
- [Community summary] A forum post summarizes the Riot principle as: a response to an ability must be possible, clear and interesting. — [LoL boards, via search](https://boards.na.leagueoflegends.com/en/c/gameplay-balance/FRGyyvpv-riots-definition-of-counterplay). Unverified as an official Riot wording.
- [Principle] GDKeys "Anatomy of an Attack": every attack has three phases, Anticipation, Attack and Recovery. The anticipation must be a unique sign, and dangerous attacks that target the player's exact position get a much longer anticipation. — [GDKeys](https://gdkeys.com/keys-to-combat-design-1-anatomy-of-an-attack/)

### Inferences
- A homing missile is the extreme case of a "targeted" ability: the attacker does not have to aim, so all the skill expression has to move to the defender's side and to the launch decision. Riot's proportionality rule means a missile that hits hard needs proportionally more counterplay than a gun.
- In GDKeys' terms, a missile's flight time is its anticipation phase. Flight time is what makes the threat readable.

### Gaps
- No Ace Combat (Project Aces), Titanfall or Destiny designer talk on missile and lock-on design was found. Halo designer reasoning for removing Halo 2's rocket lock-on in Halo 3 was not found; only fan explanations exist.
- The original Riot "possible, clear, interesting" wording was not located as a primary source.

## 2. Readability and warning systems

### Takeaway
The target must know (a) that a missile is coming, (b) that it is coming at *them*, and (c) when to act. The working examples are a distinct audio cue, a lock line or tracking indicator, and a visible painting or lock phase before launch.

### Cited Findings
- [Principle/Anecdote] Yang Pulse's 2D space shooter prototype made missiles the most damaging weapon. With many projectiles on screen, players could not tell which missiles were locked on them, so he drew "a line from homing missiles to the player's ship." — [Game Developer, "2D Space Shooter Design Lessons" (2017)](https://www.gamedeveloper.com/design/2d-space-shooter-design-lessons)
- [Principle] Same article: ask "What is the minimum amount of visual effects needed to convey this specific information?" The author removed flickering thruster effects because they pulled attention from enemy fire. — [Game Developer](https://www.gamedeveloper.com/design/2d-space-shooter-design-lessons)
- [Rule] Titanfall's Smart Pistol lock-on sound is audible to the target unless the shooter equips the Stealth Kit. Cloaking breaks existing locks and nearly doubles lock time. — [Titanfall Wiki](https://titanfall.fandom.com/wiki/Smart_Pistol_MK5) (fan wiki)
- [Anecdote] In Descent, homing missiles make a distinctive sound to their target, and veterans reflexively dodge at one pulse of it. — [TV Tropes, Missile Lock-On](https://tvtropes.org/pmwiki/pmwiki.php/Main/MissileLockOn) (fan wiki)
- [Rule] In MWO, NARC keeps the target unable to see the sensor lock outside line of sight "to allow a bit more time to respond to your 'Mech being NARCed." Here the designers explicitly treat warning time as a balance lever. — [MWO patch notes 1.4.198.0](https://mwomercs.com/news/2019/03/2251-patch-notes-141980-19mar2019)
- [Community] Halo Reach-era players asked for a more visible painting or targeting beam on the Spartan Laser so that targets would have time to react and reach cover. — [Bungie.net forums](https://www.bungie.net/en/Forums/Post/1882985)
- [Anecdote] Colony Wars gave countermeasure beacons when targeted, but the reaction window was criticized as punishingly short. — [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/Main/MissileLockOn)
- [Principle] Telegraph length should scale with threat: bigger attacks get longer tells. — [GDKeys](https://gdkeys.com/keys-to-combat-design-1-anatomy-of-an-attack/); [gamemaxxing telegraphing page](https://gamemaxxing.baes.so/concept/telegraphing-design) (secondary)

### Inferences
- Warnings have stages: being targeted or locked (pre-launch), then missile in flight and tracking me, then time to impact. Each stage gives the defender a different decision: break line of sight or lock, start evading, or use a countermeasure now.
- A warning only matters if the window it opens is long enough to act in. Colony Wars is the counter-example.

### Gaps
- No quantitative data was found on warning lengths, such as seconds of lock tone before launch in Ace Combat or DCS-style games.

## 3. Commitment: lock time, line of sight, launch windows, ammo, cooldown

### Takeaway
Firing becomes a decision when it costs the shooter something: exposure while locking or guiding, limited rounds, a loadout slot, or a reload. The clearest designer statement is MWO's 2019 rationale: reward players who expose themselves to return fire, and make the safe indirect mode require teamwork. The main pitfall is that scarce burst weapons create "feast or famine" play and encourage defenders to simply wait out the ammo.

### Cited Findings
- [Principle/Rule] MWO 2019: the stated aim was to "better reward those that do expose themselves to return fire when using LRMs." Direct line-of-sight fire got 20% tighter spread than indirect fire, and indirect spread was also nerfed by 10%. Indirect potency is recovered only "through teamwork with specialized equipment" (TAG/NARC). — [MWO patch notes](https://mwomercs.com/news/2019/03/2251-patch-notes-141980-19mar2019)
- [Community] MWO's core complaint about indirect fire is that "the LRM team does not need to expose itself to enemy fire." Proposed fixes were wider spread when firing without line of sight, and a "ghost lock" penalty that lengthens lock time when only a spotter has the target. — [MWO forums, The Problem With Indirect Fire](https://mwomercs.com/forums/topic/68957-the-problem-with-indirect-fire/); [Ghost Lock thread](https://mwomercs.com/forums/topic/153941-balancing-indirect-lrms-with-ghost-lock-and-c3/)
- [Community] Many MWO players describe LRMs as a "feast/famine system" that underperforms direct fire. — [MWO forums, LRM balance](https://mwomercs.com/forums/topic/284497-lrms-balance/)
- [Rule] Halo Reach's rocket lock-on takes roughly twice as long as Halo 2's and only works on aircraft. Halo 2's prerelease build needed only a red reticle, while the final game required manually tracking the target until a lock animation finished. — [Halopedia / Neoseeker wiki](https://halo.neoseeker.com/wiki/Rocket_Launcher); [The Cutting Room Floor, Halo 2 prerelease](https://tcrf.net/Prerelease:Halo_2) (wikis)
- [Rule] Titanfall's Smart Pistol takes a primary weapon slot "for balance reasons" and locks Pilots more slowly than AI. After complaints Respawn cut its unlocked damage and hip-fire accuracy, and the fan wiki says lock time was raised. — [GameSpot](https://www.gamespot.com/articles/titanfall-update-fixes-bugs-adjusts-balancing-makes-the-smart-pistol-less-lethal/1100-6418482/); [Titanfall Wiki](https://titanfall.fandom.com/wiki/Smart_Pistol_MK5)
- [Opinion, critics] Critics called the Smart Pistol "not unbalancing" because it lets weaker players "feel like assassins for a few seconds" (Eurogamer). Ars Technica said it makes the game more accessible "not by removing skill from the equation." — [Wikipedia, Titanfall](https://en.wikipedia.org/wiki/Titanfall_(video_game))
- [Community] Starsector players describe limited-ammo missiles as "too strong and too weak at once": extremely binary burst, either a kill or a wasted loadout. Because missiles run out, defenders prefer shields over point defense, since PD becomes dead weight once enemy missiles are spent. — [Fractal Softworks forum, topic 12771](https://fractalsoftworks.com/forum/index.php?topic=12771.0)
- [Community] Starsector: limited ammo pushes the best tactic toward "wait out enemy ammunition, then engage." — [Fractal Softworks forum, topic 13383](https://fractalsoftworks.com/forum/index.php?topic=13383.0)
- [Community] Starsector: a free (0-OP) missile option would become the default and remove loadout opportunity cost. — [Fractal Softworks forum, topic 13129](https://fractalsoftworks.com/forum/index.php?topic=13129.0)
- [Rule] Star Fleet Battles drones are limited ammunition per rack. Plasma is a recharging weapon that self-guides, so the firer can turn away and leave it. — [1d6chan SFB](https://1d6chan.miraheze.org/wiki/Star_Fleet_Battles) (fan wiki)
- [Community/design suggestion] A suggested design is "keep the target painted" guidance, like a laser-guided weapon. Firing before lock gives an unguided rocket, and the lock breaks on obstruction, range or leaving the targeting envelope (GTA's model). — [Empyrion Steam discussion](https://steamcommunity.com/app/383120/discussions/0/152390648096601269/); [TV Tropes](https://tvtropes.org/pmwiki/pmwiki.php/Main/MissileLockOn)

### Inferences
- The commitment levers that create real decisions are:
  1. A lock phase that exposes the shooter or is visible to the target.
  2. Guidance that depends on the shooter keeping line of sight or orientation after launch, which commits them to a course.
  3. Ammo scarcity that turns each launch into "now or save it."
  4. Slot or loadout cost.
- Scarcity has a known failure mode: defenders stall until the ammo is gone, and PD becomes worthless after the missiles run out. Mitigations seen in these sources include regenerating or recharging weapons (SFB plasma) and moderate capacity (Starsector's Expanded Missile Racks).

### Gaps
- No designer-side (Alex/Fractal Softworks) statement on Starsector's missile ammo philosophy was found; only forum players.

## 4. Persistence and chase: making pursuit interesting

### Takeaway
Pursuit is interesting when the missile has real physical limits (turn rate, speed, range or decay) that the defender can exploit by maneuvering, using terrain, decoys or shooting it down. The physical parameters are also the main tuning knobs.

### Cited Findings
- [Rule/Principle] Star Fleet Battles, official rules: "the primary characteristic of seeking weapons is that the target ship has an opportunity to outrun, evade, and fire at the weapon." Seeking weapons move at a fixed speed with turn mode 1. — [SFB Cadet Training Handbook (official PDF)](https://www.starfleetgames.com/SFB_Cadet_Rulebook.pdf), via search summary
- [Rule] SFB plasma torpedoes weaken with distance travelled, so running reduces damage. Phasers can shoot them down to reduce their strength. Drones have effectively infinite range but can be shot or tractored. Wild Weasel decoys and cloaking can make seeking weapons miss. A pseudo-plasma decoy torpedo looks identical to the real one until it hits. — [1d6chan](https://1d6chan.miraheze.org/wiki/Star_Fleet_Battles); [2d4chan](https://2d4chan.org/wiki/Star_Fleet_Battles) (fan wikis)
- [Rule] SFB counter-counterplay: the attacker closes in and tractors the target so it cannot run, then the torpedoes hit hard. — [1d6chan](https://1d6chan.miraheze.org/wiki/Star_Fleet_Battles)
- [Principle, designer] When Mongoose adapted SFB for A Call to Arms, they said running from seeking weapons "happens all the time in SFB" and "had to be possible" in their game. They turned it into an opposed crew-quality check, and plasma loses attack dice for long travel or phaser hits. — [Mongoose blog, "How We Beat Plasma"](http://blog.mongoosepublishing.co.uk/?p=52) (via search summary)
- [Design history] SFB plasma was "too unwieldy" as a seeking-only weapon, so a direct-fire Plasma Bolt mode was added. — [1d6chan](https://1d6chan.miraheze.org/wiki/Star_Fleet_Battles)
- [Principle] Game Developer space-shooter blog: launch homing missiles along the launcher's facing so they must turn toward the target. This "adds an element of skill" and gives a higher chance of dodging. — [Game Developer](https://www.gamedeveloper.com/design/2d-space-shooter-design-lessons)
- [Community/tech] Turn rate versus speed is a trade-off. Too slow does not feel like homing, and too fast gets trapped orbiting the target. Self-destruct timers are a natural limit. — [Empyrion discussion](https://steamcommunity.com/app/383120/discussions/0/217691032435098541); [GameDev.net, homing rockets](https://www.gamedev.net/forums/topic/332456-homing-rockets/3158104/)
- [Community] Missing is a feature: "if the player can't dodge a homing projectile, it wouldn't be a game." — [Make Games South Africa forum](https://makegamessa.com/discussion/5337/how-to-create-homing-missiles-in-game)
- [Community] Turn rate should let agile craft outmaneuver missiles that less agile craft cannot, which makes evasion a property of the platform. — [Empyrion discussion](https://steamcommunity.com/app/383120/discussions/0/217691032435098541)
- [Player guide] Ace Combat 7: evade by putting the missile at roughly 90 degrees to your flight path (beaming) and pulling high-G as it closes. Flares are few, so maneuvering is the primary defense, and lower-performance planes get more flares. — [Steam AC7 discussion](https://steamcommunity.com/app/502500/discussions/0/2277079183721884353/); [SkywardFM, Countermeasures in Ace Combat](https://www.skywardfm.com/post/hardpoint-countermeasures-in-ace-combat)
- [Critic] SkywardFM argues that the long absence of countermeasures defined Ace Combat's play style, because evasion is done by flying angles a missile cannot follow. — [SkywardFM](https://www.skywardfm.com/post/hardpoint-countermeasures-in-ace-combat)
- [Rule] Halo trade-off across games: Halo 2 rockets were slower but locked on, while Halo 3 rockets were faster with a bigger blast and no lock. Speed and guidance are traded against each other. — [Neoseeker Halo wiki](https://halo.neoseeker.com/wiki/Rocket_Launcher)

### Inferences
- The defender's options form a menu: outrun (speed or range limits), out-turn (turn-rate limits, with beaming as the key geometry), block (terrain or a body-block, as with Caitlyn), decoy (Wild Weasel, flares, pseudo-plasma), shoot down (PD/AMS/phasers), or tank. Offering several, each with its own cost, keeps evasion from being one solved move.
- Attacker counter-counterplay keeps it two-sided: SFB's tractor-then-plasma, MWO's NARC/TAG, and launching from close range to cut the defender's reaction time.

### Gaps
- No primary Ace Combat developer statements on missile turn rates or evasion tuning were found.

## 5. Keeping guns and direct fire relevant next to missiles

### Takeaway
Guns stay relevant when missiles have a cost that guns do not: limited ammo, lock time, defeatable by point defense or decoys, a minimum engagement envelope, or slow speed. The MWO example shows designers explicitly shifting reward toward direct-fire exposure.

### Cited Findings
- [Principle/Rule] MWO made AMS a "'soft' counter that reduces potential damage" and not "a hard counter that shuts down all missile play." AMS quirks were reduced when testing showed they "ended up shutting down missile play." Missile health is now tuned per launcher, and larger volleys are more vulnerable to AMS. — [MWO patch notes](https://mwomercs.com/news/2019/03/2251-patch-notes-141980-19mar2019)
- [Community] MWO argument: AMS gets skipped because the missiles it counters well (LRMs) are the weakest, while the strongest (SRM, MRM) overpower it. A counter that only hits a weak weapon is dead weight. — [MWO forums](https://mwomercs.com/forums/topic/284497-lrms-balance/) (via search summary)
- [Community] Starsector: missiles trade sustained combat for burst on demand, need no line of sight and cost almost no flux. Unlimited ammo "would be broken." Point defense and shields are "extremely effective" against them. — [Fractal Softworks forum, topic 11575](https://fractalsoftworks.com/forum/index.php?topic=11575.0); [topic 2722](https://fractalsoftworks.com/forum/index.php?topic=2722.0)
- [Community] Nebulous: Fleet Command players describe layered missile defense: softkill (decoys, EWAR), then hardkill (point defense guns, anti-missile missiles), then tanking. Small salvoes "struggle to penetrate" PD, and PD can be saturated. This makes salvo size a real decision. — [Steam guide: Missiles and PD](https://steamcommunity.com/sharedfiles/filedetails/?id=3271262068)
- [Rule] Halo 3 dropped rocket lock-on, giving faster rockets and bigger blasts. Fans attribute this to the Missile Pod and Spartan Laser covering anti-vehicle roles; that reasoning is unverified and not from the developers. — [Neoseeker](https://halo.neoseeker.com/wiki/Rocket_Launcher); [Bungie.net forum](https://www.bungie.net/en/Forums/Post/2747501)
- [Designer interview] Halo Reach: the Plasma Launcher is a charge weapon that fires up to four tracking rounds with a delay before they detonate. Armor Lock knocks off stuck explosives as a universal counter. — [Game Informer, Reach sandbox interview (2010)](https://gameinformer.com/b/features/archive/2010/03/31/exclusive-interview-on-the-halo-reach-sandbox)

### Inferences
- Guns are the "always available, no warning, no counter" option, and missiles are the "big, scarce, warned, counterable" option. Keep that asymmetry. If missiles become reliable and plentiful, guns become filler.
- Point defense must be a soft counter (MWO) and should threaten the weapons that matter, or it gets left out of loadouts.

### Gaps
- No designer source states explicit damage-per-ammo ratios between guns and missiles.

## 6. Turn-based: telegraphed threats and projectiles that persist across turns

### Takeaway
Into the Breach shows that showing the threat turns combat into a fair puzzle where "every death felt like your own fault." Star Fleet Battles is the longest-running turn-based homing model: seeking weapons are units that move each impulse and can be outrun, shot or decoyed. Frozen Synapse adds a UI caution: hidden reload or fire timing across turns is a known pain point.

### Cited Findings
- [Principle, designer] Justin Ma (Subset): "We wanted to make something where every death felt like your own fault," which led to telegraphed enemy attacks as a core mechanic. With telegraphs and no random attack options, the game "starts to feel like a puzzle." When you fail, "it's very clear how or why you failed." — [Game Developer, Road to the IGF: Into the Breach](https://www.gamedeveloper.com/game-platforms/road-to-the-igf-subset-games-i-into-the-breach-i-)
- [Principle, designer] Ma: weapons have multiple uses. The artillery's push side effect "is usually more impactful" than its damage. Redirecting a threat beats killing it. — [Game Developer](https://www.gamedeveloper.com/game-platforms/road-to-the-igf-subset-games-i-into-the-breach-i-)
- [Talk notes] Matthew Davis, GDC 2019 "Into the Breach Design Postmortem": small, meaningful numbers, minimal randomness and forecast enemy attacks. Showing each enemy's target and attack type limited which attacks could be presented clearly, and unclear weapons and enemies were cut. — [stevelilley.com talk notes](https://stevelilley.com/2019/04/12/gdc-2019-talks-into-the-breach-and-dead-cells/); [dev.to analysis](https://dev.to/_9848c5582063b42abecb7/into-the-breach-show-the-threat-not-the-answer-3kdm) (secondary)
- [Rule] SFB seeking weapons move at a fixed speed with turn mode 1 each turn. The target can outrun, evade and fire on them. Decoys and pseudo-torpedoes add uncertainty about which threat is real. — [SFB Cadet Handbook](https://www.starfleetgames.com/SFB_Cadet_Rulebook.pdf); [1d6chan](https://1d6chan.miraheze.org/wiki/Star_Fleet_Battles)
- [Critic] Frozen Synapse (simultaneous WeGo turns): rocket and sniper units have long reloads with no indicator, so players must guess how often they can fire across turns. — [TV Tropes, Frozen Synapse](https://tvtropes.org/pmwiki/pmwiki.php/VideoGame/FrozenSynapse) (via search summary)
- [Designer] Frozen Synapse's simultaneous planning means players predict opponents' moves instead of merely reacting to them. — [Game Developer, Road to the IGF: Frozen Synapse](https://www.gamedeveloper.com/design/road-to-the-igf-mode-7-games-i-frozen-synapse-i-)

### Inferences
- In a turn-based dogfighter, a missile in flight can be shown the way Into the Breach shows threats: its current position, its reachable envelope or likely path next turn given its turn rate and speed, and its remaining fuel or range. Then evasion is a planning puzzle, not a reflex. This follows SFB's seeker-as-unit model.
- Full telegraphing risks making evasion trivially solvable. SFB and Nebulous reintroduce uncertainty with decoys, and Frozen Synapse with simultaneous orders. Telegraph the missile's physics, and keep the question "is that missile real, or which one is coming for me" as the source of uncertainty if it is wanted.
- Always show reload or cooldown and ammo for both sides (the Frozen Synapse lesson).

### Gaps
- No designer writing was found on homing projectiles in modern digital turn-based or WeGo games (for example Battletech 2018 LRMs, Highfleet, or Attack Vector: Tactical). The BattleTech search returned nothing usable.
- The Mongoose blog and SFB Handbook were read only through search summaries, not fetched in full.
