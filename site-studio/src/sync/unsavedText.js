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

/** How a value that is not a plain text or number is written, by kind and name. `device(id)` is a device's label. */
const WORDS = {
  placement: {
    opacity: percent,
    visible: yesNo,
    locked: yesNo,
    sourcePdf: value => (value ? pdfPage(value) : 'none'),
  },
  device: {
    type: value => DEVICE_TYPES[value]?.singular ?? value,
    catalogId: value => (value ? catalogItem(value)?.name ?? 'an entry that this page does not know' : 'none'),
    status: value => STATUS[value] ?? value,
    aspectRatio: value => RATIOS.get(value) ?? String(value),
    networked: yesNo,
  },
  obstruction: {
    type: value => OBSTRUCTION_TYPES[value] ?? value,
    points: points => listOfLines(points.map(position)),
    blocksViews: yesNo,
  },
  route: {
    fromDeviceId: (id, device) => device(id) ?? NO_DEVICE,
    toDeviceId: (id, device) => device(id) ?? NO_DEVICE,
    via: points => listOfLines(points.map(position)),
    cableType: value => CABLE_TYPES[value]?.label ?? value,
  },
  zone: {
    type: value => ZONE_TYPES[value] ?? value,
    targetLevel: value => (value ? ZONE_DORI_LEVELS.find(({ id }) => id === value)?.label ?? value : 'No requirement'),
    points: points => listOfLines(points.map(position)),
  },
  note: {
    measurements: rows => listOfLines(rows.map(({ label, value, unit }) => `${label || '(no label)'}: ${value} ${unit}`)),
    anchor: (anchor, device) => (anchor.kind === 'device' ? `device ${device(anchor.deviceId) ?? NO_DEVICE}` : position(anchor)),
  },
  analysis: {
    area: area => (area ? listOfLines(area.points.map(position)) : 'the default area'),
  },
};

const capitalized = called => called[0].toUpperCase() + called.slice(1);

/** One line; for a text of several lines, or a value of several parts, lines of their own under the name. */
function line(called, value) {
  const name = `${capitalized(called)}:`;
  if (value?.lines) return name + value.lines.map(each => `\n  ${each}`).join('');
  const text = value === '' ? EMPTY : String(value);
  return name + (text.includes('\n') ? '\n' : ' ') + text;
}

/** What follows a number typed in the field that the list calls so: the drawing's opacity is typed in percent. */
const TYPED_UNITS = { placement: { Opacity: '%' } };

/** A device's latitude and longitude are one value by name, "the position": both are given when either is not saved. */
const PAIRS = { device: { lat: ['lat', 'lng'], lng: ['lat', 'lng'] } };

/** The lines of the values `values` of an item of the kind `item`, in the order the list names them. */
function valueLines(item, values, page, device) {
  // A building or a floor, saved by its form, has its name alone.
  const fields = ITEM_KINDS[item]?.fields ?? { name: { called: 'the name' } };
  const done = new Set();
  return Object.entries(fields).flatMap(([name, { called }]) => {
    if (done.has(name) || values[name] === undefined) return [];
    const pair = PAIRS[item]?.[name];
    if (pair) {
      for (const half of pair) done.add(half);
      return [line(called, position({ lat: values.lat ?? page.lat, lng: values.lng ?? page.lng }))];
    }
    const write = WORDS[item]?.[name];
    return [line(called, write ? write(values[name], device) : values[name])];
  });
}

/**
 * The text of one unsaved edit: `{ item, kind, name, place, reasons }` as the list has them; `values`, those not saved, and
 * `page`, all the page has, as `unsaved` of saveQueue.js answers them, with `isDeleted` and `deletionNotSaved`; and
 * `typed`, `{ field, text, isUnreadable }` for each text typed and not committed. `device(id)` answers the label of a device, or null.
 */
export function unsavedText({ item, kind, name, place, reasons = [], values = {}, page = values, isDeleted = false, deletionNotSaved = false, typed = [] }, device = () => null) {
  // An item without a name of its own is listed under its kind.
  const title = name === kind || name === `${kind} (deleted)` ? name : `${kind}: ${name}`;
  return [
    title,
    ...(place ? [place] : []),
    ...reasons,
    ...(deletionNotSaved ? [DELETION_NOT_SAVED] : []),
    ...(isDeleted ? [DELETED] : []),
    ...valueLines(item, values, page, device),
    ...typed.map(({ field, text, isUnreadable }) => line(field, isUnreadable ? UNREADABLE : text.trim() === '' ? '' : `“${text}${TYPED_UNITS[item]?.[field] ?? ''}”`)),
  ].join('\n');
}

/** The texts of several edits as one, in their order, an empty line between. */
export const allText = texts => texts.join('\n\n');
