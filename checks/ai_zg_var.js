// Sweep helper: ai_zerog.js with ZG values overridden per call from the ZGW env var (JSON). Harness use only.
import { planShip as p } from '../ai_zerog.js';
const zg = JSON.parse(process.env.ZGW || '{}');
export function planShip(me, h, f, a, opts = {}) { return p(me, h, f, a, { ...opts, zg }); }
