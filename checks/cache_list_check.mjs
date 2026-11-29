// index.html gives our own modules a fresh ?v= per page load so a browser never mixes new and old code after an
// update. A module missing from that list is served from cache (2026-11-29: matchrec.js / replay.js were missing and an
// old replay.js read the new cut-turn format as NaN). This walks main.js's imports and checks the list covers them.
// node checks/cache_list_check.mjs
import fs from 'node:fs';
import path from 'node:path';
const seen = new Set(), todo = ['main.js'];
while (todo.length) {
  const f = todo.pop(); if (seen.has(f)) continue; seen.add(f);
  for (const [, spec] of fs.readFileSync(f, 'utf8').matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) todo.push(path.posix.normalize(path.posix.join(path.posix.dirname(f), spec)));
}
const html = fs.readFileSync('index.html', 'utf8');
const list = JSON.parse(html.match(/own = (\[[^\]]*\])/)[1].replace(/'/g, '"')).map((m) => m + '.js');
const missing = [...seen].filter((f) => !list.includes(f)), extra = list.filter((f) => !seen.has(f));
console.log(`main.js loads ${seen.size} own modules; index.html lists ${list.length}`);
if (missing.length) console.log('MISSING from the ?v= list (served from cache after updates):', missing.join(', '));
if (extra.length) console.log('listed but not loaded:', extra.join(', '));
console.log(missing.length ? 'FAIL' : 'PASS');
