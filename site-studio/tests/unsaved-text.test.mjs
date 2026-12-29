import assert from "node:assert/strict";
import { test } from "node:test";
import { allText, unsavedText } from "../src/sync/unsavedText.js";
import { ITEM_KINDS } from "../src/sync/itemKinds.js";

// Version 6 story 2.3, story 3 (E03-REQ-16, INV-5): the text of an unsaved edit, for each kind of item and each value.

const PLACE = "Building A · Ground floor";
const [CAMERA, READER] = ["0b9c8e1e-6a1f-4c55-9a0e-9e3f0c2a1d11", "7d2a4f90-1c3b-4a8e-b6d2-5f10a9c4e722"];
const label = (id) => ({ [CAMERA]: "C-01", [READER]: "R-01" }[id] ?? null);
const points = [{ lat: 41.889812345678901, lng: -87.6366 }, { lat: 41.8899, lng: -87.63661234567 }];
const text = (entry) => unsavedText({ kind: "Kind", name: "Name", place: PLACE, reasons: ["a reason"], ...entry }, label);
const lines = (...values) => ["Kind: Name", PLACE, "a reason", ...values].join("\n");

const WHOLE = {
  placement: [{ lat: 41.88981234567, lng: -87.6366, width: 40.123456789, height: 20, rotation: 12.5, opacity: 0.68, visible: true, locked: false, name: "Ground plan", filename: "Ground.pdf",
    sourcePdf: { filename: "Ground.pdf", pageNumber: 2, pageCount: 3, pageLabel: "A-101", widthPoints: 612, heightPoints: 792, rasterWidth: 1224, rasterHeight: 1584 } },
  ["The latitude: 41.88981234567", "The longitude: -87.6366", "The width: 40.123456789", "The height: 20", "The rotation: 12.5", "The opacity: 68%", "Whether it is shown: Yes", "Whether it is locked: No", "The plan name: Ground plan", "The file name: Ground.pdf",
    "The PDF page:\n  File name: Ground.pdf\n  Page: 2 of 3\n  Page label: A-101\n  Page size: 612 × 792 points\n  Image size: 1224 × 1584 pixels"]],
  device: [{ type: "camera", name: "North door", lat: 41.889812345678901, lng: -87.6366, bearing: 123.456789, height: 3.2, fov: 77.31961650818019, range: 28, lens: 4, catalogId: "camera-dome-4mp", model: "Generic 4 MP dome", mounting: "Ceiling", requirement: "", notes: "Line one\nLine two", status: "proposed", sensorWidth: 6.4, aspectRatio: 16 / 9, tilt: 25, targetHeight: 0, imageWidth: 2560, poeWatts: 7, bitrateMbps: 4.5, recordingPercent: 100 },
  ["Its type: Camera", "The name: North door", "The position: 41.8898123456789, -87.6366", "The bearing: 123.456789", "The mounting height: 3.2", "The field of view: 77.31961650818019", "The analysis distance: 28", "The lens: 4", "The catalog entry: 4 MP varifocal dome", "The model: Generic 4 MP dome", "The mounting: Ceiling", "The design intent: left empty", "The installation notes:\nLine one\nLine two", "The installation status: Proposed · include in materials", "The sensor width: 6.4", "The aspect ratio: 16:9", "The tilt: 25", "The target height: 0", "The stream resolution: 2560", "The PoE allocation: 7", "The stream bitrate: 4.5", "The recording time: 100"]],
  obstruction: [{ type: "wall", name: "North", points, height: 3, blocksViews: false },
    ["The name: North", "The height: 3", "The outline:\n  41.8898123456789, -87.6366\n  41.8899, -87.63661234567", "Whether it blocks views: No", "Its type: Wall"]],
  route: [{ name: "", fromDeviceId: CAMERA, toDeviceId: READER, via: [], cableType: "fiber", slackPercent: 12 },
    ["The name: left empty", "The first device: C-01", "The second device: R-01", "The path: none", "The cable type: Fiber optic cable", "The slack: 12"]],
  zone: [{ name: "Gate", type: "restricted", targetLevel: "recognize", targetPercent: 87.5, points: points.slice(0, 1) },
    ["The name: Gate", "The zone type: Restricted area", "The DORI target: Recognize", "The required coverage: 87.5", "The outline:\n  41.8898123456789, -87.6366"]],
  note: [{ title: "Door", notes: "a\nb", anchor: { kind: "device", deviceId: CAMERA }, measurements: [{ label: "Width", value: 0.90000001, unit: "m" }, { label: "", value: 2, unit: "ft" }] },
    ["The title: Door", "The installation notes:\na\nb", "The measurements:\n  Width: 0.90000001 m\n  (no label): 2 ft", "The place of the note: device C-01"]],
  analysis: [{ area: { points: points.slice(1) }, targetHeight: 1.25 }, ["The analysis area:\n  41.8899, -87.63661234567", "The target height: 1.25"]],
  capacity: [{ retentionDays: 31 }, ["The retention: 31"]],
  building: [{ name: "Annex" }, ["The name: Annex"]],
  floor: [{ name: "Level 2" }, ["The name: Level 2"]],
};

test("each of the eight kinds, with every value of it, by the name the list uses, unrounded and with no identifier", () => {
  assert.deepEqual(Object.keys(WHOLE).sort(), Object.keys(ITEM_KINDS).sort());
  for (const [item, [values, expected]] of Object.entries(WHOLE)) {
    const made = text({ item, values });
    assert.equal(made, lines(...expected), item);
    assert.doesNotMatch(made, /[0-9a-f]{8}-[0-9a-f]{4}-/, item);
  }
});

const SWITCH = { copperPorts: 8, poePorts: 4, poeBudgetWatts: 62.5, poePerPortWatts: 15.4 };

/** A page's object that has something under every name that is asked of it, so that no value read from it is missed. */
const anything = (known) => new Proxy(known, { get: (object, name) => (name in object ? object[name] : typeof name === "string" ? 1 : undefined) });
const PAGE_OBJECTS = {
  placement: [anything({ sourcePdf: anything({}) })],
  device: ["camera", "switch", "reader"].map((type) => anything({ type, capacity: {} })),
  obstruction: [anything({ points })],
  route: [anything({ via: points })],
  zone: [anything({ points })],
  note: [anything({ anchor: { kind: "point", lat: 1, lng: 2 }, measurements: [] })],
  analysis: [anything({ area: { points } })],
  capacity: [anything({})],
  building: [anything({})],
  floor: [anything({})],
};

test("every value that the page saves of a kind has a name in the list, so that the text cannot leave it out", () => {
  for (const [item, { values, fields }] of Object.entries(ITEM_KINDS)) {
    // A new floor's building is where it goes, which the list says as its place: no value of the person's.
    const saved = new Set(PAGE_OBJECTS[item].flatMap((object) => Object.keys(values(object))).filter((name) => name !== "buildingId"));
    assert.deepEqual([...saved].filter((name) => !Object.hasOwn(fields, name)), [], `${item}: a value without a name`);
    const written = new Set([...Object.keys(WHOLE[item][0]), ...(item === "device" ? [...Object.keys(SWITCH), "networked"] : [])]);
    assert.deepEqual([...written].sort(), Object.keys(fields).sort(), `${item}: every name is in the expected texts`);
  }
});

test("a switch and a reader have their own capacity values", () => {
  assert.equal(text({ item: "device", values: { ...SWITCH, networked: false } }),
    lines("Whether it needs a switch port: No", "The copper ports: 8", "The PoE ports: 4", "The total PoE budget: 62.5", "The max PoE per port: 15.4"));
});

test("a change holds the changed values alone", () => {
  assert.equal(text({ item: "obstruction", values: { height: 4 } }), lines("The height: 4"));
  assert.equal(text({ item: "placement", values: { sourcePdf: null } }), lines("The PDF page: none"));
});

test("a position is latitude and longitude, both when either is not saved", () => {
  const page = { lat: 41.5, lng: -87.25 };
  for (const values of [{ lat: 41.5 }, { lng: -87.25 }, page]) assert.equal(text({ item: "device", values, page }), lines("The position: 41.5, -87.25"), JSON.stringify(values));
  assert.equal(text({ item: "note", values: { anchor: { kind: "point", lat: 41.5, lng: -87.25 } } }), lines("The place of the note: 41.5, -87.25"));
});

test("choices are in the page's words, and a catalog entry or a device that the page does not know is not named by its identifier", () => {
  assert.equal(text({ item: "device", values: { type: "switch", catalogId: "", status: "existing", aspectRatio: 1.7777 } }),
    lines("Its type: Switch", "The catalog entry: none", "The installation status: Existing · retain on plan", "The aspect ratio: 1.7777"));
  assert.equal(text({ item: "device", values: { catalogId: "gone-from-the-catalog" } }), lines("The catalog entry: an entry that this page does not know"));
  assert.equal(text({ item: "route", values: { toDeviceId: "3c6b1f2a-0000-4000-8000-000000000000" } }), lines("The second device: a device that is not on this page"));
  assert.equal(text({ item: "zone", values: { targetLevel: null } }), lines("The DORI target: No requirement"));
  assert.equal(text({ item: "analysis", values: { area: null } }), lines("The analysis area: the default area"));
  assert.equal(text({ item: "obstruction", values: { type: "obstacle" } }), lines("Its type: Solid obstruction"));
});

test("a note of 5,000 characters with line breaks is whole", () => {
  const notes = Array.from({ length: 100 }, (_, index) => `${String(index).padStart(3, "0")} ${"x".repeat(45)}`).join("\n").padEnd(5000, "y");
  assert.equal(notes.length, 5000);
  assert.equal(text({ item: "note", values: { notes } }), lines(`The installation notes:\n${notes}`));
  // One that starts with a line break keeps it: it is no list of the page's.
  for (const value of ["\nfirst", "\n  second"]) assert.equal(text({ item: "note", values: { notes: value } }), lines(`The installation notes:\n${value}`), JSON.stringify(value));
});

test("a deletion says deleted; one that was not saved says that; a typed text is as the list has it", () => {
  assert.equal(unsavedText({ item: "obstruction", kind: "Wall", name: "North (deleted)", place: PLACE, reasons: ["a reason"], isDeleted: true }),
    `Wall: North (deleted)\n${PLACE}\na reason\ndeleted`);
  assert.equal(unsavedText({ item: "obstruction", kind: "Wall", name: "North", place: PLACE, reasons: ["not saved: access changed"], values: {}, deletionNotSaved: true }),
    `Wall: North\n${PLACE}\nnot saved: access changed\nits deletion was not saved`);
  assert.equal(text({ item: "obstruction", typed: [{ field: "Height above floor", text: "0." }, { field: "Name", text: "  " }] }),
    lines("Height above floor: “0.”", "Name: left empty"));
  assert.equal(text({ item: "obstruction", typed: [{ field: "Height above floor", text: "", isUnreadable: true }] }), lines("Height above floor: not a number"));
  // A drawing's opacity is typed on its slider, in percent.
  assert.equal(text({ item: "placement", typed: [{ field: "Opacity", text: "40" }] }), lines("Opacity: “40%”"));
  for (const [opacity, shown] of [[0.57, "57"], [0.07, "7"], [0.123456789, "12.3456789"], [1, "100"]]) assert.equal(text({ item: "placement", values: { opacity } }), lines(`The opacity: ${shown}%`));
});

test("a building and a floor have their name; an item without a name of its own is called by its kind once", () => {
  assert.equal(unsavedText({ item: "floor", kind: "Floor", name: "Basement", place: "Building A · Level 2", reasons: [], values: { name: "Basement" } }),
    "Floor: Basement\nBuilding A · Level 2\nThe name: Basement");
  assert.equal(unsavedText({ item: "building", kind: "Building", name: "Annex", place: "", reasons: [], values: { name: "Annex" } }), "Building: Annex\nThe name: Annex");
  assert.equal(unsavedText({ item: "capacity", kind: "Capacity settings", name: "Capacity settings", place: "", values: { retentionDays: 9 } }), "Capacity settings\nThe retention: 9");
  assert.equal(unsavedText({ item: "route", kind: "Cable route", name: "Cable route (deleted)", place: PLACE, isDeleted: true }), `Cable route (deleted)\n${PLACE}\ndeleted`);
});

test("several texts are one with an empty line between, in their order", () => {
  assert.equal(allText(["a\nb", "c", "d"]), "a\nb\n\nc\n\nd");
});

test("A yes-or-no value that is neither, which only a kept edit can hold, is written as it is held (INV-5)", () => {
  for (const [item, name, called] of [["placement", "visible", "Whether it is shown"], ["placement", "locked", "Whether it is locked"], ["obstruction", "blocksViews", "Whether it blocks views"], ["device", "networked", "Whether it uses the network"]]) {
    const real = ITEM_KINDS[item].fields[name].called;
    const capital = real[0].toUpperCase() + real.slice(1);
    for (const [value, written] of [["false", '"false"'], [0, "0"], [null, "null"], [true, "Yes"], [false, "No"]]) {
      assert.equal(text({ item, values: { [name]: value } }), lines(`${capital}: ${written}`), `${item}.${name} ${written}`);
    }
  }
});
