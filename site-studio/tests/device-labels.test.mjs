// A device's label is what people see; its identifier is not always the label (story 2.2, E01-REQ-34 and 50). With no
// server the identifier is the label. In a shared project the identifier is random.
import assert from "node:assert/strict";
import { test } from "node:test";
import { computeCombinedCoverage } from "../src/coverage.js";
import { buildDesignReport } from "../src/designReport.js";
import { deviceLabel, labelById, nextDeviceLabel } from "../src/deviceLabel.js";
import { exportPortableProject, normalizeProject, randomUuid } from "../src/projectModel.js";
import { compareFloorDevices } from "../src/revisionComparison.js";
import { prepareReviewRevision } from "../src/reviewModel.js";

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const at = { lat: 41.8898, lng: -87.6366 };
const near = (north) => ({ lat: at.lat + north / 100000, lng: at.lng });

/** A project as a shared project's page holds it: random identifiers, labels, a route and a note on a camera. */
function shared() {
  const [first, second, hub] = [randomUuid(), randomUuid(), randomUuid()];
  const device = (id, label, type, name, north) => ({ id, ...(label === undefined ? {} : { label }), type, name, ...near(north) });
  return {
    format: "physec-studio", version: 2, id: randomUuid(), name: "Head office",
    activeFloorId: "floor-1", buildings: [{ id: "building-1", name: "Building A" }],
    floors: [{
      id: "floor-1", buildingId: "building-1", name: "Ground floor",
      plan: { url: "", name: "No plan imported", filename: "", ...at, width: 140, height: 105 },
      devices: [device(first, "C-01", "camera", "North door", 1), device(second, "C-02", "camera", "South door", 2), device(hub, "SW-01", "switch", "Rack", 3)],
      routes: [{ id: "route-1", name: "Uplink", fromDeviceId: first, toDeviceId: hub, via: [], cableType: "cat6", slackPercent: 10 }],
      surveyNotes: [{ id: "note-1", title: "Bracket", anchor: { kind: "device", deviceId: first }, notes: "Check it", measurements: [], photos: [] }],
    }],
  };
}

test("the label of a device is its label, and with none its identifier, as with no server", () => {
  assert.equal(deviceLabel({ id: "4f1c", label: "C-07" }), "C-07");
  assert.equal(deviceLabel({ id: "C-07" }), "C-07");
  assert.equal(deviceLabel(undefined), undefined);
});

test("a device that is not there is named by its identifier only where that is a label", () => {
  const gone = randomUuid();
  assert.equal(labelById([{ id: "x", label: "C-03" }], "x"), "C-03");
  assert.equal(labelById([], "C-09"), "C-09");
  assert.equal(labelById([], gone), "A removed device");
});

test("the next number is one above the highest label of the type, whatever the identifiers are", () => {
  const devices = [{ id: randomUuid(), label: "C-07", type: "camera" }, { id: "99999999-9999-4999-8999-999999999999", label: "C-02", type: "camera" }, { id: randomUuid(), label: "R-30", type: "reader" }];
  assert.equal(nextDeviceLabel(devices, "camera", "C"), "C-08");
  assert.equal(nextDeviceLabel([{ id: "C-04", type: "camera" }], "camera", "C"), "C-05");
  assert.equal(nextDeviceLabel([], "switch", "SW"), "SW-01");
});

test("the label survives the rebuilding of a project, and a prototype project gets none", () => {
  const rebuilt = normalizeProject(shared());
  assert.deepEqual(rebuilt.floors[0].devices.map(({ label }) => label), ["C-01", "C-02", "SW-01"]);
  assert.match(rebuilt.floors[0].devices[0].id, UUID);
  const prototype = normalizeProject({ ...shared(), floors: [{ ...shared().floors[0], devices: [{ id: "C-01", type: "camera", name: "Door", ...at }], routes: [], surveyNotes: [] }] });
  assert.equal("label" in prototype.floors[0].devices[0], false);
});

test("a project file that is opened keeps to its identifiers: a label written into it is dropped", () => {
  const file = { ...shared() };
  file.floors[0].devices[0].label = "Something else";
  const opened = normalizeProject(file, { labels: false });
  assert.equal(opened.floors[0].devices.some((device) => "label" in device), false);
});

test("the exported file names devices, routes and notes by their labels, and opens as a prototype file (E01-REQ-50)", async () => {
  const project = shared();
  const before = structuredClone(project);
  const file = JSON.parse(JSON.stringify(await exportPortableProject(project)));
  assert.deepEqual(project, before, "the open project is not changed");
  assert.equal(file.version, 2);
  const [floor] = file.floors;
  assert.deepEqual(floor.devices.map((device) => [device.id, device.type, device.name, device.lat]), [
    ["C-01", "camera", "North door", near(1).lat], ["C-02", "camera", "South door", near(2).lat], ["SW-01", "switch", "Rack", near(3).lat],
  ]);
  assert.equal(floor.devices.some((device) => "label" in device), false);
  assert.deepEqual([floor.routes[0].fromDeviceId, floor.routes[0].toDeviceId], ["C-01", "SW-01"]);
  assert.deepEqual(floor.surveyNotes[0].anchor, { kind: "device", deviceId: "C-01" });
  for (const id of before.floors[0].devices.map((device) => device.id)) assert.equal(JSON.stringify(file).includes(id), false);
  const opened = normalizeProject(file, { labels: false });
  assert.deepEqual(opened.floors, file.floors);
});

test("a prototype project is exported as it is, its revisions too", async () => {
  const project = normalizeProject({ ...shared(), floors: [{ ...shared().floors[0], devices: [
    { id: "C-01", type: "camera", name: "Door", ...at }, { id: "SW-01", type: "switch", name: "Rack", ...near(3) },
  ], routes: [{ id: "route-1", name: "Uplink", fromDeviceId: "C-01", toDeviceId: "SW-01", via: [], cableType: "cat6", slackPercent: 10 }], surveyNotes: [] }] });
  project.revisions = [{ id: "revision-1", name: "First", savedAt: 1, design: normalizeProject(project) }];
  delete project.revisions[0].design.revisions;
  const file = await exportPortableProject(project);
  assert.equal(JSON.stringify(file), JSON.stringify(normalizeProject(project)));
});

test("no file is made of two devices with one label, or with a label that is empty, and no identifier is named", async () => {
  for (const [label, words] of [["C-01", /duplicate ID: C-01\./], ["", /invalid ID/]]) {
    const project = shared();
    project.floors[0].devices[1].label = label;
    await assert.rejects(() => exportPortableProject(project), (error) => words.test(error.message) && !UUID.test(error.message));
  }
});

test("no file is made while a route or a note names a device that is gone, and no identifier is named", async () => {
  for (const [list, words] of [["routes", /two different devices/], ["surveyNotes", /device on the same floor/]]) {
    const project = shared();
    const [floor] = project.floors;
    if (list === "routes") floor.surveyNotes = []; else floor.routes = [];
    floor.devices.splice(0, 1);
    await assert.rejects(() => exportPortableProject(project), (error) => words.test(error.message) && !UUID.test(error.message));
  }
});

test("what a reviewer is sent names devices by their labels too", async () => {
  const design = shared();
  design.floors[0].surveyNotes = [];
  const sent = await prepareReviewRevision({ id: "revision-1", name: "First", savedAt: 1, design });
  assert.deepEqual(sent.design.floors[0].devices.map((device) => [device.id, "label" in device]), [["C-01", false], ["C-02", false], ["SW-01", false]]);
  assert.deepEqual([sent.design.floors[0].routes[0].fromDeviceId, sent.design.floors[0].routes[0].toDeviceId], ["C-01", "SW-01"]);
});

/** Every text the report draws. A canvas that draws nothing stands in for the browser's. */
async function reportTexts(project) {
  const texts = [];
  const context = new Proxy({ measureText: (text) => ({ width: String(text).length * 4 }), fillText: (text) => texts.push(String(text)) }, {
    get: (target, name) => (name in target ? target[name] : () => {}),
    set: () => true,
  });
  const canvas = () => ({ getContext: () => context, toBlob: (done) => done(new Blob([new Uint8Array(4)], { type: "image/jpeg" })) });
  const before = globalThis.document;
  globalThis.document = { createElement: canvas };
  try {
    await buildDesignReport(project, { floorIds: ["floor-1"], paper: "letter", coverage: "visibility", includePhotos: false });
  } finally {
    globalThis.document = before;
  }
  return texts;
}

test("the design report names each device by its label, in the plan, the schedules and the notes (E01-REQ-34)", async () => {
  const project = shared();
  const texts = await reportTexts(project);
  for (const label of ["C-01", "C-02", "SW-01"]) assert.equal(texts.filter((text) => text === label).length >= 2, true, label + " on the plan and in the schedule");
  assert.ok(texts.includes("C-01 → SW-01"), "the route's ends");
  assert.ok(texts.includes("C-01 · North door"), "the note's camera");
  assert.deepEqual(texts.filter((text) => UUID.test(text)), []);
});

test("a coverage warning names a camera without a name by its label", () => {
  const camera = { id: randomUuid(), label: "C-04", type: "camera", name: "", ...at, height: 3, targetHeight: 0 };
  const around = (dLat, dLng) => ({ lat: at.lat + dLat, lng: at.lng + dLng });
  const inside = { id: "wall-1", kind: "obstacle", name: "Kiosk", height: 10, enabled: true, points: [around(-0.00001, -0.00001), around(-0.00001, 0.00001), around(0.00001, 0.00001), around(0.00001, -0.00001)] };
  const area = [around(-0.0001, -0.0001), around(-0.0001, 0.0001), around(0.0001, 0.0001), around(0.0001, -0.0001)];
  const { warnings } = computeCombinedCoverage([camera], [inside], { area, targetHeight: 0 });
  assert.ok(warnings.some((warning) => warning.startsWith("C-04: The camera lens is inside")), warnings.join("; "));
  assert.deepEqual(warnings.filter((warning) => UUID.test(warning)), []);
});

test("a comparison of layouts shows labels, in the order of the labels and not of the identifiers", () => {
  const device = (id, label) => ({ id, label, type: "camera", name: label, ...at, bearing: 0 });
  const changes = compareFloorDevices({ devices: [] }, { devices: [device("00000000-0000-4000-8000-000000000001", "C-10"), device("ffffffff-0000-4000-8000-000000000001", "C-09")] });
  assert.deepEqual(changes.map((change) => [change.label, change.id]), [["C-09", "ffffffff-0000-4000-8000-000000000001"], ["C-10", "00000000-0000-4000-8000-000000000001"]]);
});
