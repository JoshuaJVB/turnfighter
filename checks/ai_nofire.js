// Harness sanity check only: v0 with the trigger disabled. Must lose clearly to v0.
import { planShip as v0 } from '../ai_versions/v0.js';
export function planShip(...a) { const r = v0(...a); return { ...r, cmd: { ...r.cmd, fire: false } }; }
