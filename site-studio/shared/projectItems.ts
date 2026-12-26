import { z } from "zod";
import { itemVersion } from "./fields";
import { projectIdField, projectItem, projectFloor, isShowableName } from "./projects";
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
/** The most buildings and floors a project holds: what the workspace opens (`normalizeProject` in src/projectModel.js). */
export const BUILDINGS_MAX = 100;
export const FLOORS_MAX = 250;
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

export const itemChange = z.discriminatedUnion("action", [
  z.discriminatedUnion("item", [addBuilding, addFloor, addObstruction, addDevice, addRoute, addZone, addNote, addAnalysis, addPlacement, addCapacity]),
  rename,
  z.discriminatedUnion("item", [changeObstruction, changeDevice, changeRoute, changeZone, changeNote, changeAnalysis, changePlacement, changeCapacity]),
  deleteItem,
]);
export const itemChanges = z.array(itemChange).min(1).max(CHANGES_MAX);

/** What an operation answers: each item it added or changed, as it is now, and each it deleted. */
export const changedItems = z
  .object({
    buildings: z.array(projectItem),
    floors: z.array(projectFloor),
    items: z.array(savedItem),
    deleted: z.array(z.object({ item: deleteItem.shape.item, id: projectIdField }).strict()),
  })
  .strict();

export type ItemChange = z.infer<typeof itemChange>;
/** A change to an item of one of `SAVED_KINDS`. */
export type SavedItemChange = Exclude<ItemChange, { item: "building" | "floor" }>;
export type ChangedItems = z.infer<typeof changedItems>;
