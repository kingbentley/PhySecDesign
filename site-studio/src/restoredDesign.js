// What restoring a named revision puts on the page without a server (version 6 story 2.6, part 4; E06-REQ-60): the
// revision's design, but no building or floor is deleted and none renamed. No React and no DOM.
import { nextDeviceLabel } from './deviceLabel.js';
import { DEVICE_TYPES } from './catalog.js';

/** `list` of the revision with the names that are there now, and after it what is there now and not in the revision. */
const joined = (now, then, kept = one => one) => {
  const names = new Map(now.map(one => [one.id, one.name]));
  const ids = new Set(then.map(one => one.id));
  return [...then.map(one => (names.has(one.id) ? { ...one, name: names.get(one.id) } : one)), ...now.filter(one => !ids.has(one.id)).map(kept)];
};

/**
 * `{ design, isRenumbered }` for the present project `now` and the design `then` of a revision. A floor that the revision
 * does not have stays as it is. Without a server a device is identified by its number, which may have been given again
 * on such a floor after the revision's device of that number was removed: the one on that floor takes the next free
 * number, with its cable routes and survey notes, and `isRenumbered` says so.
 */
export function restoredDesign(now, then) {
  const taken = then.floors.flatMap(floor => floor.devices);
  const used = new Set(taken.map(device => device.id));
  const every = [...taken, ...now.floors.flatMap(floor => floor.devices)];
  let isRenumbered = false;
  function apart(floor) {
    const numbers = new Map();
    const devices = floor.devices.map(device => {
      if (!used.has(device.id)) return device;
      const id = nextDeviceLabel(every, device.type, DEVICE_TYPES[device.type].prefix);
      const next = { ...device, id };
      every.push(next);
      numbers.set(device.id, id);
      return next;
    });
    if (!numbers.size) return floor;
    isRenumbered = true;
    const to = id => numbers.get(id) ?? id;
    return {
      ...floor, devices,
      routes: (floor.routes ?? []).map(route => ({ ...route, fromDeviceId: to(route.fromDeviceId), toDeviceId: to(route.toDeviceId) })),
      surveyNotes: (floor.surveyNotes ?? []).map(note => (note.anchor.kind === 'device' ? { ...note, anchor: { ...note.anchor, deviceId: to(note.anchor.deviceId) } } : note)),
    };
  }
  const floors = joined(now.floors, then.floors, apart);
  return { design: { ...then, buildings: joined(now.buildings, then.buildings), floors }, isRenumbered };
}
