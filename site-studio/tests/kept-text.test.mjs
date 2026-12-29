import assert from "node:assert/strict";
import { test } from "node:test";
import { deviceNames, keptReasons, keptView } from "../src/account/keptText.js";
import { REASONS, refusalReason } from "../src/sync/unsavedReasons.js";
import { ITEM_KINDS } from "../src/sync/itemKinds.js";

// What the offer says of one kept edit (version 6 story 2.3, story 6; E03-REQ-26; INV-5): its reasons, true where they are
// read, its values, and the text that is copied, which has the form of story 3's.

const edit = (more = {}) => ({ item: "obstruction", id: "wall-1", floorId: "floor-1", kind: "Wall", name: "North", place: "Building A · Ground floor", action: "change", version: 2, values: { height: 5 }, sent: [], ...more });
const none = () => null;
const NOT_SAVED = /not saved/;

test("An edit without an answer may have been saved, and nothing says that it was not (INV-5)", () => {
  for (const why of [undefined, "access", "changed", "deleted", "changedSince", "deletedSince", "used", "refused"]) {
    const reasons = keptReasons(edit({ sent: [{ height: 4 }], base: { height: 3 }, ...(why ? { why } : {}), ...(why === "refused" ? { line: REASONS.refused } : {}) }));
    assert.match(reasons.join(" "), /may have been saved/i, String(why));
    assert.doesNotMatch(reasons.join(" "), NOT_SAVED, String(why));
  }
});

test("Each reason, for an edit of which nothing can have been saved", () => {
  const of = (more) => keptReasons(edit(more));
  assert.deepEqual(of({}), ["not saved: this was still waiting to be saved."]);
  assert.deepEqual(of({ action: "typed", values: undefined, typed: [{ field: "Name", text: "x" }] }), ["not saved: this was still being typed."]);
  assert.deepEqual(of({ why: "access" }), ["not saved: access changed"]);
  assert.deepEqual(of({ why: "changed" }), ["not saved: someone else changed this."]);
  assert.deepEqual(of({ why: "deleted" }), ["not saved: someone else deleted this."]);
  assert.deepEqual(of({ why: "changedSince" }), ["This may have been saved, and was changed since."]);
  assert.deepEqual(of({ why: "deletedSince" }), ["This may have been saved, and was deleted since."]);
  assert.deepEqual(of({ why: "used" }), ["This may have been saved, and was deleted since."]);
  assert.deepEqual(of({ why: "refused", line: "not saved: the height must be from 0 to 100." }), ["not saved: the height must be from 0 to 100."]);
});

test("No line of the list tells a person to do here what can only be done on the page that held the edit", () => {
  for (const line of Object.values(REASONS)) {
    for (const sent of [[], [{ height: 4 }]]) {
      const said = keptReasons(edit({ why: "refused", line, sent })).join(" ");
      assert.doesNotMatch(said, /Reload|sent again|Save again|sign in|Finish typing|set up|Ask someone|Another account is signed in/i, `${line}: ${said}`);
      assert.notEqual(said, "", line);
    }
  }
});

test("A deletion that was taken back: not saved only where no deletion of it can still arrive", () => {
  const taken = (more) => keptReasons(edit({ action: "delete", values: undefined, deletionNotSaved: true, why: "access", ...more }));
  assert.deepEqual(taken({}), ["The deletion of North was not saved.", "not saved: access changed"]);
  assert.deepEqual(taken({ sent: [null] }), ["The deletion of North may have been saved.", "Your access had changed."]);
  assert.deepEqual(taken({ sent: [{ height: 4 }], base: { height: 3 } }), ["The deletion of North was not saved.", "An earlier change of it may have been saved. Your access had changed."]);
});

test("The values by the names the list uses, unrounded, and the text to copy in story 3's form", () => {
  const view = keptView(edit({ values: { height: 5.123456789, name: "<img src=x onerror=alert(1)>" }, typed: [{ field: "Name", text: "half" }] }), none);
  assert.equal(view.values.join("\n"), "The name: <img src=x onerror=alert(1)>\nThe height: 5.123456789");
  assert.equal(view.text, ["Wall: North", "Building A · Ground floor", "not saved: this was still waiting to be saved.", ...view.values, "Name: “half”"].join("\n"));
});

test("A deletion, a device that another item names, a new building with its first floor, and what only was sent", () => {
  const gone = keptView(edit({ action: "delete", values: undefined, sent: [null] }), none);
  assert.match(gone.text, /\ndeleted$/);
  const device = edit({ item: "device", id: "cam-1", kind: "Camera", name: "C-07" });
  const names = deviceNames([{ edit: device }], (id) => ({ "cam-2": "C-01" }[id] ?? null));
  const route = keptView(edit({ item: "route", values: { fromDeviceId: "cam-1", toDeviceId: "cam-2", name: "" } }), names);
  assert.deepEqual(route.values, ["The name: left empty", "The first device: C-07", "The second device: C-01"]);
  const unknown = keptView(edit({ item: "note", values: { anchor: { kind: "device", deviceId: "cam-9" } } }), names);
  assert.deepEqual(unknown.values, ["The place of the note: device a device whose name is not known here"]);
  const building = keptView(edit({ item: "building", action: "add", version: null, values: { name: "Annex" }, floor: { id: "f", name: "Cellar" } }), none);
  assert.deepEqual(building.values, ["The name: Annex", "First floor: Cellar"]);
  const back = keptView(edit({ values: {}, sent: [{ height: 4 }], base: { height: 3 } }), none);
  assert.deepEqual(back.values, ["Sent without an answer:\n  The height: 4"]);
  const dropped = keptView(edit({ action: "delete", values: undefined, version: null, sent: [{ name: "New", height: 2 }] }), none);
  assert.deepEqual(dropped.values, ["Sent without an answer:\n  The name: New\n  The height: 2"]);
});

test("What the page does not understand of an entry it says, and does not hide, for every kind", () => {
  for (const item of Object.keys(ITEM_KINDS)) {
    const view = keptView(edit({ item, values: { somethingNew: { a: [1] }, toString: 3 } }), none);
    assert.deepEqual(view.values, ['somethingNew (a value this page does not know): {"a":[1]}', "toString (a value this page does not know): 3"], item);
  }
  // A value of a shape that the page cannot write is shown as it is held.
  for (const [item, values] of [
    ["obstruction", { points: 7 }], ["obstruction", { points: [null] }], ["route", { via: "x" }], ["note", { measurements: [3] }],
    ["note", { anchor: null }], ["placement", { sourcePdf: {} }], ["analysis", { area: {} }], ["device", { lat: { x: 1 } }], ["placement", { opacity: "half" }],
  ]) {
    const view = keptView(edit({ item, values }), none);
    const [name, value] = Object.entries(values)[0];
    assert.equal(view.values.length, 1, `${item} ${name}`);
    assert.ok(view.values[0].endsWith(JSON.stringify(value)) || view.values[0].includes(JSON.stringify(value).slice(1, -1)), `${item} ${name}: ${view.values[0]}`);
    assert.doesNotMatch(view.values[0], /undefined|NaN|\[object|function/, `${item} ${name}`);
  }
});

test("A value that is a word of the language is that word, and never something of the language's own", () => {
  for (const [item, values] of [
    ["device", { type: "constructor" }], ["device", { status: "__proto__" }], ["obstruction", { type: "toString" }],
    ["zone", { type: "constructor" }], ["route", { cableType: "constructor" }],
  ]) {
    const [line] = keptView(edit({ item, values }), none).values;
    assert.ok(line.endsWith(Object.values(values)[0]), line);
  }
  const typed = keptView(edit({ item: "placement", typed: [{ field: "constructor", text: "1" }] }), none);
  assert.match(typed.text, /constructor: “1”$/i);
});

test("A kept deletion says that it is one, on the row as in the text, and as the list does (E03-REQ-26)", () => {
  const view = keptView(edit({ action: "delete", values: undefined }), none);
  assert.equal(view.name, "North (deleted)");
  assert.equal(view.text, ["Wall: North (deleted)", "Building A · Ground floor", "not saved: this was still waiting to be saved.", "deleted"].join("\n"));
  assert.equal(keptView(edit({ action: "delete", values: undefined, deletionNotSaved: true, why: "access" }), none).name, "North", "one that was taken back is not one");
});

test("What may have been saved is named: the change, the deletion or both, and never the one for the other (INV-5)", () => {
  const of = (more) => keptReasons(edit(more)).join(" ");
  const change = { sent: [{ height: 4 }], base: { height: 3 } };
  assert.equal(of({ action: "delete", values: undefined, ...change }), "An earlier change of it may have been saved.", "the deletion was never sent");
  assert.equal(of({ action: "delete", values: undefined, sent: [null] }), "This may have been saved.");
  assert.equal(of({ values: {}, sent: [null] }), "Its deletion may have been saved.", "a deletion that was undone");
  assert.equal(of({ values: { height: 4 }, sent: [null, { height: 4 }], base: { height: 3 } }), "Its deletion may have been saved. This may have been saved.");
  assert.equal(of({ values: {}, sent: [null], why: "access" }), "Its deletion may have been saved. Your access had changed.");
  assert.equal(of({ values: {}, sent: [null], why: "deleted" }), "Its deletion may have been saved. It has been deleted since.");
  assert.equal(of({ action: "delete", values: undefined, deletionNotSaved: true, why: "changedSince", ...change }), "The deletion of North was not saved. An earlier change of it may have been saved, and was changed since.");
});

test("No refusal of any value of any kind is taken for a line of the other page", () => {
  for (const [item, { fields, refusals = {}, limit }] of Object.entries(ITEM_KINDS)) {
    const outcomes = [...Object.keys(fields).map((name) => ({ code: "invalid_input", field: `changes.0.values.${name}` })), ...Object.keys(refusals).map((code) => ({ code })), ...(limit ? [{ code: "item_limit" }] : [])];
    for (const outcome of outcomes) {
      const line = refusalReason(outcome, { item, values: { points: [] } });
      assert.deepEqual(keptReasons(edit({ item, why: "refused", line })), [line], `${item} ${outcome.field ?? outcome.code}`);
    }
  }
});

/** An object that has something under every name asked of it, so that what `values` of a kind takes is all seen. */
const anything = (known) => new Proxy(known, { get: (object, name) => (name in object ? object[name] : typeof name === "string" ? 1 : undefined) });

test("No value that the page saves of any kind is called one that the page does not know", () => {
  const points = [{ lat: 1, lng: 2 }];
  const pages = {
    placement: [anything({ sourcePdf: anything({}) })], device: ["camera", "switch", "reader"].map((type) => anything({ type, capacity: {} })),
    obstruction: [anything({ points })], route: [anything({ via: points })], zone: [anything({ points })],
    note: [anything({ anchor: { kind: "point", lat: 1, lng: 2 }, measurements: [] })], analysis: [anything({ area: { points } })],
    capacity: [anything({})], building: [anything({})], floor: [anything({ buildingId: "0b9c8e1e-6a1f-4c55-9a0e-9e3f0c2a1d11" })],
  };
  for (const [item, kind] of Object.entries(ITEM_KINDS)) {
    for (const page of pages[item]) {
      const view = keptView(edit({ item, action: "add", version: null, values: kind.values(page) }), none);
      assert.doesNotMatch(view.text, /a value this page does not know|0b9c8e1e/, item);
    }
  }
});

test("A typed word is a value like any other: no text of a person's turns a value into the form it is held in", () => {
  const sourcePdf = { filename: "function room undefined NaN [object x].pdf", pageNumber: 1, pageCount: 2, widthPoints: 612, heightPoints: 792, rasterWidth: 1224, rasterHeight: 1584 };
  assert.match(keptView(edit({ item: "placement", values: { sourcePdf } }), none).values[0], /^The PDF page:\n {2}File name: function room/);
  const measurements = [{ label: "function room width", value: 2, unit: "m" }];
  assert.deepEqual(keptView(edit({ item: "note", values: { measurements } }), none).values, ["The measurements:\n  function room width: 2 m"]);
});

test("An empty list in the place of a value is said, half a position that was sent is filled from the item, and a field without a name stops nothing", () => {
  assert.deepEqual(keptView(edit({ values: { height: [] } }), none).values, ["The height: []"]);
  const sent = keptView(edit({ item: "device", values: {}, sent: [{ lat: 5 }], base: { lat: 1, lng: 2 } }), none);
  assert.deepEqual(sent.values, ["Sent without an answer:\n  The position: 5, 2"]);
  assert.match(keptView(edit({ typed: [{ field: "", text: "x" }] }), none).text, /: “x”$/);
});

const HEIGHT_LINE = refusalReason({ code: "invalid_input", field: "changes.0.values.height" }, { item: "obstruction", values: { points: [] } });

test("What was typed after a sending without an answer is not called saved: the earlier change may have been, and what was sent is listed (INV-5)", () => {
  const later = edit({ values: { height: 7.125 }, sent: [{ height: 6 }], base: { height: 3 } });
  assert.deepEqual(keptReasons(later), ["An earlier change of it may have been saved."]);
  const view = keptView(later, none);
  assert.deepEqual(view.values, ["The height: 7.125", "Sent without an answer:\n  The height: 6"]);
  assert.equal(view.text, ["Wall: North", "Building A · Ground floor", "An earlier change of it may have been saved.", ...view.values].join("\n"));
  assert.deepEqual(keptReasons({ ...later, why: "changedSince" }), ["An earlier change of it may have been saved, and was changed since."]);
  assert.deepEqual(keptReasons({ ...later, why: "access" }), ["An earlier change of it may have been saved. Your access had changed."]);
  // A value that was never sent beside one that was: what is shown is not what was sent.
  const more = keptView(edit({ values: { height: 6, name: "New" }, sent: [{ height: 6 }], base: { height: 3 } }), none);
  assert.deepEqual(more.reasons, ["An earlier change of it may have been saved."]);
  // Where a sending holds what is shown, as one of several too, it is what may have been saved, and is listed once.
  for (const sent of [[{ height: 5 }], [{ height: 4 }, { height: 5 }], [{ name: "New", height: 5 }]]) {
    const same = keptView(edit({ sent, base: { height: 3 } }), none);
    assert.deepEqual([same.reasons, same.values], [["This may have been saved."], ["The height: 5"]]);
  }
  // A value of several parts is compared by all of it.
  const places = (lat) => ({ points: [{ lat, lng: 2 }] });
  assert.deepEqual(keptReasons(edit({ values: places(1), sent: [places(1)], base: places(0) })), ["This may have been saved."]);
  assert.deepEqual(keptReasons(edit({ values: places(1), sent: [places(3)], base: places(0) })), ["An earlier change of it may have been saved."]);
});

test("A person's own deletion that may have been saved is not put on someone else (INV-5)", () => {
  const deleted = (more) => keptReasons(edit({ why: "deleted", sent: [null], ...more }));
  assert.deepEqual(deleted({ action: "delete", values: undefined }), ["This may have been saved. It has been deleted since."]);
  assert.deepEqual(deleted({ values: {} }), ["Its deletion may have been saved.", "It has been deleted since."]);
  assert.deepEqual(deleted({ values: { height: 5 }, sent: [null, { height: 5 }], base: { height: 3 } }), ["Its deletion may have been saved.", "This may have been saved. It has been deleted since."]);
  assert.deepEqual(deleted({ action: "delete", values: undefined, deletionNotSaved: true }), ["The deletion of North may have been saved.", "It has been deleted since."]);
  // With no deletion of the person's own, it was someone else's.
  assert.deepEqual(deleted({ sent: [{ height: 5 }], base: { height: 3 } }), ["This may have been saved. Someone else deleted it."]);
});

test("A refusal of a save is said beside what may have been saved, in these words", () => {
  const refused = (more) => keptReasons(edit({ why: "refused", line: HEIGHT_LINE, ...more }));
  const said = `A save of it was refused: ${HEIGHT_LINE.slice("not saved: ".length)}`;
  assert.match(HEIGHT_LINE, /^not saved: \S/);
  assert.deepEqual(refused({ values: { height: 4 }, sent: [{ height: 4 }], base: { height: 3 } }), [`This may have been saved. ${said}`]);
  assert.deepEqual(refused({ sent: [{ height: 4 }], base: { height: 3 } }), [`An earlier change of it may have been saved. ${said}`]);
  assert.deepEqual(refused({ sent: [null] }), ["Its deletion may have been saved.", said]);
});

test("A device is named as the project has it now, before the name that was kept", () => {
  const rows = [{ edit: edit({ item: "device", id: "cam-1", kind: "Camera", name: "C-07" }) }];
  const names = deviceNames(rows, (id) => (id === "cam-1" ? "C-12" : null));
  assert.equal(names("cam-1"), "C-12");
  assert.equal(deviceNames(rows)("cam-1"), "C-07");
});

test("A PDF page whose label is not text is shown as it is held", () => {
  const sourcePdf = { filename: "a.pdf", pageNumber: 1, pageCount: 2, pageLabel: { x: 1 }, widthPoints: 612, heightPoints: 792, rasterWidth: 1224, rasterHeight: 1584 };
  const [line] = keptView(edit({ item: "placement", values: { sourcePdf } }), none).values;
  assert.doesNotMatch(line, /\[object/);
  assert.ok(line.includes('"pageLabel":{"x":1}'), line);
  assert.match(keptView(edit({ item: "placement", values: { sourcePdf: { ...sourcePdf, pageLabel: "iv" } } }), none).values[0], /Page label: iv/);
});
