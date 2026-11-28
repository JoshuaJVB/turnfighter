// Objective rules on hand-made end states (what ends a match, and what the title says).
import * as S from './sim.js';
import { evaluate } from './objectives.js';
const mk = (id, team, type, hp) => { const s = S.makeShip([0, 0, 0], [0, 0, -1], [0, 0, 0], undefined, { id, team, type }); if (hp != null) s.hp = hp; return s; };
const start = (list) => list.map(([id, side, type]) => ({ id, side, type }));
const IC = start([['a1', 'a', 'fighter'], ['a2', 'a', 'fighter'], ['bb1', 'b', 'bomber'], ['bb2', 'b', 'bomber'], ['b1', 'b', 'fighter']]);
const ES = start([['ab1', 'a', 'bomber'], ['ab2', 'a', 'bomber'], ['a1', 'a', 'fighter'], ['b1', 'b', 'fighter'], ['b2', 'b', 'fighter']]);
const cases = [
  ['intercept: one bomber killed, one escaped', 'intercept', [mk('a1', 'a', 'fighter'), mk('bb1', 'b', 'bomber', 0), mk('b1', 'b', 'fighter')], [mk('bb2', 'b', 'bomber')], IC],
  ['intercept: both escaped', 'intercept', [mk('a1', 'a', 'fighter'), mk('b1', 'b', 'fighter')], [mk('bb1', 'b', 'bomber'), mk('bb2', 'b', 'bomber')], IC],
  ['intercept: your fighters all dead, bombers flying', 'intercept', [mk('a1', 'a', 'fighter', 0), mk('a2', 'a', 'fighter', 0), mk('bb1', 'b', 'bomber'), mk('bb2', 'b', 'bomber')], [], IC],
  ['intercept: still in progress', 'intercept', [mk('a1', 'a', 'fighter'), mk('bb1', 'b', 'bomber'), mk('bb2', 'b', 'bomber')], [], IC],
  ['escort: one out, one lost', 'escort', [mk('a1', 'a', 'fighter'), mk('ab2', 'a', 'bomber', 0), mk('b1', 'b', 'fighter')], [mk('ab1', 'a', 'bomber')], ES],
  ['escort: enemies all dead, bombers still flying', 'escort', [mk('a1', 'a', 'fighter'), mk('ab1', 'a', 'bomber'), mk('ab2', 'a', 'bomber'), mk('b1', 'b', 'fighter', 0), mk('b2', 'b', 'fighter', 0)], [], ES],
  ['escort: both bombers lost', 'escort', [mk('a1', 'a', 'fighter'), mk('ab1', 'a', 'bomber', 0), mk('ab2', 'a', 'bomber', 0), mk('b1', 'b', 'fighter')], [], ES],
  ['attrition: enemy wiped', 'attrition', [mk('a1', 'a', 'fighter'), mk('b1', 'b', 'fighter', 0)], [], start([['a1', 'a', 'fighter'], ['b1', 'b', 'fighter']])],
];
for (const [label, obj, ships, esc, st] of cases) { const r = evaluate(obj, ships, esc, st); console.log(`${label.padEnd(50)} -> ${r.done ? (r.win ? 'WIN ' : 'LOSS') : 'ongoing'} | ${r.title} | ${r.status}`); }
