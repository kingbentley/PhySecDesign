// Time at the acceptance size: 60 cameras, 50 or 100 barriers, 20 zones, and the whole floor. node timing.mjs
import os from 'node:os';
import { area, measure, prepare, atLevel } from './bounded.mjs';
import { computeCombinedCoverage } from '../r2-coverage-benchmark/patched/coverage.js';
import { appZone, convert } from './app.mjs';
let seed = 42; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
function floor(width, height, walls, segments) { // the fixture of experiment R2, in metres
  const cameras = Array.from({ length: 60 }, () => ({ x: rnd() * width, y: rnd() * height, bearing: rnd() * 360, lens: 2.8 + rnd() * 6, sensorWidth: 6.4, aspectRatio: 16 / 9, height: 3.2 + rnd() * 3, tilt: 15 + rnd() * 25, range: 20 + rnd() * 30, imageWidth: 2560 }));
  const barriers = [];
  for (let i = 0; i < walls; i++) { let x = rnd() * width, y = rnd() * height; const points = [[x, y]]; for (let s = 0; s < segments; s++) { if (s % 2) y += (rnd() - 0.5) * 16; else x += (rnd() - 0.5) * 16; points.push([x, y]); } barriers.push({ kind: 'wall', height: 3, points }); }
  for (let i = 0; i < 10; i++) barriers.push({ kind: 'obstacle', height: 2.5, points: box(rnd() * (width - 8), rnd() * (height - 8), 2 + rnd() * 6, 2 + rnd() * 6) });
  const zones = Array.from({ length: 20 }, (_, i) => i % 2 ? box(rnd() * (width - 20), rnd() * (height - 15), 8 + rnd() * 12, 6 + rnd() * 9) : box(rnd() * (width - 3), rnd() * (height - 3), 1.5 + rnd() * 1.5, 1.5 + rnd()));
  return { cameras, barriers, zones, outline: box(0, 0, width, height) };
}
const first = f => { const s = performance.now(); f(); return performance.now() - s; };
const time = (f, runs = 7) => { const t = []; let r; for (let i = 0; i < runs; i++) { const s = performance.now(); r = f(); t.push(performance.now() - s); } t.sort((a, b) => a - b); return [t[runs >> 1], t.at(-1), r]; };
const ms = v => v.toFixed(0) + ' ms';
console.log(process.version, os.cpus()[0].model);
for (const [name, ...spec] of [['140 x 100 m, 40 walls', 140, 100, 40, 6], ['140 x 100 m, 90 walls', 140, 100, 90, 10], ['300 x 200 m, 40 walls', 300, 200, 40, 6]]) {
  seed = 42; const f = floor(...spec);
  console.log('\n' + name + ': ' + f.barriers.reduce((n, b) => n + b.points.length - (b.kind === 'wall' ? 1 : 0), 0) + ' edges');
  const models = () => f.cameras.map(c => prepare(c, f.barriers, 0));
  const verdict = (low, high) => low >= 90 - 1e-6 || high < 90 - 1e-6 || high - low <= 0.1;
  const cold = first(() => { const m = models().map(k => atLevel(k, 'recognize')); f.zones.map(p => measure(p, m, { done: verdict })); });
  const [a, b, z] = time(() => { const m = models().map(k => atLevel(k, 'recognize')); return f.zones.map(p => measure(p, m, { done: verdict })); });
  console.log(`  20 zones, verdict against 90%: median ${ms(a)}, slowest ${ms(b)}, first run ${ms(cold)}; still uncertain ${z.filter(r => !verdict(r.low, r.high)).length}`);
  // The slow case: every target a hair above what the zone achieves.
  const close = f.zones.map(p => { const m = measure(p, models().map(k => atLevel(k, 'recognize')), { done: (l, h) => h - l <= 0.02 }); return Math.min(100, m.percent + 0.15); });
  const [n, o2, v] = time(() => { const m = models().map(k => atLevel(k, 'recognize')); return f.zones.map((p, i) => measure(p, m, { done: (l, h) => l >= close[i] - 1e-6 || h < close[i] - 1e-6 || h - l <= 0.1 })); }, 3);
  console.log(`  20 zones, verdict 0.15 points from each target: median ${ms(n)}, slowest ${ms(o2)}`);
  const [u, u2] = time(() => f.zones.forEach(zone => appZone({ id: 'z', cameras: f.cameras, barriers: f.barriers, zone, targetHeight: 0, level: 'recognize' }, 0.75)));
  console.log(`  20 zones, the app's own calculation at 0.75 m: median ${ms(u)}, slowest ${ms(u2)}`);
  const [e, g, y] = time(() => { const m = models().map(k => atLevel(k, 'recognize')); return f.zones.map(p => measure(p, m, { done: (l, h) => h - l <= 0.5 })); });
  console.log(`  20 zones, percentage to 0.5 points: median ${ms(e)}, slowest ${ms(g)}; not settled ${y.filter(r => !r.settled).length}`);
  const [h, i, w] = time(() => measure(f.outline, models(), { done: (l, u) => u - l <= 1, limit: 2e6 }), 3);
  console.log(`  whole floor seen by any camera, to 1 point: median ${ms(h)}, slowest ${ms(i)}; ${w.low.toFixed(2)} to ${w.high.toFixed(2)}%, ${w.looked} squares, settled ${w.settled}`);
  const q = convert({ cameras: f.cameras, barriers: f.barriers, zone: f.outline });
  const [k, , o] = time(() => computeCombinedCoverage(q.cameras, q.barriers, { area: q.area, targetHeight: 0, cellSize: 1, maxCells: 5e6 }), 3);
  console.log(`  whole floor, app's grid at 1 m with its work limit lifted: median ${ms(k)}; ${o.stats.coveredPercent.toFixed(2)}%`);
}
