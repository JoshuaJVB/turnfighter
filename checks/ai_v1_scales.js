// Ablation: v1 plus the aim command at gentler turn rates (the scales ai_zerog.js uses). Harness use only.
import { planShip as p } from '../ai.js';
export function planShip(me, h, f, a, o = {}) { return p(me, h, f, a, { ...o, aimScales: [0.15, 0.3, 0.5, 0.75] }); }
