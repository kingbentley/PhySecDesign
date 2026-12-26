// How the workspace holds each kind of item that the project's store saves (story 2.2; shared/savedItems.ts), one entry
// for each kind. No part changes a value: what another person or an agent saved is shown as it is, and a name with spaces
// around it, say, is not taken for an edit.
//
// - `list` is where a floor keeps them, `shown` makes the page's object of what the server answers, and `values` reads
//   the values to save back from it.
// - What the list of unsaved items (SaveStatus.jsx, unsavedList.js) shows and does: `about` answers the object's kind and name, `select`
//   what the workspace selects to show where it is edited, and `at` its place on the map.
// - Why the store refused a value (unsavedReasons.js): `fields` has each value's name and, in `wrong(value, values)`, the
//   rule it breaks, or undefined when that cannot be told; `limit` how many there may be, on each floor or in the project
//   (`per`), and what they are called.
import { CAMERA_VALUES, DEVICE_PREFIXES, DEVICE_TEXT_MAX, DEVICES_CALLED, DEVICES_PER_FLOOR, capacityValues, deviceLimits } from '../../shared/deviceRules.ts';
import { DEVICE_TYPES } from '../catalog.js';
import { normalizeDeviceCapacity } from '../capacity.js';
import { bareLabel, deviceLabel, nextDeviceLabel } from '../deviceLabel.js';
import { OBSTRUCTIONS_CALLED, OBSTRUCTIONS_PER_FLOOR, OBSTRUCTION_HEIGHT, OBSTRUCTION_NAME_MAX } from '../../shared/itemLimits.ts';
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

export const ITEM_KINDS = {
  device: {
    list: 'devices',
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
    shown: ({ id, values }) => ({
      id, name: values.name.value, kind: values.type, points: values.points, height: values.height, enabled: values.blocksViews,
    }),
    values: ({ name, kind, points, height, enabled }) => ({
      type: kind, name, points: points.map(({ lat, lng }) => ({ lat, lng })), height, blocksViews: enabled !== false,
    }),
    about: ({ kind, name }) => ({ kind: kind === 'wall' ? 'Wall' : 'Solid obstruction', name }),
    select: id => ({ kind: 'barrier', id }),
    at: ({ points }) => {
      const middle = values => (Math.min(...values) + Math.max(...values)) / 2;
      return { lat: middle(points.map(({ lat }) => lat)), lng: middle(points.map(({ lng }) => lng)) };
    },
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
};

/** `project` with `items`, as the server answers them, each on its floor in the order given. */
export function withItems(project, items) {
  const on = new Map(project.floors.map(({ id }) => [id, []]));
  for (const saved of items) on.get(saved.floorId)?.push(saved);
  return {
    ...project,
    floors: project.floors.map(floor => {
      const lists = Object.entries(ITEM_KINDS).map(([kind, { list, shown }]) => [list, on.get(floor.id).filter(({ item }) => item === kind).map(shown)]);
      return { ...floor, ...Object.fromEntries(lists) };
    }),
  };
}

/** Every item of a saved kind in `project`, as `{ item, id, floorId, object }`, `object` being the page's own. */
export function itemsIn(project) {
  return project.floors.flatMap(floor => Object.entries(ITEM_KINDS).flatMap(([item, { list }]) =>
    (floor[list] ?? []).map(object => ({ item, id: object.id, floorId: floor.id, object }))));
}

/**
 * `project` with `items`, as `itemsIn` answers them, back where they were: each before the first that is in its `after`, the
 * identifiers of those that come after it. One that is there already stays as it is.
 */
export function withPutBack(project, items) {
  return items.reduce((before, { item, id, floorId, after, object }) => {
    const { list } = ITEM_KINDS[item];
    return {
      ...before,
      floors: before.floors.map(floor => {
        const now = floor[list] ?? [];
        if (floor.id !== floorId || now.some(other => other.id === id)) return floor;
        const next = now.findIndex(other => after.includes(other.id));
        return { ...floor, [list]: now.toSpliced(next < 0 ? now.length : next, 0, object) };
      }),
    };
  }, project);
}

/**
 * `project` with `items`, `{ item, id, floorId, object, before }`, each as the store holds it, `object`, in place of the
 * page's own, `before`. One that the page has changed or removed since stays as it is.
 */
export function withTakenIn(project, items) {
  return items.reduce((all, { item, floorId, object, before }) => {
    const { list } = ITEM_KINDS[item];
    return { ...all, floors: all.floors.map(floor => (floor.id === floorId ? { ...floor, [list]: (floor[list] ?? []).map(now => (now === before ? object : now)) } : floor)) };
  }, project);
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
  const all = floors.flatMap(floor => floor.devices);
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
    floors: floors.map(floor => (floor.devices.some(device => renamed.has(device.id))
      ? { ...floor, devices: floor.devices.map(device => (renamed.has(device.id) ? { ...device, label: renamed.get(device.id) } : device)) }
      : floor)),
  };
}

/**
 * `project` with `device` added to the floor `floorId`, under a guess of its number (E01-REQ-59): worked out from the
 * devices that the project has as the change is made, so that two placed before the page is drawn again never have one
 * number, and from `taken`, every label the store has named to this page.
 */
export function withPlaced(project, floorId, device, prefix, taken) {
  const label = nextDeviceLabel([...project.floors.flatMap(floor => floor.devices), ...taken], device.type, prefix);
  return { ...project, floors: project.floors.map(floor => (floor.id === floorId ? { ...floor, devices: [...floor.devices, { ...device, label }] } : floor)) };
}

/** Keeps in `taken`, a Map, the label of each of `devices` that the store has named: one entry for each label. */
export function takeLabels(taken, devices) {
  for (const { type, label } of devices) taken.set(label, { type, label });
}

/** What the project has of the item that a row of the save state names, as `itemsIn` answers it, or undefined. */
export const itemOf = (project, { item, id }) => itemsIn(project).find(found => found.item === item && found.id === id);
