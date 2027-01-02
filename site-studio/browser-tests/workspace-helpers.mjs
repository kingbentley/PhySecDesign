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
/**
 * Drags, and holds still before letting go. Leaflet slides a dragged map on by the speed of the last 50 ms, with no limit:
 * moves sent a few milliseconds apart are a fling that carries it thousands of pixels and lasts longer than `mapStill` waits.
 */
export async function drag(page, [x, y], [dx, dy]) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 });
  await page.mouse.move(x + dx, y + dy, { steps: 4 });
  await page.waitForTimeout(100);
  await page.mouse.up();
}
/** The middle of the element. The map draws its markers anew, and one measured just as it is replaced has no box: it is asked again. */
export async function centreOf(locator) {
  let box;
  await expect.poll(async () => Boolean((box = await locator.boundingBox())), { message: "there is a box to press", timeout: 10_000 }).toBe(true);
  return [box.x + box.width / 2, box.y + box.height / 2];
}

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
/** The button that opens the list of maps; its name says the map shown. */
export const mapList = (page) => page.locator(".map-source");
/** A made-up key, made for this run: the saved key's route is answered with it, so no installation need have one. */
const MADE_MAP_KEY = `made-up-${Math.random().toString(36).slice(2).padEnd(12, "0")}-for-tests`;
/** Answers the route of the saved Google Maps key with a made-up one, and Google's script with the stand-in below. */
export async function standInGoogle(page) {
  await page.route((url) => url.pathname === "/api/v1/maps/google-key", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ state: "ready", key: MADE_MAP_KEY }) }));
  await page.route((url) => url.hostname === "maps.googleapis.com", (route) => route.fulfill({ contentType: "text/javascript", body: GOOGLE_STAND_IN }));
}
/** Opens the list of maps and chooses Google Maps, once the list offers it. */
export async function chooseGoogle(page) {
  await press(mapList(page));
  await press(page.locator(".source-menu button", { hasText: "Google Maps" }));
}

// The stand-in projects as Google's documentation says its maps do (Web Mercator, a world of 256 px at zoom 0, the
// centre in the middle of the map): an OverlayView is drawn with that projection, and `window.map.drawn()` says where on
// its own screen each marker, line and shape lies. What it draws takes no press.
export const GOOGLE_STAND_IN = `//# sourceURL=google-stand-in.js
(() => {
  const live = window.liveMarkers = new Set();
  const world = ({ lat, lng }) => { const sin = Math.sin(lat * Math.PI / 180); return { x: 256 * (0.5 + lng / 360), y: 256 * (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) }; };
  const plain = (place) => (typeof place.lat === "function" ? { lat: place.lat(), lng: place.lng() } : { lat: place.lat, lng: place.lng });
  class Thing {
    constructor(options = {}) { this.options = { ...options }; options.map?.things?.add(this); }
    setMap(map) { this.options.map?.things?.delete(this); this.options.map = map; map?.things?.add(this); }
    setOptions(options) { Object.assign(this.options, options); }
    setPath(path) { this.options[this.options.paths ? "paths" : "path"] = path; }
    setPosition(position) { this.options.position = position; }
    setStyle() {} setIcon() {} add() {} addListener() { return { remove() {} }; }
  }
  class Marker extends Thing { constructor(options) { super(options); this.listeners = {}; live.add(this); } setMap(map) { super.setMap(map); if (!map) live.delete(this); } addListener(name, run) { this.listeners[name] = run; return { remove() {} }; } }
  class Polyline extends Thing {}
  class Polygon extends Thing {}
  class OverlayView {
    setMap(map) {
      if (this.map) { this.map.overlays.delete(this); this.onRemove?.(); }
      this.map = map;
      if (map) { map.overlays.add(this); this.onAdd?.(); this.draw?.(); }
    }
    getPanes() { return { overlayLayer: this.map.pane }; }
    getProjection() { const map = this.map; return { fromLatLngToDivPixel: (place) => map.pixel(plain(place)) }; }
  }
  class LatLng { constructor(lat, lng) { this.at = [lat, lng]; } lat() { return this.at[0]; } lng() { return this.at[1]; } }
  // Its fitBounds takes effect later, as the real one may: settle() then has it zoom to 22 and say that it is idle.
  // mapListeners is how many it has for each event, and moves every move it was told to make.
  class Map extends Thing {
    constructor(host, options) {
      super(options);
      this.zoom = options.zoom ?? 19; this.listeners = new Set(); this.moves = []; this.pending = null;
      this.things = new Set(); this.overlays = new Set(); this.host = host;
      this.pane = host.ownerDocument.createElement("div");
      Object.assign(this.pane.style, { position: "absolute", left: "0", top: "0", pointerEvents: "none" });
      host.appendChild(this.pane);
      window.map = this;
    }
    pixel(place) {
      const at = world(place); const centre = world(this.options.center); const scale = 2 ** this.zoom;
      return { x: (at.x - centre.x) * scale + this.host.clientWidth / 2, y: (at.y - centre.y) * scale + this.host.clientHeight / 2 };
    }
    drawn() {
      return [...this.things].map((thing) => {
        const { position, path, paths, title, strokeColor, strokeWeight, fillColor, geodesic } = thing.options;
        const places = (position ? [position] : path ?? paths ?? []).map(plain);
        return { kind: thing.constructor.name, title: title ?? null, strokeColor: strokeColor ?? null, strokeWeight: strokeWeight ?? null, fillColor: fillColor ?? null, geodesic: Boolean(geodesic), places, at: places.map((place) => { const { x, y } = this.pixel(place); return [x, y]; }) };
      });
    }
    redraw() { for (const overlay of this.overlays) overlay.draw?.(); }
    getCenter() { return new LatLng(this.options.center.lat, this.options.center.lng); }
    getZoom() { return this.zoom; }
    setCenter(center) { this.options.center = center; this.moves.push(["center", center.lat, center.lng]); this.redraw(); }
    setZoom(zoom) { this.zoom = zoom; this.moves.push(["zoom", zoom]); this.redraw(); }
    fitBounds(bounds) { this.moves.push(["fit"]); this.pending = bounds; }
    addListener(name, run) { const listener = { name, run }; this.listeners.add(listener); return { remove: () => this.listeners.delete(listener) }; }
    fire(name) { for (const listener of [...this.listeners]) if (listener.name === name) listener.run({}); }
    mapListeners(name) { return [...this.listeners].filter((listener) => listener.name === name).length; }
    settle(zoom = 22) { if (this.pending) { this.zoom = zoom; this.pending = null; this.redraw(); } this.fire("idle"); }
    setMapTypeId(type) { this.type = type; }
  }
  class Data extends Thing {} Data.MultiPolygon = class {};
  window.google = { maps: { Map, Marker, LatLng, Data, Polyline, Polygon, OverlayView, Size: class {}, Point: class {}, LatLngBounds: class { extend() {} }, SymbolPath: { CIRCLE: 0 }, event: { clearInstanceListeners() {} } } };
  window[new URL(document.currentScript.src).searchParams.get("callback")]();
})();`;
