# Air-combat doctrine (BFM/ACM, section tactics) adapted to 6DoF Newtonian space combat, as material for Turnfighter AI decision rules

Source-quality note (read first): The primary Navy manual (CNATRA P-1289) could not be fetched. The Wayback copy is blocked for the fetch tool and the official cnatra.navy.mil link is reported dead. Its public locations are listed below. Most BFM definitions here come from search-result summaries of secondary training pages (vnfa2.tripod F-16/FA-18 BFM pages, flyandwire.com, combatsim.com), plus two arXiv papers that were read in full or in part. I read these directly: Wikipedia "Basic fighter maneuvers", Lockheed's AlphaDogfight paper (arXiv 2105.00990v3), and the JHU-APL AlphaDogfight Tech Digest article (PDF text extracted). Everything else is from search-result summaries and is marked [snippet]. The Turnfighter numbers (30 m/s² main and retro, 75% RCS, about 90°/s rotation, 1000 m/s rounds, 200–800 m) come from the assignment brief. I did not check them against the game code. All arithmetic in the Inferences sections is mine.

## 1. Offensive / defensive / neutral classification: the geometry terms and their formulas

### Takeaway
Doctrine describes BFM geometry with three angles plus range and closure:
- **Aspect angle (AA)**: where I am relative to the bandit's tail.
- **Antenna train angle (ATA)**: how far the bandit is off my nose.
- **Heading crossing angle (HCA / "angle-off")**: the angle between the two headings.

All three have clean vector forms. In Newtonian space, "heading" has to be split into nose direction and velocity direction. Offensive/defensive then has to be judged by who can get a gun solution first, because the bandit's nose is no longer tied to his flight path.

### Cited Findings
- **Aspect angle.** The angle between the target's longitudinal axis (projected rearward) and the line of sight to the fighter, measured from the target's tail: 0° = dead six, 180° = nose-on. It is labelled left or right, and the fighter's own heading does not enter into it [snippet]. — [vnfa2 F-16 ACM](https://vnfa2.tripod.com/F-16_Part2.html); [vnfa2 FA-18 BFM definitions](https://vnfa2.tripod.com/FA-18_BFM1.html); [combatsim BFM I](http://combatsim.com/archive/htm/htm_arc3/livedie1.htm)
- **Antenna train angle.** The angle between the fighter's nose and the line of sight to the target [snippet]. — [vnfa2 FA-18 BFM](https://vnfa2.tripod.com/FA-18_BFM1.html); [flyandwire Intercept Geometry pt II](https://flyandwire.com/2020/12/24/intercept-geometry-part-ii-definitions/)
- **Collision antenna train angle (CATA).** For equal speeds, CATA = 180° − AA. In intercept terms, AA = 180° − target aspect [snippet]. — [flyandwire](https://flyandwire.com/2020/12/24/intercept-geometry-part-ii-definitions/)
- **Heading crossing angle / angle-off.** The angle between the two aircraft's longitudinal axes (0° = same heading). It is also called "degrees to go" [snippet]. Caution: flyandwire uses "angle off" for ATA in intercept usage, so the terminology is inconsistent between sources. — [vnfa2](https://vnfa2.tripod.com/F-16_Part2.html); [flyandwire](https://flyandwire.com/2020/12/24/intercept-geometry-part-ii-definitions/)
- **Vector forms.** With LOS vector l = p_opp − p_own, d = |l|, own heading unit vector h and opponent heading unit vector hᵒ:
  - HCA = arccos(hᵀhᵒ)
  - ATA = arccos(lᵀh / d)
  - AA = arccos(lᵀhᵒ / d)

  The same paper defines the gun engagement zone as 100 m ≤ d ≤ 1000 m with ATA ≤ 1°. — [Han et al., arXiv 2407.01571](https://arxiv.org/pdf/2407.01571)
- **Conflicting source.** One ResearchGate figure swaps the AA and ATA definitions. The doctrinal pages and the arXiv papers agree with the definitions above. — [ResearchGate figure](https://www.researchgate.net/figure/Aircraft-relative-geometry-showing-Aspect-Angle-AA-Antenna-Train-Angle-ATA-and_fig11_228931573)
- **Lockheed AlphaDogfight terms.**
  - Track angle θt (0–180°) is the angle between my nose and the centre of the opponent (equivalent to ATA).
  - Adverse angle φa (0–180°) is the angle between the opponent's tail and the centre of my aircraft (equivalent to 180° − AA, so φa = 0 means I am at his six).
  - Their "relative position" reward was r_rel.pos = (θ̄t − 2)·S(φ̄a, 18, ½) − θ̄t + 1. The bars mean the angle divided by 180, and S is a logistic function.

  — [Pope et al., arXiv 2105.00990v3](https://arxiv.org/html/2105.00990v3)
- **Low/medium aspect cut-off.** 45° is the cut-off between low- and medium-aspect BFM. In F-16 intercepts the pilot goes pure pursuit at 120° AA [snippet]. — [search summary of vnfa2/F-16 pages](https://vnfa2.tripod.com/F-16_Part2.html)
- **Engagement starting positions.** Wikipedia's framing:
  - Neutral: both see each other at once.
  - Offensive: I see the bandit first and work to get above or behind him.
  - Defensive: I see the attacker late and work to deny his shot and convert to neutral or escape.

  — [Wikipedia: Basic fighter maneuvers](https://en.wikipedia.org/wiki/Basic_fighter_maneuvers)
- **The "control zone".** Lockheed's policy names a "Control Zone" sub-policy: a position behind the opponent that he cannot deny, described as roughly 20° wide at 2000 ft and 40° wide at 4000 ft. — [Pope et al.](https://arxiv.org/html/2105.00990v3)

### Inferences
- **Split the heading vector in two.** In Turnfighter, compute every angle twice: once with the nose vector n and once with the velocity vector v (absolute, or relative to the target, v_rel = v_own − v_opp).
  - ATA_nose = arccos(lᵀn / d) is the gun-relevant term.
  - "Velocity aspect" = arccos(lᵀv_rel / (d·|v_rel|)) says whether relative motion closes or opens the range. 0° means pure closing.
  - Aircraft BFM can use a single heading only because lift ties the nose to the flight path. That tie is gone here.
- **Aspect angle loses most of its meaning against fighters.** At about 90°/s, a bandit flips from "I'm at his six" to "his guns are on me" in about 2 s (180°/90°/s), ignoring angular acceleration and lead.
  - What replaces AA is the enemy's ATA toward me, which I'll call threat ATA: ATA_enemy = arccos((−l)ᵀn_opp / d). This replacement is my analysis, not something found in a source.
  - AA (by nose) still matters for bombers with fixed turret arcs, and as a tie-breaker in rotation time.
- **Proposed classification rule (checkable each decision tick).**
  - My time to gun solution: t_me ≈ ATA_me_to_lead / ω_me.
  - Enemy's time to gun solution: t_en ≈ ATA_enemy_to_lead / ω_en.
  - Offensive if t_me + margin < t_en and range is inside the WEZ band (or closing toward it).
  - Defensive if t_en + margin < t_me and I am inside his WEZ band.
  - Otherwise neutral.
  - Add range rate ṙ = lᵀv_rel / d: closing versus opening changes how long either WEZ lasts.
  - The margin should be at least one decision/turn interval. That interval is unknown to me; see Gaps.
- **The control zone becomes a "velocity-matched" zone.** I am inside the WEZ band with low |v_rel|, so I stay in range without overshooting. The target's nose is also far from me (high t_en), for example because he is busy with my wingman or with evasion thrust.

### Gaps
- I could not read P-1289 itself, so I have no primary-source numbers for its offensive/defensive "perch" set-ups or its control-zone dimensions.
- I don't know Turnfighter's actual turn/decision interval or whether its angular acceleration is finite. Both drive the t_me/t_en margins.

## 2. Pursuit types, weapons engagement zone and energy-maneuverability: what survives without lift and drag

### Takeaway
Lead, pure and lag pursuit describe where the nose points relative to the target. Aircraft also get closure control from them, because nose and velocity are coupled. In Newtonian space the two jobs separate:
- The nose always takes gun lead (pointing is cheap: at most about 2 s for 180°).
- Closure and overshoot are managed with the velocity vector, which is expensive (Δv).

E-M theory's specific energy and specific excess power (Ps) have no counterpart without drag or gravity. The nearest replacement is relative velocity plus available acceleration, and remaining Δv if fuel is finite.

### Cited Findings
- **Lead pursuit** (nose ahead of the target): fast closure, needed for guns, risks raising angle-off and overshoot. **Pure pursuit** (nose on the target): slower closure, used for missile seeker lock. **Lag pursuit** (nose behind the target): stops or reverses closure and controls overshoot while keeping nose-to-tail separation. — [Wikipedia BFM](https://en.wikipedia.org/wiki/Basic_fighter_maneuvers)
- **High yo-yo**: trades speed for altitude to avoid an overshoot. **Low yo-yo**: trades altitude for speed to cut the corner. **Lag displacement roll**: moves from lead to lag pursuit to prevent an overshoot. — [Wikipedia BFM](https://en.wikipedia.org/wiki/Basic_fighter_maneuvers)
- **E-M theory.** It uses specific energy and specific excess power. Energy fighters avoid sustained turns and use the vertical, while angles fighters out-turn. The fighter with more energy makes "energy moves" and the disadvantaged one makes "angles moves". Sustained turns of 3–5 g happen near corner speed (about 250–400 kt); instantaneous turns of about 9 g bleed energy. — [Wikipedia BFM](https://en.wikipedia.org/wiki/Basic_fighter_maneuvers)
- **One-circle vs two-circle fights.** One-circle (same turn direction) is a radius fight; two-circle (opposite directions) is a turn-rate fight. — [Wikipedia BFM](https://en.wikipedia.org/wiki/Basic_fighter_maneuvers)
- **AlphaDogfight gun WEZ.** Targets between 500 and 3000 ft inside a 2° cone from the nose. Damage per second is D = (3000 − d)/2500 over that band, so it is strongest close in. — [Pope et al.](https://arxiv.org/html/2105.00990v3)
- **Han et al. gun engagement zone.** 100–1000 m with ATA ≤ 1°. — [arXiv 2407.01571](https://arxiv.org/pdf/2407.01571)
- **Lockheed reward terms useful as heuristics** (from Table I):
  - r_closure rewards closure only when behind the opponent (term [1 − S(φ̄a)]) and within about 2900 ft.
  - r_too_close penalises being within about 800 ft while behind, to discourage overshoot.
  - r_gunsnap(red) penalises being inside the opponent's gun line (φ̄a near 178/180).
  - Policies were Control Zone, Aggressive Shooter and Conservative Shooter, chosen by a 10 Hz selector.

  — [Pope et al.](https://arxiv.org/html/2105.00990v3)
- **The Burnside "velocity" point.** Attack Vector: Tactical designer Ken Burnside is quoted as saying that very high velocities "actually make you EASIER to hit with ballistic weapons, because your ability to change your vector is so dramatically reduced" [snippet, Atomic Rockets quote]. — [Atomic Rockets: Strategy and Tactics](https://www.projectrho.com/public_html/rocket/spacewartactic.php)
- **AV:T style combat is "shoot-pivot-scoot".** Rick Robinson, quoted on Atomic Rockets, says sustained dogfighting is ruled out in orbit and plausible only in "nearly flat space", where ships drift into range slowly enough to manoeuvre around each other [snippet]. — [Atomic Rockets: Warship Design](https://www.projectrho.com/public_html/rocket/spacewarship.php)
- **Elite Dangerous FA-off.** It decouples rotation from the movement vector, so a ship keeps drifting until thrusters counter it. Community guides say this makes fixed weapons more usable through strafing. They recommend all six axes be usable simultaneously and practising "same rotation, strafe to evade" in asteroid fields [community]. — [ED PvE Combat Wiki: Flight Assist Off](https://sites.google.com/view/ed-pve-combat/tactics/advanced/flight-assist-off)

### Inferences
- **Pointing is cheap.** With rotation at about 90°/s, any nose change takes at most about 2 s. That ignores angular acceleration, which the brief doesn't mention.
- **Changing velocity is expensive.** Turning a velocity vector of magnitude v through angle θ costs Δv = 2v·sin(θ/2), which takes Δv/a seconds.
  - At v_rel = 100 m/s, a 90° vector change costs about 141 m/s, which is about 4.7 s at 30 m/s².
  - A 180° reversal costs 200 m/s, which is about 6.7 s.
  - Space inverts the aircraft situation: "angles" are nearly free and "energy" (vector) is the scarce resource.
  - Proposed E-M replacement: "manoeuvre potential" = time to null v_rel = |v_rel|/a_max, plus remaining Δv if propellant is modelled. Lower |v_rel| relative to the target means more control.
- **Lead, pure and lag become two separate decisions.**
  1. **Nose rule.** Always point at the lead point while a firing solution exists (lead pursuit for the guns).
  2. **Velocity rule.** Choose the closure regime:
     - "Velocity lead": v_rel aimed ahead of the target, for fast closure and a quick pass.
     - "Velocity pure": collision course.
     - "Velocity lag": v_rel aimed behind the target or matched to it, to sit inside the WEZ without overshooting.

  Lag displacement and yo-yos become "thrust along −v_rel (retro) or perpendicular to it to shed or redirect closure". The nose can stay on target if RCS does the work, at 75% authority.
- **Tracking is almost never rotation-limited.** The LOS rate a shooter must follow is ω_LOS = v_transverse / r. To exceed 90°/s (1.571 rad/s), the target needs v_t ≈ 314 m/s at 200 m and about 1257 m/s at 800 m. What defeats Turnfighter guns is therefore not out-turning the shooter. It is acceleration the shooter cannot predict during the round's time of flight (see section 3).
- **Draft WEZ rule** (to tune; the cone is not taken from the game):
  - In WEZ = range within [r_min, r_max] and the angle between nose and computed lead point at most the half-cone needed for the target's size, i.e. atan(target radius / range).
  - Probability of a hit falls as the target's possible displacement grows (section 3).
  - Lockheed's damage-falls-with-range shape suggests preferring the inner WEZ when it is safe.
- **One- and two-circle flow largely disappear.** There is no turn radius tied to speed. The nearest analogue is "who nulls the other's transverse velocity first". Burnside's point suggests that high-speed passes are predictable passes.

### Gaps
- I found no published formal "Newtonian E-M diagram". The manoeuvre-potential replacement above is my construction.
- I did not reach the Children of a Dead Earth blog posts on moment-to-moment combat. The search only surfaced the post index ("The Essence of Space Warfare", "Misconceptions about Space Warfare") at [CoaDE blog](https://childrenofadeadearth.wordpress.com/).

## 3. Defensive manoeuvres (break, jink, out-of-plane) and their Newtonian equivalents

### Takeaway
- **Break turn.** It defeats the attacker's angles and forces an overshoot. In space it becomes a lateral acceleration burst perpendicular to the line of sight, timed to the attacker's shot window.
- **Guns jink.** It stays the core defence. It works by making the target's position at round arrival unpredictable, and its value scales with ½·a·T² over the round's time of flight.
- **Out-of-plane.** Aggressive out-of-plane manoeuvring was the one thing that let the human pilot survive the AlphaDogfight AI's merge shots. It maps to randomising the jink axis over the full plane perpendicular to the line of sight.

### Cited Findings
- **Break turn.** The defender turns sharply across the attacker's flight path to raise angle-off. This produces high crossing rates that are hard to shoot and can force an overshoot. The standard counter is the barrel-roll attack. — [Wikipedia BFM](https://en.wikipedia.org/wiki/Basic_fighter_maneuvers)
- **Scissors.** A series of reversals to slow forward motion. The defender stays out of phase and the attacker tries to get in phase. — [Wikipedia BFM](https://en.wikipedia.org/wiki/Basic_fighter_maneuvers)
- **AlphaDogfight human-vs-AI.** Heron's AI won 5–0 "using quick kills at the merge". The F-16 instructor ("Banger") survived early merges only in the final engagement, "by using aggressive out-of-plane maneuvering to draw out the fight". — [DeMay et al., JHU-APL Tech Digest 36(2), 2022](https://secwww.jhuapl.edu/techdigest/content/techdigest/pdf/V36-N02/36-02-DeMay.pdf)
- **How guidance research models jinking targets.** Bang-bang, weave and jink manoeuvres with acceleration orthogonal to the velocity vector, random start, duration and switching times, chosen with equal probability [snippet]. — [arXiv 2205.00085](https://arxiv.org/pdf/2205.00085); also [arXiv 2611.15923](https://arxiv.org/pdf/2611.15923)
- **Game-design rule of thumb.** A forum post proposes hit chance H = 1 − E·T (E = evasion, T = projectile time to target). A reply notes that once projectiles are fast enough relative to how far ahead a ship can change its path, dodging fails [forum, low authority]. — [Pavonis Interactive forum](https://www.pavonisinteractive.com/phpBB3/viewtopic.php?t=29943)
- **ED community, head-on passes.** "I full reverse and begin to turn toward where he is going to go when he passes. I also full thrust down to avoid fire" [community]. Players also cut throttle, turn, and hold reverse plus roll after a merge [community]. — [Steam ED discussion](https://steamcommunity.com/app/359320/discussions/0/365163537816818163/)
- **Star Citizen, breaking a circle-strafe.** Close the gap with afterburner into a knife-fight, or get behind the opponent. A circling pair strafing the same way keeps having to add up/down strafe to dodge [old forum, low authority]. — [AnandTech forum](https://forums.anandtech.com/threads/star-citizen-chris-robert-s-new-space-sim-the-wing-commander-guy.2275756/post-38005619)

### Inferences
- **Jink value in Turnfighter numbers.** Time of flight T = r / 1000 m/s, so 0.2 s at 200 m, 0.5 s at 500 m and 0.8 s at 800 m. If the shooter's lead assumes constant velocity, a target's maximum unpredicted displacement during the round's flight (½·a·T²) is:

  | Range | RCS (22.5 m/s²) | Main engine (30 m/s²) |
  |---|---|---|
  | 200 m | 0.45 m | 0.6 m |
  | 500 m | 2.8 m | 3.75 m |
  | 800 m | 7.2 m | 9.6 m |

  So jinking is near-useless at 200 m and meaningful at 500–800 m, depending on hull size (which I don't know).
  - In a turn-based game, the real "T" is the round's flight time plus any time between the shooter committing his aim and the round leaving. If orders are locked per turn, displacement grows with (T_flight + T_commit)², which can dominate.
  - Rule: jink harder the larger (r/v_round + commit latency) is.
- **Newtonian "break".** Three options:
  - (a) **RCS jink with nose kept on the threat** (22.5 m/s²): defend and shoot back at the same time. Recommended default when the threat is inside your own WEZ.
  - (b) **Main-engine jink with nose 90° off the threat** (30 m/s², 33% more): pure defence. It costs about 1 s of rotation each way, so it only pays at long range or when you can't shoot anyway.
  - (c) **Flip-and-retro.** In a head-on pass it kills closure so the enemy overshoots, which is the analogue of forcing an overshoot.
- **Out-of-plane becomes axis randomisation.**
  - Choose the jink direction uniformly over the disc perpendicular to the line of sight, not just left and right.
  - Switch at random intervals (bang-bang with random dwell, following the guidance-research target model).
  - Never stay periodic, since a periodic weave is predictable to a lead-computing shooter.
  - Checkable rule: there is no fixed jink direction for more than N consecutive decision steps, and the direction-change autocorrelation stays near 0.
- **Parthian shot.** Disengaging no longer means showing your tail. A fleeing ship can burn away and, once its velocity is set, flip and shoot back while it drifts. Its main engine is then pointed away from the threat, so it cannot burn further away until it rotates again. That gives a "disengage" mode with two phases: burn out, then drift-and-cover.
- **Asteroids as cover.** These replace "the horizon", which Burnside says space lacks. Rule: when defensive, if a rock can be put on the line of sight within t_en, prefer that over jinking.

### Gaps
- I found no published closed-form hit-probability model for Newtonian gun jinking. The ½·a·T² estimate is my own kinematics.
- Turnfighter's hit-box size, gun dispersion, and whether the lead indicator uses current acceleration or only velocity are unknown to me. If it uses current acceleration, steady thrust is not evasion and only changes in thrust are.

## 4. Section tactics, bomber intercept tactics and escort tactics

### Takeaway
Two-ship doctrine is built on the engaged / free (supporting) split and mutual support:
- **Double attack**: the free fighter covers and waits to be called in.
- **Loose deuce**: the free fighter actively sets up his own shot.
- **Bracket and sandwich** put the target between two threats.

In Newtonian space, the bracket gets stronger: a target can only point one nose, and swapping it between attackers costs angle ÷ 90°/s. Bomber attacks favour short, high-closure exposure in the weak arcs (the WWII head-on lesson). Escort doctrine moved from close escort to mostly free or sweep escort, with about one-third kept close.

### Cited Findings
- **Double attack** (Shaw): each fighter of a pair supports the other without "welded wing" rigidity. After the merge the roles become engaged and free. In offensive double attack the free fighter is mainly defensive and waits for the engaged pilot's call. **Loose deuce** frees the free fighter to set up his own attack, so both may be attacking at once. — [Shaw, Fighter Combat, via pdfcoffee copy (search summary)](https://pdfcoffee.com/fighter-combat-tactics-and-maneuvering-pdf-free.html); [Golan book review](http://john-golan.blogspot.com/2015/07/book-review-fighter-combat-tactics-and.html)
- **Engaged fighter's responsibilities** (US Navy training manual, T-45 loose deuce): (1) kill the enemy, (2) keep the enemy in sight, (3) force the enemy into a predictable flight path, (4) force the enemy into a low energy state, (5) inform the free fighter of intent [snippet]. — [Navy flight manual P-1273, "Roles in loose deuce exercise"](https://navyflightmanuals.tpub.com/P-1273/Roles-In-Loose-Deuce-Exercise-55.htm)
- **Sim-community summary of the same doctrine.**
  - In double attack, both fighters should never be engaged offensively at once.
  - When the free fighter engages, the previously engaged one disengages, rebuilds energy and sets up again.
  - If the engaged fighter is about to lose the offensive (overshoot, energy loss), he calls the free fighter in and disengages [community secondary].

  — [DCS WolfPack AFAM 101 Loose Deuce](https://www.tapatalk.com/groups/dcswolfpack/afam-101-air-combat-manuevering-acm-loose-deuce-t134.html)
- **Vietnam-era loose deuce.** The free fighter stayed back to watch for other threats, and called the shot once the engaged fighter had driven the bandit into a predictable path [popular source]. — [Aviation Geek Club](https://theaviationgeekclub.com/loose-deuce-vs-fluid-four-during-the-vietnam-war-the-fighting-tactics-used-by-us-naval-aviators-were-better-than-those-of-the-usaf-pilots-heres-why/)
- **Defensive split and sandwich.**
  - Defensive split: two defenders turn opposite ways, forcing the attacker to choose one, so the other can get behind him.
  - Sandwich: line-abreast defenders turn toward each other, so an attacker chasing one is caught in front of the other.
  - Combat spread uses the lower aircraft as bait for the wingman.

  — [Wikipedia BFM](https://en.wikipedia.org/wiki/Basic_fighter_maneuvers)
- **Boom-and-zoom / high-side guns pass.** A high-speed slashing pass followed by extension away, without merging into a turning fight. Effective against more manoeuvrable opponents. — [Wikipedia BFM](https://en.wikipedia.org/wiki/Basic_fighter_maneuvers); [Nuclear Option community thread (search summary)](https://steamcommunity.com/app/2168680/discussions/0/592887031601860043)
- **Bomber stern attack** (WWII B-17): the tail and ball turret gunners' fire converged on a fighter attacking from behind. Slow overtake meant long exposure: closing from 1,000 to 100 yards at 100 mph overtake took more than 18 s. The Luftwaffe estimated it took at least 20 hits from 20 mm rounds from the rear to kill a heavy bomber, with average pilots hitting about 2% of their rounds [popular sources]. — [Aviation Geek Club](https://theaviationgeekclub.com/wwii-luftwaffe-fighter-pilots-explain-why-attacking-a-b-17-formation-from-behind-was-like-trying-to-make-love-to-a-porcupine-that-is-on-fire/); [Weapons and Warfare](https://weaponsandwarfare.com/2020/12/23/attacking-a-b-17-formation-from-the-german-side/)
- **Bomber head-on attack.** Few forward guns. Closing speed of roughly 500 mph (one source says over 600) gave about a half-second fighter burst from 500 yd, and gunners only seconds to respond. Egon Mayer is credited with establishing it. A flat approach made range hard to judge, so about 10° above horizontal ("12 o'clock high") became standard [popular sources; closing-speed figures differ]. — [World War Wings](https://worldwarwings.com/b17s-weakest/); [Weapons and Warfare](https://weaponsandwarfare.com/2020/12/23/attacking-a-b-17-formation-from-the-german-side/); [Combat box](https://en.wikipedia.org/wiki/Combat_box)
- **Escort doctrine.** Close escort tied fighters to the bombers, couldn't pursue attackers, burned fuel weaving, and "left the initiative entirely with the Germans". From January 1944, Doolittle let fighters range ahead and engage; as a rule only about one-third stayed near the bombers, with relays of escorts rotating in. Forward sweeps broke up German attack formations before they reached the bombers. Bomber losses fell and US fighter losses rose. — [Wikipedia: Jimmy Doolittle](https://en.wikipedia.org/wiki/Jimmy_Doolittle); [WarHistory.org: A Change in Doctrine after Schweinfurt](https://warhistory.org/article/a-change-in-doctrine-after-schweinfurt); [Wikipedia: VIII Fighter Command](https://en.wikipedia.org/wiki/VIII_Fighter_Command)

### Inferences
- **Newtonian bracket rule.** Place the wingman so that the angle between the two attackers, as seen from the target, is at least 120°. The target then needs at least 1.33 s (120°/90°/s) to swing its nose from one attacker to the other.
  - At 180° (a true sandwich) it needs 2 s. Whichever attacker the target is not facing has free shots.
  - Checkable value: bracket_angle = arccos(û₁ · û₂), where ûᵢ is the unit vector from the target to attacker i.
- **Engaged / supporting roles as AI state.**
  - The engaged fighter takes the target with the lowest t_me.
  - The supporting fighter does two things. It stays outside the target's nose (high ATA_target→support). It positions to (a) bracket, or (b) cover the engaged fighter's six against other threats.
  - Hand-off trigger, from the double-attack rule: the engaged fighter is defensive (t_en < t_me), or |v_rel| is high enough that it will overshoot. Then the supporter takes over and the former engaged fighter extends, nulls v_rel, and resets.
  - Double-attack variant: only one fighter "engaged offensive" at a time (simpler, safer AI). Loose-deuce variant: both may shoot when both have a solution (more aggressive). Make this a squadron posture parameter.
- **Bomber intercept.**
  - In Newtonian space, exposure time inside a flak envelope of depth D at closure ṙ is about D/ṙ. High-closure head-on or weak-arc passes minimise it, as in WWII.
  - Turnfighter fighters can flip after the pass. A slashing pass therefore doesn't have to end shooting: an attacker can keep firing as it drifts out, if the bomber's rear arc is weaker.
  - Choose the attack axis by turret coverage (lowest number of turrets bearing). I don't know Turnfighter's turret layout.
  - Stern chases at low closure are the "porcupine" case and should be avoided unless the rear arcs are uncovered.
- **Escort posture as a parameter.**
  - Close escort: stays within X m of the bomber and engages only threats heading into the bomber's envelope.
  - Free / sweep escort: ranges ahead along the threat axis and engages interceptors before they reach their attack position.
  - Doolittle's split of about one-third close and two-thirds free is a historical default worth testing, not a validated number for this game.
- **Splitting escorts.** Against escorted bombers, interceptors can send one pair to engage the escorts (drawing them off), while the other pair makes a high-closure pass on the bomber. I did not find a primary source for this as named doctrine; it is a straightforward application of the sweep/close escort logic.

### Gaps
- I did not read Shaw's book directly; the section-tactics claims come from search summaries of a copy and a review.
- I found no primary-source WWII interceptor doctrine on splitting escorts.
- The bracket/sandwich timings in Newtonian space are my analysis.

## 5. Writing on Newtonian space dogfighting (CoaDE, Attack Vector: Tactical, Atomic Rockets, Elite FA-off, Everspace/Nebulous)

### Takeaway
Hard-SF writers (Burnside, Robinson, the CoaDE developer) mostly argue that true dogfights don't happen at realistic ranges and velocities. They describe combat as vector management: "shoot-pivot-scoot", passing speeds tuned to weapons, and Δv economy. Game communities with decoupled flight (Elite FA-off, Star Citizen decoupled) converge on a few practices:
- Keep the nose on the target and strafe to evade.
- Flip and reverse-thrust at the merge.
- Avoid predictable circle-strafes.

Turnfighter's close ranges (200–800 m) and low closure speeds are a deliberate "flat space, slow drift" case that Robinson concedes allows manoeuvring.

### Cited Findings
- **Burnside on fighters.** "In space, there's no horizon to hide behind." "The basic argument against fighters is horizon distance." [snippet] — [Atomic Rockets: Space Fighters](https://www.projectrho.com/public_html/rocket/fighter.php)
- **Burnside on velocity** (see section 2): high velocity makes you easier to hit with ballistics because you can't change your vector. AV:T also uses a "trumpet bell" maximum relative velocity for missile engagements [snippet]. — [Atomic Rockets: Strategy and Tactics](https://www.projectrho.com/public_html/rocket/spacewartactic.php)
- **Rick Robinson.** Sustained dogfighting or AV:T style shoot-pivot-scoot is ruled out in orbit and plausible only in nearly flat space, where ships drift into range slowly [snippet]. — [Atomic Rockets: Warship Design](https://www.projectrho.com/public_html/rocket/spacewarship.php)
- **CoaDE-style combat**, as described by a community poster: orbital mechanics, fighting for position in a gravity well, finding the optimum distance and passing speeds for each weapon, and a Δv economy. Being "on somebody's tail" is called nearly impossible [community]. — [Steam Rogue System discussion](https://steamcommunity.com/app/366000/discussions/0/1621724915769276946)
- **CoaDE developer's stated aim:** to discover what space warfare would be like rather than prescribe it. The blog has posts titled "The Essence of Space Warfare" and "Misconceptions about Space Warfare". — [CoaDE blog](https://childrenofadeadearth.wordpress.com/)
- **Elite FA-off community practice.**
  - Strafing control makes fixed, high time-on-target weapons viable.
  - Fly with constant rotation and strafe to evade.
  - Toggle FA during combat.
  - At the merge: reverse thrust, turn toward where the enemy will go, and strafe down to avoid fire.
  - One dissenting poster calls FA-off "suicide" because it leaves you with low speed.

  — [ED PvE Combat Wiki](https://sites.google.com/view/ed-pve-combat/tactics/advanced/flight-assist-off); [Steam ED thread](https://steamcommunity.com/app/359320/discussions/0/365163537816818163/); [Steam ED thread 2](https://steamcommunity.com/app/359320/discussions/0/3160848559788803946/)
- **Star Citizen decoupled.** Used "to pivot quicker" in jousts. Circle-strafing pairs add vertical strafe to dodge. These posts are from old patches and the flight model has changed since [low authority]. — [AnandTech forum](https://forums.anandtech.com/threads/star-citizen-chris-robert-s-new-space-sim-the-wing-commander-guy.2275756/post-38005619)

### Inferences
- **Three recurring patterns to encode as AI behaviours:**
  - (a) **Joust and flip**: high-closure pass, nose on target the whole way. After the pass, flip and keep firing while retro-burning.
  - (b) **Matched-velocity knife fight**: null v_rel inside the WEZ, then strafe-jink while holding the nose on target.
  - (c) **Extend and reset**: burn out to the edge of the enemy WEZ, flip, and re-engage on your own terms.
- **Velocity cap.** Burnside's point argues for a "reposition" mode that keeps |v_rel| moderate. Very high relative velocity cuts the time available to change your vector, which makes you predictable.

### Gaps
- I did not find authoritative Everspace or Nebulous: Fleet Command tactics material in this pass. Nebulous is capital-ship combat, so it is less relevant to fighters.
- I did not directly read the CoaDE combat posts or the AV:T rulebook.

## 6. Existing AI implementations of BFM rules (AlphaDogfight baselines, rule-based papers)

### Takeaway
The public AlphaDogfight material describes APL's opponent agents as PID-driven and "inspired by simple BFM", but does not publish their rules. Lockheed's paper gives the most concrete, reusable rule shapes. These are logistic-gated reward terms for "behind the target", "in the gun line", "too close", plus a hierarchical selector over three behaviour policies. These map directly onto a mode-based pilot AI.

### Cited Findings
- **ADT environment and APL agents.** Built on JSBSim with APL middleware. The "basic agents" are partly non-reactive and partly reactive, with "logic based on rules inspired by simple basic fighter maneuvers (BFM)". They run on a PID controller with inner, middle and outer loops. By ADT 3, most teams' agents could execute "offensive, neutral, and defensive BFM". — [DeMay et al., JHU-APL Tech Digest](https://secwww.jhuapl.edu/techdigest/content/techdigest/pdf/V36-N02/36-02-DeMay.pdf)
- **Lockheed hierarchy.** Low-level policies run at 50 Hz (Control Zone, Aggressive Shooter, Conservative Shooter), with a policy selector at 10 Hz. Training opponents included APL scripted agents, "Bud-FSM" (a finite-state machine), "Randy" (random manoeuvres) and DARPA agents such as cruise-missile-like behaviour. The rules for those opponents are not given. — [Pope et al.](https://arxiv.org/html/2105.00990v3)
- **Han et al.** Built a library of eight basic flight manoeuvres and trained against a decision-tree rule-based opponent, with gun engagement zone 100–1000 m and ATA ≤ 1°. — [arXiv 2407.01571](https://arxiv.org/pdf/2407.01571)
- **Other surveys and environments:** a survey of ML air-combat behaviour modelling, [arXiv 2404.13954](https://arxiv.org/pdf/2404.13954); a hierarchical multi-agent RL paper that uses AA/ATA features, [arXiv 2505.08995](https://arxiv.org/pdf/2505.08995).

### Inferences
- **Turnfighter pilot AI built like the Lockheed selector, but rule-based.** Each tick, compute (ATA_me, ATA_enemy, d, ṙ, |v_rel|, t_me, t_en, bracket state, cover availability). Score the modes with logistic gates and pick the highest:
  - **Attack.** Gate: t_me < t_en and d inside or approaching the WEZ. Nose to lead. Velocity regime is chosen by closure: if d < r_min or the predicted overshoot exceeds the threshold, retro/velocity-lag (Lockheed's "too close" term); otherwise velocity-lead or velocity-pure.
  - **Evade.** Gate: inside the enemy WEZ and t_en < t_me + margin. Randomised RCS jink perpendicular to the line of sight with the nose kept on the enemy. Switch to a main-engine jink if t_me is large anyway (can't shoot back). Prefer cover if reachable within t_en.
  - **Reposition.** Gate: neutral, or |v_rel| above the cap, or out of range. Null or redirect v_rel toward the inner WEZ edge from outside the enemy nose cone, or toward a bracket position.
  - **Support wingman.** Gate: my wingman is engaged and I have no better shot. Take the bracket position at 120°–180° and stay outside the target's nose. Take over when the wingman is defensive or overshooting.
  - **Disengage.** Gate: hull/ammo threshold, outnumbered without a bracket, or the double-attack hand-off. Burn along the line of sight away from the threat with jink. Flip for Parthian shots once velocity is set. Break line of sight with asteroids.
- **Hysteresis.** Logistic gates with a minimum dwell time stop mode-flapping. Lockheed's selector ran at a fifth of the action rate.

### Gaps
- APL's and DARPA's rule-based agents (including Bud-FSM) are not public as far as this search found, so I have no published state machine to copy.
- I found no open-source rule-based Newtonian dogfight AI with documented rules.
