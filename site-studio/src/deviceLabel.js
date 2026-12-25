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

/**
 * The label of a new device of `type`: one number above the highest among `devices`, the project's, and higher still
 * while any device of any type has that label. A label gives a number only where it ends in a hyphen and digits that
 * JavaScript counts exactly: an identifier of a prototype file may be any text, such as "C-1e5" or "C-Infinity".
 */
export function nextDeviceLabel(devices, type, prefix) {
  const numberOf = label => {
    const number = Number(/-(\d+)$/.exec(label)?.[1]);
    return Number.isSafeInteger(number) ? number : 0;
  };
  const taken = new Set(devices.map(deviceLabel));
  const label = number => prefix + '-' + String(number).padStart(2, '0');
  let number = devices.filter(device => device.type === type)
    .reduce((most, device) => Math.max(most, numberOf(deviceLabel(device))), 0) + 1;
  // Above the last number that is counted exactly it goes on from 1, so that the search always ends.
  while (!Number.isSafeInteger(number) || taken.has(label(number))) number = Number.isSafeInteger(number) ? number + 1 : 1;
  return label(number);
}
