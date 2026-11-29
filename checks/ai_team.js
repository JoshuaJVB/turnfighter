// Teamwork variant for the harness: v2 pilots planned in sequence + bracket (TEAMW env overrides). Harness use only.
import { planShip as p } from '../ai_pair.js';
const W = process.env.TEAMW ? JSON.parse(process.env.TEAMW) : { BRACKET_R: 350, BRACKET_DEG: 90 };
export function planShip(me, h, f, a, opts = {}) { return p(me, h, f, a, { ...opts, team: { seq: true, bracket: true, W } }); }
