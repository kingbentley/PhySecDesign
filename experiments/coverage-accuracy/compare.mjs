// How far is each method from the exact answer? node compare.mjs   (one worker per core)
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { appZone } from './app.mjs';
import { measure, zoneModels } from './bounded.mjs';
const read = f => JSON.parse(readFileSync(new URL(f, import.meta.url)));
const bound = width => c => measure(c.zone, zoneModels(c), { done: (low, high) => high - low <= width });
const grid = asked => c => { const { grid: percent, spacing } = appZone(c, asked); return { percent, asked, spacing }; };
const methods = {
  'app, 1 m': grid(1),
  'app, 0.75 m (today)': grid(0.75),
  'app, 0.5 m': grid(0.5),
  'app, 0.25 m': grid(0.25),
  'map outlines, 0.75 m': c => appZone(c, 0.75, true).outline,
  'map outlines, 0.25 m': c => appZone(c, 0.25, true).outline,
  'bounded, to 1 point': bound(1),
  'bounded, to 0.2 points': bound(0.2),
};
const cases = read('cases.json');
if (!isMainThread) {
  const { part, parts } = workerData;
  parentPort.postMessage(cases.filter((_, i) => i % parts === part).map(c => [c.id, Object.values(methods).map(m => m(c))]));
} else {
  const parts = availableParallelism(), exact = read('reference.json');
  const results = new Map((await Promise.all(Array.from({ length: parts }, (_, part) => new Promise((resolve, reject) =>
    new Worker(new URL(import.meta.url), { workerData: { part, parts } }).once('message', resolve).once('error', reject))))).flat());
  const value = r => typeof r === 'number' ? r : r.percent;
  console.log('Hand-worked cases: answer, then ' + Object.keys(methods).join(' | '));
  for (const c of cases.filter(c => c.group === 'hand')) console.log(c.id.padEnd(25), c.expected.toFixed(2).padStart(7), ...results.get(c.id).map(r => value(r).toFixed(1).padStart(6)));
  const groups = ['entrance', 'room', 'hall', 'outdoor', 'awkward', 'mounting'];
  const partial = cases.filter(c => c.group !== 'hand' && exact[c.id] > 0.01 && exact[c.id] < 99.99);
  console.log('\nPartly covered zones: ' + groups.map(g => g + ' ' + partial.filter(c => c.group === g).length).join(', ') + ', all ' + partial.length);
  console.log('Share more than 2 points out (largest error in points)');
  console.log(''.padEnd(24), ...groups.map(g => g.padStart(14)), 'all'.padStart(14));
  Object.keys(methods).forEach((name, m) => {
    const err = partial.map(c => [c.group, Math.abs(value(results.get(c.id)[m]) - exact[c.id])]);
    const cell = list => ((100 * list.filter(e => e > 2).length / list.length).toFixed(1) + '% (' + Math.max(...list).toFixed(1) + ')').padStart(14);
    console.log(name.padEnd(24), ...groups.map(g => cell(err.filter(e => e[0] === g).map(e => e[1]))), cell(err.map(e => e[1])));
  });
  // The app stops at 20,000 squares and uses larger ones instead.
  for (const [m, name] of Object.keys(methods).entries()) {
    const larger = cases.map(c => results.get(c.id)[m]).filter(r => r.spacing > r.asked * 1.0001);
    if (larger.length) console.log(`${name}: ${larger.length} zones ran at a larger spacing, up to ${Math.max(...larger.map(r => r.spacing)).toFixed(3)} m`);
  }
  for (const [m, name] of Object.keys(methods).entries()) if (name.startsWith('bounded')) {
    const all = cases.map(c => ({ id: c.id, exact: exact[c.id], ...results.get(c.id)[m] })), out = all.filter(r => r.exact < r.low - 1e-3 || r.exact > r.high + 1e-3);
    const looked = all.map(r => r.looked).sort((a, b) => a - b);
    console.log(`\n${name}, all ${all.length} cases: exact answer outside its limits ${out.length} times; not settled ${all.filter(r => !r.settled).length}; squares looked at: median ${looked[looked.length >> 1]}, most ${looked.at(-1)}`, out.slice(0, 5));
  }
}
