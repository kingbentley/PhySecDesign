import { expect } from "@playwright/test";
import { SECOND, signInThroughApi } from "./project-test-helpers.mjs";
import { changesOf, open, openedBy, walls } from "./wall-helpers.mjs";

// A project that someone else is at work in while it is open (version 6 story 2.4), for the tests of what the page then does.

const APP = { "x-site-survey-design": "1" };
/** A check is 3 seconds after the last; the measuring of the 5 seconds is story 4's. */
export const SOON = { timeout: 20_000 };
export const POINT = (n) => ({ lat: 41.8898 + 0.0001 * n, lng: -87.6369 });
export const camera = (name, n) => ({
  type: "camera", name, ...POINT(n), bearing: 180, height: 3, fov: 72, range: 28, lens: 4, catalogId: "", model: "Generic", mounting: "", requirement: "", notes: "", status: "proposed",
  sensorWidth: 8 * Math.tan(Math.PI / 5), aspectRatio: 16 / 9, tilt: 0, targetHeight: 0, imageWidth: 1920, poeWatts: 6, bitrateMbps: 4, recordingPercent: 100,
});
export const wall = (name, n, height = 3) => ({ type: "wall", name, points: [POINT(n), { ...POINT(n), lng: -87.6364 }], height, blocksViews: true });
export const placement = (more = {}) => ({ ...POINT(0), width: 70, height: 50, rotation: 0, opacity: 0.6, visible: true, locked: false, name: "Theirs", filename: "theirs.png", sourcePdf: null, ...more });

/** On a phone the properties lie behind a button. */
export async function openProperties(page) {
  const panel = page.getByRole("button", { name: "Properties", exact: true });
  if ((await panel.isVisible()) && (await panel.getAttribute("aria-pressed")) !== "true") await panel.click();
}

/**
 * Someone else at the project, through the server's route: `send` makes one operation of its changes, each a function of
 * what the store holds then, and `read` answers that.
 */
export async function colleague(playwright, origin, project, who = SECOND) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  await signInThroughApi({ request: api }, origin, who);
  const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
  const read = async () => (await (await api.get(`${origin}/api/v1/project?id=${project.id}`, { headers: APP })).json());
  async function send(...changes) {
    const held = await read();
    const reply = await api.post(`${origin}/api/v1/project/change`, {
      headers: { origin, ...APP },
      data: { projectId: project.id, accountId, operationId: `${new Date().toISOString().slice(0, 19)}Z.${crypto.randomUUID()}`, changes: changes.map((change) => (typeof change === "function" ? change(held) : change)) },
    });
    expect(reply.status(), `the colleague's change is saved: ${await reply.text()}`).toBe(200);
  }
  const itemOf = (held, id) => held.items.find((item) => item.id === id);
  return {
    read, send, dispose: () => api.dispose(),
    change: (item, id, values) => send((held) => ({ action: "change", item, id, version: itemOf(held, id).version, values })),
    remove: (item, id) => send((held) => ({ action: "delete", item, id, version: itemOf(held, id).version })),
  };
}

/** An Editor's project with walls North and South and two cameras, open, and someone else at it. */
export async function opened(page, playwright, testInfo, label, spec = "newschanges") {
  const made = await openedBy(page, playwright, testInfo, label, spec);
  const { origin, project } = made;
  const other = await colleague(playwright, origin, project);
  const { floors: [floor], buildings: [building] } = await other.read();
  const ids = { floor: floor.id, building: building.id, north: crypto.randomUUID(), south: crypto.randomUUID(), c1: crypto.randomUUID(), c2: crypto.randomUUID() };
  await other.send(
    { action: "add", item: "obstruction", id: ids.north, floorId: floor.id, values: wall("North", 1) },
    { action: "add", item: "obstruction", id: ids.south, floorId: floor.id, values: wall("South", 2) },
    { action: "add", item: "device", id: ids.c1, floorId: floor.id, values: camera("Gate", 3) },
    { action: "add", item: "device", id: ids.c2, floorId: floor.id, values: camera("Door", 4) },
  );
  await open(page, origin, project);
  await expect(walls(page)).toHaveText(["North", "South"]);
  const changes = await changesOf(page);
  return { ...made, other, ids, changes };
}
