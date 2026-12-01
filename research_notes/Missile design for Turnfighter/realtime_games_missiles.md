# Missile design in real-time combat games: what missiles do, how players are warned, how they are defeated, what they cost

Source-quality tags used below: **[DATA]** = game data tables, data-mined values or decompiled code; **[DEV]** = developer or official statement or manual; **[COMM]** = community wiki or guide (practical, usually reliable on mechanics); **[PLAYER]** = forum opinion. Most web pages were read through search-result summaries or a fetch summariser, not as raw pages. Several primary pages blocked fetching (hard-light.net weapons.tbl wiki: 403; Nexus Mods: 403; Steam guide: 429). Numbers that came only through a summary are marked "(via summary)".

## Ace Combat series: missile speed and turn vs the player, the dodge loop, missile alert, why guns stay relevant

### Takeaway
Ace Combat's standard missile is deliberately turn-limited and heat-seeking ("targets the engine"). It hits a target that is flying away or already on its path and misses one that crosses or breaks across it. The dodge is a timed hard turn (High-G turn) when the warning tone speeds up, and the price of that turn is lost speed. Lock range is about 4.5 to 7 km per the data-mined tables. No developer statement explaining the design was found.

### Cited Findings
- [DATA, via summary] AC7 internal weapon fields include `LifeTime`, `LockonRange` (unit = 10 × metres), `LockonAngle`, `MaxRotationAngle`, `MaxHomingAngle`, `HomingDelayFromStart`, `ReducedHomingDuration/RotationAngle`, `HomingForesightAmount`, `IgnitionInitialSpeed`, `Damage`, `LoadTime`. In single player the QAAM has LifeTime 9 s, HomingDelayFromStart 0.25 s, LockonRange 6,000 m and LockonAngle 55°. In multiplayer the QAAM has LifeTime 7.5 s, delay 0, 6,500 m and 45°. Other (unnamed in the snippet) missiles have lock ranges of 4,500 to 7,000 m, and one has a lock angle that goes from 32.5° to 16° in multiplayer — [Nexus: Multiplayer Weapon Stats for Singleplayer Mode](https://www.nexusmods.com/acecombat7skiesunknown/mods/3633) (page itself returned 403; values from the search summary).
  - Design-relevant: the parameter set itself tells you how AC builds a missile. It has a homing *delay* after launch, a turn cap (`MaxRotationAngle`), a seeker gimbal (`MaxHomingAngle`), a phase of reduced homing, and a lead/"foresight" amount. Multiplayer shortens the life and narrows the lock cone, so PvP missiles are deliberately weaker.
- [COMM/PLAYER] Standard missiles "can't turn sharply". They miss a fast target coming toward them unless they are already in its path, they must turn harder and harder near the target, and enemies that are too close or moving directly sideways exceed the turn limit. "The standard missiles do not target the planes, they target their engines." — [Steam: nugget's guide to AC7](https://steamcommunity.com/sharedfiles/filedetails/?id=2255699949) (via search summary).
- [PLAYER] A MiG-31 at top speed is "almost as fast as standard missiles". Missile speed and steering upgrade parts are seen as near mandatory, and multiplayer missile parts "make a massive difference" — [GameFAQs AC7 boards](https://gamefaqs.gamespot.com/boards/184015-ace-combat-7-skies-unknown/77867494) (via summary).
- [COMM] High-G Turn (added in AC6): you press accelerate and decelerate together to turn tighter at a large cost in speed, and holding it can stall you. Players time it for when the missile-warning beep speeds up — [Ace Combat Wiki: High-G Turn](https://acecombat.fandom.com/wiki/High-G_Turn); [note.com beginner tips](https://note.com/spacedog/n/n0d8f0e4b2cd4?hl=en) (via summary).
- [PLAYER] Counter-view: an ordinary turn of about 45° is often enough. Spamming High-G turns leaves you slow and open to the follow-up missile, so "keep your energy high" is the main defence — [GameFAQs: avoiding missiles](https://gamefaqs.gamespot.com/boards/184015-ace-combat-7-skies-unknown/77870461) (via summary).
- [PLAYER] The QAAM (special weapon) has a lock angle close to 180° and loops around when it misses, which makes it the strongest homing missile. It is a limited-ammo special slot, not the standard missile — [Steam AC7 discussion](https://steamcommunity.com/app/502500/discussions/0/3497635239428569249) (via summary).
- [DEV] Kono (AC brand director) on Assault Horizon: "the user needs to feel the sensation of shooting and destroying". He also said that in Ace Combat "you only shoot missiles or machine guns" to communicate — [Game Developer interview](https://www.gamedeveloper.com/design/interview-the-future-of-i-ace-combat-i-starts-here).
- [DEV] Kono on AC8 (2026): "we couldn't just give players a plane which can use as many missiles as possible", so they added standard missiles plus a choice of two special weapons — [Geek Culture interview](https://geekculture.co/ace-combat-brand-director-kazutoki-kono-interview/) (via summary).
- [DATA, older titles, PLAYER-measured] Ace Combat Infinity standard missile lock was about 9,000 and QAAM about 11,000 (units unclear). Joint Assault lists a 1,500 m lock — [GameFAQs AC Infinity](https://gamefaqs.gamespot.com/boards/723578-ace-combat-infinity/75987706) (via summary).

### Inferences
- The AC dodge loop rests on three things: (1) a hard cap on missile turn rate, (2) missile speed only modestly above fighter speed, so the closure is slow and the player can see it coming, and (3) an audio warning whose tempo tells the player *when* to act. The player's cost is energy, so dodging feeds into the next fight. This all fits the data-mined fields, but no developer statement confirms the intent.
- Missiles stay "dominant" because the player carries a huge magazine (the arcade convention). They stay "dodgeable" because the cap on missile turn plus the High-G turn lets the target out-turn the missile in the last second.

### Gaps
- Exact standard missile speed, turn rate and damage per aircraft could not be read (Nexus 403; no public spreadsheet found).
- No developer source explains *why* the missile was tuned to be dodgeable, how guns are kept relevant, or the missile-alert design. That guns are relevant at close range and against crossing targets (because missiles fail there) is my inference from the turn-limit findings, not a cited statement.

## DCS World and Falcon BMS: missile defence as a player skill

### Takeaway
In the simulators the missile is beaten mainly by **energy and geometry**, not by a button. You turn the shooter to your 3/9 line to break Doppler tracking (the notch), turn away to make the missile chase you until its motor is spent (drag or kinematic defeat), and use chaff or flares as a probabilistic extra. Warnings are uneven by design: radar missiles show on the RWR, and IR missiles usually give no warning, so pre-flaring and keeping visual watch become skills.

### Cited Findings
- [COMM] Notching: put the radar or missile at 3 or 9 o'clock. Closure goes to roughly zero, so a Doppler radar filters you out. A true notch needs ground behind you; level with or above the shooter you are only "beaming", which helps kinematically but does not break the lock. It works best at medium to long range and gets worse as the shooter closes — [Steam DCS: Evading Fox-3s and Fox-1s](https://steamcommunity.com/app/223750/discussions/3/4520010992001344873/); [Lets Fly VFR DCS guide](https://letsflyvfr.com/the-ultimate-dcs-world-air-combat-guide/).
- [COMM] In DCS, chaff is a dice roll on each release. One player reported that a perfect notch with all their chaff never broke an AIM-120's lock. Another said the AMRAAM resists chaff and that its weakness is jamming — [Steam DCS thread](https://steamcommunity.com/app/223750/discussions/3/4520010992001344873/) (via summary) [PLAYER].
- [COMM] Kinematic defeat: once the motor burns out the missile has limited energy, so you stretch it out, then turn back toward it when it can no longer keep up. Turning cold (away from the shooter) bleeds its energy. F-pole: turn 45° after the launch. Crank: turn 45 to 60° while keeping the target inside your radar gimbal — same Steam thread (via summary).
- [COMM] Lets Fly VFR DCS guide:
  - F-pole: lock, turn 45° and hold about 10 s, then turn back and fire.
  - Dive/reverse: make the missile lead out in front of you, wait about 10 s, then reverse. The missile "lacks the energy to change direction".
  - Flares: pre-flare and reduce power, so the afterburner is not the hottest object.
  - IR missiles normally give no warning in DCS.
  - With track-while-scan (TWS), an AIM-120 shot may not show as a lock at all.
  - Altitude matters for missile range: an AIM-120 reaches about 15 mi low and up to about 50 mi when launched fast and high.
  - "No guarantee in DCS."
  - Source: [Lets Fly VFR](https://letsflyvfr.com/the-ultimate-dcs-world-air-combat-guide/).
- [COMM/PLAYER] BMS forum procedure:
  - Fly to the notch using the RWR, run a chaff program and assess the missile.
  - "A missile guiding on you will stay in roughly the same position, while a missile which has become decoyed should start to track rearwards on the canopy." This is the constant-bearing tell.
  - Then weave, dragging the missile between your 5 and 7 o'clock.
  - Evading an AIM-120 fired from dead 6 o'clock is possible with speed and lift-vector placement, "but not easily".
  - Source: [Falcon BMS forum: SAM/AA Missile Defense Techniques](https://forum.falcon-bms.com/topic/3170/sam-air-to-air-missile-defense-techniques) (via summary).
- [DEV] BMS manuals: the RWR must be set up, with the MSL LAUNCH indicator checked and the RWR in diamond float mode, "or it won't warn you properly". The F-15C TO shows time-to-impact (TTI) with an M/H prefix when the missile will go active right after launch — [BMS 4.37 Training Manual](https://cdn.falcon-bms.com/docs/4.37/BMS-Training-Manual.pdf); [TO 1F-15C-34-1-1 BMS](https://cdn.falcon-bms.com/docs/4.38/TO%201F-15C-34-1-1%20BMS.pdf) (via summary).
- [COMM] BMS 4.38: watch for launch cues (RWR tones, spikes, TWS-to-lock transitions), and "don't beam too soon — wait for missile launch or Pitbull". On offence, keep the lock until pitbull to support your missile — [Lets Fly VFR BMS guide](https://letsflyvfr.com/mastering-air-to-air-combat-in-falcon-bms-4-38-f-16-viper-weapons-tactics-guide/) (via summary).

### Inferences
- The sim missile fight is a **timing and geometry puzzle across phases**: before launch (WEZ, staying out of range), after launch with a supported missile (shooter must keep the lock, so cranking matters), at pitbull (the missile goes autonomous), and the end-game (notch or last-ditch turn). Each phase has its own cue, so the defender always has a decision to make.
- Missile energy creates a *range* dimension. The same missile is lethal close in and beatable far out, and the player beats it by spending time and distance rather than with a reflex.
- The lack of warning against IR missiles is a deliberate asymmetry that turns visual watch and pre-flaring into a skill. It is also the source of complaints (see War Thunder).

### Gaps
- No ED or BMS developer statement on Doppler-gate or chaff probability models was found. The specific missile speeds, G limits and burn times for AIM-120 or AIM-9 in DCS/BMS were not retrieved.

## Nebulous: Fleet Command: missiles vs point defence, programming, salvos (local reverse-engineering notes + decompiled source + wikis)

### Takeaway
NFC makes missiles a *planning* weapon. You build the missile (engine balance between speed, flight time and manoeuvre; seeker type; avionics with waypoints, terminal weave or corkscrew, hot launch), program its path before launch, and time salvos so they arrive together and saturate PD. The defence is layered: softkill first (decoys, jamming), then hardkill (PD turrets clustering and prioritising threats by time-to-impact, plus anti-missile missiles). Seekers that lose their track or comms fail in specific, exploitable ways.

### Cited Findings
- [DATA, local decompile, checked this session] Flight phases are `Drift, Pushoff, Cruise, Search, Seek, Dead, LaunchFailure` — `C:\Users\tremu\claude\nebulous_re\src\Nebulous\Munitions\MissileFlightPhase.cs:3-11`.
- [DATA, local, checked this session] Terminal manoeuvres enum is `None, Weave, Corkscrew`. Avionics defaults are `_evasionStartDistance = 200f` and `_evasionEndDistance = 20f` (game units; the stat display multiplies distance by 10 to get metres, so about 2,000 m to 200 m). There are `HotLaunch`, `SelfDestructOnLost` and a `DefensiveDoctrine` setting, and the avionics cost memory and per-manoeuvre points — `...\Munitions.ModularMissiles.Descriptors.Controls\BaseAvionicsDescriptor.cs:10-56`; metres conversion `...\MissileEngineDescriptor.cs:158`.
- [DATA, local, checked this session] Engine: each engine has a three-way balance (`BalanceSpeed`, `BalanceTime`, `BalanceManeuver`) that lerps speed, flight time per size increment and thrust between min and max values. Before ignition the turn rate gets a ×2 multiplier (`_preIgnitionTurnRateMultiplier = 2f`), and `GetTrueMaxRange` and `GetMaxTurnAcceleration` are derived from these — `...\MissileEngineDescriptor.cs:49-158`.
- [DATA, local] PD controller (`Ships/PointDefenseController.cs`, 1,896 lines):
  - It clusters threats within 50 units (`_threatClusterEpsilon = 50f`, line 497/623).
  - It computes per-target `TimeToImpact = range / closing speed` (line 1258) and sorts by it.
  - It tasks turrets per cluster, with a decoy-aware flag (line 1296).
  - The Mk20 'Defender' PDT has traverse/elevation 100, FC range 250 units, accuracy 0.1 and 20 mm ammo.
  - Tracers are visual only (raycast hits).
  - The controller counts `TotalMissileThreats` vs `TotalMissilesEngaged`, but no player saturation UI was found.
  - Source: `C:\Users\tremu\claude\nebulous_re\NFC-REFERENCE.md` line 42.
- [DATA, local] Seeker behaviour:
  - Command-guided missiles need a Tracked or Locked track for the whole flight; losing it makes them "useless", and comms jamming cuts their guidance.
  - Active-seeker missiles can be fired at positions, tracks or even jamming bearings; the seeker turns on at the last waypoint.
  - Home-on-jam seekers steer at the strongest jammer, and anti-radiation seekers home on emissions.
  - Source: `C:\Users\tremu\claude\nebulous_re\NFC-INFOWAR.md` lines 68-69, 130, 339-340, 388, 426-429.
- [COMM] Two guidance types: Direct (straight line) and Cruise (waypoints, then the seeker activates). Hot launch is useful for salvo spacing. Terminal manoeuvres improve PD penetration: Weave costs 1 pt and Corkscrew 3 pts. They run only while the seeker holds the target. Command-seeker missiles start them at 4,000 m — [Official NFC wiki: Missiles](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Missiles); [NEBFLTCOM wikidot](https://nebfltcom.wikidot.com/mechanics:missiles) (via summary).
- [COMM] Programming time = base time / programming speed (e.g. 20 s / 1.35 = 14.8 s). Time-on-target strikes use back-and-forth waypoints so that several salvos arrive together — [NEBFLTCOM wikidot](https://nebfltcom.wikidot.com/mechanics:missiles); [Steam: time-on-target guide](https://steamcommunity.com/sharedfiles/filedetails/?id=3088054148) (via summary).
- [COMM/PLAYER] Terminal manoeuvres that add path length can backfire against hitscan PD such as Aurora or Grazer — [NamuWiki NFC Missile](https://en.namu.wiki/w/NEBULOUS:%20Fleet%20Command/%EB%AF%B8%EC%82%AC%EC%9D%BC). A forum user says a torpedo needs more than 3.2 G plus corkscrew to get past defender or Pavise PD (via summary) [PLAYER].
- [COMM] Defence doctrine: don't try to shoot every missile down; softkill (decoys, jamming) first, then PD on what remains. Your own missiles can also scout, because PD fire reveals the defender's position — [Highscore's Better Guide to NFC](https://steamcommunity.com/sharedfiles/filedetails/?id=2556596778) (via summary).

### Inferences
- NFC is "tactical" because missiles are **designed and programmed** in advance (approach angle, arrival time, seeker activation point), and the defence is a **resource and attention budget** (PD turret-time per cluster, decoys, jammers). Both sides make decisions minutes before impact. Salvo size against PD channel capacity is the core trade.
- The terminal-manoeuvre window (about 2,000 to 200 m by default) is a clean, tunable "evasion band" idea that could be reused.

### Gaps
- Stock missile speeds and G values for specific missiles were not dumped this session (the code only gives the formulas). The Steam "Guide to Missiles and Point Defense" could not be fetched (HTTP 429).

## Space sims: Elite Dangerous, FreeSpace 2, Tachyon, Star Citizen (seekers, lock, countermeasures, ammo, dumbfire vs homing)

### Takeaway
Space sims manage missiles with **lock-time gates, a choice between seeker types, small magazines and a countermeasure dice-roll**. In FreeSpace 2, heat-seekers fire without a lock but are easier to decoy, and aspect missiles need a lock (about 2 to 3 s) but don't lose it when the target leaves the view cone. Dumbfires are fast with short range. Elite makes seekers slow, low-ammo and stoppable only by ECM or point defence (chaff does nothing). Star Citizen showed what goes wrong when missiles are easy to fire and hard to defend: spam, then knife-fight launches inside the warning window.

### Cited Findings
- [DATA, via wiki tables] FreeSpace 2 secondary weapons (velocity m/s, range m, refire s):
  - **Harpoon** (aspect): 250, 1,250, 2.0; lock time 2.0 s; "turn rate (360°)" 1.0 s.
  - **Hornet** (aspect, swarm of 4): 190, 1,330, 2.0; lock 3.0 s; turn 1.15 s.
  - **Tornado** (aspect, swarm 4, corkscrew): 230, 1,610, 2.5.
  - **Rockeye** (heat): 190, 1,900, 0.5.
  - **Tempest** (dumbfire): 360, 650, 0.3.
  - **Trebuchet** (long-range anti-subsystem): 280, 5,040, 6.0.
  - **Bombs**: 50 to 95 m/s, "No Dumbfire" — they need a lock.
  - **Dogfight variants**: lower damage, and the Harpoon D drops to 180 m/s and 900 m.
  - Sources: [FS Wiki: GTM Harpoon](https://wiki.hard-light.net/index.php/GTM_Harpoon), [GTM Hornet](https://wiki.hard-light.net/index.php/GTM_Hornet), [GTM Tempest](https://wiki.hard-light.net/index.php/GTM_Tempest), [Weapon Comparison (FS2) mirror](https://draketungsten.org/arcade/pcmanuals/freespace2/Weapon_Comparison_(FS2)).
- [DEV] FreeSpace manual: there are heat-seeking and aspect-seeking missiles. Heat-seekers need **no lock time**; aspect missiles need an aspect lock first but "will not lose lock if its target leaves the view cone". Bombs need longer locks. Countermeasures are dropped behind the ship and are "most effective when the incoming missile is at close range". Advanced aspect seekers are "somewhat less susceptible" to countermeasures. Countermeasures are restocked by rearm — [FreeSpace manual (Steam PDF)](http://cdn.akamai.steamstatic.com/steam/apps/273600/manuals/freespace_manual.pdf?t=1399407627) (via summary).
- [DATA/DEV, FSO engine] Seeker strength defaults to 3.0 for heat and 2.0 for aspect. Spoof chance = countermeasure effectiveness / seeker strength, and only applies inside the countermeasure's `+Effective Radius`. Heat and aspect effectiveness both default to 1.0. Under the flag "die on lost lock", aspect missiles detonate when decoyed — [FSO wiki: Weapons.tbl](https://wiki.hard-light.net/index.php/Weapons.tbl) (page 403 on fetch; via search summary). The summary's own arithmetic (spoof about 1/3 for heat and 1/2 for aspect by default) contradicts the manual's claim that aspect seekers are harder to decoy; retail tables may override the strength per weapon. **Unresolved.**
- [DATA] Elite Dangerous Seeker Missile Rack 1B: ammo 6 in the clip / 6 max (the 2B holds 18 max and the 3A 36), damage 40, armour penetration 60, about 13.3 DPS. It is slower and weaker than dumbfire missiles and best against unshielded hulls. Engineering ("High Capacity") can double the ammo — [EDSM outfitting](https://www.edsm.net/en/faq/outfitting/index/id/2/name/Weapon+Hardpoint/sub/Missiles); [Fandom](https://elite-dangerous.fandom.com/wiki/Seeker_Missile_Rack) (via summary).
- [COMM] In Elite a seeker lock is broken only by an ECM, or the missile is destroyed by collision, weapon fire or a Point Defence turret. **Chaff does not stop missiles**; it only spoofs gimballed and turreted guns. A heat sink drops your heat (an older claim says silent running defeats tracking, possibly outdated) — [Steam: Guide to Weapons and Equipment](https://steamcommunity.com/sharedfiles/filedetails/?id=2714668006) (via summary).
- [DEV/COMM] Tachyon: The Fringe:
  - All guided weapons lock at 10 km.
  - Lock-On Warning (a purchasable upgrade) tells you when you are targeted.
  - Lock-On Defense is a manually fired particle bundle that fools guided ordnance "if released at the right moment".
  - EW Jamming hinders locks.
  - Swarm missiles (4 spiralling rockets) resist countermeasures.
  - The Tesla EMP missile is slow, locks slowly and is easily decoyed.
  - Player counter to enemy countermeasures: fire from dead astern at close range so the missile flies on and hits anyway.
  - Sources: [Tachyon wiki: Lock-On Defense](https://tachyon-the-fringe.fandom.com/wiki/Lock-On_Defense); [Tesla EMP Missile](https://tachyon-the-fringe.fandom.com/wiki/Tesla_EMP_Missile); [GameFAQs walkthrough](https://gamefaqs.gamespot.com/pc/250555-tachyon-the-fringe/faqs/33090) (via summary).
- [DEV] Star Citizen Alpha 3.11 postmortem:
  - Before the patch, "firing missiles was extremely easy, defending against missiles was extremely hard". Flares worked only sometimes and depended on the server, and nothing spoofed cross-section (CS) missiles.
  - The fixes: flares work on all missile types; chaff became a noise field that dampens signatures; a vehicle can hold 4 locks at most; one missile per rack at a time; one missile type at a time; missiles lose lock outside their lock angle.
  - The result: spam dropped, but the meta became close-range launches where the defender got no warning before impact, so CIG added **minimum and maximum lock ranges**.
  - Source: [RSI Alpha 3.11 Postmortem](https://robertsspaceindustries.com/en/comm-link/transmission/17887-Alpha-311-Postmortem).

### Inferences
- A recurring three-way trade across these games: **no-lock and easy to decoy** (heat), **lock-gated and sticky** (aspect), **fast and short-ranged with no guidance** (dumbfire). The lock time is the shooter's cost: the shooter must keep the target in the cone for 2 to 3 s, which is also the defender's cue.
- Star Citizen's experience shows that a **minimum launch range** (or arming distance) is needed to keep the warning-reaction window intact. Otherwise point-blank launches remove the dodge entirely.

### Gaps
- Exact FS2 `$Turn Time`/`+Min Lock Time` raw table values and the retail seeker-strength overrides could not be read (wiki 403). Elite seeker missile speed, Point Defence turret and Chaff stats were not retrieved. Star Citizen's current (4.x) missile model was not researched.

## War Thunder and Project Wingman: missile alerts and dodge feel

### Takeaway
Players hate it when a missile arrives without a readable warning (War Thunder IR missiles without a MAW, smokeless motors), and they flare constantly to compensate ("flarebots"). Project Wingman's missiles predict your flight path and turn harder than Ace Combat's. They feel harder to dodge, which is offset by infinite flares that break locks immediately and an alert icon that shows the threat direction.

### Cited Findings
- [PLAYER] Project Wingman: missiles are "a goddamn nightmare to dodge" compared with AC, possibly because they "calculate the point of impact based on your flight direction and speed". All PW missiles are IR and "lose their lock the moment you release a flare". Flares are infinite with a cooldown ("delayed-use"). The missile-warning indicator changes shape to show the approach direction; the advice is to turn *toward* the missile to force it into a sharper turn — [r/acecombat thread (libredd.it mirror)](https://libredd.it/r/acecombat/comments/pp1xgw/missile_missile_missile/); [itch.io PW demo comments](https://rb-d2.itch.io/wingman/comments?after=520) (via summary).
- [PLAYER] The opposite complaint about PW: "missiles are mostly useless", slow and missing, so players switch to guns. Defenders say missiles work at long range, where they have time to track — [Steam PW discussion](https://steamcommunity.com/app/895870/discussions/1/4209245440577719387) (via summary).
- [PLAYER] War Thunder without a MAW: the only cue for an IR launch is "do you see the missile", and smokeless missiles make it worse. The standard counter is pre-flaring — [WT forum: the 9M and lack of MAWS](https://forum.warthunder.com/t/the-9m-and-the-lack-of-maws-for-ir-threats/28931) (via summary).
- [PLAYER] WT: players flare as soon as an IR missile launches, even mid-dogfight ("flarebots"). All-aspect high-G IR missiles fired at 1 to 1.2 km can only be beaten by pre-flaring plus hard manoeuvres, and missiles may follow the flare trail and proximity-fuse anyway — [Steam WT: Too many flarebots](https://steamcommunity.com/app/236390/discussions/0/780944762959291850/) (via summary).
- [PLAYER] WT MAW bugs (missiles not detected; only flares deployed against radar missiles) show how much players depend on the alert — [WT forum: MAW dont works](https://forum.warthunder.com/t/maw-dont-works/228047); [Gaijin issue](https://community.gaijin.net/issues/p/warthunder/i/Calce5s1xmr1) (via summary).

### Inferences
- A directional, phase-changing alert (PW's shape-changing indicator; AC's speeding-up tone) turns the dodge into a skill. Where the alert is missing, players fall back to blind countermeasure spam.

### Gaps
- No official Gaijin or RB-D2 developer statements on alert or dodge design were found.

## Recurring complaints: too strong or too weak, "fire and forget is boring", spam, flare spam

### Takeaway
The complaints come in pairs and are about **legibility and agency**: "can't dodge it / no warning" (SC pre-3.11, WT smokeless IR, PW for AC players) against "missiles are useless" (PW, slow missiles). Spam appears when launches are cheap and defence is unreliable (SC). Flare spam appears when warnings are missing or decoys are free (WT, PW's infinite flares). Fixes that worked: lock limits, one missile per rack, lock cones, min/max lock range (SC); small magazines and lock-time gates (FS2, Elite); softkill-then-hardkill layering (NFC).

### Cited Findings
- [DEV] "Firing missiles was extremely easy, defending against missiles was extremely hard". Spam was cut by lock and rack limits, then point-blank no-warning launches were cut by min/max lock ranges — [RSI 3.11 Postmortem](https://robertsspaceindustries.com/en/comm-link/transmission/17887-Alpha-311-Postmortem).
- [DEV] Kono: you can't hand the player "as many missiles as possible", so AC8 limits this through a choice of special weapons — [Geek Culture](https://geekculture.co/ace-combat-brand-director-kazutoki-kono-interview/) (via summary).
- [PLAYER] Missile too strong: PW for AC veterans ([r/acecombat](https://libredd.it/r/acecombat/comments/pp1xgw/missile_missile_missile/)); WT close-range all-aspect IR ([Steam WT](https://steamcommunity.com/app/236390/discussions/0/780944762959291850/)). Too weak: PW "mostly useless" ([Steam PW](https://steamcommunity.com/app/895870/discussions/1/4209245440577719387)). Also too weak: chaff unreliable against AIM-120 in DCS ([Steam DCS](https://steamcommunity.com/app/223750/discussions/3/4520010992001344873/)).
- [PLAYER] Radar missiles are already weak in WT, "making radar missiles even worse... is a terrible idea balance wise" — [WT forum: missile and radar simulation](https://forum.warthunder.com/t/improvements-to-war-thunders-missile-and-radar-simulation/30068/92) (via summary).

### Inferences
- The "fire and forget is boring" concern is answered in the games studied by keeping the shooter involved after launch: supporting the missile until pitbull (DCS/BMS), command guidance needing a held track (NFC), and an aspect lock that must be kept during the lock time (FS2).

### Gaps
- I found no direct player or developer quote using the phrase "fire and forget is boring". The inference above rests on game mechanics, not on a cited complaint.
