# Variety plan (2026-12-01, draft for the user to pick from)

Nothing here is approved or scheduled. The user picks; each pick is built and played before the next.

## Why

The tools work. The user's exports (`node checks/player_trends.mjs playtests/*.json`, 14 finished matches) show
13 wins and 1 mutual wipe. 3v3 games have dropped from 8–25 turns to 4–8, and recent matches lose no fighters. First
hits now land on turn 2–3. User (2026-12-01): a match that ends in 4 turns isn't great. Making the AI more
accurate or tougher "just kicks the can". What's missing is gameplay variety and more tools.

Reading (Claude's, not measured): almost nothing in a fight is scarce or costly. The guns fire whenever SMART says
a shot might be close, and thrust is free and unlimited. So the best plan is the same every turn: get to your range
and fire.

## How we add things without breaking what works

1. **New mechanics start in a lab scenario** of their own, as Reinforcements did. Existing scenarios don't change
   until the user has played it and said yes.
2. **Guard rails:**
   - `checks/fingerprint.mjs`: existing scenarios play out identically;
   - `checks/replay_check.mjs`: exports still re-run;
   - an AI-vs-AI check for the new thing's own claim.
3. **One at a time.** The user plays it before the next one starts. If it isn't liked, it gets deleted, not tuned
   forever.
4. **The test for an addition: it gives the player a new decision.** Not just more numbers.
5. **Same controls for the AI and the player** (standing rule). Every tool here is one the AI uses too.

## User decisions so far (2026-12-01)

- **Thrust:** no fuel limit on normal thrust. A strong burst with limited uses is wanted.
- **Ammo:** limited ammo is good in theory, but a player must never be left with no ammo and nothing to do but run
  and lose. A retreat option isn't practical yet. Ammo is better after special weapons.
- **Wanted:** commitment tools and different enemies.

## Candidates

Costs are rough guesses: S = a day-sized change, M = several pieces (sim + UI + AI), L = a new system.

### A. Burst thruster ("kick"), S–M

**Status:** built 2026-12-01 (sim.js `KICK`; six switches under RCS strafe; AI `ZG.W_KICK`), tried in a lab
scenario, then made default in every scenario at the user's call ("let people try it some and see how they feel").
Values: 160 m/s² for 0.5 s, 2 charges, one back every 4 turns. Open: no visual for a kick firing yet; g-force (below).

**G-force (raised by the user 2026-12-01, not built).** Nothing in the game models g today: main thrust is ~3 g,
RCS ~2.3 g, and turning has no g at all because rotation is decoupled from velocity. A kick is ~16 g for 0.5 s, the only
high-g event. Options to discuss:
- **Recovery after a kick:** the pilot is shaken for a moment. For example, no gunfire and reduced turn rate for ~0.5–1 s
  after the push. It's simple, it shows in the ghost (it's part of the order), and it makes a kick cost aim, not just a
  charge.
- **Direction matters**, as with real tolerance: eyeballs-in (FWD/AFT) is tolerated far better than head-to-foot
  (UP/DN). Up or down kicks would cost a longer recovery than forward or back. This is a decision, not just flavour.
- **A g meter from all acceleration,** with penalties past a threshold. This is the most general option but adds a
  resource to watch every turn. Possibly too much for a burst used twice a match.

- **What it is:** one short, very strong impulse in a direction you choose (any of main, retro, strafe or vert), for
  a big change in momentum: a hard stop, a sudden sidestep, a reversal. It's placed on the turn bar like a cut, at
  the moment it fires.
- **Charges:** 2 per ship, and one comes back every few turns, so you're never locked out for good. A fixed number
  per match is the alternative.
- **The decision:** when to spend it. Dodge flak now, or save it to break off a pursuit later? The enemy has it too,
  so its moves are less certain.
- **Sim:** a new order field plus a charge count on the ship. Since the order is recorded, replays still work.
- **UI:** a control, a mark on the timeline, and charge pips in the roster.
- **AI:** add "kick in direction X at time t" to the candidate set when a charge is available.
- **Lab:** the 3v3 with kicks.
- **Check:** in AI-vs-AI, kicks get used and change outcomes (dodged hits, broken pursuits). Existing scenarios'
  fingerprint is unchanged.
- **Open:** strength (×3–5 main thrust for 0.5 s?), recharge rate, whether it's visible to the enemy when used.

### B. Special weapons: the commitment tools (limited ammo lives here)

The gun stays unlimited, so running dry on specials never leaves you helpless. That covers the ammo worry
without a retreat mechanic.

- **B1. Missiles + countermeasures, L.**
  - **How it works:** keep the target inside a seeker cone for about 1–2 s to get a lock (it can carry over across
    turns), then fire. The missile has its own thrust and turn rate, so it can be outflown by a hard turn or a kick,
    or decoyed with a countermeasure.
  - **Ammo:** about 2 missiles and 2 countermeasures per ship.
  - **Decisions:** spend positioning time to get a lock. When one is coming at you: dodge, kick or flare?
  - **Cost:** a new guided projectile, lock state across turns, a lock progress display, AI firing and AI evasion.
    This is the biggest item on the list.
- **B2. Charged shot / rail, M.**
  - **How it works:** hold the aim steady for a charge time, then one heavy, fast round (for example 2 damage).
    A few shots per match.
  - **Decision:** commit to a steady aim and trade manoeuvring for a likely heavy hit.
  - **Cost:** cheaper than missiles, since there's no guidance. The scope already shows where rounds go.

Limited ammo for the main gun stays parked until these have been played.

### C. Enemy types: each needs a different answer

- **C1. Interceptor, S.**
  - **What it is:** a fighter with more thrust and turn rate, 2 HP, and a lighter gun.
  - **Answer:** don't chase it; make it come through your fire.
  - **Cost:** data (ships.js) plus pilot skill settings. It fits a mixed 3v3, or a reinforcement wave of
    interceptors.
- **C2. Gunship, M.**
  - **What it is:** a slow, heavier ship (about 6–8 HP) with a gun turret (a new turret weapon on the existing
    turret system) plus a nose gun.
  - **Answer:** you can't joust it. Work its turret's slew and reach, kick past it, or bring a special weapon.
- **C3. Missile boat:** carries B1 missiles. Needs B1 first.
- **C4. Point-defence corvette (later):** a bigger ship with PD against missiles. Goes with objectives.

### D. Mixing (after A–C)

Scenarios drawn from a roster (for example 2 fighters + 1 gunship, or a wave of interceptors), using the existing
spawn and wave code. Most of the variety comes from mixing.

## Suggested order

1. **A. Burst thruster:** the user's own idea, small, and a tool for both sides.
2. **C1. Interceptor:** the cheapest enemy variety. It also tests whether varied enemies feel different at all.
3. **B1. Missiles + countermeasures:** the main commitment tool. B2 if missiles turn out too heavy.
4. **C2. Gunship.**
5. **D. Mixed rosters.**

**Readout after each:** turns-to-win and losses in the user's exports (`checks/player_trends.mjs`), plus whether
the user felt a new decision.
