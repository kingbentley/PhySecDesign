// The rules of a device's values, and of the number in its label (story 2.2; AD-5), written once for the page and the
// server (standing rule 6): the prototype's own limits and its rules between values. No import here: the package with no
// server loads this through src/projectModel.js, without the server's rules. A device's place on the map has the limits
// of every place, which the change's schema holds (savedItems.ts).
//
// A value is saved as it was sent, or refused: never cut or adjusted.

/** What each type's labels begin with. The label "C-04" is the fourth camera's. */
export const DEVICE_PREFIXES = { camera: "C", reader: "R", light: "L", door: "D", sensor: "S", intercom: "I", switch: "SW", cabinet: "CAB" } as const;
export type DeviceType = keyof typeof DEVICE_PREFIXES;
export const DEVICE_TYPE_KEYS = Object.keys(DEVICE_PREFIXES) as [DeviceType, ...DeviceType[]];

/** The most devices on one floor, and what they are called when there are too many. */
export const DEVICES_PER_FLOOR = 5000;
export const DEVICES_CALLED = "devices";

/** The most characters of each text, counted as the prototype counts them (`String.length`), so that a file never cuts one. */
export const DEVICE_TEXT_MAX = { name: 240, catalogId: 96, model: 160, mounting: 160, requirement: 2000, notes: 4000 } as const;
/** The texts that keep their line breaks (E01-REQ-35). */
export const MULTILINE_TEXTS: readonly string[] = ["requirement", "notes"];

/** Every device's numbers, from the least to the most. */
export const DEVICE_LIMITS = { bearing: [0, 360], height: [0, 1000], fov: [1, 180], range: [0.1, 10000], lens: [0.1, 1000] } as const;
/** A camera's, which are narrower, and those that only a camera has. */
export const CAMERA_LIMITS = {
  ...DEVICE_LIMITS,
  height: [0.5, 30],
  fov: [1, 160],
  range: [1, 150],
  lens: [0.5, 100],
  sensorWidth: [1, 36],
  aspectRatio: [0.5, 4],
  tilt: [0, 90],
  targetHeight: [0, 10],
  imageWidth: [160, 16384],
} as const;
export const CAPACITY_LIMITS = {
  retentionDays: [1, 3650],
  bitrateMbps: [0, 200],
  recordingPercent: [0, 100],
  poeWatts: [0, 100],
  copperPorts: [0, 128],
  poePorts: [0, 128],
  poeBudgetWatts: [0, 5000],
  poePerPortWatts: [0, 100],
} as const;

/** The values every device has, besides its type. */
const COMMON_VALUES = ["name", "lat", "lng", "bearing", "height", "fov", "range", "lens", "catalogId", "model", "mounting", "requirement", "notes", "status"] as const;
/** The values only a camera has, beside what every device has. */
export const CAMERA_VALUES = ["sensorWidth", "aspectRatio", "tilt", "targetHeight", "imageWidth"] as const;

/** The values of what a device needs of a switch, or a switch has to give. */
export const capacityValues = (type: DeviceType): readonly string[] =>
  type === "camera" ? ["poeWatts", "bitrateMbps", "recordingPercent"] : type === "switch" ? ["copperPorts", "poePorts", "poeBudgetWatts", "poePerPortWatts"] : ["networked", "poeWatts"];

/** Every value a device of `type` has. */
export const deviceValueNames = (type: DeviceType): readonly string[] => [...COMMON_VALUES, ...(type === "camera" ? CAMERA_VALUES : []), ...capacityValues(type)];

/** The least and most of the number `name` on a device of `type`, or undefined for a value that is not a number. */
export function deviceLimits(type: DeviceType, name: string): readonly [number, number] | undefined {
  const limits: Record<string, readonly [number, number]> = { ...(type === "camera" ? CAMERA_LIMITS : DEVICE_LIMITS), ...CAPACITY_LIMITS };
  return Object.hasOwn(limits, name) ? limits[name] : undefined;
}

const WHOLE: readonly string[] = ["imageWidth", "copperPorts", "poePorts"];
const UNSEEN = /[\p{Cc}\p{Cs}]/u;
const UNSEEN_BUT_BREAKS = /(?![\n\r\t])[\p{Cc}\p{Cs}]/u;

type Values = Readonly<Record<string, unknown>>;

function isRight(type: DeviceType, name: string, value: unknown): boolean {
  if (Object.hasOwn(DEVICE_TEXT_MAX, name)) {
    const max = DEVICE_TEXT_MAX[name as keyof typeof DEVICE_TEXT_MAX];
    return typeof value === "string" && value.length <= max && !(MULTILINE_TEXTS.includes(name) ? UNSEEN_BUT_BREAKS : UNSEEN).test(value);
  }
  if (name === "status") return value === "proposed" || value === "existing";
  if (name === "networked") return typeof value === "boolean";
  if (name === "lat" || name === "lng") return typeof value === "number";
  const limits = deviceLimits(type, name);
  return limits !== undefined && typeof value === "number" && value >= limits[0] && value <= limits[1] && (!WHOLE.includes(name) || Number.isInteger(value));
}

/**
 * The value of a whole device that is wrong, or null: one its type does not have, one that is missing or out of its
 * limits, or one that does not fit another. `type` is one of `DEVICE_PREFIXES`, and a `label` is the store's own and is
 * not looked at.
 */
export function wrongDeviceValue(values: Values): string | null {
  const type = values.type as DeviceType;
  const names = deviceValueNames(type);
  const wrong = Object.keys(values).find((name) => name !== "type" && name !== "label" && !names.includes(name)) ?? names.find((name) => !isRight(type, name, values[name]));
  if (wrong !== undefined) return wrong;
  const { height, targetHeight, sensorWidth, lens, fov, copperPorts, poePorts } = values as Record<string, number>;
  if (type === "camera") {
    if (targetHeight! >= height!) return "targetHeight";
    if (Math.abs((2 * Math.atan(sensorWidth! / (2 * lens!)) * 180) / Math.PI - fov!) > 0.1) return "fov";
  }
  return type === "switch" && poePorts! > copperPorts! ? "poePorts" : null;
}

/**
 * The label of a new device of `type`, whose labels begin with `prefix`: one number above the highest among `devices`, the
 * project's, and higher still while any device of any type has that label (E01-REQ-33). The store gives it, and the page
 * guesses it by the same rule. A label gives a number only where it ends in a hyphen and digits that JavaScript counts
 * exactly: an identifier of a prototype file may be any text, such as "C-1e5" or "C-Infinity".
 */
export function nextDeviceLabel(devices: readonly { type: string; label: string }[], type: string, prefix: string): string {
  const numberOf = (label: string) => {
    const number = Number(/-(\d+)$/.exec(label)?.[1]);
    return Number.isSafeInteger(number) ? number : 0;
  };
  const taken = new Set(devices.map((device) => device.label));
  const label = (number: number) => `${prefix}-${String(number).padStart(2, "0")}`;
  let number = devices.reduce((most, device) => (device.type === type ? Math.max(most, numberOf(device.label)) : most), 0) + 1;
  // Above the last number that is counted exactly it goes on from 1, so that the search always ends.
  while (!Number.isSafeInteger(number) || taken.has(label(number))) number = Number.isSafeInteger(number) ? number + 1 : 1;
  return label(number);
}
