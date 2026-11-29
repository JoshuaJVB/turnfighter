// Sweep helper: the pilot tier with some modes switched off (PILOT_OFF env, comma list). Harness use only.
import { planPilot, PILOT } from '../ai.js';
for (const k of (process.env.PILOT_OFF || '').split(',').filter(Boolean)) PILOT.off[k] = true;
export { planPilot as planShip };
