// Writes cases.json: the layouts every method and the reference are given. Plain metres on a flat
// floor (x east, y north), so no map projection is involved. Seeded: the same file every time.
//   node make-cases.mjs
import { writeFileSync } from 'node:fs';

const RAD = Math.PI / 180;
let seed = 20261223;
const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const U = (a, b) => a + (b - a) * rnd();
const pick = list => list[Math.floor(rnd() * list.length)];
const round = v => Math.round(v * 1e4) / 1e4;
const camera = (x, y, o = {}) => ({ x, y, height: 3, bearing: 0, tilt: 15, lens: 4, sensorWidth: 6.4, aspectRatio: 16 / 9, range: 40, imageWidth: 2688, ...o });
const wall = (height, ...points) => ({ kind: 'wall', height, points });
const solid = (height, ...points) => ({ kind: 'obstacle', height, points });
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const turn = (points, deg, cx = 0, cy = 0) => points.map(([x, y]) => {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD);
  return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
});

/* ---------- Cases with an answer worked out by hand ---------- */
// Straight down from 3 m with a square image, the view is a square of side 2*edge around the camera.
const down = (x, y, edge) => camera(x, y, { tilt: 90, aspectRatio: 1, lens: 3 * 3.2 / edge, sensorWidth: 6.4 });
const hand = [
  { id: 'half', expected: 50, why: 'The edge of a downward view crosses a 2 x 2 m zone at its middle.',
    cameras: [down(-5 + 1, 1, 5)], zone: box(0, 0, 2, 2), level: 'detect' },
  { id: 'ninety-five', expected: 95, why: 'The same edge at 1.9 m of 2 m.',
    cameras: [down(-5 + 1.9, 1, 5)], zone: box(0, 0, 2, 2), level: 'detect' },
  { id: 'eighty-nine', expected: 89, why: 'The same edge at 1.78 m: just under a 90% target.',
    cameras: [down(-5 + 1.78, 1, 5)], zone: box(0, 0, 2, 2), level: 'detect' },
  { id: 'full-room-turned', expected: 100, why: 'A 10 x 8 m zone turned 30 degrees, wholly inside a downward view.',
    cameras: [down(0, 0, 9)], zone: turn(box(-5, -4, 5, 4), 30), level: 'detect' },
  { id: 'full-entrance-turned', expected: 100, why: 'A 3 x 2 m entrance turned 30 degrees, wholly inside a downward view.',
    cameras: [down(0, 0, 5)], zone: turn(box(-1.5, -1, 1.5, 1), 30), level: 'detect' },
  { id: 'none', expected: 0, why: 'The camera faces away.',
    cameras: [camera(0, 0, { bearing: 180 })], zone: box(-2, 9, 2, 16), level: 'detect' },
  { id: 'low-wall', expected: 100 * (1 - 6.25 / 28), why: '1 m wall at 10 m, camera at 3 m: the shadow runs from 10 to 10 x 3/2 = 15 m, widening from 1 to 1.5 m, so 6.25 of 28 m2.',
    cameras: [camera(0, 0)], barriers: [wall(1, [-0.5, 10], [0.5, 10])], zone: box(-2, 9, 2, 16), level: 'detect' },
  { id: 'tall-wall', expected: 100 * (1 - 7.8 / 28), why: 'The wall is taller than the camera, so its shadow never ends: the integral of y/10 from 10 to 16 is 7.8 m2.',
    cameras: [camera(0, 0)], barriers: [wall(4, [-0.5, 10], [0.5, 10])], zone: box(-2, 9, 2, 16), level: 'detect' },
  { id: 'solid-box', expected: 100 * (1 - 8.5 / 36), why: '1 m cube at 10 m: 6.25 m2 behind its front face to 15 m, then 1.5 x 1.5 m from its back edge.',
    cameras: [camera(0, 0)], barriers: [solid(1, ...box(-0.5, 10, 0.5, 11))], zone: box(-2, 9, 2, 18), level: 'detect' },
  { id: 'detail-line', expected: 100 * 3.44 / 6, why: 'Level camera, 1,680 px/m at 1 m: Recognize (125 px/m) ends at 13.44 m in a zone from 10 to 16 m.',
    cameras: [camera(0, 0, { tilt: 0 })], zone: box(-2, 10, 2, 16), level: 'recognize' },
  { id: 'weak-views-do-not-add', expected: 0, why: 'Two views of the same zone, each below Recognize everywhere.',
    cameras: [camera(0, 0, { tilt: 0, imageWidth: 1600 }), camera(0.5, 0, { tilt: 0, imageWidth: 1600 })], zone: box(-2, 10, 2, 16), level: 'recognize' },
  { id: 'wall-under-target-plane', expected: 100, why: 'A 1 m wall cannot hide a target plane at 1.5 m.', targetHeight: 1.5,
    cameras: [camera(0, 0)], barriers: [wall(1, [-0.5, 10], [0.5, 10])], zone: box(-2, 9, 2, 16), level: 'detect' },
  { id: 'raised-target-plane', expected: 100 * (1 - 6.25 / 28), why: 'A 2 m wall, 3 m camera and 1.5 m plane give the same ratio, 1.5, as the low wall.', targetHeight: 1.5,
    cameras: [camera(0, 0)], barriers: [wall(2, [-0.5, 10], [0.5, 10])], zone: box(-2, 9, 2, 16), level: 'detect' },
  { id: 'l-shape', expected: 100 * 10 / 12, why: 'An L of 12 m2 that loses 1 x 2 m at its end.',
    cameras: [down(3 - 6, 2, 6)], zone: [[0, 0], [4, 0], [4, 2], [2, 2], [2, 4], [0, 4]], level: 'detect' },
  { id: 'two-halves', expected: 100, why: 'Two views that meet with a small overlap.',
    cameras: [down(-4.9, 1, 6), down(6.9, 1, 6)], zone: box(0, 0, 2, 2), level: 'detect' },
  { id: 'thin-strip', expected: 50, why: 'A 0.3 x 10 m perimeter strip, half seen.',
    cameras: [down(-6 + 5, 0.15, 6)], zone: box(0, 0, 10, 0.3), level: 'detect' },
  { id: 'wall-at-the-lens', expected: 0, why: 'A wall taller than the camera, 1 cm in front of it, hides everything.',
    cameras: [camera(0, 0)], barriers: [wall(4, [-10, 0.01], [10, 0.01])], zone: box(-2, 9, 2, 16), level: 'detect' },
  { id: 'wall-behind-the-lens', expected: 100, why: 'The same wall 1 cm behind the camera hides nothing.',
    cameras: [camera(0, 0)], barriers: [wall(4, [-10, -0.01], [10, -0.01])], zone: box(-2, 9, 2, 16), level: 'detect' },
  { id: 'on-a-building-face', expected: 0, why: "The app counts a camera exactly on a taller solid's outline as inside it, and warns.",
    cameras: [camera(0, 0)], barriers: [solid(5, ...box(-5, -10, 5, 0))], zone: box(-2, 9, 2, 16), level: 'detect' },
  { id: 'lid-at-target-plane', expected: 50, why: 'A solid exactly as tall as the target plane hides its own footprint: half this zone.', targetHeight: 1.5,
    cameras: [camera(0, 0)], barriers: [solid(1.5, ...box(-2, 12, 2, 16))], zone: box(-2, 8, 2, 16), level: 'detect' },
].map(c => ({ group: 'hand', targetHeight: 0, barriers: [], ...c }));

/* ---------- Generated layouts, modelled on real rooms ---------- */
const aim = (from, to) => Math.atan2(to[0] - from[0], to[1] - from[1]) / RAD;
function look(from, to, o) {
  const height = o.height, distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const tilt = Math.atan2(height - 1, distance) / RAD + U(-6, 10);
  return camera(from[0], from[1], { bearing: (aim(from, to) + U(-14, 14) + 360) % 360, tilt: Math.min(80, Math.max(5, tilt)), range: 40,
    lens: U(2.8, 8), imageWidth: pick([1920, 2688, 2688, 3840]), ...o });
}
const centre = zone => zone.reduce((s, p) => [s[0] + p[0] / zone.length, s[1] + p[1] / zone.length], [0, 0]);
const plane = () => (rnd() < 0.6 ? 0 : 1.5);
// Plans are laid over a map, so walls meet the calculation's grid at any angle.
function turned(scene) {
  const deg = U(0, 90), t = points => turn(points, deg);
  return { ...scene, zone: t(scene.zone), barriers: scene.barriers.map(b => ({ ...b, points: t(b.points) })),
    cameras: scene.cameras.map(c => { const [[x, y]] = t([[c.x, c.y]]); return { ...c, x, y, bearing: (c.bearing - deg + 360) % 360 }; }) };
}
function entrance() { // a zone just inside a door, seen from the far corners of the room
  const w = U(5, 10), d = U(4, 12), zw = U(1.5, 3), zd = U(1.5, 2.5), door = U(0.5, w - zw - 0.5), h = U(2.5, 3.2);
  const zone = box(door, 0.05, door + zw, 0.05 + zd), mid = centre(zone);
  const barriers = [wall(3.5, [0, d], [0, 0], [door + zw / 2 - 0.5, 0]), wall(3.5, [door + zw / 2 + 0.5, 0], [w, 0], [w, d], [0, d])];
  if (rnd() < 0.6) { const x = U(0.5, w - 2), y = U(zd * 0.6, Math.max(zd * 0.6 + 0.3, d - 1.5)); barriers.push(wall(U(1, 1.7), [x, y], [x + U(0.8, 2), y])); }
  if (rnd() < 0.4) { const x = U(0.5, w - 1), y = U(0.8, d - 1), s = U(0.3, 0.6); barriers.push(solid(3.5, ...box(x, y, x + s, y + s))); }
  const corners = [[0.2, d - 0.2], [w - 0.2, d - 0.2], [w / 2, d - 0.2]].sort(() => rnd() - 0.5);
  return { zone, barriers, cameras: corners.slice(0, pick([1, 1, 2])).map(c => look(c, mid, { height: h })) };
}
function room() { // a whole room or most of one
  const w = U(4, 9), d = U(4, 9), h = U(2.6, 3.2), zone = box(0.1, 0.1, w - 0.1, d - 0.1), mid = centre(zone);
  const barriers = [wall(3.5, [0, 0], [w, 0], [w, d], [0, d], [0, 0])];
  for (let i = pick([0, 1, 2, 3]); i > 0; i--) { const x = U(0.5, w - 2), y = U(0.8, d - 1.5); barriers.push(solid(U(0.7, 1.9), ...box(x, y, x + U(0.5, 1.8), y + U(0.4, 0.9)))); }
  const corners = [[0.2, 0.2], [w - 0.2, 0.2], [w - 0.2, d - 0.2], [0.2, d - 0.2]].sort(() => rnd() - 0.5);
  return { zone, barriers, cameras: corners.slice(0, pick([1, 2, 2, 3])).map(c => look(c, mid, { height: h, lens: U(2.1, 4) })) };
}
function hall() { // part of a lobby, warehouse or shop floor with pillars and shelving
  const w = U(18, 40), d = U(15, 30), zw = U(8, 16), zd = U(6, 14), x0 = U(0.5, w - zw - 0.5), y0 = U(0.5, d - zd - 0.5), h = U(3, 4.5);
  const zone = box(x0, y0, x0 + zw, y0 + zd), mid = centre(zone), barriers = [wall(5, [0, 0], [w, 0], [w, d], [0, d], [0, 0])];
  for (let i = pick([2, 4, 6]); i > 0; i--) { const x = U(1, w - 2), y = U(1, d - 2), s = U(0.4, 0.8); barriers.push(solid(5, ...box(x, y, x + s, y + s))); }
  for (let i = pick([0, 2, 4]); i > 0; i--) { const x = U(1, w - 7), y = U(1, d - 2); barriers.push(solid(U(1.4, 2.4), ...box(x, y, x + U(2, 6), y + U(0.5, 1)))); }
  const spots = [[0.3, U(1, d - 1)], [w - 0.3, U(1, d - 1)], [U(1, w - 1), 0.3], [U(1, w - 1), d - 0.3]].sort(() => rnd() - 0.5);
  return { zone, barriers, cameras: spots.slice(0, pick([2, 3, 4])).map(c => look(c, mid, { height: h, range: 60 })) };
}
function outdoor() { // parking or a yard beside a building
  const zw = U(12, 30), zd = U(10, 25), zone = box(0, 3, zw, 3 + zd), mid = centre(zone), barriers = [wall(8, [-15, 0], [zw + 15, 0])];
  for (let i = pick([2, 5, 8]); i > 0; i--) { const x = U(0, zw - 2), y = U(4, zd - 2); barriers.push(solid(U(1.4, 2.6), ...box(x, y, x + 1.9, y + 4.6))); }
  if (rnd() < 0.4) barriers.push(wall(U(1, 2.2), [U(-3, 3), zd * U(0.4, 0.9) + 3], [U(zw - 3, zw + 3), zd * U(0.4, 0.9) + 3]));
  const n = pick([1, 2, 3]);
  return { zone, barriers, cameras: Array.from({ length: n }, (_, i) => look([zw * (i + U(0.2, 0.8)) / n, 0.3], mid, { height: U(3.5, 6), range: 70 })) };
}
function awkward() { // thin, concave and triangular zones, walls through them, heights near the camera's
  const s = U(1.5, 9), shape = pick(['strip', 'l', 'triangle', 'notch']);
  const zone = { strip: box(0, 0, s * 2, U(0.3, 0.9)), l: [[0, 0], [s, 0], [s, s * 0.35], [s * 0.4, s * 0.35], [s * 0.4, s], [0, s]],
    triangle: [[0, 0], [s, U(-1, 1)], [U(0, s), s]], notch: [[0, 0], [s, 0], [s, s], [s * 0.6, s], [s * 0.5, s * 0.3], [s * 0.4, s], [0, s]] }[shape];
  const mid = centre(zone), barriers = [], h = U(2.4, 4);
  for (let i = pick([1, 2, 4]); i > 0; i--) barriers.push(wall(pick([U(0.5, 2), h - U(0.02, 0.3), h + 0.5]), [U(-2, s + 2), U(-2, s + 2)], [U(-2, s + 2), U(-2, s + 2)]));
  const cameras = Array.from({ length: pick([1, 2, 3]) }, () => { const a = U(0, 2 * Math.PI), r = U(s * 0.7 + 1, s + 9); return look([mid[0] + r * Math.cos(a), mid[1] + r * Math.sin(a)], mid, { height: h }); });
  return { zone, barriers, cameras };
}
function mounting() { // cameras a few millimetres to 30 cm from a wall or a building, as they are really mounted
  const w = U(3, 10), d = U(3, 10), h = U(2.5, 4), y0 = U(1, 6), zone = box(-w / 2, y0, w / 2, y0 + d), mid = centre(zone), gap = pick([0.002, 0.01, 0.05, U(0.05, 0.3)]);
  const tall = pick([h, h + 0.5, h - 0.02, h - 0.3]), barriers = [];
  if (rnd() < 0.5) barriers.push(solid(tall, ...box(U(-8, -1), -6, U(1, 8), -gap)));
  else { const side = pick([1, -1, -1]); barriers.push(wall(tall, [U(-6, -0.05), side * gap], [U(0.05, 6), side * gap * U(0.5, 1.5)])); }
  if (rnd() < 0.5) barriers.push(wall(tall, [gap, -1], [gap * U(0.5, 1.5), U(0.05, 2)])); // a return wall beside it
  return { zone, barriers, cameras: [look([0, 0], mid, { height: h })] };
}
const GROUPS = { entrance: [entrance, 300], room: [room, 300], hall: [hall, 200], outdoor: [outdoor, 200], awkward: [awkward, 300], mounting: [mounting, 200] };
const LEVELS = { entrance: ['observe', 'recognize', 'identify'], room: ['observe', 'recognize', 'identify'], hall: ['detect', 'observe', 'recognize'], outdoor: ['detect', 'observe', 'recognize'], awkward: ['detect', 'observe', 'recognize', 'identify'], mounting: ['detect', 'observe', 'recognize'] };
const generated = Object.entries(GROUPS).flatMap(([group, [make, count]]) => Array.from({ length: count }, (_, i) =>
  ({ id: group + '-' + String(i + 1).padStart(3, '0'), group, targetHeight: plane(), level: pick(LEVELS[group]), ...turned(make()) })));

const clean = v => typeof v === 'number' ? round(v) : Array.isArray(v) ? v.map(clean) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'expected' ? x : clean(x)])) : v;
// Optics of the hand cases must stay exact; only the generated ones are rounded.
writeFileSync(new URL('cases.json', import.meta.url), '[\n' + [...hand, ...generated.map(clean)].map(c => JSON.stringify(c)).join(',\n') + '\n]\n');
console.log(hand.length + ' hand cases, ' + generated.length + ' generated');
