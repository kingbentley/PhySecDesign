import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { person, secondServerProjects, setUpSecondServer, signInThroughApi, stayLocal } from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor } from "./two-step-helpers.mjs";
import { png } from "./drawing-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { expectWholeButtons } from "./whole-buttons.mjs";
import { answered, changesOf, drawWall, handle, lines, open, setRole, signInAgain, status, store, withoutChecks } from "./wall-helpers.mjs";
import { chooseGoogle, clearMap, clickMap, field, freePlace, inspector, mapStill, press, pressIn, pressTool, sidebar, standInGoogle } from "./workspace-helpers.mjs";

// The search at the top of the map (version 6 story 2.7, part 2; E07-REQ-29 to 45), against the real built Worker. The
// address service is a stand-in answered here: no request leaves the computer. Every address is made up.

test.describe.configure({ timeout: 240_000 });
test.use({ actionTimeout: 20_000, trace: "off" });

const SPEC = "propsearch";
const DISCLOSURE = "An address is sent to Photon, a public address service. Coordinates are not sent.";
const UNREADABLE = "Write coordinates as latitude, longitude in decimal degrees, for example 41.8898, -87.6366. Nothing was sent.";
const RANGE = "Latitude must be between -85 and 85, and longitude between -180 and 180. Nothing was sent.";
const SEARCHING = "Searching addresses…";
const LINES = {
  busy: "Address search is busy. Wait a moment and try again.",
  timeout: "Address search did not answer in time. Try again, or enter coordinates.",
  unreachable: "Address search could not be reached. Check your connection, or enter coordinates.",
  unavailable: "Address search is not available right now. Try again later, or enter coordinates.",
  unusable: "Address search answered something that cannot be used. Try again, or enter coordinates.",
};

const originOf = (testInfo) => signInServers(testInfo.project.name)[1].origin;
const searchField = (page) => page.getByLabel("Search address or coordinates");
const searchButton = (page) => page.getByRole("button", { name: "Search property", exact: true });
const results = (page) => page.locator(".address-results");
const choices = (page) => results(page).locator(".search-result");
const found = (page) => page.locator(".property-found");
const errorLine = (page) => page.locator(".search-error");
const disclosure = (page) => page.locator(".search-disclosure");
const box = (page) => page.locator(".address-search");
const pressed = (page, tool) => page.getByRole("button", { name: `${tool} tool`, exact: true, includeHidden: true });

const place = (name, lat, lng, properties = {}) => ({ geometry: { type: "Point", coordinates: [lng, lat] }, properties: { name, ...properties } });
const HALL = place("Made-up Hall", 41.8901, -87.6366, { street: "Example Street", housenumber: "1", city: "Springfield" });

/**
 * Answers the address service. `asked` holds each request; while `holding` is true one waits for `release()`; `answer`
 * is what a request gets, a list of features or a function of the route.
 */
async function photon(page) {
  const state = { asked: [], holding: false, waiting: [], answer: [HALL] };
  await page.route((url) => url.hostname === "photon.komoot.io", async (route) => {
    state.asked.push(route.request());
    const answer = state.answer;
    if (state.holding) await new Promise((resolve) => state.waiting.push(resolve));
    if (typeof answer === "function") return answer(route).catch(() => {});
    return route.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ features: answer }) }).catch(() => {});
  });
  state.release = () => { state.holding = false; for (const resolve of state.waiting.splice(0)) resolve(); };
  return state;
}

/** Every request the page makes from here on: its address, decoded, and its body. */
function recorded(page) {
  const all = [];
  page.context().on("request", (request) => {
    let address = request.url();
    try { address = decodeURIComponent(address.replace(/\+/g, " ")); } catch { /* as it is */ }
    all.push({ url: request.url(), text: `${address}\n${request.postData() ?? ""}\n${JSON.stringify(request.headers())}` });
  });
  return all;
}

async function openAs(page, playwright, testInfo, label, role = "editor", name = `Search ${label} ${testInfo.project.name}`) {
  const origin = originOf(testInfo);
  const [project] = await secondServerProjects(playwright, origin, [name]);
  const member = await person(playwright, origin, { email: emailFor(label, testInfo, SPEC), name: `Search ${label}`, projects: [{ projectId: project.id, role }] });
  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  return { origin, project, member };
}

/** Types `text` and presses Enter, as a person at a keyboard does; on a phone an open panel is closed first. */
async function search(page, text) {
  await searchField(page).fill(text);
  await searchField(page).press("Enter");
}
/** The tile of the own map's zoom 19 that holds a place: it is asked for when the place comes into view. */
const tileOf = (lat, lng) => {
  const many = 2 ** 19;
  const x = Math.floor(((lng + 180) / 360) * many);
  const radians = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(radians) + 1 / Math.cos(radians)) / Math.PI) / 2) * many);
  return `/19/${x}/${y}.png`;
};
/** What the screen reader is told from here on, each time something new comes into a live place. */
async function hear(page) {
  await page.evaluate(() => {
    window.heard = [];
    const places = [document.querySelector(".search-said"), document.querySelector(".search-error")];
    window.hearing?.disconnect();
    window.hearing = new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) if (node.textContent) window.heard.push(node.textContent);
    });
    for (const one of places) window.hearing.observe(one, { childList: true, subtree: true });
  });
  return () => page.evaluate(() => window.heard.splice(0));
}
/** Where the first point of the wall being drawn, or of the device, lies on the page. */
const boxOf = async (locator) => { const { x, y } = await locator.boundingBox(); return [Math.round(x), Math.round(y)]; };

test.beforeEach(async ({ request, context }, testInfo) => {
  await stayLocal(context);
  const [first, second] = signInServers(testInfo.project.name);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

test("A wall half drawn, coordinates and Enter: the map moves, the wall is finished, and nothing was sent outside; coordinates in any form are read or answered and never sent (E07-REQ-29, 31 to 35; INV-3, INV-4)", async ({ page, playwright }, testInfo) => {
  const stand = await photon(page);
  const all = recorded(page);
  await openAs(page, playwright, testInfo, "coords");
  const changes = await changesOf(page);
  await pressTool(page, "Wall");
  await clickMap(page, [0.35, 0.55], [0.6, 0.65]);
  await expect(handle(page, 2)).toHaveCount(1);
  await clearMap(page);
  await mapStill(page);
  const before = await boxOf(handle(page, 1));

  await expect(disclosure(page)).toBeHidden();
  await searchField(page).focus();
  await expect(disclosure(page)).toHaveText(DISCLOSURE);
  await expect(disclosure(page)).toBeVisible();
  await expect(searchField(page)).toHaveAccessibleDescription(DISCLOSURE);
  await searchField(page).blur();
  await expect(disclosure(page)).toBeHidden();

  await search(page, "41.8899, -87.6368");
  await expect(found(page)).toContainText("41.8899, -87.6368");
  await expect(found(page).locator(".search-credit")).toHaveCount(0);
  await mapStill(page);
  await expect.poll(() => boxOf(handle(page, 1)), "the map has moved").not.toEqual(before);
  await expect(pressed(page, "Wall")).toHaveAttribute("aria-pressed", "true");
  await expect(handle(page, 2)).toHaveCount(1);
  expect(changes.sent, "a search sends no change").toEqual([]);
  await answered(page, () => pressIn(inspector(page), "Save wall"));
  await expect(lines(page)).toHaveCount(1);

  // Far places, so that their digits are nowhere else on the page.
  const typed = [
    "47°53'23\"N 91°38'12\"W", "47 degrees 53 minutes N", "47,8898 -91,6366", "47.2,", "47.1, 91.2, 13", "-47.8 S, 91 W", "geo:47.8898,-91.6366",
    "https://maps.google.com/?q=47.8898,-91.6366", "maps.app.goo.gl/MadeUp471", "47.8898, -91.6366 office", "gate at 47.889, -91.636",
    "47 53 23 N 91 38 12 W", "lat 47.88 lon -91.63", "N 47° 53.390' W 091° 38.196'", "４７．８８９８　Ｎ",
  ];
  for (const text of typed) {
    await search(page, text);
    await expect(errorLine(page), text).toHaveText(UNREADABLE);
    await expect(found(page), text).toHaveCount(0);
    await expect(results(page), text).toHaveCount(0);
    await pressIn(box(page), "Search property");
  }
  for (const text of ["86, 10", "10, 181", "N 90 E 10"]) {
    await search(page, text);
    await expect(errorLine(page), text).toHaveText(RANGE);
  }
  for (const text of ["N 47.8898 W 91.6366", "91.6366W 47.8898N", "(47.8898°, -91.6366°)", "+47.8898 -91.6366"]) {
    const tile = tileOf(47.8898, -91.6366);
    const asked = all.filter(({ url }) => url.endsWith(tile)).length;
    await search(page, "41.8899, -87.6368");
    await mapStill(page);
    await search(page, text);
    await expect(found(page), text).toContainText("Coordinates");
    await expect.poll(() => all.filter(({ url }) => url.endsWith(tile)).length, `${text}: the place came into view`).toBeGreaterThan(asked);
  }
  expect(stand.asked, "no request to the address service").toHaveLength(0);
  const digits = /47[.,]\s?[0-9]|91[.,]\s?[0-9]|47°|47 53|47 degrees|MadeUp471|４７/;
  expect(all.filter(({ text }) => digits.test(text)).map(({ url }) => url), "no request holds what was typed").toEqual([]);
  await expect(status(page)).toHaveText("Saved");
});

test("A made-up address is asked once, by GET, with three values, no cookie and no path; five places at most are listed and the map moves when one is chosen; none is said (E07-REQ-29, 30, 38, 39, 44)", async ({ page, playwright }, testInfo) => {
  const stand = await photon(page);
  const all = recorded(page);
  const { origin, project, member } = await openAs(page, playwright, testInfo, "address");
  const changes = await changesOf(page);
  stand.answer = [HALL, HALL, place("Broken", 999, 0), ...[1, 2, 3, 4, 5].map((n) => place(`Made-up Hall ${n}`, 42 + n / 1000, -88, { city: "Springfield" }))];
  const text = "12 Made-up Lane, Springfield";
  await searchField(page).click();
  await searchField(page).pressSequentially(text);
  await searchField(page).blur();
  await searchField(page).focus();
  expect(stand.asked, "nothing while typing, or on leaving the field").toHaveLength(0);
  stand.holding = true;
  await searchField(page).press("Enter");
  await searchField(page).press("Enter");
  await expect(page.locator(".search-status")).toHaveText(SEARCHING);
  await expect(searchButton(page)).toHaveAttribute("aria-disabled", "true");
  await press(searchButton(page));
  stand.release();
  await expect(choices(page)).toHaveCount(5);
  await expect(choices(page).first()).toContainText("Made-up Hall");
  await expect(choices(page).first()).toContainText("1 Example Street, Springfield");
  expect(stand.asked, "one request").toHaveLength(1);
  const request = stand.asked[0];
  const url = new URL(request.url());
  expect([request.method(), url.origin + url.pathname, [...url.searchParams], request.postData()])
    .toEqual(["GET", "https://photon.komoot.io/api/", [["q", text], ["limit", "5"], ["lang", "en"]], null]);
  const headers = await request.allHeaders();
  expect([headers.cookie, headers.authorization]).toEqual([undefined, undefined]);
  for (const name of ["origin", "referer"]) if (headers[name]) expect(headers[name].replace(/\/$/, ""), name).toBe(origin);
  const sent = JSON.stringify(headers) + decodeURIComponent(request.url());
  for (const private_ of [project.id, project.name, member.email, member.name]) expect(sent.includes(private_)).toBe(false);
  expect(all.filter((one) => one.text.includes("Made-up Lane")).map(({ url: asked }) => new URL(asked).hostname), "to nobody else, the installation neither").toEqual(["photon.komoot.io"]);

  await expect(results(page).getByRole("link", { name: "Photon" })).toHaveAttribute("href", "https://photon.komoot.io");
  await expect(results(page).getByRole("link", { name: "© OpenStreetMap contributors" })).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
  const tile = tileOf(42.001, -88);
  expect(all.some((one) => one.url.endsWith(tile)), "the map has not moved yet").toBe(false);
  await press(choices(page).nth(1));
  await expect(found(page)).toContainText("Made-up Hall 1");
  await expect(found(page).getByRole("link", { name: "Photon" })).toHaveCount(1);
  await expect.poll(() => all.some((one) => one.url.endsWith(tile))).toBe(true);
  await expect(searchField(page)).toHaveValue(text);

  // The same words again come from memory, and the name of the place is never sent.
  await searchField(page).press("Enter");
  await expect(choices(page)).toHaveCount(5);
  expect(stand.asked).toHaveLength(1);

  stand.answer = [];
  await search(page, "Nowhere Made-up");
  await expect(results(page)).toContainText("No matching address found");
  await expect(results(page)).toContainText("Try a street number, city and postcode, or enter coordinates.");
  await expect(results(page).getByRole("link")).toHaveCount(2);
  await search(page, "12 Made-up Lane, Springfield ");
  expect(changes.sent).toEqual([]);
  await expect(status(page)).toHaveText("Saved");
});

test("The service away, slow, refusing or answering nonsense: each is said, the words and the map stay, nothing is sent again by itself, and the line goes at the next key (E07-REQ-43; INV-5)", async ({ page, playwright }, testInfo) => {
  const stand = await photon(page);
  await openAs(page, playwright, testInfo, "away");
  await withoutChecks(page);
  await drawWall(page, [0.35, 0.55], [0.6, 0.65]);
  await expect(status(page)).toHaveText("Saved");
  await clearMap(page);
  await mapStill(page);
  const before = await boxOf(page.locator("path.physec-barrier-shape"));
  await page.clock.install();
  const reply = (status_, body, type = "application/json") => (route) => route.fulfill({ status: status_, contentType: type, headers: { "access-control-allow-origin": "*" }, body });
  const cases = [
    ["no network", (route) => route.abort("internetdisconnected"), "unreachable"],
    ["403", reply(403, "no"), "unavailable"],
    ["429", reply(429, "slow down"), "busy"],
    ["500", reply(500, "{}"), "unavailable"],
    ["no JSON", reply(200, "<html>Sorry</html>", "text/html"), "unusable"],
    ["JSON without places", reply(200, '{"message":"x"}'), "unusable"],
    ["places with wrong coordinates", reply(200, JSON.stringify({ features: [place("Wrong", 999, 999)] })), "unusable"],
  ];
  let asked = 0;
  for (const [what, answer, why] of cases) {
    stand.answer = answer;
    await search(page, `Made-up street, ${what}`);
    await expect(errorLine(page), what).toHaveText(LINES[why]);
    await expect(searchField(page)).toHaveValue(`Made-up street, ${what}`);
    asked += 1;
    await page.clock.runFor(30_000);
    expect(stand.asked.length, `${what}: not sent again`).toBe(asked);
    await expect(errorLine(page), "the line stays until the next key").toHaveText(LINES[why]);
    await searchField(page).press("x");
    await expect(errorLine(page), what).toBeHidden();
  }
  stand.answer = () => new Promise(() => {});
  await search(page, "Made-up street, silent");
  await expect(page.locator(".search-status")).toBeVisible();
  await page.clock.runFor(9_000);
  await expect(page.locator(".search-status")).toBeVisible();
  await page.clock.runFor(1_100);
  await expect(errorLine(page)).toHaveText(LINES.timeout);
  expect(await boxOf(page.locator("path.physec-barrier-shape")), "the map has not moved").toEqual(before);
  await expect(status(page)).toHaveText("Saved");
});

test("An answer for words since changed, cleared or sent again is not shown; a changed floor keeps the search, and a choice then moves the floor shown, on Google's map too when it came while the answer was awaited (E07-REQ-35, 40, 41)", async ({ page, playwright }, testInfo) => {
  const stand = await photon(page);
  await standInGoogle(page);
  const { origin, project } = await openAs(page, playwright, testInfo, "late");
  await store(playwright, origin, project, ({ buildings: [building] }) => ({ action: "add", item: "floor", id: crypto.randomUUID(), buildingId: building.id, name: "Level 2" }));
  await page.reload();
  await expect(page.locator("main.workspace")).toBeVisible();
  await withoutChecks(page);
  const held = async (name, text) => {
    stand.holding = true;
    stand.answer = [place(name, 41.89, -87.63)];
    const before = stand.asked.length;
    await search(page, text);
    await expect.poll(() => stand.asked.length).toBe(before + 1);
    await expect(page.locator(".search-status")).toBeVisible();
  };
  const nothing = async () => {
    stand.release();
    await expect(results(page)).toHaveCount(0);
    await page.waitForTimeout(300);
    await expect(results(page)).toHaveCount(0);
    await expect(errorLine(page)).toBeHidden();
    await expect(found(page)).toHaveCount(0);
  };
  await held("Old Hall", "Made-up Old Road");
  await searchField(page).press("End");
  await searchField(page).press("x");
  await expect(page.locator(".search-status")).toHaveCount(0);
  await nothing();
  await held("Old Hall", "Made-up Old Road 2");
  await press(page.getByRole("button", { name: "Clear address search" }));
  await nothing();
  await expect(searchField(page)).toHaveValue("");
  // A newer search, its answer first and the older one's after it.
  await held("Older Hall", "Made-up Older Road");
  stand.holding = false;
  stand.answer = [place("Newer Hall", 41.89, -87.63)];
  await search(page, "Made-up Newer Road");
  await expect(choices(page)).toContainText(["Newer Hall"]);
  stand.release();
  await page.waitForTimeout(300);
  await expect(choices(page)).toContainText(["Newer Hall"]);

  // Another floor while the answer is awaited.
  await held("Floor Hall", "Made-up Floor Road");
  await press(page.locator(".floor-select", { hasText: "Level 2" }));
  await expect(page.locator('.floor-select[aria-current="page"]')).toContainText("Level 2");
  await expect(page.locator(".search-status")).toBeVisible();
  // And Google's map instead of the own one.
  await chooseGoogle(page);
  await expect.poll(() => page.locator("iframe[title='Google Maps security site map']").count()).toBe(1);
  await expect(page.locator(".leaflet-marker-pane")).toHaveCount(0);
  stand.release();
  await expect(choices(page)).toContainText(["Floor Hall"]);
  await press(choices(page).first());
  const frame = await (await page.locator("iframe[title='Google Maps security site map']").elementHandle()).contentFrame();
  await expect.poll(() => frame.evaluate(() => window.map.moves.slice(-2))).toEqual([["center", 41.89, -87.63], ["zoom", 19]]);
  await expect(found(page)).toContainText("Floor Hall");
  await press(page.locator(".floor-select", { hasText: "Ground floor" }));
  await expect(found(page), "the card stays across floors").toContainText("Floor Hall");
});

test("With the ruler, a zone, a route, a survey note, an alignment and a chosen device under way, a search by coordinates and by a result moves the view alone, and each can be finished (E07-REQ-35; INV-3)", async ({ page, playwright }, testInfo) => {
  const stand = await photon(page);
  stand.answer = [place("Made-up Yard", 41.88995, -87.6366)];
  await openAs(page, playwright, testInfo, "begun");
  await withoutChecks(page);
  const changes = await changesOf(page);
  await answered(page, () => page.locator('input[type="file"][accept*="pdf"]').setInputFiles(png("Ground.png", 300, 200)));
  await expect(status(page)).toHaveText("Saved");

  /** Both ways of going to a place, with `still` checked after each. No change is sent, so nothing is there to undo. */
  async function searched(still, what) {
    await clearMap(page);
    const sent = changes.sent.length;
    await search(page, "41.8899, -87.6367");
    await expect(found(page), what).toContainText("Coordinates");
    await still(`${what}, by coordinates`);
    await search(page, "Made-up Yard");
    await press(choices(page).first());
    await expect(found(page), what).toContainText("Made-up Yard");
    await still(`${what}, by a result`);
    await searchField(page).press("Escape");
    await expect(found(page)).toHaveCount(0);
    await still(`${what}, after Escape in the search`);
    await searchField(page).press("Escape");
    await still(`${what}, after a second Escape`);
    await searchField(page).fill("");
    await searchField(page).blur();
    expect(changes.sent.length, `${what}: no change sent`).toBe(sent);
  }
  const tool = async (name, what) => expect(pressed(page, name), what).toHaveAttribute("aria-pressed", "true");

  // A device chosen.
  await pressTool(page, "Camera");
  await clickMap(page, [0.5, 0.45]);
  await expect(status(page)).toHaveText("Saved");
  // A search closes a phone's open panel, so what it holds is looked at whether it is in sight or not.
  const name = inspector(page).locator("h1");
  const heading = await name.textContent();
  await searched(async (what) => {
    await expect(name, what).toHaveText(heading);
    await tool("Select", what);
  }, "a device chosen");

  // The ruler, with a measured length.
  await pressTool(page, "Measure");
  await clickMap(page, [0.3, 0.55], [0.6, 0.65]);
  const length = await page.locator(".measurement strong").textContent();
  await searched(async (what) => {
    await expect(page.locator(".measurement strong"), what).toHaveText(length);
    await tool("Measure", what);
  }, "the ruler");
  await pressIn(page.locator(".measurement"), "Clear measurement");

  // A zone begun.
  await pressTool(page, "Zone");
  await clickMap(page, [0.3, 0.5], [0.65, 0.52], [0.5, 0.68]);
  const corners = await page.locator(".physec-map-handle, .physec-barrier-handle, .physec-coverage-area-handle").count();
  expect(corners).toBeGreaterThanOrEqual(3);
  await searched(async (what) => {
    await expect(page.locator(".physec-map-handle, .physec-barrier-handle, .physec-coverage-area-handle"), what).toHaveCount(corners);
    await tool("Zone", what);
  }, "a zone");
  await answered(page, () => pressIn(inspector(page), "Save zone"));

  // A cable route begun.
  await pressTool(page, "Camera");
  await clickMap(page, [0.7, 0.62]);
  await expect(status(page)).toHaveText("Saved");
  await pressTool(page, "Cable");
  await clickMap(page, [0.3, 0.6], [0.65, 0.62]);
  const points = await page.locator(".physec-route-handle").count();
  expect(points).toBeGreaterThanOrEqual(1);
  await searched(async (what) => {
    await expect(page.locator(".physec-route-handle"), what).toHaveCount(points);
    await tool("Cable", what);
  }, "a route");
  await answered(page, () => pressIn(inspector(page), "Save route"));

  // A survey note's form, with something typed.
  await pressTool(page, "Survey");
  await clickMap(page, [0.4, 0.6]);
  await field(inspector(page), "Survey title").fill("Made-up gate");
  const surveyTool = await page.locator('[role=toolbar] button[aria-pressed="true"]').getAttribute("aria-label");
  await searched(async (what) => {
    await expect(field(inspector(page), "Survey title"), what).toHaveValue("Made-up gate");
    await expect(page.locator('[role=toolbar] button[aria-pressed="true"]'), what).toHaveAttribute("aria-label", surveyTool);
  }, "a survey note");
  await answered(page, () => pressIn(inspector(page), "Save survey note"));

  // A two-point alignment with one point picked. Where the window is narrow the field is out of sight while the
  // drawing's points are chosen (`project-drawing` covers that).
  if (await page.evaluate(() => window.innerWidth <= 850)) return;
  await press(page.locator(".app-header .brand"));
  await clearMap(page);
  await press(sidebar(page).locator(".plan-select"));
  await pressIn(inspector(page), "Two-point alignment");
  await mapStill(page);
  const at = await page.evaluate(() => {
    const plan = document.querySelector(".physec-plan-image").getBoundingClientRect();
    return [plan.left + plan.width * 0.35, plan.top + plan.height * 0.55];
  });
  await page.mouse.click(...at);
  const picked = page.locator(".alignment-points .picked");
  await expect(picked).toHaveCount(1);
  await searched(async (what) => {
    await expect(picked, what).toHaveCount(1);
    await expect(found(page).locator(".property-actions")).toBeHidden();
  }, "an alignment");
  await expect(picked).toHaveCount(1);
});

test("Escape in the field, in the results, on the card and in the list of maps closes what is open there and leaves a zone half drawn; Escape on the map does as before (E07-REQ-36)", async ({ page, playwright }, testInfo) => {
  const stand = await photon(page);
  await openAs(page, playwright, testInfo, "escape");
  await pressTool(page, "Zone");
  await clickMap(page, [0.3, 0.5], [0.65, 0.52], [0.5, 0.68]);
  const corners = page.locator(".physec-map-handle, .physec-barrier-handle, .physec-coverage-area-handle");
  const many = await corners.count();
  expect(many).toBeGreaterThanOrEqual(3);
  const zone = async (what) => {
    await expect(pressed(page, "Zone"), what).toHaveAttribute("aria-pressed", "true");
    await expect(corners, what).toHaveCount(many);
  };
  await clearMap(page);
  await searchField(page).focus();
  await page.keyboard.press("Escape");
  await zone("an empty field");
  await search(page, "Made-up Hall");
  await expect(choices(page)).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(results(page)).toHaveCount(0);
  await zone("the field over results");
  await expect(searchField(page)).toHaveValue("Made-up Hall");
  await search(page, "Made-up Hall");
  await choices(page).first().focus();
  await page.keyboard.press("Escape");
  await expect(results(page)).toHaveCount(0);
  await expect(searchField(page)).toBeFocused();
  await zone("a result");
  await search(page, "Made-up Hall");
  await choices(page).first().click();
  await expect(found(page)).toBeVisible();
  // A press on the card's own words keeps Escape in the search.
  await found(page).locator("p").click();
  await page.keyboard.press("Escape");
  await expect(found(page)).toHaveCount(0);
  await zone("the card");
  // A press of the button by mouse gives it no focus in some browsers; Escape is still the search's.
  await searchButton(page).click();
  await page.keyboard.press("Escape");
  await zone("after the button");
  stand.holding = true;
  await search(page, "Made-up Road held");
  await expect(page.locator(".search-status")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".search-status")).toHaveCount(0);
  stand.release();
  await expect(results(page)).toHaveCount(0);
  await zone("while asking");
  await page.locator(".map-source").click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".source-menu")).toHaveCount(0);
  await zone("the list of maps");
  // Outside them, as before: what was begun is given up.
  await page.mouse.click(...await freePlace(page, 0.8, 0.3));
  await page.keyboard.press("Escape");
  await expect(pressed(page, "Select")).toHaveAttribute("aria-pressed", "true");
});

test("A Viewer searches and chooses, and is offered no way to move the drawing; the role that goes while the card is shown takes those ways off it (E07-REQ-37)", async ({ page, playwright }, testInfo) => {
  await photon(page);
  const { origin, project, member } = await openAs(page, playwright, testInfo, "viewer", "editor");
  await answered(page, () => page.locator('input[type="file"][accept*="pdf"]').setInputFiles(png("Ground.png", 300, 200)));
  await expect(status(page)).toHaveText("Saved");
  await search(page, "Made-up Hall");
  await press(choices(page).first());
  await expect(found(page).locator(".property-actions button")).toHaveText(["Bring plan here", "Import plan"]);
  await setRole(playwright, origin, project, member, "viewer");
  await expect(page.getByText("View only", { exact: true })).toBeVisible();
  await expect(found(page)).toContainText("Made-up Hall");
  await expect(found(page).locator(".property-actions")).toHaveCount(0);
  await expect(found(page).locator("small")).toHaveCount(0);
  await searchField(page).press("Escape");
  await search(page, "41.8899, -87.6367");
  await expect(found(page)).toContainText("Coordinates");
  await expect(found(page).getByRole("button")).toHaveCount(1);
});

test("Sign-out while asking, another project and a covered page forget the words, the results and the earlier answers; a session that ends and comes back keeps them (E07-REQ-42)", async ({ page, playwright }, testInfo) => {
  const stand = await photon(page);
  const { origin, project, member } = await openAs(page, playwright, testInfo, "leaves");
  const [second] = await secondServerProjects(playwright, origin, [`Search second ${testInfo.project.name}`]);
  const other = await person(playwright, origin, { email: emailFor("next", testInfo, SPEC), name: "Search next", projects: [{ projectId: second.id, role: "editor" }, { projectId: project.id, role: "editor" }] });
  const text = "7 Made-up Terrace";
  const forgotten = async (what) => {
    await expect(searchField(page), what).toHaveValue("");
    await expect(page.locator(".search-panel:not(.search-error-empty)"), what).toHaveCount(0);
    const before = stand.asked.length;
    await search(page, text);
    await expect(choices(page), what).toHaveCount(1);
    expect(stand.asked.length, `${what}: asked anew`).toBe(before + 1);
  };
  await search(page, text);
  await expect(choices(page)).toHaveCount(1);

  // The session ends elsewhere and the same person signs in again over the page.
  await page.context().clearCookies();
  await expect(page.getByTestId("session-ended")).toBeVisible();
  await signInAgain(page, member);
  await expect(choices(page), "the search stays").toHaveCount(1);
  await expect(searchField(page)).toHaveValue(text);

  // Signed out from the page's menu while an answer is awaited.
  stand.holding = true;
  await search(page, "8 Made-up Terrace");
  await expect.poll(() => stand.waiting.length).toBe(1);
  await press(page.locator(".account-menu > button").first());
  await press(page.getByRole("button", { name: "Sign out", exact: true }));
  await expect(page.locator("main.workspace")).toHaveCount(0);
  stand.release();
  await signInThroughApi(page.context(), origin, other);
  await open(page, origin, project);
  await forgotten("after a sign-out");

  // Another project of the same person, while an answer is awaited.
  stand.holding = true;
  await search(page, "9 Made-up Terrace");
  await expect.poll(() => stand.waiting.length).toBe(1);
  await page.goto(`${origin}/projects`);
  stand.release();
  await open(page, origin, second);
  await forgotten("in another project");

  // Covered for another account, with an edit the browser will not keep.
  await signInThroughApi(page.context(), origin, member);
  await open(page, origin, project);
  await forgotten("signed in again");
  const changes = await changesOf(page);
  changes.hold = true;
  await drawWall(page, [0.35, 0.55], [0.6, 0.65]);
  await expect.poll(() => changes.held.length).toBe(1);
  await clearMap(page);
  await search(page, text);
  await expect(choices(page)).toHaveCount(1);
  await page.evaluate(() => {
    window.refusedSaves = 0;
    Storage.prototype.setItem = () => { window.refusedSaves += 1; throw new DOMException("denied", "SecurityError"); };
  });
  await signInThroughApi(page.context(), origin, other);
  await expect(page.getByTestId("session-ended")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.refusedSaves)).toBeGreaterThan(0);
  await expect(searchField(page)).toHaveValue("");
  await expect(choices(page)).toHaveCount(0);
});

test("By the keyboard alone, at 1280 and 375 with names of 80 letters: asked, heard once each, chosen and closed, the focus back in the field, every button whole and shared, and each pressable where it is drawn (E07-REQ-45; axe)", async ({ page, playwright, browserName }, testInfo) => {
  const stand = await photon(page);
  const long = "Made-up " + "Warehouse ".repeat(8).trim().slice(0, 72);
  const unbroken = "M".repeat(80);
  expect([long.length, unbroken.length]).toEqual([80, 80]);
  stand.answer = [long, unbroken, "Made-up Three", "Made-up Four", "Made-up Five"].map((name, n) => place(name, 41.89 + n / 1000, -87.63, { street: long, city: unbroken, state: long, country: "Nowhere" }));
  await openAs(page, playwright, testInfo, "keys", "editor", `${"Search keys ".repeat(6)}${testInfo.project.name}`.slice(0, 80));
  await withoutChecks(page);
  await answered(page, () => page.locator('input[type="file"][accept*="pdf"]').setInputFiles(png("Ground.png", 300, 200)));
  await expect(status(page)).toHaveText("Saved");
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  const noFault = async (what) => {
    const { violations } = await new AxeBuilder({ page }).include(".address-search").analyze();
    expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(" ")).join(", ")}`), what).toEqual([]);
  };
  /** Every control of the search is under the pointer at its own middle: nothing lies over it. */
  const within = async (what) => {
    const covered = await box(page).evaluate((element) => [...element.querySelectorAll("button, input, a")].filter((control) => {
      if (!control.getClientRects().length || control.closest(".address-results ul")) return false;
      // A card that is taller than its room scrolls.
      control.scrollIntoView({ block: "nearest" });
      // A link that wraps is measured on its first line: the middle of its box lies between its words.
      const { x, y, width, height } = control.getClientRects()[0];
      const over = document.elementFromPoint(x + width / 2, y + height / 2);
      return !over || !control.contains(over);
    }).map((control) => control.getAttribute("aria-label") ?? control.textContent));
    expect(covered, what).toEqual([]);
    const sides = await box(page).locator(".search-panel:not(.search-error-empty)").evaluateAll((panels) => panels.map((panel) => { const { left, right } = panel.getBoundingClientRect(); return [left >= 0, right <= window.innerWidth]; }));
    for (const side of sides) expect(side, `${what}: on the page`).toEqual([true, true]);
  };
  /** Tab to the control, as a person would; WebKit's Tab passes buttons over. */
  const reach = async (locator) => {
    if (browserName === "webkit") return locator.focus();
    for (let turn = 0; turn < 12 && !(await locator.evaluate((element) => element === document.activeElement)); turn += 1) await page.keyboard.press("Tab");
    await expect(locator).toBeFocused();
  };
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 700 });
    await clearMap(page);
    await searchField(page).fill("");
    const told = await hear(page);
    await searchField(page).focus();
    await page.keyboard.type(`Made-up ${width}`);
    stand.holding = true;
    await page.keyboard.press("Enter");
    await expect(page.locator(".search-status")).toHaveText(SEARCHING);
    await within("asking");
    stand.release();
    await expect(choices(page)).toHaveCount(5);
    await expect(searchField(page)).toBeFocused();
    await within("results");
    await expectWholeButtons(page.locator(".coordinate-search"), "button");
    await expectWholeButtons(results(page), "button");
    await expectSharedClasses(page, { within: ".address-search" });
    await noFault(`results at ${width}`);
    expect(await told(), "each outcome once").toEqual([SEARCHING, "5 addresses found. Choose a property."]);
    await reach(choices(page).nth(1));
    await page.keyboard.press("Enter");
    await expect(found(page)).toContainText(unbroken);
    await expect(searchField(page)).toBeFocused();
    expect(await told()).toEqual([`Property located: ${unbroken}`]);
    await within("the card");
    await expectWholeButtons(found(page), "button");
    await expectSharedClasses(page, { within: ".address-search" });
    await noFault(`the card at ${width}`);
    await reach(page.getByRole("button", { name: "Dismiss located property" }));
    await page.keyboard.press("Enter");
    await expect(found(page)).toHaveCount(0);
    await expect(searchField(page)).toBeFocused();

    // The same line twice is told twice.
    await searchField(page).fill("47.2,");
    await page.keyboard.press("Enter");
    await expect(errorLine(page)).toHaveText(UNREADABLE);
    await page.keyboard.press("Enter");
    expect(await told()).toEqual([UNREADABLE, UNREADABLE]);
    await within("a line");
    await noFault(`the line at ${width}`);
    await page.keyboard.press("Escape");
    await expect(errorLine(page)).toBeHidden();
    await reach(page.getByRole("button", { name: "Clear address search" }));
    await page.keyboard.press("Enter");
    await expect(searchField(page)).toHaveValue("");
    await expect(searchField(page)).toBeFocused();
  }
});

test("The search takes presses where it draws, and no others: a device beside and under it is chosen; over a camera's coverage card the results and the card of a place can be pressed, at 1280 and 375 (E07-REQ-45)", async ({ page, playwright }, testInfo) => {
  const stand = await photon(page);
  stand.answer = [1, 2, 3, 4, 5].map((n) => place(`Made-up Hall ${n}`, 41.89 + n / 1000, -87.63, { city: "Springfield" }));
  await openAs(page, playwright, testInfo, "presses");
  await withoutChecks(page);
  await pressTool(page, "Camera");
  await clickMap(page, [0.5, 0.5]);
  await expect(status(page)).toHaveText("Saved");
  await pressTool(page, "Select");
  await expect(page.locator(".coverage-map-card")).toHaveCount(1);
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 700 });
    await clearMap(page);
    await searchField(page).fill("");
    await searchField(page).blur();
    // What the top bar's row covers and the search draws nothing on belongs to the map.
    const beneath = await page.evaluate(() => {
      const bar = document.querySelector(".map-topbar").getBoundingClientRect();
      const form = document.querySelector(".coordinate-search").getBoundingClientRect();
      return [[form.left + 20, bar.bottom - 2], [form.left + 20, form.bottom + 6]]
        .filter(([, y]) => y > form.bottom + 1)
        .map(([x, y]) => { const over = document.elementFromPoint(x, y); return over?.closest(".leaflet-container, .map-hint, .coverage-map-card, .map-bottom") ? true : over?.outerHTML.slice(0, 150); });
    });
    expect(beneath.length).toBeGreaterThan(0);
    expect(beneath.filter((one) => one !== true), "the map is under the pointer").toEqual([]);
    const atItsPlace = (locator) => locator.evaluate((control) => {
      const { x, y, width: w, height: h } = control.getBoundingClientRect();
      return control.contains(document.elementFromPoint(x + w / 2, y + h / 2));
    });
    await search(page, `Made-up ${width}`);
    await expect(choices(page)).toHaveCount(5);
    for (let n = 0; n < 5; n += 1) {
      await choices(page).nth(n).scrollIntoViewIfNeeded();
      expect(await atItsPlace(choices(page).nth(n)), `${width}: result ${n + 1} is not covered`).toBe(true);
    }
    await choices(page).first().click();
    for (const name of ["Bring plan here", "Import plan"]) {
      const button = found(page).getByRole("button", { name });
      if (!(await button.count())) continue;
      await button.scrollIntoViewIfNeeded();
      expect(await atItsPlace(button), `${width}: ${name}`).toBe(true);
    }
    await page.getByRole("button", { name: "Dismiss located property" }).click();
  }
});

test("By a finger: a result is chosen and the map moves, with no keyboard raised; each button of the card does its work (E07-REQ-35, 45)", async ({ page, playwright, browser }, testInfo) => {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 375, height: 667 }, hasTouch: true });
  try {
    await stayLocal(context);
    const phone = await context.newPage();
    const stand = await photon(phone);
    const all = recorded(phone);
    await openAs(phone, playwright, testInfo, "finger");
    await withoutChecks(phone);
    await answered(phone, () => phone.locator('input[type="file"][accept*="pdf"]').setInputFiles(png("Ground.png", 300, 200)));
    await expect(status(phone)).toHaveText("Saved");
    await phone.getByRole("button", { name: "Properties", exact: true }).tap();
    await searchField(phone).tap();
    await searchField(phone).fill("Made-up Hall");
    await searchButton(phone).tap();
    await expect(choices(phone)).toHaveCount(1);
    expect(stand.asked).toHaveLength(1);
    await choices(phone).first().tap();
    await expect(found(phone)).toContainText("Made-up Hall");
    await expect(searchField(phone)).not.toBeFocused();
    await expect(found(phone)).toBeFocused();
    await expect(phone.locator("main.workspace"), "the panel closes").toHaveAttribute("data-panel", "map");
    await expect.poll(() => all.some(({ url }) => url.endsWith(tileOf(41.8901, -87.6366)))).toBe(true);
    await answered(phone, () => found(phone).getByRole("button", { name: "Bring plan here" }).tap());
    await expect(found(phone)).toHaveCount(0);
    await expect(phone.locator(".toast")).toContainText("Plan moved here");
    await phone.getByRole("button", { name: "Dismiss notification" }).tap();
    // The drawing's properties open for the move, over the map.
    await phone.getByRole("button", { name: "Properties", exact: true }).tap();
    await searchButton(phone).tap();
    await choices(phone).first().tap();
    await found(phone).getByRole("button", { name: "Import plan" }).tap();
    await expect(phone.locator("dialog.modal[open]")).toBeVisible();
    await expect(found(phone)).toHaveCount(0);
  } finally {
    await context.close();
  }
});
