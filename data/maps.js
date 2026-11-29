// Maps: what fills the space. Each map is a list of features that spawn.js expands with the match seed.
// Features are laid out in the FIGHT FRAME: origin = midway between the two sides' start positions, u = the line
// from side A to side B. So terrain always sits where the fight will happen, whatever the approach.
// Feature kinds (spawn.js placeTerrain):
//   clusters - the original layout: 4-6 clumps of 4-9 rocks anywhere in the arena (identical to before maps existed)
//   areas    - several large sprawling rock areas with open space between; each a wandering chain of dense knots
//              joined by thin scatter (tune with tools/map_preview.html)
//   body     - one big rock near the middle; radius = scale x start distance (1500 m start -> 375 m radius)
//   skirt    - small debris scattered around the body
// Rocks are spheres for physics (collision, line of sight, flak bursts); r = collision radius in m.
export const MAPS = {
  open: { name: 'Open space', blurb: 'scattered asteroid clumps', features: [{ kind: 'clusters' }] },
  fields: {
    name: 'Asteroid fields', blurb: 'large sprawling rock areas with open space between: one in your way, more around',
    // 2026-11-29: after a flat disc, one band, parallel bands and compact blobs ("pickets"), the user asked for
    // "several large sprawling areas with gaps between". Numbers to be tuned by the user in tools/map_preview.html.
    // user settings from the preview, 2026-11-29 (first play test)
    features: [{ kind: 'areas', n: [6, 9], size: [900, 2350], aspect: [0.6, 0.7], spread: 1700, gap: 150, vertical: 0.8, tilt: 0.8, depth: 1.1,
      knots: [5, 9], knotR: [90, 220], wander: 0.5, flat: 0.8, density: [0.4, 0.9], perKm2: 600,
      scatter: 50, rMin: 10, rMax: 70, anchorChance: 0.25, anchorR: [80, 140] }],
  },
  bigrock: {
    name: 'Big rock', blurb: 'one huge asteroid in the middle, debris around it',
    features: [{ kind: 'body', scale: 0.25 }, { kind: 'skirt', count: 160, depth: 450, rMin: 10, rMax: 60 }], // skirt 45 -> 160 rocks, 2026-11-29: "still very sparse around it"
  },
  empty: { name: 'Empty space', blurb: 'nothing', features: [], hidden: true }, // not in the menu (user: Open is already empty); kept for old ?rocks=0 records and tests
};
// Records from before maps had only a rocks on/off flag.
export const mapOf = ({ map, rocks = true }) => map ?? (rocks ? 'open' : 'empty');
