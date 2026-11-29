// Squadron step 1 only (target assignment, no escort roles). Harness use.
import { planShip as p } from '../ai_squad.js';
export function planShip(me, h, f, a, opts = {}) { return p(me, h, f, a, { ...opts, esc: false }); }
