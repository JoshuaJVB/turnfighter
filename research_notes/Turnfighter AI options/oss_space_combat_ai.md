# How open-source space and air combat games structure fighter and wing AI

Researched 2026-11-28. Method: downloaded the current master/main source files listed below and read them with grep/sed, plus a few wiki pages. Line numbers are from the copies fetched on 2026-11-28 and will drift as the projects change. Anything not read from source this session is marked "unverified".

Sources read this session:
- fs2open: `code/ai/ai.h`, `code/ai/aicode.cpp` (600 KB), `code/ai/ai_profiles.h`, `code/ai/ai_flags.h`, `code/ai/aigoals.h` — https://github.com/scp-fs2open/fs2open.github.com/tree/master/code/ai
- BDArmory (KSP mod, GPL): `BDArmory/Control/BDModulePilotAI.cs` (atmospheric), `BDModuleOrbitalAI.cs` (vacuum/Newtonian) — https://github.com/BrettRyland/BDArmory/tree/master/BDArmory/Control
- Endless Sky: `source/AI.cpp` (first half only) — https://github.com/endless-sky/endless-sky/blob/master/source/AI.cpp
- Naev: `dat/ai/core/attack/fighter.lua`, `dat/ai/core/attack/util.lua` — https://github.com/naev/naev/tree/main/dat/ai/core/attack
- Oolite: Priority AI wiki page plus `src/Core/Tables/OOBehaviour.tbl`
- Vega Strike: `engine/src/cmd/ai/{navigation,aggressive,fire,hard_coded_scripts,flybywire}.cpp` — https://github.com/vegastrike/Vega-Strike-Engine-Source/tree/master/engine/src/cmd/ai
- Allegiance (FreeAllegiance): `src/Igc/shipIGC.cpp` — https://github.com/FreeAllegiance/Allegiance/blob/master/src/Igc/shipIGC.cpp

---

## 1. FreeSpace 2 Open (fs2open): modes, submodes, goals, wings, ai_profiles

### Takeaway
fs2open has three layers. A goal queue (up to 5 goals per ship) feeds a mode (`AIM_*`). Inside the combat mode `AIM_CHASE`, a submode state machine (`SM_*`) switches between attack, evade, get-away and avoid. Each transition is a hand-written geometric test on the dot products to and from the enemy, distance and timers, plus a dice roll. Difficulty and personality are sets of tables (ai_profiles.tbl for each skill level, ai.tbl classes) that change accuracy, reaction delays, how many attackers may share a target, how often each manoeuvre is used, and how stalemates are detected.

### Cited Findings
**Layering**
- Goals: `ai_goal` comes from `aigoals.h`, `MAX_AI_GOALS` = 5. The `active_goal` sentinels are `AI_ACTIVE_GOAL_NONE` and `AI_ACTIVE_GOAL_DYNAMIC` (999) — [ai.h](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/ai.h)
- Goal types include `AI_GOAL_CHASE`, `CHASE_WING`, `CHASE_ANY`, `CHASE_SHIP_CLASS/TYPE`, `CHASE_WEAPON`, `GUARD`, `GUARD_WING`, `FORM_ON_WING`, `EVADE_SHIP`, `STAY_NEAR_SHIP`, `KEEP_SAFE_DISTANCE`, `IGNORE`, `IGNORE_NEW`, `DISABLE_SHIP`, `DISARM_SHIP` (plus `_TACTICAL` variants), `DESTROY_SUBSYSTEM`, `FLY_TO_SHIP`, `WAYPOINTS`, `PLAY_DEAD`, `REARM_REPAIR`, `WARP` and `LUA` — [aigoals.h](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aigoals.h)
- Modes: `AIM_CHASE`, `AIM_EVADE`, `AIM_GET_BEHIND` (commented "not implemented"), `AIM_STAY_NEAR`, `AIM_STILL`, `AIM_GUARD`, `AIM_AVOID`, `AIM_WAYPOINTS`, `AIM_DOCK`, `AIM_NONE`, `AIM_BIGSHIP`, `AIM_PATH`, `AIM_BE_REARMED`, `AIM_SAFETY` ("seek safety at the edge of battle"), `AIM_EVADE_WEAPON`, `AIM_STRAFE` (attack a big ship by strafing), `AIM_PLAY_DEAD`, `AIM_BAY_EMERGE/DEPART`, `AIM_SENTRYGUN`, `AIM_WARP_OUT`, `AIM_FLY_TO_SHIP` and `AIM_LUA` (a mode written in Lua) — [ai.h](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/ai.h)
- Chase submodes: `SM_CONTINUOUS_TURN`, `SM_ATTACK`, `SM_EVADE_SQUIGGLE`, `SM_EVADE_BRAKE`, `SM_EVADE`, `SM_SUPER_ATTACK`, `SM_AVOID`, `SM_GET_BEHIND`, `SM_GET_AWAY`, `SM_EVADE_WEAPON`, `SM_FLY_AWAY`, `SM_ATTACK_FOREVER`, `SM_STEALTH_FIND/SWEEP` and `SM_BIG_APPROACH/CIRCLE/PARALLEL`, plus the newer `AIS_CHASE_GLIDEATTACK` and `AIS_CHASE_CIRCLESTRAFE` — [ai.h](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/ai.h), [aicode.cpp ai_chase() L9051](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp#L9051)

**Chase submode transitions (aicode.cpp ~L9320–9690)**
- Global overrides run before the switch:
  - If the ship has not attacked for 6 s, it goes to `SM_SUPER_ATTACK`.
  - The stalemate breaker is commented "if nobody has hit each other for a while (and we've been near that whole time), shake things up". If neither side has hit the other for `ai_stalemate_time_thresh`, and the enemy has been within `ai_stalemate_dist_thresh` for that long, then once a second there is a roll against `ai_patience`. On success the ship goes to a glide attack or to `SM_GET_AWAY`.
  - If `might_collide_with_ship()` predicts a collision, the ship goes to `SM_AVOID`, or reverses thrust when it is very close.
  — [aicode.cpp L9320–9370](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp#L9320)
- Exits from `SM_ATTACK`:
  - Circle-strafe when close to a slow target, rolled against `ai_circle_strafe_percent`.
  - `SM_SUPER_ATTACK` when at near full strength with no hits for 3 s inside 500 units.
  - `SM_GET_AWAY` after 6 s without hits, close, with the enemy off the nose (`dot_to_enemy < 0.2`), at a chance that grows with skill level.
  - `SM_EVADE_BRAKE` (cut speed so a fast pursuer overshoots) when a small enemy at 50–200 units is behind and pointing at us more than we point at it.
  - `SM_GET_BEHIND` when we face it but it is side-on.
  - Inside 150 units with the enemy aimed at us (biased by `ai_courage`): `SM_GET_AWAY` (using `ai_get_away_chance`), otherwise `SM_EVADE_SQUIGGLE`.
  - Otherwise, after 2 s at a disadvantage, a 50/50 pick between `SM_CONTINUOUS_TURN` and `SM_EVADE`.
  — [aicode.cpp L9374–9445](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp#L9374)
- `SM_GET_AWAY` is commented "Used to get away from opponent to prevent endless circling". It runs for 2–5 s, or until 200–500 units of separation, then returns to attack with the `Attack_slowly` flag. It also sets `time_enemy_in_range = 2.0`, a deliberate cheat commented "Presumably if they were running away from you, they were monitoring you!" — [aicode.cpp L9276, L9574–9600](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp#L9574)
- Every evade submode has a timeout (for example squiggle 5 s, brake 4 s) and returns to `SM_ATTACK`. A 1997 comment by MK says it should "keep trying to regain attack mode. It's what a human would do." — [aicode.cpp L9447–9500](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp#L9447)
- Random sidethrust is re-rolled every 2 s against `ai_random_sidethrust_percent`, but only when the ship was hit recently or is within primary weapon range — [aicode.cpp ~L9310](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp#L9310)

**Target selection and spreading attackers**
- `find_enemy()` re-picks a target only after `choose_enemy_timestamp`. That delay is `(NUM_SKILL_LEVELS - skill) * rand(500..999)` ms, so lower difficulty means slower retargeting. A valid current target is kept. `get_nearest_objnum()` scores candidates by distance (halved for fighters and bombers). A target is allowed only while `num_attacking < max_attackers`, and its distance is multiplied by `(num_attacking+2)/2`; the code comment is "prevents lots of ships from attacking same target". "Engage enemy" passes `max_attackers = 4`. — [aicode.cpp, find_enemy / evaluate_object_as_nearest_objnum](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp)

**Lead and aim error (`set_predicted_enemy_pos`, L7254)**
- The ship first tracks with a partial lead: `enemy_pos + vel * time_enemy_in_range * dist/weapon_speed`. Lead grows the longer the enemy has been in its sights. After `range_time` (2 s, plus `ai_in_range_time` against the player's team) it switches to a full intercept through `compute_collision_time()` from the gun position.
- An error term `(1 - ai_accuracy) * 4` is added. It is up to 5x larger while the time on target is short.
- Optional flags: `Use_additive_weapon_velocity` subtracts the shooter's inherited velocity, and `Ai_aims_from_ship_center` aims from the hull centre instead of the gun.
— [aicode.cpp L7254–7330](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp#L7254)
- The fire gate is `dot_to_enemy > max(0.5, 0.90 + ai_accuracy/10 - radius/dist)`. Lower accuracy means the AI fires at a looser cone. — [aicode.cpp ~L9700](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp#L9700)

**Evasion and avoidance**
- `ai_update_danger_weapon()` tracks one threatening weapon at a time: it must be within 1500 units with `dot > 0.5`, and it is replaced only by a closer one aimed at us. `MAX_EVADE_TIME` is 15 s. — [aicode.cpp](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp)
- `ai_info` holds the avoidance state: `avoid_ship_num`, `avoid_goal_point`, `big_collision_normal` and `big_recover_*`. Flags include `Avoiding_small_ship`, `Avoiding_big_ship`, `Target_collision` ("Avoid that ship for half a second or so") and `Avoid_shockwave_*`. Functions: `avoid_ship()` (L5116), `maybe_avoid_player()` (L3308), `ai_avoid_shockwave()` (L15120). — [ai.h](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/ai.h), [ai_flags.h](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/ai_flags.h)
- Newer profile flags: `Better_combat_collision_avoidance`, `Better_combat_collision_avoid_includes_target`, `Better_guard_collision_avoidance`, `Improved_missile_avoidance`, `Kamikaze_no_collision_avoidance` and `No_continuous_turn_on_attack`, plus the tunables `better_collision_avoid_aggression_combat/guard` — [ai_flags.h](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/ai_flags.h), [ai_profiles.h](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/ai_profiles.h)

**Wings and formations**
- Wingmen fly to `get_absolute_wing_pos()`. That is the leader's position plus a formation slot offset in the leader's frame: a custom `Wing_formations[]` entry or the default, scaled by `max(50, 3*largest_radius+15)`. `get_wing_leader()` defines the leader. — [aicode.cpp L12562, L12721](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp#L12721)
- Wing-level coordination is mostly goal-driven: a mission or player order gives the whole wing `CHASE_WING`, `GUARD_WING` or `FORM_ON_WING`. Each ship then picks its own target within the `max_attackers` limit. A recent fix says "If no wing member can be pursued, hold one anyway rather than leave the wing". — [aigoals.h](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aigoals.h), [aicode.cpp](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp)

**Difficulty knobs (ai_profiles, one value per skill level)**
- Aim and prediction: `predict_position_delay`, `max_aim_update_delay` and `in_range_time`.
- Target spreading: `max_attackers`, `max_turret_ownage_target/player` and `max_allowed_player_homers`.
- Reaction: `turn_time_scale`, `ship_fire_delay_scale_hostile/friendly`, `ship_fire_secondary_delay_scale_*`, `shield_manage_delay`, `cmeasure_fire_chance` and `chance_to_use_missiles_on_plr`.
- Manoeuvre mix: `glide_attack_percent`, `circle_strafe_percent`, `glide_strafe_percent` and `random_sidethrust_percent`.
- Stalemate: `stalemate_time_thresh` and `stalemate_dist_thresh`.
- Rubber-banding: `player_damage_scale` and `weapon_energy_scale`.
- Single fields: `second_order_lead_predict_factor`.
— [ai_profiles.h](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/ai_profiles.h)
- Per-class "personality" fields: `ai_accuracy`, `ai_courage`, `ai_patience`, `ai_evasion`, `ai_get_away_chance` and `ai_shockwave_evade_chance` — [ai.h](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/ai.h)

### Inferences
- A pilot layer can be a small finite-state machine. Each state gets a minimum and maximum duration, and every evade state times out back to attack. The guard conditions only need relative geometry: aspect (`dot_from_enemy`), angle off the nose (`dot_to_enemy`), range, and time since last hit.
- The "get away / extend" submode is the explicit fix for endless circling. The stalemate detector ("nobody hit anybody for T while within D") is cheap and maps directly onto a turn-based game.
- `max_attackers` plus the `(n+2)/2` distance penalty is a simple squadron-level way to stop everyone piling onto one target, with no central assignment needed.
- Aim error that shrinks with time on target is a natural difficulty knob for a turn game: count turns on target instead of seconds.

### Gaps
- The hard-light wiki page for ai_profiles.tbl returned HTTP 403, so the knobs above come from the header rather than the documented semantics.
- I did not read the bodies of `avoid_ship()`, `ai_evade_weapon()` or `maybe_avoid_big_ship()`, only that they exist.
- fs2open flight is damped "arcade" physics with optional Newtonian glide. I did not open `physics.cpp` this session, so the damping details are unverified.

---

## 2. BDArmory (KSP mod): the most relevant OSS 3D dogfight AI, with an atmospheric pilot and a separate Newtonian "Orbital AI"

### Takeaway
BDArmory splits AI into a weapon manager (`MissileFire.cs`: targeting, firing, threat detection) and pilot modules that only fly. The atmospheric pilot is a priority status machine: collision avoidance, terrain, evade, extend, engage. It steers with PID, adds a deliberate "squiggly" weave and has explicit "extend" logic. `BDModuleOrbitalAI` is a true Newtonian dogfighter. It plans in relative position and velocity: it intercepts, kills relative velocity before the merge, points and fires while drifting, and avoids collisions by closest point of approach (CPA). It is the closest OSS analogue to Turnfighter.

### Cited Findings
**Atmospheric pilot (`BDModulePilotAI.cs`)**
- Status modes: `Free, Orbiting, Engaging, Evading, Extending, TerrainAvoidance, CollisionAvoidance, RammingSpeed, TakingOff, GainingAltitude, Retreating, Custom`. A separate `SteerModes { NormalFlight, Manoeuvering, Aiming }`. — [BDModulePilotAI.cs](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModulePilotAI.cs)
- `UpdateAI()` (L2200) first calls `CheckExtend(RequestsOnly)`. It then computes a `threatRating`:
  - a missile inside `evadeThreshold` forces evasion;
  - otherwise, if under gunfire, `threatRating = incomingMissDistance`, filtered by `evasionTimeThreshold` and `evasionMinRangeThreshold`.
  - It evades while `threatRating < evasionThreshold`, held for at least `minEvasionTime`.
  — [BDModulePilotAI.cs L2200–2280](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModulePilotAI.cs#L2200)
- `Evasive()` (L3698) works by threat bearing (`threatDirectionFactor`):
  - threat within about 28° of the nose: break sideways, at a magnitude of 500/distance;
  - threat behind: corkscrew about prograde;
  - flank: jink up/down.
  - With RCS (space mode) it also calls `RCSEvade()` with a lateral translation vector, for example "forward incoming fire, flank L/R". A random sign `evasionNonlinearityDirection` is chosen at the start of each evasion.
  — [BDModulePilotAI.cs L3698–3960](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModulePilotAI.cs#L3698)
- Missile evasion has a kinematic sub-state machine `KinematicEvasionStates { None, ToTarget, Crank, Notch, TurnAway, NotchDive }` — [BDModulePilotAI.cs](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModulePilotAI.cs)
- The "squiggly squid" weave: while extending or evading, `FlyToPosition` rotates the desired direction by `evasionNonlinearity` degrees around the target direction, at a time-varying phase, "to make us harder to hit" — [BDModulePilotAI.cs L2928–2947](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModulePilotAI.cs#L2928)
- Extending is BDArmory's anti-joust and anti-overshoot fix:
  - `RequestExtend`/`StopExtending` with a cooldown (`extendAbortTimer`);
  - per-weapon distances: `extendDistanceAirToAir` 300, `extendDistanceAirToGroundGuns` 1500, `extendDistanceBombing` 1000;
  - trigger conditions on the target: `extendTargetVel`, `extendTargetAngle` (78°), `extendTargetDist`;
  - an abort if separation is not growing (`extendMinGainRate`, `extendAbortTime`);
  - `extensionCutoffTime`.
  — [BDModulePilotAI.cs CheckExtend L3189, FlyExtend L3415](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModulePilotAI.cs#L3189)
- Vessel collision avoidance (`PredictCollisionWithVessel`, L2400):
  - uses `TimeToCPA` analytically ("Use the nearest time to closest point of approach ... instead of iteratively sampling"), over `vesselCollisionAvoidanceLookAheadPeriod` (1.5 s);
  - flags danger if the predicted separation is less than `collisionAvoidanceThreshold` + target radius;
  - gives asteroids (`VesselType.SpaceObject`) extra look-ahead time;
  - ignores missiles ("evasive will handle avoiding missiles") and very light objects (`AvoidMass`).
  — [BDModulePilotAI.cs L2400–2440](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModulePilotAI.cs#L2400)
- Steering: PID (`steerMult`, `steerKiAdjust`, `steerDamping`, optional per-axis `threeAxisPID`, dynamic damping) with auto-tuning (`PIDAutoTuning`). Limits: `maxAllowedGForce`, `maxAllowedAoA`, `maxSpeed`/`minSpeed`, `cornerSpeed`. Ramming (`allowRamming`) when out of weapons. — [BDModulePilotAI.cs](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModulePilotAI.cs)

**Newtonian pilot (`BDModuleOrbitalAI.cs`)**
- Status priority in `UpdateStatus()` (L1018), highest first:
  1. `AvoidingCollision` (`FlyAvoidOthers()`)
  2. `Evading` (missile inside the evade threshold)
  3. `CorrectingOrbit` (unsafe orbit, but only when outside weapon range and more than 10 s from CPA)
  4. `Commanded` (orders from the WingCommander: FlyTo, Follow, Attack)
  5. `Ramming` (no weapons left)
  6. `Withdrawing`
  7. `Firing`
  8. `Maneuvering`, with `Idle` and `Stranded` as fallbacks
  — [BDModuleOrbitalAI.cs L305, L1018–1080](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModuleOrbitalAI.cs#L1018)
- Decisions are re-evaluated at `combatUpdateInterval` 2.5 s and `emergencyUpdateInterval` 0.5 s, not every frame. This is a hysteresis and commitment mechanism. — [BDModuleOrbitalAI.cs L28–29](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModuleOrbitalAI.cs#L28)
- Maneuvering sub-states (`Maneuver()`, L590–930):
  - "Maneuvering (Away)" if closer than `MinEngagementRange`.
  - "Kill Velocity" if the relative speed is too high and the ship is approaching the intercept. It burns along the relative velocity, using reverse thrust if that keeps the nose on target, "as late as possible" when on a gun-range intercept.
  - "Intercept Target" if beyond max range: burn `Intercept(relPos, relVel).normalized * ManeuverSpeed + relVel`.
  - Within weapon range: "Kill Angular Velocity" (stop the line-of-sight rotation, governed by `firingAngularVelocityLimit`), "Increasing Velocity" (toward `firingSpeed`), or "Drift" (coast while pointing at the last firing solution).
  — [BDModuleOrbitalAI.cs L590–990](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModuleOrbitalAI.cs#L931)
- Missile evasion in vacuum: point the ship's up-axis perpendicular to the incoming missile vector, then burn and fire RCS that way. Collision avoidance: burn full along `-collisionAvoidDirection`, with a 10 s look-ahead (`vesselCollisionAvoidanceLookAheadPeriod` = 10). — [BDModuleOrbitalAI.cs L596–625, L278](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModuleOrbitalAI.cs#L596)
- Thruster-usage options: `ReverseThrust`, `FiringRCS`, `ManeuverRCS`, `EngineRCSRotation/Translation` and `BroadsideAttack`. Evasion options: `evasionRCS`, `evasionEngines`, `evasionErraticness`. — [BDModuleOrbitalAI.cs L113–270](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModuleOrbitalAI.cs#L113)
- Squad coordination: `ModuleWingCommander.cs` issues `PilotCommands.FlyTo/Follow/Attack`. Followers hold `GetFormationPosition()` (L2091) and skip collision avoidance against their own leader (L1627). — [BDModuleOrbitalAI.cs](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModuleOrbitalAI.cs#L1627), [ModuleWingCommander.cs](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/ModuleWingCommander.cs)

### Inferences
- For Newtonian dogfights, BDArmory's working recipe is: intercept, then kill relative velocity late, then hold range and null the line-of-sight rate while firing, then drift. Avoidance runs on analytic CPA, not sampling. That breakdown maps well onto Turnfighter's main and retro engines plus RCS.
- BDArmory sets a fixed priority order (survive, then obey orders, then fight) and re-plans on a coarse timer. A turn-based game gets that commitment for free: each plan covers one turn.

### Gaps
- `MissileFire.cs` (target selection and scoring) and `ModuleWingCommander.cs` were not read in detail. Target-scoring weights are unverified.
- The body of `FlyAvoidOthers()` (how the avoid direction is blended) was not read.

---

## 3. Endless Sky: 2D inertial ships with drag, personality flags, scored target choice

### Takeaway
Endless Sky uses one big `AI::Step()` loop. Each ship does target-finding, aiming and auto-fire, then picks one movement routine (`MoveIndependent`, `MoveEscort`, `KeepStation`, `CircleAround`, `MoveTo`, `Stop`). Behaviour differences come from personality flags. Targets are chosen by a single additive score, with explicit penalties for over-subscribed targets.

### Cited Findings
- Per-frame loop: `AI::Step` runs `DoCloak` → `FindTarget` (staggered, about twice a second) → `AimTurrets`/`AutoFire` → flee checks → personality branches (`DoSwarming`, `DoSurveillance`, …). It then picks a movement routine (`FollowOrders`, `MoveIndependent`, `MoveEscort`, `KeepStation`, `CircleAround`, `Stop`), then runs `DoScatter` and `SetCommands`. — [AI.cpp](https://github.com/endless-sky/endless-sky/blob/master/source/AI.cpp)
- `FindTarget` takes the lowest score:
  - distance is projected about 60 frames ahead using velocities;
  - −500 for the previous target or the parent's target (stickiness);
  - +500 or more if more than two ships already target this foe (spreading);
  - +5000 for disabled foes unless the ship plunders;
  - +1000 for unarmed foes;
  - −1000 for foes that boarded friendly ships;
  - small bonuses for low shields or hull.
  - `ShouldSwitchTarget` drops a target that is disabled, fleeing or untargetable.
  — [AI.cpp](https://github.com/endless-sky/endless-sky/blob/master/source/AI.cpp)
- Inertia handling: `MoveTo` offsets the goal by `StoppingPoint` so the ship brakes early. `Stop` compares the stopping time with the main engine (flip and burn) against reverse thrusters. `KeepStation` and `Swarm` predict the target's position with `LEAD_TIME`. A code comment says "Drag is not applied when not thrusting", so the game is not pure Newtonian. — [AI.cpp](https://github.com/endless-sky/endless-sky/blob/master/source/AI.cpp)
- Personality flags used in AI.cpp: `Staying`, `Daring`, `Coward`, `Timid`, `Hunting`, `Opportunistic`, `Vindictive`, `Merciful`, `Disables`, `Plunders`, `Swarming`, `Unconstrained`, `Nemesis`, `Escort`, etc. — [AI.cpp](https://github.com/endless-sky/endless-sky/blob/master/source/AI.cpp)
- Fleets: escorts follow a parent (`MoveEscort`, `MoveInFormation` with `FormationPositioner`). `AskForHelp`/`CanHelp` let disabled ships call nearby allies. — [AI.cpp](https://github.com/endless-sky/endless-sky/blob/master/source/AI.cpp)

### Inferences
- A single additive target score with three terms (stickiness, over-subscription, and objective weight such as bombers first in the intercept scenario) is enough for a squadron layer.
- `StoppingPoint` (plan the brake before arrival) and the flip-versus-retro stopping-time comparison apply directly to main and retro engines.

### Gaps
- The second half of AI.cpp (`Attack`, `AimTurrets`, `DoScatter`) was not read, so the attack geometry and the scatter (anti-collision) logic are unverified.

---

## 4. Naev: Lua task stack and per-class attack profiles

### Takeaway
Naev's AI is Lua. Ships run a stack of tasks (`ai.pushtask("attack", enemy)`, `ai.pushsubtask("_attack_zigzag", target)`). An attack profile per ship class (fighter, bomber, corvette, capital, drone) has a `think()` (retarget) function and an `atk()` (fly and shoot) function. Melee patterns are picked by target mass and range bands.

### Cited Findings
- Attack profiles by class live in `dat/ai/core/attack/`: `fighter.lua`, `bomber.lua`, `corvette.lua`, `capital.lua`, `drone.lua`, `generic.lua`, `pacifist.lua`, `util.lua` — [naev attack dir](https://github.com/naev/naev/tree/main/dat/ai/core/attack)
- `atk_fighter.think()`:
  - 30% chance to keep the current target;
  - no switch if within `range * mem.atk_changetarget`;
  - otherwise push an attack on `atk.preferred_enemy(...)`.
  — [fighter.lua](https://github.com/naev/naev/blob/main/dat/ai/core/attack/fighter.lua)
- `atk_fighter.atk()`:
  - beyond `range * mem.atk_approach` (with ammo): `atk.ranged`;
  - otherwise, if the target mass is below 200: `atk.space_sup` (dogfight);
  - else `atk.flyby` (pass through).
  — [fighter.lua](https://github.com/naev/naev/blob/main/dat/ai/core/attack/fighter.lua)
- `atk.flyby` uses three range bands:
  - beyond 3× weapon range: face, then accelerate;
  - 0.75–3×: approach on an offset turn;
  - close: `ai.aim` and fire, accelerating only if `mem.aggressive`. A comment notes this is "the only difference between the aggression levels".
  — [util.lua L230–290](https://github.com/naev/naev/blob/main/dat/ai/core/attack/util.lua#L230)
- `atk.decide_zz()` pushes a zigzag subtask when out of range, facing and closing on the target, and taking fire. It is gated by `mem.atk_skill <= 0.45 + 0.55*mem.rand`, so skill is a dice threshold. — [util.lua L131–150](https://github.com/naev/naev/blob/main/dat/ai/core/attack/util.lua#L131)
- `atk.check_seeable()` sends the ship to the last seen position, with a comment admitting "we are not supposed to know [target:pos()]". `atk.keep_distance()` turns away if too close. — [util.lua L95–130](https://github.com/naev/naev/blob/main/dat/ai/core/attack/util.lua#L95)

### Inferences
- Naev's task stack (push a subtask such as zigzag on top of attack, pop it when done) is a clean way to layer "pilot mode" over "manoeuvre primitive". Range bands as fractions of weapon range transfer to any scale.

### Gaps
- `dat/ai/tpl/generic.lua` returned 404 (the file has moved). The `core.lua` mem defaults (`armour_run`, `shield_run`, `formation`, leader-follow) could not be grepped and are unverified.

---

## 5. Oolite: native behaviour enum plus a JS priority-list AI

### Takeaway
Oolite separates native manoeuvre behaviours written in Objective-C (`BEHAVIOUR_ATTACK_FLY_TO_TARGET`, `..._FLY_FROM_TARGET`, `EVASIVE_ACTION`, `AVOID_COLLISION`, and so on) from a JavaScript "Priority AI". The Priority AI is an ordered list of `{condition, configuration, behaviour, truebranch/falsebranch, reconsider}` entries, re-evaluated every `reconsider` seconds.

### Cited Findings
- Native behaviours include:
  - attack: `ATTACK_TARGET`, `ATTACK_FLY_TO_TARGET`, `ATTACK_FLY_FROM_TARGET`, `ATTACK_FLY_TO_TARGET_SIX`, `ATTACK_FLY_TO_TARGET_TWELVE`, `ATTACK_BREAK_OFF_TARGET`, `ATTACK_SLOW_DOGFIGHT`, `ATTACK_SNIPER`, `ATTACK_BROADSIDE(_LEFT/_RIGHT)`, `CLOSE_TO_BROADSIDE_RANGE`, `CLOSE_WITH_TARGET`;
  - defence and avoidance: `RUNNING_DEFENSE`, `FLEE_TARGET`, `EVASIVE_ACTION`, `FLEE_EVASIVE_ACTION`, `AVOID_COLLISION`;
  - other: `INTERCEPT_TARGET`, `FORMATION_FORM_UP`, `FORMATION_BREAK`, `STATION_KEEPING`.
  — [OOBehaviour.tbl](https://github.com/OoliteProject/oolite/blob/master/src/Core/Tables/OOBehaviour.tbl)
- The priority list is searched top-down, and the first valid `behaviour` runs. `reconsider` sets the delay before the next evaluation. Conditions and behaviours run with `this` set to the PriorityAIController. — [Oolite PriorityAI docs](https://wiki.alioth.net/index.php/Oolite_PriorityAI_Documentation)
- Library pieces:
  - combat: `behaviourDestroyCurrentTarget`, `behaviourRepelCurrentTarget` (breaks off if the target flees), `behaviourFleeCombat`, `behaviourAvoidCascadeExplosion`;
  - odds: `conditionCombatOddsTerrible/Bad/Good/Excellent`, `conditionLosingCombat`, `conditionGroupAttritionReached`;
  - targeting: `configurationAcquireCombatTarget`, `configurationAcquireOffensiveEscortTarget`, `configurationAcquireDefensiveEscortTarget`;
  - groups: `conditionIsGroupLeader`, `configurationAppointGroupLeader`, `behaviourEscortMothership`, `conditionMothershipUnderAttack`, `conditionGroupIsSeparated`.
  — [Oolite PriorityAI docs](https://wiki.alioth.net/index.php/Oolite_PriorityAI_Documentation)

### Inferences
- Oolite's "combat odds" conditions and "group attrition reached" are a ready-made disengage trigger and posture input for the squadron layer. The six/twelve attack variants (attack from behind versus head-on) are a nice set of approach primitives.

### Gaps
- I did not read the native ShipEntity.m implementation of each behaviour.

---

## 6. Vega Strike: Newtonian with fly-by-wire, XML-scripted manoeuvre library

### Takeaway
Vega Strike stacks orders. `AggressiveAI` picks a manoeuvre script from XML logic (`default.agg.xml`) and interrupt files (`default.int.xml`), keyed by faction and personality. Manoeuvres are hard-coded primitives (barrel roll, loop-around, Shelton slide, veer away, evade). A fly-by-wire flight computer turns desired velocity into thrust in a Newtonian sim.

### Cited Findings
- Hard-coded manoeuvre primitives: `BarrelRoll`, `EvadeLeftRight/UpDown`, `AfterburnEvade*`, `LoopAround` (aggressive, fast and slow variants), `FacePerpendicular*`, `RollFacePerpendicular*`, `VeerAway`, `VeerAndVectorAway`, `SheltonSlide`, `AfterburnerSlide`, `SkilledABSlide`, `TurnAway`, `TurnTowards(ITTS)`, `MatchVelocity`, `Kickstop`, `CoastToStop`, `FlyStraight` — [hard_coded_scripts.cpp](https://github.com/vegastrike/Vega-Strike-Engine-Source/blob/master/engine/src/cmd/ai/hard_coded_scripts.cpp)
- `AggressiveAI` loads `default.agg.xml` and `default.int.xml` (logic and interrupt) by faction and name with a `personalityseed`. It has `ProcessCurrentFgDirective(Flightgroup*)` and `ReCommandWing(Flightgroup*)` for flightgroup orders, and `aggressivity` defaults from `configuration().unit.default_aggressivity_flt`. — [aggressive.cpp](https://github.com/vegastrike/Vega-Strike-Engine-Source/blob/master/engine/src/cmd/ai/aggressive.cpp)
- `FireAt::ChooseTargets` rate-limits how many craft may search for targets per physics frame ("this is an expensive operation, and needs to be spread out"). It also enforces a minimum time between target switches, and limits candidates via `search_max_role_priority` and `search_max_candidates`. — [fire.cpp L480–560](https://github.com/vegastrike/Vega-Strike-Engine-Source/blob/master/engine/src/cmd/ai/fire.cpp#L480)
- In `MoveToParent::Execute` a comment says "We need to end up at destination with positive velocity, but no more than we can decelerate from in a single simulation_atom". `ChangeHeading::OptimizeAngSpeed`/`TurnToward` do the same bang-bang style control for rotation. — [navigation.cpp L145–330](https://github.com/vegastrike/Vega-Strike-Engine-Source/blob/master/engine/src/cmd/ai/navigation.cpp#L145)
- In the fly-by-wire computer, the desired velocity is capped to `set_speed` "so the flight computer stops requesting more than the set speed while turning". Velocity is limited by the computer, not by drag. — [flybywire.cpp ~L158](https://github.com/vegastrike/Vega-Strike-Engine-Source/blob/master/engine/src/cmd/ai/flybywire.cpp#L158)

### Inferences
- In Vega Strike, the "manoeuvre layer" is a library of named canned manoeuvres chosen by scripted logic. That is the opposite of Turnfighter's planned search over inputs, but the named list (Shelton slide, veer-and-vector-away, kickstop) is a useful seed set of candidate manoeuvres to include in a search.

### Gaps
- The XML logic files (`ai/events/*.xml`) and their conditions were not read.

---

## 7. Allegiance: drones in shipIGC.cpp, command stack, lead plus speed matching

### Takeaway
Allegiance drones (wingmen, miners, builders) hold a command stack: `c_cmdAccepted` (the order given), `c_cmdPlan` (what it is doing now) and `c_cmdCurrent`. Command IDs include `c_cidAttack`, `c_cidDefend`, `c_cidGoto`, `c_cidRepair`, `c_cidMine`, `c_cidBuild`. The attack logic solves for lead, turns to face it, and modulates throttle to hold range relative to the projectile lifespan, with a dodge cooldown.

### Cited Findings
- `SetCommand(c_cmdPlan, target, c_cidAttack)`. While on `c_cidDefend` it attacks threats and then returns to the defended object ("Check if we should rather return to the c_cidDefend target"). `PickDefaultOrder()` runs when it has no orders. — [shipIGC.cpp L2353–2410](https://github.com/FreeAllegiance/Allegiance/blob/master/src/Igc/shipIGC.cpp#L2353)
- Attack loop:
  - `solveForLead(this, target, weapon, &direction, fShootSkill)`, then `turnToFace(direction, dT, this, &m_controls, fTurnSkill)`;
  - throttle `0.5 + (π − angleToLead)/(2π)` ("make the drone always fly hard");
  - then range bands on the lead time `t` against the projectile `lifespan` (below 0.45×, below openFire%, below 1.5×), choosing forward/back/afterburner to hold relative closing speed.
  — [shipIGC.cpp L2455–2560](https://github.com/FreeAllegiance/Allegiance/blob/master/src/Igc/shipIGC.cpp#L2455)
- Skill knobs `fShootSkill`/`fTurnSkill` default to 0.75 and are overridden by `m_fShootSkill`/`m_fTurnSkill`. Shoot skill drops to 0.5 when the target is not visible ("can still guess where the target is"). `Dodge()` returns `bDodge`, and `m_dodgeCooldown = 100` suppresses firing while dodging. — [shipIGC.cpp L2359–2368, L2459](https://github.com/FreeAllegiance/Allegiance/blob/master/src/Igc/shipIGC.cpp#L2359)
- Scripted bot players ("Pigs") use a behaviour-stack framework under `src/Pigs/PigSrv/` (`PigBehaviorStack.cpp`, `PigBehaviorScript.cpp`) — [Allegiance repo tree](https://github.com/FreeAllegiance/Allegiance/tree/master/src/Pigs/PigSrv)

### Inferences
- Allegiance holds range in units of projectile time of flight rather than distance. That scales automatically across weapons (guns versus shotguns in Turnfighter).

### Gaps
- `solveForLead`, `turnToFace` and `Dodge` are defined elsewhere (probably `src/Igc/common.cpp`, unverified) and were not read. Allegiance physics (max speed and drag behaviour) was not checked.

---

## Cross-cutting answers

### Takeaway
- **Newtonian flight:** Only BDArmory's Orbital AI plans fully in relative position and velocity under true Newtonian physics (intercept, then kill velocity, then fire while drifting, with CPA avoidance). Vega Strike is Newtonian but hides it behind a fly-by-wire velocity computer. Endless Sky has drag, and fs2open is damped.
- **Common structure:** Every mature game uses a priority or state machine over a small set of modes, with timers and hysteresis.
- **Common fixes:** a disengage/extend mode against circling and jousting, attacker caps against dogpiling, and timeouts that force a return to attack.

### Cited Findings
- **Stalemates and endless circling:**
  - fs2open `SM_GET_AWAY` ("prevent endless circling") plus a time- and distance-threshold stalemate detector — [aicode.cpp L9276, L9330](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp#L9330)
  - BDArmory "Extending" with abort-if-not-gaining-separation — [BDModulePilotAI.cs](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModulePilotAI.cs#L3189)
- **Collisions and jousting:**
  - fs2open `might_collide_with_ship` leads to `SM_AVOID` or reverse thrust, and `Target_collision` sets a short avoid — [aicode.cpp L9355](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp#L9355), [ai_flags.h](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/ai_flags.h)
  - BDArmory uses analytic CPA, with extra margin for asteroids — [BDModulePilotAI.cs L2400](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModulePilotAI.cs#L2400)
  - BDArmory Orbital starts killing velocity before the merge — [BDModuleOrbitalAI.cs L931](https://github.com/BrettRyland/BDArmory/blob/master/BDArmory/Control/BDModuleOrbitalAI.cs#L931)
- **Dogpiling:**
  - fs2open `max_attackers` — [aicode.cpp](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp)
  - Endless Sky +500 penalty above two attackers — [AI.cpp](https://github.com/endless-sky/endless-sky/blob/master/source/AI.cpp)
- **Target thrash:**
  - fs2open retarget timer — [aicode.cpp](https://github.com/scp-fs2open/fs2open.github.com/blob/master/code/ai/aicode.cpp)
  - Endless Sky −500 stickiness — [AI.cpp](https://github.com/endless-sky/endless-sky/blob/master/source/AI.cpp)
  - Naev 30% keep chance and a distance hold — [fighter.lua](https://github.com/naev/naev/blob/main/dat/ai/core/attack/fighter.lua)
  - Vega Strike minimum switch time — [fire.cpp](https://github.com/vegastrike/Vega-Strike-Engine-Source/blob/master/engine/src/cmd/ai/fire.cpp#L480)
- **Difficulty knobs seen in practice:**
  - aim error and lead ramp-up (fs2open `ai_accuracy`, `in_range_time`, `predict_position_delay`);
  - shoot and turn skill (Allegiance `fShootSkill`/`fTurnSkill`);
  - reaction delays (fs2open `max_aim_update_delay`, retarget timer);
  - manoeuvre-mix probabilities (fs2open `*_percent`; Naev `atk_skill` for zigzag);
  - aggression (Naev `mem.aggressive` accelerate-through; fs2open `ai_courage` and `ai_patience`; Vega Strike `aggressivity`).
  — sources as cited in sections 1, 4, 6 and 7.

### Inferences
- A good fit for Turnfighter is:
  - **Squadron layer:** Endless Sky-style additive target scores, an fs2open-style attacker cap, and Oolite-style odds and attrition checks to set posture (attack, hold, disengage).
  - **Pilot layer:** an fs2open- or BDArmory-style small state machine with minimum and maximum durations, a stalemate detector and an explicit extend mode.
  - **Manoeuvre layer:** BDArmory Orbital's Newtonian phases (intercept, kill relative velocity, null line-of-sight rate and fire, drift) and CPA collision checks as the scoring terms. Vega Strike's canned manoeuvres can seed the candidate set for the search.
- No surveyed game searches over control inputs with a forward sim the way Turnfighter plans to. They all use hand-written controllers (PID, bang-bang, turn-to-face). The search layer is new ground here, so the OSS games inform the pilot and squadron layers and the scoring terms, not the search itself.

### Gaps
- I found no OSS game that runs a forward-simulated search over control inputs for fighter AI. I did not search exhaustively; I checked only the projects above.
- I did not check Flight of Nova (it is not obviously open source) or other small OSS Newtonian games.
- Developer postmortems or blogs on documented failure modes were not searched. The failure-mode evidence here comes from code comments only.
