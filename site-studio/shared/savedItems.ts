import { z } from "zod";
import { enteredText } from "./enteredText";
import { CONTROL_CHARACTER, itemVersion, projectIdField } from "./fields";
import { LATITUDE_LIMIT, LONGITUDE_LIMIT, OBSTRUCTION_HEIGHT, OBSTRUCTION_NAME_MAX, OBSTRUCTIONS_CALLED, OBSTRUCTIONS_PER_FLOOR, POINTS_MAX } from "./itemLimits";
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

type Values = Readonly<Record<string, unknown>>;

/** What the project's store needs to know of a kind; it holds nothing else about one. */
interface SavedKind {
  /** The values that are texts, each kept with where it came from (AD-22). */
  readonly texts: readonly string[];
  /** The most of them on one floor, and what they are called when there are too many. */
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
export const deleteItem = z.object({ action: z.literal("delete"), item: z.enum(["obstruction"]), id: projectIdField, version: itemVersion }).strict();

const savedObstruction = z
  .object({
    item: z.literal("obstruction"),
    id: projectIdField,
    version: itemVersion,
    floorId: projectIdField,
    values: obstructionType.extend({ ...obstructionShape, name: enteredText }).strict(),
  })
  .strict();

/** An item of one of `SAVED_KINDS` as it is answered: its values, each text with where it came from. */
export const savedItem = z.discriminatedUnion("item", [savedObstruction]);

export type SavedItem = z.infer<typeof savedItem>;
export type SavedKindName = keyof typeof SAVED_KINDS;
