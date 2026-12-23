// A way of measuring a zone that states how sure it is. In the app's model every edge that matters
// is a straight line on the floor (the sides of a view, a detail level, the outline of a shadow)
// or the range circle. So a square of the grid, cut to the zone, can be PROVED to qualify, or proved
// not to: inside a view when all its corners are, clear of a shadow when one edge of the shadow has
// the whole square on its far side. Only squares that are neither are split into four.
// The result is a lower and an upper percentage that the model's true value cannot lie outside.
const RAD = Math.PI / 180;
export const PX_PER_M = { detect: 25, observe: 63, recognize: 125, identify: 250 };
const NEAR = 1e-9;

export function area(p) {
  let twice = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) twice += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return Math.abs(twice) / 2;
}
const counterclockwise = p => {
  let twice = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) twice += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return twice < 0 ? [...p].reverse() : p;
};
/** Cuts a polygon, which may be concave, to x or y on one side of a value. */
function cut(p, axis, value, sign) {
  const out = [];
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[j], b = p[i], da = sign * (a[axis] - value), db = sign * (b[axis] - value);
    if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    if (db >= 0) out.push(b);
  }
  return out;
}
export const toSquare = (p, x0, y0, x1, y1) => cut(cut(cut(cut(p, 0, x0, 1), 0, x1, -1), 1, y0, 1), 1, y1, -1);

function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = list => { const h = []; for (const q of list) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (q[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (q[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
}
const convex = p => { const q = counterclockwise(p); return q.every((a, i) => { const b = q[(i + 1) % q.length], c = q[(i + 2) % q.length]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) >= -1e-12; }); };
/** The inside of a convex polygon as lines a*x + b*y + c >= 0, with unit normals so c is in metres. */
const lines = p => counterclockwise(p).flatMap((a, i, q) => {
  const b = q[(i + 1) % q.length], ex = b[0] - a[0], ey = b[1] - a[1], n = Math.hypot(ex, ey);
  return n < 1e-12 ? [] : [[-ey / n, ex / n, (ey * a[0] - ex * a[1]) / n]];
});
const unit = ([a, b, c]) => { const n = Math.hypot(a, b); return n < 1e-12 ? [0, 0, Math.sign(c) || 1] : [a / n, b / n, c / n]; };

/** Inside a ring, or on its edge, as the app counts it. */
function insideRing(x, y, ring) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i], ex = b[0] - a[0], ey = b[1] - a[1], n = Math.hypot(ex, ey);
    const along = ((x - a[0]) * ex + (y - a[1]) * ey) / n;
    if (n > 0 && Math.abs((x - a[0]) * ey - (y - a[1]) * ex) / n <= 1e-8 && along >= -1e-8 && along <= n + 1e-8) return true;
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
}

/** The far side of a wall panel from the camera, or null when the camera is in line with it. */
function endlessFace([a, b], camera) {
  const ex = b[0] - a[0], ey = b[1] - a[1], n = Math.hypot(ex, ey);
  if (n < 1e-9) return null;
  const line = [-ey / n, ex / n, (ey * a[0] - ex * a[1]) / n], at = line[0] * camera.x + line[1] * camera.y + line[2];
  return Math.abs(at) < 1e-9 ? null : at < 0 ? line : line.map(v => -v);
}

/** One camera on one target plane: the lines around its view, and a convex outline per shadow. */
export function prepare(camera, barriers, plane) {
  const b = camera.bearing * RAD, t = camera.tilt * RAD, sin = Math.sin(t), cos = Math.cos(t), drop = camera.height - plane;
  const f = [Math.sin(b), Math.cos(b)], r = [Math.cos(b), -Math.sin(b)];
  const w = camera.sensorWidth / 2 / camera.lens, h = w / camera.aspectRatio;
  // Written for x, y measured from the camera, then moved to floor coordinates.
  const at = ([p, q, c]) => unit([p, q, c - p * camera.x - q * camera.y]);
  const depth = [f[0] * cos, f[1] * cos, drop * sin];
  const view = [depth, [w * depth[0] - r[0], w * depth[1] - r[1], w * depth[2]], [w * depth[0] + r[0], w * depth[1] + r[1], w * depth[2]],
    [f[0] * (h * cos - sin), f[1] * (h * cos - sin), drop * (h * sin + cos)], [f[0] * (h * cos + sin), f[1] * (h * cos + sin), drop * (h * sin - cos)]].map(at);
  const shadows = [];
  let blind = drop <= 0;
  for (const { kind, height, points } of barriers) {
    if (height < plane - 1e-8) continue; // a lid exactly at the target plane hides its own footprint, as in the app
    if (kind === 'obstacle' && height >= camera.height && insideRing(camera.x, camera.y, points)) { blind = true; break; }
    // The sight line over an edge of this height lands this many times further out than the edge.
    const reach = height < camera.height ? drop / (camera.height - height) : Infinity;
    const out = p => [camera.x + (p[0] - camera.x) * Math.max(1, reach), camera.y + (p[1] - camera.y) * Math.max(1, reach)];
    const add = (corners, box = hull(corners)) => { if (box.length > 2 && area(box) > 1e-12) shadows.push({ lines: lines(box), x0: Math.min(...box.map(p => p[0])), x1: Math.max(...box.map(p => p[0])), y0: Math.min(...box.map(p => p[1])), y1: Math.max(...box.map(p => p[1])) }); };
    // A barrier at least as tall as the camera has a shadow with no far end, so it is held as lines only:
    // the faces turned to the camera, and the two sight lines that graze its sides.
    const addEndless = shape => {
      const faces = shape.length === 2 ? [endlessFace(shape, camera)] : lines(shape).filter(([a, b, c]) => a * camera.x + b * camera.y + c < -1e-12);
      if (!faces.length || !faces[0]) return;
      const rays = shape.map(p => [p[0] - camera.x, p[1] - camera.y]).filter(v => Math.hypot(...v) > 1e-9);
      const turn = (u, v) => u[0] * v[1] - u[1] * v[0], first = rays.reduce((u, v) => turn(u, v) < 0 ? v : u), last = rays.reduce((u, v) => turn(u, v) > 0 ? v : u);
      const ray = ([dx, dy], sign) => { const n = Math.hypot(dx, dy) * sign; return [-dy / n, dx / n, (dy * camera.x - dx * camera.y) / n]; };
      const reaches = (axis, sign) => rays.some(v => v[axis] * sign > 0) ? sign * Infinity : sign * Math.max(...shape.map(p => p[axis] * sign));
      shadows.push({ lines: [...faces, ray(first, 1), ray(last, -1)], x0: reaches(0, -1), x1: reaches(0, 1), y0: reaches(1, -1), y1: reaches(1, 1) });
    };
    const cast = shape => reach === Infinity ? addEndless(shape) : add([...shape, ...shape.map(out)]);
    if (kind === 'obstacle' && convex(points)) { cast(points); continue; } // one outline, no seams
    points.forEach((p, i) => { if (i || kind === 'obstacle') cast([points.at(i - 1), p]); });
    if (kind === 'obstacle') shadows.push({ ring: points, lines: [], x0: Math.min(...points.map(p => p[0])), x1: Math.max(...points.map(p => p[0])), y0: Math.min(...points.map(p => p[1])), y1: Math.max(...points.map(p => p[1])) });
  }
  return { camera, view, depth: at([-depth[0], -depth[1], -depth[2]]), slope: Math.hypot(depth[0], depth[1]), raw: depth, shadows, blind, focal: camera.imageWidth / (2 * w) };
}
/** Adds the line at which this camera's pixel density falls below a level. */
export function atLevel(model, level) {
  const { camera, raw, focal } = model, limit = focal / PX_PER_M[level];
  return { ...model, view: [...model.view, unit([-raw[0], -raw[1], limit - raw[2] + raw[0] * camera.x + raw[1] * camera.y])] };
}

const IN = 1, OUT = -1, MIXED = 0;
function side(piece, [a, b, c]) {
  let low = Infinity, high = -Infinity;
  for (const [x, y] of piece) { const v = a * x + b * y + c; if (v < low) low = v; if (v > high) high = v; }
  return low >= -NEAR ? IN : high <= NEAR ? OUT : MIXED;
}
/** Can this camera see all of the piece, none of it, or is that not settled? */
function seen(model, piece, box) {
  if (model.blind) return OUT;
  let state = IN;
  for (const line of model.view) { const s = side(piece, line); if (s === OUT) return OUT; if (s === MIXED) state = MIXED; }
  const { x, y, range } = model.camera;
  let far = 0;
  for (const [px, py] of piece) far = Math.max(far, Math.hypot(px - x, py - y));
  if (far > range + NEAR) {
    const near = Math.hypot(Math.max(box[0] - x, 0, x - box[2]), Math.max(box[1] - y, 0, y - box[3]));
    if (near >= range) return OUT;
    state = MIXED;
  }
  for (const s of model.shadows) {
    if (s.x0 >= box[2] - NEAR || s.x1 <= box[0] + NEAR || s.y0 >= box[3] - NEAR || s.y1 <= box[1] + NEAR) continue;
    if (s.ring) { // a concave solid's own footprint
      const part = area(toSquare(s.ring, ...box)), whole = (box[2] - box[0]) * (box[3] - box[1]);
      if (part >= whole * (1 - 1e-12)) return OUT;
      if (part > whole * 1e-12) state = MIXED;
      continue;
    }
    let shade = IN;
    for (const line of s.lines) { const r = side(piece, line); if (r === OUT) { shade = OUT; break; } if (r === MIXED) shade = MIXED; }
    if (shade === IN) return OUT;
    if (shade === MIXED) state = MIXED;
  }
  return state;
}

/** One piece on its own: 1 when some camera sees all of it, -1 when none sees any, 0 when not settled. */
export function settle(piece, box, models) {
  let state = OUT;
  for (const model of models) { const s = seen(model, piece, box); if (s === IN) return IN; if (s === MIXED) state = MIXED; }
  return state;
}

/**
 * models: from prepare() and atLevel(). Splits unsettled squares until `done(low, high)` says the
 * answer is good enough, or until `limit` squares have been looked at. The first grid is always
 * finished, whatever the limit. Give coordinates measured from somewhere near the zone, as the app
 * does: raw map coordinates in the millions of metres lose the precision the areas need.
 */
export function measure(zone, models, { cell = 1, done = (low, high) => high - low <= 0.5, limit = 200000, smallest = 1e-3 } = {}) {
  const xs = zone.map(p => p[0]), ys = zone.map(p => p[1]);
  const left = Math.min(...xs), bottom = Math.min(...ys), width = Math.max(...xs) - left, height = Math.max(...ys) - bottom;
  const columns = Math.max(1, Math.ceil(width / cell - 1e-9)), rows = Math.max(1, Math.ceil(height / cell - 1e-9)), total = area(zone);
  let yes = 0, looked = 0, open = [], unsettled = 0;
  function look(shape, box, candidates, next) {
    const piece = toSquare(shape, ...box), size = piece.length > 2 ? area(piece) : 0;
    if (size <= 1e-15) return;
    looked++;
    let maybe = null;
    for (const model of candidates) {
      const s = seen(model, piece, box);
      if (s === IN) { yes += size; return; }
      if (s === MIXED) (maybe ??= []).push(model);
    }
    if (maybe) { next.push({ piece, box, maybe, size }); unsettled += size; }
  }
  for (let r = 0; r < rows; r++) {
    const y0 = bottom + r * height / rows, y1 = r === rows - 1 ? bottom + height : bottom + (r + 1) * height / rows, strip = cut(cut(zone, 1, y0, 1), 1, y1, -1);
    if (strip.length < 3) continue;
    for (let c = 0; c < columns; c++) look(strip, [left + c * width / columns, y0, c === columns - 1 ? left + width : left + (c + 1) * width / columns, y1], models, open);
  }
  let side = Math.max(width / columns, height / rows), passes = 0;
  const bounds = () => [100 * yes / total, 100 * Math.min(total, yes + unsettled) / total];
  while (open.length && !done(...bounds()) && looked + open.length * 4 <= limit && side > smallest) {
    const next = [];
    unsettled = 0; passes++; side /= 2;
    for (const { piece, box: [x0, y0, x1, y1], maybe } of open) {
      const x = (x0 + x1) / 2, y = (y0 + y1) / 2;
      look(piece, [x0, y0, x, y], maybe, next); look(piece, [x, y0, x1, y], maybe, next);
      look(piece, [x0, y, x, y1], maybe, next); look(piece, [x, y, x1, y1], maybe, next);
    }
    open = next;
  }
  const [low, high] = bounds();
  return { low, high, percent: (low + high) / 2, looked, passes, smallest: side, settled: !open.length || done(low, high) };
}
export const zoneModels = (c, ready = c.cameras.map(k => prepare(k, c.barriers, c.targetHeight))) => ready.map(m => atLevel(m, c.level));
