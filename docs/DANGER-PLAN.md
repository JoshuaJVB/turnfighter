# Danger display: lollipops, "could shoot" lines, flak preview, tracked rounds - plan, 2026-11-29

User decisions (2026-11-29):
- Keep our colours (cyan you, red hostile, amber flak events). Borrow technique, not Evangelion's palette.
- Lollipops: yes.
- Enemy guns: you know where enemies fly (the AI commits first, its real orders drive the ghosts, main.js:445),
  but NOT whether they fire. So draw every round they *could* fire if they were firing, but only rounds that pass
  within some range of your ribbon ("only where it crosses you", expanded for drama). It should make fights feel
  active and show what you're dodging.
- Real rounds, once fired, are confirmed and tracked: tie the prediction to the real shots.

What the code does today (checked):
- Fixed guns fire straight down the nose whenever the order has fire on (sim.js:357); rounds fly straight.
- Turrets fire on their own (no fire order), aiming each step at the NEAREST enemy ship and time-fusing at its
  range (sim.js:336-355). So flak this turn depends on your plan; it is exact given everyone's orders.
- A full resolveTurn costs ~5 ms median, 9 ms max (3v3 and intercept, all ships firing, 132 rounds in flight).

## Steps, each with its check

1. **Lollipops.** Selected ship's ribbon: a ring + stalk to the y=0 plane every 0.5 s, small time label; the
   moving / scrub ghost gets a bright stalk. Check (running game): screenshot, rings at 0.5/1.0/1.5/2.0 s match
   the turn bar times when scrubbing there.
2. **"Could shoot" lines (enemy fixed guns).** From each enemy's committed path, a round every 1/rate s as if
   firing, flying straight for its life (stopped by rocks). Draw the ones passing within R (150 m, tunable) of any
   of your planned paths, dashed red; where a round is within a few hit radii of your ship *at the same time*, a
   red ring on your ribbon at that time. Ignores the AI's real fire flag. Recomputed with your plan.
   Check: an enemy ghost pointing across your ribbon draws lines; turn away so it passes > R: lines disappear;
   a forced test (fire on, same orders) - the real rounds fly along the drawn lines.
3. **Bullet ids in the sim** (`owner:shot[:pellet]`) and age/life in history snapshots, so a predicted or
   tracked line can be matched to the real round. Check: fingerprint unchanged (41698934f600, hashing the old
   bullet fields), replay_check unchanged.
4. **Flak + in-flight preview.** After an edit (debounced), run the real turn once with everyone's orders but the
   enemy fighters' fire OFF (so it never reveals whether they fire). Draw: flak this turn as amber dashed paths to
   their real burst points with a blast ring; rounds already in flight at turn start as solid lines (tracked).
   Only things within R of your paths. Check: the turn plays and the flak bursts where the rings were (gap logged).
5. **Tracked during the turn.** While the turn plays: prediction lines go; each real enemy round near you draws a
   solid line from where it is to where it really ends this turn (matched by id). Check: screenshot mid-turn.

## As built so far (2026-11-29)
- Step 1 changed by the user: no lollipops on your ribbon; lollipops on threats only (close-pass rings get a stalk
  to the plane; flak bursts will too).
- Step 2 built in main.js (`couldShots`, `drawDanger`). Filters tuned in play:
  - selected ship only (all three ribbons together covered the screen);
  - a round is drawn only if it comes within RT = 100 m of your ship *at the same moment* (crossing your ribbon
    when you're not there is not a threat); only the part of it within R = 150 m of your ribbon is drawn;
  - ring if within 3 hit radii at the same moment, one per 0.25 s, at most 8. URL: ?dangerR= ?dangerRT=.
  - rounds fired late in the turn that would reach you next turn are not counted (this turn only).
- Exact: the sim's trigger timer is copied, so every real round starts on a drawn line - 0 m gap for all 17 of
  b2's rounds on turn 1 and ~50 per turn on turns 2-4 (seed danger1, filter off). Cost 3-5 ms per edit.
- Density (seed danger1, no new orders): 1-5 lines on quiet turns, 30-43 on the turns where ships got shot down.
- Timing pass (user: "not all of these lines are going to be a danger at the same time"): everything follows the
  moving ghost / scrub clock (`dangerTime`). Each line has its dangerous moment (closest pass to you); it is faint
  (DIM 0.28) unless that moment is within 0.15 s of the shown time (up to LIT 0.6, fading over 0.25 s). A 50 m bright
  tracer streak marks where each nearby round would be at that time. Rings carry their time ("0.9") and light up
  when you reach them. Vertex colours are linear, so levels are raised to ^2.2 (else 12% showed as ~38%).

- Round heads: a dot (like real rounds, fx.js 'dot' style) with an 8 m faint tail; the 50 m streak read as a laser.
- Step 3 built: `bid` (shooter:shot[:pellet]) on every round, in history snapshots and burst events. Fingerprint
  (hashing without bid) still 41698934f600; replay_check, parts_check, parts_export_check pass.
- Step 4 built (`runPreview`, 120 ms after an edit, 1-3 ms): the real turn with every AI ship's guns off.
  Flak bursts within R of the selected ship at that moment (or hitting it): dashed amber shell path from where it was
  fired, a camera-facing ring of the blast radius with an X and a stalk, label "1.8" or "1.8 −0.6 HP", a moving shell
  dot. Rounds already in flight: solid red, clipped and time-faded like the could-shoot lines, with moving dots.
  Exact: intercept seed flak1, 13 turns, all 17 shown bursts happened in the real turn at the same place and frame
  (matched by bid, 0 m / 0 s). Bursts not shown were aimed at other ships (> R from the selected one).
- Step 5 built (`startLive`, `liveTime`, `stopLive`): while the turn plays, each real enemy round near the selected
  ship (same RT / R filters, on its real path) draws a solid red line from where it is to where it really ends; flak
  an amber line to its burst plus the blast ring and label. Rounds show only once fired. The dashed could-shoot lines
  stay until their fire moment: fired -> gone (the solid line takes over), not fired -> fade over 0.35 s. R (replay
  last turn) shows tracked lines only. Checked: intercept flak1 turn 7, playback bursts = preview bursts by bid and
  time (4/4); danger1 turns 1-2, every tracked round starts on a dashed prediction (1/1, 5/5); screenshot mid-turn
  with the lines toggled off/on.

## Flak: why some hits can't be dodged (checks/flak_dodge.mjs, 2026-11-29)
Re-runs each turn where a ship you order took flak, with ~25 constant alternative orders for that ship.
Two intercept exports, 13 flak hits in 7 ship-turns: 8 of 13 hits came from shells fired the PREVIOUS turn
(bursting 0.2-1.0 s into the turn), the rest from shells fired 0.3-0.4 s before bursting (close range).
In 5 of 7 ship-turns no alternative plan avoided most of the damage. Physics: to get 60 m (blast radius) off the
aim point takes 2.3 s of full RCS (22.5 m/s^2) or 2.0 s of main thrust (30 m/s^2).

Out of scope here: High Speed barber pole (next), ensemble spreads (only needed if AI orders were ever hidden).

## Option 1 built: next-turn bursts in the planning preview (2026-11-29)
`runPreview` also runs next turn once with every ship holding its last inputs (that is how next turn starts; AI guns
off) and shows the flak shells already flying at this turn's end that burst near the selected ship then: same amber
path + ring, label "next turn 0.9 −0.7 HP if you hold". Holding, not coasting: a first try that assumed you coast
was 31-46 m / 0.1 s off on 3 of 6 shells (the proximity fuse fired as the ship kept thrusting).
Checked (intercept flak1, holding controls): 6/6 predicted next-turn bursts happened at the same frame, 0 m, same
damage. Preview cost 1.4-4.8 ms. Not yet: during playback (step 5), shells that burst next turn get no tracked line.
Does the warning help? checks/flak_dodge.mjs, changing the turn BEFORE and holding it: of the 4 hit turns caused by
previous-turn shells, 3 could have avoided nearly all of it (0.76 -> 0, 0.84 -> 0, 3.67 -> 0.35 HP); one at 470 m/s
could not (1.28 -> 1.23). Point-blank shells fired the same turn (0.3-0.4 s flight) are still not dodgeable.
