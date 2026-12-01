# Missiles in Newtonian and turn-based / simultaneous-turn space combat games

Scope note: sources were searched and fetched on 2026-12-01. Developer/rulebook text is marked as such; forum and wiki claims are marked as player opinion or community estimates. Full Thrust missile rules were read directly from the rulebook PDF text (pdftotext extraction), so they are the most solid numbers here.

## Children of a Dead Earth: missile delta-v, thrust, guidance, why missiles miss, PD and lasers

### Takeaway
In CoaDE missiles are tiny rockets bound by the rocket equation: their edge is high acceleration, while capital ships have more delta-v but far less acceleration, so the defender's counter is to make missiles burn fuel chasing until they run dry. Point defence (mainly railguns) and missile salvos are described by the developer as roughly balanced, and missile guidance in game is admittedly "naive" for performance reasons.

### Cited Findings
- Developer: "Capital ships tend to have much more delta-v than drones and missiles, but much lower acceleration." (The Essence of Space Warfare, 2016-04-20) — [CoaDE blog, Warfare tag](https://childrenofadeadearth.wordpress.com/tag/warfare/)
- Developer: at long range dodging is easy: a small nudge when the enemy is 100,000 km away means a miss "by kilometers"; missiles are deadly because PD has "seconds or less" to respond at high closing speeds — [CoaDE blog, Warfare tag](https://childrenofadeadearth.wordpress.com/tag/warfare/)
- Developer: "the Rocket Equation governs just how effective missiles and point defense systems are"; the player chooses whether to send missiles "in a beeline" or "spend valuable delta-v dodging enemy point defense fire" (Misconceptions about Space Warfare, 2016-04-29) — [CoaDE blog, Warfare tag](https://childrenofadeadearth.wordpress.com/tag/warfare/)
- Developer: "Enormous salvos of missiles are effective at overwhelming CIWS systems"; PD and missiles are roughly balanced, "neither being a dominant strategy"; PD is power-limited by radiator mass — [CoaDE blog, Warfare tag](https://childrenofadeadearth.wordpress.com/tag/warfare/)
- Developer: orbits deep in a gravity well force both sides to spend significant delta-v to intercept or evade — [CoaDE search snippet of Misconceptions post](https://childrenofadeadearth.wordpress.com/tag/warfare/)
- Developer: range bands: missiles/drones dominate long range ("given enough delta-v, they can go anywhere a capital ship can go"), projectile guns mid range, lasers short range; fleets of missiles/drones can be used as active "mines" to push the enemy into bad orbits as they avoid spending delta-v (Space Guns, 2016-06-14) — [Space Guns](https://childrenofadeadearth.wordpress.com/2016/06/14/space-guns/)
- Developer: railguns are the main PD vs missiles/drones; lasers are better vs drones (exposed weapons, radiators, nozzles); a laser battery can handle "tens of smart rounds but not thousands" of bullets; vs PD you either saturate with many tiny projectiles or send heavily armoured, high-delta-v missiles (What to Shoot?, 2016-06-24) — [CoaDE blog, Warfare tag](https://childrenofadeadearth.wordpress.com/tag/warfare/)
- Developer: missiles resist lasers with thick plating; lasers "suffer from diffraction. Badly." — [CoaDE blog, Warfare tag](https://childrenofadeadearth.wordpress.com/tag/warfare/)
- Developer: nukes are near-contact weapons (effects fall off fast); conventional explosives in vacuum mostly just "blast a thin layer of gas", so explosives are used to burst shrapnel/flak before impact — [CoaDE blog, Warfare tag](https://childrenofadeadearth.wordpress.com/tag/warfare/)
- Developer: testing showed pointed-nose flak missiles surviving PD at "10x the rate of the nuclear missiles"; all missile noses were then made pointed (Raw Steel, 2016-08-04) — [CoaDE blog, Warfare tag](https://childrenofadeadearth.wordpress.com/tag/warfare/)
- Developer (qswitched): in-game guidance is "naive", no numerical integration; better algorithms exist but "None of them are enabled in game for one reason, and that is performance" (100+ missiles) — [CoaDE forum, Missile Guidance](https://childrenofadeadearth.boards.net/thread/205/missile-guidance)
- Player estimates (not official): stock missiles ~1.5 km/s delta-v at ~3 g, effective range ~38 km from a standstill; one player designs for ~60 km with a 30 s burn using ~3.5 km/s at ~5 g; "controlled homing" burns until ~400 m/s remains then coasts; missiles become duds at zero delta-v; a 10 km/s / 36 g missile arrived at 6-8 km/s with little left for terminal correction — [CoaDE forum, Missile Guidance](https://childrenofadeadearth.boards.net/thread/205/missile-guidance)
- Player design split (opinion): high-g (50 g+) low-delta-v missiles with cautious homing vs low-g (<20 g) high-delta-v missiles with full homing — [CoaDE forum, Missile Guidance](https://childrenofadeadearth.boards.net/thread/205/missile-guidance)
- Player guide: suggests terminal damping delta-v 1.25 and boost delta-v ~50-60 as starting tuning values (units as in the game's missile designer; unverified meaning) — [Missile construction and tuning guide](https://childrenofadeadearth.boards.net/thread/3414/missile-construction-tuning-guide)
- Steam players: missiles are counted as disabled when they run out of delta-v — [Steam discussion](https://steamcommunity.com/app/476530/discussions/0/2666627242538852708/)

### Inferences
- The core tactical loop is a fuel duel: missile acceleration vs target delta-v reserve, plus a terminal-reserve budget the missile must keep for final correction. A turn-based game can expose this as "missile delta-v remaining" and "target can dodge X per turn".
- "Most missiles miss" in CoaDE comes from (a) early burns being wasted by small target nudges at long range, (b) running out of delta-v, and (c) PD saturation math, not from a to-hit die.

### Gaps
- No developer-published per-missile stock delta-v/thrust tables found; numbers above are player estimates.
- Fan wiki "Strategies and Counters" returned HTTP 402 and could not be read.

## Attack Vector: Tactical (Ad Astra): vector movement, seekers, evasion across turns

### Takeaway
AV:T uses true vector movement with thrust accumulating turn to turn; missiles ("seekers") are abstracted as packets with a vector and an arrival time rather than counters on the map, and the target dodges them by thrusting or kills them with Zone Defense. I could not read the actual seeker rule numbers.

### Cited Findings
- Rules cover momentum movement, vectors and orientation, "beam- and seeker-based weapons", power and waste heat; 3-D handled with the AVID and RALT play aids — [Wikipedia, AV:T](https://en.wikipedia.org/wiki/Attack_Vector:_Tactical)
- Tutorial: thrust accumulates turn to turn ("Asteroids"-style), movement is segmented (hexes per segment), Resolve Thrust happens before Movement — [AV:T Tutorial PDF](https://adastragames.squarespace.com/s/AVT_Tutorial.pdf) (via search snippet; full PDF exceeded fetch size limit)
- Rule section list: F1.0 Handling Seeking Weapons; F2.0 Defending Against Seeking Weapons; F2.1 Evading Seeking Weapons; F2.2 Zone Defense; F2.3 Generating Zone Defense Points; F2.4 Escort Zone Defense — [AV:T Tutorial PDF](https://adastragames.squarespace.com/s/AVT_Tutorial.pdf) (search snippet)
- Reviewer: the missile is "a slow seeking weapon, but still faster than a starship"; the target receives a card saying X projectiles come from direction Y and arrive in Z segments unless it manoeuvres and/or shoots them down; Combat Thrust 1 = 1/4 g; most warships pull thrust 3+ "and need to in order to dodge seeking weapons"; freighters can't, so the tactic is to salvo seekers at the freighter and ignore the escort — [TMP review](http://theminiaturespage.com/boards/msg.mv?id=24133)
- BGG user: missiles "are abstracted into packets with vector headings and then you calculate for intercept. The missiles never actually get placed on the map." — [BGG/AV:T search summary](https://boardgamegeek.com/thread/591431/what-is-your-experience-with-vectored-movement-in)
- In the AV family, the velocity marker sits ahead of the ship (where it will be next) — [BGG vector movement thread](https://boardgamegeek.com/thread/591431/what-is-your-experience-with-vectored-movement-in)
- AV:T 1.5 rewrote seeker rules (same mechanics, more examples); added EMP warheads, counterfired nukes, counterfired coilguns as anti-seeker defences; removed the Zone Defense particle-beam aggregation cap; missiles check reliability depending on how long the ship has been deployed — [star-ranger.com AV notes](https://www.star-ranger.com/AttackVector.htm)
- Play report: zone defence overstretched by coilgun salvos let 10 shells hit; result heavily dice dependent — [BGG play report](https://boardgamegeek.com/thread/977418/first-face-face-game)
- Reviewer: kinetic damage scales with relative velocity at impact; missiles are "a nightmare to learn" compared with coilguns (opinion) — [SpaceBattles review](https://forums.spacebattles.com/threads/attack-vector-tactical-review.128077/)
- Designer Ken Burnside (on SITS 2.0): weapon delays plus incremental movement mean "there's always an important fire/no fire decision" — [BGG SITS review thread](https://boardgamegeek.com/thread/196937/review-of-sits-20)

### Inferences
- AV:T's "warning card with arrival segment" is a direct model for a multi-turn missile: the target knows the threat and its ETA, and the decision is whether to spend thrust to dodge, spend power on zone defence, or accept the hit.

### Gaps
- Seeker thrust, endurance, zone-defence point generation and to-hit numbers not found (rulebook PDF too large to fetch; no web summary has them).
- Squadron Strike missile/drone rules: no source found beyond its ship movement page ([Ad Astra Squadron Strike](https://www.adastragames.com/squadron-strike)).

## Tabletop: Full Thrust, Battlefleet Gothic, Starfire, Silent Death, etc.

### Takeaway
Full Thrust models missiles as "fire to a point, then home if a target is within radius after movement", with an optional multi-stage missile that persists across turns; it explicitly shrinks the homing radius under vector movement because vector ships are too predictable. Battlefleet Gothic torpedoes are persistent straight-line markers moving 30 cm per turn that act as area denial.

### Cited Findings
Full Thrust: Cross Dimensions v1.2 (2021 fan-official rules, read from PDF text):
- Turn order: orders written simultaneously, then "3. Launch missiles" (alternating by ship, initiative loser first), ships move, then allocate missile attacks, fighters vs missiles, PD and missile/fighter attacks, then ship fire — [FT:XD v1.2](https://laranzu.id.au/fullthrust/rules/ftxd-us.pdf)
- Launch: place a salvo counter at the intended aim point up to 24 MU (36 MU for extended range) within fire arcs; marker stays while all ships move; if an enemy is within 6 MU after movement, the missile attacks the closest; otherwise "the missile launch was wasted" — [FT:XD v1.2](https://laranzu.id.au/fullthrust/rules/ftxd-us.pdf)
- Vector option: "we strongly suggest reducing the attack radius of missiles from 6 MU to 3 MU ... this will prevent the missiles becoming too accurate against the more predictable manoeuvre envelope of a vector movement ship"; mixed games use 6 MU vs cinematic and 3 MU vs vector ships — [FT:XD v1.2](https://laranzu.id.au/fullthrust/rules/ftxd-us.pdf)
- Design intent: missiles are like anti-ship cruise missiles "fired to where the target is expected to be, fly for some time, and finally search for a target"; they are "slower than beams or torpedoes, so fast target ships may be able to dodge the missiles entirely" — [FT:XD v1.2](https://laranzu.id.au/fullthrust/rules/ftxd-us.pdf)
- PD vs salvo (6 missiles nominal): defender allocates PD first, then attacker rolls D6 = missiles actually on target; each PDS D6 kills 1 on 4-5, 2 on 6 with reroll; beam-1 or fighter kills 1 on 5-6 (reroll 6); scattergun = 4 PDS dice; overkill is wasted; with no defence at least one missile always gets through — [FT:XD v1.2](https://laranzu.id.au/fullthrust/rules/ftxd-us.pdf)
- Heavy missile: PDS kills on 5-6, beam-1/fighter on 6; damage 3D6; salvo missiles 1D6 each; standard screens do not affect missiles; fighter killing a missile dies on a further 6 — [FT:XD v1.2](https://laranzu.id.au/fullthrust/rules/ftxd-us.pdf)
- Magazines: SMR one-shot racks; SML fires one salvo per turn from magazine (mass 2 per standard salvo, 3 per ER); no resupply in battle — [FT:XD v1.2](https://laranzu.id.au/fullthrust/rules/ftxd-us.pdf)
- Optional multi-stage missiles: +2 mass, double cost, +24 MU range and +1 turn "duration"; marker placed 16-24 MU out on launch turn with a facing; if no target within 6 MU it persists and next turn is re-placed 16-24 MU within its 60-degree front arc, must move at least 16 MU each turn; while in flight it can be shot by fighters or ships with ADFC and PD — [FT:XD v1.2](https://laranzu.id.au/fullthrust/rules/ftxd-us.pdf)
- Full Thrust Remixed (2008) uses the same salvo concept and magazine masses — [FT Remixed](https://laranzu.id.au/fullthrust/rules/ftremixed-us.pdf)

Battlefleet Gothic (tabletop):
- Torpedoes are markers that move a set distance (usually 30 cm) every turn in a straight line, moved in both players' ordnance phases; misses keep moving; at long range they are "more useful for limiting enemy movements than actually attacking" — [TV Tropes BFG](https://tvtropes.org/pmwiki/pmwiki.php/TabletopGame/BattlefleetGothic); [BFG reference sheet](https://tesera.ru/images/items/1812362/bfg_refsheet.pdf)
- Turrets hit torpedoes on 4+, each hit removes one torpedo; turrets fire at torpedoes or attack craft, not both; shields don't stop torpedoes; salvos passing through blast markers die on a 6 — [BFG reference sheet](https://tesera.ru/images/items/1812362/bfg_refsheet.pdf); [BFG 2010 FAQ](https://rr30k.com/wp-content/uploads/2020/04/BFG_2010_FAQ.pdf)
- Optional variants: seeking torpedoes turn up to 45 degrees per ordnance phase toward the nearest enemy (lost to blast markers on 5-6); short-burn torpedoes move 40 cm but run out of fuel on a 6 after moving — [BFG Additional Rules Compendium](http://yenlowang.free.fr/warhammer-forum/BFG/BFG%20Additional%20Rules%20Compendium%20V.%201.0.pdf)

### Inferences
- Two clean persistent-missile models: FT multi-stage (re-aim within a forward arc each turn, minimum move, homing radius) and BFG (fixed-speed straight marker, optional limited turn rate per turn, random fuel-out). Both make missiles a board-control tool across turns, not just damage.
- FT's "defender commits PD before knowing how many missiles are on target" adds a hidden-information allocation decision.

### Gaps
- Starfire, Silent Death, Mobile Frame Zero missile rules: not researched within the tool budget; no sourced data here.

## Video games with missiles: Highfleet, BFG: Armada, Starsector, Terra Invicta, Homeworld

### Takeaway
Real-time games mostly balance missiles by limited ammo + PD vulnerability + no power/heat cost (Starsector, Terra Invicta). Highfleet's interest is the sensor/countermeasure game (radar on/off, ARM, flares, seeker cones). Terra Invicta splits missiles (many, low delta-v) from torpedoes (few, high delta-v) explicitly along the delta-v axis.

### Cited Findings
Terra Invicta:
- Missiles/torpedoes do high damage and chase the target but are very susceptible to PD and limited by small magazines; they produce no waste heat and use no power; a PD hit must do (warhead mass / 10 kg) damage to kill one — [Terra Invicta official wiki, Spaceships](https://wiki.hoodedhorse.com/Terra_Invicta/Spaceships)
- Player view: missiles = numbers, rapid launch, low delta-v (good for saturating PD); torpedoes = lots of delta-v (good from non-manoeuvring platforms) but launched slowly so PD gets more time — [Steam discussion](https://steamcommunity.com/app/1176470/discussions/0/761807530749917415/)
- Doctrine guide: overwhelm PD with torpedo volleys whose superior delta-V lets them track evasive alien ships; 40 mm PD good vs kinetics, poorer vs missiles — [TI wiki combat doctrines](https://wiki.hoodedhorse.com/Terra_Invicta/Help:Gameplay_Guides/Combat_Doctrines_for_various_stages_of_the_game)
- Dev Diary #18: pre-combat blind delta-v bid decides who sets engagement terms; a bold captain may close to point-blank so PD gets few shots — [Pavonis dev diary #18](https://www.pavonisinteractive.com/phpBB3/viewtopic.php?t=29439)

Starsector:
- Missiles cost no flux and usually do more damage; compensated by limited ammo and being shootable by PD or incidental fire — [Starsector wiki, Weapon](https://starsector.wiki.gg/wiki/Weapon)
- Harpoon MRM (v0.98a): range 2500, ammo 3, 750 HE damage, speed 300, flight time 12.5 s, turn rate 30 deg/s, missile HP 150; frigates can often dodge the first run; AI uses it as a finisher — [Starsector wiki, Harpoon](https://starsector.wiki.gg/wiki/Harpoon_MRM)
- Developer Alex: Gorgon DEM has shorter range than Harpoon but is "harder to stop with point-defense, because it doesn't need to get all the way in to deal its damage" — [Fractal Softworks blog, 2022-04-30](https://fractalsoftworks.com/2022/04/30/uniquifying-the-factions-part-2/)

HighFleet (not Newtonian; missiles fly on the strategic map in real time):
- Tactical missiles use SARH while you track the target, ARH otherwise; fired blind they switch on their radar 100 km before the aim point with a 75 km, 90-degree cone; own missiles can lock each other (space them 75 km); Kh-15 anti-radiation missiles may turn around on you if your radar/jammer is on; jammer floods radars within 4000 km; flares (ASO-75) decoy heat seekers "highly likely" but not guaranteed and you should move away; R-9 AA missiles auto-lock incoming missiles — [HighFleet wiki, Armament](https://highfleet.fandom.com/wiki/Armament); [HighFleet manual](https://cdn.cloudflare.steamstatic.com/steam/apps/1434950/manuals/HighFleetManual.pdf?t=1627748221); [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=2580804883)

Battlefleet Gothic: Armada:
- Torpedoes fire along current heading (no point target), fly straight until leaving map or hitting any ship; only Tau/boarding torpedoes turn; turrets engage within 1,250 with ~10% kill test per turret; turrets lost proportional to hull damage, making torpedoes finishers; minimum arming distance (Armada 2: under 1000 no damage); player tip: fire near minimum range because at long range the enemy dodges — [Steam Armada 101](https://steamcommunity.com/app/363680/discussions/0/1457328927834606989/); [2d4chan](https://2d4chan.org/mediawiki/index.php/Battlefleet_Gothic_Armada); [Steam Armada 2 thread](https://steamcommunity.com/app/573100/discussions/0/1749024748629130147/)

### Inferences
- Across games, the recurring balance levers are: ammo cap, PD saturation, missile HP vs PD damage, delta-v vs launch rate, minimum arming range, and standoff warheads that cut PD exposure time.

### Gaps
- Homeworld missile mechanics, Frozen Synapse missile analogue, and KSP combat mods (e.g. BDArmory) not researched; no sourced data.

## Design writing on missiles in hard sci-fi (Atomic Rockets / Project Rho)

### Takeaway
Atomic Rockets frames hard-SF combat as a missile-vs-laser balance: lasers improve as missiles close, missiles answer with jinking (which costs propellant, sensors and mass) or standoff warheads; kinetics scale with relative velocity and nukes only kill at very short range.

### Cited Findings
- Matter Beam: settings hinge on missile vs laser dominance; "Make lasers too powerful, and they make mass missile attacks uneconomical"; missiles must track to impact while lasers grow more effective as missiles close — [Atomic Rockets, Conventional Weapons](https://www.projectrho.com/public_html/rocket/spacegunconvent.php)
- Jinking is the missile counter to lasers but needs thrusters, propellant and sensors surviving to terminal, making missiles heavier and easier to track; Casaba-howitzer standoff warheads (example 100 kg, 10 kt, ~16 km range) avoid the terminal laser zone — [Atomic Rockets, Conventional Weapons](https://www.projectrho.com/public_html/rocket/spacegunconvent.php)
- Kinetic damage depends on relative velocity: 0.1 kg at 7 km/s = ~2.45 MJ; kinetics can't be jammed and are cheaper than missiles — [Atomic Rockets, Conventional Weapons](https://www.projectrho.com/public_html/rocket/spacegunconvent.php)
- Nuclear: ~80% yield as soft X-rays, ship damage range under ~1 km; a kinetic of 100 kg+ is almost as lethal as a same-size nuke; nukes are bigger and easier to target — [Atomic Rockets, Conventional Weapons](https://www.projectrho.com/public_html/rocket/spacegunconvent.php)
- Decoys/flares only make sense on combat timescales; active radar gives radar-homing missiles something to home on — [Atomic Rockets, Detection](https://www.projectrho.com/public_html/rocket/spacewardetect.php)

### Inferences
- For a turn-based game, "terminal jink delta-v" and "time inside PD/laser envelope" are the two variables these writers treat as decisive.

### Gaps
- Atomic Rockets' dedicated missile/torpedo page and Rocketpunk Manifesto missile essays were not fetched (page sizes and tool budget); only the conventional-weapons and detection pages were partly read.
