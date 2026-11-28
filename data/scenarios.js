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
