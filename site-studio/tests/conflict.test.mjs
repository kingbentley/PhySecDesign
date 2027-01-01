import assert from "node:assert/strict";
import { test } from "node:test";
import { keptReasons, stillTrue } from "../src/account/keptText.js";
import { compare, comparison, newsOf, whoLine } from "../src/sync/conflict.js";
import { normalizeCapacity, normalizeDeviceCapacity } from "../src/capacity.js";
import { normalizeArea, normalizeBarrier, normalizeSecurityZone, normalizeSurveyNote } from "../src/projectModel.js";
import { ITEM_KINDS, objectOf } from "../src/sync/itemKinds.js";
import { CONFLICT, SAVING, UNSAVED, notSaved, projectState } from "../src/sync/saveState.js";
import { REASONS } from "../src/sync/unsavedReasons.js";

// Version 6 story 2.5, story 2: the comparison of an item in conflict, value by value, and what it says.

const at = (n) => ({ lat: 41.8898 + 0.0001 * n, lng: -87.6369 });
/** Metres north, as degrees. */
const north = (metres) => metres / 111195;
const square = (n, size = 0.0001) => [at(n), { ...at(n), lng: -87.6369 + size }, at(n + 1)];
const [ONE, TWO, THREE] = ["0b9c8e1e-6a1f-4c55-9a0e-9e3f0c2a1d11", "7d2a4f90-1c3b-4a8e-b6d2-5f10a9c4e722", "c3f0a1b2-9d4e-4f6a-8b7c-1a2b3c4d5e6f"];
const labels = { [ONE]: "C-01", [TWO]: "R-01", [THREE]: "S-01" };
const page = { device: (id) => labels[id] ?? null, place: (id) => ({ [ONE]: at(0), [TWO]: at(2), [THREE]: at(3) }[id] ?? null) };
const pdf = (n) => ({ filename: `Plan ${n}.pdf`, pageNumber: n, pageCount: 9, widthPoints: 612, heightPoints: 792, rasterWidth: 1224, rasterHeight: 1584 });
const numbers = (a) => [a, a + 1, a + 2];
const texts = (word) => [`${word} one`, `${word} two`, `${word} three`];

/** Three values of each value that each kind names: what the edit was made on, and two others. */
const SAMPLES = {
  building: { name: texts("Building") },
  floor: { name: texts("Floor") },
  placement: {
    lat: numbers(41), lng: numbers(-88), width: numbers(70), height: numbers(50), rotation: numbers(10), opacity: [0.6, 0.7, 0.8], visible: [true, false, null], locked: [false, true, null],
    name: texts("Plan"), filename: texts("File"), sourcePdf: [pdf(1), pdf(2), pdf(3)],
  },
  device: {
    type: ["camera", "reader", "light"], name: texts("Name"), lat: numbers(41), lng: numbers(-88), bearing: numbers(90), height: numbers(3), fov: numbers(72), range: numbers(28), lens: numbers(4),
    catalogId: ["", "camera-dome-4mp", "x"], model: texts("Model"), mounting: texts("Mounting"), requirement: texts("Intent"), notes: texts("Notes"), status: ["proposed", "existing", "x"],
    sensorWidth: numbers(5), aspectRatio: [16 / 9, 4 / 3, 1.5], tilt: numbers(25), targetHeight: numbers(0), imageWidth: numbers(2560), networked: [true, false, null], poeWatts: numbers(7),
    bitrateMbps: numbers(4), recordingPercent: numbers(50), copperPorts: numbers(8), poePorts: numbers(4), poeBudgetWatts: numbers(60), poePerPortWatts: numbers(15),
  },
  obstruction: { name: texts("Wall"), height: numbers(3), points: [square(1), square(2), square(3)], blocksViews: [true, false, null], type: ["wall", "obstacle", "x"] },
  route: { name: texts("Route"), fromDeviceId: [ONE, TWO, THREE], toDeviceId: [TWO, THREE, ONE], via: [[], [at(1)], [at(1), at(2)]], cableType: ["cat6", "fiber", "security"], slackPercent: numbers(10) },
  zone: { name: texts("Zone"), type: ["restricted", "perimeter", "other"], targetLevel: [null, "detect", "recognize"], targetPercent: numbers(80), points: [square(1), square(2), square(3)] },
  note: { title: texts("Title"), notes: texts("Notes"), anchor: [{ kind: "device", deviceId: ONE }, { kind: "point", ...at(1) }, { kind: "point", ...at(2) }], measurements: [[], [{ label: "Width", value: 1, unit: "m" }], [{ label: "Width", value: 2, unit: "m" }]] },
  analysis: { area: [null, { points: square(1) }, { points: square(2) }], targetHeight: numbers(0) },
  capacity: { retentionDays: numbers(30) },
};

const all = (kind, which) => Object.fromEntries(Object.entries(SAMPLES[kind]).map(([name, values]) => [name, values[which]]));
const said = (rows) => rows.map(({ key, whose }) => [key, whose]);
const textOf = (side) => side.map(({ label, text }) => (label ? `${label}: ${text}` : text)).join("\n");

test("every value that a kind names has samples here, and a kind's values are all named or unlisted", () => {
  for (const [kind, { fields }] of Object.entries(ITEM_KINDS)) assert.deepEqual(Object.keys(SAMPLES[kind]).sort(), Object.keys(fields).sort(), kind);
});

for (const [kind, { fields }] of Object.entries(ITEM_KINDS)) {
  test(`${kind}: the table of the epic, for every value the kind names`, () => {
    for (const name of Object.keys(fields)) {
      const group = ITEM_KINDS[kind].together?.find((each) => each.names.includes(name));
      const key = group?.names[0] ?? name;
      const base = all(kind, 0);
      const [was, mineValue, otherValue] = SAMPLES[kind][name];
      const of = (value) => ({ ...base, [name]: value });
      const run = (mine, theirs, more = {}) => said(compare(kind, { base, mine, saved: { version: 2, values: theirs }, ...more }));
      const where = `${kind} ${name}`;

      assert.deepEqual(run(of(was), of(was)), [], `${where}: neither`);
      assert.deepEqual(run(of(mineValue), of(was)), [[key, "own"]], `${where}: by the person alone`);
      assert.deepEqual(run(of(was), of(otherValue)), [[key, "other"]], `${where}: by the other alone`);
      assert.deepEqual(run(of(mineValue), of(otherValue)), [[key, "both"]], `${where}: by both, to two values`);
      assert.deepEqual(run(of(mineValue), of(mineValue)), [], `${where}: by both, to the same`);
      assert.deepEqual(run(of(was), of(otherValue), { sent: [{ [name]: mineValue }] }), [[key, "both"]], `${where}: sent and set back`);
      assert.deepEqual(run(of(was), of(was), { sent: [{ [name]: mineValue }] }), [], `${where}: sent and set back, the saved one as it was`);
      assert.deepEqual(run(of(mineValue), of(otherValue), { sent: [{ [name]: otherValue }] }), [[key, "unknown"]], `${where}: the saved one was sent without an answer`);
      assert.deepEqual(run(of(was), of(otherValue), { sent: [{ [name]: otherValue }] }), [[key, "unknown"]], `${where}: the same, set back since`);
      assert.deepEqual(run(of(was), of(otherValue), { sent: [{ ...base }] }), [[key, "other"]], `${where}: an addition's values as they were made on are no change`);
      assert.deepEqual(said(compare(kind, { base: null, mine: of(mineValue), saved: { version: 2, values: of(otherValue) } })), [[key, "unknown"]], `${where}: what it was made on not known`);
      assert.ok(said(compare(kind, { base, mine: of(mineValue), saved: { values: null } })).some(([each, whose]) => each === key && whose === "own"), `${where}: deleted`);
      assert.deepEqual(compare(kind, { base, mine: of(mineValue), saved: null }), [], `${where}: not heard yet`);

      // Each side under its own heading, and nothing of the person's beside what another alone changed.
      const view = comparison(kind, { base, mine: of(mineValue), saved: { version: 2, values: of(otherValue) } }, page);
      const [own] = view.own;
      const [theirsView] = comparison(kind, { base, mine: of(was), saved: { version: 2, values: of(otherValue) } }, page).other;
      assert.equal(theirsView.mine, null, `${where}: no side of the person's`);
      assert.equal(textOf(theirsView.saved), textOf(own.saved), `${where}: the saved side`);
      const mineAsSaved = comparison(kind, { base, mine: of(was), saved: { version: 2, values: of(mineValue) } }, page).other[0];
      assert.equal(textOf(own.mine), textOf(mineAsSaved.saved), `${where}: the person's side`);
      assert.ok(textOf(own.mine) !== textOf(own.saved) || own.apart, `${where}: two that differ read alike: ${textOf(own.mine)}`);
    }
  });
}

test("what belongs together is one value, each side whole (E05-REQ-15)", () => {
  const cases = [
    ["device", { lat: 41.9 }, { lng: -87.9 }, "lat"],
    ["device", { lens: 6 }, { sensorWidth: 7 }, "lens"],
    ["route", { toDeviceId: THREE }, { via: [at(5)] }, "fromDeviceId"],
    ["placement", { lat: 41.9 }, { rotation: 45 }, "filename"],
  ];
  for (const [kind, mine, theirs, key] of cases) {
    const base = all(kind, 0);
    const rows = compare(kind, { base, mine: { ...base, ...mine }, saved: { version: 2, values: { ...base, ...theirs } } });
    assert.deepEqual(said(rows), [[key, "both"]], kind);
    const [row] = comparison(kind, { base, mine: { ...base, ...mine }, saved: { version: 2, values: { ...base, ...theirs } } }, page).own;
    // Whole on both sides: as many lines, under the same labels.
    assert.deepEqual(row.mine.map(({ label }) => label), row.saved.map(({ label }) => label), kind);
  }
});

const zone = (points) => ({ ...all("zone", 0), points });
const outline = (mine, theirs, base = square(9)) => comparison("zone", { base: zone(base), mine: zone(mine), saved: { version: 2, values: zone(theirs) } }, page).own[0];

test("outlines are said in measures and drawn in one sketch (E05-REQ-16)", () => {
  const points = [at(0), { ...at(0), lng: -87.6365 }, { ...at(3), lng: -87.6365 }, at(3)];
  const moved = points.map((each, n) => (n === 2 ? { ...each, lat: each.lat + north(1.4) } : each));
  const row = outline(moved, points);
  assert.equal(row.apart, "Up to 1.4 m apart from the saved one.");
  assert.notEqual(textOf(row.mine), textOf(row.saved));
  assert.match(textOf(row.saved), /^4 points, [0-9.]+ m around, [0-9.]+ m\u00b2$/);
  assert.match(row.sketch.saved, /^M.*Z$/);
  assert.notEqual(row.sketch.mine, row.sketch.saved);

  const many = Array.from({ length: 100 }, (_, n) => ({ lat: 41.89 + 0.0001 * Math.sin(n / 16), lng: -87.63 + 0.0001 * Math.cos(n / 16) }));
  assert.match(textOf(outline(many, points).mine), /^100 points, /);
  assert.equal(textOf(outline(many, points).mine).split("\n").length, 1, "no list of corners");

  const near = points.map((each, n) => (n === 2 ? { ...each, lat: each.lat + north(0.001) } : each));
  assert.equal(outline(near, points).apart, "Less than 0.01 m apart from the saved one.");

  // The middle of a long side is far from another line also where the corners are near.
  const spike = [at(0), { ...at(0), lng: -87.6365 }];
  const bent = [spike[0], { lat: at(0).lat + north(20), lng: -87.6367 }, spike[1]];
  const wall = (values) => ({ ...all("obstruction", 0), points: values });
  const path = comparison("obstruction", { base: wall(square(9)), mine: wall(bent), saved: { version: 2, values: wall(spike) } }, page).own[0];
  assert.equal(path.apart, "Up to 20.0 m apart from the saved one.");
  assert.match(textOf(path.mine), /^3 points, [0-9.]+ m long$/);

  // The same corners in another order: every corner is on the other line, and the sides are not.
  const ordered = outline([points[0], points[2], points[1], points[3]], points);
  assert.match(ordered.apart, /^Up to [1-9][0-9.]* m apart/);

  const area = (value) => ({ area: value, targetHeight: 0 });
  const defaulted = comparison("analysis", { base: area({ points: square(9) }), mine: area(null), saved: { version: 2, values: area({ points }) } }, page).own[0];
  assert.equal(textOf(defaulted.mine), "The default area");
  assert.equal(defaulted.sketch, null);

  const route = (via) => ({ ...all("route", 0), via });
  const [straight] = comparison("route", { base: route([at(7)]), mine: route([]), saved: { version: 2, values: route([at(5)]) } }, page).own;
  assert.match(textOf(straight.mine), /Path: No waypoint, straight, [0-9.]+ m long$/);
  assert.match(straight.apart, /^Up to [0-9.]+ m apart/);
});

test("a position says how far apart the two are; a drawing is drawn (E05-REQ-16)", () => {
  const base = all("device", 0);
  const [moved] = comparison("device", { base, mine: { ...base, lat: base.lat + north(12) }, saved: { version: 2, values: base } }, page).own;
  assert.equal(moved.apart, "12.0 m from the saved position.");
  const plan = { ...all("placement", 0), ...at(0) };
  const [drawing] = comparison("placement", { base: plan, mine: { ...plan, rotation: 30 }, saved: { version: 2, values: plan } }, page).own;
  assert.match(drawing.apart, /^Up to [0-9.]+ m apart/);
  assert.ok(drawing.sketch);
});

test("values are shown whole, unrounded and as text (E05-REQ-12)", () => {
  const long = `${"word ".repeat(790)}\nand a second line`;
  const note = all("note", 0);
  const [row] = comparison("note", { base: note, mine: { ...note, notes: long, title: "<img src=x>" }, saved: { version: 2, values: { ...note, notes: "", title: "" } } }, page).own.filter(({ key }) => key === "notes");
  assert.equal(textOf(row.mine), long);
  assert.equal(textOf(row.saved), "left empty");
  const device = all("device", 0);
  const [height] = comparison("device", { base: device, mine: { ...device, height: 3.0000000001 }, saved: { version: 2, values: { ...device, height: 3.0000000002 } } }, page).own;
  assert.deepEqual([textOf(height.mine), textOf(height.saved)], ["3.0000000001 m", "3.0000000002 m"]);
  const [anchor] = comparison("note", { base: note, mine: { ...note, anchor: { kind: "device", deviceId: "00000000-0000-4000-8000-000000000000" } }, saved: { version: 2, values: { ...note, anchor: { kind: "point", ...at(1) } } } }, page).own;
  assert.equal(textOf(anchor.mine), "device a device that is not on this page");
});

test("who and when: the last one's name, someone else, or only that it was changed or deleted (E05-REQ-13; INV-5)", () => {
  const me = "account-1";
  const time = () => "31 Dec 2026, 10:12";
  const data = (by, values = {}) => ({ saved: { version: 2, values }, by, at: "x" });
  assert.equal(whoLine(data({ accountId: "account-2", name: "Bo", tokenName: null }), me, time), "Last changed by Bo, 31 Dec 2026, 10:12.");
  assert.equal(whoLine(data({ accountId: "account-2", name: "Bo", tokenName: "Planner" }), me, time), "Last changed by Planner, an agent of Bo, 31 Dec 2026, 10:12.");
  assert.equal(whoLine(data({ accountId: me, name: "Me", tokenName: null }), me, time), "Last changed by you, in another window, 31 Dec 2026, 10:12.");
  // A Viewer's page is given nobody.
  assert.equal(whoLine(data(null), me, time), "Last changed by someone else, 31 Dec 2026, 10:12.");
  assert.equal(whoLine(data(null, null), me, time), "Deleted by someone else, 31 Dec 2026, 10:12.");
  assert.equal(whoLine(data(undefined), me, time), "This was changed since your edit.");
  assert.equal(whoLine(data(undefined, null), me, time), "This was deleted since your edit.");
});

test("what is told of a change that comes while the comparison is open (E05-REQ-18)", () => {
  const me = "account-1";
  const time = () => "10:12";
  const by = { accountId: "account-2", name: "Bo", tokenName: null };
  const data = (version, more = {}) => ({ saved: { version, values: {} }, by, at: "x", mine: { height: 3 }, ...more });
  const news = (before, now) => newsOf(before, now, me, time);
  assert.equal(news(data(2), data(2)), "");
  assert.equal(news({ saved: null }, data(2)), "The saved version is loaded. Last changed by Bo, 10:12.");
  assert.equal(news(data(2), data(3)), "Bo changed this again.");
  assert.equal(news(data(2), data(3, { by: null })), "Someone else changed this again.");
  assert.equal(news(data(2), data(3, { by: undefined })), "This was changed again.");
  assert.equal(news(data(2), data(3, { by: { ...by, tokenName: "Planner" } })), "Planner, an agent of Bo, changed this again.");
  assert.equal(news(data(2), data(2, { saved: { values: null } })), "Bo deleted this.");
  assert.equal(news(data(2), { saved: null }), "The saved version is being loaded.");
  assert.equal(news(data(2), data(2, { mine: { height: 4 } })), "Your values have changed.");
  // A name that a later answer adds is no change to tell.
  assert.equal(news(data(2, { by: undefined }), data(2)), "");
});

test("Conflict comes before Unsaved and Saving, on an item and in the header (E05-REQ-08, 09)", () => {
  const row = (id, state, more = {}) => ({ item: "obstruction", id, state, ...more });
  const rows = notSaved([row("a", CONFLICT, { reason: REASONS.changed }), row("b", UNSAVED), row("c", SAVING), row("d", CONFLICT)], [row("a", UNSAVED, { reason: REASONS.typing })]);
  assert.deepEqual([...rows.values()].map(({ state }) => state), [CONFLICT, UNSAVED, SAVING, CONFLICT]);
  assert.deepEqual(projectState(rows), { state: CONFLICT, count: 2 });
});

test("no reason of an item in conflict asks for a reload, or says \"not saved\" of what may have been saved (INV-5)", () => {
  const sure = [REASONS.changed, REASONS.deleted];
  const unsure = [REASONS.changedSince, REASONS.deletedSince, REASONS.used];
  // In the list, and in the dialog of a deactivated person, which says a line by what of it stays true.
  for (const line of [...sure, ...unsure]) {
    assert.doesNotMatch(line, /reload/i);
    assert.equal(stillTrue(line), line);
  }
  for (const line of unsure) assert.doesNotMatch(line, /not saved/);
  // In a kept edit.
  for (const why of ["changed", "deleted", "changedSince", "deletedSince", "used"]) {
    for (const sent of [[], [{ height: 4 }]]) {
      const lines = keptReasons({ why, action: "change", item: "obstruction", values: { height: 4 }, sent, name: "North" }).join(" ");
      assert.doesNotMatch(lines, /reload/i, why);
      if (sent.length || !["changed", "deleted"].includes(why)) assert.doesNotMatch(lines, /not saved/, `${why}: ${lines}`);
    }
  }
});

// A choice takes each row from one side or the other (story 3), so what is only right together on the page must be one
// row. For each kind, two whole items, each of them right, that differ in every value and far enough that a part of one
// beside a part of the other can be wrong: every pair of rows is taken from different sides, and the page reads the
// result as it was chosen. What only the server refuses, a camera's target height above the camera, is not asked here:
// it stays on the page with that reason (E05-REQ-29).
const CAMERA = { type: "camera", name: "Gate", ...at(1), bearing: 10, height: 3, fov: 2 * Math.atan(5 / (2 * 2.8)) * 180 / Math.PI, range: 10, lens: 2.8, catalogId: "", model: "A", mounting: "Wall", requirement: "One", notes: "One", status: "proposed", sensorWidth: 5, aspectRatio: 4 / 3, tilt: 5, targetHeight: 0, imageWidth: 1280, poeWatts: 5, bitrateMbps: 2, recordingPercent: 10 };
const FAR = { name: "Door", ...at(9), bearing: 300, height: 12, range: 90, model: "B", mounting: "Pole", requirement: "Two", notes: "Two", status: "existing" };
const deviceOf = (type, extra) => { const { sensorWidth, aspectRatio, tilt, targetHeight, imageWidth, poeWatts, bitrateMbps, recordingPercent, ...common } = CAMERA; return { ...common, type, ...extra }; };
const SWITCH = deviceOf("switch", { copperPorts: 4, poePorts: 4, poeBudgetWatts: 30, poePerPortWatts: 15 });
const READER = deviceOf("reader", { networked: false, poeWatts: 0 });
const WHOLE = {
  device: [
    ["camera", CAMERA, { ...CAMERA, ...FAR, fov: 2 * Math.atan(8 / 24) * 180 / Math.PI, lens: 12, sensorWidth: 8, catalogId: "camera-bullet-8mp", aspectRatio: 16 / 9, tilt: 45, targetHeight: 8, imageWidth: 3840, poeWatts: 30, bitrateMbps: 16, recordingPercent: 100 }],
    ["switch", SWITCH, { ...SWITCH, ...FAR, lens: 12, copperPorts: 48, poePorts: 48, poeBudgetWatts: 900, poePerPortWatts: 90 }],
    ["reader", READER, { ...READER, ...FAR, lens: 12, networked: true, poeWatts: 60 }],
  ],
  obstruction: [["wall", { type: "wall", name: "A", points: [at(1), at(2)], height: 3, blocksViews: true }, { type: "wall", name: "B", points: [at(3), at(4), at(5)], height: 40, blocksViews: false }]],
  route: [["route", { name: "A", fromDeviceId: ONE, toDeviceId: TWO, via: [], cableType: "cat6", slackPercent: 10 }, { name: "B", fromDeviceId: TWO, toDeviceId: THREE, via: [at(1)], cableType: "fiber", slackPercent: 50 }]],
  zone: [["zone", { name: "A", type: "restricted", targetLevel: null, targetPercent: 10, points: square(1) }, { name: "B", type: "other", targetLevel: "recognize", targetPercent: 100, points: square(5) }]],
  note: [["note", { title: "A", notes: "", anchor: { kind: "device", deviceId: ONE }, measurements: [] }, { title: "B", notes: "Text", anchor: { kind: "point", ...at(2) }, measurements: [{ label: "Width", value: 2, unit: "m" }] }]],
  analysis: [["analysis", { area: null, targetHeight: 0 }, { area: { points: square(1) }, targetHeight: 10 }]],
  placement: [["placement", { ...at(1), width: 10, height: 8, rotation: 0, opacity: 0.2, visible: true, locked: false, name: "A", filename: "a.png", sourcePdf: null }, { ...at(9), width: 900, height: 700, rotation: 90, opacity: 1, visible: false, locked: true, name: "B", filename: "b.pdf", sourcePdf: { ...pdf(2), pageLabel: "Sheet 2" } }]],
  capacity: [["capacity", { retentionDays: 1 }, { retentionDays: 3650 }]],
};
/** What the page does with an object of the kind as it is edited and drawn, which throws on one that is not right. */
function readsOnPage(item, object) {
  if (item === "obstruction") normalizeBarrier(object);
  if (item === "zone") normalizeSecurityZone(object);
  if (item === "note") normalizeSurveyNote(object, new Set([ONE, TWO, THREE]));
  if (item === "analysis" && object.area) normalizeArea(object.area);
  if (item === "capacity") normalizeCapacity(object);
  if (item === "device") normalizeDeviceCapacity(object);
}

test("every pair of values of every kind, one from each side, is an item the page reads as chosen (E05-REQ-24)", () => {
  let mixes = 0;
  const kinds = Object.keys(ITEM_KINDS).filter(kind => !ITEM_KINDS[kind].isName);
  assert.deepEqual(Object.keys(WHOLE).sort(), [...kinds].sort());
  for (const item of kinds) {
    for (const [label, one, two] of WHOLE[item]) {
      for (const [saved, mine] of [[one, two], [two, one]]) {
        const rows = comparison(item, { base: null, mine, saved: { version: 2, values: saved } }, page).own;
        for (const first of rows) {
          for (const second of rows) {
            if (first === second) continue;
            // One's own for the first, saved for all the rest, the second among them; and the other way round.
            for (const names of [first.names, rows.filter(row => row !== second).flatMap(row => row.names)]) {
              const values = { ...saved, ...Object.fromEntries(names.filter(name => mine[name] !== undefined).map(name => [name, mine[name]])) };
              const object = objectOf(item, "00000000-0000-4000-8000-000000000001", values, item === "device" ? { label: "X-01" } : undefined);
              const what = `${label}: ${first.key} beside ${second.key}`;
              assert.deepEqual(ITEM_KINDS[item].values(object), values, `${what}: nothing is changed by being read`);
              readsOnPage(item, object);
              mixes += 1;
            }
          }
        }
      }
    }
  }
  assert.ok(mixes > 1000, `${mixes} mixes`);
});
