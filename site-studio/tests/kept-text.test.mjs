import assert from "node:assert/strict";
import { test } from "node:test";
import { deviceNames, keptReasons, keptView } from "../src/account/keptText.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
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
  assert.deepEqual(taken({ sent: [null] }), ["The deletion of North may have been saved.", "This may have been saved. Your access had changed."]);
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
