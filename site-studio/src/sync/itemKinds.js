// How the workspace holds each kind of item that the project's store saves (story 2.2; shared/savedItems.ts and
// shared/projectItems.ts), one entry for each kind. No part changes a value: what another person or an agent saved is shown as it is, and a name with spaces
// around it, say, is not taken for an edit.
//
// - `list` is where a floor keeps them, `shown` makes the page's object of what the server answers, and `values` reads
//   the values to save back from it. A kind that a floor keeps in no list of its own has `read(floor)` and
//   `write(floor, objects)` in place of `list`.
// - `names(values)`, for a kind whose values name other items: their identifiers, of all the values or of the changed
//   ones; they are devices, or of the kind `namesKind`. An edit that names an item whose addition is not saved waits for it
//   (saveQueue.js). `withDevicesOf(object, values)`
//   is the object naming the devices that `values` names; with `gone`, one that was removed, only what named it changes.
// - `namedByFloor`, for a kind with one item on a floor, under the floor's identifier: two pages may then add it.
//   `namedByProject`, for one with one item in the project, under the project's identifier and on no floor: its `read`
//   and `write` take the project.
// - What the list of unsaved items (SaveStatus.jsx, unsavedList.js) shows and does: `about` answers the object's kind and name, `select`
//   what the workspace selects to show where it is edited, and `at` its place on the map.
// - Why the store refused a value (unsavedReasons.js): `fields` has each value's name and, in `wrong(value, values)`, the
//   rule it breaks, or undefined when that cannot be told; `limit` how many there may be, on each floor or in the project
//   (`per`), and what they are called. `refusals` has the line for a code whose line is the kind's own.
// - `isName`, for a building's name and a floor's (version 6 story 2.3): the item is edited in the list of buildings and
//   floors. It is no list of a floor's: `namesIn` answers them. `place(row, building)` is what the list of unsaved items
//   says of where it is, `building` being the name of the floor's building.
// - `isKept`: the page never deletes one, and one that the store has nothing of goes with no trace.
// - `isRemovable`: the page may offer to remove one that the store has nothing of.
// - `isDeletable`: the route lets anyone delete one, so another may have, and it can be added again (E05-REQ-30).
// - `brings(change)`: an addition makes this item too, which has no addition of its own.
// - `together`, for values that are only right together (version 6 story 2.5, E05-REQ-15): each group `{ names, called }`
//   is one value to a comparison, taken whole from one side. `isPosition` marks a latitude and longitude, which the text
//   of an unsaved edit writes as one value too (unsavedText.js).
import { CAMERA_VALUES, CAPACITY_LIMITS, DEVICE_PREFIXES, DEVICE_TEXT_MAX, DEVICES_CALLED, DEVICES_PER_FLOOR, capacityValues, deviceLimits } from '../../shared/deviceRules.ts';
import { BUILDINGS_MAX, FLOORS_MAX } from '../../shared/projectLimits.ts';
import { DEVICE_TYPES } from '../catalog.js';
import { normalizeDeviceCapacity } from '../capacity.js';
import { isSameFile } from '../drawing.js';
import { isLoaded } from '../floorLoaded.js';
import { sameValue } from './sameValue.js';
import { preserveDeviceSurveys } from '../survey.js';
import { bareLabel, deviceLabel, nextDeviceLabel } from '../deviceLabel.js';
import { createBlankPlan } from '../projectModel.js';
import {
  COMMON_TARGET_HEIGHT, LATITUDE_LIMIT, LONGITUDE_LIMIT, PLACEMENTS_CALLED, PLAN_ROTATION, PLAN_SIZE, PLAN_TEXT_MAX, NOTES_CALLED, NOTES_PER_FLOOR, NOTE_TEXT_MAX, NOTE_TITLE_MAX, OBSTRUCTIONS_CALLED, OBSTRUCTIONS_PER_FLOOR,
  OBSTRUCTION_HEIGHT, OBSTRUCTION_NAME_MAX, ROUTES_CALLED, ROUTES_PER_FLOOR, ROUTE_NAME_MAX, ROUTE_WAYPOINTS_MAX, SLACK_PERCENT, ZONES_CALLED, ZONES_PER_FLOOR,
  ZONE_NAME_MAX, ZONE_PERCENT,
} from '../../shared/itemLimits.ts';
import { outlineProblem } from '../../shared/outline.ts';

/** The rule for a text of at most `max` characters, counted as the server counts them. */
const atMost = max => value => (typeof value === 'string' && [...value].length > max ? `use ${max} characters or fewer.` : undefined);
/** The rule for a number, with its name as a sentence has it. */
const between = (called, { min, max }) => value => (value >= min && value <= max ? undefined : `${called} must be from ${min} to ${max}.`);

/** The texts of a device that are saved with where they came from, and are one line but for the last two. */
const DEVICE_TEXTS = ['name', 'model', 'mounting', 'requirement', 'notes'];
/** What the list of unsaved items calls each value of a device. */
const DEVICE_CALLED = {
  type: 'its type', name: 'the name', lat: 'the position', lng: 'the position', bearing: 'the bearing', height: 'the mounting height',
  fov: 'the field of view', range: 'the analysis distance', lens: 'the lens', catalogId: 'the catalog entry', model: 'the model',
  mounting: 'the mounting', requirement: 'the design intent', notes: 'the installation notes', status: 'the installation status',
  sensorWidth: 'the sensor width', aspectRatio: 'the aspect ratio', tilt: 'the tilt', targetHeight: 'the target height',
  imageWidth: 'the stream resolution', networked: 'whether it needs a switch port', poeWatts: 'the PoE allocation',
  bitrateMbps: 'the stream bitrate', recordingPercent: 'the recording time', copperPorts: 'the copper ports', poePorts: 'the PoE ports',
  poeBudgetWatts: 'the total PoE budget', poePerPortWatts: 'the max PoE per port',
};
/** The rule a value of a device breaks. A text is counted as the store counts it for a device (deviceRules.ts). */
const deviceField = ([name, called]) => [name, {
  called,
  wrong: (value, { type } = {}) => {
    if (Object.hasOwn(DEVICE_TEXT_MAX, name)) return value?.length > DEVICE_TEXT_MAX[name] ? `use ${DEVICE_TEXT_MAX[name]} characters or fewer.` : undefined;
    const limits = deviceLimits(type, name);
    return limits && !(value >= limits[0] && value <= limits[1]) ? `${called} must be from ${limits[0]} to ${limits[1]}.` : undefined;
  },
}];
/** What a camera needs of a switch is fixed: it has a port. */
const capacityShown = (type, values) => ({ ...(type === 'camera' ? { networked: true } : {}), ...Object.fromEntries(capacityValues(type).map(key => [key, values[key]])) });

/** The rule for a text as the store counts it for a kind of story 2.2: by its length. */
const noLonger = max => value => (value?.length > max ? `use ${max} characters or fewer.` : undefined);
const NOT_ON_FLOOR = 'it names a device that is not on this floor.';
/** The places of a path or an outline, as they are saved. */
const places = points => points.map(({ lat, lng }) => ({ lat, lng }));
/** The middle of an outline, to show it on the map. */
const middle = points => {
  const between = values => (Math.min(...values) + Math.max(...values)) / 2;
  return { lat: between(points.map(({ lat }) => lat)), lng: between(points.map(({ lng }) => lng)) };
};
const onFloor = (floor, id) => floor?.devices.find(device => device.id === id);

// A floor's analysis settings are two values of the floor's own, and one item. Its object is made of them, and is the
// same one as long as they are, so that another change of the floor is not taken for an edit of the settings.
const NO_AREA = {};
const settings = new WeakMap();
function settingsOf(id, area, targetHeight) {
  const by = area ?? NO_AREA;
  if (!settings.has(by)) settings.set(by, new Map());
  const made = settings.get(by);
  const key = `${id} ${targetHeight}`;
  if (!made.has(key)) made.set(key, { id, area: area ?? null, targetHeight });
  return made.get(key);
}

// A floor's drawing placement is the floor's plan without its image, and one item. Its object is made of the plan, and
// is the same one as long as the plan is. The image is in no value of it: the drawing is not saved yet (E01-REQ-37).
const PLAN_VALUES = ['lat', 'lng', 'width', 'height', 'rotation', 'opacity', 'visible', 'locked', 'name', 'filename'];
const PDF_VALUES = ['filename', 'pageNumber', 'pageCount', 'pageLabel', 'widthPoints', 'heightPoints', 'rasterWidth', 'rasterHeight'];
/** The values of `object` named by `keys` that it has, and nothing else of it. */
const picked = (object, keys) => Object.fromEntries(keys.filter(key => object[key] !== undefined).map(key => [key, object[key]]));
const placements = new WeakMap();
function placementOf(id, plan) {
  if (!placements.has(plan)) placements.set(plan, { id, ...picked(plan, PLAN_VALUES), ...(plan.sourcePdf ? { sourcePdf: plan.sourcePdf } : {}) });
  return placements.get(plan);
}

// The project's capacity settings are its retention, and one item. Its object is the same one as long as the project's
// `capacity` is.
const capacities = new WeakMap();
function capacityOf(id, capacity) {
  if (!capacities.has(capacity)) capacities.set(capacity, { id, retentionDays: capacity.retentionDays });
  return capacities.get(capacity);
}

// A building's name and a floor's. A floor's object on the page is made anew by every edit on it, so the object given
// here is one for each name, and another edit of the floor is not taken for one of its name.
const names = new Map();
function nameOf(id, name, buildingId) {
  const key = JSON.stringify([id, name, buildingId]);
  if (!names.has(key)) names.set(key, buildingId === undefined ? { id, name } : { id, name, buildingId });
  return names.get(key);
}
const NAME_FIELD = { name: { called: 'the name' } };
const FULL = `not saved: a project holds at most ${BUILDINGS_MAX} buildings and ${FLOORS_MAX} floors.`;

export const ITEM_KINDS = {
  building: {
    isName: true,
    isKept: true,
    isRemovable: true,
    // Its first floor, under the identifier that the queue has as the building's floor.
    brings: ({ floorId }) => ({ item: 'floor', id: floorId }),
    shown: ({ id, values }) => nameOf(id, values.name.value),
    values: ({ name }) => ({ name }),
    about: ({ name }) => ({ kind: 'Building', name }),
    place: ({ saved }) => [saved],
    fields: NAME_FIELD,
    refusals: { item_name_taken: 'not saved: another building already uses this name.', item_limit: FULL },
  },
  floor: {
    isName: true,
    isKept: true,
    isRemovable: true,
    shown: ({ id, values }) => nameOf(id, values.name.value, values.buildingId),
    values: ({ name, buildingId }) => ({ name, buildingId }),
    // Saved, and no value that the list or a text names.
    unlisted: ['buildingId'],
    // A floor's addition waits for its building's.
    namesKind: 'building',
    names: ({ buildingId }) => (buildingId ? [buildingId] : []),
    about: ({ name }) => ({ kind: 'Floor', name }),
    place: ({ saved }, building) => [building, saved],
    fields: NAME_FIELD,
    refusals: {
      item_name_taken: 'not saved: another floor in this building already uses this name.',
      item_limit: FULL,
    },
  },
  placement: {
    namedByFloor: true,
    // An alignment sets them all for one file.
    together: [{ names: ['filename', 'sourcePdf', 'lat', 'lng', 'width', 'height', 'rotation'], called: 'the drawing\u2019s file and place' }],
    // A floor has none until a drawing is first imported: a blank plan names no file.
    read: floor => (floor.plan?.filename ? [placementOf(floor.id, floor.plan)] : []),
    // The image stays while the placement names its file: another file's placement, taken in from the store, is shown as
    // missing its drawing. A placement is never deleted, so with none the floor stays as it is.
    write: (floor, [now]) => {
      if (!now) return floor;
      const { sourcePdf: _, ...plan } = floor.plan;
      const { id, sourcePdf, ...values } = now;
      const next = { ...plan, ...values, ...(sourcePdf ? { sourcePdf } : {}) };
      if (next.url && !isSameFile(floor.plan, next)) next.url = '';
      placements.set(next, now);
      return { ...floor, plan: next };
    },
    shown: ({ id, values }) => {
      const { sourcePdf, ...own } = values;
      return {
        id, ...own, name: values.name.value, filename: values.filename.value,
        ...(sourcePdf ? { sourcePdf: { ...sourcePdf, filename: sourcePdf.filename.value, pageLabel: sourcePdf.pageLabel.value } } : {}),
      };
    },
    values: plan => ({ ...picked(plan, PLAN_VALUES), sourcePdf: plan.sourcePdf ? picked(plan.sourcePdf, PDF_VALUES) : null }),
    about: ({ name, filename }) => ({ kind: 'Drawing', name: name || filename }),
    select: () => ({ kind: 'plan' }),
    at: ({ lat, lng }) => ({ lat, lng }),
    fields: {
      lat: { called: 'the latitude', wrong: between('the latitude', { min: -LATITUDE_LIMIT, max: LATITUDE_LIMIT }) },
      lng: { called: 'the longitude', wrong: between('the longitude', { min: -LONGITUDE_LIMIT, max: LONGITUDE_LIMIT }) },
      width: { called: 'the width', wrong: between('the width', PLAN_SIZE) },
      height: { called: 'the height', wrong: between('the height', PLAN_SIZE) },
      rotation: { called: 'the rotation', wrong: between('the rotation', PLAN_ROTATION) },
      opacity: { called: 'the opacity' },
      visible: { called: 'whether it is shown' },
      locked: { called: 'whether it is locked' },
      name: { called: 'the plan name', wrong: noLonger(PLAN_TEXT_MAX) },
      filename: { called: 'the file name', wrong: noLonger(PLAN_TEXT_MAX) },
      sourcePdf: { called: 'the PDF page' },
    },
    limit: { per: 'floor', max: 1, called: PLACEMENTS_CALLED },
  },
  device: {
    list: 'devices',
    isRemovable: true,
    together: [
      { names: ['lat', 'lng'], called: 'the position', isPosition: true },
      // A switch has no more PoE ports than copper ports: the page cannot read one that has (capacity.js).
      { names: ['copperPorts', 'poePorts'], called: 'the copper ports and PoE ports' },
      // The server refuses them if they do not fit.
      { names: ['lens', 'sensorWidth', 'fov'], called: 'the lens, sensor width and field of view' },
    ],
    // The label is the store's: it is shown, and is no value of the page's to save.
    shown: ({ id, values }) => {
      const own = Object.keys(values).filter(key => key !== 'label' && !DEVICE_TEXTS.includes(key) && !capacityValues(values.type).includes(key));
      return {
        id, label: values.label,
        ...Object.fromEntries(own.map(key => [key, values[key]])),
        ...Object.fromEntries(DEVICE_TEXTS.map(key => [key, values[key].value])),
        capacity: capacityShown(values.type, values),
      };
    },
    values: device => {
      const { type, name, lat, lng, bearing, height, fov, range, lens, catalogId = '', model = '', mounting = '', requirement = '', notes = '', status = 'proposed' } = device;
      const capacity = normalizeDeviceCapacity(device);
      return {
        type, name, lat, lng, bearing, height, fov, range, lens, catalogId, model, mounting, requirement, notes, status,
        ...(type === 'camera' ? Object.fromEntries(CAMERA_VALUES.map(key => [key, device[key]])) : {}),
        ...Object.fromEntries(capacityValues(type).map(key => [key, capacity[key]])),
      };
    },
    // A screen reader's line stays on the page while numbers move: it names a device whose number is a guess by its kind.
    about: device => {
      const kind = DEVICE_TYPES[device.type]?.singular ?? 'Device';
      return { kind, name: deviceLabel(device) ?? '', ...(device.provisional ? { spoken: kind } : {}) };
    },
    select: id => ({ kind: 'device', id }),
    at: ({ lat, lng }) => ({ lat, lng }),
    fields: Object.fromEntries(Object.entries(DEVICE_CALLED).map(deviceField)),
    limit: { per: 'floor', max: DEVICES_PER_FLOOR, called: DEVICES_CALLED },
  },
  obstruction: {
    list: 'barriers',
    isDeletable: true,
    shown: ({ id, values }) => ({
      id, name: values.name.value, kind: values.type, points: values.points, height: values.height, enabled: values.blocksViews,
    }),
    values: ({ name, kind, points, height, enabled }) => ({
      type: kind, name, points: points.map(({ lat, lng }) => ({ lat, lng })), height, blocksViews: enabled !== false,
    }),
    about: ({ kind, name }) => ({ kind: kind === 'wall' ? 'Wall' : 'Solid obstruction', name }),
    select: id => ({ kind: 'barrier', id }),
    at: ({ points }) => middle(points),
    fields: {
      name: { called: 'the name', wrong: atMost(OBSTRUCTION_NAME_MAX) },
      height: { called: 'the height', wrong: between('the height', OBSTRUCTION_HEIGHT) },
      // A wall is a line and may cross itself.
      points: { called: 'the outline', wrong: (points, { type } = {}) => (type === 'obstacle' && outlineProblem(points) === 'crossing' ? 'this outline crosses itself.' : undefined) },
      blocksViews: { called: 'whether it blocks views' },
      type: { called: 'its type' },
    },
    limit: { per: 'floor', max: OBSTRUCTIONS_PER_FLOOR, called: OBSTRUCTIONS_CALLED },
  },
  route: {
    list: 'routes',
    isDeletable: true,
    together: [{ names: ['fromDeviceId', 'toDeviceId', 'via'], called: 'the devices and the path' }],
    shown: ({ id, values }) => ({ id, ...values, name: values.name.value }),
    values: ({ name = '', fromDeviceId, toDeviceId, via = [], cableType, slackPercent }) => ({ name, fromDeviceId, toDeviceId, via: places(via), cableType, slackPercent }),
    about: ({ name }) => ({ kind: 'Cable route', name }),
    select: id => ({ kind: 'route', id }),
    at: ({ fromDeviceId }, floor) => onFloor(floor, fromDeviceId),
    names: ({ fromDeviceId, toDeviceId }) => [fromDeviceId, toDeviceId].filter(Boolean),
    // Of a removed device only the end that named it goes back: an edit of the other stays, unless the two would then be one.
    withDevicesOf: (route, { fromDeviceId, toDeviceId }, gone) => {
      const from = gone && route.fromDeviceId !== gone ? route.fromDeviceId : fromDeviceId;
      const to = gone && route.toDeviceId !== gone ? route.toDeviceId : toDeviceId;
      return { ...route, ...(from === to ? { fromDeviceId, toDeviceId } : { fromDeviceId: from, toDeviceId: to }) };
    },
    fields: {
      name: { called: 'the name', wrong: noLonger(ROUTE_NAME_MAX) },
      fromDeviceId: { called: 'the first device', wrong: () => NOT_ON_FLOOR },
      toDeviceId: { called: 'the second device', wrong: (value, { fromDeviceId } = {}) => (value === fromDeviceId ? 'it joins a device to itself.' : NOT_ON_FLOOR) },
      via: { called: 'the path', wrong: via => (via?.length > ROUTE_WAYPOINTS_MAX ? `use ${ROUTE_WAYPOINTS_MAX} waypoints or fewer.` : undefined) },
      cableType: { called: 'the cable type' },
      slackPercent: { called: 'the slack', wrong: between('the slack', SLACK_PERCENT) },
    },
    limit: { per: 'floor', max: ROUTES_PER_FLOOR, called: ROUTES_CALLED },
  },
  zone: {
    list: 'zones',
    isDeletable: true,
    shown: ({ id, values }) => ({ id, ...values, name: values.name.value }),
    values: ({ name, type, targetLevel, targetPercent, points }) => ({ name, type, targetLevel, targetPercent, points: places(points) }),
    about: ({ name }) => ({ kind: 'Security zone', name }),
    select: id => ({ kind: 'zone', id }),
    at: ({ points }) => middle(points),
    fields: {
      name: { called: 'the name', wrong: noLonger(ZONE_NAME_MAX) },
      type: { called: 'the zone type' },
      targetLevel: { called: 'the DORI target' },
      targetPercent: { called: 'the required coverage', wrong: between('the required coverage', ZONE_PERCENT) },
      points: { called: 'the outline', wrong: points => (outlineProblem(points) === 'crossing' ? 'this outline crosses itself.' : undefined) },
    },
    limit: { per: 'floor', max: ZONES_PER_FLOOR, called: ZONES_CALLED },
  },
  note: {
    list: 'surveyNotes',
    isRemovable: true,
    // A shared project's note has no photo (E01-REQ-45).
    shown: ({ id, values }) => ({
      id, title: values.title.value, notes: values.notes.value, anchor: values.anchor,
      measurements: values.measurements.map(row => ({ ...row, label: row.label.value })), photos: [],
    }),
    values: ({ title, notes, anchor, measurements }) => ({
      title, notes, anchor: anchor.kind === 'device' ? { kind: 'device', deviceId: anchor.deviceId } : { kind: 'point', lat: anchor.lat, lng: anchor.lng },
      measurements: measurements.map(({ label, value, unit }) => ({ label, value, unit })),
    }),
    about: ({ title }) => ({ kind: 'Survey note', name: title }),
    select: id => ({ kind: 'survey', id }),
    at: ({ anchor }, floor) => (anchor.kind === 'point' ? anchor : onFloor(floor, anchor.deviceId)),
    names: ({ anchor }) => (anchor?.kind === 'device' ? [anchor.deviceId] : []),
    withDevicesOf: (note, { anchor }) => ({ ...note, anchor }),
    fields: {
      title: { called: 'the title', wrong: noLonger(NOTE_TITLE_MAX) },
      notes: { called: 'the installation notes', wrong: noLonger(NOTE_TEXT_MAX) },
      measurements: { called: 'the measurements' },
      anchor: { called: 'the place of the note', wrong: (anchor) => (anchor?.kind === 'device' ? NOT_ON_FLOOR : undefined) },
    },
    limit: { per: 'floor', max: NOTES_PER_FLOOR, called: NOTES_CALLED },
  },
  analysis: {
    namedByFloor: true,
    // A floor has no settings until they are first changed: neither value is on it then.
    read: floor => (floor.coverageArea === undefined && floor.coverageTargetHeight === undefined ? []
      : [settingsOf(floor.id, floor.coverageArea, floor.coverageTargetHeight ?? 0)]),
    write: (floor, [now]) => {
      const { coverageArea, coverageTargetHeight, ...rest } = floor;
      return now ? { ...rest, coverageArea: now.area, coverageTargetHeight: now.targetHeight } : rest;
    },
    shown: ({ id, values }) => settingsOf(id, values.area, values.targetHeight),
    values: ({ area, targetHeight }) => ({ area: area ? { points: places(area.points) } : null, targetHeight }),
    about: () => ({ kind: 'Analysis settings', name: 'Analysis settings' }),
    select: () => ({ kind: 'coverage' }),
    at: ({ area }) => (area ? middle(area.points) : undefined),
    fields: {
      area: { called: 'the analysis area', wrong: area => (area && outlineProblem(area.points) === 'crossing' ? 'this outline crosses itself.' : undefined) },
      targetHeight: { called: 'the target height', wrong: between('the target height', COMMON_TARGET_HEIGHT) },
    },
    limit: { per: 'floor', max: 1, called: 'analysis settings' },
  },
  capacity: {
    namedByProject: true,
    // A project has no settings until they are first changed: `capacity` is not on it then.
    read: project => (project.capacity === undefined ? [] : [capacityOf(project.id, project.capacity)]),
    write: (project, [now]) => {
      const { capacity, ...rest } = project;
      if (!now) return rest;
      const next = { retentionDays: now.retentionDays };
      capacities.set(next, now);
      return { ...rest, capacity: next };
    },
    shown: ({ id, values }) => ({ id, retentionDays: values.retentionDays }),
    values: ({ retentionDays }) => ({ retentionDays }),
    about: () => ({ kind: 'Capacity settings', name: 'Capacity settings' }),
    // Edited in the Capacity window, not beside the map.
    select: () => ({ kind: 'capacity' }),
    at: () => undefined,
    fields: {
      retentionDays: { called: 'the retention', wrong: between('the retention', { min: CAPACITY_LIMITS.retentionDays[0], max: CAPACITY_LIMITS.retentionDays[1] }) },
    },
    limit: { per: 'project', max: 1, called: 'capacity settings' },
  },
};

/** Whether a kind has one item only, under the identifier of its floor or of the project: two pages may then add it. */
export const isOnlyOne = item => Boolean(ITEM_KINDS[item].namedByFloor || ITEM_KINDS[item].namedByProject);
/** The kinds that the whole project holds, or with `ofProject` false those that a floor holds. */
const kindsHeld = ofProject => Object.keys(ITEM_KINDS).filter(kind => !ITEM_KINDS[kind].isName && Boolean(ITEM_KINDS[kind].namedByProject) === ofProject);

/** The kinds of item that a floor holds. */
export const floorKinds = () => kindsHeld(false);

/** For what changes a floor's content: one that is not loaded has none, and is never given a part of it (INV-1). */
function asLoaded(floor) {
  if (!isLoaded(floor)) throw new Error('The floor is not loaded.');
  return floor;
}

/** What `owner`, the floor or for a kind named by it the project, has of the kind `item`. */
export const listOf = (owner, item) => ITEM_KINDS[item].read?.(owner) ?? owner[ITEM_KINDS[item].list] ?? [];
/** `owner` with `objects` in place of what it has of the kind. */
const withList = (owner, item, objects) => ITEM_KINDS[item].write?.(owner, objects) ?? { ...owner, [ITEM_KINDS[item].list]: objects };

/** `owner` with those of `items`, as the server answers them, that are of the kinds `kinds`, in the order given. */
const withKinds = (owner, kinds, items) => kinds.reduce(
  (made, kind) => withList(made, kind, items.filter(({ item }) => item === kind).map(ITEM_KINDS[kind].shown)), owner);

/** `project` with `items`, as the server answers them, each on its floor in the order given, or on the project itself. */
export function withItems(project, items) {
  const on = new Map(project.floors.map(({ id }) => [id, []]));
  for (const saved of items) on.get(saved.floorId)?.push(saved);
  const floors = project.floors.map(floor => (isLoaded(floor) ? withKinds(floor, kindsHeld(false), on.get(floor.id)) : floor));
  return withKinds({ ...project, floors }, kindsHeld(true), items);
}

/**
 * Every item of a saved kind in `project`, as `{ item, id, floorId, object }`, `object` being the page's own and `floorId`
 * null for one of the whole project.
 */
export function itemsIn(project) {
  const of = (owner, floorId, kinds) => kinds.flatMap(item => listOf(owner, item).map(object => ({ item, id: object.id, floorId, object })));
  return [...project.floors.flatMap(floor => of(floor, floor.id, kindsHeld(false))), ...of(project, null, kindsHeld(true))];
}

/**
 * The names of `project`'s buildings and floors, as `itemsIn` answers items. A building's `floorId` is its first floor's,
 * a floor's is its own.
 */
export function namesIn({ buildings = [], floors = [] }) {
  return [
    ...buildings.filter(({ name }) => name !== undefined).map(({ id, name }) => ({ item: 'building', id, floorId: floors.find(floor => floor.buildingId === id)?.id, object: nameOf(id, name) })),
    ...floors.filter(({ name }) => name !== undefined).map(({ id, name, buildingId }) => ({ item: 'floor', id, floorId: id, object: nameOf(id, name, buildingId) })),
  ];
}

/** Everything of `project` that the store saves, the names first: a building's addition goes before what is in it. */
export const everyItemIn = project => [...namesIn(project), ...itemsIn(project)];

/** The texts that the server answers with where they came from, by kind (shared/savedItems.ts), but for a device's. */
const TEXTS = { building: ['name'], floor: ['name'], obstruction: ['name'], route: ['name'], zone: ['name'], note: ['title', 'notes'], placement: ['name', 'filename'] };
const asText = value => ({ value });
const wrapped = (values, names) => Object.fromEntries(Object.entries(values).map(([name, value]) => [name, names.includes(name) ? asText(value) : value]));

/**
 * The page's object of an item from all its values, as `values` of its kind reads them: the way back, for a kept edit that
 * is put back (account/putBack.js). `before` is the page's object of it, where there is one, whose label and mark a device
 * keeps.
 */
export function objectOf(item, id, values, before) {
  const made = wrapped(values, item === 'device' ? DEVICE_TEXTS : TEXTS[item] ?? []);
  if (item === 'note') made.measurements = values.measurements.map(row => ({ ...row, label: asText(row.label) }));
  if (item === 'placement' && values.sourcePdf) made.sourcePdf = wrapped(values.sourcePdf, ['filename', 'pageLabel']);
  if (item === 'device') made.label = before?.label;
  const object = ITEM_KINDS[item].shown({ id, values: made });
  return before?.provisional ? { ...object, provisional: true } : object;
}

/**
 * `project` with `object` as the item `id` of the kind `item` on the floor `floorId`, or on the project itself: in its
 * place, or at the end. With `object` null the item goes.
 */
export function withItem(project, { item, id, floorId }, object) {
  const on = (owner) => {
    const list = listOf(owner, item);
    if (object === null) return withList(owner, item, list.filter(other => other.id !== id));
    return withList(owner, item, list.some(other => other.id === id) ? list.map(other => (other.id === id ? object : other)) : [...list, object]);
  };
  if (ITEM_KINDS[item].namedByProject) return on(project);
  return { ...project, floors: project.floors.map(floor => (floor.id === floorId ? on(asLoaded(floor)) : floor)) };
}

/**
 * `project` with `items`, as `itemsIn` answers them, back where they were: each before the first that is in its `after`, the
 * identifiers of those that come after it. One that is there already stays as it is.
 */
export function withPutBack(project, items) {
  return items.reduce((before, { item, id, floorId, after, object }) => ({
    ...before,
    floors: before.floors.map(floor => {
      if (floor.id !== floorId) return floor;
      const now = listOf(asLoaded(floor), item);
      if (now.some(other => other.id === id)) return floor;
      const next = now.findIndex(other => after.includes(other.id));
      return withList(floor, item, now.toSpliced(next < 0 ? now.length : next, 0, object));
    }),
  }), project);
}

/** Whether `now` has the values of `before`, both of the kind `item`: a device's label is none. */
const isAsBefore = (item, now, before) => now === before || sameValue(ITEM_KINDS[item].values(now), ITEM_KINDS[item].values(before));

/**
 * `project` with `items`, `{ item, id, floorId, object, before }`, each as the store holds it, `object`, in place of the
 * page's own, which had the values of `before`. One that the page has changed or removed since stays as it is. With no `before` it is added at the
 * end, unless the page has one under its identifier; with no `object` it is taken away (E04-REQ-16).
 */
export function withTakenIn(project, items) {
  return items.reduce((all, { item, id, floorId, object, before }) => {
    if (ITEM_KINDS[item].isName) return withNameTaken(all, item, id, object, before);
    const taken = owner => {
      if (object && owner !== all) asLoaded(owner);
      const list = listOf(owner, item);
      if (!before) return !object || list.some(now => now.id === id) ? owner : withList(owner, item, [...list, object]);
      // By the identifier of the object it takes the place of, which each kind's has, one of a floor or of the project too.
      const own = list.find(now => now.id === before.id && isAsBefore(item, now, before));
      return own ? withList(owner, item, list.flatMap(now => (now !== own ? [now] : object ? [object] : []))) : owner;
    };
    if (ITEM_KINDS[item].namedByProject) return taken(all);
    return { ...all, floors: all.floors.map(floor => (floor.id === floorId ? taken(floor) : floor)) };
  }, project);
}

/**
 * The same for the name of a building or a floor. With no `object` nothing goes: a building or a floor leaves a shared
 * project's page only as the queue says that it was deleted (saveQueue.js, `onPlaces`), with what is on it judged.
 */
function withNameTaken(project, item, id, object, before) {
  if (before && !object) return project;
  const list = `${item}s`;
  if (!before) {
    if (!object || project[list].some(one => one.id === id)) return project;
    // A floor comes with nothing on it: what is on it is told of after it.
    const added = item === 'building' ? { id, name: object.name }
      : { id, buildingId: object.buildingId, name: object.name, plan: createBlankPlan(), devices: [], routes: [], barriers: [] };
    return { ...project, [list]: [...project[list], added] };
  }
  const isBefore = one => one.id === id && nameOf(id, one.name, item === 'floor' ? one.buildingId : undefined) === before;
  return { ...project, [list]: project[list].map(one => (isBefore(one) ? { ...one, name: object.name } : one)) };
}

/**
 * `floor` without `device`, one of its devices, which only one that the store has nothing of may be (E01-REQ-36, 58).
 * `stored(item, id)` answers what the store holds of a route or a note, or may come to hold (saveQueue.js), or null. A
 * route or a note that was pointed at the device and has that goes back to the devices or the place it names there, so
 * that nothing saved is deleted; one that the store has nothing of goes with the device, a note staying as a pin at its
 * place.
 */
export function withoutDevice(floor, device, stored) {
  const back = (item, object) => {
    const values = stored(item, object.id);
    return values ? [ITEM_KINDS[item].withDevicesOf(object, values, device.id)] : null;
  };
  const onIt = (item, object) => ITEM_KINDS[item].names(object).includes(device.id);
  return {
    ...floor,
    devices: floor.devices.filter(other => other.id !== device.id),
    routes: (floor.routes ?? []).flatMap(route => (onIt('route', route) ? back('route', route) ?? [] : [route])),
    surveyNotes: (floor.surveyNotes ?? []).flatMap(note => (onIt('note', note) ? back('note', note) ?? preserveDeviceSurveys([note], device) : [note])),
  };
}

/**
 * `project` once the store has named the labels `given`, `{ id, type, label }` each: each of its devices among them has
 * its own, which is final, and a guess whose number one of `taken` (every label the store has named to this page) or
 * another device has gives way to the next (E01-REQ-59). So no two devices on the page ever have one label. A floor and
 * a device with nothing to change stay the objects they were.
 */
export function withNumbers(project, given, taken) {
  const final = new Map(given.map(({ id, label }) => [id, label]));
  let changed = false;
  const floors = project.floors.map(floor => {
    // The labels of a floor that is not loaded come with it.
    if (!isLoaded(floor)) return floor;
    let here = false;
    const devices = floor.devices.map(device => {
      const label = final.get(device.id);
      if (label === undefined || (label === device.label && !device.provisional)) return device;
      here = true;
      const { provisional, ...named } = device;
      return { ...named, label };
    });
    changed ||= here;
    return here ? { ...floor, devices } : floor;
  });
  const all = floors.filter(isLoaded).flatMap(floor => floor.devices);
  const used = new Set([...taken, ...all.filter(device => !device.provisional)].map(bareLabel));
  const renamed = new Map();
  for (const device of all) {
    if (!device.provisional) continue;
    let label = device.label;
    if (used.has(label)) {
      const others = [...taken, ...all.filter(other => other !== device).map(other => ({ type: other.type, label: renamed.get(other.id) ?? other.label }))];
      label = nextDeviceLabel(others, device.type, DEVICE_PREFIXES[device.type]);
      renamed.set(device.id, label);
    }
    used.add(label);
  }
  if (!renamed.size) return changed ? { ...project, floors } : project;
  return {
    ...project,
    floors: floors.map(floor => (isLoaded(floor) && floor.devices.some(device => renamed.has(device.id))
      ? { ...floor, devices: floor.devices.map(device => (renamed.has(device.id) ? { ...device, label: renamed.get(device.id) } : device)) }
      : floor)),
  };
}

/**
 * `project` with `device` added to the floor `floorId`, under a guess of its number (E01-REQ-59): worked out from the
 * devices that the project has as the change is made, so that two placed before the page is drawn again never have one
 * number, and from `taken`, every label the store has named to this page. A floor that is not loaded adds none: the guess
 * is of the devices that the page knows (version 6 story 2.6, E06-REQ-28).
 */
export function withPlaced(project, floorId, device, prefix, taken) {
  const label = nextDeviceLabel([...project.floors.filter(isLoaded).flatMap(floor => floor.devices), ...taken], device.type, prefix);
  return { ...project, floors: project.floors.map(floor => (floor.id === floorId ? { ...floor, devices: [...asLoaded(floor).devices, { ...device, label }] } : floor)) };
}

/** Keeps in `taken`, a Map, the label of each of `devices` that the store has named: one entry for each label. */
export function takeLabels(taken, devices) {
  for (const { type, label } of devices) taken.set(label, { type, label });
}

/** What the project has of the item that a row of the save state names, as `itemsIn` answers it, or undefined. */
export const itemOf = (project, { item, id }) => everyItemIn(project).find(found => found.item === item && found.id === id);
