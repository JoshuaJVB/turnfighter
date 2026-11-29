# Turn cuts (player) + flight controller (AI) - plan, 2026-11-29

User decisions (2026-11-29):
- Players can cut a turn into parts, as many as they like ("if we allow them to cut then they should be allowed to cut").
- The AI flies a per-step controller; what it flies is stored and shown as cuts, the same format as the player's.
- The player does NOT get a controller for now (it changes the game's shape). Keep the door open for later
  (e.g. a formation mode flown by controller, broken when combat starts).
- Fairness line: both sides commit at the start of the turn, from the same information. The AI's controller may read
  its own predicted state and the predicted enemy, never the enemy's real moves this turn.

Reference: Phantom Brigade timeline (claude/phantombrigade_re/TIMELINE_NOTES.md): hover to scrub a preview, actions
snap when a slot is taken, the next order starts where the last ends.

## What exists today (checked in code)
- One input set per ship per turn: `resolveTurn(world, cmds)` reads `cmds[id]` for every step (sim.js:316);
  `predict(s, cmd)` the same (sim.js:231).
- Inputs already ramp: `step` lags controls toward the command (`lagControls`, sim.js:192), so a cut gives a short
  ramp, not a jump.
- `brake` is already a per-step rule on the ship's own state (`brakeCommand`, sim.js:191): precedent for a controller.
- Exports store one packed input array per ship per turn (`packCmd`, matchrec.js:21); replay.js unpacks it.
- The AI scores up to ~120 candidate input sets, each predicted over the whole turn (ai_zerog.js:122-140).
- Opponents are assumed to repeat last turn's inputs (match_runner.js, "what the opponents assumed").

## Steps, each with its check

1. **Sim: a turn order is a list of parts.** `[{ t: 0, cmd }, { t: 1.4, cmd }, ...]`, times snapped to 0.1 s.
   A single input set still works (= one part). `resolveTurn` and `predict` pick the part for each step.
   Check: every export in playtests/ replays with the same mismatch as before (`checks/replay_check.mjs`), and an
   AI-vs-AI harness run gives bit-identical results to before the change (single-part orders change nothing).

2. **Exports and replays carry parts.** Format v2: per ship, a list of `[t, packed inputs]`; v1 files still load.
   "Repeat last turn" becomes "repeat the last part".
   Check: old exports load and replay; a hand-made two-part export replays exactly in Node and in the browser.

3. **Player cuts (UI).**
   - Hover the selected ship's ribbon: a marker snaps to 0.1 s and shows the time; the moving ghost stops there and
     every ship's ghost jumps to that moment. Mouse off: the loop resumes.
   - Click: cut there. The new part starts with the same inputs, so nothing moves until you edit.
   - The cockpit edits the selected part (the new one after a cut; click a part on the ribbon to pick another).
     Editing a part never moves the path before it.
   - Drag a notch to move the cut (later parts re-simulate live); right-click a notch (or a key) to remove it.
   - A 0-2.3 s turn bar under the cockpit shows parts and notches; clicking/dragging there does the same as on
     the ribbon (for when the ribbon is edge-on, far, or behind the camera).
   - Next turn starts from the last part's inputs.
   Check (running game, screenshots): on a fields seed with a rock-impact warning, cut before the impact, steer the
   second part, warning clears; the turn resolves along the previewed path; the export replays exactly.

4. **AI flight controller.** Inside its prediction, every step: steer toward the wanted velocity, steer around rocks
   ahead, keep the nose toward the lead point. Reads only its own predicted state and the predicted enemy (same as
   the ghosts the player sees). Candidates become controller settings instead of fixed input sets, so the cost stays
   about one predicted turn per candidate. The chosen run is recorded per step and merged into parts (cut where inputs
   change by more than a threshold, at 0.1 s steps like the player).
   Checks:
   - fairness: change the player's orders for the turn, the AI's plan is identical;
   - strength: harness vs the frozen milestone-2 pilot on Open (not worse) and rock impacts on fields / big rock (fewer);
   - cost: planning ms per ship-turn before and after (map_stats);
   - visible: the AI's cuts show on its ribbon in the replay viewer.

Step 3 as built (2026-11-29): one click rule for ribbon and bar instead of "click a part to pick it": clicking inside
the part you're editing cuts it; clicking inside another part selects it (click again to cut that one). Delete removes
the cut that starts the edited part. Measured while testing: a cut can only dodge what the physics allows - sideways
RCS moves a fighter 1/2 x 22.5 m/s^2 x t^2 (about 16 m in 1.2 s), so a 25 m rock seen 1.4 s ahead cannot be dodged
inside the turn whatever the cut; a 10 m rock at 2 s can (cut at 0.4-0.5 s, full strafe).

Step 4 as built (2026-11-29): `ZG.CTRL` in ai_zerog.js, OFF by default until the user picks a setting.
- Exact: 724/724 AI decisions fly exactly the path they were scored on; 689/689 really flown (checks/ctrl_check.mjs).
- Fair: same seed, very different player orders (incl. cuts) -> identical AI plan, in the running game.
- Strength (harness, instant3v3, vs the current one-input-set pilot): decisions every 0.1 s 96.7% (open), 99.4%
  (fields), 94.4% (big rock); every 0.2 s 96.3%; every 0.5 s 95.0% open / 86.3% fields / 82.5% big rock; every ~1.16 s
  (2 parts) 59.2%. vs milestone-2 at 0.5 s: 95.0%. The gain is re-aiming a few times per turn (hit ratio 2.2% vs 0.9%).
- Parts per turn at 0.1 s: mean 15.8, max 23. Planning 5-6 ms per ship-turn (was 9.8: fewer candidates).
- Rock impacts: not clearly better (small samples; the controller side hit slightly more in head-to-heads).

Order: 1, 2, 3, then 4, so no build ever has an AI that can do something the player can't.
Nothing is pushed until 3 and 4 both work.

## Open questions (answer in play, not up front)
- Merge threshold for the AI's parts (fewer parts = easier to read in replays, coarser flight).
- Whether the 0.1 s snap feels right for the player.
- Whether "repeat the last part" is the right guess for the enemy when the AI predicts the player.
