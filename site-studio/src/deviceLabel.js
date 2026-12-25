// A device's label, such as "C-01", is what a person sees and searches (story 2.2, E01-REQ-34). Its identifier is what
// routes, notes and the selection name it by. With no server, and in a prototype file, the identifier is the label. In a
// shared project the identifier is random, no person is shown it, and the server gives the label. Until it has, the page
// shows a guess, `provisional`, which every place that shows the label marks (E01-REQ-59).
import { nextDeviceLabel as nextNumber } from '../shared/deviceRules.ts';

/** The label itself, with no mark: what is counted and what a file holds. */
export const bareLabel = device => device?.label ?? device?.id;

/** The label as it is shown: marked while it is not final. */
export const deviceLabel = device => (device?.provisional ? `${bareLabel(device)} · provisional` : bareLabel(device));

const RANDOM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The label of the device of `devices` that `id` names. One that is not there has none, unless its identifier was it. */
export function labelById(devices, id) {
  const device = devices.find(item => item.id === id);
  if (device) return deviceLabel(device);
  return RANDOM_ID.test(id) ? 'A removed device' : id;
}

/** The label of a new device of `type`, by the store's own rule among `devices` (shared/deviceRules.ts). */
export const nextDeviceLabel = (devices, type, prefix) => nextNumber(devices.map(device => ({ type: device.type, label: bareLabel(device) })), type, prefix);

/** Why no project file and no report can be made of `project` yet (E01-REQ-60), or ''. */
export function unfinishedNumber(project) {
  // What is given may be a file not yet checked, as buildDesignReport and the export are given it.
  const device = (project?.floors ?? []).flatMap(floor => floor?.devices ?? []).find(item => item?.provisional);
  return device ? `${deviceLabel(device)} has no final number yet. Export again once it is saved or removed.` : '';
}
