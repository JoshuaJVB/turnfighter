// The current zero-g pilot with the flight controller on (ZG.CTRL, docs/CUTS-PLAN.md step 4), for the harness.
// Extra overrides from env ZGW (JSON), e.g. ZGW='{"CTRL_STEP":25}' for a decision every 0.5 s.
import { planShip as base } from '../ai_zerog.js';
const EXTRA = process.env.ZGW ? JSON.parse(process.env.ZGW) : {};
export function planShip(me, hostiles, friends, assumedCmds, opts = {}) {
  return base(me, hostiles, friends, assumedCmds, { ...opts, zg: { ...(opts.zg ?? {}), CTRL: true, ...EXTRA } });
}
