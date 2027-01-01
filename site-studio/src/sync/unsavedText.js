// The text of an unsaved edit, to be copied (version 6 story 2.3, story 3; E03-REQ-16): its kind, name, building and floor,
// its reasons and each value that the store does not have as the page has it, by the name the list of unsaved items uses,
// unrounded and uncut, with no identifier. Choices are in the words the page shows, and a device that another item names
// goes by its label. The list of the save status copies it, and so do the later parts of story 2.3.
import { CABLE_TYPES } from '../cables.js';
import { DEVICE_TYPES, catalogItem } from '../catalog.js';
import { ZONE_DORI_LEVELS, ZONE_TYPES } from '../securityZones.js';
import { ITEM_KINDS } from './itemKinds.js';

const DELETED = 'deleted';
const DELETION_NOT_SAVED = 'its deletion was not saved';
const EMPTY = 'left empty';
const UNREADABLE = 'not a number';
const NO_DEVICE = 'a device that is not on this page';

const yesNo = value => (value ? 'Yes' : 'No');
/** A position, latitude first. A number is written with every decimal it has. */
const position = ({ lat, lng }) => `${lat}, ${lng}`;
/** A value of several parts, one to a line: it says that it is, as a text of several lines is written as it is. */
const parts = lines => ({ lines });
/** One to a line, or what is said of an empty list. */
const listOfLines = lines => (lines.length ? parts(lines) : 'none');
/** A drawing's opacity as its slider has it, in percent, with no tail that the multiplying leaves. */
const percent = value => `${Number((value * 100).toPrecision(15))}%`;

const RATIOS = new Map([[16 / 9, '16:9'], [4 / 3, '4:3']]);
const OBSTRUCTION_TYPES = { wall: 'Wall', obstacle: 'Solid obstruction' };
const STATUS = { proposed: 'Proposed · include in materials', existing: 'Existing · retain on plan' };

/** A PDF page's values, with what the page calls them. */
function pdfPage({ filename, pageNumber, pageCount, pageLabel, widthPoints, heightPoints, rasterWidth, rasterHeight }) {
  return parts([
    `File name: ${filename}`,
    `Page: ${pageNumber} of ${pageCount}`,
    ...(pageLabel === undefined ? [] : [`Page label: ${pageLabel}`]),
    `Page size: ${widthPoints} × ${heightPoints} points`,
    `Image size: ${rasterWidth} × ${rasterHeight} pixels`,
  ]);
}

/** What `map` itself holds under `key`, which may be any text: an edit that was kept in the browser is only data. */
const own = (map, key) => (map && Object.hasOwn(map, key) ? map[key] : undefined);

/** How a value that is not a plain text or number is written, by kind and name. `device(id)` is a device's label. */
const WORDS = {
  placement: {
    opacity: percent,
    visible: yesNo,
    locked: yesNo,
    sourcePdf: value => (value ? pdfPage(value) : 'none'),
  },
  device: {
    type: value => own(DEVICE_TYPES, value)?.singular ?? value,
    catalogId: value => (value ? catalogItem(value)?.name ?? 'an entry that this page does not know' : 'none'),
    status: value => own(STATUS, value) ?? value,
    aspectRatio: value => RATIOS.get(value) ?? String(value),
    networked: yesNo,
  },
  obstruction: {
    type: value => own(OBSTRUCTION_TYPES, value) ?? value,
    points: points => listOfLines(points.map(position)),
    blocksViews: yesNo,
  },
  route: {
    fromDeviceId: (id, device, noDevice) => device(id) ?? noDevice,
    toDeviceId: (id, device, noDevice) => device(id) ?? noDevice,
    via: points => listOfLines(points.map(position)),
    cableType: value => own(CABLE_TYPES, value)?.label ?? value,
  },
  zone: {
    type: value => own(ZONE_TYPES, value) ?? value,
    targetLevel: value => (value ? ZONE_DORI_LEVELS.find(({ id }) => id === value)?.label ?? value : 'No requirement'),
    points: points => listOfLines(points.map(position)),
  },
  note: {
    measurements: rows => listOfLines(rows.map(({ label, value, unit }) => `${label || '(no label)'}: ${value} ${unit}`)),
    anchor: (anchor, device, noDevice) => (anchor.kind === 'device' ? `device ${device(anchor.deviceId) ?? noDevice}` : position(anchor)),
  },
  analysis: {
    area: area => (area ? listOfLines(area.points.map(position)) : 'the default area'),
  },
};

const capitalized = called => called.charAt(0).toUpperCase() + called.slice(1);

/** One line; for a text of several lines, or a value of several parts, lines of their own under the name. */
function line(called, value) {
  const name = `${capitalized(called)}:`;
  if (value?.lines) return name + value.lines.map(each => `\n  ${each}`).join('');
  const text = value === '' ? EMPTY : String(value);
  return name + (text.includes('\n') ? '\n' : ' ') + text;
}

/** What follows a number typed in the field that the list calls so: the drawing's opacity is typed in percent. */
export const TYPED_UNITS = { Opacity: '%' };

const isNumber = value => typeof value === 'number';
const isYesNo = value => typeof value === 'boolean';
const isString = value => typeof value === 'string';
const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
/** A value that is written as it is, or by a word for it. */
const isPlain = value => value === null || ['string', 'number', 'boolean'].includes(typeof value);
const isPosition = value => isObject(value) && isNumber(value.lat) && isNumber(value.lng);
const isPositions = value => Array.isArray(value) && value.every(isPosition);
const PDF_NUMBERS = ['pageNumber', 'pageCount', 'widthPoints', 'heightPoints', 'rasterWidth', 'rasterHeight'];

/**
 * What the page can write of a value of several parts, or of one that it writes by a number, by kind and name; any other is
 * to be plain. One of another shape, which only an edit kept in the browser can hold, is said as it is held. The shape is
 * asked, not the text that comes of it: a person may type any word.
 */
const SHAPES = {
  placement: {
    opacity: isNumber,
    visible: isYesNo,
    locked: isYesNo,
    sourcePdf: value => value === null || (isObject(value) && isString(value.filename) && (value.pageLabel === undefined || isString(value.pageLabel))
      && PDF_NUMBERS.every(name => isNumber(value[name]))),
  },
  device: { networked: isYesNo },
  obstruction: { points: isPositions, blocksViews: isYesNo },
  route: { via: isPositions },
  zone: { points: isPositions },
  note: {
    measurements: value => Array.isArray(value) && value.every(row => isObject(row) && isString(row.label) && isPlain(row.value) && isString(row.unit)),
    anchor: value => isObject(value) && (value.kind === 'device' ? isString(value.deviceId) : isPosition(value)),
  },
  analysis: { area: value => value === null || (isObject(value) && isPositions(value.points)) },
};

/** A value alone as a comparison shows it (conflict.js): in the words of the text of an unsaved edit, lines and all. */
export function valueWords(item, name, value, device, noDevice = NO_DEVICE) {
  if (value === undefined) return 'none';
  const write = own(WORDS[item], name);
  const fits = own(SHAPES[item], name) ?? isPlain;
  const said = fits(value) ? (write ? write(value, device, noDevice) : value) : JSON.stringify(value);
  if (said?.lines) return said.lines.join('\n');
  return said === '' ? EMPTY : String(said);
}

/** The line of a value; one that the page cannot write as it writes such a value, as it is held. */
function written(called, value, write, fits) {
  return line(called, fits(value) ? (write ? write(value) : value) : JSON.stringify(value));
}

/**
 * The lines of the values `values` of an item of the kind `item`, in the order the list names them. With `showsAll`, a value
 * that the kind does not have is said too, by its own name and as it is held.
 */
export function valueLines(item, values, page, device, { showsAll = false, noDevice = NO_DEVICE } = {}) {
  const { fields } = ITEM_KINDS[item];
  const done = new Set();
  const lines = Object.entries(fields).flatMap(([name, { called }]) => {
    if (done.has(name) || !Object.hasOwn(values, name) || values[name] === undefined) return [];
    // A latitude and longitude are one value by name, "the position": both are given when either is not saved.
    const pair = ITEM_KINDS[item].together?.find(group => group.isPosition && group.names.includes(name));
    if (pair) {
      for (const half of pair.names) done.add(half);
      const both = { lat: values.lat ?? page.lat, lng: values.lng ?? page.lng };
      return [written(called, both, position, isPosition)];
    }
    const write = own(WORDS[item], name);
    return [written(called, values[name], write && (value => write(value, device, noDevice)), own(SHAPES[item], name) ?? isPlain)];
  });
  if (!showsAll) return lines;
  // A value that the kind saves and does not list, such as the building that a floor is in, is none of the person's.
  const unknown = Object.keys(values).filter(name => !Object.hasOwn(fields, name) && !ITEM_KINDS[item].unlisted?.includes(name));
  return [...lines, ...unknown.map(name => `${name} (a value this page does not know): ${JSON.stringify(values[name])}`)];
}

/**
 * The text of one unsaved edit: `{ item, kind, name, place, reasons }` as the list has them; `values`, those not saved, and
 * `page`, all the page has, as `unsaved` of saveQueue.js answers them, with `isDeleted` and `deletionNotSaved`; and
 * `typed`, `{ field, text, isUnreadable }` for each text typed and not committed. `device(id)` answers the label of a device, or null.
 * `lines`, where given, are the lines of the values as `valueLines` made them (account/keptText.js).
 */
export function unsavedText({ item, kind, name, place, reasons = [], values = {}, page = values, isDeleted = false, deletionNotSaved = false, typed = [], lines = null }, device = () => null) {
  // An item without a name of its own is listed under its kind.
  const title = name === kind || name === `${kind} (deleted)` ? name : `${kind}: ${name}`;
  return [
    title,
    ...(place ? [place] : []),
    ...reasons,
    ...(deletionNotSaved ? [DELETION_NOT_SAVED] : []),
    ...(isDeleted ? [DELETED] : []),
    ...(lines ?? valueLines(item, values, page, device)),
    ...typed.map(({ field, text, isUnreadable }) => line(field, isUnreadable ? UNREADABLE : text.trim() === '' ? '' : `“${text}${own(TYPED_UNITS, field) ?? ''}”`)),
  ].join('\n');
}

/** The texts of several edits as one, in their order, an empty line between. */
export const allText = texts => texts.join('\n\n');
