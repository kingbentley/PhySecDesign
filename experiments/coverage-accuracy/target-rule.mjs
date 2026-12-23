// Which rule for "Target met" gives the right verdict? node target-rule.mjs   (one worker per core)
// CB-15 is applied as story 2.13 words it: a square cut by the zone's edge, or holding any edge of
// what qualifies, counts as failing for Target met and as qualifying for Shortfall; one retry at half
// the spacing; then Uncertain near target. The story allows any spacing of 1 m or finer, so it is
// also run from 0.25 m.
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { appZone } from './app.mjs';
import { area, measure, settle, toSquare, zoneModels } from './bounded.mjs';
const read = f => JSON.parse(readFileSync(new URL(f, import.meta.url)));
const cases = read('cases.json').filter(c => c.group !== 'hand').map((c, order) => ({ ...c, order })), exact = read('reference.json');

function edgeSquares(c, models, cell) { // [least, most] with and without counting the zone's own edge
  const xs = c.zone.map(p => p[0]), ys = c.zone.map(p => p[1]), total = area(c.zone);
  let sure = 0, doubt = 0, sureInside = 0, doubtInside = 0;
  for (let x = Math.min(...xs); x < Math.max(...xs); x += cell) for (let y = Math.min(...ys); y < Math.max(...ys); y += cell) {
    const piece = toSquare(c.zone, x, y, x + cell, y + cell), size = piece.length > 2 ? area(piece) : 0;
    if (size < 1e-12) continue;
    const state = settle(piece, [x, y, x + cell, y + cell], models), yes = state === 1, maybe = state === 0;
    if (yes) sure += size; else if (maybe) doubt += size;
    if (size < cell * cell * (1 - 1e-9)) doubtInside += size; else if (yes) sureInside += size; else if (maybe) doubtInside += size;
  }
  return { written: [100 * sureInside / total, 100 * (sureInside + doubtInside) / total], inside: [100 * sure / total, 100 * (sure + doubt) / total] };
}
const verdict = (low, high, target) => low >= target - 1e-6 ? 'met' : high < target - 1e-6 ? 'short' : 'uncertain';
const twoSteps = (grid, first, second, kind) => t => { const v = verdict(...grid(first)[kind], t); return v === 'uncertain' ? verdict(...grid(second)[kind], t) : v; };
function rules(c) {
  const models = zoneModels(c), grids = {}, grid = s => grids[s] ??= edgeSquares(c, models, s), coarse = appZone(c, 0.75).grid, fine = appZone(c, 0.25).grid;
  // Walls that cross a zone leave slivers no square can settle, so a 100% target has its own ending:
  // met when at least 99.9% is proved and nothing, down to 1 mm squares, is proved to fail.
  const proposed = t => {
    const m = measure(c.zone, models, { done: (low, high) => verdict(low, high, t) !== 'uncertain' || (t < 100 && high - low <= 0.1) });
    const finished = m.smallest <= 1e-3; // false when the limit on squares stopped it first
    return t >= 100 && finished && m.low >= 99.9 && m.high >= 100 - 1e-6 ? 'met' : verdict(m.low, m.high, t);
  };
  return {
    'App today: grid at 0.75 m': t => verdict(coarse, coarse, t),
    'App at 0.25 m': t => verdict(fine, fine, t),
    'Flag within 2 points (0.75 m)': t => Math.abs(coarse - t) <= 2 ? 'uncertain' : verdict(coarse, coarse, t),
    'CB-15 as written, from 1 m': twoSteps(grid, 1, 0.5, 'written'),
    'CB-15 as written, from 0.25 m': twoSteps(grid, 0.25, 0.125, 'written'),
    'CB-15 less zone edges, from 0.25 m': twoSteps(grid, 0.25, 0.125, 'inside'),
    Proposed: proposed,
  };
}
const near = steps => c => exact[c.id] > 5 && exact[c.id] < 98 ? steps.map(d => exact[c.id] + d) : [];
const sets = {
  'All zones, targets of 50, 75, 90 and 95%': () => [50, 75, 90, 95],
  'Wholly covered zones, target 90%': c => exact[c.id] > 100 - 1e-6 ? [90] : [],
  'Wholly covered zones, target 100%': c => exact[c.id] > 100 - 1e-6 ? [100] : [],
  'Zones 95 to 99.999% covered, target 100%': c => exact[c.id] > 95 && exact[c.id] < 99.999 ? [100] : [],
  'Hard: 0.3, 1 and 3 points either side of the true value': near([-3, -1, -0.3, 0.3, 1, 3]),
  // The slowest set, so every fourth zone.
  'Very hard: 0.05 points either side': c => c.order % 16 < 4 ? near([-0.05, 0.05])(c) : [],
};
if (!isMainThread) {
  const tally = {};
  for (const c of cases.filter((_, i) => i % workerData.parts === workerData.part)) {
    const all = rules(c);
    for (const [set, targets] of Object.entries(sets)) for (const t of targets(c)) for (const [name, rule] of Object.entries(all)) {
      const v = rule(t), truth = exact[c.id] >= t - 1e-5 ? 'met' : 'short';
      const n = (tally[set] ??= {})[name] ??= { right: 0, 'false met': 0, 'false short': 0, uncertain: 0 };
      n[v === 'uncertain' ? v : v === truth ? 'right' : 'false ' + v]++;
    }
  }
  parentPort.postMessage(tally);
} else {
  const parts = availableParallelism();
  const tallies = await Promise.all(Array.from({ length: parts }, (_, part) => new Promise((resolve, reject) => new Worker(new URL(import.meta.url), { workerData: { part, parts } }).once('message', resolve).once('error', reject))));
  for (const set of Object.keys(sets)) {
    const names = [...new Set(tallies.flatMap(t => Object.keys(t[set] ?? {})))], sum = (name, k) => tallies.reduce((s, t) => s + (t[set]?.[name]?.[k] ?? 0), 0), kinds = ['right', 'false met', 'false short', 'uncertain'];
    console.log(`\n${set}: ${kinds.reduce((s, k) => s + sum(names[0], k), 0)} verdicts`);
    console.log(''.padEnd(36), ...kinds.map(k => k.padStart(16)));
    for (const name of names) { const n = kinds.map(k => sum(name, k)), all = n.reduce((a, b) => a + b); console.log(name.padEnd(36), ...n.map(v => `${(100 * v / all).toFixed(1)}% (${v})`.padStart(16))); }
  }
}
