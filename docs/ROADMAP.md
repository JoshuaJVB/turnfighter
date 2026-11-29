# Roadmap (later, not scheduled)

Ideas agreed as worth doing, parked until asked for. Newest at the bottom.

- **Saved replays as a feature.** Load an exported match file (Export match button, `matchrec.js` format) and watch
  it with the full-match replay viewer. The pieces exist: `replay.js` re-runs a record from its seed and inputs and
  already returns per-turn histories (`keepHist`). Needs: a "Load replay" button + file picker, feeding the histories
  to the match-replay UI, and a version check (the record's `meta.game` code hash must match the running game, else
  the re-run can drift; option: keep old game versions on the Pages site so old replays still play).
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
