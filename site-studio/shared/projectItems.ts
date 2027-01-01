import { z } from "zod";
import { BUILDINGS_MAX, FLOORS_MAX } from "./projectLimits";
import { itemVersion } from "./fields";
import { memberRole, projectIdField, projectItem, projectFloor, isShowableName } from "./projects";
import {
  addAnalysis,
  addCapacity,
  addDevice,
  addNote,
  addObstruction,
  addPlacement,
  addRoute,
  addZone,
  changeAnalysis,
  changeCapacity,
  changeDevice,
  changeNote,
  changeObstruction,
  changePlacement,
  changeRoute,
  changeZone,
  deleteItem,
  savedItem,
} from "./savedItems";
import { normaliseName, trimmedText } from "./setup";

// The rules of a change to a project's saved items (story 2.1; AD-5), written once for the page and the server
// (standing rule 6). One operation is a list of changes, each naming one item. An item is added under an
// identifier the caller made, and changed from the version the caller read. All of an operation is applied, or
// none.
//
// The rules of buildings and floors are here, those of every other kind in savedItems.ts (story 2.2).

/** The most characters a building's or a floor's name has. */
export const ITEM_NAME_MAX = 80;
export { BUILDINGS_MAX, FLOORS_MAX };
/** The most changes one operation carries. */
export const CHANGES_MAX = 100;

/** A building's or a floor's name as measured, compared and stored: any run of white space is one space, then trimmed and NFC. */
export function cleanItemName(value: string): string {
  return normaliseName(value.replace(/\s+/g, " "));
}

/** 1 to 80 characters after that, with something visible in it and no control character, as a project's name (D-13). */
export const itemNameField = z.string().transform(cleanItemName).pipe(trimmedText(ITEM_NAME_MAX)).refine(isShowableName);

/** What shows nothing, or nothing of its own: two names that differ in it alone look the same. */
const UNSEEN = /[\p{Cf}\p{Default_Ignorable_Code_Point}\u2800]/gu;

/**
 * What two names of one list are compared by: equal keys are one name. Letter case and characters that show nothing
 * do not count. Upper case comes first, so that every form of a letter meets ("ß" and "SS", "ς" and "σ"), and no
 * locale is used, so that the page and the server agree.
 */
export function itemNameKey(name: string): string {
  return cleanItemName(cleanItemName(name.replace(UNSEEN, "")).toUpperCase().toLowerCase());
}

/** A new building always comes with its first floor, so there is never a building without one. */
const addBuilding = z
  .object({ action: z.literal("add"), item: z.literal("building"), id: projectIdField, name: itemNameField, floor: z.object({ id: projectIdField, name: itemNameField }).strict() })
  .strict();
const addFloor = z.object({ action: z.literal("add"), item: z.literal("floor"), id: projectIdField, buildingId: projectIdField, name: itemNameField }).strict();
const rename = z.object({ action: z.literal("rename"), item: z.enum(["building", "floor"]), id: projectIdField, version: itemVersion, name: itemNameField }).strict();

/**
 * Deleting a building or a floor (version 6 story 2.6). Only an empty one goes, and never the last: the project's store
 * judges that by what the whole operation leaves.
 */
export const deletePlace = z.object({ action: z.literal("delete"), item: z.enum(["building", "floor"]), id: projectIdField, version: itemVersion }).strict();

/** The kinds that an operation can be answered as deleted: also the two settings that go with their floor. */
export const deletedKind = z.enum([...deletePlace.shape.item.options, ...deleteItem.shape.item.options, "placement", "analysis"]);

export const itemChange = z.discriminatedUnion("action", [
  z.discriminatedUnion("item", [addBuilding, addFloor, addObstruction, addDevice, addRoute, addZone, addNote, addAnalysis, addPlacement, addCapacity]),
  rename,
  z.discriminatedUnion("item", [changeObstruction, changeDevice, changeRoute, changeZone, changeNote, changeAnalysis, changePlacement, changeCapacity]),
  z.discriminatedUnion("item", [deleteItem, deletePlace]),
]);
export const itemChanges = z.array(itemChange).min(1).max(CHANGES_MAX);

/** What an operation answers: each item it added or changed, as it is now, and each it deleted. */
export const changedItems = z
  .object({
    buildings: z.array(projectItem),
    floors: z.array(projectFloor),
    items: z.array(savedItem),
    deleted: z.array(z.object({ item: deletedKind, id: projectIdField }).strict()),
  })
  .strict();

/** A number of the project's change log: 0 before the first change. */
export const changeNumber = z.number().int().min(0);

/**
 * One applied operation as a check is answered it (version 6 story 2.4; E04-REQ-04; story 2.27): who made it, null where
 * that is withheld, when, each item that it left as the project holds it now, and each it deleted with the version that was
 * deleted.
 */
export const newsOperation = z
  .object({
    sequence: changeNumber,
    at: z.iso.datetime(),
    by: z.object({ accountId: z.string(), name: z.string(), tokenName: z.string().nullable() }).strict().nullable(),
    changed: changedItems.omit({ deleted: true }),
    deleted: z.array(z.object({ item: deletedKind, id: projectIdField, version: itemVersion }).strict()),
  })
  .strict();

/** What asking for the changes after a number answers: the number now reached, the caller's account and role, and the operations in order. */
export const projectNewsReply = z
  .object({ accountId: z.string(), role: memberRole, serverTime: z.iso.datetime(), sequence: changeNumber, isMore: z.boolean(), operations: z.array(newsOperation) })
  .strict();

export type NewsOperation = z.infer<typeof newsOperation>;
export type ProjectNewsReply = z.infer<typeof projectNewsReply>;

export type ItemChange = z.infer<typeof itemChange>;
/** A change to an item of one of `SAVED_KINDS`. */
export type SavedItemChange = Exclude<ItemChange, { item: "building" | "floor" }>;
export type ChangedItems = z.infer<typeof changedItems>;
