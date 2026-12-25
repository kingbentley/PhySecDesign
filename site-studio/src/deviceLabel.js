// A device's label, such as "C-01", is what a person sees and searches (story 2.2, E01-REQ-34). Its identifier is what
// routes, notes and the selection name it by. With no server, and in a prototype file, the identifier is the label. In a
// shared project the identifier is random, and no person is shown it.
export const deviceLabel = device => device?.label ?? device?.id;

const RANDOM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The label of the device of `devices` that `id` names. One that is not there has none, unless its identifier was it. */
export function labelById(devices, id) {
  const device = devices.find(item => item.id === id);
  if (device) return deviceLabel(device);
  return RANDOM_ID.test(id) ? 'A removed device' : id;
}

/** The label of a new device of `type`: one number above the highest among `devices`, the project's. */
export function nextDeviceLabel(devices, type, prefix) {
  const highest = devices.filter(device => device.type === type)
    .reduce((most, device) => Math.max(most, Number(deviceLabel(device).split('-').pop()) || 0), 0);
  return prefix + '-' + String(highest + 1).padStart(2, '0');
}
