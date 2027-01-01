import { DEVICE_PREFIXES, nextDeviceLabel, type DeviceType } from "../../shared/deviceRules";
import type { EnteredText, EnteredTextSource } from "../../shared/enteredText";
import { planName, type NamedPage } from "../../shared/itemLimits";
import { FLOOR_BYTES_MAX } from "../../shared/projectLimits";
import type { ItemChange, SavedItemChange } from "../../shared/projectItems";
import { floorLimitMessage } from "../../shared/refusal";
import { SAVED_KINDS, savedKind, type SavedItem, type SavedKindName } from "../../shared/savedItems";
import { OperationRefusal } from "../objects/ObjectBase";

/** Whether a change is of an item kept here: any but a building or a floor. */
export const isSavedItem = (change: ItemChange): change is SavedItemChange => change.item !== "building" && change.item !== "floor";

// Every item of a project but its buildings and floors (story 2.2; AD-5): one table for all kinds, so that versions,
// deletion and the log have one path, and a kind or a value added later needs no new column. The database checks no
// value: the shared rules (shared/savedItems.ts) do, before it is written. The tables are made when absent, under
// data format 1, so a store filled before story 2.2 opens as it is.
//
// - `items`: each item with its kind, its floor (null for one of the whole project, the capacity settings), its version, its place among
//   those of its kind on its floor, and its values as JSON, each text in it with where it came from (AD-22). The key
//   holds the kind too, for the kinds that will be named by their floor's identifier.
// - `deleted_items`: the identifiers of deleted items, and of deleted buildings and floors (version 6 story 2.6), which
//   are never used again. Their last values are in the change log.
//
// Restoring a revision (story 4.2) returns drawing placements, walls, obstructions, cable routes, security zones, analysis settings and the
// capacity settings to the revision's values. Of devices it returns the Proposed ones and every device's capacity inputs, and leaves the
// recorded attributes of Existing ones as they are; a label is the device's and is not restored. Survey notes stay as
// they are. Each later kind says here what it does (standing rule 9).
//
// The values of the items on one floor take at most FLOOR_BYTES_MAX bytes (`checkSizes`; version 6 story 2.6): a floor is
// what one reading answers.
//
// Everything here is one step of an operation (ProjectItems.apply), inside its transaction.

export const ITEMS_TABLE = "items";
export const DELETED_ITEMS_TABLE = "deleted_items";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS ${ITEMS_TABLE} (
     id TEXT NOT NULL,
     kind TEXT NOT NULL,
     floor_id TEXT REFERENCES floors (id),
     version INTEGER NOT NULL,
     position INTEGER NOT NULL,
     content TEXT NOT NULL,
     PRIMARY KEY (id, kind)
   )`,
  `CREATE INDEX IF NOT EXISTS ${ITEMS_TABLE}_place ON ${ITEMS_TABLE} (floor_id, kind, position)`,
  `CREATE TABLE IF NOT EXISTS ${DELETED_ITEMS_TABLE} (
     id TEXT NOT NULL,
     kind TEXT NOT NULL,
     PRIMARY KEY (id, kind)
   )`,
];

type Row = { id: string; kind: SavedKindName; floor_id: string | null; version: number; content: string };
type Source = Pick<EnteredText, "source" | "ref">;
type Values = Record<string, unknown>;
/** The type and label of every device, as one operation has read them and added to them. Nothing of it is kept after. */
export type DeviceLabels = { devices?: { type: string; label: string }[] };
/** By floor, how many bytes an operation's changes have added to the values stored of its items, less those they took away. */
export type FloorGrowth = Map<string, number>;

const bytes = new TextEncoder();
/** How many bytes `content`, an item's values as JSON, takes. */
const sizeOf = (content: string) => bytes.encode(content).byteLength;

/** An item an operation added, changed or deleted: before it (null for an addition) and after it (null for a deletion). */
export type SavedItemChanged = { item: SavedKindName; before: SavedItem | null; after: SavedItem | null };

// The values were checked by the shared rules before they were written.
const itemOf = ({ id, kind, floor_id, version, content }: Row) => ({ item: kind, id, version, floorId: floor_id, values: JSON.parse(content) as unknown }) as SavedItem;

const isText = (item: SavedKindName, key: string) => savedKind(item).texts.includes(key);
/** The text of each row that has one, for a value that is a list of such rows (`rowTexts`), or undefined. */
const rowText = (item: SavedKindName, key: string): string | undefined => savedKind(item).rowTexts?.[key];
/** The texts within a value that is an object or null (`nestedTexts`), or undefined. */
const nestedTexts = (item: SavedKindName, key: string): readonly string[] | undefined => savedKind(item).nestedTexts?.[key];

/**
 * `rows` as sent, the `text` of each with where it comes from: of a row whose text the list had `before`, from where it
 * came then, each old row counted once, so that a change of one row leaves the source of the others' texts.
 */
function writtenRows(rows: Values[], text: string, from: Source, before: Values[] = []): Values[] {
  const old = before.map((row) => row[text] as EnteredText);
  return rows.map((row) => {
    const at = old.findIndex((entered) => entered.value === row[text]);
    const entered = at < 0 ? { value: row[text], ...from } : old.splice(at, 1)[0];
    return { ...row, [text]: entered };
  });
}

/** `value` as sent, its texts `texts` with where each comes from (`fromOf`); one that the value `before` had keeps its own. */
function writtenWithin(value: Values | null, texts: readonly string[], fromOf: (text: string) => Source, before?: Values | null): Values | null {
  if (value === null) return null;
  const entered = texts.map((text) => {
    const old = before?.[text] as EnteredText | undefined;
    return [text, old?.value === value[text] ? old : { value: value[text], ...fromOf(text) }];
  });
  return { ...value, ...Object.fromEntries(entered) };
}

/**
 * Whether the plan name of `values` is the one an import gives the file that the placement names after the change. A page
 * sends changed values alone, so a drawing replaced by a file of the same name sends the name without the file's.
 */
function isFilesName(values: Values, before: Values): boolean {
  const filename = (values.filename ?? (before.filename as EnteredText | undefined)?.value) as string | undefined;
  const stored = before.sourcePdf as ({ filename: EnteredText; pageNumber: number; pageLabel: EnteredText } | null | undefined);
  const pdf = Object.hasOwn(values, "sourcePdf") ? (values.sourcePdf as NamedPage | null) : stored && { pageNumber: stored.pageNumber, filename: stored.filename.value, pageLabel: stored.pageLabel.value };
  return filename !== undefined && values.name === planName(filename, pdf);
}

/** `values` as sent, each text with where it comes from; `before` is the item's stored values, if it has some. */
function written(item: SavedKindName, values: Values, from: Source, before: Values = {}): Values {
  // What an import read is the file's, not the member's (`importedTexts`). A token's texts are the agent's.
  const sourceOf = (name: string, isImported: boolean): Source => {
    const source: EnteredTextSource | undefined = from.source === "member" && isImported ? savedKind(item).importedTexts?.[name] : undefined;
    return source ? { source, ref: from.ref } : from;
  };
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => {
      const text = rowText(item, key);
      if (text !== undefined) return [key, writtenRows(value as Values[], text, from, before[key] as Values[] | undefined)];
      const texts = nestedTexts(item, key);
      if (texts) return [key, writtenWithin(value as Values | null, texts, (inner) => sourceOf(`${key}.${inner}`, true), before[key] as Values | null | undefined)];
      if (!isText(item, key)) return [key, value];
      // A program sends back what it read: a text that a token sends just as stored stays its writer's (E27-REQ-21).
      const old = before[key] as EnteredText | undefined;
      if (from.source === "agent" && old?.value === value) return [key, old];
      return [key, { value, ...sourceOf(key, Object.hasOwn(values, "filename") || (key === "name" && item === "placement" && isFilesName(values, before))) }];
    }),
  );
}
/** The kinds that are deleted with their floor. */
export const GOING_WITH_FLOOR = (Object.keys(SAVED_KINDS) as SavedKindName[]).filter((kind) => savedKind(kind).goesWithFloor);

/** The values of an item as a change sends them, each text alone. */
const plain = ({ item, values }: SavedItem): Values =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => {
      const text = rowText(item, key);
      if (text !== undefined) return [key, (value as Values[]).map((row) => ({ ...row, [text]: (row[text] as EnteredText).value }))];
      const texts = nestedTexts(item, key);
      if (texts && value !== null) return [key, { ...(value as Values), ...Object.fromEntries(texts.map((inner) => [inner, ((value as Values)[inner] as EnteredText).value])) }];
      return [key, isText(item, key) ? (value as EnteredText).value : value];
    }),
  );

export class SavedItems {
  constructor(private readonly storage: DurableObjectStorage) {
    for (const statement of SCHEMA) storage.sql.exec(statement);
  }

  /** The items on the floor `floorId`, or those on no floor for null; those of one kind are in the order they were added. */
  read(floorId: string | null): SavedItem[] {
    return this.storage.sql.exec<Row>(`SELECT * FROM ${ITEMS_TABLE} WHERE floor_id IS ? ORDER BY kind, position, id`, floorId).toArray().map(itemOf);
  }

  item(kind: SavedKindName, id: string): SavedItem | null {
    const [row] = this.storage.sql.exec<Row>(`SELECT * FROM ${ITEMS_TABLE} WHERE id = ? AND kind = ?`, id, kind).toArray();
    return row ? itemOf(row) : null;
  }

  /** The version of an item that is here, without its values. */
  version(kind: SavedKindName, id: string): { version: number } | undefined {
    return this.storage.sql.exec<{ version: number }>(`SELECT version FROM ${ITEMS_TABLE} WHERE id = ? AND kind = ?`, id, kind).toArray()[0];
  }

  /** Whether an item of any kind has this identifier, or had it before it was deleted. */
  uses(id: string): boolean {
    return this.storage.sql.exec(`SELECT 1 FROM ${ITEMS_TABLE} WHERE id = ?1 UNION ALL SELECT 1 FROM ${DELETED_ITEMS_TABLE} WHERE id = ?1`, id).toArray().length > 0;
  }

  /**
   * Makes one change of an operation, the `index`th of it, whose item, floor and version were checked. Refuses values
   * that, together with those the item keeps, break a rule: `invalid_input`, naming the value.
   */
  make(change: SavedItemChange, index: number, from: Source, labels: DeviceLabels = {}, grown: FloorGrowth = new Map()): SavedItemChanged {
    const { item, id } = change;
    const grow = (floorId: string | null | undefined, by: number) => {
      if (floorId) grown.set(floorId, (grown.get(floorId) ?? 0) + by);
    };
    if (change.action === "add") {
      // The store alone gives a device its label, here in the addition's own transaction (E01-REQ-33). The operation's
      // stored result answers a repeated request, so a device is never given two.
      const label = item === "device" ? { label: this.nextLabel(change.values.type, labels) } : {};
      const content = JSON.stringify({ ...written(item, change.values, from), ...label });
      grow(change.floorId, sizeOf(content));
      this.storage.sql.exec(
        `INSERT INTO ${ITEMS_TABLE} (id, kind, floor_id, version, position, content)
         VALUES (?1, ?2, ?3, 1, (SELECT COALESCE(MAX(position), 0) + 1 FROM ${ITEMS_TABLE} WHERE floor_id = ?3 AND kind = ?2), ?4)`,
        id,
        item,
        change.floorId ?? null,
        content,
      );
      return { item, before: null, after: this.item(item, id) };
    }
    const before = this.item(item, id);
    if (before === null) throw new Error("An item was changed that the operation's check did not find.");
    // As it is stored: the values are what JSON.parse made of that text, and it writes them again as they were.
    const was = sizeOf(JSON.stringify(before.values));
    if (change.action === "delete") {
      // No device is deleted here yet. Once one is (story 2.10), the next number is worked out from a new reading.
      if ((item as SavedKindName) === "device") delete labels.devices;
      this.remove(item, id);
      grow(before.floorId, -was);
      return { item, before, after: null };
    }
    const wrong = SAVED_KINDS[item].wrongValue({ ...plain(before), ...change.values });
    if (wrong !== null) throw new OperationRefusal("invalid_input", `changes.${index}.values.${wrong}`);
    const content = JSON.stringify({ ...before.values, ...written(item, change.values, from, before.values as Values) });
    grow(before.floorId, sizeOf(content) - was);
    this.storage.sql.exec(
      `UPDATE ${ITEMS_TABLE} SET version = version + 1, content = ? WHERE id = ? AND kind = ?`,
      content,
      id,
      item,
    );
    return { item, before, after: this.item(item, id) };
  }

  /**
   * Deletes what goes with the floor `floorId`, which is being deleted in the same operation: its settings, each under
   * its identifier, which is kept as used. Answers each as it was.
   */
  deleteWithFloor(floorId: string): SavedItemChanged[] {
    return this.read(floorId)
      .filter(({ item }) => GOING_WITH_FLOOR.includes(item))
      .map((before) => {
        this.remove(before.item, before.id);
        return { item: before.item, before, after: null };
      });
  }

  private remove(item: SavedKindName, id: string): void {
    this.storage.sql.exec(`DELETE FROM ${ITEMS_TABLE} WHERE id = ? AND kind = ?`, id, item);
    this.storage.sql.exec(`INSERT INTO ${DELETED_ITEMS_TABLE} (id, kind) VALUES (?, ?)`, id, item);
  }

  /** The label of the next device of `type`, among every device of the project, read once for the whole operation. */
  private nextLabel(type: DeviceType, labels: DeviceLabels): string {
    labels.devices ??= this.storage.sql
      .exec<{ type: string; label: string }>(`SELECT json_extract(content, '$.type') AS type, json_extract(content, '$.label') AS label FROM ${ITEMS_TABLE} WHERE kind = 'device'`)
      .toArray();
    const label = nextDeviceLabel(labels.devices, type, DEVICE_PREFIXES[type]);
    labels.devices.push({ type, label });
    return label;
  }

  /**
   * Refuses an operation that leaves an item naming a device that is not one of its floor's (E01-REQ-12):
   * `invalid_input`, naming the value. Looked at when every change is made, so that a device may come in the same
   * operation as what names it. It is given all of the operation's changes, so that the field it names counts them as the
   * request does.
   */
  checkDevices(changes: readonly ItemChange[]): void {
    changes.forEach((change, index) => {
      if (!isSavedItem(change) || change.action === "delete") return;
      const { devices } = SAVED_KINDS[change.item] as { devices?: (values: Values) => readonly (readonly [string, string])[] };
      const now = devices && this.item(change.item, change.id);
      if (!devices || !now) return;
      for (const [key, id] of devices(now.values as Values)) {
        const held = this.storage.sql.exec(`SELECT 1 FROM ${ITEMS_TABLE} WHERE id = ? AND kind = 'device' AND floor_id = ?`, id, now.floorId).toArray();
        if (held.length === 0) throw new OperationRefusal("invalid_input", `changes.${index}.values.${key}`);
      }
    });
  }

  /** Refuses an operation that added an item to a floor which now holds more of its kind than it may: `item_limit`. */
  checkLimits(changes: readonly SavedItemChange[]): void {
    for (const change of changes) {
      if (change.action !== "add") continue;
      const { max, called } = SAVED_KINDS[change.item].perFloor;
      const { held } = this.storage.sql.exec<{ held: number }>(`SELECT COUNT(*) AS held FROM ${ITEMS_TABLE} WHERE floor_id IS ? AND kind = ?`, change.floorId ?? null, change.item).one();
      if (held > max) throw new OperationRefusal("item_limit", undefined, undefined, undefined, floorLimitMessage(max, called));
    }
  }

  /**
   * Refuses an operation that made the items of a floor larger, and leaves them taking more than a floor may
   * (E06-REQ-05): `item_floor_full`, so that one reading of a floor stays small enough to answer. A floor is read only
   * where the operation made it larger, so a deletion, and a change that makes nothing longer, read nothing; and one that
   * is over the limit already can still be made smaller.
   */
  checkSizes(grown: FloorGrowth): void {
    for (const [floorId, by] of grown) {
      if (by <= 0) continue;
      const { held } = this.storage.sql.exec<{ held: number }>(`SELECT COALESCE(SUM(LENGTH(CAST(content AS BLOB))), 0) AS held FROM ${ITEMS_TABLE} WHERE floor_id = ?`, floorId).one();
      if (held > FLOOR_BYTES_MAX) throw new OperationRefusal("item_floor_full");
    }
  }
}
