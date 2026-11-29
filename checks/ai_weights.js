// Sweep helper: ai.js with V0 weights overridden from the AIW env var (JSON). Harness use only.
import { searchManeuver as p, V0_WEIGHTS } from '../ai.js';
const W = { ...V0_WEIGHTS, ...JSON.parse(process.env.AIW || '{}') };
export function planShip(me, h, f, a, o = {}) { return p(me, h, f, a, { ...o, weights: W }); }
