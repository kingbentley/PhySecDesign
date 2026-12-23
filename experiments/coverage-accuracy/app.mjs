// The app's own code, unchanged, given the same layouts.
import { computeCombinedCoverage } from '../../site-studio/src/coverage.js';
import { zoneCoverage } from '../../site-studio/src/securityZones.js';
const R = 6371008.8, D = Math.PI / 180, LAT = 41.89, LNG = -87.63, K = R * Math.cos(LAT * D), Y0 = Math.asinh(Math.tan(LAT * D));
export const geo = ([x, y]) => ({ lat: Math.atan(Math.sinh(Y0 + y / K)) / D, lng: LNG + x / K / D });
const flat = p => [(p.lng - LNG) * D * K, (Math.asinh(Math.tan(p.lat * D)) - Y0) * K];
const size = p => Math.abs(p.map(flat).reduce((s, a, i, q) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - a[1] * b[0]; }, 0)) / 2;
export const convert = c => ({
  cameras: c.cameras.map((k, i) => { const { x, y, imageWidth, ...rest } = k; return { id: 'C-' + i, ...rest, imageWidth: Math.round(imageWidth), ...geo([x, y]) }; }),
  barriers: c.barriers.map((b, i) => ({ id: 'B-' + i, ...b, enabled: true, points: b.points.map(geo) })), area: c.zone.map(geo) });
/** The percentage the zone panel shows, and the one its drawn outlines enclose. */
export function appZone(c, cellSize, contours = false) {
  const { cameras, barriers, area } = convert(c);
  const result = computeCombinedCoverage(cameras, barriers, { area, targetHeight: c.targetHeight, cellSize, maxCells: 20000, dori: true, contours });
  if (result.invalid) throw new Error(c.id + ': ' + result.warnings.join(' '));
  const zone = zoneCoverage({ targetLevel: c.level, targetPercent: 90 }, result);
  const sum = list => list.reduce((s, p) => s + size(p), 0);
  return { grid: result.stats.coveredArea === 0 ? 0 : zone.percent, outline: contours ? 100 * sum(zone.qualifyingPolygons) / (sum(zone.qualifyingPolygons) + sum(zone.gapPolygons)) : null, spacing: result.stats.cellSize };
}
