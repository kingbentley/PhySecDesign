import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, person, readWhole, secondServerProjects, setUpSecondServer, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import { nav, openWindow } from "./design-walk.mjs";
import { png } from "./drawing-helpers.mjs";
import { camera, wall } from "./news-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { expectWholeButtons } from "./whole-buttons.mjs";
import { CHANGE_PATH, changesOf, expectAccessible, open, status, withoutChecks } from "./wall-helpers.mjs";
import { chooseGoogle, clearMap, map, mapList, mapStill, press, pressIn, pressTool, standInGoogle } from "./workspace-helpers.mjs";

// Every map shows the design in the same place, and says so when its pictures are missing (version 6 story 2.7, part 3;
// E07-REQ-46 to 55), against the real built Worker. Every provider of pictures is answered here, and Google's script is
// a stand-in that projects as Google's map does: no request leaves the computer. The coordinates are made up.

test.describe.configure({ timeout: 240_000 });
test.use({ actionTimeout: 20_000, trace: "off" });

const APP = { "x-site-survey-design": "1" };
const SPEC = "mapviews";
const STREET_LINE = "Some street map pictures could not be loaded. Check your connection, or choose another map.";
const AERIAL_LINE = "Aerial pictures could not be loaded here. They cover the United States only. Choose Street, or Google Maps if it is offered.";
const CLOSER_LINE = "The closer aerial pictures could not be loaded. The coarser ones are shown.";
const NOTE = "USGS aerial · U.S. coverage · dates & detail vary";
const FAILED = "Google Maps could not be opened. The map you had is still shown.";
const REFUSED = "Google refused this installation's Google Maps key, so another map is shown. Ask an administrator to check the key.";

const originOf = (testInfo) => signInServers(testInfo.project.name)[1].origin;
const pictureLine = (page) => page.locator(".map-picture-line");
const googleLine = (page) => page.locator(".map-google-line");
const frames = (page) => page.locator("iframe[title='Google Maps security site map']");
const googleFrame = async (page) => (await frames(page).elementHandle()).contentFrame();
const inGoogle = async (page, run, value) => (await googleFrame(page)).evaluate(run, value);

// ----- Where things are: known places, and the projection of a web map, written here apart from the app's own. -----

const CENTRE = { lat: 41.8898, lng: -87.6366 };
const EARTH = 6371008.8;
/** The place `east` and `south` metres from the centre. */
const at = (east, south) => ({
  lat: CENTRE.lat - (south / EARTH) * (180 / Math.PI),
  lng: CENTRE.lng + (east / (EARTH * Math.cos(CENTRE.lat * Math.PI / 180))) * (180 / Math.PI),
});
const world = ({ lat, lng }) => {
  const sin = Math.sin(lat * Math.PI / 180);
  return [256 * (0.5 + lng / 360), 256 * (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI))];
};
/** Where `place` lies on a map of `size` at `zoom` whose middle is the centre, in pixels from its upper left corner. */
const onScreen = (place, zoom, [width, height]) => {
  const [x, y] = world(place);
  const [cx, cy] = world(CENTRE);
  return [(x - cx) * 2 ** zoom + width / 2, (y - cy) * 2 ** zoom + height / 2];
};

const DRAWING = { ...CENTRE, width: 60, height: 40, rotation: 30 };
/** The drawing's four corners on the screen: its width and height in metres at that zoom, turned about its middle. */
function cornersOnScreen(zoom, size) {
  const perMetre = (256 * 2 ** zoom) / (2 * Math.PI * EARTH * Math.cos(DRAWING.lat * Math.PI / 180));
  const [x, y] = onScreen(DRAWING, zoom, size);
  const turn = DRAWING.rotation * Math.PI / 180;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
    const [dx, dy] = [(a * DRAWING.width * perMetre) / 2, (b * DRAWING.height * perMetre) / 2];
    return [x + dx * Math.cos(turn) - dy * Math.sin(turn), y + dx * Math.sin(turn) + dy * Math.cos(turn)];
  });
}

const DEVICES = [at(-20, -12), at(18, -8), at(4, 16)];
const WALL = [at(-25, 20), at(25, 20), at(25, -5)];
const ZONE = [at(-14, -18), at(0, -18), at(0, -6)];
const BEND = at(18, 6);

/** A project with a turned and scaled drawing, three devices, a wall, a zone and a route, at known places. */
async function designed(playwright, testInfo, label, role = "editor") {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [`Maps ${label} ${testInfo.project.name}`]);
  const member = await person(playwright, origin, { email: emailFor(label, testInfo, SPEC), name: `Maps ${label}`, projects: [{ projectId: project.id, role }] });
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const floorId = (await readWhole(admin, origin, project.id)).floors[0].id;
    const add = (item, id, values) => ({ action: "add", item, id, floorId, values });
    const ids = DEVICES.map(() => crypto.randomUUID());
    const changes = [
      add("placement", floorId, { ...DRAWING, opacity: 0.75, visible: true, locked: false, name: "Ground", filename: "Ground.png", sourcePdf: null }),
      ...DEVICES.map((place, index) => add("device", ids[index], { ...camera(`Camera ${index + 1}`, 0), ...place })),
      add("obstruction", crypto.randomUUID(), { ...wall("Yard wall", 0), points: WALL }),
      add("zone", crypto.randomUUID(), { name: "Entrance", type: "entrance", targetLevel: null, targetPercent: 90, points: ZONE }),
      add("route", crypto.randomUUID(), { name: "Riser", fromDeviceId: ids[0], toDeviceId: ids[1], via: [BEND], cableType: "cat6", slackPercent: 10 }),
    ];
    const reply = await admin.post(`${origin}${CHANGE_PATH}`, { headers: { origin, ...APP }, data: { projectId: project.id, accountId, operationId: `${new Date().toISOString().slice(0, 19)}Z.${crypto.randomUUID()}`, changes } });
    expect(reply.status(), `the design is saved through the API ${await reply.text()}`).toBe(200);
  } finally {
    await admin.dispose();
  }
  return { origin, project, member };
}

/** Everything the store holds of `project`, with each item's version. */
async function held(playwright, origin, project) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    return (await readWhole(admin, origin, project.id)).items;
  } finally {
    await admin.dispose();
  }
}

// ----- The providers of pictures, answered here. -----

const HOSTS = { street: "tile.openstreetmap.org", aerial: "basemap.nationalmap.gov", closer: "imagery.nationalmap.gov" };
const PICTURE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mN8/59BDwAIYQMrsDRWZAAAAABJRU5ErkJggg==", "base64");

/**
 * Answers every provider of pictures. `away(source, count)` makes the next pictures of `source` fail: all of them, or the
 * first `count` addresses, which then fail for as long as the provider is told nothing else. `back(source)` answers all.
 * `asked` holds every address, and `slow(source)` keeps them unanswered until `answer()`.
 */
async function providers(page) {
  const fault = { street: null, aerial: null, closer: null };
  const state = {
    asked: { street: [], aerial: [], closer: [] },
    away(source, count = Infinity) { fault[source] = { count, hit: new Set() }; },
    back(source) { fault[source] = null; },
    slow(source) { const waiting = []; fault[source] = { waiting }; return (isFailing = true) => { fault[source] = isFailing ? { count: Infinity, hit: new Set() } : null; for (const resolve of waiting) resolve(); }; },
    failed: (source) => fault[source]?.hit?.size ?? 0,
  };
  for (const [source, host] of Object.entries(HOSTS)) {
    await page.route((url) => url.hostname === host, async (route) => {
      const address = route.request().url();
      state.asked[source].push(address);
      const now = fault[source];
      if (now?.waiting) await new Promise((resolve) => now.waiting.push(resolve));
      const rule = fault[source];
      if (rule && (rule.hit.has(address) || rule.hit.size < rule.count)) {
        rule.hit.add(address);
        await route.abort().catch(() => {});
      } else await route.fulfill({ contentType: "image/png", headers: { "cache-control": "no-store" }, body: PICTURE }).catch(() => {});
    });
  }
  return state;
}

// ----- What is on the screen. -----

const tilesDone = (page) => expect.poll(() => map(page).evaluate((element) => [...element.querySelectorAll("img.leaflet-tile")].every((tile) => tile.complete))).toBe(true);
const lineSays = async (page, text) => {
  if (text) await expect(pictureLine(page)).toHaveText(new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  else await expect(pictureLine(page)).toHaveText("");
};
const zoomButton = (page, name) => page.getByRole("button", { name, includeHidden: true });
async function zoom(page, name, times = 1) {
  for (let turn = 0; turn < times; turn += 1) { await press(zoomButton(page, name)); await mapStill(page); }
}
/** Moves the map by a drag on a free part of it: a finger or mouse, as Leaflet takes it. */
async function pan(page, dx = 60, dy = 40) {
  await mapStill(page);
  const box = await map(page).boundingBox();
  const from = await map(page).evaluate((element) => {
    const area = element.getBoundingClientRect();
    for (let y = area.top + area.height * 0.7; y > area.top; y -= 12) {
      for (let x = area.left + area.width * 0.25; x < area.right - 40; x += 12) {
        const over = document.elementFromPoint(x, y);
        if (over && element.contains(over) && !over.closest(".leaflet-marker-icon, .leaflet-control, path.leaflet-interactive")) return [x, y];
      }
    }
    return null;
  });
  expect(from, `a free place to drag on, on a map ${box.width} wide`).toBeTruthy();
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(from[0] + dx / 2, from[1] + dy / 2, { steps: 4 });
  await page.mouse.move(from[0] + dx, from[1] + dy, { steps: 4 });
  await page.waitForTimeout(120);
  await page.mouse.up();
  await mapStill(page);
}
const openList = async (page) => { await press(mapList(page)); await expect(page.locator(".source-menu")).toBeVisible(); };
const chooseOwn = async (page, name) => { await openList(page); await press(page.locator(".source-menu .source-choice", { hasText: name })); };
const kind = (page, name) => pressIn(page.locator(".basemap-style"), name);
/** Goes to the centre at zoom 19, by the search for coordinates, which asks no service. */
async function toCentre(page, { lat, lng } = CENTRE) {
  await page.getByLabel("Search address or coordinates").fill(`${lat}, ${lng}`);
  await pressIn(page.locator(".map-topbar"), "Search property");
  await press(page.getByRole("button", { name: "Dismiss located property" }));
  await mapStill(page);
}
const importDrawing = async (page) => {
  await page.locator('input[type="file"][accept*="pdf"]').setInputFiles(png("Ground.png", 300, 200));
  await expect(page.locator(".physec-plan-image")).toHaveCount(1);
};

/** The corners of the drawing as its element lies in its own window, in pixels from `origin`. */
const imageCorners = (origin) => {
  const node = document.querySelector(".physec-plan-image");
  const box = node.getBoundingClientRect();
  const [x, y] = [box.left + box.width / 2 - origin[0], box.top + box.height / 2 - origin[1]];
  const [width, height] = [parseFloat(node.style.width), parseFloat(node.style.height)];
  const turn = Number(/rotate\((-?[\d.]+)deg\)/.exec(node.style.transform)[1]) * Math.PI / 180;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (a * width * Math.cos(turn) - b * height * Math.sin(turn)) / 2, y + (a * width * Math.sin(turn) + b * height * Math.cos(turn)) / 2]);
};

/** Where Leaflet's map shows the devices, the corners of the drawing, and the points of the wall, the zone and the route. */
async function ownPlaces(page) {
  await mapStill(page);
  const drawing = await map(page).locator(".leaflet-map-pane").evaluate((pane) => { const r = pane.closest(".leaflet-container").getBoundingClientRect(); return [r.left, r.top]; }).then((origin) => page.evaluate(imageCorners, origin));
  const places = await map(page).evaluate((element) => {
    const box = element.getBoundingClientRect();
    const size = [box.width, box.height];
    const middle = (node) => { const r = node.getBoundingClientRect(); return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top]; };
    const points = (selector) => [...element.querySelectorAll(selector)].flatMap((path) => {
      const matrix = path.getScreenCTM();
      return [...path.getAttribute("d").matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map(([, x, y]) => {
        const point = new DOMPoint(Number(x), Number(y)).matrixTransform(matrix);
        return [point.x - box.left, point.y - box.top];
      });
    });
    return {
      size,
      devices: [...element.querySelectorAll(".physec-device-marker")].map(middle),
      wall: points("path.physec-barrier-shape"),
      zone: points("path.physec-coverage-area"),
      route: points("path.physec-route-line"),
    };
  });
  return { ...places, drawing };
}

/** The same of Google's map, by what its stand-in was told to draw and by its own projection. */
async function googlePlaces(page) {
  const frame = await googleFrame(page);
  const drawing = await frame.evaluate(imageCorners, [0, 0]);
  const places = await frame.evaluate(() => {
    const things = window.map.drawn();
    const host = window.map.host;
    const of = (test) => things.filter(test).flatMap((thing) => thing.at);
    return {
      size: [host.clientWidth, host.clientHeight],
      devices: of((thing) => thing.kind === "Marker" && / — Camera \d$/.test(thing.title)),
      wall: of((thing) => thing.kind === "Polyline" && thing.strokeColor === "#50656d"),
      zone: of((thing) => thing.kind === "Polygon" && thing.fillColor === "#4d626a"),
      route: of((thing) => thing.kind === "Polyline" && thing.geodesic && thing.strokeColor !== "#fff"),
    };
  });
  return { ...places, drawing };
}

/** Every one of `wanted` has a point of `seen` within `within` pixels, and there is no point besides. */
function expectAt(seen, wanted, what, within = 1.5) {
  expect(seen.length, `${what}: as many points`).toBeGreaterThanOrEqual(wanted.length);
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (const point of wanted) expect(Math.min(...seen.map((other) => far(point, other))), `${what}: one at ${point.map(Math.round)}`).toBeLessThanOrEqual(within);
  for (const point of seen) expect(Math.min(...wanted.map((other) => far(point, other))), `${what}: none elsewhere than at a known place`).toBeLessThanOrEqual(within);
}

/**
 * The map shown, `on`, has the design at its known places, for a middle at the centre and `level`. Leaflet cuts lines off
 * at the edge of what is in sight, so the lines are looked at where the whole design is on the screen.
 */
async function expectDesign(page, on, level, { lines = true } = {}) {
  let shift;
  await expect(async () => {
    const seen = on === "google" ? await googlePlaces(page) : await ownPlaces(page);
    // The map's middle is known to a pixel: Leaflet works it out from whole pixels, and a zoom in doubles what that
    // leaves. What all devices are off by together is that, bounded here, and everything else is measured without it.
    // What an exchange of maps does to the middle is compared strictly, at one zoom (`expectSame`).
    shift = [0, 1].map((axis) => seen.devices.reduce((sum, point, index) => sum + point[axis] - onScreen(DEVICES[index] ?? CENTRE, level, seen.size)[axis], 0) / DEVICES.length);
    expect(Math.hypot(...shift), `${on} at ${level}: the middle is kept`).toBeLessThanOrEqual(level > 19 ? 8 : 1.5);
    const moved = (points) => points.map(([x, y]) => [x + shift[0], y + shift[1]]);
    const where = (places) => moved(places.map((place) => onScreen(place, level, seen.size)));
    expectAt(seen.devices, where(DEVICES), `${on} at ${level}, devices`);
    expectAt(seen.drawing, moved(cornersOnScreen(level, seen.size)), `${on} at ${level}, the drawing`);
    if (!lines) return;
    expectAt(seen.wall, where(WALL), `${on} at ${level}, the wall`);
    expectAt(seen.zone, where(ZONE), `${on} at ${level}, the zone`);
    expectAt(seen.route, where([DEVICES[0], BEND, DEVICES[1]]), `${on} at ${level}, the route`);
  }).toPass({ timeout: 15_000 });
  return shift;
}
/** The maps that `one` and `other` were read from at one zoom show the design at the same places, within a pixel. */
const expectSame = (one, other, what) => expect(Math.hypot(one[0] - other[0], one[1] - other[1]), what).toBeLessThanOrEqual(1.5);

async function googleShown(page) {
  await expect(frames(page)).toBeVisible();
  await expect.poll(() => inGoogle(page, () => Boolean(window.map))).toBe(true);
}
const saveKey = async (playwright, origin, key) => {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: api }, origin, SECOND);
    const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { maps } = await (await api.get(`${origin}/api/v1/settings`, { headers: APP })).json();
    const reply = await api.post(`${origin}/api/v1/settings/maps`, { headers: { origin, ...APP }, data: { accountId, version: maps.version, googleMapsKey: key } });
    expect(reply.status(), "the maps save through the API").toBe(200);
  } finally {
    await api.dispose();
  }
};
const madeKey = () => `${randomBytes(27).toString("base64url")}~zz`;

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});
test.afterEach(async ({ playwright }, testInfo) => {
  await saveKey(playwright, originOf(testInfo), null);
});

test("The drawing, the devices, a wall, a zone and a route lie at their known places on the street map, the aerial one and Google's, at several zooms and after each exchange, and nothing is saved (E07-REQ-47, 48; INV-3)", async ({ page, playwright }, testInfo) => {
  const { origin, project } = await designed(playwright, testInfo, "places");
  await providers(page);
  await standInGoogle(page);
  await saveKey(playwright, origin, madeKey());
  await signInThroughApi(page.context(), origin, await person(playwright, origin, { email: emailFor("places-two", testInfo, SPEC), name: "Maps places two", projects: [{ projectId: project.id, role: "editor" }] }));
  const changes = await changesOf(page);
  await open(page, origin, project);
  await importDrawing(page);
  await toCentre(page);
  await clearMap(page);
  const before = await held(playwright, origin, project);
  // The drawing was imported again where it was saved: nothing of that is a change.
  const sent = changes.sent.length;

  await kind(page, "Street");
  const first = await expectDesign(page, "street", 19);
  await kind(page, "Satellite");
  expectSame(await expectDesign(page, "satellite", 19), first, "street to aerial");
  await chooseGoogle(page);
  await googleShown(page);
  expect(await inGoogle(page, () => [window.map.getZoom(), window.map.type])).toEqual([19, "satellite"]);
  expectSame(await expectDesign(page, "google", 19), first, "aerial to Google");
  await kind(page, "Street");
  expectSame(await expectDesign(page, "google", 19), first, "Google's street map");
  await zoom(page, "Zoom out", 2);
  const far = await expectDesign(page, "google", 17);
  await chooseOwn(page, "OpenStreetMap");
  expectSame(await expectDesign(page, "street", 17), far, "Google to street");
  await zoom(page, "Zoom in", 3);
  const near = await expectDesign(page, "street", 20, { lines: false });
  await kind(page, "Satellite");
  expectSame(await expectDesign(page, "satellite", 20, { lines: false }), near, "street to aerial, close");

  // Google's map may stand between two zooms: the own map takes the nearest whole one, and the same middle.
  await chooseGoogle(page);
  await googleShown(page);
  await inGoogle(page, () => window.map.setZoom(18.4));
  await chooseOwn(page, "USGS Imagery");
  await expectDesign(page, "satellite", 18);
  await chooseGoogle(page);
  await googleShown(page);
  await inGoogle(page, () => window.map.setZoom(17.6));
  await chooseOwn(page, "OpenStreetMap");
  await expectDesign(page, "street", 18);

  expect(changes.sent.length, "no change was sent").toBe(sent);
  expect(await held(playwright, origin, project), "and the project is as it was").toEqual(before);
  await expect(status(page)).toHaveText("Saved");
});

test("The closest and the farthest zoom are kept from map to map, and closer than its pictures go each map enlarges the closest ones (E07-REQ-47, 49)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member } = await designed(playwright, testInfo, "closest");
  const provided = await providers(page);
  await standInGoogle(page);
  await saveKey(playwright, origin, madeKey());
  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  await importDrawing(page);
  await toCentre(page);
  await clearMap(page);
  const levelsOf = (addresses) => [...new Set(addresses.map((address) => Number(/tile\/(\d+)\/|\.org\/(\d+)\//.exec(address).slice(1).find(Boolean))))].sort((a, b) => a - b);
  const tileLevels = async () => [...new Set(await map(page).evaluate((element) => [...element.querySelectorAll("img.leaflet-tile")].map((tile) => tile.src)).then(levelsOf))];

  await kind(page, "Street");
  await zoom(page, "Zoom in", 3);
  await tilesDone(page);
  await expectDesign(page, "street", 22, { lines: false });
  expect(await tileLevels(), "the closest street pictures, enlarged").toEqual([19]);
  await kind(page, "Satellite");
  await tilesDone(page);
  await expectDesign(page, "satellite", 22, { lines: false });
  expect(await tileLevels(), "the closest aerial pictures, enlarged").toEqual([16]);
  expect(Math.max(...levelsOf(provided.asked.aerial))).toBe(16);
  expect(Math.max(...levelsOf(provided.asked.street))).toBe(19);
  await chooseGoogle(page);
  await googleShown(page);
  expect(await inGoogle(page, () => window.map.getZoom())).toBe(22);
  await expectDesign(page, "google", 22);
  await chooseOwn(page, "OpenStreetMap");
  await expectDesign(page, "street", 22, { lines: false });

  await zoom(page, "Zoom out", 19);
  await tilesDone(page);
  expect(await tileLevels()).toEqual([3]);
  await chooseGoogle(page);
  await googleShown(page);
  expect(await inGoogle(page, () => window.map.getZoom())).toBe(3);
  await chooseOwn(page, "USGS Imagery");
  await tilesDone(page);
  expect(await tileLevels()).toEqual([3]);

  // The closer aerial pictures are asked for from zoom 16 on, and not below it.
  await zoom(page, "Zoom in", 12);
  await tilesDone(page);
  const askedAtFifteen = provided.asked.closer.length;
  await pan(page);
  expect(provided.asked.closer.length, "none at zoom 15").toBe(askedAtFifteen);
  await zoom(page, "Zoom in");
  await expect.poll(() => provided.asked.closer.length).toBeGreaterThan(askedAtFifteen);
  const { pathname, searchParams } = new URL(provided.asked.closer.at(-1));
  expect([pathname.endsWith("/exportImage"), searchParams.get("f"), searchParams.get("bbox").split(",").length]).toEqual([true, "image", 4]);
});

test("During an alignment the drawing and the plan's points lie at the same places on each map, and the alignment goes on (E07-REQ-48)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member } = await designed(playwright, testInfo, "aligning");
  await providers(page);
  await standInGoogle(page);
  await saveKey(playwright, origin, madeKey());
  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  await importDrawing(page);
  await toCentre(page);
  await kind(page, "Street");
  await press(page.locator(".plan-select"));
  await press(page.getByRole("button", { name: "Two-point alignment" }));
  await mapStill(page);
  await expect(mapList(page)).toHaveText("USGS Imagery");
  const picked = () => map(page).locator(".physec-alignment-point").evaluateAll((nodes) => nodes.map((node) => { const r = node.getBoundingClientRect(); const m = node.closest(".leaflet-container").getBoundingClientRect(); return [r.left + r.width / 2 - m.left, r.top + r.height / 2 - m.top]; }));
  const drawn = await ownPlaces(page);
  const box = await map(page).boundingBox();
  const inside = (corners, [u, v]) => [0, 1].map((axis) => corners[0][axis] + u * (corners[1][axis] - corners[0][axis]) + v * (corners[3][axis] - corners[0][axis]));
  for (const point of [[0.3, 0.4], [0.7, 0.6]]) {
    const [x, y] = inside(drawn.drawing, point);
    await page.mouse.click(box.x + x, box.y + y);
    await page.waitForTimeout(350);
  }
  await expect(map(page).locator(".physec-alignment-point")).toHaveCount(2);
  const points = await picked();
  const corners = (await ownPlaces(page)).drawing;
  const same = async (seen, what) => { expectAt(seen.drawing, corners, `${what}, the drawing`); };
  await kind(page, "Street");
  await same(await ownPlaces(page), "street");
  expectAt(await picked(), points, "street, the plan's points");
  await chooseGoogle(page);
  await googleShown(page);
  await expect(async () => {
    await same(await googlePlaces(page), "Google");
    expectAt(await inGoogle(page, () => window.map.drawn().filter((thing) => /^Plan point/.test(thing.title)).flatMap((thing) => thing.at)), points, "Google, the plan's points");
  }).toPass();
  await chooseOwn(page, "USGS Imagery");
  await same(await ownPlaces(page), "aerial again");
  expectAt(await picked(), points, "aerial again, the plan's points");
  await expect(page.getByRole("button", { name: /Match building/ })).toBeEnabled();
  // The alignment is made on the aerial map, and says there too where its pictures are, at both widths (E07-REQ-54, 55).
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: width === 375 ? 667 : 800 });
    await expect(page.locator(".alignment-imagery-note")).toHaveText(NOTE);
    expect(await uncovered(page.locator(".alignment-imagery-note")), `${width}: where the pictures are`).toBe(true);
    await expect(page.locator(".leaflet-control-attribution")).toContainText("USGS The National Map");
    expect(await uncovered(page.locator(".leaflet-control-attribution").getByRole("link", { name: "USGS The National Map" })), `${width}: the aerial credit`).toBe(true);
    await expect(page.locator(".canvas-note")).toBeHidden();
  }
  await chooseOwn(page, "OpenStreetMap");
  await expect(page.locator(".alignment-imagery-note")).toHaveCount(0);
});

test("The street map away from the start: the line names it and offers the list of maps, the design is whole and takes edits; it comes back, goes away while the map is moved, and is said again after it was dismissed (E07-REQ-46, 51, 52; INV-5)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member } = await designed(playwright, testInfo, "street-away", "editor");
  const provided = await providers(page);
  provided.away("street");
  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  await importDrawing(page);
  await lineSays(page, STREET_LINE);
  await toCentre(page);
  await lineSays(page, STREET_LINE);
  // No pictures at all: the design is there, and a device can be moved and is saved.
  await clearMapPanels(page);
  await expectDesign(page, "street", 19);
  await pressTool(page, "Camera");
  const spot = await freeOnMap(page);
  await page.mouse.click(...spot);
  await expect(page.locator(".physec-device-marker")).toHaveCount(4);
  await expect(status(page)).toHaveText("Saved");
  await pressTool(page, "Select");
  await clearMapPanels(page);
  expect(provided.asked.aerial.length + provided.asked.closer.length, "no other provider was asked").toBe(0);

  await expect(pictureLine(page).getByRole("button", { name: "Choose another map" })).toBeVisible();
  // By the mouse, where the button is: nothing lies over it.
  await pictureLine(page).getByRole("button", { name: "Choose another map" }).click();
  await expect(page.locator(".source-menu")).toBeVisible();
  await expect(mapList(page)).toBeFocused();
  await press(mapList(page));
  await expect(page.locator(".source-menu")).toHaveCount(0);

  // Back again: the pictures that failed are asked for when the map is next moved, and the line goes when all have come.
  provided.back("street");
  await lineSays(page, STREET_LINE);
  await pan(page);
  await lineSays(page, null);
  expect(await map(page).evaluate((element) => [...element.querySelectorAll("img.leaflet-tile")].filter((tile) => !tile.classList.contains("leaflet-tile-loaded") || !tile.naturalWidth).length), "every picture that failed has come and is shown").toBe(0);

  // Away while the map is moved.
  provided.away("street");
  // Far enough for a column of new pictures, on a phone's width too.
  for (let turn = 0; turn < 3; turn += 1) await pan(page, 220, 0);
  await lineSays(page, STREET_LINE);

  // Dismissed: gone for as long as the map stands, and said again for a failure after it moved.
  await pictureLine(page).getByRole("button", { name: "Dismiss map message" }).click();
  await lineSays(page, null);
  await expect(mapList(page)).toBeFocused();
  await page.waitForTimeout(600);
  await lineSays(page, null);
  await pan(page, -40, 0);
  await lineSays(page, STREET_LINE);
  provided.back("street");
  await zoom(page, "Zoom out");
  await lineSays(page, null);
});

test("Three pictures missing say nothing, four the line; a provider that does not answer says nothing until it fails (E07-REQ-51)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member } = await designed(playwright, testInfo, "counted");
  const provided = await providers(page);
  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  await toCentre(page);
  await zoom(page, "Zoom out", 2);
  await tilesDone(page);
  await lineSays(page, null);
  // Aerial pictures at zoom 14 fill the map with more than four of them.
  await kind(page, "Satellite");
  await zoom(page, "Zoom out", 3);
  await tilesDone(page);
  await kind(page, "Street");
  await tilesDone(page);
  const inSight = await map(page).evaluate((element) => {
    const area = element.getBoundingClientRect();
    return [...element.querySelectorAll("img.leaflet-tile")].filter((tile) => { const r = tile.getBoundingClientRect(); return r.right > area.left && r.left < area.right && r.bottom > area.top && r.top < area.bottom; }).length;
  });
  expect(inSight, "enough pictures in sight to tell three from four").toBeGreaterThanOrEqual(4);

  provided.away("aerial", 3);
  await kind(page, "Satellite");
  await expect.poll(() => provided.failed("aerial")).toBe(3);
  await tilesDone(page);
  await page.waitForTimeout(300);
  await lineSays(page, null);
  await kind(page, "Street");
  provided.away("aerial", 4);
  await kind(page, "Satellite");
  await lineSays(page, AERIAL_LINE);
  await expect(pictureLine(page).getByRole("button", { name: "Use street map" })).toBeVisible();
  // Another map: the line goes with the one it was about.
  await press(pictureLine(page).getByRole("button", { name: "Use street map" }));
  await expect(mapList(page)).toHaveText("OpenStreetMap");
  await expect(mapList(page)).toBeFocused();
  await lineSays(page, null);

  // Slow is not missing.
  provided.back("aerial");
  const answer = provided.slow("aerial");
  await kind(page, "Satellite");
  await page.waitForTimeout(700);
  await lineSays(page, null);
  answer();
  await lineSays(page, AERIAL_LINE);
  // Pressing for the map that is shown takes nothing away.
  await kind(page, "Satellite");
  await lineSays(page, AERIAL_LINE);
});

test("The closer aerial pictures alone missing are said as that; they come back, and below zoom 16 none are asked for (E07-REQ-51, 52)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member } = await designed(playwright, testInfo, "closer");
  const provided = await providers(page);
  provided.away("closer");
  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  await toCentre(page);
  await kind(page, "Satellite");
  await lineSays(page, CLOSER_LINE);
  await expect(page.locator(".canvas-note")).toContainText(NOTE);
  await press(pictureLine(page).getByRole("button", { name: "Dismiss map message" }));
  await lineSays(page, null);
  await pan(page);
  await lineSays(page, CLOSER_LINE);
  provided.back("closer");
  await pan(page);
  await lineSays(page, null);
  provided.away("closer");
  await pan(page);
  await lineSays(page, CLOSER_LINE);
  await zoom(page, "Zoom out", 4);
  await lineSays(page, null);
  // The aerial ones away and the closer ones come: the closer picture takes nothing of the line about the others.
  const come = provided.slow("closer");
  provided.away("aerial");
  await toCentre(page, { lat: CENTRE.lat + 0.05, lng: CENTRE.lng });
  await lineSays(page, AERIAL_LINE);
  const answered = page.waitForResponse((response) => new URL(response.url()).hostname === HOSTS.closer);
  come(false);
  await answered;
  await page.waitForTimeout(400);
  await lineSays(page, AERIAL_LINE);
  await toCentre(page);
  provided.back("aerial");
  provided.away("closer");
  await zoom(page, "Zoom out", 4);
  // Both away: one line, about the aerial pictures, and not that the coarser ones are shown.
  provided.away("aerial");
  await zoom(page, "Zoom in", 2);
  await zoom(page, "Zoom out", 2);
  await zoom(page, "Zoom out", 2);
  await lineSays(page, AERIAL_LINE);
  await expect(pictureLine(page)).not.toContainText(CLOSER_LINE);
});

test("What becomes of one provider's pictures takes away no line about Google Maps, nor Google's about them; each is dismissed by itself (E07-REQ-53)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member } = await designed(playwright, testInfo, "two");
  const provided = await providers(page);
  const google = { blocked: true, body: null };
  await standInGoogle(page);
  await page.route((url) => url.hostname === "maps.googleapis.com", async (route) => {
    if (google.blocked) await route.abort();
    else await route.fallback();
  });
  await saveKey(playwright, origin, madeKey());
  await signInThroughApi(page.context(), origin, member);
  provided.away("street");
  await open(page, origin, project);
  await toCentre(page);
  await lineSays(page, STREET_LINE);
  await chooseGoogle(page);
  await expect(googleLine(page)).toContainText(FAILED);
  await lineSays(page, STREET_LINE);
  // The street pictures come again: their line goes, Google's stays.
  provided.back("street");
  await pan(page);
  await lineSays(page, null);
  await expect(googleLine(page)).toContainText(FAILED);
  // The aerial pictures fail: their line, beside Google's; and the other way round when Google's is dismissed.
  provided.away("aerial");
  provided.away("closer");
  await kind(page, "Satellite");
  await lineSays(page, AERIAL_LINE);
  await expect(googleLine(page)).toContainText(FAILED);
  await expectAccessible(page, ".map-lines");
  await press(page.getByRole("button", { name: "Dismiss Google Maps message" }));
  await expect(googleLine(page)).toHaveText("");
  await lineSays(page, AERIAL_LINE);

  // A key that Google refuses, and then pictures of the map it goes back to.
  google.blocked = false;
  await chooseGoogle(page);
  await googleShown(page);
  await lineSays(page, null);
  await inGoogle(page, () => { setTimeout(window.gm_authFailure, 0); });
  await expect(googleLine(page)).toContainText(REFUSED);
  await lineSays(page, AERIAL_LINE);
  await press(pictureLine(page).getByRole("button", { name: "Dismiss map message" }));
  await lineSays(page, null);
  await expect(googleLine(page)).toContainText(REFUSED);
});

test("The choice of map is the open page's own: another person's page shows the street map, and so does a reload; the project file holds nothing of it (E07-REQ-46, 50)", async ({ page, playwright, browser }, testInfo) => {
  const { origin, project, member } = await designed(playwright, testInfo, "own-choice");
  await providers(page);
  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  await withoutChecks(page);
  await expect(mapList(page)).toHaveText("OpenStreetMap");
  await kind(page, "Satellite");
  await expect(mapList(page)).toHaveText("USGS Imagery");

  const viewer = await browser.newContext({ ignoreHTTPSErrors: true, viewport: page.viewportSize() });
  await stayLocal(viewer);
  const other = await viewer.newPage();
  const second = await providers(other);
  await signInThroughApi(viewer, origin, await person(playwright, origin, { email: emailFor("own-viewer", testInfo, SPEC), name: "Maps own viewer", projects: [{ projectId: project.id, role: "viewer" }] }));
  await open(other, origin, project);
  await expect(mapList(other)).toHaveText("OpenStreetMap");
  await expect(other.locator(".leaflet-control-attribution")).toContainText("OpenStreetMap");
  // A Viewer, with no key saved: OpenStreetMap's pictures, and no other provider's.
  await expect.poll(() => second.asked.street.length).toBeGreaterThan(0);
  expect([second.asked.aerial.length, second.asked.closer.length]).toEqual([0, 0]);
  await viewer.close();

  await pressIn(page.locator(".app-header"), "Export");
  const download = page.waitForEvent("download");
  await openWindow(page).getByRole("button", { name: "Download editable project (JSON)" }).click();
  expect(readFileSync(await (await download).path(), "utf8")).not.toMatch(/satellite|mapStyle|basemap|USGS|OpenStreetMap|google/i);
  await page.reload();
  await expect(mapList(page)).toHaveText("OpenStreetMap");
});

/** Nothing of the app lies over the middle of `locator`. */
const uncovered = (locator) => locator.evaluate((element) => {
  // A line that takes no press is not found at a point: it is given presses for the look.
  element.style.pointerEvents = "auto";
  const box = element.getBoundingClientRect();
  const over = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  return box.width > 0 && box.height > 0 && box.bottom <= window.innerHeight && (element === over || element.contains(over));
});

test("The credit of every map and the line about the aerial pictures are in sight at 1280 and 375; the line about missing pictures is whole, by keyboard too, and leaves the map in reach (E07-REQ-51, 54, 55; axe)", async ({ page, playwright }, testInfo) => {
  const { origin, project, member } = await designed(playwright, testInfo, "in-sight");
  const provided = await providers(page);
  await standInGoogle(page);
  await saveKey(playwright, origin, madeKey());
  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  await toCentre(page);
  // A place of its own for each case: a picture that the browser still holds would not be asked for again.
  let spot = 0;
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: width === 375 ? 667 : 800 });
    await clearMapPanels(page);
    await mapStill(page);
    // A phone's coverage card lies over the top of the map, the search field with it, with or without a line: it is put
    // away, so that what is measured is the line.
    const eye = page.getByRole("button", { name: "Hide camera coverage" });
    if (width === 375 && (await eye.count())) await press(eye.first());
    await kind(page, "Street");
    const credit = page.locator(".leaflet-control-attribution");
    await expect(credit).toContainText("OpenStreetMap");
    expect(await uncovered(credit.getByRole("link", { name: "OpenStreetMap" })), `${width}: the street credit`).toBe(true);
    await expect(page.locator(".canvas-note")).not.toContainText(NOTE);
    await kind(page, "Satellite");
    await expect(credit).toContainText("USGS The National Map");
    expect(await uncovered(credit.getByRole("link", { name: "USGS The National Map" })), `${width}: the aerial credit`).toBe(true);
    await expect(page.locator(".imagery-source-note")).toHaveText(NOTE);
    expect(await uncovered(page.locator(".imagery-source-note")), `${width}: where the pictures are`).toBe(true);
    // Google writes its credit along the foot of its own map: nothing of the app lies over that strip.
    await chooseGoogle(page);
    await googleShown(page);
    await expect(page.locator(".imagery-source-note")).toHaveCount(0);
    const covered = await map(page).page().evaluate(() => {
      const box = document.querySelector(".map-viewport").getBoundingClientRect();
      const over = [];
      for (let x = box.left + 2; x < box.right - 2; x += 8) for (const y of [box.bottom - 2, box.bottom - 12, box.bottom - 22]) {
        const found = document.elementFromPoint(x, y);
        if (found?.tagName !== "IFRAME") over.push(`${Math.round(x - box.left)},${Math.round(box.bottom - y)}`);
      }
      return over;
    });
    expect(covered, `${width}: Google's own credit has the foot of the map`).toEqual([]);
    await chooseOwn(page, "OpenStreetMap");

    for (const [source, line, name, offer] of [["street", STREET_LINE, "OpenStreetMap", "Choose another map"], ["aerial", AERIAL_LINE, "USGS Imagery", "Use street map"], ["closer", CLOSER_LINE, "USGS Imagery", "Use street map"]]) {
      for (const each of ["street", "aerial", "closer"]) provided.back(each);
      await chooseOwn(page, source === "street" ? "USGS Imagery" : "OpenStreetMap");
      provided.away(source);
      await chooseOwn(page, name);
      spot += 1;
      await toCentre(page, { lat: CENTRE.lat + spot * 0.05, lng: CENTRE.lng });
      await lineSays(page, line);
      await expectWholeButtons(pictureLine(page), "button");
      await expectSharedClasses(page, { within: ".map-picture-line" });
      await expectAccessible(page, ".map-lines");
      const sizes = await pictureLine(page).evaluate((element) => {
        const area = document.querySelector(".map-viewport").getBoundingClientRect();
        const box = element.firstElementChild.getBoundingClientRect();
        return { share: (box.width * box.height) / (area.width * area.height) };
      });
      expect(sizes.share, `${width}, ${source}: the line takes little of the map`).toBeLessThan(0.25);
      // What the work is done with is not under it: the search, the street and satellite switch, the tools and the zoom.
      for (const control of [page.getByLabel("Search address or coordinates"), page.locator(".basemap-style button").first(), page.getByRole("button", { name: "Select tool" }), zoomButton(page, "Zoom in")]) {
        expect(await uncovered(control), `${width}, ${source}: ${await control.getAttribute("aria-label") ?? await control.textContent()} stays in reach`).toBe(true);
      }
      // By the keyboard alone: the offer is a button that Enter presses, and so is the dismissing.
      const button = pictureLine(page).getByRole("button", { name: offer });
      await button.focus();
      await expect(button).toBeFocused();
      await page.keyboard.press("Enter");
      if (source === "street") {
        await expect(page.locator(".source-menu")).toBeVisible();
        await expect(mapList(page)).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(page.locator(".source-menu")).toHaveCount(0);
        await pictureLine(page).getByRole("button", { name: "Dismiss map message" }).focus();
        await page.keyboard.press("Enter");
      }
      await lineSays(page, null);
      await expect(mapList(page)).toBeFocused();
    }
  }
});

test("By a finger, on a phone's screen: the line is dismissed by a tap and what is under it is reached again (E07-REQ-51)", async ({ playwright, browser }, testInfo) => {
  const { origin, project, member } = await designed(playwright, testInfo, "finger");
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
  await stayLocal(context);
  const page = await context.newPage();
  const provided = await providers(page);
  provided.away("street");
  await signInThroughApi(context, origin, member);
  await open(page, origin, project);
  await toCentre(page);
  await lineSays(page, STREET_LINE);
  const dismiss = pictureLine(page).getByRole("button", { name: "Dismiss map message" });
  const box = await pictureLine(page).locator(".map-error").boundingBox();
  // The words are in sight, over the coverage card that a phone has at that place.
  await expect(page.locator(".coverage-map-card")).toBeVisible();
  expect(await uncovered(pictureLine(page).locator(".map-error > span")), "nothing lies over the line").toBe(true);
  // A place that the line covered, and that nothing else of the app covers once it is gone.
  await dismiss.tap();
  await lineSays(page, null);
  // Away from every marker: a finger's tap goes to a target close by.
  const under = await page.evaluate(({ x, y, width, height }) => {
    const markers = [...document.querySelectorAll(".leaflet-marker-icon, .physec-device-marker span")].map((node) => node.getBoundingClientRect());
    for (let top = y + 8; top < y + height; top += 8) for (let left = x + width - 16; left > x; left -= 16) {
      const over = document.elementFromPoint(left, top);
      if (over?.closest(".leaflet-container") && !over.closest(".leaflet-control, path.leaflet-interactive") && markers.every((m) => left < m.left - 24 || left > m.right + 24 || top < m.top - 24 || top > m.bottom + 24)) return [left, top];
    }
    return null;
  }, box);
  expect(under, "the map is there again").toBeTruthy();
  // A finger places a device where the line was.
  await press(page.getByRole("toolbar", { name: "Map drawing tools" }).getByRole("button", { name: "Camera tool" }));
  await clearMapPanels(page);
  await page.touchscreen.tap(...under);
  await expect(page.locator(".physec-device-marker")).toHaveCount(4);
  await context.close();
});

/** On a phone the project panel and the properties lie over the map. */
async function clearMapPanels(page) {
  for (const name of ["Project & layers", "Properties"]) {
    const panel = page.getByRole("button", { name, exact: true });
    if ((await panel.isVisible()) && (await panel.getAttribute("aria-pressed")) === "true") await panel.click();
  }
}
/** A place of the map with nothing over it. */
async function freeOnMap(page) {
  await mapStill(page);
  return map(page).evaluate((element) => {
    const box = element.getBoundingClientRect();
    for (let y = box.top + box.height * 0.6; y < box.bottom - 60; y += 10) for (let x = box.left + box.width * 0.3; x < box.right - 60; x += 10) {
      const over = document.elementFromPoint(x, y);
      if (over && element.contains(over) && !over.closest(".leaflet-marker-icon, .leaflet-control, path.leaflet-interactive")) return [x, y];
    }
    return null;
  });
}
