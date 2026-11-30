// Win / lose rules per scenario objective. Pass marks follow Scramble's Objective rules ("at least half").
// ships: the live world's ships (dead ones have hp <= 0); escaped: ships that left through their exit;
// start: the match's starting ship list (for totals). pending: reinforcement waves still to come (spawn.js pendingWaves).
import { defOf } from './sim.js';

const isBomber = (s) => defOf(s).role === 'bomber';
const alive = (s) => s.hp > 0;

export function evaluate(objective, ships, escaped, start, pending = []) {
  const fightersAlive = (team) => ships.filter((s) => s.team === team && alive(s) && !isBomber(s)).length;
  const anyAlive = (team) => ships.filter((s) => s.team === team && alive(s)).length;
  if (objective === 'intercept' || objective === 'escort') {
    const bTeam = objective === 'intercept' ? 'b' : 'a';
    const total = start.filter((e) => e.side === bTeam && isBomber(e)).length;
    const need = Math.ceil(total / 2);
    const out = escaped.filter((s) => s.team === bTeam && isBomber(s)).length;
    const flying = ships.filter((s) => s.team === bTeam && isBomber(s) && alive(s)).length;
    const killed = total - out - flying;
    if (objective === 'intercept') {
      const status = `Bombers destroyed ${killed} / ${total} (need ${need}) · escaped ${out}`;
      const win = killed >= need, wiped = fightersAlive('a') === 0;
      // say what actually ended it: your fighters all lost, or the bombers all accounted for
      const title = win ? 'INTERCEPT SUCCESSFUL' : wiped ? 'YOUR FIGHTERS WERE DESTROYED' : 'THE BOMBERS GOT THROUGH';
      return { done: flying === 0 || wiped, win, status, title };
    }
    // escort: if every enemy is gone, the bombers still flying will get out
    const enemiesLeft = anyAlive('b');
    const safe = out + (enemiesLeft === 0 ? flying : 0);
    const status = `Bombers out ${out} / ${total} (need ${need}) · lost ${killed}`;
    const done = flying === 0 || enemiesLeft === 0 || fightersAlive('a') === 0 && out + flying < need;
    const win = done ? safe >= need : false;
    const title = win ? 'ESCORT SUCCESSFUL' : flying === 0 ? 'THE BOMBERS WERE LOST' : 'YOUR FIGHTERS WERE DESTROYED';
    return { done, win, status, title };
  }
  // attrition
  // a side with reinforcements still on the way isn't beaten yet
  const a = anyAlive('a'), b = anyAlive('b'), comes = (tm) => pending.some((w) => w.side === tm);
  const status = `Your ships ${a} · enemy ${b}`;
  return { done: (a === 0 && !comes('a')) || (b === 0 && !comes('b')), win: a > 0 && b === 0, status, title: a > 0 && b === 0 ? 'ENEMY SQUADRON DESTROYED' : b > 0 ? 'YOUR SQUADRON WAS DESTROYED' : 'BOTH SQUADRONS DESTROYED' };
}
