import { z } from "zod";
import { CAPACITY_LIMITS, DEVICE_TYPE_KEYS, DEVICES_CALLED, DEVICES_PER_FLOOR, MULTILINE_TEXTS, wrongDeviceValue } from "./deviceRules";
import { enteredText } from "./enteredText";
import { CONTROL_CHARACTER, itemVersion, projectIdField } from "./fields";
import {
  CABLE_TYPE_KEYS,
  COMMON_TARGET_HEIGHT,
  LATITUDE_LIMIT,
  LONGITUDE_LIMIT,
  MEASUREMENT_LABEL_MAX,
  MEASUREMENT_UNIT_KEYS,
  MEASUREMENT_VALUE,
  MEASUREMENTS_MAX,
  NOTE_TEXT_MAX,
  NOTE_TITLE_MAX,
  NOTES_CALLED,
  NOTES_PER_FLOOR,
  OBSTRUCTION_HEIGHT,
  OBSTRUCTION_NAME_MAX,
  OBSTRUCTIONS_CALLED,
  OBSTRUCTIONS_PER_FLOOR,
  PDF_PAGE_LABEL_MAX,
  PDF_PAGES_MAX,
  PDF_POINTS,
  PDF_RASTER_MAX,
  PLACEMENTS_CALLED,
  PLAN_ROTATION,
  PLAN_SIZE,
  PLAN_TEXT_MAX,
  POINTS_MAX,
  ROUTE_NAME_MAX,
  ROUTE_WAYPOINTS_MAX,
  ROUTES_CALLED,
  ROUTES_PER_FLOOR,
  SLACK_PERCENT,
  ZONE_LEVEL_KEYS,
  ZONE_NAME_MAX,
  ZONE_PERCENT,
  ZONE_TYPE_KEYS,
  ZONES_CALLED,
  ZONES_PER_FLOOR,
} from "./itemLimits";
import { lineProblem, outlineProblem, type MapPoint } from "./outline";
import { characterCount } from "./setup";

// The kinds of item a project holds besides its buildings and floors (story 2.2; AD-5), for the page and the server
// (standing rule 6). An item is added with all its `values`, changed with the changed ones alone, and deleted, by the
// one change route (projectItems.ts), and all kinds are kept in one table (server/project-room/savedItems.ts).
//
// A value is saved as it was sent, or refused: never cut or adjusted.
//
// To add a kind: the rules of its values, its three changes and its saved form here, with its entry in `SAVED_KINDS`;
// the changes in `itemChange`; and how the page reads and writes it, in src/sync/itemKinds.js.

/** A text kept exactly as sent: at most `max` characters, none of them a control character or half of one. It may be empty. */
const keptText = (max: number) => z.string().refine((value) => characterCount(value) <= max && !CONTROL_CHARACTER.test(value));

const mapPoint = z
  .object({ lat: z.number().min(-LATITUDE_LIMIT).max(LATITUDE_LIMIT), lng: z.number().min(-LONGITUDE_LIMIT).max(LONGITUDE_LIMIT) })
  .strict();

/** A wall is a line, a solid obstruction a closed outline that does not repeat its first point. It stays what it was added as. */
const obstructionType = z.object({ type: z.enum(["wall", "obstacle"]) });
const obstructionShape = {
  name: keptText(OBSTRUCTION_NAME_MAX),
  points: z.array(mapPoint).min(2).max(POINTS_MAX),
  /** From the floor to the top, in metres. */
  height: z.number().min(OBSTRUCTION_HEIGHT.min).max(OBSTRUCTION_HEIGHT.max),
  /** Whether cameras cannot see through it. */
  blocksViews: z.boolean(),
};

/**
 * A device (story 2.2). Which values its type has, their limits and the rules between them are `wrongDeviceValue`'s
 * (deviceRules.ts), so that the page and the store check one set. A device stays the type it was added as.
 */
const optionalNumber = z.number().optional();
const deviceShape = {
  name: z.string(),
  ...mapPoint.shape,
  /** Where it points, in degrees from north. */
  bearing: z.number(),
  height: z.number(),
  fov: z.number(),
  range: z.number(),
  lens: z.number(),
  catalogId: z.string(),
  model: z.string(),
  mounting: z.string(),
  requirement: z.string(),
  notes: z.string(),
  status: z.enum(["proposed", "existing"]),
  // A camera's alone.
  sensorWidth: optionalNumber,
  aspectRatio: optionalNumber,
  tilt: optionalNumber,
  targetHeight: optionalNumber,
  imageWidth: optionalNumber,
  // What it needs of a switch (`networked`, `poeWatts`, a camera's recording), or what a switch has to give.
  networked: z.boolean().optional(),
  poeWatts: optionalNumber,
  bitrateMbps: optionalNumber,
  recordingPercent: optionalNumber,
  copperPorts: optionalNumber,
  poePorts: optionalNumber,
  poeBudgetWatts: optionalNumber,
  poePerPortWatts: optionalNumber,
};
const deviceType = z.enum(DEVICE_TYPE_KEYS);
/** A text of at most `max` characters, counted as the prototype counts them, with no control character. */
const shortText = (max: number) => z.string().refine((value) => value.length <= max && !CONTROL_CHARACTER.test(value));
/** The same, with something in it besides spaces. */
const namingText = (max: number) => shortText(max).refine((value) => value.trim() !== "");
const UNSEEN_BUT_BREAKS = /(?![\n\r\t])[\p{Cc}\p{Cs}]/u;

/** A cable route between two devices of its floor, which the store checks (E01-REQ-12). Its length is worked out. */
const routeShape = {
  name: shortText(ROUTE_NAME_MAX),
  fromDeviceId: projectIdField,
  toDeviceId: projectIdField,
  /** The waypoints between the two. */
  via: z.array(mapPoint).max(ROUTE_WAYPOINTS_MAX),
  cableType: z.enum(CABLE_TYPE_KEYS),
  slackPercent: z.number().min(SLACK_PERCENT.min).max(SLACK_PERCENT.max),
};

/** A security zone: a closed outline that does not repeat its first point. */
const zoneShape = {
  name: namingText(ZONE_NAME_MAX),
  type: z.enum(ZONE_TYPE_KEYS),
  targetLevel: z.enum(ZONE_LEVEL_KEYS).nullable(),
  targetPercent: z.number().min(ZONE_PERCENT.min).max(ZONE_PERCENT.max),
  points: z.array(mapPoint).min(3).max(POINTS_MAX),
};

/** Where a survey note is: on a device of its floor, which the store checks (E01-REQ-12), or at a place on the map. */
const noteAnchor = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("device"), deviceId: projectIdField }).strict(),
  z.object({ kind: z.literal("point"), ...mapPoint.shape }).strict(),
]);
const measurement = z
  .object({
    label: namingText(MEASUREMENT_LABEL_MAX),
    value: z.number().min(MEASUREMENT_VALUE.min).max(MEASUREMENT_VALUE.max),
    unit: z.enum(MEASUREMENT_UNIT_KEYS),
  })
  .strict();
/** A survey note. It has no photo: the store takes none before version 6 story 2.17. */
const noteShape = {
  title: namingText(NOTE_TITLE_MAX),
  /** Its text, which keeps its line breaks (E01-REQ-35). */
  notes: z.string().refine((value) => value.length <= NOTE_TEXT_MAX && !UNSEEN_BUT_BREAKS.test(value)),
  measurements: z.array(measurement).max(MEASUREMENTS_MAX),
  anchor: noteAnchor,
};

/**
 * A floor's analysis settings, one item: the custom analysis area, or null for the default one, and the common target
 * height. It is named by its floor, and a floor has none until they are first changed.
 */
const analysisShape = {
  area: z
    .object({ points: z.array(mapPoint).min(3).max(POINTS_MAX) })
    .strict()
    .nullable(),
  targetHeight: z.number().min(COMMON_TARGET_HEIGHT.min).max(COMMON_TARGET_HEIGHT.max),
};

/**
 * Where a floor's drawing lies, one item named by its floor, which has none until a drawing is first imported. It holds
 * no image and nothing of a PDF but what names its page and size: the drawing itself is not saved (version 6 story 2.9).
 */
const pageNumber = z.number().int().min(1).max(PDF_PAGES_MAX);
const pdfPoints = z.number().min(PDF_POINTS.min).max(PDF_POINTS.max).optional();
const rasterSize = z.number().int().min(1).max(PDF_RASTER_MAX).optional();
const pdfShape = {
  filename: shortText(PLAN_TEXT_MAX),
  pageNumber,
  pageCount: pageNumber,
  pageLabel: shortText(PDF_PAGE_LABEL_MAX),
  widthPoints: pdfPoints,
  heightPoints: pdfPoints,
  rasterWidth: rasterSize,
  rasterHeight: rasterSize,
};
const onePage = (pdf: { pageNumber: number; pageCount: number }) => pdf.pageNumber <= pdf.pageCount;
const planSize = z.number().min(PLAN_SIZE.min).max(PLAN_SIZE.max);
const placementShape = {
  ...mapPoint.shape,
  width: planSize,
  height: planSize,
  rotation: z.number().min(PLAN_ROTATION.min).max(PLAN_ROTATION.max),
  opacity: z.number().min(0).max(1),
  visible: z.boolean(),
  locked: z.boolean(),
  /** The plan's name. */
  name: shortText(PLAN_TEXT_MAX),
  /** The file it was read from, with the page of a PDF. A floor with a placement has one. */
  filename: namingText(PLAN_TEXT_MAX),
  sourcePdf: z.object(pdfShape).strict().refine(onePage).nullable(),
};

/**
 * The project's capacity settings, one item: how long recordings are kept. It is named by its project and is on no
 * floor, and a project has none until they are first changed.
 */
const [fewestDays, mostDays] = CAPACITY_LIMITS.retentionDays;
const capacityShape = { retentionDays: z.number().int().min(fewestDays).max(mostDays) };

/** The label is the store's own to give (E01-REQ-33): one that is sent is refused by name. */
const noLabel = { label: z.never().optional() };

type Values = Readonly<Record<string, unknown>>;

/** What the project's store needs to know of a kind; it holds nothing else about one. */
interface SavedKind {
  /** The values that are texts, each kept with where it came from (AD-22). The first of them is the item's name. */
  readonly texts: readonly string[];
  /** The texts among them that keep their line breaks. */
  readonly multiline?: readonly string[];
  /** The values that are lists of rows with a text in each, kept with where it came from too: the value, then the text. */
  readonly rowTexts?: Readonly<Record<string, string>>;
  /** The values that are an object or null with texts in it, each kept with where it came from too: the value, then its texts. */
  readonly nestedTexts?: Readonly<Record<string, readonly string[]>>;
  /**
   * Where a member's text came from when an import read it (AD-22): a plan's file name, its name when sent with that or
   * when it is the one an import gives the file, and the texts of a PDF, which an import alone sends. A text of the item is named by its value, one within a value by both.
   */
  readonly importedTexts?: Readonly<Record<string, "file_name" | "pdf_text">>;
  /** Whether a floor has one item of the kind, under the floor's identifier: two pages may then add it. */
  readonly namedByFloor?: boolean;
  /** Whether the project has one item of the kind, on no floor, under the project's identifier. */
  readonly namedByProject?: boolean;
  /**
   * Whether the items of the kind are settings of their floor, deleted with it (version 6 story 2.6). A kind that does
   * not say so keeps its floor from being deleted (server/project-room/standsInWay.ts), so that a kind added later
   * blocks by itself.
   */
  readonly goesWithFloor?: boolean;
  /** The devices that values name, each with the value that names it. Each has to be a device of the item's floor. */
  readonly devices?: (values: Values) => readonly (readonly [string, string])[];
  /** The most of them on one floor (in the project, for a kind named by it), and what they are called when there are too many. */
  readonly perFloor: { readonly max: number; readonly called: string };
  /** The value that breaks a rule that needs other values of the item too, or null. The values are whole, each text as sent. */
  readonly wrongValue: (values: Values) => string | null;
}

export const SAVED_KINDS = {
  obstruction: {
    texts: ["name"],
    perFloor: { max: OBSTRUCTIONS_PER_FLOOR, called: OBSTRUCTIONS_CALLED },
    wrongValue: ({ type, points }) => ((type === "wall" ? lineProblem : outlineProblem)(points as readonly MapPoint[]) === null ? null : "points"),
  },
  device: {
    texts: ["name", "model", "mounting", "requirement", "notes"],
    multiline: MULTILINE_TEXTS,
    perFloor: { max: DEVICES_PER_FLOOR, called: DEVICES_CALLED },
    wrongValue: wrongDeviceValue,
  },
  route: {
    texts: ["name"],
    perFloor: { max: ROUTES_PER_FLOOR, called: ROUTES_CALLED },
    devices: ({ fromDeviceId, toDeviceId }) => [
      ["fromDeviceId", fromDeviceId as string],
      ["toDeviceId", toDeviceId as string],
    ],
    wrongValue: ({ fromDeviceId, toDeviceId }) => (fromDeviceId === toDeviceId ? "toDeviceId" : null),
  },
  zone: {
    texts: ["name"],
    perFloor: { max: ZONES_PER_FLOOR, called: ZONES_CALLED },
    wrongValue: ({ points }) => (outlineProblem(points as readonly MapPoint[]) === null ? null : "points"),
  },
  note: {
    texts: ["title", "notes"],
    multiline: ["notes"],
    rowTexts: { measurements: "label" },
    perFloor: { max: NOTES_PER_FLOOR, called: NOTES_CALLED },
    devices: ({ anchor }) => {
      const at = anchor as { kind: string; deviceId?: string };
      return at.kind === "device" ? [["anchor", at.deviceId!]] : [];
    },
    wrongValue: () => null,
  },
  placement: {
    texts: ["name", "filename"],
    nestedTexts: { sourcePdf: ["filename", "pageLabel"] },
    importedTexts: { name: "file_name", filename: "file_name", "sourcePdf.filename": "file_name", "sourcePdf.pageLabel": "pdf_text" },
    namedByFloor: true,
    goesWithFloor: true,
    perFloor: { max: 1, called: PLACEMENTS_CALLED },
    wrongValue: () => null,
  },
  analysis: {
    namedByFloor: true,
    goesWithFloor: true,
    texts: [],
    perFloor: { max: 1, called: "analysis settings" },
    wrongValue: ({ area }) => (area === null || outlineProblem((area as { points: MapPoint[] }).points) === null ? null : "area"),
  },
  capacity: {
    namedByProject: true,
    texts: [],
    perFloor: { max: 1, called: "capacity settings" },
    wrongValue: () => null,
  },
} as const satisfies Record<string, SavedKind>;

/** Refuses values that break a rule between them, naming the one that is wrong. */
const wholeValues = (item: keyof typeof SAVED_KINDS) => (values: Values, context: z.RefinementCtx) => {
  const wrong = SAVED_KINDS[item].wrongValue(values);
  if (wrong !== null) context.addIssue({ code: "custom", path: [wrong] });
};
const someValue = (values: Values) => Object.keys(values).length > 0;

export const addObstruction = z
  .object({
    action: z.literal("add"),
    item: z.literal("obstruction"),
    id: projectIdField,
    floorId: projectIdField,
    values: obstructionType.extend(obstructionShape).strict().superRefine(wholeValues("obstruction")),
  })
  .strict();
/** The changed values alone. The rules between values are checked by the store, which has the others. */
export const changeObstruction = z
  .object({
    action: z.literal("change"),
    item: z.literal("obstruction"),
    id: projectIdField,
    version: itemVersion,
    values: z.object(obstructionShape).partial().strict().refine(someValue),
  })
  .strict();
export const addDevice = z
  .object({
    action: z.literal("add"),
    item: z.literal("device"),
    id: projectIdField,
    floorId: projectIdField,
    values: z
      .object({ type: deviceType, ...deviceShape, ...noLabel })
      .strict()
      .superRefine(wholeValues("device")),
  })
  .strict();
/** The changed values alone, as for an obstruction. */
export const changeDevice = z
  .object({
    action: z.literal("change"),
    item: z.literal("device"),
    id: projectIdField,
    version: itemVersion,
    values: z.object(deviceShape).partial().extend(noLabel).strict().refine(someValue),
  })
  .strict();
const added = <Item extends string>(item: Item) => ({ action: z.literal("add"), item: z.literal(item), id: projectIdField, floorId: projectIdField });
const changed = <Item extends string>(item: Item) => ({ action: z.literal("change"), item: z.literal(item), id: projectIdField, version: itemVersion });

export const addRoute = z.object({ ...added("route"), values: z.object(routeShape).strict().superRefine(wholeValues("route")) }).strict();
export const changeRoute = z.object({ ...changed("route"), values: z.object(routeShape).partial().strict().refine(someValue) }).strict();
export const addZone = z.object({ ...added("zone"), values: z.object(zoneShape).strict().superRefine(wholeValues("zone")) }).strict();
export const changeZone = z.object({ ...changed("zone"), values: z.object(zoneShape).partial().strict().refine(someValue) }).strict();
export const addNote = z.object({ ...added("note"), values: z.object(noteShape).strict() }).strict();
export const changeNote = z.object({ ...changed("note"), values: z.object(noteShape).partial().strict().refine(someValue) }).strict();
/** Its `id` is its floor's, which the store checks. */
export const addAnalysis = z.object({ ...added("analysis"), values: z.object(analysisShape).strict().superRefine(wholeValues("analysis")) }).strict();
export const changeAnalysis = z.object({ ...changed("analysis"), values: z.object(analysisShape).partial().strict().refine(someValue) }).strict();

/** Its `id` is its floor's, which the store checks. No change deletes a placement: it goes only with its floor. */
export const addPlacement = z.object({ ...added("placement"), values: z.object(placementShape).strict() }).strict();
export const changePlacement = z.object({ ...changed("placement"), values: z.object(placementShape).partial().strict().refine(someValue) }).strict();

/** Its `id` is its project's, which the store checks. It is on no floor. */
export const addCapacity = z.object({ action: z.literal("add"), item: z.literal("capacity"), id: projectIdField, floorId: z.null().optional(), values: z.object(capacityShape).strict() }).strict();
export const changeCapacity = z.object({ ...changed("capacity"), values: z.object(capacityShape).partial().strict().refine(someValue) }).strict();

/** A saved device is not removed here (version 6 story 2.10 guards that), nor a saved note (story 2.16). */
export const deleteItem = z.object({ action: z.literal("delete"), item: z.enum(["obstruction", "route", "zone"]), id: projectIdField, version: itemVersion }).strict();

const savedObstruction = z
  .object({
    item: z.literal("obstruction"),
    id: projectIdField,
    version: itemVersion,
    floorId: projectIdField,
    values: obstructionType.extend({ ...obstructionShape, name: enteredText }).strict(),
  })
  .strict();

const savedDevice = z
  .object({
    item: z.literal("device"),
    id: projectIdField,
    version: itemVersion,
    floorId: projectIdField,
    values: z
      .object({ type: deviceType, label: z.string(), ...deviceShape, name: enteredText, model: enteredText, mounting: enteredText, requirement: enteredText, notes: enteredText })
      .strict(),
  })
  .strict();

const saved = <Item extends string>(item: Item) => ({ item: z.literal(item), id: projectIdField, version: itemVersion, floorId: projectIdField });
const savedRoute = z.object({ ...saved("route"), values: z.object({ ...routeShape, name: enteredText }).strict() }).strict();
const savedZone = z.object({ ...saved("zone"), values: z.object({ ...zoneShape, name: enteredText }).strict() }).strict();
const savedNote = z
  .object({
    ...saved("note"),
    values: z.object({ ...noteShape, title: enteredText, notes: enteredText, measurements: z.array(measurement.extend({ label: enteredText })) }).strict(),
  })
  .strict();
const savedPlacement = z
  .object({
    ...saved("placement"),
    values: z
      .object({
        ...placementShape,
        name: enteredText,
        filename: enteredText,
        sourcePdf: z.object({ ...pdfShape, filename: enteredText, pageLabel: enteredText }).strict().nullable(),
      })
      .strict(),
  })
  .strict();
const savedAnalysis = z.object({ ...saved("analysis"), values: z.object(analysisShape).strict() }).strict();
const savedCapacity = z.object({ ...saved("capacity"), floorId: z.null(), values: z.object(capacityShape).strict() }).strict();

/** An item of one of `SAVED_KINDS` as it is answered: its values, each text with where it came from. */
export const savedItem = z.discriminatedUnion("item", [savedObstruction, savedDevice, savedRoute, savedZone, savedNote, savedPlacement, savedAnalysis, savedCapacity]);

export type SavedItem = z.infer<typeof savedItem>;
export type SavedKindName = keyof typeof SAVED_KINDS;
export const savedKind = (item: SavedKindName): SavedKind => SAVED_KINDS[item];
