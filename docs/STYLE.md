# Turnfighter style guide (draft, 2026-11-29)

One page of what colours, shapes and lines mean, so new features say things the same way. The look is sci-fi
military: wireframe, symbols, condensed caps, Evangelion-style caution panels. Every value below was read from the
code on 2026-11-29 (file noted); the "Rule" column is what new work should follow.

Sources for the conventions: aviation alerting colours, 14 CFR 25.1322 (red = warning, amber/yellow = caution, red
and amber only for those); military symbols, MIL-STD-2525C (identity by colour AND frame shape: friend blue/cyan,
hostile red, unknown yellow, neutral green).

## 1. Colour = meaning

| Meaning | Colour | Where now | Rule |
|---|---|---|---|
| You / your side | blue `#3990FF` (PAL.you, main.js) | ribbons, ghosts, markers, SQDN rows | Friend identity only. Never for a state. |
| Enemy / hostile | red `#FF394B` (PAL.foe) | enemy ribbons, markers, could-shoot lines, close-pass rings, tracked rounds | Hostile identity, and anything a hostile does to you (its rounds, its threat). |
| Warning (act now) | red `#FF394B` | HIGH SPEED > 2 turns, FLAK and ROCK lamps | Shares red with hostile; tell them apart by **shape**: warnings are framed panels / lit hex lamps, hostiles are world markers. |
| Caution / known event | amber `#ffb23b` (FLAK_COL, main.js) | flak paths and blast rings, HIGH SPEED caution, NEXT FLAK lamp | Caution and scheduled events only. |
| Good / go / safe | green `#9fe39f` | PLANNING, COMMIT, "good" readouts, prograde marker, BRAKE lit | Confirmation and "this is fine". |
| Active / selected / editing | yellow `#ffd84a` | lead marker, selected cut, turn bar cut, yaw bar, number edit, TURN RUNNING, "no new orders" | Interaction focus. **Not** unknown identity (we have no unknowns yet). |
| Neutral info | grey-blue `#7d8ea3` / `#56677c` captions, `#c9d6e6` text | panels, MFD captions | Labels and values with no judgement. |

Brightness carries **time**, not meaning: a threat line is faint (28%) until its moment is near, then lit (60%)
(DANGER_T in main.js). Vertex colours are linear: raise levels to ^2.2.

## 2. Line language

| Line | Means | Example |
|---|---|---|
| Solid, bright | where a ship WILL go (exact) or where a real round IS going | your ribbon, tracked rounds |
| Dashed | could happen / not yet confirmed / coasting | could-shoot lines, flak shell paths before firing, coast line |
| Faint → lit | the same thing, away from vs at its moment | every danger line on the ghost clock |
| Dot + 8 m tail | a round in flight (predicted or real look the same) | could-shoot heads, real rounds |
| Stalk to the plane | "this is at that height" | ships, ghosts, threat rings, bursts |

## 3. Shapes

- **Ring + stalk + time label** ("lollipop"): a threat at a moment. Red ring = close pass; amber ring with an X =
  flak burst (camera-facing, blast-radius size). Threats only, never on your own ribbon.
- **Bar across a path**: a limit or end point (stop line `STOP 3.9T`, 2-turn tick).
- **Hex lamp**: a state about your plan (master caution). Off = dark grey, caution = amber fill, warning = red fill,
  blinking only for red.
- **Hex push-button**: an order you toggle (BRAKE, FINE); lit while on (green = brake on, yellow = fine).
- **Grip** (3D stick beside the stick cross, 2026-11-30): leans with pitch and roll; its trigger is the guns order (click
  or G). Trigger red + guard flipped up (yellow) = firing; it kicks white once per round during playback.
- **Toggle switch** (fire mode, M): a small bat-handle toggle lying sideways under the grip, lever left = FREE (red
  label), right = SMART (green label, the default). SMART fires when a round would pass close: inside the dashed red
  ring on the scope (3 target sizes + the weapon's spread cone; `SMART_FIRE.CLOSE_X` in main.js).
- **Kick switches** (burst thruster, 2026-12-01): six bat toggles in the same style, two rows of three under RCS
  strafe (FWD UP L / AFT DN R). Lever right + orange label and frame = a kick armed on this part. Under them "KICK" with
  orange charge pips (the same pips in the roster, for both sides); with no charges the switches dim and the line says
  when the next one is back. The whole column sits centred beside RCS vertical (user 2026-12-01).
- **FIRE strip** under the turn bar: red = guns may fire, dark red = window open but trigger off, yellow brackets =
  your FREE brackets, green = SMART close-pass moments.
- **Framed caution panel** (hard border, stripes inside, condensed caps): one alert at the top of the screen,
  reserved for the most important state (HIGH SPEED now).

## 4. Type

- Console and panels: Bahnschrift condensed (fallback Arial Narrow), caps, letter-spaced (index.html).
- Numbers in the world (time labels, burst labels, STOP): Consolas 11 px.
- Labels say the thing and the number: `next turn 0.9 −0.7 HP if you hold`, `3.9 TURNS TO STOP · 242 M/S`.

## 5. Exceptions (decided by the user, 2026-11-29)

1. **Losing speed is orange** (`PAL.stress #ff9537`) on the ribbon: kept. It's a gradient along the ribbon, not a
   marker, so it doesn't read as a caution.
2. **Enemy tracers are amber-orange** (`fx.js COLORS.b #ffb27a`, dots `#ffb0a0`, flak `#ff7a1a`): kept. Incoming
   fire reads as caution.
3. **Firing aid is orange / green** (`FA.DEFAULT #ff9400`, `FA.GOOD #0cc003`): kept. It counts as focus / planning
   (the yellow-orange family), green when on target.
4. **The trigger lights red** (`#c8323d`) when firing (was the GUNS push-button until 2026-11-30): kept; it's a
   control, not a warning lamp.
5. **Red ring = close pass** vs **red lamp = warning**: kept; the shape rule separates them.
6. **Flak burst rings in the preview** (user 2026-11-30): amber = passes near you, bright **yellow = will hit you**,
   **red** = the moment your moving ghost is inside a burst that hits it. (A dodge hint on the NEXT FLAK lamp was tried and dropped: the turrets re-aimed when
   you dodged.)

## Open: aiming for humans

The user (2026-11-29): aiming needs to get better for human players. Anything built for it follows this guide
(focus = yellow family, on target = green).

Built so far (not committed): Alt = FINE (every input x5 finer); an aim MFD on the console. Tried, in order:
1. Scope: nose track over the whole turn around the lead point. User: "does not feel intuitive at all ... it just kind
   of spirals around" (it also re-zoomed on every input).
2. Shot plot (mockup only): one dot per trigger pull around the target. User: didn't feel better.
3. Gun camera looping with the moving ghost. User: the motion makes fine-tuning harder; the scope may have been better.
4. Now: gun camera frozen on the best trigger pull, and the old scope restored, behind a click switch to compare.

~~Decision rule (user, 2026-11-29): we do NOT ship with the switch.~~ **Changed by the user later the same day:**
after trying both, "I think I actually like this a lot with the switching ... I think it works." Keep both views
with the switch. Each view must be **clearly labelled** so players don't confuse them; room for improvement noted.

## 6. Contact symbols (built 2026-11-29, `contactSym` in main.js)

MIL-STD-2525 air tracks: the identity frame with its bottom open ("frames open at the bottom denote the air/space
dimension", Wikipedia NATO Joint Military Symbology; cosmos.studio "military symbology in UI design"). Friend = open
dome (blue), hostile = open tent (red). Exact curves / side heights are ours, not traced from the 2525C drawings.
- Role letter inside: `F` fighter, `B` bomber (wider frame). The standard uses icons; letters are our simplification.
- Staff: on-screen direction of movement (velocity), 20 px. None when moving toward / away from the camera.
- Label above: name + speed (friends), name + range (hostiles), `TGT` on your target.
- Selected: thick frame + yellow corner brackets. Target: thick frame in a box. Ghost at +2.3 s: dashed, faded.
  Destroyed (during playback): faded.
- Off-screen, or behind the console: the symbol at the screen edge with an arrow; several on one edge stack one
  line apart; never below the console's top.

## Rules for new features

- Pick the colour by meaning from section 1; if none fits, ask before adding a hue.
- Show danger with shape or pattern, not a new colour.
- Predicted = dashed, real = solid; time = brightness.
- New alerts are lamps in the honeycomb; the top caution panel is for one alert at a time.
