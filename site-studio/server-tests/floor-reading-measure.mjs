#!/usr/bin/env node
// What a reading of a floor that holds 10 MB costs on the locally run server (version 6 story 2.6, E06-REQ-09), run by
// hand and once, not by CI: `npm run build`, then `node server-tests/floor-reading-measure.mjs`. It starts the built
// Worker under workerd with its store in a temporary folder, as deploy/selfhost/smoke.mjs does, fills two floors
// through the change route until the server refuses more (`item_floor_full`), and prints for a reading of a floor by an
// Editor and by a Viewer, whose answer is made over for them: its bytes, the time until it began and until it was
// whole, and by how much the peak memory of the process rose. It then saves one wall on that floor, reads the whole
// project as the page does, and opens a project of 250 floors. Every account and password is made up for the run; none
// is printed. MEASURE_CONFIG names another workerd configuration, such as a copy of deploy/selfhost/config.capnp with
// `v8Flags = ["--max-old-space-size=128"]`, which ends the process where a heap would pass the limit of the platform. The rows that the store reads are counted in project-floor-reading.test.ts, which can see them.
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as workerd from "workerd";

const workerdBinary = typeof workerd.default === "string" ? workerd.default : workerd.default.default;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LIMIT = 10_000_000;
const APP = { "x-site-survey-design": "1" };
const code = randomBytes(18).toString("hex");
const password = randomBytes(18).toString("hex");

const port = await new Promise((resolve) => {
  const server = createServer().listen(0, "127.0.0.1", () => {
    const { port: free } = server.address();
    server.close(() => resolve(free));
  });
});
const origin = `http://127.0.0.1:${port}`;
const storage = mkdtempSync(path.join(tmpdir(), "floor-measure-"));
const child = spawn(
  workerdBinary,
  ["serve", process.env.MEASURE_CONFIG ?? path.join(root, "deploy/selfhost/config.capnp"), "--directory-path", `do-storage=${storage}`, "--directory-path", `assets=${path.join(root, "dist/client")}`, "--socket-addr", `http=127.0.0.1:${port}`],
  { cwd: root, stdio: "ignore", env: { ...process.env, SETUP_CODE: code, DEPLOYMENT_KEY: randomBytes(32).toString("base64url") } },
);

/** One signed-in browser: its cookies, and its requests. */
function browser() {
  const cookies = new Map();
  async function ask(pathname, body) {
    const started = performance.now();
    const response = await fetch(origin + pathname, {
      method: body === undefined ? "GET" : "POST",
      headers: { cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; "), ...(body === undefined ? {} : { origin, ...APP, "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const begun = performance.now() - started;
    const text = await response.text();
    const whole = performance.now() - started;
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      cookies.set(pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1));
    }
    return { status: response.status, text, json: JSON.parse(text), begun, whole };
  }
  async function done(pathname, body) {
    const reply = await ask(pathname, body);
    if (reply.status !== 200) throw new Error(`${pathname} answered ${reply.status}: ${reply.text.slice(0, 300)}`);
    return reply;
  }
  return { ask, done };
}

const memory = (key) => Number(new RegExp(`${key}:\\s+(\\d+) kB`).exec(readFileSync(`/proc/${child.pid}/status`, "utf8"))[1]) / 1024;
/** Makes `work`, and answers by how much the peak of the process's memory rose over what it held before, in MiB (Linux). */
async function peak(work) {
  writeFileSync(`/proc/${child.pid}/clear_refs`, "5");
  const before = memory("VmRSS");
  const made = await work();
  return { made, before: Math.round(before), rose: Math.round(memory("VmHWM") - before) };
}

const round = (ms) => `${Math.round(ms)} ms`;
const operation = () => `${new Date().toISOString().slice(0, 19)}Z.${randomUUID()}`;
const storedBytes = (items) => items.reduce((sum, { values }) => sum + Buffer.byteLength(JSON.stringify(values)), 0);
const point = (n) => ({ lat: 41.8898 + (n % 997) * 0.0000137, lng: -87.6366 - (n % 883) * 0.0000119 });
const device = (floorId, n) => ({ action: "add", item: "device", id: randomUUID(), floorId, values: { type: "camera", name: `Camera ${n}`, ...point(n), bearing: 10, height: 3, fov: (2 * Math.atan(6.4 / 8) * 180) / Math.PI, range: 28, lens: 4, catalogId: "", model: "Fixed dome", mounting: "Wall", requirement: "", notes: "", status: "proposed", sensorWidth: 6.4, aspectRatio: 1.5, tilt: 0, targetHeight: 0, imageWidth: 1920, poeWatts: 15.4, bitrateMbps: 4, recordingPercent: 100 } });
const wall = (floorId, points = 100) => ({ action: "add", item: "obstruction", id: randomUUID(), floorId, values: { type: "wall", name: "Wall", points: Array.from({ length: points }, (_, n) => point(n)), height: 3, blocksViews: true } });
const route = (floorId, from, to, waypoints) => ({ action: "add", item: "route", id: randomUUID(), floorId, values: { name: "Run", fromDeviceId: from, toDeviceId: to, via: Array.from({ length: waypoints }, (_, n) => point(n)), cableType: "cat6", slackPercent: 10 } });

try {
  for (let tries = 0; ; tries += 1) {
    try { await fetch(`${origin}/api/v1/setup/state`); break; } catch (error) { if (tries > 100) throw error; await new Promise((resolve) => setTimeout(resolve, 200)); }
  }
  const admin = browser();
  await admin.done("/api/v1/setup", { code, installationName: "Measure", name: "Measure Administrator", email: "measure.admin@example.test", password });
  const signIn = await admin.ask("/api/v1/session/sign-in", { email: "measure.admin@example.test", password });
  if (signIn.status !== 200) throw new Error(`The sign-in answered ${signIn.status}.`);
  const { accountId } = (await admin.done("/api/v1/session")).json;
  const projectOf = async (name) => (await admin.done("/api/v1/projects", { accountId, name, scopeName: "Initial design" })).json.project.id;
  const project = await projectOf("Full floors");
  const invited = await admin.done("/api/v1/invitations", { accountId, email: "measure.viewer@example.test", name: "Measure Viewer", role: "standard", projects: [{ projectId: project, role: "viewer" }] });
  const viewer = browser();
  await viewer.done("/api/v1/invitations/accept", { secret: invited.json.link.split("#").at(-1), name: "Measure Viewer", password });

  const send = (changes) => admin.ask("/api/v1/project/change", { projectId: project, accountId, operationId: operation(), changes });
  const save = async (changes) => {
    const reply = await send(changes);
    if (reply.status !== 200) throw new Error(`A save answered ${reply.status}: ${reply.text.slice(0, 300)}`);
    return reply;
  };
  const read = async (who, floor) => who.done(`/api/v1/project?id=${project}${floor ? `&floor=${floor}` : ""}`);
  const first = (await read(admin)).json;
  const second = randomUUID();
  await save([{ action: "add", item: "floor", id: second, buildingId: first.buildings[0].id, name: "First floor" }]);
  const floors = [first.floor.floorId, second];

  // Devices, walls and routes in about the shares of a full floor, then one thing at a time until no more is taken.
  for (const floor of floors) {
    const devices = Array.from({ length: 5000 }, (_, n) => device(floor, n));
    for (let at = 0; at < devices.length; at += 100) await save(devices.slice(at, at + 100));
    for (let at = 0; at < 100; at += 50) await save(Array.from({ length: 50 }, () => wall(floor)));
    // Routes of 25 waypoints: the floor is full by its size before it holds the 5,000 routes that it may.
    let [routes, size] = [0, 100];
    while (size >= 1) {
      const reply = await send(Array.from({ length: size }, (_, n) => route(floor, devices[(routes + n) % 5000].id, devices[(routes + n + 1) % 5000].id, 25)));
      if (reply.status === 200) routes += size;
      else if (reply.json.error.code === "item_floor_full") size = Math.floor(size / 2);
      else throw new Error(`A save answered ${reply.status}: ${reply.text.slice(0, 300)}`);
    }
    console.log(`floor full after ${routes} routes`);
    const { items } = (await read(admin, floor)).json.floor;
    console.log(`floor filled: ${items.length} items (${routes} routes), ${storedBytes(items)} bytes of values stored (limit ${LIMIT})`);
  }

  // A fresh process would say less of the peak; each reading is made three times, and the most it rose is what is shown.
  for (const [who, as] of [["Editor", admin], ["Viewer", viewer]]) {
    const runs = [];
    for (let n = 0; n < 3; n += 1) runs.push(await peak(() => read(as, second)));
    const { made } = runs[0];
    console.log(`${who}: ${Buffer.byteLength(made.text)} bytes answered; began after ${runs.map(({ made: one }) => round(one.begun)).join(", ")}; whole after ${runs.map(({ made: one }) => round(one.whole)).join(", ")}; process held ${runs.map((one) => one.before).join(", ")} MiB and rose by ${runs.map((one) => one.rose).join(", ")} MiB`);
  }
  const together = await peak(() => Promise.all([read(admin, floors[0]), read(admin, floors[1]), read(viewer, floors[0]), read(viewer, floors[1])]));
  console.log(`four readings at once: process held ${together.before} MiB and rose by ${together.rose} MiB; the last was whole after ${round(Math.max(...together.made.map(({ whole }) => whole)))}`);

  // One wall saved on that floor. A floor holds at most 100, so one of them and some routes make room first; before that,
  // a route that finds the floor full.
  const held = (await read(admin, second)).json.floor.items;
  const there = held.filter(({ item }) => item === "device");
  const refused = await send([route(second, there[0].id, there[1].id, 500)]);
  console.log(`a route added to the full floor: ${refused.status === 200 ? "saved" : refused.json.error.code}, ${round(refused.whole)}`);
  await save([held.find(({ item }) => item === "obstruction"), ...held.filter(({ item }) => item === "route").slice(0, 10)].map(({ item, id, version }) => ({ action: "delete", item, id, version })));
  const saved = await save([wall(second, 2)]);
  console.log(`a wall saved on the floor of ${held.length} items once there is room: ${round(saved.whole)}`);
  const one = held.find(({ item }) => item === "device");
  const moved = await save([{ action: "change", item: "device", id: one.id, version: one.version, values: { bearing: 9 } }]);
  console.log(`a change there that makes nothing longer: ${round(moved.whole)}`);

  const opening = async (id) => {
    const started = performance.now();
    const start = (await admin.done(`/api/v1/project?id=${id}`)).json;
    let bytes = 0;
    for (const { id: floor } of start.floors.slice(1)) bytes += Buffer.byteLength((await admin.done(`/api/v1/project?id=${id}&floor=${floor}`)).text);
    return { floors: start.floors.length, ms: performance.now() - started, bytes };
  };
  const full = await opening(project);
  console.log(`the project of two full floors read whole, floor by floor: ${round(full.ms)}`);

  const tall = await projectOf("Two hundred and fifty floors");
  const { buildings } = (await admin.done(`/api/v1/project?id=${tall}`)).json;
  for (let at = 2; at <= 250; at += 100) {
    await admin.done("/api/v1/project/change", { projectId: tall, accountId, operationId: operation(), changes: Array.from({ length: Math.min(100, 251 - at) }, (_, n) => ({ action: "add", item: "floor", id: randomUUID(), buildingId: buildings[0].id, name: `Floor ${at + n}` })) });
  }
  const many = await opening(tall);
  console.log(`a project of ${many.floors} empty floors read whole: ${round(many.ms)}, ${many.bytes} bytes after the first answer`);
} finally {
  child.kill();
  rmSync(storage, { recursive: true, force: true });
}
