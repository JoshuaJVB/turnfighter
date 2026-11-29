// Sweep helper: ai_squad.js with SQ weights overridden per call from the SQW env var (JSON). Harness use only.
import { planShip as p } from '../ai_squad.js';
const sq = JSON.parse(process.env.SQW || '{}');
export function planShip(me, h, f, a, opts = {}) { return p(me, h, f, a, { ...opts, sq }); }
