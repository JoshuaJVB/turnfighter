# Readable AI: design sketch

Why: research report `reports/Readable AI and structural gaps.md`. In short: players judge AI by how real it looks,
not how strong it is (Wetzel & Anderson, Game AI Pro 3: perceived difficulty tracks realism r=0.81; the strongest AI
was seen as second easiest); squad coordination players can't see doesn't count ("if the AI didn't say it, it
didn't happen", Orkin, F.E.A.R.); Into the Breach telegraphs so "every death feels like your own fault". Scramble,
our reference, already has the switch: `AIShowTruth` plans truth bots BEFORE the player and draws their real orders.

## Fairness rule (from Scramble's code)

The AI commits first and never sees your orders. Turnfighter's AI already plans only from last turn's orders
(`lastCmds`, main.js:477), so planning at the START of your planning phase gives identical results. Anything we show
comes from that committed decision. Show-the-truth and AI-peeking are never on together.

## What players see (a setting: "AI intent")

| Level | Shows | Reveals |
|---|---|---|
| Off | today: enemy ghosts guessed as "repeats last turn" | nothing new |
| **Labels** (default) | a word under each enemy marker: approaching, dodging, braking, close fight, escorting, attacking bombers; plus "-> A2" for its target | intent, not path |
| Labels + target lines | a thin red line from each enemy to the ship it's after; roster shows "B1, B3 -> you" | who is coming for whom |
| Truth ghost | the enemy ghost is drawn from its real committed orders (Scramble ShowTruth) | everything: training / easy mode |

Callouts (F.E.A.R.-style barks, short log lines at the top of each turn): "B2 breaking off, hull low",
"B1 and B3 going for A2", "bombers jinking". Only emitted when the AI's real state changes; at most 2 per turn.

Rules:
- Labels come straight from the AI's decision (the pilot's mode, the squad role, the target) never invented after.
- A label may only change after it has held for a turn unless the situation flips (hysteresis), so they don't flicker.
- The same labels appear in the per-turn and full-match replay, and are stored in exports (per turn: mode, target).

## Build order and checks

1. Plan the AI at the start of the planning phase. Check: same seed and same player orders give byte-identical AI
   orders as today's commit-time planning (Node + browser).
2. Labels + target line + roster line, from the AI's returned `{mode, targetId}`. Check: screenshot; labels match
   the AI's actual decision in a logged turn; no label flips two turns running without a state change.
3. Setting in the menu (Off / Labels / Labels + target lines / Truth ghost). Check: truth ghost end position equals the
   enemy's real end position after Commit (0 m gap, like your own ghost).
4. Callouts. Check: emitted only on state changes.
5. Exports record AI intent per turn.
6. Then judge teamwork with people, not bots: blinded A/B sessions (plain pair vs bracket pair, labels on), 1-5
   ratings for difficulty, smartness, fun and fairness, and "what was the enemy trying to do?". AI-vs-AI stays as
   the regression floor.
