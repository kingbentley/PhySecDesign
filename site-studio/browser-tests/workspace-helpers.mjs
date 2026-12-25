// Drawing and choosing in the workspace at any width, for the browser tests (stories 2.1 and 2.2). Kept out of any
// *.spec.mjs file, which Playwright would register as tests.
import { expect } from "@playwright/test";

export const map = (page) => page.locator(".leaflet-container");
export const inspector = (page) => page.locator(".inspector");
export const sidebar = (page) => page.locator(".sidebar");
/** Presses a control as the page has it, wherever a phone's panels lie. */
export const press = (locator) => locator.evaluate((element) => element.click());
export const pressIn = (place, name) => press(place.getByRole("button", { name, exact: true, includeHidden: true }));
export const pressTool = (page, name) => pressIn(page.getByRole("toolbar", { name: "Map drawing tools", includeHidden: true }), `${name} tool`);
/** Sets a field that a phone may have out of sight, and leaves it, as a person would. */
export async function fillHidden(locator, value) {
  await locator.evaluate((field, text) => {
    const type = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement : field instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(type.prototype, "value").set.call(field, text);
    field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
    field.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  }, value);
}
export const field = (place, name) => place.locator(`label:has(> span:text-is("${name}")) :is(input, select, textarea), [aria-label="${name}"]`).first();

/** On a phone the project panel and the properties lie over the map. */
export async function clearMap(page) {
  for (const name of ["Project & layers", "Properties"]) {
    const panel = page.getByRole("button", { name, exact: true });
    if ((await panel.isVisible()) && (await panel.getAttribute("aria-pressed")) === "true") await panel.click();
  }
  // No map tile loads in these tests, and the map says so over its middle.
  const message = page.getByRole("button", { name: "Dismiss map message" });
  if (await message.count()) await press(message);
}
/**
 * Waits until the map has stopped moving. After a search, "Locate" or "Fit plan" it slides or zooms for a quarter of a
 * second, longer on a busy computer: a place free of devices then has one under it a moment later. Leaflet marks its
 * pane for as long as it moves, a zoom from the next frame on.
 */
export async function mapStill(page) {
  await page.evaluate(() => new Promise((resolve) => { requestAnimationFrame(resolve); }));
  await expect(page.locator(".leaflet-map-pane:is(.leaflet-pan-anim, .leaflet-zoom-anim)"), "the map stands still").toHaveCount(0);
}
/** The place nearest `fx`, `fy` (parts of the map's width and height) where nothing lies over the map, once it stands still. */
export async function freePlace(page, fx, fy) {
  await mapStill(page);
  const place = await map(page).evaluate((element, [x, y]) => {
    const box = element.getBoundingClientRect();
    const free = [];
    for (let left = box.left + 24; left < box.right - 24; left += 10) for (let top = box.top + 24; top < box.bottom - 24; top += 10) {
      const near = [[0, 0], [-14, 0], [14, 0], [0, -14], [0, 14]].every(([dx, dy]) => {
        const over = document.elementFromPoint(left + dx, top + dy);
        return over && element.contains(over) && !over.closest(".leaflet-marker-icon, .leaflet-control");
      });
      if (near) free.push([left, top]);
    }
    const from = ([left, top]) => Math.hypot(left - box.left - box.width * x, top - box.top - box.height * y);
    return free.sort((a, b) => from(a) - from(b))[0];
  }, [fx, fy]);
  expect(place, "a free place on the map").toBeTruthy();
  return place;
}
export async function clickMap(page, ...places) {
  for (const place of places) {
    await clearMap(page);
    await page.mouse.click(...await freePlace(page, ...place));
    // Two clicks at once would be a double click, which zooms.
    await page.waitForTimeout(350);
  }
}
export async function drag(page, [x, y], [dx, dy]) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
  await page.mouse.move(x + dx, y + dy, { steps: 4 });
  await page.mouse.up();
}
export const centreOf = async (locator) => { const box = await locator.boundingBox(); return [box.x + box.width / 2, box.y + box.height / 2]; };

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** Has the open page read its project again, as it does by itself after a session that ended and a new sign-in. */
export async function readAgain(page, member) {
  await setVisibility(page, "hidden");
  await page.context().clearCookies();
  await setVisibility(page, "visible");
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(member.email);
  await dialog.getByLabel("Password").fill(member.password);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/project");
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await reply;
}

/** Enough of the Google Maps script to hold what the app puts on its map. */
export const GOOGLE_STAND_IN = `(() => {
  const live = window.liveMarkers = new Set();
  class Thing { constructor(options = {}) { this.options = options; } setMap(map) { this.options.map = map; } setOptions() {} setPath() {} setStyle() {} setPosition() {} setIcon() {} add() {} addListener() { return { remove() {} }; } }
  class Marker extends Thing { constructor(options) { super(options); live.add(this); } setMap(map) { if (!map) live.delete(this); } }
  class LatLng { constructor(lat, lng) { this.at = [lat, lng]; } lat() { return this.at[0]; } lng() { return this.at[1]; } }
  class Map extends Thing { getCenter() { return new LatLng(this.options.center.lat, this.options.center.lng); } getZoom() { return 19; } setCenter() {} setZoom() {} fitBounds() {} setMapTypeId() {} }
  class Data extends Thing {} Data.MultiPolygon = class {};
  window.google = { maps: { Map, Marker, LatLng, Data, Polyline: Thing, Polygon: Thing, OverlayView: Thing, Size: class {}, Point: class {}, LatLngBounds: class { extend() {} }, SymbolPath: { CIRCLE: 0 }, event: { clearInstanceListeners() {} } } };
  window[new URL(document.currentScript.src).searchParams.get("callback")]();
})();`;
