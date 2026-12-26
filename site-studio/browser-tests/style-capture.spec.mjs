import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { invitePanel, openInvitePanel } from "./invite-helpers.mjs";
import {
  PROTOTYPE_PATH, SECOND, answerPrototypeProject, secondServerProjects, setUpSecondServer, signInThroughApi,
} from "./project-test-helpers.mjs";
import { SIGN_IN_ADMIN, accountThroughApi, completeSetupThroughApi } from "./two-step-helpers.mjs";

// The capture (story 1.20, spec 2, D-11, D-15; criterion 13; extended by story 1.21, spec 2, D-12).
// It visits 47 screen states in desktop Chromium, each at 1280 x 800 and again at 390 x 844 (the same
// page, `setViewportSize`), and writes, per state and width, four files into `<STYLE_CAPTURE_OUT>`:
//
//   <state>-<width>.json         every element's computed style and its pseudo-elements' (story 1.20's file)
//   <state>-<width>.dom.json     every element in document order: path, tag, attributes (class as a sorted
//                                token array), own text; with document.title and document.body.className
//   <state>-<width>.aria.yml     `page.locator("body").ariaSnapshot()`
//   <state>-<width>.forced.json  per element, the computed style under forced hover, focus-visible, focus,
//                                and the attributes the code can set (aria-disabled, disabled, aria-invalid)
//
// qa/style-equivalence/compare-computed.mjs compares the first and last; compare-dom.mjs the middle
// two. The capture does not assert how anything looks. It runs only when STYLE_CAPTURE_OUT names an
// EMPTY output folder, never when CI is set, and only in the `chromium` project; CI never sets the
// variable (tests/style-capture-ci-guard.test.mjs checks that no workflow names it), so a normal run
// skips every test here.
//
// Every state is reached as the named browser file reaches it (see the comment beside each test), with
// fixed names, emails and passwords written here, never generated, so two runs of one build show the
// same text. Every password is a made-up test value, and the one map key is generated at run time and
// never printed. Values the server makes (dates, ids, links, keys) differ between runs: the DOM and
// aria files hold fixed placeholders in their place (MASKS below), each replacement counted per state
// (EXPECTED_MASKS); a count outside its expectation fails the state naming the kind, never the value.
// No authenticator key, link or recovery code is written anywhere: the `d` of state 12's QR code path is
// drawn from the account's two-step key, so the fixed text `left-out-key-derived` is written in its
// place in the computed file (and `[qr-path]` in the DOM file).
//
// A same-origin /assets/ request is fetched again up to three times when it fails (deferred I8: the
// local server drops idle connections, and Chromium gives up after two retries with
// net::ERR_TOO_MANY_RETRIES); a /assets/*.css request that still fails or is answered other than 200 or
// 304 fails the capture at once, naming the file (deferred I1): a slow machine's failed stylesheet load
// must not pass for a style difference. Requests to other hosts (fonts, map tiles) are answered empty.

test.skip(!process.env.STYLE_CAPTURE_OUT || Boolean(process.env.CI), "style capture runs only when asked, never in CI (story 1.20, D-11; story 1.21, deferred I10)");
test.skip(({ browserName }) => browserName !== "chromium", "the style capture runs in desktop Chromium only (story 1.20, D-11)");

// No trace: a trace would hold the capture's pages, requests and typed values, and the capture needs none.
test.use({ trace: "off" });

// Serial and in order: the first test needs the project's own server fresh (set-up still open), and
// the later ones build on the accounts the earlier ones made. The forced states make a capture of a
// busy screen take a while, so a test has 10 minutes.
test.describe.configure({ mode: "serial", timeout: 600_000 });

const APP = { "x-site-survey-design": "1" };
const OUT = process.env.STYLE_CAPTURE_OUT ? resolve(process.env.STYLE_CAPTURE_OUT) : null;
const WIDE = { width: 1280, height: 800 };
const NARROW = { width: 390, height: 844 };
/** Every capture waits until the DOM has been still this long and nothing animates (review E6, E7). */
const STILL_MS = 500;
/** The five prototype variables of styles.css, moved to the token file by story 1.20 (review E2). */
const PROTOTYPE_VARIABLES = ["--teal", "--deep", "--mint", "--line", "--muted"];

// Fixed test values. Each account is its own, and none is a real person's.
const PASSWORD = "a style capture tester's long passphrase";
const NEW_PASSWORD = "a style capture tester's brand-new passphrase";
const PEOPLE = {
  setup: { email: "setup.capture@harbourside.example", name: "Tess Setup", password: PASSWORD, twoStep: false },
  required: { email: "required.capture@harbourside.example", name: "Rhea Required", password: PASSWORD, twoStep: false },
  reset: { email: "reset.capture@harbourside.example", name: "Rory Reset", password: PASSWORD, twoStep: false },
  offer: { email: "offer.capture@harbourside.example", name: "Olive Offer", password: PASSWORD, twoStep: true },
  second: { email: "second.capture@harbourside.example", name: "Sam Second", password: PASSWORD, twoStep: true },
  // Story 1.21's states (29 to 47): one account each where a state changes the account or uses a link up.
  profile: { email: "profile.capture@harbourside.example", name: "Mia Profile", password: PASSWORD, twoStep: false },
  warn: { email: "warn.capture@harbourside.example", name: "Wes Warn", password: PASSWORD, twoStep: false },
  ended: { email: "ended.capture@harbourside.example", name: "Ena Ended", password: PASSWORD, twoStep: false },
  resetDone: { email: "resetdone.capture@harbourside.example", name: "Rex Done", password: PASSWORD, twoStep: false },
};
const INVITEE = { email: "invitee.capture@harbourside.example", name: "Ines Invitee", role: "standard" };
/** Invitations of states 31 and 46 (first server), 36 and 37 (second server): each its own, none accepted. */
const INVITEE_31 = { email: "invitee31.capture@harbourside.example", name: "Ivy Thirtyone", role: "standard" };
const INVITEE_46 = { email: "invitee46.capture@harbourside.example", name: "Ian Fortysix", role: "standard" };
const INVITEE_36 = { email: "panel36.capture@harbourside.example", name: "Pia Panel", role: "standard" };
const INVITEE_37 = { email: "links37.capture@harbourside.example", name: "Lin Links", role: "standard" };
/** A made-up administrator recovery code of the shape the page accepts (24 letters of its alphabet); it is never sent anywhere. */
const MADE_UP_RECOVERY_CODE = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const RECOVERY_PASSWORD = "a made-up recovery capture passphrase";
const INVITED_PASSWORD = "an invited capture person's long passphrase";
const DETAIL_PERSON = { email: "detail.capture@harbourside.example", name: "Dana Detail", password: PASSWORD };
const PROJECT_NAMES = ["Capture North site", "Capture South site"];
/** The first sign-in server's list, answered by `page.route` as projects.spec.mjs answers it. */
const LIST = [
  { id: "11111111-1111-4111-8111-111111111111", name: "The Only Project", createdAt: "2026-11-30T09:00:00.000Z", role: "editor", scope: { name: "Initial design", state: "in_progress" }, lastActivityAt: "2026-11-30T09:00:00.000Z" },
  { id: "22222222-2222-4222-8222-222222222222", name: "The Other Project", createdAt: "2026-11-30T10:00:00.000Z", role: "editor", scope: { name: "Initial design", state: "in_progress" }, lastActivityAt: "2026-11-30T10:00:00.000Z" },
];
/** This file's own network address for its one counted sign-in failure (test-addresses.mjs has none for it). */
const OWN_ADDRESS = "fd00:ca:0:1::1";
const ONE_MESSAGE = "That email and password do not match.";
const SESSION_COOKIE = /^__Host-ssd-[0-9a-f]{32}$/;

/** The states, in the table's order (the file's name numbers them). */
const STATES = [
  "01-setup", "02-sign-in", "03-sign-in-refused", "04-projects-list", "05-create-project", "06-project-page",
  "07-workspace", "08-account-menu", "09-pending-notice", "10-sign-out-warning", "11-my-account",
  "12-two-step-setup", "13-two-step-required", "14-session-ended", "15-reset-notice", "16-users",
  "17-user-detail-reset-link", "18-invite-panel", "19-admin-projects", "20-project-members", "21-settings",
  "22-remove-key", "23-activity", "24-invitation", "25-reset-password", "26-recover", "27-two-step-offer",
  "28-second-step",
  // Added by story 1.21 (brownfield.md section 7).
  "29-signin-field-errors", "30-setup-field-errors", "31-invitation-field-errors", "32-reset-field-errors",
  "33-recover-alert", "34-my-account-errors", "35-invite-field-errors", "36-invite-result",
  "37-users-links-status", "38-user-detail-step", "39-members-field-error", "40-members-remove-step",
  "41-settings-errors", "42-activity-date-error", "43-create-project-error", "44-required-signout-warning",
  "45-ended-signout-warning", "46-invitation-accept-failed", "47-reset-done",
];

const servers = (testInfo) => signInServers(testInfo.project.name);
const jsonReply = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const isPath = (path) => (url) => new URL(url).pathname === path;
const signInHeading = (page, installationName = SIGN_IN_ADMIN.installationName) => page.getByRole("heading", { name: `Sign in to ${installationName}` });
const menuButton = (page) => page.locator(".account-trigger");
const accountGroup = (page) => page.getByRole("group", { name: "Account" });
const myAccount = (page) => page.getByRole("dialog", { name: "My account" });

// ---------------------------------------------------------------------------------------------
// Failed stylesheet requests (deferred I1)
// ---------------------------------------------------------------------------------------------

/**
 * Watches `page` for a same-origin /assets/*.css request that fails or is answered other than 200
 * or 304. The first one is kept and the page is closed at once, so the test stops at its next step;
 * `check()` throws the error naming the file.
 */
function watchStylesheets(page) {
  const failures = [];
  const isStylesheet = (url) => {
    const address = new URL(url);
    return address.hostname === "127.0.0.1" && /^\/assets\/.+\.css$/.test(address.pathname);
  };
  const fail = (url, what) => {
    if (failures.length > 0) return;
    failures.push(new Error(`The stylesheet ${new URL(url).pathname} ${what}: the capture is stopped, so a failed load cannot pass for a style difference.`));
    page.close().catch(() => {});
  };
  page.on("response", (response) => {
    if (isStylesheet(response.url()) && ![200, 304].includes(response.status())) fail(response.url(), `was answered ${response.status()}`);
  });
  page.on("requestfailed", (request) => {
    if (isStylesheet(request.url())) fail(request.url(), `failed (${request.failure()?.errorText ?? "no reason given"})`);
  });
  return { check() { if (failures.length > 0) throw failures[0]; } };
}

// ---------------------------------------------------------------------------------------------
// The capture
// ---------------------------------------------------------------------------------------------

/**
 * Runs in the page: waits until nothing animates and the DOM has not changed for `stillMs`
 * (review E6, E7), or fails after 20 seconds.
 */
function waitUntilStill(stillMs) {
  return new Promise((resolveStill, rejectStill) => {
    let last = performance.now();
    const started = last;
    const observer = new MutationObserver(() => { last = performance.now(); });
    observer.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
    const tick = () => {
      const now = performance.now();
      if (document.getAnimations().length === 0 && now - last >= stillMs) {
        observer.disconnect();
        resolveStill();
      } else if (now - started > 20_000) {
        observer.disconnect();
        rejectStill(new Error("The page did not settle (an animation or a DOM change kept going) within 20 seconds."));
      } else {
        setTimeout(tick, 50);
      }
    };
    tick();
  });
}

/**
 * Runs in the page: every element in document order (the head and the `.leaflet-container`
 * subtree left out), each with its path and its computed style, and for its pseudo-elements that
 * exist, `::before`, `::after`, `::placeholder`, `::marker` and `::backdrop`. Custom properties
 * (names starting `--`) are not read per element; the five prototype variables are read once from
 * `html`. A property list is kept once (`props`) and an element's own only if it differs.
 */
function collectStyles(prototypeVariables) {
  const KEY_DERIVED_PLACEHOLDER = "left-out-key-derived";
  const readStyle = (style) => {
    const names = [];
    const values = [];
    for (const name of style) {
      if (name.startsWith("--")) continue;
      names.push(name);
      values.push(style.getPropertyValue(name));
    }
    return { names, values };
  };
  const root = document.documentElement;
  const rootStyle = getComputedStyle(root);
  const props = readStyle(rootStyle).names;
  const same = (names) => names.length === props.length && names.every((name, index) => name === props[index]);
  const protoVars = {};
  for (const name of prototypeVariables) protoVars[name] = rootStyle.getPropertyValue(name).trim();
  const entry = (style) => {
    const read = readStyle(style);
    return same(read.names) ? { s: read.values } : { s: read.values, n: read.names };
  };
  const elements = [];
  let pseudoCount = 0;
  let keyDerivedReplaced = 0;
  const visit = (element, path) => {
    const style = getComputedStyle(element);
    const record = { p: path, ...entry(style) };
    // The two-step QR code's path is drawn from an authenticator key, so its `d` is never recorded:
    // a fixed placeholder stands in its place (`path` elements inside the QR code only; every other
    // path's `d` is kept). Replacements are counted so the caller can check the count.
    if (element.localName === "path" && element.closest('[data-testid="two-step-qr"]')) {
      const at = (record.n ?? props).indexOf("d");
      if (at >= 0) {
        record.s[at] = KEY_DERIVED_PLACEHOLDER;
        keyDerivedReplaced += 1;
      }
    }
    const extras = {};
    for (const [kind, pseudo] of [["before", "::before"], ["after", "::after"]]) {
      const content = getComputedStyle(element, pseudo).getPropertyValue("content");
      if (content !== "none" && content !== "normal") extras[kind] = entry(getComputedStyle(element, pseudo));
    }
    if (element.matches("input, textarea")) extras.placeholder = entry(getComputedStyle(element, "::placeholder"));
    if (style.getPropertyValue("display") === "list-item") extras.marker = entry(getComputedStyle(element, "::marker"));
    let modal = false;
    try { modal = element.matches(":modal"); } catch { modal = false; }
    if (modal) extras.backdrop = entry(getComputedStyle(element, "::backdrop"));
    if (Object.keys(extras).length > 0) {
      record.x = extras;
      pseudoCount += Object.keys(extras).length;
    }
    elements.push(record);
    if (element.matches(".leaflet-container")) return;
    let index = 0;
    for (const child of element.children) {
      if (!(element === root && child.localName === "head")) visit(child, `${path}/${child.localName}[${index}]`);
      index += 1;
    }
  };
  visit(root, "html");
  return { props, protoVars, elements, pseudoCount, keyDerivedReplaced };
}

// ---------------------------------------------------------------------------------------------
// Failed asset requests, fetched again (deferred I8)
// ---------------------------------------------------------------------------------------------

// What was found (not run: the build session runs every capture). The servers are `wrangler dev` on
// https (browser-tests/serve.mjs), whose workerd listener closes a connection that has been idle for
// about five seconds (node_modules/miniflare/dist/src/index.js, the comment above the dispatcher's
// `keepAliveTimeout: 1e3`: "Close idle client sockets before workerd's 5s idle timeout"). A capture
// is full of such gaps (a slow scrypt sign-in, the forced-state pass of a busy screen), after which
// Chromium's pool of idle keep-alive connections to 127.0.0.1 (up to six) holds sockets the server has
// closed. A navigation then asks for the stylesheet and the script chunks in parallel on those
// sockets; Chromium resends a request that fails on a reused connection, but only twice
// (HttpNetworkTransaction's retry limit), and each resend can draw another dead socket from the same
// pool, so the third failure becomes net::ERR_TOO_MANY_RETRIES. A fresh connection that fails would
// show as ERR_CONNECTION_RESET instead, which story 1.20's runs never reported. It happens on about
// half the runs because it needs an idle gap of five seconds or more just before a page load. Unproven
// here: it is the explanation that fits the error and the code, not a measurement. Story 1.17 (pull
// request 34, round 2) counted refused handshakes and points to the certificate instead: see
// CHROMIUM_ARGS in playwright.config.mjs.
//
// So the capture's own assets are not left to Chromium's connection pool: each same-origin /assets/
// request is answered through `route.fetch()` (Playwright's own client, with a fresh connection when
// the old one is dead) and fetched again, up to three more times, when it throws or is not answered
// 200 or 304. Only when the retries are used up does the page see the failure, and the stylesheet
// watcher above then stops the capture naming the file.
const ASSET_RETRIES = 3;
const isOwnAsset = (url) => url.hostname === "127.0.0.1" && url.pathname.startsWith("/assets/");

async function serveAsset(route) {
  const path = new URL(route.request().url()).pathname;
  let last = null;
  for (let attempt = 0; attempt <= ASSET_RETRIES; attempt += 1) {
    try {
      const response = await route.fetch();
      if ([200, 304].includes(response.status())) {
        if (attempt > 0) console.log(`ASSET RETRIED ${path}: answered after ${attempt} more ${attempt === 1 ? "try" : "tries"}`);
        return await route.fulfill({ response });
      }
      last = response;
    } catch (error) {
      last = error;
    }
  }
  console.log(`ASSET FAILED ${path}: still failing after ${ASSET_RETRIES} more tries`);
  try {
    // A bad answer is shown to the page as it was (the stylesheet watcher names it); no answer is a failed request.
    if (last && typeof last.status === "function") await route.fulfill({ response: last });
    else await route.abort("failed");
  } catch {
    // The page closed meanwhile (the watcher stopped the capture).
  }
}

// ---------------------------------------------------------------------------------------------
// Masking (story 1.21, D-12 step 2; review E3)
// ---------------------------------------------------------------------------------------------

const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
/**
 * Times the server or the clock makes (expiries, last use, event times, dates of creation), replaced
 * by `[time]` wherever they show in text or an attribute (`datetime`, `title`, `aria-label`, ...).
 */
const TIME_PATTERNS = [
  { source: String.raw`\b\d{1,2} (?:${MONTHS}) \d{4}(?:, \d{2}:\d{2}(?::\d{2})?)?`, replacement: "[time]" },
  { source: String.raw`\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z`, replacement: "[time]" },
  // "Last used now" is written while the session's last use is under a minute old, a date after that.
  { source: String.raw`\bLast used now\b`, replacement: "Last used [time]" },
];
/** Settings' saved-key line shows the last four characters of the key: part of a secret, never written. */
const KEY_LAST4 = { source: String.raw`\bending in \S{4}`, replacement: "ending in [key-last4]" };
/**
 * The ids the server makes for projects and accounts (UUIDs), outside `href`s: in an option's `value`, a radio
 * group's `name` and the `id` and `aria-labelledby` built from them (the invite panel's project rows). They differ
 * on every run, so each becomes `[uuid]`; the base's control run showed them varying (story 1.21, spec 2).
 */
const UUID = { source: "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", replacement: "[uuid]" };
/** The path segments of the app's own addresses; any other segment of an `href` is an id and becomes `[id]`. */
const STATIC_SEGMENTS = ["administration", "users", "projects", "activity", "settings", "invite", "reset", "recover", "setup"];
/** The app's own absolute address (the test server's), which differs per run: Settings' URL field shows it. */
const APP_ADDRESS = { source: "https?://(?:127\\.0\\.0\\.1|localhost|\\[::1\\])(?::[0-9]+)?[^\\s\"'<>]*", replacement: "[app-address]" };
const DOM_CONFIG = { times: TIME_PATTERNS, last4: KEY_LAST4, uuid: UUID, address: APP_ADDRESS, staticSegments: STATIC_SEGMENTS };

/**
 * Each state's expected replacement counts in the DOM file, by kind, exact (D-12 step 2: a count that
 * differs fails the state); a kind not listed for a state is expected 0. The secrets: `two-step-key` (the
 * key's text, state 12) and `qr-path` (the QR code's path data, state 12), `invite-link` (the link
 * field's value, state 36), `reset-link` (the reset link field's value, state 17), `recovery-code` (a
 * recovery code list item, or the recovery code field's value: none in any state), `key-last4`
 * (Settings' saved-key line, state 22), `password` (the value attribute of an `input[type="password"]` or of a Settings secret's masked text
 * field (story 1.18, spec 7), found by value in the aria snapshot too) and `app-address` (the test server's absolute
 * `http://127.0.0.1:<port>...` address, a pattern, in text and attributes). `time`, `href-id` and `uuid` (a server-made
 * id outside an `href`) follow the states' data (rows, sessions,
 * links), which the fixed flow of this file makes the same on every run. The counts are the ones two
 * runs of the base (8edcf38) measured from the `MASKED` lines each capture prints (story 1.21, spec 2,
 * 2026-12-12); a state whose screen gains or loses a row, a date or a link changes its count here.
 * The counts of the aria snapshot are held in the same entries as `aria:<kind>` keys and are exact too (absent
 * means 0): the aria text is masked by the same rules, and a kind it shows more or less often than expected
 * fails the state. The `time` counts of states 23 and 42 (Activity) depend on every activity row the earlier
 * tests of this serial run create (each sign-in, invitation, role change and so on is a row), so a change to
 * an earlier test, or to the order of the tests, changes them.
 */
const EXPECTED_MASKS = {
  "04-projects-list": { "href-id": 2, time: 4, "aria:time": 4, "aria:uuid": 2, "aria:href-id": 2 },
  "05-create-project": { "href-id": 2, time: 4, "aria:time": 4, "aria:uuid": 2, "aria:href-id": 2 },
  "08-account-menu": { "href-id": 2, time: 4, "aria:time": 4, "aria:uuid": 2, "aria:href-id": 2 },
  "09-pending-notice": { "href-id": 2, time: 4, "aria:time": 4, "aria:uuid": 2, "aria:href-id": 2 },
  "10-sign-out-warning": { "href-id": 2, time: 4, "aria:time": 4, "aria:uuid": 2, "aria:href-id": 2 },
  "11-my-account": { "href-id": 2, time: 11, "aria:time": 11, "aria:uuid": 2, "aria:href-id": 2 },
  "12-two-step-setup": { "href-id": 2, time: 6, "qr-path": 1, "two-step-key": 1, "aria:two-step-key": 1, "aria:time": 6, "aria:uuid": 2, "aria:href-id": 2 },
  "14-session-ended": { "href-id": 2, time: 4 },
  "15-reset-notice": { time: 1, "aria:time": 1 },
  "16-users": { "href-id": 2, time: 2, "aria:time": 4, "aria:uuid": 2, "aria:href-id": 2 },
  "17-user-detail-reset-link": { "href-id": 1, "reset-link": 1, time: 2, "aria:reset-link": 1, "aria:time": 2, "aria:uuid": 1, "aria:href-id": 1 },
  "18-invite-panel": { "href-id": 2, time: 3, uuid: 10, "aria:time": 6, "aria:uuid": 2, "aria:href-id": 2 },
  "19-admin-projects": { "href-id": 2, time: 4, "aria:time": 8, "aria:uuid": 2, "aria:href-id": 2 },
  "20-project-members": { "href-id": 2, time: 1, uuid: 1, "aria:time": 2, "aria:uuid": 2, "aria:href-id": 2 },
  "21-settings": { "app-address": 1, "aria:app-address": 1 },
  "22-remove-key": { time: 1, "key-last4": 1, "aria:time": 1, "aria:key-last4": 1, "app-address": 1, "aria:app-address": 1 },
  "23-activity": { time: 34, uuid: 2, "aria:time": 52 },
  "31-invitation-field-errors": { password: 2, "aria:password": 2 },
  "32-reset-field-errors": { password: 2, "aria:password": 2 },
  "33-recover-alert": { time: 1, "aria:time": 1, password: 2, "aria:password": 2 },
  "34-my-account-errors": { password: 2, "aria:password": 2, "href-id": 2, time: 6, "aria:time": 6, "aria:uuid": 2, "aria:href-id": 2 },
  "35-invite-field-errors": { "href-id": 2, time: 3, uuid: 10, "aria:time": 6, "aria:uuid": 2, "aria:href-id": 2 },
  "36-invite-result": { "href-id": 2, time: 6, "invite-link": 1, "aria:invite-link": 1, "aria:time": 11, "aria:uuid": 2, "aria:href-id": 2 },
  "37-users-links-status": { "href-id": 2, time: 5, "aria:time": 10, "aria:uuid": 2, "aria:href-id": 2 },
  "38-user-detail-step": { "href-id": 1, time: 1, "aria:time": 1, "aria:uuid": 1, "aria:href-id": 1 },
  "39-members-field-error": { "href-id": 2, time: 1, uuid: 1, "aria:time": 2, "aria:uuid": 2, "aria:href-id": 2 },
  "40-members-remove-step": { "href-id": 2, time: 1, uuid: 1, "aria:time": 2, "aria:uuid": 2, "aria:href-id": 2 },
  "41-settings-errors": { password: 1, "aria:password": 1, "app-address": 1, "aria:app-address": 1 },
  "42-activity-date-error": { time: 66, uuid: 2, "aria:time": 101 },
  "43-create-project-error": { "href-id": 2, time: 4, "aria:time": 4, "aria:uuid": 2, "aria:href-id": 2 },
  "45-ended-signout-warning": { time: 2 },
  "46-invitation-accept-failed": { password: 2, "aria:password": 2 },
};

/**
 * Runs in the page: every element in document order (the head and the `.leaflet-container` subtree
 * left out), each as `{ path, tag, attrs, text }`: `attrs` sorted by name with `class` as a sorted
 * token array, `text` the element's own text nodes joined and trimmed. Run-dependent values are
 * replaced as MASKS describes, counted per kind; the values of secrets are returned apart (`secrets`)
 * only so the caller can find them in the aria snapshot, and are never written.
 */
function collectDom(config) {
  const masks = {};
  const secrets = [];
  const count = (kind) => { masks[kind] = (masks[kind] ?? 0) + 1; };
  const times = config.times.map((entry) => ({ regex: new RegExp(entry.source, "g"), replacement: entry.replacement }));
  const last4 = new RegExp(config.last4.source, "g");
  const uuid = new RegExp(config.uuid.source, "g");
  const address = new RegExp(config.address.source, "g");
  const maskText = (text) => {
    let out = text.replace(address, () => { count("app-address"); return config.address.replacement; });
    for (const { regex, replacement } of times) out = out.replace(regex, () => { count("time"); return replacement; });
    out = out.replace(last4, () => { count("key-last4"); return config.last4.replacement; });
    return out.replace(uuid, () => { count("uuid"); return config.uuid.replacement; });
  };
  const known = new Set(config.staticSegments);
  const maskHref = (href) => {
    if (!href.startsWith("/")) return href;
    const cut = href.search(/[?#]/);
    const pathPart = cut < 0 ? href : href.slice(0, cut);
    const rest = cut < 0 ? "" : href.slice(cut);
    const masked = pathPart.split("/").map((segment) => (segment === "" || known.has(segment) ? segment : "[id]")).join("/")
      + (rest === "" ? "" : `${rest[0]}[fragment]`);
    if (masked !== href) count("href-id");
    return masked;
  };
  const secret = (kind, value) => {
    if (value) secrets.push({ kind, value });
    count(kind);
    return `[${kind}]`;
  };
  const ownText = (element) => {
    let text = "";
    for (const node of element.childNodes) if (node.nodeType === 3) text += node.nodeValue;
    return text.trim();
  };
  const elements = [];
  const visit = (element, path) => {
    let text = ownText(element);
    const codes = element.closest('[data-testid="two-step-codes"]');
    if (element.matches('[data-testid="two-step-key"]')) text = secret("two-step-key", text);
    else if (codes && text !== "") text = secret("recovery-code", text);
    else text = maskText(text);
    const attrs = {};
    for (const name of [...element.attributes].map((attribute) => attribute.name).sort()) {
      let value = element.getAttribute(name);
      if (name === "class") {
        attrs.class = value.split(/\s+/).filter(Boolean).sort();
        continue;
      }
      if (name === "value" && element.matches("input#invite-link")) value = secret("invite-link", value);
      else if (name === "value" && element.matches("input.reset-link-field")) value = secret("reset-link", value);
      else if (name === "value" && element.matches("input#recover-code") && value !== "") value = secret("recovery-code", value);
      else if (name === "value" && element.matches('input[type="password"], input.settings-secret') && value !== "") value = secret("password", value);
      else if (name === "href") value = maskHref(value);
      else if (name === "d" && element.localName === "path" && element.closest('[data-testid="two-step-qr"]')) { count("qr-path"); value = "[qr-path]"; }
      else value = maskText(value);
      attrs[name] = value;
    }
    elements.push({ path, tag: element.localName, attrs, text });
    if (element.matches(".leaflet-container")) return;
    let index = 0;
    for (const child of element.children) {
      if (!(element === document.documentElement && child.localName === "head")) visit(child, `${path}/${child.localName}[${index}]`);
      index += 1;
    }
  };
  visit(document.documentElement, "html");
  return { title: document.title, bodyClass: document.body.className, elements, masks, secrets };
}

/** The same masking for the aria snapshot's text: the secrets found in the DOM by value, then the patterns. */
function maskAria(yaml, secrets) {
  const counts = {};
  const add = (kind, n) => { if (n > 0) counts[`aria:${kind}`] = (counts[`aria:${kind}`] ?? 0) + n; };
  let out = yaml;
  for (const { kind, value } of secrets) {
    for (const variant of new Set([value, value.replace(/\s+/g, " ")])) {
      const parts = out.split(variant);
      if (parts.length > 1) {
        add(kind, parts.length - 1);
        out = parts.join(`[${kind}]`);
      }
    }
  }
  out = out.replace(new RegExp(APP_ADDRESS.source, "g"), () => { add("app-address", 1); return APP_ADDRESS.replacement; });
  for (const entry of TIME_PATTERNS) {
    out = out.replace(new RegExp(entry.source, "g"), () => { add("time", 1); return entry.replacement; });
  }
  out = out.replace(new RegExp(KEY_LAST4.source, "g"), () => { add("key-last4", 1); return KEY_LAST4.replacement; });
  out = out.replace(new RegExp(UUID.source, "g"), () => { add("uuid", 1); return UUID.replacement; });
  out = out.replace(/(\/url: )(\S+)/g, (whole, lead, href) => {
    if (!href.startsWith("/")) return whole;
    const cut = href.search(/[?#]/);
    const pathPart = cut < 0 ? href : href.slice(0, cut);
    const rest = cut < 0 ? "" : href.slice(cut);
    const masked = pathPart.split("/").map((segment) => (segment === "" || STATIC_SEGMENTS.includes(segment) ? segment : "[id]")).join("/")
      + (rest === "" ? "" : `${rest[0]}[fragment]`);
    if (masked !== href) add("href-id", 1);
    return `${lead}${masked}`;
  });
  return { yaml: out, counts };
}

/**
 * Checks a state's DOM and aria replacement counts against EXPECTED_MASKS and that no secret, date, saved
 * key's last characters or UUID is left in what will be written. Throws naming the state and the kind, never a value.
 */
function checkMasks(name, dom, yaml, ariaCounts) {
  const expected = EXPECTED_MASKS[name] ?? {};
  const problems = [];
  const domKinds = new Set([...Object.keys(dom.masks), ...Object.keys(expected).filter((kind) => !kind.startsWith("aria:"))]);
  for (const kind of domKinds) {
    const got = dom.masks[kind] ?? 0;
    const want = expected[kind] ?? 0;
    if (got !== want) problems.push(`${kind}: ${got} replaced, expected ${want}`);
  }
  const ariaKinds = new Set([...Object.keys(ariaCounts), ...Object.keys(expected).filter((kind) => kind.startsWith("aria:"))]);
  for (const kind of ariaKinds) {
    const got = ariaCounts[kind] ?? 0;
    const want = expected[kind] ?? 0;
    if (got !== want) problems.push(`${kind}: ${got} replaced in the aria snapshot, expected ${want}`);
  }
  const written = JSON.stringify(dom.elements) + yaml;
  for (const { kind, value } of dom.secrets) {
    for (const variant of new Set([value, value.replace(/\s+/g, " ")])) {
      if (written.includes(variant)) problems.push(`${kind}: a value is still present after masking`);
    }
  }
  for (const entry of TIME_PATTERNS.slice(0, 2)) {
    if (new RegExp(entry.source).test(written)) problems.push("time: a date or time is still present after masking");
  }
  if (new RegExp(UUID.source).test(written)) problems.push("uuid: an id is still present after masking");
  if (new RegExp(APP_ADDRESS.source).test(written)) problems.push("app-address: the app's address is still present after masking");
  // (The placeholder itself, "ending in [key-last4]", is four non-space characters too: it is not a residue.)
  if (new RegExp(String.raw`\bending in (?!\[key-last4\])\S{4}`).test(written)) problems.push("key-last4: a saved key's last characters are still present after masking");
  if (problems.length > 0) {
    throw new Error(`State ${name}: the masking counts are not as expected (counts only, no value is shown): ${[...new Set(problems)].join("; ")}.`);
  }
}

// ---------------------------------------------------------------------------------------------
// Forced states (story 1.21, D-12 step 3)
// ---------------------------------------------------------------------------------------------

/** Every visible element of these kinds gets forced `hover`; the second list gets forced focus (a keyboard focus, then a click's). */
const FORCE_HOVER = "button, a[href]";
const FORCE_FOCUS = "button, a[href], input, select, textarea, [tabindex]";

/**
 * The attributes the Epic 1 code can set, and the elements whose JSX sets each, found by a search of
 * `aria-disabled`, `disabled=` and `aria-invalid` in src/admin, src/account, src/projects,
 * src/AccountMenu.jsx and src/main.jsx at 8edcf38 (review E4). Each entry is `[file, line, selector]`:
 * the line of the JSX that sets the attribute and a selector for the element it makes. A selector is as
 * narrow as the element's classes and place allow, so some reach a few siblings the JSX does not set
 * the attribute on (noted); a sibling forced the same way in both builds cannot make a false difference,
 * and a control the code never marks is never listed (class-map.md section 1's notes: Activity's two
 * `select`s, Settings' `select`, `invite-link`, `reset-link-field`). The attribute is set to "true" (or
 * empty for `disabled`), read, and restored to its earlier value or absence.
 */
const FORCED_ATTRIBUTES = {
  "aria-disabled": [
    ["admin/ActivityPage.jsx", 510, ".activity-more button.users-button"],
    ["admin/InvitationPage.jsx", 99, ".invitation-card button.invitation-button[type=\"button\"]"],
    ["admin/InvitationPage.jsx", 215, "button.invitation-retry"],
    ["admin/InvitationPage.jsx", 245, "form.invitation-form button.invitation-button[type=\"submit\"]"],
    ["admin/InvitePanel.jsx", 250, "button.invite-button[type=\"submit\"]"],
    ["admin/NewPasswordForm.jsx", 145, "form.invitation-form button.invitation-button[type=\"submit\"]"],
    ["admin/ProjectMembers.jsx", 483, ".project-members button.users-button.secondary:not(.project-members-action)"],
    ["admin/ProjectMembers.jsx", 606, ".project-members form button.users-button[type=\"submit\"]"],
    ["admin/ProjectMembers.jsx", 681, ".project-members button.project-members-action"],
    ["admin/ProjectMembers.jsx", 689, ".project-members button.project-members-action"],
    ["admin/ProjectMembers.jsx", 718, ".project-members button.users-button:not(.secondary):not([type=\"submit\"])"],
    ["admin/RecoverPage.jsx", 81, "form.invitation-form button.invitation-button[type=\"submit\"]"],
    ["admin/ResetPasswordPage.jsx", 84, ".invitation-card button.invitation-button[type=\"button\"]"],
    ["admin/SettingsPage.jsx", 520, ".settings form button.users-button[type=\"submit\"]"],
    ["admin/SettingsPage.jsx", 638, ".settings-actions button.users-button.secondary"],
    ["admin/SettingsPage.jsx", 526, ".settings-status-area button.users-button.secondary"],
    ["admin/SetupPage.jsx", 184, "button.setup-button[type=\"submit\"]"],
    ["admin/SignInPage.jsx", 115, "button.signin-button[type=\"button\"]"],
    ["admin/SignInPage.jsx", 476, "button.signin-link-button"],
    ["admin/SignInPage.jsx", 610, "button.signin-button[type=\"submit\"]"],
    ["admin/SignInPage.jsx", 632, "button.signin-button[type=\"submit\"]"],
    ["admin/UnusedLinks.jsx", 54, "button.users-links-cancel"],
    // The Change role and Deactivate buttons sit straight under their section's heading; the selector also reaches Reactivate.
    ["admin/UserDetail.jsx", 879, ".user-detail-section > h3 + button.users-button.secondary"],
    ["admin/UserDetail.jsx", 961, ".user-detail-section > h3 + button.users-button.secondary"],
    ["account/MyAccount.jsx", 223, "button.two-step-button[type=\"submit\"]"],
    ["account/MyAccount.jsx", 376, "button.two-step-button[type=\"submit\"]"],
    ["account/MyAccount.jsx", 466, "button.two-step-secondary[type=\"button\"]"],
    ["account/MyAccount.jsx", 543, "button.two-step-button[type=\"submit\"]"],
    ["account/MyAccount.jsx", 545, "button.two-step-secondary[type=\"button\"]"],
    ["account/MyAccount.jsx", 608, "button.two-step-button[type=\"submit\"]"],
    ["account/MyAccount.jsx", 611, "button.two-step-secondary[type=\"button\"]"],
    ["account/MyAccount.jsx", 942, "button.two-step-button[type=\"button\"]"],
    ["account/MyAccount.jsx", 1009, "button.my-account-close"],
    ["account/TwoStepRequiredDialog.jsx", 256, ".two-step-modal-signout button.two-step-secondary"],
    ["account/TwoStepSetup.jsx", 383, "button.two-step-button[type=\"submit\"]"],
    ["account/TwoStepSetup.jsx", 384, "button.two-step-secondary[type=\"button\"]"],
    ["account/TwoStepSetup.jsx", 400, "button.two-step-button[type=\"submit\"]"],
    ["account/TwoStepSetup.jsx", 401, "button.two-step-secondary[type=\"button\"]"],
    ["AccountMenu.jsx", 280, "button.account-signout"],
    ["main.jsx", 344, ".signin-dialog button.signin-button[type=\"button\"]"],
  ],
  disabled: [
    ["projects/CreateProjectForm.jsx", 131, ".projects-form button.projects-button[type=\"submit\"]"],
    ["projects/CreateProjectForm.jsx", 132, ".projects-form button.projects-button.secondary[type=\"button\"]"],
    // The export button is the first of the two in the export row's `.activity-buttons` (the second is Cancel, which has no `disabled`).
    // The selector also reaches the first button of the filter row's `.activity-buttons` (ActivityPage.jsx 480), which never sets `disabled`.
    ["admin/ActivityPage.jsx", 535, ".activity-buttons > button.users-button:first-child"],
  ],
  "aria-invalid": [
    ["admin/ActivityPage.jsx", 467, "input[type=\"date\"]"],
    ["admin/ActivityPage.jsx", 474, "input[type=\"date\"]"],
    ["admin/InvitationPage.jsx", 112, ".invitation-field input"],
    ["admin/InvitationPage.jsx", 228, "#invitation-password"],
    ["admin/InvitePanel.jsx", 55, "fieldset.invite-project"],
    ["admin/InvitePanel.jsx", 218, "#invite-email"],
    ["admin/InvitePanel.jsx", 228, "#invite-name"],
    ["admin/NewPasswordForm.jsx", 118, "form.invitation-form input[type=\"password\"]"],
    ["admin/NewPasswordForm.jsx", 140, "form.invitation-form input[type=\"password\"]"],
    ["admin/ProjectMembers.jsx", 583, ".project-members select"],
    ["admin/RecoverPage.jsx", 75, "#recover-code"],
    ["admin/SettingsPage.jsx", 552, ".settings-field input:not([type=\"checkbox\"])"],
    ["admin/SettingsPage.jsx", 562, ".settings-field input:not([type=\"checkbox\"])"],
    ["admin/SettingsPage.jsx", 589, ".settings-field input:not([type=\"checkbox\"])"],
    ["admin/SettingsPage.jsx", 610, ".settings-field input:not([type=\"checkbox\"])"],
    ["admin/SettingsPage.jsx", 653, ".settings-field input:not([type=\"checkbox\"])"],
    ["admin/SetupPage.jsx", 26, ".setup-field input"],
    ["admin/SignInPage.jsx", 60, ".signin-field input"],
    ["admin/UserDetail.jsx", 849, ".user-detail-row input"],
    ["admin/UserDetail.jsx", 862, ".user-detail-row input"],
    ["account/MyAccount.jsx", 210, ".two-step-field input[type=\"text\"]"],
    ["account/MyAccount.jsx", 253, ".two-step-field input[type=\"password\"]"],
    ["account/TwoStepSetup.jsx", 60, ".two-step-field input"],
    ["account/TwoStepSetup.jsx", 77, ".two-step-field input"],
    ["projects/CreateProjectForm.jsx", 126, ".projects-field input"],
  ],
};
/** How many targets each `[attribute, selector]` of FORCED_ATTRIBUTES reached over the whole run, printed by `afterAll`. */
const FORCED_SELECTOR_TALLY = new Map();
/** How many forced records of each kind `f` were written over the run, printed by `afterAll`. */
const FORCED_KIND_TALLY = new Map();
/** The combination kinds of spec 10: a run that captured a state must have written each at least once. */
const REQUIRED_FORCED_KINDS = ["attr:aria-invalid+focus,focus-visible", "attr:aria-invalid+focus", "attr:disabled+hover", "attr:aria-disabled+focus,focus-visible"];
/** What the forced attributes are set to (`disabled` is a boolean attribute). */
const FORCED_ATTRIBUTE_VALUES = { "aria-disabled": "true", disabled: "", "aria-invalid": "true" };
const FORCE_CONFIG = {
  hover: FORCE_HOVER,
  focus: FORCE_FOCUS,
  attributes: Object.fromEntries(Object.entries(FORCED_ATTRIBUTES).map(([name, list]) => [name, [...new Set(list.map(([, , selector]) => selector))]])),
};

/**
 * Runs in the page: marks every visible element the forced states reach with a temporary
 * `data-capture-id` (its number, in document order) and answers each as `{ id, path, tag, className,
 * hover, focus, attributes }`. The head and the `.leaflet-container` subtree are left out, as everywhere.
 */
function markForcedTargets(config) {
  const targets = [];
  const visible = (element) => element.getClientRects().length > 0 && getComputedStyle(element).visibility !== "hidden";
  const visit = (element, path) => {
    if (visible(element)) {
      const hover = element.matches(config.hover);
      const focus = element.matches(config.focus);
      // Which selector of which attribute reached the element, so the caller can tally the selectors.
      const matched = [];
      for (const [name, selectors] of Object.entries(config.attributes)) {
        for (const selector of selectors) if (element.matches(selector)) matched.push([name, selector]);
      }
      const attributes = [...new Set(matched.map(([name]) => name))];
      if (hover || focus || attributes.length > 0) {
        const id = targets.length;
        element.setAttribute("data-capture-id", String(id));
        targets.push({ id, path, tag: element.localName, className: element.getAttribute("class") ?? "", hover, focus, attributes, matched });
      }
    }
    if (element.matches(".leaflet-container")) return;
    let index = 0;
    for (const child of element.children) {
      if (!(element === document.documentElement && child.localName === "head")) visit(child, `${path}/${child.localName}[${index}]`);
      index += 1;
    }
  };
  visit(document.documentElement, "html");
  return targets;
}

/**
 * Runs in the page: the marked element's computed style, and its `::before` and `::after` where they exist
 * (content not none or normal), once the transitions a forced state starts (or ends) have finished: a style
 * read at once would show a colour half way between two. An animation that never ends is not waited for.
 */
async function readForcedTarget(id) {
  const element = document.querySelector(`[data-capture-id="${id}"]`);
  // Reading a style makes the browser apply the forced state, which starts its transitions.
  void getComputedStyle(element).opacity;
  const running = document.getAnimations().filter((animation) => animation.playState !== "finished" && animation.effect?.getComputedTiming().iterations !== Infinity);
  let timedOut = false;
  if (running.length > 0) {
    timedOut = await Promise.race([
      Promise.all(running.map((animation) => animation.finished.catch(() => {}))).then(() => false),
      new Promise((done) => { setTimeout(() => done(true), 3000); }),
    ]);
  }
  const read = (style) => {
    const names = [];
    const values = [];
    for (const name of style) {
      if (name.startsWith("--")) continue;
      names.push(name);
      values.push(style.getPropertyValue(name));
    }
    return { names, values };
  };
  const extras = {};
  for (const [kind, pseudo] of [["before", "::before"], ["after", "::after"]]) {
    const style = getComputedStyle(element, pseudo);
    const content = style.getPropertyValue("content");
    if (content !== "none" && content !== "normal") extras[kind] = read(style);
  }
  return { own: read(getComputedStyle(element)), extras, timedOut };
}

/** Runs in the page: sets (value not null) or removes an attribute of the marked element; answers the earlier value or null. */
function setForcedAttribute({ id, name, value }) {
  const element = document.querySelector(`[data-capture-id="${id}"]`);
  const earlier = element.getAttribute(name);
  if (value === null) element.removeAttribute(name);
  else element.setAttribute(name, value);
  return earlier;
}

/** Runs in the page: removes every temporary marker. */
function clearForcedMarkers() {
  for (const element of document.querySelectorAll("[data-capture-id]")) element.removeAttribute("data-capture-id");
}

/** A style as a name-to-value object. */
const styleObject = ({ names, values }) => Object.fromEntries(names.map((name, index) => [name, values[index]]));

/**
 * One forced record: what `read` shows that the unforced `plain` did not (`d`: property to value) and,
 * where the forced element has `::before` or `::after`, their whole styles (`x`). The file says it is
 * `delta`: with the plain style compared by the `.json` file, equal deltas are equal forced styles.
 */
function forcedRecord(target, forced, plain, read) {
  const base = styleObject(plain.own);
  const now = styleObject(read.own);
  const d = {};
  for (const name of new Set([...Object.keys(base), ...Object.keys(now)])) if (base[name] !== now[name]) d[name] = now[name];
  const record = { p: target.path, f: forced, d };
  const extras = Object.entries(read.extras);
  if (extras.length > 0) record.x = Object.fromEntries(extras.map(([kind, style]) => [kind, styleObject(style)]));
  return record;
}

/**
 * The forced states of the page as it is (after the DOM file is written): for each target, forced
 * `hover`; forced `focus` and `focus-visible` (a keyboard focus) and forced `focus` alone (a click); then
 * each attribute the code can set on it, read, and for `aria-disabled` read again with `hover` forced
 * too (review E18), restored. One CDP session, `CSS.forcePseudoState`; every forced state is cleared
 * before the next.
 *
 * Story 1.21 spec 10 adds four records, each with the attribute still set (so a rule that moves between
 * files cannot change the cascade of an invalid field under focus, or a disabled or busy button under
 * hover or focus unseen): `attr:aria-invalid+focus,focus-visible` and `attr:aria-invalid+focus` (on a
 * focus target), `attr:disabled+hover` (on a hover target) and `attr:aria-disabled+focus,focus-visible`
 * (on a focus target, after `attr:aria-disabled+hover`).
 */
async function captureForced(page, label) {
  const targets = await page.evaluate(markForcedTargets, FORCE_CONFIG);
  for (const target of targets) {
    for (const [name, selector] of target.matched) FORCED_SELECTOR_TALLY.set(`${name}\u0000${selector}`, (FORCED_SELECTOR_TALLY.get(`${name}\u0000${selector}`) ?? 0) + 1);
  }
  const records = [];
  let client = null;
  try {
    client = await page.context().newCDPSession(page);
    await client.send("DOM.enable");
    await client.send("CSS.enable");
    const { root } = await client.send("DOM.getDocument", { depth: 0 });
    const { nodeIds } = await client.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "[data-capture-id]" });
    if (nodeIds.length !== targets.length) throw new Error(`The forced states found ${nodeIds.length} marked elements, not the ${targets.length} marked in the page.`);
    const force = (nodeId, classes) => client.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: classes });
    for (const target of targets) {
      const nodeId = nodeIds[target.id];
      const plain = await page.evaluate(readForcedTarget, target.id);
      const record = async (forced) => {
        const read = await page.evaluate(readForcedTarget, target.id);
        // The wait for transitions ran out: this record may be a mid-transition read. Logged only; the record is written as read.
        if (read.timedOut) console.log(`FORCED WAIT TIMEOUT ${label} | ${target.path} | ${forced}`);
        records.push({ ...forcedRecord(target, forced, plain, read), tag: target.tag, className: target.className });
      };
      if (target.hover) {
        await force(nodeId, ["hover"]);
        await record("hover");
        await force(nodeId, []);
      }
      if (target.focus) {
        await force(nodeId, ["focus", "focus-visible"]);
        await record("focus,focus-visible");
        await force(nodeId, ["focus"]);
        await record("focus");
        await force(nodeId, []);
      }
      for (const name of target.attributes) {
        const earlier = await page.evaluate(setForcedAttribute, { id: target.id, name, value: FORCED_ATTRIBUTE_VALUES[name] });
        try {
          await record(`attr:${name}`);
          if (name === "aria-disabled") {
            await force(nodeId, ["hover"]);
            await record("attr:aria-disabled+hover");
            await force(nodeId, []);
            if (target.focus) {
              await force(nodeId, ["focus", "focus-visible"]);
              await record("attr:aria-disabled+focus,focus-visible");
              await force(nodeId, []);
            }
          }
          if (name === "disabled" && target.hover) {
            await force(nodeId, ["hover"]);
            await record("attr:disabled+hover");
            await force(nodeId, []);
          }
          if (name === "aria-invalid" && target.focus) {
            await force(nodeId, ["focus", "focus-visible"]);
            await record("attr:aria-invalid+focus,focus-visible");
            await force(nodeId, ["focus"]);
            await record("attr:aria-invalid+focus");
            await force(nodeId, []);
          }
        } finally {
          await page.evaluate(setForcedAttribute, { id: target.id, name, value: earlier });
        }
      }
      await force(nodeId, []);
    }
    return { targets, records };
  } finally {
    await page.evaluate(clearForcedMarkers).catch(() => {});
    await client?.detach().catch(() => {});
  }
}

/**
 * Proves on the base that forcing works (state 02, the sign-in button): its `background-color` differs
 * between plain and forced `hover`; its `outline-style` is `solid` under forced `focus-visible` and
 * `none` under forced `focus`. If Chromium refused `focus-visible` this fails: stop and Ask First
 * (limit 3 of D-12).
 */
async function proveForcing(page, records) {
  const button = records.find((record) => record.tag === "button" && record.className.split(/\s+/).includes("signin-button"));
  if (!button) throw new Error("The forcing proof (state 02) found no sign-in button among the forced records.");
  const mine = records.filter((record) => record.p === button.p);
  const byForced = Object.fromEntries(mine.map((record) => [record.f, record]));
  const plainOutline = await page.locator("button.signin-button").evaluate((element) => getComputedStyle(element).outlineStyle);
  const outlineOf = (forced) => byForced[forced]?.d["outline-style"] ?? plainOutline;
  const problems = [];
  if (byForced.hover?.d["background-color"] === undefined) problems.push("forced hover left the sign-in button's background-color as it was");
  if (outlineOf("focus,focus-visible") !== "solid") problems.push(`forced focus-visible gave outline-style ${outlineOf("focus,focus-visible")}, not solid`);
  if (outlineOf("focus") !== "none") problems.push(`forced focus alone gave outline-style ${outlineOf("focus")}, not none`);
  if (problems.length > 0) throw new Error(`The forcing proof failed on state 02: ${problems.join("; ")}. Stop and ask (D-12, limit 3).`);
  console.log(`FORCING PROVED on 02-sign-in: hover changes background-color, focus-visible gives outline-style ${outlineOf("focus,focus-visible")}, focus alone ${outlineOf("focus")}`);
}

/**
 * Proves on the base that a forced combination reads something the single forced states do not (state 02,
 * the first `.signin-field input`, the email field): its `attr:aria-invalid+focus,focus-visible` record's
 * `d` must differ from its `attr:aria-invalid` record's and from its `focus,focus-visible` record's, each in
 * at least one property. Logs the names of the differing properties only. If it fails the run stops.
 */
async function proveCombination(page, records) {
  // The field's path, built as markForcedTargets builds it (tag names and child indexes from `html`).
  const path = await page.locator(".signin-field input").first().evaluate((element) => {
    const parts = [];
    for (let node = element; node.parentElement; node = node.parentElement) {
      parts.unshift(`${node.localName}[${Array.prototype.indexOf.call(node.parentElement.children, node)}]`);
    }
    return `html/${parts.join("/")}`;
  });
  const byForced = Object.fromEntries(records.filter((record) => record.p === path).map((record) => [record.f, record]));
  const combined = byForced["attr:aria-invalid+focus,focus-visible"];
  if (!combined) throw new Error(`The combination proof (state 02) found no attr:aria-invalid+focus,focus-visible record for ${path}.`);
  const differing = (other, label) => {
    if (!other) throw new Error(`The combination proof (state 02) found no ${label} record for ${path}.`);
    const names = [...new Set([...Object.keys(combined.d), ...Object.keys(other.d)])].filter((name) => combined.d[name] !== other.d[name]);
    if (names.length === 0) throw new Error(`The combination proof failed on state 02: attr:aria-invalid+focus,focus-visible reads the same as ${label}. Stop and ask (D-12).`);
    return names;
  };
  const fromInvalid = differing(byForced["attr:aria-invalid"], "attr:aria-invalid");
  const fromFocus = differing(byForced["focus,focus-visible"], "focus,focus-visible");
  console.log(`COMBINATION PROVED on 02-sign-in: aria-invalid with focus differs from aria-invalid alone in ${fromInvalid.join(", ")} and from focus alone in ${fromFocus.join(", ")}`);
}

/**
 * One test's captures. `state(name, options)` is called with the page already at the state: it
 * captures at 1280 x 800, then sets 390 x 844 on the same page and captures again, then puts the
 * wide viewport back so the next state of the same test starts from it. Each capture writes the four
 * files named at the top of this file.
 */
function captureFor(page, stylesheets) {
  async function settle() {
    stylesheets.check();
    await page.evaluate(waitUntilStill, STILL_MS);
    stylesheets.check();
  }

  async function capture(name, width, { hover }) {
    stylesheets.check();
    // The mouse is parked at (0, 0), except where a state hovers (review E12). No key is pressed any more
    // (deferred I7): the focus ring is read from forced `focus-visible` on every focusable element.
    await page.mouse.move(0, 0);
    if (hover) await hover();
    await settle();
    const data = await page.evaluate(collectStyles, PROTOTYPE_VARIABLES);
    stylesheets.check();
    if (name === "12-two-step-setup") {
      expect(data.keyDerivedReplaced, `state 12's QR code must have exactly one path with its key-derived "d" replaced, but ${data.keyDerivedReplaced} were`).toBe(1);
    }
    const dom = await page.evaluate(collectDom, DOM_CONFIG);
    const snapshot = await page.locator("body").ariaSnapshot();
    stylesheets.check();
    const aria = maskAria(snapshot, dom.secrets);
    checkMasks(name, dom, aria.yaml, aria.counts);
    const viewport = page.viewportSize();
    await mkdir(OUT, { recursive: true });
    const stem = `${name}-${width}`;
    await writeFile(join(OUT, `${stem}.json`), JSON.stringify({
      state: name,
      width,
      viewport,
      props: data.props,
      protoVars: data.protoVars,
      elementCount: data.elements.length,
      pseudoCount: data.pseudoCount,
      elements: data.elements,
    }));
    await writeFile(join(OUT, `${stem}.dom.json`), JSON.stringify({
      state: name,
      width,
      viewport,
      title: dom.title,
      bodyClass: dom.bodyClass,
      masks: dom.masks,
      elementCount: dom.elements.length,
      elements: dom.elements,
    }));
    await writeFile(join(OUT, `${stem}.aria.yml`), `${aria.yaml}\n`);
    // The forced states come last: they mark elements with a temporary attribute, which the DOM file
    // above never saw.
    const forced = await captureForced(page, stem);
    stylesheets.check();
    if (name === "02-sign-in" && width === 1280) {
      await proveForcing(page, forced.records);
      await proveCombination(page, forced.records);
    }
    for (const record of forced.records) FORCED_KIND_TALLY.set(record.f, (FORCED_KIND_TALLY.get(record.f) ?? 0) + 1);
    await writeFile(join(OUT, `${stem}.forced.json`), JSON.stringify({
      state: name,
      width,
      viewport,
      format: "delta",
      targets: forced.targets.length,
      recordCount: forced.records.length,
      records: forced.records.map(({ p, f, d, x }) => (x ? { p, f, d, x } : { p, f, d })),
    }));
    console.log(`CAPTURED ${stem}: ${data.elements.length} elements, ${data.pseudoCount} pseudo-elements, ${forced.targets.length} forced targets, ${forced.records.length} forced records`);
    console.log(`MASKED ${stem}: ${JSON.stringify({ ...Object.fromEntries(Object.entries(dom.masks).map(([kind, count]) => [`dom:${kind}`, count])), ...aria.counts })}`);
  }

  return {
    async state(name, { ready, hover = null }) {
      expect(STATES, "a state of the list").toContain(name);
      await page.setViewportSize(WIDE);
      await ready();
      await capture(name, 1280, { hover });
      await page.setViewportSize(NARROW);
      await ready();
      await capture(name, 390, { hover });
      await page.setViewportSize(WIDE);
    },
  };
}

/**
 * The capture writes pages' text (names, emails, masked values) into the folder, so a folder inside the
 * repository must be one git ignores: refused before anything is written. A folder outside the repository
 * is allowed. Paths are compared without regard to case on Windows. If git cannot answer (not installed,
 * not on the PATH), the repository is taken to be the folder two levels above this file, and any folder
 * inside it is refused, since whether git ignores it cannot be asked.
 */
function refuseTrackedFolder(folder) {
  const here = dirname(fileURLToPath(import.meta.url));
  let top;
  let gitAnswered = true;
  try {
    top = resolve(execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: dirname(here), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim());
  } catch {
    gitAnswered = false;
    top = resolve(here, "..", "..");
  }
  const fold = (path) => (process.platform === "win32" ? path.toLowerCase() : path);
  const inside = relative(fold(top), fold(folder));
  if (inside === ".." || inside.startsWith("../") || inside.startsWith("..\\") || isAbsolute(inside)) return;
  if (!gitAnswered) {
    throw new Error(`STYLE_CAPTURE_OUT ${folder} is inside the repository (${top}) and git could not be asked whether it ignores it: use a folder outside the repository. Nothing was written.`);
  }
  // every file kind the capture writes must be ignored there (a folder pattern ignores them all)
  for (const name of ["a.json", "a.dom.json", "a.aria.yml", "a.forced.json"]) {
    try {
      execFileSync("git", ["check-ignore", "-q", join(folder, name)], { cwd: top, stdio: "ignore" });
    } catch {
      throw new Error(`STYLE_CAPTURE_OUT ${folder} is inside the repository and git does not ignore it: the capture's files would be committed by mistake. Use a folder outside the repository or an ignored one. Nothing was written.`);
    }
  }
}

// Deferred I5: a capture writes into an empty folder only. A folder with anything in it (an earlier run, a
// stopped run's files) would mix two runs, so the capture fails before the first state, naming it.
test.beforeAll(() => {
  if (OUT) refuseTrackedFolder(OUT);
  if (OUT && existsSync(OUT) && readdirSync(OUT).length > 0) {
    throw new Error(`STYLE_CAPTURE_OUT ${OUT} is not empty: the capture needs an empty folder, so a stopped or earlier run's files are never mixed with this one. Nothing was written.`);
  }
});

// A selector of FORCED_ATTRIBUTES that matched no target in any state leaves its attribute state uncompared: say so.
test.afterAll(() => {
  for (const [kind, total] of [...FORCED_KIND_TALLY].sort()) console.log(`FORCED KIND ${kind}: ${total}`);
  if (FORCED_KIND_TALLY.size > 0) {
    const missing = REQUIRED_FORCED_KINDS.filter((kind) => !FORCED_KIND_TALLY.get(kind));
    if (missing.length > 0) throw new Error(`No forced record of kind ${missing.join(", ")} was written in this run: a combination branch never ran.`);
  }
  for (const [attribute, list] of Object.entries(FORCED_ATTRIBUTES)) {
    for (const [file, line, selector] of list) {
      console.log(`FORCED SELECTOR ${attribute} ${file}:${line} ${selector}: ${FORCED_SELECTOR_TALLY.get(`${attribute}\u0000${selector}`) ?? 0} targets`);
    }
  }
});

test.beforeEach(async ({ page, context, request }, testInfo) => {
  const [first, second] = servers(testInfo);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
  // Requests to other hosts (Google Fonts, map tiles) are answered empty in every run (review E6).
  await context.route((url) => url.hostname !== "127.0.0.1", (route) => route.fulfill({ status: 200, contentType: "text/plain", body: "" }));
  // The page's own assets are fetched again when they fail (deferred I8, above).
  await context.route(isOwnAsset, serveAsset);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize(WIDE);
  testInfo.stylesheets = watchStylesheets(page);
});

test.afterEach(async ({}, testInfo) => {
  testInfo.stylesheets?.check();
});

// ---------------------------------------------------------------------------------------------
// Helpers that reach states
// ---------------------------------------------------------------------------------------------

/** An administrator's API, from a request context of its own, for `who` (SIGN_IN_ADMIN or SECOND). */
async function adminApi(playwright, origin, who) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  const headers = { origin, ...APP };
  const signIn = await api.post(`${origin}/api/v1/session/sign-in`, { headers, data: { email: who.email, password: who.password } });
  if (signIn.status() !== 200) throw new Error(`The administrator's sign-in through the API answered ${signIn.status()}.`);
  const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
  async function entry(email) {
    const reply = await api.get(`${origin}/api/v1/accounts`, { headers: APP });
    if (reply.status() !== 200) throw new Error(`The accounts read answered ${reply.status()}.`);
    const found = (await reply.json()).accounts.find((account) => account.email === email);
    if (!found) throw new Error("An account the capture made is not listed.");
    return found;
  }
  async function post(path, data) {
    const reply = await api.post(`${origin}${path}`, { headers, data: { accountId, ...data } });
    if (reply.status() !== 200) throw new Error(`${path} answered ${reply.status()}.`);
    return reply.json();
  }
  async function read(path) {
    const reply = await api.get(`${origin}${path}`, { headers: APP });
    if (reply.status() !== 200) throw new Error(`${path} answered ${reply.status()}.`);
    return reply.json();
  }
  return {
    accountId,
    entry,
    post,
    read,
    /** Invites; answers the link, on the server's own https origin. Never printed. */
    async invite({ email, name, role }) {
      const { link } = await post("/api/v1/invitations", { email, name, role, projects: [] });
      const url = new URL(link);
      return { link, openable: `${origin}${url.pathname}${url.hash}` };
    },
    async require(email, required) {
      const { id, version } = await entry(email);
      await post("/api/v1/accounts/two-step/require", { userId: id, required, version });
    },
    async resetTwoStep(email) {
      const { id } = await entry(email);
      await post("/api/v1/accounts/two-step/reset", { userId: id });
    },
    /** Issues a reset link; answers its address on the server's own origin and its secret. Never printed. */
    async issueResetLink(email) {
      const { id } = await entry(email);
      const { link } = await post("/api/v1/accounts/reset-link", { userId: id });
      const url = new URL(link);
      return { openable: `${origin}${url.pathname}${url.hash}`, secret: url.hash.slice(1) };
    },
    dispose: () => api.dispose(),
  };
}

/** Runs `act` with an administrator's API, then lets it go. */
async function asAdministrator(playwright, origin, who, act) {
  const api = await adminApi(playwright, origin, who);
  try {
    return await act(api);
  } finally {
    await api.dispose();
  }
}

/** Uses a reset link with `password`, from a request context with no cookie. */
async function useResetLink(playwright, origin, secret, password) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.post(`${origin}/api/v1/reset-links/use`, { headers: { origin, ...APP }, data: { secret, password } });
    if (reply.status() !== 200) throw new Error(`Using the reset link through the API answered ${reply.status()}.`);
  } finally {
    await api.dispose();
  }
}

/** Makes a standard account on the first sign-in server through an invitation (two-step on when `twoStep`). */
async function newAccountOnFirst(playwright, origin, person) {
  return accountThroughApi(playwright, origin, { email: person.email, name: person.name, password: person.password, twoStep: person.twoStep });
}

/** Answers every `GET /api/v1/projects` with the fixed list, as projects.spec.mjs does. */
async function answerList(page) {
  await page.route(isPath("/api/v1/projects"), (route) => (route.request().method() === "GET"
    ? route.fulfill(jsonReply({ canCreate: true, projects: LIST, projectsTruncated: false }))
    : route.fallback()));
}

/** The projects page with the fixed list, for a browser signed in as SIGN_IN_ADMIN. */
async function openProjectsList(page, origin) {
  await answerList(page);
  await signInThroughApi(page.context(), origin, SIGN_IN_ADMIN);
  await page.goto(`${origin}/projects`);
  await expect(page.getByRole("heading", { name: "Projects", exact: true, level: 1 })).toBeVisible();
  await expect(page.locator(`a[href="/projects/${LIST[0].id}"]`)).toHaveText(LIST[0].name);
}

/** Signs in on the sign-in page with the password alone. */
async function signInOnPage(page, origin, who, installationName = SIGN_IN_ADMIN.installationName) {
  await page.goto(`${origin}/`);
  await expect(signInHeading(page, installationName)).toBeVisible();
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(who.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function openMyAccount(page) {
  await menuButton(page).click();
  await page.getByRole("button", { name: "My account" }).click();
  await expect(myAccount(page)).toBeVisible();
  await expect(myAccount(page).getByTestId("two-step-section").getByTestId("two-step-chip")).toBeVisible();
}

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** Ends the browser's session through the API from a separate request context; the browser keeps its cookie. */
async function endSessionThroughApi(playwright, context, origin) {
  const session = (await context.cookies()).find((cookie) => SESSION_COOKIE.test(cookie.name));
  expect(session, "the browser holds a session cookie").toBeTruthy();
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const reply = await api.post(`${origin}/api/v1/session/sign-out`, {
      headers: { origin, ...APP, cookie: `${session.name}=${session.value}` },
      data: {},
    });
    expect(reply.status(), "ending the session through the API").toBe(200);
  } finally {
    await api.dispose();
  }
}

// The second sign-in server's data, made once by the first test that needs it.
let secondData = null;

/** Makes Dana Detail (a standard account), the two projects and Dana's membership on the second server. */
async function ensureSecondData(playwright, origin) {
  secondData ??= (async () => {
    const link = await asAdministrator(playwright, origin, SECOND, (api) => api.invite({ email: DETAIL_PERSON.email, name: DETAIL_PERSON.name, role: "standard" }));
    const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
    try {
      const accept = await person.post(`${origin}/api/v1/invitations/accept`, {
        headers: { origin, ...APP },
        data: { secret: new URL(link.link).hash.slice(1), name: DETAIL_PERSON.name, password: DETAIL_PERSON.password },
      });
      if (accept.status() !== 200) throw new Error(`Accepting through the API answered ${accept.status()}.`);
    } finally {
      await person.dispose();
    }
    const projects = await secondServerProjects(playwright, origin, PROJECT_NAMES);
    const detail = await asAdministrator(playwright, origin, SECOND, async (api) => {
      const found = await api.entry(DETAIL_PERSON.email);
      await api.post("/api/v1/project/members", { projectId: projects[0].id, memberId: found.id, role: "editor" });
      return found;
    });
    return { projects, detailId: detail.id };
  })();
  return secondData;
}

/** SECOND's browser session, then `path` on the second server. */
async function openAsSecond(page, origin, path) {
  await signInThroughApi(page.context(), origin, SECOND);
  await page.goto(`${origin}${path}`);
  await expect(page.getByTestId("account-name")).toHaveText(SECOND.name);
}

/** A key made for this run, never printed (a copy of settings.spec.mjs's generatedKey()). */
function generatedKey() {
  const random = randomBytes(30).toString("base64url");
  let key = "";
  for (let start = 0; start < 30; start += 3) key += `${random.slice(start, start + 3)}~`;
  return key.slice(0, 39);
}

/** Saves the Google Maps key (or removes it with null) as SECOND through the API, reading the group's version first. */
async function saveMapsKey(playwright, origin, key) {
  await asAdministrator(playwright, origin, SECOND, async (api) => {
    const settings = await api.read("/api/v1/settings");
    await api.post("/api/v1/settings/maps", { version: settings.maps.version, googleMapsKey: key });
  });
}

// ---------------------------------------------------------------------------------------------
// The states
// ---------------------------------------------------------------------------------------------

// setup.spec.mjs: the project's own server, fresh, so this is the first test of the run.
test("01 set-up page before set-up", async ({ page }, testInfo) => {
  const capture = captureFor(page, testInfo.stylesheets);
  await page.goto("/");
  await expect(page).toHaveURL(/\/setup$/);
  const ready = () => expect(page.getByRole("heading", { name: "Set up this installation" })).toBeVisible();
  await capture.state("01-setup", { ready });
});

// signin.spec.mjs: the sign-in page, and a refusal shown (one counted failure, under this file's own address).
test("02 and 03 sign-in page and its refusal", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await page.goto(`${first.origin}/`);
  await capture.state("02-sign-in", { ready: () => expect(signInHeading(page)).toBeVisible() });
  await page.setExtraHTTPHeaders({ "CF-Connecting-IP": OWN_ADDRESS });
  await page.getByLabel("Email").fill("nobody.here.capture@harbourside.example");
  await page.getByLabel("Password").fill("not any password at all");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText(ONE_MESSAGE);
  await capture.state("03-sign-in-refused", { ready: () => expect(page.getByRole("alert")).toHaveText(ONE_MESSAGE) });
});

// projects.spec.mjs: the list with two projects (answered as that file answers it), and the create form open.
test("04 and 05 projects list and create project form", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await openProjectsList(page, first.origin);
  await capture.state("04-projects-list", {
    ready: async () => {
      await expect(page.getByRole("heading", { name: "Projects", exact: true, level: 1 })).toBeVisible();
      await expect(page.locator(`a[href="/projects/${LIST[1].id}"]`)).toHaveText(LIST[1].name);
    },
  });
  await page.getByRole("button", { name: "Create project" }).click();
  const field = page.getByLabel("Project name");
  await expect(field).toBeVisible();
  await capture.state("05-create-project", { ready: () => expect(field).toBeVisible() });
});

// project-page.spec.mjs: the project page's own frame under the header, here "Project not found".
test("06 project page", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await signInThroughApi(page.context(), first.origin, SIGN_IN_ADMIN);
  await page.goto(`${first.origin}/projects/not-an-id`);
  const ready = async () => {
    await expect(page.getByRole("heading", { name: "Project not found", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Go to projects" })).toBeVisible();
  };
  await capture.state("06-project-page", { ready });
});

// project-data.spec.mjs and signin.spec.mjs: the prototype workspace at a project's address, whose record read is answered.
test("07 prototype workspace", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await answerPrototypeProject(page);
  await signInThroughApi(page.context(), first.origin, SIGN_IN_ADMIN);
  await page.goto(`${first.origin}${PROTOTYPE_PATH}`);
  await capture.state("07-workspace", { ready: () => expect(page.locator(".studio-label")).toHaveText("Site Survey Design") });
});

// account-state.spec.mjs and signin.spec.mjs: the account menu open, its first item hovered (review E12).
test("08 account menu open", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await openProjectsList(page, first.origin);
  await menuButton(page).click();
  await expect(accountGroup(page)).toBeVisible();
  await capture.state("08-account-menu", {
    ready: () => expect(accountGroup(page)).toBeVisible(),
    hover: () => accountGroup(page).locator("a, button").first().hover(),
  });
});

// pending-input.spec.mjs: the pending-changes notice offered at the page's opening (an entry stored for the account).
test("09 pending-changes notice", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await openProjectsList(page, first.origin);
  const { accountId } = await (await page.context().request.get(`${first.origin}/api/v1/session`, { headers: APP })).json();
  await page.evaluate(({ key, body }) => localStorage.setItem(key, body), {
    key: `site-survey-design:pending:${accountId}`,
    body: JSON.stringify({ v: 1, items: { name: { value: "Robin Example, edited", changedAt: Date.now() - 60_000 } } }),
  });
  await page.reload();
  const notice = page.getByTestId("pending-notice");
  await expect(notice).toBeVisible();
  await capture.state("09-pending-notice", { ready: () => expect(notice).toBeVisible() });
});

// pending-input.spec.mjs: an unsaved name typed in My account, then the menu's Sign out shows the warning.
test("10 sign-out warning", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await openProjectsList(page, first.origin);
  await openMyAccount(page);
  await myAccount(page).getByLabel("Name", { exact: true }).fill("Robin Example, unsaved");
  await expect(myAccount(page).getByText("Not saved yet.")).toBeVisible();
  await myAccount(page).getByRole("button", { name: "Close" }).click();
  await expect(myAccount(page)).toHaveCount(0);
  await menuButton(page).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  const warning = page.getByRole("group", { name: "Sign out and remove your unsaved change?" });
  await expect(warning).toBeVisible();
  await capture.state("10-sign-out-warning", { ready: () => expect(warning).toBeVisible() });
});

// account.spec.mjs: My account open (two-step off).
test("11 my account", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await openProjectsList(page, first.origin);
  await openMyAccount(page);
  await capture.state("11-my-account", { ready: () => expect(myAccount(page).getByTestId("two-step-chip")).toBeVisible() });
});

// two-step.spec.mjs: two-step set-up in My account, at its second step (the key and the code field).
test("12 two-step set-up in my account", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await newAccountOnFirst(playwright, first.origin, PEOPLE.setup);
  await answerList(page);
  await signInThroughApi(page.context(), first.origin, PEOPLE.setup);
  await page.goto(`${first.origin}/projects`);
  await expect(page.getByTestId("account-name")).toHaveText(PEOPLE.setup.name);
  await openMyAccount(page);
  const panel = myAccount(page);
  await panel.getByRole("button", { name: "Turn on two-step verification" }).click();
  await expect(panel.getByRole("heading", { name: "Confirm it is you" })).toBeVisible();
  await panel.getByTestId("two-step-section").getByLabel("Password", { exact: true }).fill(PEOPLE.setup.password);
  await panel.getByRole("button", { name: "Continue" }).click();
  const heading = panel.getByRole("heading", { name: "Scan this code with your authenticator app" });
  await expect(heading).toBeVisible();
  await capture.state("12-two-step-setup", {
    ready: async () => {
      await expect(heading).toBeVisible();
      await expect(panel.getByTestId("two-step-qr")).toBeVisible();
    },
  });
});

// two-step-required.spec.mjs: an account an administrator requires two-step for, signing in.
test("13 two-step-required dialog", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await newAccountOnFirst(playwright, first.origin, PEOPLE.required);
  await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.require(PEOPLE.required.email, true));
  await signInOnPage(page, first.origin, PEOPLE.required);
  const dialog = page.getByRole("dialog", { name: "Set up two-step verification" });
  await expect(dialog).toBeVisible();
  await capture.state("13-two-step-required", { ready: () => expect(dialog).toBeVisible() });
});

// session-in-place.spec.mjs and signin.spec.mjs: after something was done in the app, a sign-out elsewhere shows the dialog over it.
test("14 session-ended dialog", async ({ page, playwright, context }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await openProjectsList(page, first.origin);
  await menuButton(page).click();
  await expect(accountGroup(page)).toBeVisible();
  await setVisibility(page, "hidden");
  await endSessionThroughApi(playwright, context, first.origin);
  await setVisibility(page, "visible");
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await capture.state("14-session-ended", { ready: () => expect(dialog).toBeVisible() });
});

// reset-page.spec.mjs: the notice shown once at the next sign-in after a reset link was used.
test("15 reset notice", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await newAccountOnFirst(playwright, first.origin, PEOPLE.reset);
  const { secret } = await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.issueResetLink(PEOPLE.reset.email));
  await useResetLink(playwright, first.origin, secret, NEW_PASSWORD);
  await signInOnPage(page, first.origin, { ...PEOPLE.reset, password: NEW_PASSWORD });
  // The sign-in offers two-step first; the notice shows on the page reached after Skip (two-step-required.spec.mjs).
  await page.getByRole("button", { name: "Skip for now" }).click();
  // The status region has no size of its own; the notice inside it does.
  const notice = page.getByRole("status").filter({ hasText: "Your password was reset by" }).locator(".reset-notice");
  await expect(notice).toBeVisible();
  await capture.state("15-reset-notice", { ready: () => expect(notice).toBeVisible() });
});

// administration.spec.mjs: Users (the second sign-in server, where SECOND is the administrator).
test("16 users", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, "/administration/users");
  await capture.state("16-users", {
    ready: async () => {
      await expect(page.getByRole("heading", { name: "Users", exact: true, level: 2 })).toBeVisible();
      await expect(page.getByRole("table", { name: "People on this installation" })).toBeVisible();
    },
  });
});

// user-detail.spec.mjs and users-links.spec.mjs: a person's detail, with the reset-link panel after Issue.
test("17 user detail with its reset-link panel", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { detailId } = await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, `/administration/users/${encodeURIComponent(detailId)}`);
  await expect(page.getByRole("heading", { name: DETAIL_PERSON.name, exact: true, level: 2 })).toBeVisible();
  const passwordSection = page.locator(".user-detail").getByRole("region", { name: "Password", exact: true });
  await passwordSection.getByRole("button", { name: "Issue a reset link", exact: true }).click();
  const link = passwordSection.getByRole("textbox", { name: "Reset link", exact: true });
  await expect(link).toBeVisible();
  await capture.state("17-user-detail-reset-link", { ready: () => expect(link).toBeVisible() });
});

// users-invite.spec.mjs: Users' "Invite a person" panel open.
test("18 invite panel", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, "/administration/users");
  await openInvitePanel(page);
  await capture.state("18-invite-panel", { ready: () => expect(page.getByRole("dialog", { name: "Invite a person" })).toBeVisible() });
});

// admin-projects.spec.mjs: Administration's Projects.
test("19 administration projects", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { projects } = await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, "/administration/projects");
  await capture.state("19-admin-projects", {
    ready: async () => {
      await expect(page.getByRole("heading", { name: "Projects", exact: true, level: 2 })).toBeVisible();
      await expect(page.getByRole("link", { name: projects[0].name, exact: true })).toBeVisible();
    },
  });
});

// project-members.spec.mjs: a project's members (Dana Detail was added as an Editor).
test("20 project members", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { projects } = await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, `/administration/projects/${projects[0].id}`);
  await capture.state("20-project-members", {
    ready: async () => {
      await expect(page.getByRole("heading", { name: "Members", exact: true, level: 3 })).toBeVisible();
      await expect(page.getByRole("table", { name: "Project members" })).toBeVisible();
    },
  });
});

// settings.spec.mjs: Settings with no key saved. Activity is captured next, before the key is saved
// (a save adds rows to the log), then the Remove key dialog, which needs a saved key.
test("21 settings, 23 activity and 22 remove key dialog", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, "/administration/settings");
  const maps = page.getByRole("heading", { name: "Maps", exact: true, level: 3 });
  await expect(maps).toBeVisible();
  await capture.state("21-settings", {
    ready: async () => {
      await expect(page.getByRole("heading", { name: "Settings", exact: true, level: 2 })).toBeVisible();
      await expect(maps).toBeVisible();
      await expect(page.locator(".settings-key-state")).toHaveText("No Google Maps key is saved.");
    },
  });

  // activity.spec.mjs: Activity, before anything that adds rows.
  await page.goto(`${second.origin}/administration/activity`);
  await capture.state("23-activity", {
    ready: async () => {
      await expect(page.getByRole("heading", { name: "Activity", exact: true, level: 2 })).toBeVisible();
      await expect(page.getByRole("table", { name: "Activity on this installation, newest first" })).toBeVisible();
    },
  });

  // settings.spec.mjs: a key saved (never printed), the dialog opened, and the key removed again after the capture.
  try {
    await saveMapsKey(playwright, second.origin, generatedKey());
    await page.goto(`${second.origin}/administration/settings`);
    await expect(maps).toBeVisible();
    await page.getByRole("form", { name: "Maps", exact: true }).getByRole("button", { name: "Remove key", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Remove the Google Maps key?" });
    await expect(dialog).toBeVisible();
    await capture.state("22-remove-key", { ready: () => expect(dialog).toBeVisible() });
  } finally {
    await saveMapsKey(playwright, second.origin, null);
  }
});

// invitation.spec.mjs: the invitation page, opened from its link in a browser that is not signed in.
test("24 invitation page", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { openable } = await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.invite(INVITEE));
  await page.goto(openable);
  const ready = () => expect(page.getByRole("heading", { name: `Join ${SIGN_IN_ADMIN.installationName}` })).toBeVisible();
  await ready();
  await capture.state("24-invitation", { ready });
});

// reset-page.spec.mjs: the reset-password page, opened from a new reset link.
test("25 reset-password page", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { openable } = await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.issueResetLink(PEOPLE.reset.email));
  await page.goto(openable);
  const ready = () => expect(page.getByRole("heading", { name: "Set a new password" })).toBeVisible();
  await ready();
  await capture.state("25-reset-password", { ready });
});

// recover.spec.mjs: the administrator recovery page, step one (no code entered).
test("26 administrator recovery page", async ({ page }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await page.goto(`${second.origin}/recover`);
  const ready = () => expect(page.getByRole("heading", { name: "Recover administrator access" })).toBeVisible();
  await ready();
  await capture.state("26-recover", { ready });
});

// two-step-required.spec.mjs: after a two-step reset, the next sign-in shows story 1.5's offer.
test("27 two-step offer after a sign-in", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await newAccountOnFirst(playwright, first.origin, PEOPLE.offer);
  await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.resetTwoStep(PEOPLE.offer.email));
  await signInOnPage(page, first.origin, PEOPLE.offer);
  const heading = page.getByRole("heading", { name: "Protect your account" });
  await expect(heading).toBeVisible();
  await capture.state("27-two-step-offer", { ready: () => expect(heading).toBeVisible() });
});

// second-step.spec.mjs: the sign-in page's second step, after the password of an account with two-step on.
test("28 second-step sign-in page", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await newAccountOnFirst(playwright, first.origin, PEOPLE.second);
  await signInOnPage(page, first.origin, PEOPLE.second);
  const heading = page.getByRole("heading", { name: "Two-step verification" });
  await expect(heading).toBeVisible();
  await capture.state("28-second-step", { ready: () => expect(heading).toBeVisible() });
});

// ---------------------------------------------------------------------------------------------
// States 29 to 47 (story 1.21, brownfield.md section 7)
// ---------------------------------------------------------------------------------------------
//
// Each is reached as the screen's existing browser test reaches it (named in the comment above it).
// In every form of Epic 1 the page's own submit clears the form-wide alert before it checks the fields,
// and shows an alert only when the fields passed, so a screen never shows field errors and its alert
// together: a state shows one of them. 29 to 32, 34, 35, 39, 41, 42 and 43 show field errors; 33 and 46
// show the alerts that have no field to fail (the recovery page's, and the invitation's with its Try
// again button).

/** The text of the alert the invitation page shows when the accept got no usable answer (invitation.spec.mjs). */
const ACCEPT_FAILED =
  "Your password may not have been set. Try again; if the link then no longer works, try signing in with your email and this password.";
const WARNING_HEADING = "Sign out and remove your unsaved change?";

/** Stores an unsaved name for the account, as state 09 does, so the next Sign out shows the warning first (pending-input.spec.mjs types it instead). */
async function storeUnsavedName(page, accountId) {
  await page.evaluate(({ key, body }) => localStorage.setItem(key, body), {
    key: `site-survey-design:pending:${accountId}`,
    body: JSON.stringify({ v: 1, items: { name: { value: "Robin Example, edited", changedAt: Date.now() - 60_000 } } }),
  });
}

/** The signed-in account's id, from the session read (the way state 09 reads it), or else from the administrator's account list. */
async function accountIdOf(page, playwright, origin, person) {
  const reply = await page.context().request.get(`${origin}/api/v1/session`, { headers: APP });
  if (reply.status() === 200) {
    const { accountId } = await reply.json();
    if (accountId) return accountId;
  }
  return asAdministrator(playwright, origin, SIGN_IN_ADMIN, async (api) => (await api.entry(person.email)).id);
}

// signin.spec.mjs "empty fields are explained on the page, the email field is focused, and nothing is sent" (482).
test("29 sign-in field errors", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await page.goto(`${first.origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  await page.getByRole("button", { name: "Sign in" }).click();
  const email = page.getByLabel("Email");
  await expect(email).toBeFocused();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await capture.state("29-signin-field-errors", {
    ready: async () => {
      await expect(email).toHaveAttribute("aria-invalid", "true");
      await expect(page.getByLabel("Password")).toHaveAttribute("aria-invalid", "true");
    },
  });
});

// setup.spec.mjs "a field that breaks a rule is not sent, is explained and is focused" (81): the empty form sent, on the
// project's own server, which this file never sets up (state 01 needs it open, and so does this).
test("30 set-up field errors", async ({ page }, testInfo) => {
  const capture = captureFor(page, testInfo.stylesheets);
  await page.goto("/setup");
  await expect(page.getByRole("heading", { name: "Set up this installation" })).toBeVisible();
  await page.getByRole("button", { name: "Create administrator and finish" }).click();
  const code = page.getByLabel("Set-up code");
  await expect(code).toBeFocused();
  await capture.state("30-setup-field-errors", {
    ready: async () => {
      await expect(code).toHaveAttribute("aria-invalid", "true");
      await expect(page.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
    },
  });
});

// invitation.spec.mjs "typing a password turns each rule met only once it is met, and a password breaking one is
// not sent" (406): a short password and a second one that differs, sent from a fresh invitation.
test("31 invitation field errors", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { openable } = await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.invite(INVITEE_31));
  await page.goto(openable);
  await expect(page.getByRole("heading", { name: `Join ${SIGN_IN_ADMIN.installationName}` })).toBeVisible();
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("abcde");
  await page.getByLabel("Password again").fill("abcde but different");
  await page.getByRole("button", { name: "Set password and sign in" }).click();
  await expect(password).toHaveAttribute("aria-invalid", "true");
  await capture.state("31-invitation-field-errors", {
    ready: async () => {
      await expect(password).toHaveAttribute("aria-invalid", "true");
      await expect(page.getByLabel("Password again")).toHaveAccessibleDescription("The two passwords do not match.");
    },
  });
});

// reset-page.spec.mjs "Field checks, Set" (212): a short password and one that does not match, sent from a new link.
test("32 reset-password field errors", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { openable } = await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.issueResetLink(PEOPLE.reset.email));
  await page.goto(openable);
  await expect(page.getByRole("heading", { name: "Set a new password" })).toBeVisible();
  await page.getByLabel("New password", { exact: true }).fill("too short");
  await page.getByLabel("New password again", { exact: true }).fill("too different");
  await page.getByRole("button", { name: "Set password" }).click();
  await expect(page.getByText("Use 12 to 128 characters.")).toBeVisible();
  await capture.state("32-reset-field-errors", {
    ready: async () => {
      await expect(page.getByText("Use 12 to 128 characters.")).toBeVisible();
      await expect(page.getByLabel("New password", { exact: true })).toHaveAttribute("aria-invalid", "true");
    },
  });
});

// recover.spec.mjs "No answer: on the read, and on the use; then 'used' says the password may already have been
// changed and stays on step two" (516): the read and the use each unanswered once, then the code refused as used,
// which shows the alert with its Sign in link. The code and the passwords are made up here and never sent.
test("33 administrator recovery alert", async ({ page }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const answers = (path, replies) => {
    let sent = 0;
    return page.route(isPath(path), (route) => {
      const reply = replies[Math.min(sent, replies.length - 1)];
      sent += 1;
      return reply === "abort" ? route.abort("failed") : route.fulfill(reply);
    });
  };
  await answers("/api/v1/admin-recovery/read", ["abort", jsonReply({
    name: "Morgan Mocked", email: "morgan.mocked@harbourside.example", installationName: SECOND.installationName, expiresAt: "2030-01-01T10:00:00.000Z",
  })]);
  await answers("/api/v1/admin-recovery/use", ["abort", jsonReply({
    error: { code: "admin_recovery_used", message: "This administrator recovery code has already been used. Run the recovery command again for a new one." },
  }, 410)]);
  await page.goto(`${second.origin}/recover`);
  await expect(page.getByRole("heading", { name: "Recover administrator access" })).toBeVisible();
  await page.getByLabel("Administrator recovery code", { exact: true }).fill(MADE_UP_RECOVERY_CODE);
  const next = page.getByRole("button", { name: /^(Continue|Checking…)$/ });
  const general = page.getByTestId("recover-general");
  await next.click();
  await expect(general).toHaveText("The installation did not answer. Check your connection and try again.");
  await next.click();
  await expect(page.getByTestId("recover-account")).toBeVisible();
  await page.getByLabel("New password", { exact: true }).fill(RECOVERY_PASSWORD);
  await page.getByLabel("New password again", { exact: true }).fill(RECOVERY_PASSWORD);
  const set = page.getByRole("button", { name: /^(Set password|Setting…)$/ });
  await set.click();
  await expect(general).toContainText("The installation did not answer, so your password may or may not have been changed.");
  await set.click();
  await expect(general).toContainText("Your password may already have been changed with this code.");
  await capture.state("33-recover-alert", {
    ready: async () => {
      await expect(general).toContainText("Your password may already have been changed with this code.");
      await expect(general.getByRole("link", { name: "Sign in" })).toBeVisible();
    },
  });
});

// account.spec.mjs "Name, criterion 2" (244) for the status line "Name saved." and "Password, rules" (307) for the
// field errors: a new name saved, then a password change sent with no current password and two that differ.
test("34 my account field errors and status line", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await newAccountOnFirst(playwright, first.origin, PEOPLE.profile);
  await answerList(page);
  await signInThroughApi(page.context(), first.origin, PEOPLE.profile);
  await page.goto(`${first.origin}/projects`);
  await expect(page.getByTestId("account-name")).toHaveText(PEOPLE.profile.name);
  await openMyAccount(page);
  const panel = myAccount(page);
  await panel.getByLabel("Name", { exact: true }).fill("Mia Profile Renamed");
  await panel.getByRole("button", { name: "Save name" }).click();
  await expect(panel.getByRole("status").filter({ hasText: "Name saved." })).toBeVisible();
  await panel.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await panel.getByLabel("New password again").fill(`${NEW_PASSWORD} but not`);
  await panel.getByRole("button", { name: "Change password" }).click();
  await expect(panel.getByText("Enter your current password.")).toBeVisible();
  await expect(panel.getByText("The two passwords do not match.")).toBeVisible();
  await capture.state("34-my-account-errors", {
    ready: async () => {
      await expect(panel.getByRole("status").filter({ hasText: "Name saved." })).toBeVisible();
      await expect(panel.getByText("Enter your current password.")).toBeVisible();
    },
  });
});

// invitation.spec.mjs "an invite refused for its name shows the message by the Name field" (713) and the panel's
// opening (189): the panel sent empty, which the page itself refuses before any request (no existing test sends it empty).
test("35 invite panel field errors", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, "/administration/users");
  await openInvitePanel(page);
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  await expect(invitePanel(page).getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
  await capture.state("35-invite-field-errors", {
    ready: async () => {
      await expect(invitePanel(page).getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
      await expect(invitePanel(page).getByLabel("Name", { exact: true })).toHaveAttribute("aria-invalid", "true");
    },
  });
});

// invitation.spec.mjs "inviting shows the link once with Copy and the expiry as local date and time" (220): an
// invitation made in the panel, its link shown. The link's value and the expiry are masked in the files.
test("36 invite panel result", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, "/administration/users");
  await openInvitePanel(page);
  await invitePanel(page).getByLabel("Email").fill(INVITEE_36.email);
  await invitePanel(page).getByLabel("Name", { exact: true }).fill(INVITEE_36.name);
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  const link = invitePanel(page).getByLabel(`Invitation link for ${INVITEE_36.name}`);
  await expect(link).toBeVisible();
  await capture.state("36-invite-result", {
    ready: async () => {
      await expect(link).toBeVisible();
      await expect(invitePanel(page).getByRole("button", { name: "Copy link" })).toBeVisible();
    },
  });
});

// users-links.spec.mjs "Cancel invitation" (286): an invitation cancelled from Unused links says so in the section's status line.
test("37 users unused links status line", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await ensureSecondData(playwright, second.origin);
  await asAdministrator(playwright, second.origin, SECOND, (api) => api.invite(INVITEE_37));
  await openAsSecond(page, second.origin, "/administration/users");
  const section = page.getByRole("region", { name: "Unused links", exact: true });
  await section.getByRole("button", { name: `Cancel the invitation for ${INVITEE_37.name} (${INVITEE_37.email})`, exact: true }).click();
  const status = section.locator(".users-links-status");
  await expect(status).toHaveText("Cancelled. The link no longer works.");
  await capture.state("37-users-links-status", { ready: () => expect(status).toHaveText("Cancelled. The link no longer works.") });
});

// user-detail.spec.mjs "Refused name" (1238) for the error line and "Role: Change role asks first" (430) for the
// confirmation step: an empty name refused, then Change role opened, on Dana Detail's page.
test("38 user detail error line and step", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { detailId } = await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, `/administration/users/${encodeURIComponent(detailId)}`);
  const detail = page.locator(".user-detail");
  await expect(page.getByRole("heading", { name: DETAIL_PERSON.name, exact: true, level: 2 })).toBeVisible();
  const nameSection = detail.getByRole("region", { name: "Name", exact: true });
  await nameSection.getByRole("textbox", { name: "Name", exact: true }).fill("   ");
  await nameSection.getByRole("button", { name: "Save name", exact: true }).click();
  await expect(nameSection.getByRole("alert")).toHaveText(/^Not saved: /);
  await detail.getByRole("region", { name: "Installation role", exact: true }).getByRole("button", { name: "Change role", exact: true }).click();
  const step = detail.getByRole("group", { name: `Make ${DETAIL_PERSON.name} an administrator?`, exact: true });
  await expect(step).toBeVisible();
  await capture.state("38-user-detail-step", {
    ready: async () => {
      await expect(nameSection.getByRole("alert")).toHaveText(/^Not saved: /);
      await expect(step).toBeVisible();
    },
  });
});

// project-members.spec.mjs "No person: Add with Choose a person" (311) for state 39, and "Remove: a row's Remove
// opens the step" (893) for state 40, on the first project's members page (Dana Detail is its Editor).
test("39 and 40 project members error and remove step", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { projects } = await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, `/administration/projects/${projects[0].id}`);
  await expect(page.getByRole("table", { name: "Project members" })).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Choose a person.", { exact: true })).toBeVisible();
  await capture.state("39-members-field-error", {
    ready: async () => {
      await expect(page.getByText("Choose a person.", { exact: true })).toBeVisible();
      await expect(page.getByRole("combobox", { name: "Person" })).toHaveAttribute("aria-invalid", "true");
    },
  });
  await page.getByRole("button", { name: `Remove: ${DETAIL_PERSON.name} (${DETAIL_PERSON.email})`, exact: true }).click();
  const step = page.locator(".project-members").getByRole("heading", { level: 4 });
  await expect(step).toBeVisible();
  await capture.state("40-members-remove-step", { ready: () => expect(step).toBeVisible() });
});

// settings.spec.mjs "Saves on its own" (335: Save with no change says "Nothing changed.") and "Bounds" (477: an
// out-of-bounds period, invitation life and key each show their sentence, and nothing is sent). Nothing is saved.
test("41 settings field errors and status line", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, "/administration/settings");
  const group = (name) => page.getByRole("form", { name, exact: true });
  await expect(page.getByRole("heading", { name: "Maps", exact: true, level: 3 })).toBeVisible();
  await group("Installation").getByRole("button", { name: "Save", exact: true }).click();
  await expect(group("Installation").locator(".settings-status")).toHaveText("Nothing changed.");
  await page.getByRole("textbox", { name: "Sign out after this long without use", exact: true }).fill("10");
  await page.getByRole("combobox", { name: "Sign out after this long without use Unit", exact: true }).selectOption("minutes");
  await page.getByLabel("Invitations last", { exact: true }).fill("31");
  await group("Sign-in").getByRole("button", { name: "Save", exact: true }).click();
  const period = "Enter a period from 15 minutes to 30 days, in whole minutes, hours or days.";
  await expect(page.getByText(period, { exact: true })).toBeVisible();
  await page.getByLabel("Google Maps key", { exact: true }).fill("abcde");
  await group("Maps").getByRole("button", { name: "Save key", exact: true }).click();
  await expect(page.getByText("Enter a key of 20 to 200 characters with no spaces.", { exact: true })).toBeVisible();
  await capture.state("41-settings-errors", {
    ready: async () => {
      await expect(group("Installation").locator(".settings-status")).toHaveText("Nothing changed.");
      await expect(page.getByText(period, { exact: true })).toBeVisible();
    },
  });
});

// activity.spec.mjs "To before From: Apply shows the page's line and sends no read" (509), with fixed dates instead of
// today's so that the files do not change from day to day.
test("42 activity date error", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await ensureSecondData(playwright, second.origin);
  await openAsSecond(page, second.origin, "/administration/activity");
  await expect(page.getByRole("table", { name: "Activity on this installation, newest first" })).toBeVisible();
  await page.getByLabel("From", { exact: true }).fill("2030-01-02");
  await page.getByLabel("To", { exact: true }).fill("2030-01-01");
  await page.getByRole("button", { name: "Apply filters" }).click();
  const line = page.getByText("\"To\" must be on or after \"From\".", { exact: true });
  await expect(line).toBeVisible();
  await capture.state("42-activity-date-error", {
    ready: async () => {
      await expect(line).toBeVisible();
      await expect(page.getByLabel("To", { exact: true })).toHaveAttribute("aria-invalid", "true");
    },
  });
});

// projects.spec.mjs "Create, bad: an empty name and one of 121 characters are refused by the field and not sent" (426):
// a blank name sent from the open create form.
test("43 create project field error", async ({ page }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await openProjectsList(page, first.origin);
  await page.getByRole("button", { name: "Create project" }).click();
  const field = page.getByLabel("Project name");
  await expect(field).toBeVisible();
  await field.fill("   ");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await capture.state("43-create-project-error", {
    ready: async () => {
      await expect(field).toHaveAttribute("aria-invalid", "true");
      await expect(field).toHaveAccessibleDescription(/^Enter a project name\./);
    },
  });
});

// two-step-required.spec.mjs "Required while open, Over My account, Sign out" (271): the dialog's Sign out warns of an
// unsaved name first. The name is stored the way state 09 stores it (pending-input.spec.mjs reaches it by typing).
test("44 two-step-required dialog sign-out warning", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await newAccountOnFirst(playwright, first.origin, PEOPLE.warn);
  await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.require(PEOPLE.warn.email, true));
  await signInOnPage(page, first.origin, PEOPLE.warn);
  const dialog = page.getByRole("dialog", { name: "Set up two-step verification" });
  await expect(dialog).toBeVisible();
  await storeUnsavedName(page, await accountIdOf(page, playwright, first.origin, PEOPLE.warn));
  await dialog.getByRole("button", { name: "Sign out" }).click();
  const heading = dialog.getByRole("heading", { name: WARNING_HEADING });
  await expect(heading).toBeVisible();
  await capture.state("44-required-signout-warning", { ready: () => expect(heading).toBeVisible() });
});

// pending-input.spec.mjs "Criterion 16, the dialog's Sign out" (482), as it reaches the state: sign in, open the app at /,
// open My account and type a name until "Not saved yet." shows (its `typeName`), then hide the tab, end the session
// through the API and show the tab again (its `endSessionUnderPage`): the session-ended dialog opens over the app.
test("45 session-ended dialog sign-out warning", async ({ page, playwright, context }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await newAccountOnFirst(playwright, first.origin, PEOPLE.ended);
  await signInThroughApi(page.context(), first.origin, PEOPLE.ended);
  await page.goto(`${first.origin}/`);
  await expect(page.getByTestId("account-name")).toHaveText(PEOPLE.ended.name);
  await openMyAccount(page);
  await myAccount(page).getByLabel("Name", { exact: true }).fill("Ena Ended, unsaved");
  await expect(myAccount(page).getByText("Not saved yet.")).toBeVisible();
  await setVisibility(page, "hidden");
  await endSessionThroughApi(playwright, context, first.origin);
  await setVisibility(page, "visible");
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
  const heading = dialog.getByRole("heading", { name: WARNING_HEADING });
  await expect(heading).toBeVisible();
  await capture.state("45-ended-signout-warning", { ready: () => expect(heading).toBeVisible() });
});

// invitation.spec.mjs "when accepting fails the page says the password may not have been set, and Try again completes it"
// (576): the accept answered 500, so the alert shows with its Try again button (`invitation-retry`, the one
// danger-outline button). brownfield.md section 7 puts this button in the "cannot be checked" view; that view's Try
// again is a plain `invitation-button` (InvitationPage.jsx 99), and this alert (215) is where the danger-outline one is.
test("46 invitation accept failed alert", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  const { openable } = await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.invite(INVITEE_46));
  await page.goto(openable);
  await expect(page.getByRole("heading", { name: `Join ${SIGN_IN_ADMIN.installationName}` })).toBeVisible();
  await page.route("**/api/v1/invitations/accept", (route) => route.fulfill({ status: 500, body: "" }));
  await page.getByLabel("Password", { exact: true }).fill(INVITED_PASSWORD);
  await page.getByLabel("Password again").fill(INVITED_PASSWORD);
  await page.getByRole("button", { name: "Set password and sign in" }).click();
  const alert = page.getByRole("alert");
  await expect(alert).toContainText(ACCEPT_FAILED);
  await capture.state("46-invitation-accept-failed", {
    ready: async () => {
      await expect(alert).toContainText(ACCEPT_FAILED);
      await expect(alert.getByRole("button", { name: "Try again" })).toBeVisible();
    },
  });
});

// reset-page.spec.mjs "Field checks, Set" (212), its last step: a valid new password sent shows the success line (the
// "Done" paragraph the page focuses, ResetPasswordPage.jsx 94) and the Sign in link.
test("47 reset-password done", async ({ page, playwright }, testInfo) => {
  const [first] = servers(testInfo);
  const capture = captureFor(page, testInfo.stylesheets);
  await newAccountOnFirst(playwright, first.origin, PEOPLE.resetDone);
  const { openable } = await asAdministrator(playwright, first.origin, SIGN_IN_ADMIN, (api) => api.issueResetLink(PEOPLE.resetDone.email));
  await page.goto(openable);
  await expect(page.getByRole("heading", { name: "Set a new password" })).toBeVisible();
  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("New password again", { exact: true }).fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Set password" }).click();
  const done = page.getByText("Your password was changed, every session of this account has ended and its access tokens were revoked. Sign in with your new password.");
  await expect(done).toBeVisible();
  await capture.state("47-reset-done", {
    ready: async () => {
      await expect(done).toBeVisible();
      await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
    },
  });
});
