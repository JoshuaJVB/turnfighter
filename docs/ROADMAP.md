# Roadmap (later, not scheduled)

Ideas agreed as worth doing, parked until asked for. Newest at the bottom.

- **Saved replays as a feature.** DONE 2026-11-29: menu "Load replay" (or drop a file on the page) re-runs an
  exported match with `replay.js` and plays it in the full-match replay viewer; warns when the re-run drifts more
  than 1 m from the file's recorded positions (made with an older game version). Still open: keep old game versions
  on the Pages site so old replays play exactly after sim/AI changes.
- **Bug-report logging.** The same export plus the browser console and the turn the player was on, so a bug can be
  replayed exactly. Bigger task.
- **Cross-browser determinism check.** Node and Chrome agreed digit for digit on 2026-11-28, but on 2026-11-29 one AI
  value differed in the 18th decimal (b2 yaw, intercept seed det-b) - engine maths, not game code. Replays are safe
  (they replay recorded orders); only re-planning the AI across engines can drift. Firefox and
  Safari are unchecked; `Math.sin/cos` may differ slightly between engines. Replays from those browsers would show it
  as a start-of-turn mismatch (`node checks/replay_check.mjs file.json`).
- **Trigger option: fire only when aligned.** One toggle (player and AI alike): during the turn the gun fires only
  while the nose is within a few degrees of the lead. A light alternative to timeline orders.
- **Timeline orders (hesitant).** Change inputs at points along the turn's ribbon (e.g. rotate first half, thrust
  second half). For the player and AI equally, or not at all. Risk: tedious controls.
- **Structural and systems damage.** Ships have 3 hp today, all-or-nothing. Dig into hit locations and subsystems
  (engines, RCS, guns, sensors) that degrade instead of only counting down hp. Needs research first.
- **Field effects: what counts as "too fast".** If fields damage fast ships (speed-dependent micro-debris), the
  threshold must be high: ships have only 3 hp. Measure real speeds from exports before picking a number.
- **Map placement from fight data (waiting on exports).** `checks/fight_flow.mjs` (2026-11-29): first contact near the
  start midpoint around turn 4, then AI 3v3 fights drift outward ~1 km by turn 8, ~3.5 km by turn 16, in every
  direction; intercept stays within ~1.5 km. The user's 3 exports drifted toward the enemy start and stayed flat.
  User decision: do NOT force fights to stay in the arena; objectives are the way to anchor fights, later. Next: collect
  exports on Asteroid fields, re-run fight_flow on them, then tune where fields go (by when the fight reaches them).
