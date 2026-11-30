// Scenarios. Side 'a' is the player, side 'b' the AI. Where everyone starts comes from spawn.js
// (approach type + distance + seed), so each match starts differently.
// groups: role 'main' (fighters), 'bombers' (fly to an exit, turrets fight on their own), 'escort' (200 m above
// their side's bombers). Your own bombers are flown by the AI; you command your fighters.
// objective (pass marks follow Scramble's Objective rules: "at least half"):
//   attrition — destroy every enemy ship; lose if all your ships are destroyed
//   intercept — destroy at least half the enemy bombers before they escape
//   escort    — get at least half your bombers out
export const SCENARIOS = {
  instant3v3: {
    name: 'Instant Action — 3 v 3',
    blurb: 'Three fighters each. Last squadron flying wins.',
    objective: 'attrition',
    groups: [
      { side: 'a', role: 'main', types: ['fighterShotgun', 'fighter', 'fighter'] },
      { side: 'b', role: 'main', types: ['fighter', 'fighter', 'fighter'] },
    ],
    // pilot skill per AI ship (ai_zerog.js ZG overrides). CTRL_CUTS = how many times a turn the pilot may change its
    // inputs (flight controller, docs/CUTS-PLAN.md): b1 up to 5 cuts, b2 3, b3 1 (user, 2026-11-29: rough tiers, kept
    // fixed per ship so their results can be compared; b2/b3 swapped so skill descends b1 > b2 > b3)
    pilots: { b1: { CTRL_CUTS: 5 }, b2: { CTRL_CUTS: 3 }, b3: { CTRL_CUTS: 1 } },
    // playTypes: { shipId: type } = loadout only when a person plays (main.js); AI-vs-AI tests keep the groups' types.
    // (b1 had the shotgun briefly on 2026-11-29; the user took it off: all enemy fighters carry guns.)
  },
  // mid-fight reinforcements (2026-11-30, user: "lets try mid-fight reinforcements first", against every fight being
  // the same shape): the 3v3, plus two ENEMY fighters that jump in on turn 5-8 (seeded; spawn.js waves), or the turn
  // after you wipe out the first three. Always the enemy's (user 2026-11-30: a random side meant a fast win on a
  // friendly-wave seed never showed a second phase).
  reinforce3v3: {
    name: 'Skirmish — Reinforcements',
    blurb: 'Three fighters each. Partway through, two more enemy fighters jump in. Last squadron flying wins.',
    objective: 'attrition',
    groups: [
      { side: 'a', role: 'main', types: ['fighterShotgun', 'fighter', 'fighter'] },
      { side: 'b', role: 'main', types: ['fighter', 'fighter', 'fighter'] },
    ],
    pilots: { b1: { CTRL_CUTS: 5 }, b2: { CTRL_CUTS: 3 }, b3: { CTRL_CUTS: 1 } },
    waves: [{ types: ['fighter', 'fighter'], side: 'b', turn: [5, 8] }],
  },
  intercept: {
    name: 'Intercept',
    blurb: 'Two bombers with a two-fighter escort are crossing the arena. Destroy at least one before they get out. Mind the flak turrets.',
    objective: 'intercept',
    groups: [
      { side: 'a', role: 'main', types: ['fighterShotgun', 'fighter', 'fighter'] },
      { side: 'b', role: 'bombers', types: ['bomber', 'bomber'] },
      { side: 'b', role: 'escort', types: ['fighter', 'fighter'] },
    ],
  },
  escort: {
    name: 'Escort',
    blurb: 'Your two bombers must cross the arena. Four enemy fighters want them dead. Get at least one out.',
    objective: 'escort',
    groups: [
      { side: 'a', role: 'bombers', types: ['bomber', 'bomber'] },
      { side: 'a', role: 'escort', types: ['fighterShotgun', 'fighter', 'fighter'] },
      { side: 'b', role: 'main', types: ['fighter', 'fighter', 'fighter', 'fighter'] },
    ],
  },
};
