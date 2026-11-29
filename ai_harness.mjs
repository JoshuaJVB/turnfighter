// AI A/B harness. Plays version A against version B on seeded matches, each seed twice with the sides swapped
// (A flies side a then side b), so spawn luck and scenario asymmetry cancel out. Runs matches on worker threads.
//
//   node ai_harness.mjs --A ai.js --B ai_versions/v0.js [--scenarios instant3v3,intercept,escort] [--pairs 100]
//                       [--rocks on|off] [--map open|fields|bigrock|empty] [--set tune|test] [--maxTurns 45] [--workers 14] [--out name]
//
// Seeds: `${set}-${i}`. Keep 'tune' for trying things and 'test' for the final judgement (don't tune on test).
// Score for A = (wins + draws/2) / games, with a 95% interval from the spread of the pair scores (pairs are
// the independent unit). Draws (unfinished after maxTurns) are also reported on their own: a stalemate rate.
// Per-match results go to checks/harness/<out>.json; the summary prints to stdout.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const HERE = path.dirname(fileURLToPath(import.meta.url));

if (isMainThread) await main(); else await worker();

function args() {
  const a = { bombers: 'current', A: 'ai.js', B: 'ai_versions/v0.js', scenarios: 'instant3v3,intercept,escort', pairs: 100, rocks: 'on', map: null, set: 'tune', maxTurns: 45, workers: Math.max(1, os.cpus().length - 2), out: null };
  const v = process.argv.slice(2);
  for (let i = 0; i < v.length; i += 2) a[v[i].replace(/^--/, '')] = v[i + 1];
  a.pairs = +a.pairs; a.maxTurns = +a.maxTurns; a.workers = +a.workers;
  a.out ??= `${path.basename(a.A, '.js')}_vs_${path.basename(a.B, '.js')}_${a.set}_${a.map ? 'map-' + a.map : 'rocks-' + a.rocks}`;
  return a;
}

async function main() {
  const o = args();
  const jobs = [];
  for (const sc of o.scenarios.split(',')) for (let i = 0; i < o.pairs; i++) {
    const seed = `${o.set}-${i}`;
    jobs.push({ sc, seed, pair: i, aIs: 'A' }); // A flies side a
    jobs.push({ sc, seed, pair: i, aIs: 'B' }); // A flies side b
  }
  const t0 = Date.now();
  const results = [];
  let next = 0, doneN = 0;
  await new Promise((resolve, reject) => {
    const n = Math.min(o.workers, jobs.length);
    let finished = 0;
    for (let w = 0; w < n; w++) {
      const wk = new Worker(fileURLToPath(import.meta.url), { workerData: { A: path.resolve(HERE, o.A), B: path.resolve(HERE, o.B), rocks: o.rocks === 'on', map: o.map, maxTurns: o.maxTurns, bombers: o.bombers, env: { SQW: process.env.SQW, ZGW: process.env.ZGW, AIW: process.env.AIW } } });
      const feed = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else { wk.postMessage(null); } };
      wk.on('message', (r) => { results.push(r); doneN++; if (doneN % 50 === 0) process.stderr.write(`  ${doneN}/${jobs.length} matches, ${((Date.now() - t0) / 1000).toFixed(0)} s\n`); feed(); });
      wk.on('error', reject);
      wk.on('exit', () => { if (++finished === n) resolve(); });
      feed();
    }
  });
  const secs = (Date.now() - t0) / 1000;
  fs.mkdirSync(path.join(HERE, 'checks', 'harness'), { recursive: true });
  const outFile = path.join(HERE, 'checks', 'harness', `${o.out}.json`);
  fs.writeFileSync(outFile, JSON.stringify({ args: o, seconds: secs, results }, null, 1));
  console.log(`bombers ${o.bombers}   A = ${o.A}   B = ${o.B}   seeds ${o.set}-0..${o.pairs - 1}, sides swapped, ${o.map ? 'map ' + o.map : 'rocks ' + o.rocks}, max ${o.maxTurns} turns, ${results.length} matches in ${secs.toFixed(0)} s`);
  for (const sc of o.scenarios.split(',')) summarise(sc, results.filter((r) => r.sc === sc));
  console.log(`per-match results: ${path.relative(HERE, outFile)}`);
}

// A's score per match: 1 win, 0.5 draw, 0 loss.
function scoreA(r) { if (r.winner === 'draw') return 0.5; const aSide = r.aIs === 'A' ? 'a' : 'b'; return r.winner === aSide ? 1 : 0; }

function summarise(sc, rs) {
  const pairs = {};
  for (const r of rs) (pairs[r.pair] ??= []).push(scoreA(r));
  const ps = Object.values(pairs).filter((p) => p.length === 2).map((p) => (p[0] + p[1]) / 2);
  const n = ps.length, mean = ps.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(ps.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1));
  const ci = 1.96 * sd / Math.sqrt(n);
  const w = rs.filter((r) => scoreA(r) === 1).length, d = rs.filter((r) => r.winner === 'draw').length, l = rs.length - w - d;
  const elo = (s) => (s <= 0 ? -Infinity : s >= 1 ? Infinity : -400 * Math.log10(1 / s - 1));
  console.log(`\n== ${sc}: ${rs.length} matches (${n} pairs)`);
  console.log(`  A score ${(mean * 100).toFixed(1)}% ± ${(ci * 100).toFixed(1)}  (Elo ${elo(mean).toFixed(0)}, 95% ${elo(mean - ci).toFixed(0)}..${elo(mean + ci).toFixed(0)})   A W/D/L ${w}/${d}/${l}   draw rate ${(100 * d / rs.length).toFixed(0)}%`);
  // side results regardless of version (scenario balance) and per-version behaviour metrics
  const sideA = rs.filter((r) => r.winner === 'a').length, sideB = rs.filter((r) => r.winner === 'b').length;
  console.log(`  side a won ${sideA}, side b won ${sideB}, draws ${d}; mean turns ${(rs.reduce((a, r) => a + r.turns, 0) / rs.length).toFixed(1)}`);
  for (const ver of ['A', 'B']) {
    const ms = rs.map((r) => r.metrics[(r.aIs === 'A') === (ver === 'A') ? 'a' : 'b']);
    const avg = (k) => { const v = ms.map((m) => m[k]).filter((x) => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; };
    const never = (k) => ms.filter((m) => m[k] == null).length;
    const hr = ms.reduce((a, m) => a + m.hits, 0) / Math.max(1, ms.reduce((a, m) => a + m.shots, 0));
    console.log(`  ${ver}: shots ${avg('shots').toFixed(0)}, hit ratio ${(hr * 100).toFixed(1)}%, kills ${avg('kills').toFixed(2)}, flak hits ${avg('hitsFlak').toFixed(1)}, first shot t${avg('firstShotTurn').toFixed(1)} (never ${never('firstShotTurn')}), first hit t${avg('firstHitTurn').toFixed(1)} (never ${never('firstHitTurn')}), exposed ${avg('exposedS').toFixed(1)} s, joust ${avg('mutualS').toFixed(1)} s, range ${avg('meanRange').toFixed(0)} m, rock hits ${avg('rockImpacts').toFixed(2)}, joust kills ${ms.reduce((a, m) => a + m.joustKills, 0)}/${ms.reduce((a, m) => a + m.kills, 0)}, pred err ${avg('predErr').toFixed(1)} m, focus ${avg('focus').toFixed(2)}`);
  }
  for (const ver of ['A', 'B']) {
    const tot = {};
    for (const r of rs) for (const [k, n] of Object.entries(r.metrics[(r.aIs === 'A') === (ver === 'A') ? 'a' : 'b'].modes ?? {})) tot[k] = (tot[k] ?? 0) + n;
    const all = Object.values(tot).reduce((a, b) => a + b, 0);
    if (all) console.log(`  ${ver} modes: ${Object.entries(tot).map(([k, n]) => `${k} ${(100 * n / all).toFixed(0)}%`).join(', ')}`);
  }
  for (const ver of ['A', 'B']) {
    const hr = rs.flatMap((r) => r.metrics[(r.aIs === 'A') === (ver === 'A') ? 'a' : 'b'].hitRanges ?? []).sort((x, y) => x - y);
    if (hr.length) console.log(`  ${ver} gun hit range: median ${hr[Math.floor(hr.length / 2)]} m, 90% ${hr[Math.floor(hr.length * 0.9)]} m, beyond 800 m ${(100 * hr.filter((x) => x > 800).length / hr.length).toFixed(0)}% (${hr.length} hits)`);
  }
  const draws = rs.filter((r) => r.winner === 'draw').map((r) => r.seed);
  if (draws.length) console.log(`  draw seeds (first 8): ${[...new Set(draws)].slice(0, 8).join(' ')}`);
}

async function worker() {
  // bombers: 'current' (default) = the preset the game plays (tuning.js CURRENT), 'old' = the original bombers,
  // or a preset name. Before 2026-11-29 the harness always ran the old bombers.
  if (workerData.bombers !== 'old') { const T = await import('./tuning.js'); T.applyBomberPreset(workerData.bombers === 'current' ? T.CURRENT : workerData.bombers); }
  const { runMatch } = await import('./match_runner.js');
  const { SCENARIOS } = await import('./data/scenarios.js');
  const A = (await import(pathToFileURL(workerData.A).href)).planShip;
  const B = (await import(pathToFileURL(workerData.B).href)).planShip;
  parentPort.on('message', (job) => {
    if (!job) { process.exit(0); }
    const planners = job.aIs === 'A' ? { a: A, b: B } : { a: B, b: A };
    const r = runMatch({ scenario: SCENARIOS[job.sc], seed: job.seed, rocks: workerData.rocks, map: workerData.map ?? undefined, planners, maxTurns: workerData.maxTurns });
    parentPort.postMessage({ ...job, ...r });
  });
}
