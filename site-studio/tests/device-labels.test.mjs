// A device's label is what people see; its identifier is not always the label (story 2.2, E01-REQ-34 and 50). With no
// server the identifier is the label. In a shared project the identifier is random.
import assert from "node:assert/strict";
import { test } from "node:test";
import react from "@vitejs/plugin-react";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";
import { buildCapacityPlan } from "../src/capacity.js";
import { computeCombinedCoverage } from "../src/coverage.js";
import { buildDesignReport } from "../src/designReport.js";
import { deviceLabel, labelById, nextDeviceLabel } from "../src/deviceLabel.js";
import { takeLabels, withPlaced } from "../src/sync/itemKinds.js";
import { listed, newsText } from "../src/sync/unsavedList.js";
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

test("a label that only looks like a number gives none, and the next label is never one that is taken", () => {
  const camera = (id) => ({ id, type: "camera" });
  for (const id of ["C-Infinity", "C-1e5", "C-1e300", "C-0x10", "C-9007199254740993"]) assert.equal(nextDeviceLabel([camera(id)], "camera", "C"), "C-01", id);
  assert.equal(nextDeviceLabel([camera("C-1.5")], "camera", "C"), "C-01", "C-1.5");
  assert.equal(nextDeviceLabel([camera("C-1.5"), camera("C-04")], "camera", "C"), "C-05");
  assert.equal(nextDeviceLabel([{ id: "C-01", type: "reader" }], "camera", "C"), "C-02", "a reader has the label");
  assert.equal(nextDeviceLabel([{ id: "C-03", type: "reader" }, camera("C-02"), { id: "C-04", type: "light" }], "camera", "C"), "C-05", "each in turn");
  const last = "C-" + Number.MAX_SAFE_INTEGER;
  assert.equal(nextDeviceLabel([camera(last), camera("C-01")], "camera", "C"), "C-02", "past the last number counted exactly");
});

test("a project with a camera named C-Infinity can still be opened after a camera is placed", () => {
  const project = { ...shared(), floors: [{ ...shared().floors[0], devices: [{ id: "C-Infinity", type: "camera", name: "Door", ...at }], routes: [], surveyNotes: [] }] };
  const placed = nextDeviceLabel(project.floors[0].devices, "camera", "C");
  project.floors[0].devices.push({ id: placed, type: "camera", name: "New", ...near(1) });
  assert.deepEqual(normalizeProject(project).floors[0].devices.map(({ id }) => id), ["C-Infinity", "C-01"]);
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

test("a shared project's design intent and notes keep their line breaks in the file and in the report, and one with no server is exported as before (E01-REQ-35)", async () => {
  const lines = "First line\nSecond line\nThird line";
  const project = shared();
  Object.assign(project.floors[0].devices[0], { requirement: lines, notes: lines + "\n" });
  const file = await exportPortableProject(project);
  assert.deepEqual([file.floors[0].devices[0].requirement, file.floors[0].devices[0].notes], [lines, lines]);
  const texts = await reportTexts(project);
  assert.ok(texts.includes("Second line"), "a line of its own in the report");
  const prototype = normalizeProject({ ...shared(), floors: [{ ...shared().floors[0], devices: [{ id: "C-01", type: "camera", name: "Door", notes: lines, ...at }], routes: [], surveyNotes: [] }] });
  assert.equal((await exportPortableProject(prototype)).floors[0].devices[0].notes, "First line Second line Third line");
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

test("two floors and a revision keep their labels through an export, and open with no server with the same content (E01-REQ-50)", async () => {
  const design = shared();
  const floor = (number, start) => {
    const [camera, hub] = [randomUuid(), randomUuid()];
    return {
      id: "floor-" + number, buildingId: "building-1", name: "Floor " + number,
      plan: design.floors[0].plan,
      devices: [
        { id: camera, label: "C-0" + start, type: "camera", name: "Door " + number, ...near(start) },
        { id: hub, label: "SW-0" + start, type: "switch", name: "Rack " + number, ...near(start + 3), capacity: { copperPorts: 4, poePorts: 2, poeBudgetWatts: 40, poePerPortWatts: 10 } },
      ],
      routes: [{ id: "route-" + number, name: "Uplink " + number, fromDeviceId: camera, toDeviceId: hub, via: [], cableType: "cat6", slackPercent: 10 }],
      surveyNotes: [{ id: "note-" + number, title: "Bracket " + number, anchor: { kind: "device", deviceId: camera }, notes: "Check it", measurements: [], photos: [] }],
    };
  };
  const two = { ...design, floors: [floor(1, 1), floor(2, 2)] };
  const project = { ...two, revisions: [{ id: "revision-1", name: "First", savedAt: 1, design: two }] };
  const identifiers = two.floors.flatMap((each) => each.devices.map((device) => device.id));
  const file = JSON.stringify(await exportPortableProject(project));
  for (const id of identifiers) assert.equal(file.includes(id), false, "no random identifier in the file");
  const opened = normalizeProject(JSON.parse(file), { labels: false });
  assert.deepEqual(opened, JSON.parse(file), "it opens as it is");
  for (const [at, each] of [[0, "design"], [1, "revision"]]) {
    const floors = at ? opened.revisions[0].design.floors : opened.floors;
    assert.deepEqual(floors.map((item) => item.devices.map((device) => [device.id, device.name])), [[["C-01", "Door 1"], ["SW-01", "Rack 1"]], [["C-02", "Door 2"], ["SW-02", "Rack 2"]]], each);
    assert.deepEqual(floors.map((item) => [item.routes[0].fromDeviceId, item.routes[0].toDeviceId, item.surveyNotes[0].anchor.deviceId]), [["C-01", "SW-01", "C-01"], ["C-02", "SW-02", "C-02"]], each);
  }
  const before = buildCapacityPlan(normalizeProject(project));
  const after = buildCapacityPlan(opened);
  const figures = (plan) => ({ ...plan, cameras: plan.cameras.map((row) => [row.device.name, row.floorLabel, row.watts, row.storageTB]), switches: plan.switches.map((row) => [row.device.name, row.usedPorts, row.poeWatts, row.limits, row.endpoints.map((end) => end.device.name)]), unassigned: plan.unassigned.map((row) => row.device.name) });
  assert.deepEqual(figures(after), figures(before));
  assert.deepEqual(figures(after).switches.map((row) => row[0]), ["Rack 1", "Rack 2"]);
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

test("a report that is too large advises leaving out survey photos only when it holds them", async () => {
  const context = new Proxy({ measureText: (text) => ({ width: String(text).length * 4 }) }, { get: (target, name) => (name in target ? target[name] : () => {}), set: () => true });
  const page = { type: "image/jpeg", arrayBuffer: async () => new ArrayBuffer(81 * 1024 * 1024) };
  const before = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => context, toBlob: (done) => done(page) }) };
  try {
    for (const [includePhotos, advice] of [[true, "Export one floor at a time or omit survey photos."], [false, "Export one floor at a time."]]) {
      await assert.rejects(buildDesignReport(shared(), { floorIds: ["floor-1"], paper: "letter", coverage: "visibility", includePhotos }), { message: "This report is too large. " + advice });
    }
  } finally {
    globalThis.document = before;
  }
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

test("the comparison of layouts draws and lists a changed device by its label, and marks its change on the drawing", async () => {
  const vite = await createServer({ configFile: false, plugins: [react()], logLevel: "silent", server: { middlewareMode: true, hmr: false }, appType: "custom", optimizeDeps: { noDiscovery: true, include: [] } });
  try {
    const { LayoutComparison } = await vite.ssrLoadModule("/src/RevisionPanel.jsx");
    const before = normalizeProject(shared());
    const after = structuredClone(before);
    after.floors[0].devices[0].bearing = 90;
    const markup = renderToStaticMarkup(createElement(LayoutComparison, {
      entries: [{ id: "", name: "Working draft", design: after }, { id: "revision-1", name: "First", design: before }],
      pair: { left: "revision-1", right: "" }, setPair: () => {}, activeFloorId: "floor-1",
    }));
    assert.ok(markup.includes("<strong>C-01</strong><span>North door</span>"), "the list of changes names the label");
    assert.ok(markup.includes('class="revision-device changed"'), "the drawing marks the change");
    assert.ok(markup.includes("<title>C-01 — North door · Changed</title>"), "the device's title");
    assert.ok(/<text[^>]*>C-01<\/text>/.test(markup), "the label on the drawing");
    assert.deepEqual(markup.match(new RegExp(UUID, "gi")), null);
  } finally {
    await vite.close();
  }
});

test("a comparison of layouts shows labels, in the order of the labels and not of the identifiers", () => {
  const device = (id, label) => ({ id, label, type: "camera", name: label, ...at, bearing: 0 });
  const changes = compareFloorDevices({ devices: [] }, { devices: [device("00000000-0000-4000-8000-000000000001", "C-10"), device("ffffffff-0000-4000-8000-000000000001", "C-09")] });
  assert.deepEqual(changes.map((change) => [change.label, change.id]), [["C-09", "ffffffff-0000-4000-8000-000000000001"], ["C-10", "00000000-0000-4000-8000-000000000001"]]);
});

test("the labels the store has named are kept once each, however many readings name them", () => {
  const taken = new Map();
  const devices = Array.from({ length: 200000 }, (_, at) => ({ id: String(at), type: "camera", label: `C-${at % 5000}` }));
  for (let reading = 0; reading < 3; reading += 1) takeLabels(taken, devices);
  assert.equal(taken.size, 5000);
  assert.deepEqual(taken.get("C-7"), { type: "camera", label: "C-7" });
});

test("a device is added under a guess worked out from the project as it is then, and from the labels the store named", () => {
  const floors = [{ id: "one", devices: [] }, { id: "two", devices: [{ id: "a", type: "camera", label: "C-01", provisional: true }] }];
  const device = { id: "b", type: "camera", provisional: true };
  const added = withPlaced({ floors }, "one", device, "C", [{ type: "camera", label: "C-04" }]);
  assert.deepEqual(added.floors[0].devices, [{ ...device, label: "C-05" }]);
  assert.equal(added.floors[1], floors[1]);
  assert.equal(withPlaced({ floors }, "one", device, "C", []).floors[0].devices[0].label, "C-02");
});

test("a screen reader's news names a camera whose number is provisional by its kind, and one with its number by that", () => {
  const camera = (id, more) => ({ id, type: "camera", name: "Dome", ...at, ...more });
  const project = { buildings: [{ id: "b", name: "A" }], floors: [{ id: "f", buildingId: "b", name: "Ground floor", devices: [camera("one", { label: "C-01", provisional: true }), camera("two", { label: "C-02" })] }] };
  const row = (id) => ({ item: "device", id, floorId: "f", state: "unsaved", reasons: ["No answer."], typed: [] });
  const news = (id) => newsText(listed(new Map([[`device ${id}`, row(id)]]), project));
  assert.equal(news("one"), "Camera: No answer.");
  assert.equal(news("two"), "C-02: No answer.");
});
