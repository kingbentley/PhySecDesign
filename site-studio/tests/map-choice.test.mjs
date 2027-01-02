// Which map is shown and what the list of maps says of Google (version 6 story 2.7, part 1): each row of the two
// tables in src/mapChoice.js, the key's request, the words, and random orders of every event, late and twice.
//
// The keys here are made at run time and compared as booleans, so that a failure prints none.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { register } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { MAP_TEXT, createMapChoice, initialChoice, lineOf, listEntry, nextChoice } from "../src/mapChoice.js";
import { MAPS_KEY_LIMIT_MS, MAPS_KEY_URL, askGoogleKey, keyAnswer } from "../src/mapsKeyClient.js";

// shared/settings.ts imports its neighbours without an extension, as the bundler and workerd resolve
// them, so a relative import that is not found is resolved to the same path with `.ts` (the hook
// activity-describe.test.mjs uses).
const hook = `export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || specifier.endsWith(".ts")) throw error;
    return nextResolve(specifier + ".ts", context);
  }
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);
const { mapsGoogleKeyReply } = await import("../shared/settings.ts");
const { SETTINGS_MESSAGES } = await import("../src/admin/settingsClient.js");

const madeKey = () => `${randomBytes(27).toString("base64url")}~zz`;
const turn = () => new Promise((resolve) => setImmediate(resolve));

/** A choice whose requests the test answers, with what it was told of the session. */
function made({ ask } = {}) {
  const requests = [];
  const said = [];
  const choice = createMapChoice({
    ask: ask === undefined ? (signal) => new Promise((resolve, reject) => requests.push({ signal, resolve, reject })) : ask,
    onSession: (answer) => said.push(answer),
  });
  const send = (type, more) => choice.send({ type, ...more });
  const answer = async (reply, request = requests.at(-1)) => { request.resolve(reply); await turn(); };
  return { choice, requests, said, send, answer };
}
const listOf = (choice) => choice.get().list?.state ?? "closed";
const seen = (choice) => {
  const { choice: wanted, shown, frame, line } = choice.get();
  return { wanted, shown, frame: frame ? (frame.isRefused ? "refused" : frame.isReady ? "ready" : "loading") : null, line: lineOf({ choice: wanted, shown, line }) };
};
const hasKey = (choice, key) => JSON.stringify(choice.get()).includes(key);

/** Open, answered with a key, and Google Maps chosen. */
async function chosen() {
  const made_ = made();
  const key = madeKey();
  made_.send("open");
  await made_.answer({ kind: "ready", key });
  made_.send("chooseGoogle");
  return { ...made_, key, id: made_.choice.get().frame.id };
}
async function shownGoogle() {
  const at = await chosen();
  at.send("ready", { id: at.id });
  return at;
}

const OWN = { wanted: "own", shown: "own", frame: null, line: null };
const OPENING = { wanted: "google", shown: "own", frame: "loading", line: "opening" };
const GOOGLE = { wanted: "google", shown: "google", frame: "ready", line: null };

test("the list: opening it asks, each time anew and at no other time; each answer is taken", async () => {
  const { choice, requests, send, answer } = made();
  send("chooseOwn");
  send("held", { isHeld: true });
  send("held", { isHeld: false });
  send("close");
  assert.equal(requests.length, 0);
  for (const [reply, state] of [[{ kind: "none" }, "none"], [{ kind: "unreadable" }, "unreadable"], [{ kind: "unknown" }, "unknown"], [{ kind: "ready", key: madeKey() }, "ready"]]) {
    const before = requests.length;
    send("open");
    send("open");
    assert.equal(requests.length, before + 1);
    assert.equal(listOf(choice), "asking");
    await answer(reply);
    assert.equal(listOf(choice), state);
    send("close");
    assert.equal(listOf(choice), "closed");
  }
});

test("the list: an ask that fails is not known", async () => {
  const { choice, requests, send } = made();
  send("open");
  requests[0].reject(new Error("no"));
  await turn();
  assert.equal(listOf(choice), "unknown");
});

test("the list: closed, by a dialog, or left while asking, the request is abandoned and a late answer is nothing", async () => {
  for (const end of ["close", "dialog", "gone"]) {
    const { choice, requests, send, answer, said } = made();
    send("open");
    send(end);
    assert.equal(requests[0].signal.aborted, true, end);
    const key = madeKey();
    await answer({ kind: "ready", key });
    await answer({ kind: "session", why: "signedOut" });
    assert.equal(listOf(choice), "closed", end);
    assert.equal(hasKey(choice, key), false, end);
    assert.deepEqual(said, [], end);
  }
});

test("the list: a late answer of an earlier opening is not the later one's", async () => {
  const { choice, requests, send, answer } = made();
  send("open");
  send("close");
  send("open");
  await answer({ kind: "ready", key: madeKey() }, requests[0]);
  assert.equal(listOf(choice), "asking");
  await answer({ kind: "none" }, requests[1]);
  assert.equal(listOf(choice), "none");
});

test("the list: the state itself takes one answer for the opening it belongs to, beside the abandoning of the request", () => {
  const answered = (state, id, kind) => nextChoice(state, { type: "answer", id, answer: { kind } });
  const first = nextChoice(initialChoice(), { type: "open" });
  const second = nextChoice(nextChoice(first, { type: "close" }), { type: "open" });
  assert.equal(answered(second, first.list.id, "none"), second);
  const once = answered(second, second.list.id, "none");
  assert.equal(once.list.state, "none");
  assert.equal(answered(once, second.list.id, "unreadable"), once);
});

test("the list: an answer about the session is taken for nothing, says nothing of Google, and the session is heard of once", async () => {
  for (const why of ["signedOut", "deactivated", "setupOwed"]) {
    const { choice, said, send, answer } = made();
    send("open");
    await answer({ kind: "session", why });
    assert.equal(listOf(choice), "nothing", why);
    assert.deepEqual(listEntry(listOf(choice), "own"), { isOffered: false, line: null, said: "" });
    assert.deepEqual(said.map((one) => one.why), [why]);
    send("chooseGoogle");
    assert.deepEqual(seen(choice), OWN, why);
  }
});

test("the list: ready, closed without choosing, by a dialog or left: the key is forgotten", async () => {
  for (const end of ["close", "dialog", "gone", "chooseOwn"]) {
    const { choice, send, answer } = made();
    const key = madeKey();
    send("open");
    await answer({ kind: "ready", key });
    assert.equal(hasKey(choice, key), true);
    send(end);
    assert.equal(hasKey(choice, key), false, end);
  }
});

test("the view never holds the key, and is the same object while nothing of it changes", async () => {
  const { choice, send, answer } = made();
  const key = madeKey();
  send("open");
  await answer({ kind: "ready", key });
  assert.equal(JSON.stringify(choice.view()).includes(key), false);
  const view = choice.view();
  send("held", { isHeld: true });
  send("held", { isHeld: false });
  assert.equal(choice.view(), view);
});

test("without a server nothing is asked and Google Maps is not offered", () => {
  const { choice } = made({ ask: null });
  choice.send({ type: "open" });
  assert.equal(listOf(choice), "none");
  assert.deepEqual(listEntry("none", "own"), { isOffered: false, line: null, said: "" });
});

test("the map: Google chosen opens it while the own map stays; ready shows it; another choice ends either", async () => {
  const at = await chosen();
  assert.deepEqual(seen(at.choice), OPENING);
  assert.equal(hasKey(at.choice, at.key), true);
  assert.equal(listOf(at.choice), "closed");
  at.send("chooseOwn");
  assert.deepEqual(seen(at.choice), OWN);
  assert.equal(hasKey(at.choice, at.key), false);
  // From the abandoned opening, ready, failed and refused are nothing.
  for (const type of ["ready", "failed", "refused"]) at.send(type, { id: at.id });
  assert.deepEqual(seen(at.choice), OWN);

  const on = await shownGoogle();
  assert.deepEqual(seen(on.choice), GOOGLE);
  on.send("chooseOwn");
  assert.deepEqual(seen(on.choice), OWN);
  assert.equal(hasKey(on.choice, on.key), false);
});

test("the map: an opening or a shown Google map chosen again stays, with the key it has", async () => {
  for (const at of [await chosen(), await shownGoogle()]) {
    const before = seen(at.choice);
    const newer = madeKey();
    at.send("open");
    await at.answer({ kind: "ready", key: newer });
    at.send("chooseGoogle");
    assert.deepEqual(seen(at.choice), before);
    assert.equal(at.choice.get().frame.id, at.id);
    assert.equal(hasKey(at.choice, newer), false);
    assert.equal(hasKey(at.choice, at.key), true);
  }
});

test("the map: replaced or removed meanwhile, the shown map stays, and the next opening has what the server answers then", async () => {
  const at = await shownGoogle();
  for (const reply of [{ kind: "ready", key: madeKey() }, { kind: "none" }, { kind: "unreadable" }]) {
    at.send("open");
    await at.answer(reply);
    assert.deepEqual(seen(at.choice), GOOGLE);
    at.send("close");
    assert.deepEqual(seen(at.choice), GOOGLE);
  }
  assert.deepEqual(listEntry("none", "google"), { isOffered: false, line: MAP_TEXT.removed, said: MAP_TEXT.removed });
  at.send("chooseOwn");
  const newer = madeKey();
  at.send("open");
  await at.answer({ kind: "ready", key: newer });
  at.send("chooseGoogle");
  assert.equal(at.choice.get().frame.key === newer, true, "the new key");
  assert.notEqual(at.choice.get().frame.id, at.id);
});

test("the map: failed, or refused while it is opened, keeps the own map with its line and no frame", async () => {
  for (const [type, line] of [["failed", "failed"], ["refused", "refused"]]) {
    const at = await chosen();
    at.send(type, { id: at.id });
    assert.deepEqual(seen(at.choice), { ...OWN, line }, type);
    assert.equal(hasKey(at.choice, at.key), false, type);
    at.send("refused", { id: at.id });
    assert.deepEqual(seen(at.choice), { ...OWN, line }, `${type}: twice, or after the frame has gone`);
    at.send("dismiss");
    assert.deepEqual(seen(at.choice), OWN);
  }
});

test("the map: refused once shown, the own map with the line; a new choice takes the line away", async () => {
  const at = await shownGoogle();
  at.send("refused", { id: at.id });
  assert.deepEqual(seen(at.choice), { ...OWN, line: "refused" });
  assert.equal(hasKey(at.choice, at.key), false);
  at.send("refused", { id: at.id });
  assert.deepEqual(seen(at.choice), { ...OWN, line: "refused" });
  at.send("chooseOwn");
  assert.deepEqual(seen(at.choice), OWN);
});

test("a held pointer: ready waits until it is let go; so do a refusal and another choice over Google's map", async () => {
  const at = await chosen();
  at.send("held", { isHeld: true });
  at.send("ready", { id: at.id });
  assert.deepEqual(seen(at.choice), { ...OPENING, frame: "ready" });
  at.send("held", { isHeld: false });
  assert.deepEqual(seen(at.choice), GOOGLE);

  for (const [type, wait, line] of [["refused", { wanted: "own", shown: "google", frame: "refused", line: null }, "refused"], ["chooseOwn", { wanted: "own", shown: "google", frame: "ready", line: null }, null]]) {
    const on = await shownGoogle();
    on.send("held", { isHeld: true });
    on.send(type, { id: on.id });
    assert.deepEqual(seen(on.choice), wait, type);
    on.send("held", { isHeld: false });
    assert.deepEqual(seen(on.choice), { ...OWN, line }, type);
    assert.equal(hasKey(on.choice, on.key), false, type);
  }
});

test("a held pointer: ready and refused in one moment, the later one counts; a refused map is not taken up again before it goes", async () => {
  const at = await chosen();
  at.send("held", { isHeld: true });
  at.send("ready", { id: at.id });
  at.send("refused", { id: at.id });
  at.send("held", { isHeld: false });
  assert.deepEqual(seen(at.choice), { ...OWN, line: "refused" });

  const on = await shownGoogle();
  on.send("held", { isHeld: true });
  on.send("refused", { id: on.id });
  on.send("open");
  await on.answer({ kind: "ready", key: madeKey() });
  on.send("chooseGoogle");
  on.send("held", { isHeld: false });
  assert.deepEqual(seen(on.choice), { ...OWN, line: "refused" });
});

test("a held pointer: Google chosen again before the own map was exchanged keeps the map that is shown", async () => {
  const at = await shownGoogle();
  at.send("held", { isHeld: true });
  at.send("chooseOwn");
  at.send("open");
  await at.answer({ kind: "ready", key: madeKey() });
  at.send("chooseGoogle");
  at.send("held", { isHeld: false });
  assert.deepEqual(seen(at.choice), GOOGLE);
  assert.equal(at.choice.get().frame.id, at.id);
});

test("under a dialog the map goes on: an opening still ends in Google's map or its line", async () => {
  const at = await chosen();
  at.send("dialog");
  assert.deepEqual(seen(at.choice), OPENING);
  at.send("ready", { id: at.id });
  assert.deepEqual(seen(at.choice), GOOGLE);
  at.send("dialog");
  assert.deepEqual(seen(at.choice), GOOGLE);
});

test("gone with the person, from each state of both tables: the own map, no frame, no key, and nothing late does anything", async () => {
  const states = {
    closed: async () => made(),
    asking: async () => { const at = made(); at.send("open"); return at; },
    ready: async () => { const at = made(); at.send("open"); const key = madeKey(); await at.answer({ kind: "ready", key }); return { ...at, key }; },
    none: async () => { const at = made(); at.send("open"); await at.answer({ kind: "none" }); return at; },
    opening: chosen,
    "ready, waiting": async () => { const at = await chosen(); at.send("held", { isHeld: true }); at.send("ready", { id: at.id }); return at; },
    google: shownGoogle,
    "refusal waiting": async () => { const at = await shownGoogle(); at.send("held", { isHeld: true }); at.send("refused", { id: at.id }); return at; },
    "failed line": async () => { const at = await chosen(); at.send("failed", { id: at.id }); return at; },
  };
  for (const [name, reach] of Object.entries(states)) {
    const at = await reach();
    at.send("gone");
    const ended = at.choice.get();
    for (const request of at.requests) await at.answer({ kind: "ready", key: madeKey() }, request);
    for (const type of ["open", "chooseGoogle", "chooseOwn", "ready", "failed", "refused", "held", "dismiss", "close", "dialog", "gone"]) at.send(type, { id: at.id ?? 1, isHeld: false });
    assert.equal(at.choice.get(), ended, name);
    assert.deepEqual([seen(at.choice), listOf(at.choice)], [OWN, "closed"], name);
    if (at.key) assert.equal(hasKey(at.choice, at.key), false, name);
    assert.equal(at.requests.every((request) => request.signal.aborted || name !== "asking"), true, name);
    // Shown to its own account again, it starts anew.
    at.send("back");
    assert.deepEqual([seen(at.choice), listOf(at.choice)], [OWN, "closed"], name);
    at.send("open");
    assert.equal(listOf(at.choice), "asking", name);
  }
});

test("each state of the list offers and says what the wording gives", () => {
  assert.deepEqual(listEntry("asking", "own"), { isOffered: false, line: "Looking for Google Maps…", said: "" });
  assert.deepEqual(listEntry("ready", "own"), { isOffered: true, line: null, said: "Google Maps can be chosen." });
  for (const [list, line] of [
    ["unreadable", "Google Maps cannot be used: its saved key cannot be read. Ask an administrator."],
    ["unknown", "Could not find out whether Google Maps can be used. Open this list again to try once more."],
  ]) {
    assert.deepEqual(listEntry(list, "own"), { isOffered: false, line, said: line });
    assert.deepEqual(listEntry(list, "google"), { isOffered: false, line, said: line });
  }
  assert.equal(MAP_TEXT.removed, "The Google Maps key was removed. The map shown stays until you choose another.");
  assert.equal(MAP_TEXT.opening, "Opening Google Maps…");
  assert.equal(MAP_TEXT.failed, "Google Maps could not be opened. The map you had is still shown.");
  assert.equal(MAP_TEXT.refused, "Google refused this installation's Google Maps key, so another map is shown. Ask an administrator to check the key.");
  assert.deepEqual([MAP_TEXT.name, MAP_TEXT.kinds], ["Google Maps", "Street & satellite"]);
});

test("Settings says who gets the key, how to restrict it, and that removing it does not end it at Google", () => {
  assert.equal(
    `${SETTINGS_MESSAGES.maps.noticeLabel}: ${SETTINGS_MESSAGES.maps.noticeText}`,
    "Visible to signed-in users: this key is sent to the browsers of signed-in users so they can load Google maps, so anyone signed in can read it. In Google Cloud, restrict it to this installation's public address and to the Maps JavaScript API.",
  );
  assert.equal(
    SETTINGS_MESSAGES.maps.removeText,
    "Members will no longer be offered Google maps. A page that shows one keeps it until it is reloaded or another map is chosen. This does not end the key at Google: delete it in Google Cloud too. You can save a key again later.",
  );
});

test("the app has no place to enter a Google Maps key but the Maps group in Settings", () => {
  const root = fileURLToPath(new URL("../src", import.meta.url));
  const files = readdirSync(root, { recursive: true }).filter((name) => /\.(jsx?|css)$/.test(name));
  assert.ok(files.length > 50, "the sources were read");
  const saying = (pattern) => files.filter((name) => pattern.test(readFileSync(`${root}/${name}`, "utf8"))).map((name) => name.replaceAll("\\", "/")).sort();
  assert.deepEqual(saying(/Connect Google Maps|Maps JavaScript API key|Connect your Maps|setGoogleKey|keyDraft/), ["admin/settingsClient.js"]);
  assert.deepEqual(saying(/googleMapsKey/), ["admin/SettingsPage.jsx", "admin/settingsClient.js"]);
  // Google's script is asked for in one place.
  assert.deepEqual(saying(/maps\.googleapis\.com/), ["MapCanvas.jsx"]);
});

const reply = (status, body) => ({ status, json: async () => body });

test("the request: one GET of the route, uncached, and each reply's answer", async () => {
  const calls = [];
  const key = madeKey();
  const answer = await askGoogleKey({ fetcher: async (url, init) => { calls.push([url, init]); return reply(200, { state: "ready", key }); } });
  assert.equal(answer.kind === "ready" && answer.key === key, true);
  const [[url, init]] = calls;
  assert.deepEqual([url, init.method ?? "GET", init.cache, init.credentials, init.body], [MAPS_KEY_URL, "GET", "no-store", "same-origin", undefined]);
  assert.equal(MAPS_KEY_URL, "/api/v1/maps/google-key");
  const of = (status, body) => keyAnswer(status, body, mapsGoogleKeyReply);
  assert.deepEqual(of(200, { state: "none" }), { kind: "none" });
  assert.deepEqual(of(200, { state: "unreadable" }), { kind: "unreadable" });
  for (const [status, body] of [[200, null], [200, {}], [200, { state: "ready" }], [200, { state: "none", key: "k" }], [500, { error: { code: "internal_error" } }], [503, { error: { code: "updating" } }], [200, { state: "other" }]]) {
    assert.deepEqual(of(status, body), { kind: "unknown" }, JSON.stringify(body));
  }
  for (const [code, why] of [["not_signed_in", "signedOut"], ["access_changed", "deactivated"], ["two_step_setup_required", "setupOwed"]]) {
    assert.deepEqual(of(401, { error: { code, message: "m" } }), { kind: "session", why, message: "m" }, code);
  }
  assert.equal(of(403, { error: { code: "access_changed", accountId: "a" } }).accountId, "a");
});

test("the request: no answer, a broken body and 10 seconds without one are not known; abandoned, it is aborted", async () => {
  assert.deepEqual(await askGoogleKey({ fetcher: async () => { throw new Error("offline"); } }), { kind: "unknown" });
  assert.deepEqual(await askGoogleKey({ fetcher: async () => ({ status: 200, json: async () => { throw new Error("cut"); } }) }), { kind: "unknown" });
  assert.equal(MAPS_KEY_LIMIT_MS, 10000);
  for (const fetcher of [() => new Promise(() => {}), async () => ({ status: 200, json: () => new Promise(() => {}) })]) {
    let signal;
    const answer = await askGoogleKey({ timeoutMs: 20, rules: async () => ({ mapsGoogleKeyReply }), fetcher: (url, init) => { signal = init.signal; return fetcher(); } });
    assert.deepEqual([answer.kind, signal.aborted], ["unknown", true]);
  }
  const controller = new AbortController();
  let signal;
  const asked = askGoogleKey({ signal: controller.signal, rules: async () => ({ mapsGoogleKeyReply }), fetcher: (url, init) => { signal = init.signal; return new Promise(() => {}); } });
  await turn();
  controller.abort();
  assert.deepEqual([(await asked).kind, signal.aborted], ["unknown", true]);
});

// Random orders of every event of the two tables, the page's own and the frame's, current and from frames that are
// gone, twice and after the end. A failed map is sent only for a frame that is not shown, as the page does.

const LIST_STATES = ["closed", "asking", "ready", "none", "unreadable", "unknown", "nothing", "ended"];
const MAP_STATES = ["own", "opening", "ready-waiting", "google", "exchange-waiting", "ended"];
const EVENTS = ["open", "answer", "close", "dialog", "chooseGoogle", "chooseOwn", "ready", "failed", "refused", "held", "dismiss", "gone", "back"];
const mapStateOf = (state) => {
  if (state.isEnded) return "ended";
  if (state.shown === "google") return state.choice === "google" ? "google" : "exchange-waiting";
  return state.choice === "google" ? (state.frame.isReady ? "ready-waiting" : "opening") : "own";
};
const listStateOf = (state) => (state.isEnded ? "ended" : state.list?.state ?? "closed");

test("random orders: never without a map, no frame or key after the end, no exchange under a held pointer, one request", async () => {
  let seed = 20270102;
  const random = (below) => {
    seed = (seed * 48271) % 2147483647;
    return seed % below;
  };
  const counts = new Map();
  const count = (what) => counts.set(what, (counts.get(what) ?? 0) + 1);
  for (let run = 0; run < 1200; run += 1) {
    const { choice, requests, send } = made();
    const keys = [];
    const wrong = [];
    let highest = 0;
    let isHeld = false;
    for (let at = 0; at < 120; at += 1) {
      const before = choice.get();
      // The mix: leaving and coming back are rare, so that the rest is reached.
      let type = EVENTS[random(EVENTS.length)];
      if (type === "gone" && random(6) !== 0) type = "chooseGoogle";
      if (type === "dialog" && random(3) !== 0) type = "answer";
      if (type === "chooseOwn" && random(2) !== 0) type = "ready";
      // While Google is opened a pointer goes down and the script comes more often than by chance alone.
      if (mapStateOf(before) === "opening" && random(3) === 0) type = before.isHeld ? "ready" : "held";
      // Over Google's map a pointer goes down, and what would exchange it comes while it is held.
      if (mapStateOf(before) === "google" && random(3) === 0) type = before.isHeld ? ["chooseOwn", "refused"][random(2)] : "held";
      if (mapStateOf(before) === "google" && random(25) === 0) type = "gone";
      const frameId = random(4) === 0 ? random(before.asked + 2) : before.frame?.id ?? random(before.asked + 2);
      if (type === "failed" && before.shown === "google" && before.frame?.id === frameId) type = "held";
      if (type === "answer") {
        if (requests.length === 0) continue;
        const request = requests[random(4) === 0 ? random(requests.length) : requests.length - 1];
        const key = madeKey();
        const kinds = ["ready", "ready", "ready", "none", "unreadable", "unknown", "session"];
        const kind = kinds[random(kinds.length)];
        if (kind === "ready") keys.push(key);
        request.resolve(kind === "ready" ? { kind, key } : { kind });
        request.isAnswered = true;
        await turn();
      } else if (type === "held") {
        isHeld = !isHeld;
        send(type, { isHeld });
      } else send(type, { id: frameId });
      const state = choice.get();
      if (type === "gone" || type === "back") isHeld = state.isHeld;
      count(`event ${type}`);
      count(`list ${listStateOf(state)}`);
      count(`map ${mapStateOf(state)}`);
      count(`${listStateOf(before)} / ${type}`);
      count(`${mapStateOf(before)} > ${type}`);
      const note = (fault) => wrong.push(`${fault} after ${type} at ${at} of run ${run}`);
      if (state.shown !== "own" && state.shown !== "google") note("no map");
      if (state.shown === "google" && !(state.frame?.isReady)) note("Google's map without a ready frame");
      if (state.choice === "google" && !state.frame) note("Google chosen with no frame");
      if (state.choice === "own" && state.shown === "own" && state.frame) note("a frame kept for nothing");
      if (state.frame && before.frame && state.frame.id !== before.frame.id && state.frame.id <= highest) note("a frame taken up again");
      highest = Math.max(highest, state.frame?.id ?? 0);
      if (before.isHeld && state.isHeld && before.shown !== state.shown && type !== "gone") note("exchanged under a held pointer");
      if ((type === "close" || type === "dialog") && state.list) note("the list still open");
      if (state.isEnded && (state.frame || state.list || state.shown !== "own")) note("something left after the end");
      // Only the answer that the open list has, and the frame there is, have a key.
      const allowed = [state.list?.key, state.frame?.key].filter(Boolean);
      const text = JSON.stringify(state);
      if (keys.some((key) => text.includes(key) && !allowed.includes(key))) note("a key kept");
      if (keys.some((key) => JSON.stringify(choice.view()).includes(key))) note("a key in the view");
      // One request is out while the list asks, and none otherwise.
      const out = requests.filter((request) => !request.signal.aborted && !request.isAnswered).length;
      if (out !== (state.list?.state === "asking" ? 1 : 0)) note(`${out} requests out`);
      assert.deepEqual(wrong, []);
    }
  }
  for (const event of EVENTS) assert.ok((counts.get(`event ${event}`) ?? 0) >= 500, `event ${event}: ${counts.get(`event ${event}`)}`);
  for (const state of LIST_STATES) assert.ok((counts.get(`list ${state}`) ?? 0) >= 200, `list ${state}: ${counts.get(`list ${state}`)}`);
  for (const state of MAP_STATES) assert.ok((counts.get(`map ${state}`) ?? 0) >= 200, `map ${state}: ${counts.get(`map ${state}`)}`);
  for (const cell of [
    "asking / answer", "asking / close", "asking / dialog", "asking / gone", "ready / chooseGoogle", "ready / close", "ready / gone",
    "opening > chooseOwn", "opening > ready", "opening > failed", "opening > refused", "opening > held", "opening > dialog", "opening > gone",
    "ready-waiting > held", "ready-waiting > refused", "ready-waiting > chooseOwn", "google > chooseOwn", "google > refused", "google > gone",
    "exchange-waiting > held", "exchange-waiting > chooseGoogle", "ended > ready", "ended > answer",
  ]) assert.ok((counts.get(cell) ?? 0) >= 5, `${cell}: ${counts.get(cell) ?? 0}`);
});

test("the state begins with the own map and nothing else", () => {
  const start = initialChoice();
  assert.deepEqual([start.shown, start.choice, start.frame, start.list, start.isHeld], ["own", "own", null, null, false]);
  assert.equal(nextChoice(start, { type: "nothing of ours" }), start);
});
