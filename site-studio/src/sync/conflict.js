// The comparison of an item in conflict (version 6 story 2.5, E05-REQ-12 to 17): from what the edit was made on, the
// person's values, the saved ones and which were sent, to one row for each value that is not the same on both sides; and
// (story 3; E05-REQ-21 to 35) what is chosen in it, and whether a press is for what the panel showed. No React, so that each
// can be tested alone. It writes nothing: the save queue acts on a press (`choose`, saveQueue.js).
//
// The states of one item in conflict, with the comparison open or not, and what comes to it. In each cell, what becomes of
// it; "-" is that nothing comes of it. "Now" is a press that names the saved version and the person's values as they are.
//
// | State                 | Newer news:          | News, deleted        | Own edit            | Set to what is saved,   | A press, now           | A press for    | The role goes     |
// |                       | changed              |                      |                     | or news of just the own |                        | others         |                   |
// | changed, saved not    | both sides shown     | deleted              | own value, saved    | not known yet           | none is offered        | -              | no choice, shown  |
// |   known yet           |                      |                      |   not known         |                         |                        |                |                   |
// | changed, both known   | new saved values;    | deleted; all choices | new own value; its  | saved, the panel closes | all as saved: saved,   | -; shown as    | no choice, shown  |
// |                       | choices between      |   go                 |   choice goes       |                         |   else being saved     |   it is        |                   |
// |                       | changed values go    |                      |                     |                         |                        |                |                   |
// | deleted by someone    | does not come: an    | says who, where      | new own value,      | the person deletes it   | let go: over. Add      | -              | no choice, shown  |
// |   else                |   identifier is not  |   that was missing   |   stays deleted     |   too: over             |   again: over, and a   |                |                   |
// |                       |   used again; -      |                      |                     |                         |   new item being saved |                |                   |
// | deleted by the person,| new saved values     | over: both deleted it| the person wants the| over, only if the item  | keep: saved. Delete:   | -              | no choice, shown  |
// |   changed by another  |                      |                      |   item: changed,    |   is as saved and they  |   being deleted        |                |                   |
// |                       |                      |                      |   both known, with  |   pressed "Keep it"     |                        |                |                   |
// |                       |                      |                      |   no "Delete it"    |                         |                        |                |                   |
// | being saved after a   | waits for the answer,| waits, then deleted  | waits, sent after it| as for every save       | there is no comparison | -              | as for every save |
// |   choice              | then a new conflict  |                      |   on its version    |                         |                        |                |                   |
//
// A conflict also begins from a kept edit that is put back over a change (story 4; account/putBack.js). It is then in one
// of the states above, by this table, and nothing of it is sent before a press:
//
// | The kept edit                           | State it begins in          | Compared with                                  |
// | a change                                | changed, both known         | what the page shows, which is the saved version|
// | an addition that is there, changed      | changed, both known         | nothing is known of what it was made from      |
// | settings or a drawing's place added too | changed, both known         | nothing is known of what it was made from      |
// | a deletion                              | deleted by the person,      | the item stays on the page as it is saved      |
// |                                         | changed by another          |                                                |
// | its item is deleted since               | none: it stays in the offer | -                                              |
//
// Of such a conflict, what a value was made from is known only where the kept entry says it (`base`, beside a sending
// without an answer). A value that the entry sets is the person's and is offered wherever it differs from the saved one;
// where what it was made from is not known, nothing is chosen beforehand. Every other value counts as made from the saved
// one that the page shows at the time, so a later change of it is another's, and it is never offered as the person's own.
// Of a deletion whose entry does not say what its version had, what was changed is not known, and the panel says so.
//
// | What else can come, in every state           |                                                                              |
// | a press twice                                 | the second finds no conflict: nothing                                        |
// | news that waits, also a deletion that waits   | a press does nothing and says that the item was changed in the meantime      |
// |   for the item to be out of use               |                                                                              |
// | something begun with the item and no edit: a  | a press does nothing and says what to finish. A text kept since the role was |
// |   text that is no number, a note's form, its  |   lost is such a thing: "Save again" in the list takes it in as the person's |
// |   outline or path being drawn, its drawing    |   value, or typing the value anew does                                       |
// |   being aligned or imported, a kept text      |                                                                              |
// | the change is refused as changed or not found | changed or deleted, the chosen values being the person's own; the saved one  |
// |                                               |   not known until the check                                                  |
// | refused for another reason                    | Unsaved with that reason, on the version compared; a newer change makes it a |
// |                                               |   conflict again                                                             |
// | added again to a full floor                   | the new item is Unsaved with that reason, and is sent when room is made      |
// | no answer, no connection, an ended session    | as for every save; the state stays                                           |
// | another account may be signed in              | the panel is not shown; the state stays                                      |
// | the panel closed, or never opened             | the state stays; choices not applied are forgotten                           |
// | a reload                                      | the browser asks; then what is saved                                         |
// | the page fails                                | while it shows a choice's result, or before: nothing more is sent, the item  |
// |                                               |   is listed as Unsaved with Copy, and there is no comparison (E05-REQ-06)    |
import { planPointToLatLng } from '../alignment.js';
import { who } from './colleagueLines.js';
import { ITEM_KINDS } from './itemKinds.js';
import { sameValue } from './sameValue.js';
import { valueWords } from './unsavedText.js';

const capitalized = called => called.charAt(0).toUpperCase() + called.slice(1);

/** The values of the kind `item` among `sides`, in the order the kind lists them, those that belong together as one. */
function groups(item, sides) {
  const { fields, together = [], unlisted = [] } = ITEM_KINDS[item];
  // Also a value that the kind does not list, under its own name: none may be left out.
  const names = new Set([...Object.keys(fields), ...sides.flatMap(Object.keys)]);
  const found = new Map();
  for (const name of names) {
    if (unlisted.includes(name) || !sides.some(values => values[name] !== undefined)) continue;
    const group = together.find(each => each.names.includes(name));
    const called = group?.called ?? fields[name]?.called ?? name;
    const key = group?.names[0] ?? name;
    if (!found.has(key)) found.set(key, { key, called: capitalized(called), names: group?.names ?? [name], isPosition: Boolean(group?.isPosition), isGroup: Boolean(group) });
  }
  return [...found.values()];
}

/** What follows a number of each kind where the properties show one. A drawing's width, height and rotation are said by their lines. */
const UNITS = {
  device: { height: ' m', range: ' m', targetHeight: ' m', tilt: '\u00b0', bearing: '\u00b0', fov: '\u00b0', lens: ' mm', sensorWidth: ' mm', poeWatts: ' W', poeBudgetWatts: ' W', poePerPortWatts: ' W', bitrateMbps: ' Mbps', recordingPercent: '%' },
  obstruction: { height: ' m' },
  route: { slackPercent: '%' },
  zone: { targetPercent: '%' },
  analysis: { targetHeight: ' m' },
  capacity: { retentionDays: ' days' },
};

/**
 * One row for each value to show, `{ key, called, names, whose }`, from what `comparing` of saveQueue.js answers. `whose`:
 * 'own', the person changed it and the saved one is as it was; 'both', each changed it; 'unknown', the person changed it
 * and it is not known whether another did, as what it was made on is not known (`base` is null, or lacks its name), or the saved value is one that the person
 * sent and may be their own save; 'other', only someone else changed it. A value that `own` names is the person's, as one
 * that a kept edit set, also where it is as the version had it. A row that is the same on both sides is left out.
 * For a deleted item every value of the person's, as 'own'.
 */
export function compare(item, { base, mine, saved, sent = [], own = [] }) {
  if (saved && saved.values === null) return groups(item, [mine]).map(group => ({ ...group, whose: 'own' }));
  if (!saved) return [];
  const theirs = saved.values;
  const sides = [mine, theirs];
  return groups(item, sides).flatMap(group => {
    const { names } = group;
    const differs = (one, other) => names.some(name => !sameValue(one[name], other[name]));
    if (!differs(mine, theirs)) return [];
    if (!base || names.some(name => !Object.hasOwn(base, name) && sides.some(values => values[name] !== undefined))) return [{ ...group, whose: 'unknown' }];
    // Changed by the person also where it was sent, may have been saved, and was set back since.
    const sentHere = sent.filter(values => names.some(name => Object.hasOwn(values, name) && !sameValue(values[name], base[name])));
    if (!differs(mine, base) && sentHere.length === 0 && !names.some(name => own.includes(name))) return [{ ...group, whose: 'other' }];
    if (!differs(theirs, base)) return [{ ...group, whose: 'own' }];
    const changed = names.filter(name => !sameValue(theirs[name], base[name]));
    const maybeOwn = sentHere.some(values => changed.every(name => Object.hasOwn(values, name) && sameValue(values[name], theirs[name])));
    return [{ ...group, whose: maybeOwn ? 'unknown' : 'both' }];
  });
}

const EARTH_METRES = 6371008.8;
const RADIANS = Math.PI / 180;
/** Places in metres east and north, near the latitude `at`: good for what is a building's size. */
const flat = (points, at) => points.map(({ lat, lng }) => ({ x: lng * RADIANS * EARTH_METRES * Math.cos(at * RADIANS), y: lat * RADIANS * EARTH_METRES }));
const ends = (points, isClosed) => points.map((from, at) => [from, points[at + 1] ?? (isClosed ? points[0] : from)]);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lengthOf = (points, isClosed) => ends(points, isClosed).reduce((sum, [a, b]) => sum + distance(a, b), 0);
const areaOf = points => Math.abs(ends(points, true).reduce((sum, [a, b]) => sum + (a.x - points[0].x) * (b.y - points[0].y) - (b.x - points[0].x) * (a.y - points[0].y), 0)) / 2;

function toSegment(point, [a, b]) {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const along = dx || dy ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy))) : 0;
  return distance(point, { x: a.x + along * dx, y: a.y + along * dy });
}
/** How far the line `one` gets from the line `other`, asked at places along it, not at its corners alone. */
const STEPS = 16;
function farthest(one, other, isClosed) {
  const segments = ends(other, isClosed);
  let most = 0;
  for (const [a, b] of ends(one, isClosed)) {
    for (let step = 0; step <= STEPS; step += 1) {
      const point = { x: a.x + (b.x - a.x) * step / STEPS, y: a.y + (b.y - a.y) * step / STEPS };
      most = Math.max(most, Math.min(...segments.map(segment => toSegment(point, segment))));
    }
  }
  return most;
}

/** A distance in words: never "0 m" for two places that differ. */
const metres = value => (value < 0.01 ? 'less than 0.01 m' : `${value.toFixed(value < 1 ? 2 : 1)} m`);
const counted = (count, one) => `${count} ${one}${count === 1 ? '' : 's'}`;

/**
 * The line that a value draws, `{ points, isClosed }`, or null where it draws none: the default analysis area, a route
 * with a device that is not on the page, or a value that is not of the shape the page saves.
 */
function shapeOf(item, group, values, place) {
  const valid = points => Array.isArray(points) && points.length > 0 && points.every(point => Number.isFinite(point?.lat) && Number.isFinite(point?.lng));
  const shape = (points, isClosed) => (valid(points) ? { points, isClosed } : null);
  if (item === 'obstruction' && group.key === 'points') return shape(values.points, values.type === 'obstacle');
  if (item === 'zone' && group.key === 'points') return shape(values.points, true);
  if (item === 'analysis' && group.key === 'area') return shape(values.area?.points, true);
  if (item === 'route' && group.isGroup) return shape([place(values.fromDeviceId), ...(values.via ?? []), place(values.toDeviceId)], false);
  if (item === 'placement' && group.isGroup) {
    try {
      return shape([[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => planPointToLatLng(values, { u, v })), true);
    } catch {
      return null;
    }
  }
  return null;
}

/** An outline said by its measures: nobody can compare a list of corners. */
function outlineWords({ points, isClosed }) {
  const at = flat(points, points[0].lat);
  return `${counted(points.length, 'point')}, ${metres(lengthOf(at, isClosed))} ${isClosed ? `around, ${areaOf(at).toFixed(1)} m\u00b2` : 'long'}`;
}

/** The lines of one side of a row, `{ label, text }`, `label` being null for a value that the row's name says. */
function lines(item, group, values, { device, place }) {
  const words = name => valueWords(item, name, values[name], device) + (typeof values[name] === 'number' ? UNITS[item]?.[name] ?? '' : '');
  const position = () => `${values.lat}, ${values.lng}`;
  const line = (label, text) => ({ label, text });
  if (group.isPosition) return [line(null, position())];
  if (item === 'route' && group.isGroup) {
    const via = values.via ?? [];
    const shape = shapeOf(item, group, values, place);
    const count = via.length ? counted(via.length, 'waypoint') : 'No waypoint, straight';
    return [
      line('First device', words('fromDeviceId')),
      line('Second device', words('toDeviceId')),
      line('Path', shape ? `${count}, ${metres(lengthOf(flat(shape.points, shape.points[0].lat), false))} long` : count),
    ];
  }
  if (item === 'placement' && group.isGroup) {
    return [
      line('File name', words('filename')),
      line('PDF page', words('sourcePdf')),
      line('Position', position()),
      line('Width', `${values.width} m`),
      line('Height', `${values.height} m`),
      line('Rotation', `${values.rotation}\u00b0`),
    ];
  }
  if (group.isGroup) return group.names.filter(name => values[name] !== undefined).map(name => line(capitalized(ITEM_KINDS[item].fields[name].called.replace(/^the /, '')), words(name)));
  const shape = shapeOf(item, group, values, place);
  if (shape) return [line(null, outlineWords(shape))];
  if (item === 'analysis' && group.key === 'area' && values.area === null) return [line(null, 'The default area')];
  return [line(null, words(group.key))];
}

const SKETCH = { width: 320, height: 180, edge: 8 };
/** Both lines at one scale, north up, as SVG paths. */
function sketchOf(shapes) {
  const at = shapes.saved.points[0].lat;
  const flats = Object.fromEntries(Object.entries(shapes).map(([side, { points, isClosed }]) => [side, { points: flat(points, at), isClosed }]));
  const all = Object.values(flats).flatMap(({ points }) => points);
  const [xs, ys] = [all.map(({ x }) => x), all.map(({ y }) => y)];
  const [left, top, wide, high] = [Math.min(...xs), Math.max(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  const room = { x: SKETCH.width - 2 * SKETCH.edge, y: SKETCH.height - 2 * SKETCH.edge };
  const scale = Math.min(room.x / (wide || 1), room.y / (high || 1));
  const [dx, dy] = [SKETCH.edge + (room.x - wide * scale) / 2, SKETCH.edge + (room.y - high * scale) / 2];
  const path = ({ points, isClosed }) => `M${points.map(({ x, y }) => `${(dx + (x - left) * scale).toFixed(1)} ${(dy + (top - y) * scale).toFixed(1)}`).join('L')}${isClosed ? 'Z' : ''}`;
  return { viewBox: `0 0 ${SKETCH.width} ${SKETCH.height}`, saved: path(flats.saved), mine: path(flats.mine) };
}

/**
 * The comparison as the panel draws it: `{ state, own, other }`. `state` is 'waiting' while the saved version is not
 * known, 'gone' for a deleted item, else 'sides'. `own` are the rows of the values that the person changed, `other` those
 * that only someone else did, each `{ key, called, names, whose, saved, mine, apart, sketch }`: a side is a list of lines, or null
 * where it is not shown (a deleted item has no saved side, and what only another changed no side of the person's, whose
 * page has only what it was before). `device(id)` answers a device's label or null, `place(id)` where it is or null.
 */
export function comparison(item, data, { device = () => null, place = () => null } = {}) {
  const { saved, mine } = data;
  const state = saved === null ? 'waiting' : saved.values === null ? 'gone' : 'sides';
  const ask = { device, place };
  const rows = compare(item, data).map(row => {
    const { key, called, names, whose } = row;
    if (state === 'gone') return { key, called, names, whose, saved: null, mine: lines(item, row, mine, ask), apart: null, sketch: null };
    const view = { key, called, names, whose, saved: lines(item, row, saved.values, ask), mine: whose === 'other' ? null : lines(item, row, mine, ask), apart: null, sketch: null };
    if (whose === 'other') return view;
    if (row.isPosition) {
      const [a, b] = flat([mine, saved.values], mine.lat);
      return { ...view, apart: `${capitalized(metres(distance(a, b)))} from the saved position.` };
    }
    const shapes = { saved: shapeOf(item, row, saved.values, place), mine: shapeOf(item, row, mine, place) };
    // A drawing with another file and the same place has nothing to draw apart.
    if (!shapes.saved || !shapes.mine || sameValue(shapes.saved, shapes.mine)) return view;
    const at = shapes.saved.points[0].lat;
    const [a, b] = [flat(shapes.saved.points, at), flat(shapes.mine.points, at)];
    const apart = Math.max(farthest(a, b, shapes.saved.isClosed), farthest(b, a, shapes.mine.isClosed));
    return { ...view, apart: `${apart < 0.01 ? 'Less than 0.01 m' : `Up to ${metres(apart)}`} apart from the saved one.`, sketch: sketchOf(shapes) };
  });
  return { state, own: rows.filter(row => row.whose !== 'other'), other: rows.filter(row => row.whose === 'other') };
}

/** Who changed or deleted the item and when, as far as the server has told this page. `by` is undefined where no check did. */
export function whoLine({ saved, by, at }, me, timeText) {
  const isGone = saved?.values === null;
  if (by === undefined) return isGone ? 'This was deleted since your edit.' : 'This was changed since your edit.';
  const name = by ? who(by, me) : 'someone else';
  return `${isGone ? 'Deleted' : 'Last changed'} by ${name}, ${timeText(at)}.`;
}

/** What is said of a change that came while the panel is open, or nothing. */
export function newsOf(before, now, me, timeText) {
  const was = before.saved, is = now.saved;
  if (!was) return is ? ['The saved version is loaded.', whoLine(now, me, timeText)].join(' ') : '';
  // Waiting again says it on the panel.
  if (!is) return 'The saved version is being loaded.';
  const isGone = is.values === null;
  if (isGone ? was.values !== null : is.version !== was.version) {
    const name = now.by === undefined ? null : now.by ? who(now.by, me) : 'someone else';
    const what = isGone ? 'deleted this' : 'changed this again';
    return name ? capitalized(`${name}${name.includes(', ') ? ',' : ''} ${what}.`) : `This was ${isGone ? 'deleted' : 'changed again'}.`;
  }
  return JSON.stringify(before.mine) === JSON.stringify(now.mine) ? '' : 'Your values have changed.';
}

/**
 * Whether what the queue has of an item now, `now` as `comparing` answers it, is what the panel showed, `shown`: the saved
 * version with its values, and the person's own values (E05-REQ-26). A deletion has no version, and an identifier is never
 * used again, so an item is deleted once: a deletion shown is the deletion there is, whoever it is said of by then.
 */
export function isAsShown(shown, now) {
  const [was, is] = [shown.saved, now.saved];
  if (!was || !is || shown.isDeletedHere !== now.isDeletedHere || !sameValue(shown.mine, now.mine)) return false;
  if (is.values === null) return was.values === null;
  return was.values !== null && was.version === is.version && sameValue(was.values, is.values);
}

/**
 * What is chosen in the comparison (E05-REQ-21, 22, 27), after what is chosen now, `before`, and what is shown now, `view`
 * of `data`: for each value that the person changed, by its row's key, `{ names, saved, mine, side, again }`, the two
 * values the choice is between, `side` 'saved', 'mine' or null, and `again` when it was taken back as one of them changed,
 * also while its row was not shown, as both sides were the same. The person's own is chosen beforehand where the saved one
 * is as it was. With `mayChoose` false, and for a deleted item, there is no choice, and nothing of the earlier ones is
 * kept.
 */
export function heldChoices(before, data, view, mayChoose) {
  if (!mayChoose || view.state === 'gone') return {};
  // While the saved version is not known, what was chosen waits for it.
  if (view.state === 'waiting') return before;
  const between = names => [data.saved.values, data.mine].map(values => Object.fromEntries(names.map(name => [name, values[name] ?? null])));
  // Also of a row that is not shown now: a value that came to be the same on both sides, and may come to differ again.
  const held = Object.fromEntries(Object.entries(before).map(([key, was]) => {
    const [saved, mine] = between(was.names);
    return [key, sameValue(was.saved, saved) && sameValue(was.mine, mine) ? was : { names: was.names, saved, mine, side: null, again: true }];
  }));
  for (const { key, names, whose } of view.own) {
    if (held[key]) continue;
    const [saved, mine] = between(names);
    held[key] = { names, saved, mine, side: whose === 'own' ? 'mine' : null, again: false };
  }
  return held;
}
