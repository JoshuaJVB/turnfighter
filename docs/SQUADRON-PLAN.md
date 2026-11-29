# Squadron tier: method and checks

The pilot tier (ai_zerog.js, v2) flies one fighter well. Today each fighter still picks its own target
("keep it, else nearest bomber, else nearest"), so a side piles onto one ship, escorts ignore their bombers, and
nobody knows about flak. The squadron tier decides, once per side per turn, **who goes after whom and in what role**.
It hands each pilot a target (and later a station); the pilot still flies it with the v2 method.
Same limits as before: AI and player get the same controls; nothing peeks at committed orders.

Sources for HOW (numbers are ours, swept in the harness): FreeSpace 2 Open `max_attackers` and the `(n+2)/2`
distance penalty against dogpiling; Endless Sky's single additive target score with stickiness and
over-subscription terms; WWII escort doctrine (about a third close, the rest free; Doolittle) and the
Newtonian bracket rule (two attackers 120+ deg apart as seen from the target). Research notes:
`research_notes/Turnfighter AI options/`.

## Steps (one at a time; each judged in the harness against plain v2 before the next)

1. **Target assignment** (`squad.js`). Each fighter scores every enemy:
   distance, stickiness to its current target, a crowding penalty per teammate already on that target,
   bombers first for the side attacking bombers, and "this enemy is on a friend's tail / on our bombers".
   Greedy assignment, deterministic (ship id order).
   *Checks:* dogpile metric (most teammates on one target, per turn) drops; harness score vs v2 in 3v3,
   intercept, escort on held-out seeds is not worse anywhere.
2. **Escort behaviour.** Fighters of a side with bombers get roles: about one-third **close escort** (hold a
   station between the bombers and the nearest threat, engage only threats inside ~1 km of the bombers) and the
   rest **free escort** (go out and engage threats heading for the bombers). Needs a "guard station" option in the
   v2 pilot (wanted velocity = bomber velocity + pull toward the station).
   *Checks:* in intercept (AI escorts) escort-gun kills per match rise from ~0.2-0.3, median bomber life rises,
   attacker time near bombers drops; escort-side harness score up.
3. **Attack split.** The side attacking bombers sends a pair to tie up the escorts while the rest attack the
   bombers. *Checks:* bomber kills per match vs v2-with-step-1; attackers lost.
4. **Flak awareness** (pilot score term): predicted time inside a bomber turret's reach and arcs costs score; prefer
   short high-closure passes. *Checks:* attackers lost to flak drop without fewer bomber kills.
5. **Plan friends in sequence**: each fighter is planned with its teammates' already-chosen paths (not "repeat
   last turn"). *Checks:* friend near-misses and blocked shots drop.

Proof for each step: harness numbers (held-out `test` seeds), a targeted diagnostic for the step's own claim,
and a short in-game check. The user playtests after steps 2 and 4.

## Results so far (2026-11-29)

- **Step 1 (target assignment, `squad.js`, `ai_squad.js`)**: works (most fighters on one target 2.4 -> 1.2-1.4) but
  no measurable gain: 3v3 45-50% +-10 vs plain v2 at every crowding weight (spreading vs focus fire doesn't matter).
- **Step 2 (close escort, guard station)**: worse. Escort scenario 28% +-11 vs v2. Holding a station is passive.
  Shelved. The game still runs plain v2 (ai_zerog.js).
- **Root cause found on the way**: the AI hit at up to 1.2-1.3 km; bombers died to long-range gunfire in ~5 turns
  before any escort could arrive. The user's own hits land at a median ~450 m (max ~640 m). Fix: AI **eyesight**
  (`ZG.EYE`, error in the target's estimated velocity growing with range). EYE 40 puts the AI's median hit range at
  444 m; intercept stops being a sure bomber kill. Bomber flak re-tuned for it (preset-2026-11-29b, ~1 kill/match).
  With eyesight on, plain v2 escorts already kill ~0.7 attackers per match (was ~0.2).
- Next candidates: re-test step 1 with eyesight on; flak awareness (step 4); forward-sweep escorts as a scenario
  option rather than an AI role.
- **Retest of step 1 with eyesight on** (40 pairs): 3v3 50% +-8.8, intercept 46% +-6.5, escort 44% +-6.3 vs v2. Not adopted.
- **Step 4 flak awareness**: nothing reduces flak deaths (attackers must be inside the 1440 m reach to hit anything
  now; a dodge moves ~25 m during a shell's flight vs a 60 m blast). A time-in-reach cost only made it slightly worse.
  Dodging while inside flak reach does cut losses to escort guns (41 -> 24 per 60 intercepts; attackers lost 1.75 ->
  1.43 per match) and on test seeds kills more (1.77 vs 1.46 per match) with the same win rate. Adopted
  (`ZG.FLAK_DODGE`, on).
- **Scenario balance flag**: with preset-2026-11-29b, AI attackers win intercept ~97% and escort ~90% (one dead bomber
  of two is enough). Flak kills ~1 per match as asked; objective balance is a separate design question.

## Redo: teamwork drill (2026-11-29, `ai_pair.js`, `checks/drill_2v1.mjs`)

Pair vs a lone v2 pilot, 100 seeded geometries, 25-turn limit:

| Pair | Wins | Unresolved | Turns to kill | Pair lost / drill | Damage taken | Bracket angle (median) |
|---|---|---|---|---|---|---|
| Plain (two v2s) | 93 | 3 | 12 | 0.24 | 1.46 | 54 deg |
| Planned in sequence | 93 | 2 | 12 | 0.27 | 1.51 | 54 deg |
| Sequence + bracket (350 m, 90 deg) | 76 | 23 | 14 | 0.16 | 1.14 | 96 deg |

3v3 squads with sequence + bracket vs v2: 53% +-10, draws 9%, matches 30 turns (v2 ~20).
Reading: sequential planning changes nothing measurable. The bracket forms (96 deg) and makes the pair harder to hit,
but costs kills; with 2.3 s turns and 90 deg/s rotation the target swings its nose 200 deg per turn, so a 90-120 deg
bracket buys it little. Not adopted; the game keeps plain v2.
