import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { REFUSALS } from "../shared/refusal.ts";
import { startEmailStandIn } from "./email-stand-in.mjs";
import { countHandledReplies } from "./handled-replies.mjs";
import { invitePanel, openInvitePanel } from "./invite-helpers.mjs";
import { emailStandInPort, signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { addressFor, useOwnAddress } from "./test-addresses.mjs";
import { emailFor as emailForSpec, expectAccessible, turnOnThroughApi as turnOnTwoStep } from "./two-step-helpers.mjs";

// Settings' Email group (story 1.17, spec 7; D-11, D-14, D-16, D-18; criterion 1, supporting 3), against
// the real built Worker on each project's second sign-in server (`signInServers(project)[1]`), which other
// files share. This is the only file that turns email on (SPEC.md): every message goes to the stand-in
// service on this machine (email-stand-in.mjs), on the port playwright.config.mjs fixes for that server,
// which the server is given as EMAIL_STAND_IN. No real service, mailbox or account is reached.
//
// The file makes its own administrator through an invitation, as two-step-everyone.spec.mjs does, and
// keeps its session in one request context opened in `beforeAll`; every browser here takes the session's
// cookie from it. Email is on only inside a test: `beforeAll` fails at once if it is found on, `afterEach`
// turns it off through that administrator's session even when the test failed part way, and `afterAll`
// turns it off again if found on and asserts it is off. The page's requests are counted under this file's
// own network address (test-addresses.mjs), so the "Forgot password" tests of later builds stay under the
// 10 an hour; every test here together sends far fewer than the 100 messages an hour. Real actions make the
// saves and the tests; a refusal the served app cannot be brought to give (a deployment key refusal, a
// plain http: address, the limit, email turned off with the same version, no answer) is answered by
// `page.route`. Every password and service key here is generated at run time and never printed: a check on
// a key fails with a message that names no part of it.

test.describe.configure({ mode: "serial", timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = `pw ${randomBytes(18).toString("base64url")}`;
const SETTINGS_PAGE = "/administration/settings";
const SETTINGS_READ = "/api/v1/settings";
const EMAIL_SAVE = "/api/v1/settings/email";
const EMAIL_TEST = "/api/v1/settings/email/test";
const SETTING_NAME = "Email (Settings, Email)";

const LEAD = "Without email, administrators copy invitation and reset links and pass them on. With email, Site Survey Design can send them.";
const OFF = "Email is off.";
const NOT_IN_USE = "Email is not in use yet. Send a test message to start using it.";
const SENDER_HINT = "The address messages come from. Your email service must have approved it.";
const KEY_HINT = "Paste the service's API key. It is stored encrypted and never shown again in full.";
const KEEP_HINT = "Leave this empty to keep the saved key.";
const SENDER_BOUNDS = "Enter the email address messages come from.";
const KEY_BOUNDS = "Enter a key of 20 to 200 characters with no spaces.";
const KEY_NEEDED = "Enter the key for this service.";
const KEY_LINE = "this installation's deployment key is missing or does not match, so the service key cannot be protected or read. Ask the person who deployed it.";
const NOTICE = "Your email service can read the messages it carries, reset links included. Choose one your organisation trusts.";
const TEST = "Send a test message";
const TEST_HELD = "Save your changes before sending a test message.";
const UNCONFIRMED = "Not known whether the message was sent: the service did not confirm it.";
const TEST_STALE = "Not sent: these settings were changed by someone else since you opened them.";
const TEST_NO_ANSWER = "Not known whether the message was sent: there was no answer. Check the mailbox before trying again.";
const STALE = "Not saved: these settings were changed by someone else since you opened them.";
/** "‹day› ‹month name› ‹year›, ‹HH›:‹mm›", story 1.10's date and time. */
const DATE_TIME = String.raw`\d{1,2} [A-Z][a-z]+ \d{4}, \d{2}:\d{2}`;
const accepted = (email) => `The service accepted a test message to ${email}. Check that it arrived.`;

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "email");
const nameFor = (label, testInfo) => `Email ${label} ${testInfo.project.name} ${testInfo.repeatEachIndex}`;
const jsonReply = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// One matcher per path, so `page.unroute(isPath(path))` removes the route `page.route(isPath(path))` added.
const matchers = new Map();
const isPath = (path) => {
  if (!matchers.has(path)) matchers.set(path, (url) => new URL(url).pathname === path);
  return matchers.get(path);
};

const settingsHeading = (page) => page.getByRole("heading", { name: "Settings", exact: true, level: 2 });
const section = (page) => page.getByRole("region", { name: "Settings", exact: true });
const group = (page) => page.getByRole("form", { name: "Email", exact: true });
const groupHeading = (page) => page.getByRole("heading", { name: "Email", exact: true, level: 3 });
const statusOf = (page) => group(page).locator(".settings-status");
const serviceField = (page) => group(page).getByLabel("Email service", { exact: true });
const senderField = (page) => group(page).getByLabel("Sender address", { exact: true });
const keyField = (page) => group(page).getByLabel("Service key", { exact: true });
const saveButton = (page) => group(page).getByRole("button", { name: /^(Save|Saving…)$/ });
const testButton = (page) => group(page).getByRole("button", { name: /^(Send a test message|Sending…)$/ });
const line = (page, text) => group(page).getByText(text, { exact: true });
const offDialog = (page) => page.getByRole("dialog", { name: "Turn off email?" });
const reloadIn = (page) => group(page).getByRole("button", { name: "Reload", exact: true });

/** This file's administrator: its request context (kept open), account id, email, name and the session's cookies. */
let owner = null;
/** This project's stand-in service. */
let standIn = null;

/** The settings as the read answers them to this file's administrator. */
async function readSettings(origin) {
  const reply = await owner.api.get(`${origin}${SETTINGS_READ}`, { headers: APP });
  expect(reply.status(), "the settings read").toBe(200);
  return reply.json();
}

/** Saves the Email group as this file's administrator with `values`, re-reading the group's version first. */
async function saveEmail(origin, values) {
  const { email } = await readSettings(origin);
  const reply = await owner.api.post(`${origin}${EMAIL_SAVE}`, { headers: { origin, ...APP }, data: { accountId: owner.accountId, version: email.version, ...values } });
  expect(reply.status(), "the Email group saved through the API").toBe(200);
  return (await reply.json()).email;
}

/** Puts email off if it is on, and asserts it is off. A failure names the setting. */
async function restoreOff(origin) {
  if (owner === null) return;
  try {
    if ((await readSettings(origin)).email.service !== "off") await saveEmail(origin, { service: "off" });
    const { email } = await readSettings(origin);
    if (email.service !== "off" || email.key !== null || email.sender !== null) throw new Error("it is still on");
  } catch (cause) {
    throw new Error(`${SETTING_NAME} could not be put off and may still be on: the files that follow on this server are at risk.`, { cause });
  }
}

/**
 * A service key made for this test run, never printed: 39 characters, three random base64url characters
 * then a "~", over and over, so every part of 5 characters holds a "~" and an id or a hashed asset name,
 * which never holds one, cannot match a part by chance.
 */
function generatedKey() {
  const random = randomBytes(30).toString("base64url");
  let key = "";
  for (let start = 0; start < 30; start += 3) key += `${random.slice(start, start + 3)}~`;
  return key.slice(0, 39);
}

/** Whether `text` holds a part of `key` of 5 characters or more. A boolean only, so a failure prints nothing of the key. */
function holdsKeyPart(text, key) {
  for (let start = 0; start + 5 <= key.length; start += 1) {
    if (text.includes(key.slice(start, start + 5))) return true;
  }
  return false;
}

/** The page's whole DOM, every field's value, and every browser storage it can read, as one text (settings.spec.mjs's copy). */
async function pageAndStorage(page) {
  return page.evaluate(async () => {
    const parts = [document.documentElement.outerHTML, document.body.innerText];
    for (const field of document.querySelectorAll("input, textarea, select")) parts.push(field.value ?? "");
    for (const storage of [localStorage, sessionStorage]) {
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        parts.push(key, storage.getItem(key) ?? "");
      }
    }
    parts.push(document.cookie);
    if (indexedDB.databases) {
      for (const { name } of await indexedDB.databases()) {
        if (!name) continue;
        const db = await new Promise((resolve, reject) => {
          const opening = indexedDB.open(name);
          opening.onsuccess = () => resolve(opening.result);
          opening.onerror = () => reject(opening.error);
        });
        for (const store of db.objectStoreNames) {
          const records = await new Promise((resolve) => {
            const reading = db.transaction(store, "readonly").objectStore(store).getAll();
            reading.onsuccess = () => resolve(reading.result);
            reading.onerror = () => resolve([]);
          });
          parts.push(JSON.stringify(records));
        }
        db.close();
      }
    }
    if (window.caches) {
      for (const cacheName of await caches.keys()) parts.push(cacheName);
    }
    return parts.join("\n");
  });
}

/** What `watchRequests` keeps in place of a body's key: whether it was the key the test expected. */
const KEY_MATCHES = "[the expected key]";
const KEY_DIFFERS = "[another key]";

/**
 * Every request the page sends to `path` with `method`, from now on: its body as JSON, or null. A body's
 * `key` is never kept: it is replaced at capture time by KEY_MATCHES when it equals `expectedKey`, else
 * KEY_DIFFERS, so no assertion on what is kept can print a key.
 */
function watchRequests(page, path, method = "POST", expectedKey = null) {
  const seen = [];
  page.on("request", (request) => {
    if (request.method() !== method || new URL(request.url()).pathname !== path) return;
    const body = request.postDataJSON?.() ?? null;
    if (body && typeof body === "object" && "key" in body) body.key = expectedKey !== null && body.key === expectedKey ? KEY_MATCHES : KEY_DIFFERS;
    seen.push(body);
  });
  return seen;
}

/** Opens Settings as this file's administrator, its requests counted under this file's address, and waits for the Email group. */
async function openSettings(page, testInfo) {
  const { origin } = server(testInfo);
  await useOwnAddress(page, testInfo);
  await page.context().addCookies(owner.cookies);
  await page.goto(`${origin}${SETTINGS_PAGE}`);
  await expect(settingsHeading(page)).toBeVisible();
  await expect(groupHeading(page)).toBeVisible();
}

/** Turns email on through the API with a generated key; answers `{ sender, key }`. The key is never printed. */
async function turnOn(origin, testInfo, { service = "resend", label = "on" } = {}) {
  const sender = `sender.${label}.${testInfo.project.name}@harbourside.example`;
  const key = generatedKey();
  await saveEmail(origin, { service, sender, key });
  return { sender, key };
}

test.beforeAll(async ({ playwright }, testInfo) => {
  const { origin, code } = server(testInfo);
  const request = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  let link;
  try {
    await setUpSecondServer(request, { origin, code });
    // The invitation is made by SECOND, who is not touched otherwise: the invited administrator is this file's own.
    await signInThroughApi({ request }, origin, SECOND);
    const early = await request.get(`${origin}${SETTINGS_READ}`, { headers: APP });
    const earlyBody = await early.json().catch(() => null);
    if (earlyBody?.email?.service !== "off") throw new Error(`${SETTING_NAME} is not off at the start of this file.`);
    const { accountId } = await (await request.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const invited = await request.post(`${origin}/api/v1/invitations`, {
      headers: { origin, ...APP },
      data: { accountId, email: emailFor("owner", testInfo), name: nameFor("owner", testInfo), role: "administrator", projects: [] },
    });
    expect(invited.status(), "inviting this file's administrator").toBe(200);
    ({ link } = await invited.json());
  } finally {
    await request.dispose();
  }
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await api.post(`${origin}/api/v1/invitations/accept`, {
      headers: { origin, ...APP }, data: { secret: new URL(link).hash.slice(1), name: nameFor("owner", testInfo), password: PASSWORD },
    });
    expect(accept.status(), "accepting as this file's administrator").toBe(200);
    const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { cookies } = await api.storageState();
    owner = { api, accountId, cookies, email: emailFor("owner", testInfo), name: nameFor("owner", testInfo) };
  } catch (error) {
    owner = null;
    await api.dispose();
    throw error;
  }
  standIn = await startEmailStandIn(emailStandInPort(testInfo.project.name));
});

// Whatever a test did, email is put back off through the administrator's session.
test.afterEach(async ({}, testInfo) => {
  await restoreOff(server(testInfo).origin);
});

// The guard at the end, as a hook: it runs after a failed test too.
test.afterAll(async ({}, testInfo) => {
  try {
    if (owner !== null) {
      await restoreOff(server(testInfo).origin);
      expect((await readSettings(server(testInfo).origin)).email.service, `${SETTING_NAME} at the end of this file`).toBe("off");
    }
  } finally {
    await owner?.api.dispose();
    owner = null;
    await standIn?.close();
    standIn = null;
  }
});

test("Turn email on and off (criterion 1): the group sits between Sign-in and Maps; off shows its state alone; Resend with a sender and a generated key saves with the change sentences, empties the key field and keeps no part of the key; not in use yet; Off asks first (D-34): Keep it and Escape send nothing, Turn off email removes the key and the sender; keyboard order; axe; shared classes", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const key = generatedKey();
  const saves = watchRequests(page, EMAIL_SAVE, "POST", key);
  await openSettings(page, testInfo);
  await expect(section(page).getByRole("heading", { level: 3 })).toHaveText(["Installation", "Sign-in", "Email", "Maps"]);
  await expect(line(page, LEAD)).toBeVisible();
  await expect(line(page, OFF)).toBeVisible();
  await expect(serviceField(page)).toHaveValue("off");
  await expect(serviceField(page).locator("option")).toHaveText(["Off", "Resend", "Postmark"]);
  // Off hides the sender, the key and the test.
  await expect(senderField(page)).toHaveCount(0);
  await expect(keyField(page)).toHaveCount(0);
  await expect(testButton(page)).toHaveCount(0);
  await expectAccessible(page, ".settings");

  await serviceField(page).selectOption("resend");
  await expect(senderField(page)).toHaveAccessibleDescription(SENDER_HINT);
  await expect(keyField(page)).toHaveAttribute("type", "password");
  await expect(keyField(page)).toHaveAttribute("autocomplete", "new-password");
  await expect(keyField(page)).toHaveValue("");
  // The notice beside the key: the Maps group's markup, an information icon and no bold lead; it describes the key.
  const notice = group(page).locator(".settings-notice");
  await expect(notice).toHaveText(NOTICE);
  await expect(notice.locator("svg[aria-hidden=true]")).toHaveCount(1);
  await expect(notice.locator("strong")).toHaveCount(0);
  await expect(keyField(page)).toHaveAccessibleDescription(`${KEY_HINT} ${NOTICE}`);
  // No test before the group is saved as on.
  await expect(testButton(page)).toHaveCount(0);
  if (testInfo.project.name === "chromium") {
    await expectSharedClasses(page);
    // The keyboard order: service, sender, key, then Save.
    await serviceField(page).focus();
    await page.keyboard.press("Tab");
    await expect(senderField(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(keyField(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(saveButton(page)).toBeFocused();
  }

  const sender = `sender.turn.${testInfo.project.name}@harbourside.example`;
  await senderField(page).fill(sender);
  await keyField(page).fill(key);
  await saveButton(page).click();
  await expect(statusOf(page)).toHaveText(`Saved. Email service changed from Off to Resend. Sender address changed from None to ${sender}. Service key saved.`);
  expect(saves).toHaveLength(1);
  expect(Object.keys(saves[0]).sort()).toEqual(["accountId", "key", "sender", "service", "version"]);
  expect(saves[0]).toMatchObject({ accountId: owner.accountId, service: "resend", sender });
  expect(saves[0].key, "the key typed is the key sent").toBe(KEY_MATCHES);
  // The key field is emptied once the save is sent; the state names the key's last 4 only.
  await expect(keyField(page)).toHaveValue("");
  const keyState = new RegExp(`^Saved key ending in ${escaped(key.slice(-4))}, saved by ${escaped(owner.name)} on ${DATE_TIME}\\.$`);
  await expect(group(page).getByText(keyState)).toBeVisible();
  await expect(line(page, KEEP_HINT)).toBeVisible();
  expect(holdsKeyPart(await pageAndStorage(page), key), "the page or its storage holds a part of the key beyond its last 4").toBe(false);
  await expect(line(page, NOT_IN_USE)).toBeVisible();
  await expect(testButton(page)).toHaveText(TEST);
  await expect(testButton(page)).not.toHaveAttribute("aria-disabled", /.*/);
  const stored = (await readSettings(origin)).email;
  expect(stored).toMatchObject({ service: "resend", sender, working: false });
  expect(stored.key.last4 === key.slice(-4), "the stored key's last 4").toBe(true);
  if (testInfo.project.name === "chromium") {
    await expectSharedClasses(page);
    // Then Send a test message, after Save.
    await serviceField(page).focus();
    for (let step = 0; step < 3; step += 1) await page.keyboard.press("Tab");
    await expect(saveButton(page)).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(testButton(page)).toBeFocused();
  }
  await expectAccessible(page, ".settings");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "no sideways scroll").toBeLessThanOrEqual(0);

  // A reload: the key field is empty, the state is as stored.
  await page.reload();
  await expect(groupHeading(page)).toBeVisible();
  await expect(serviceField(page)).toHaveValue("resend");
  await expect(senderField(page)).toHaveValue(sender);
  await expect(keyField(page)).toHaveValue("");
  await expect(line(page, NOT_IN_USE)).toBeVisible();
  expect(holdsKeyPart(await pageAndStorage(page), key), "after a reload, the page or its storage holds a part of the key").toBe(false);

  // Off asks first, in the form of the map key's removal: Keep it, then Escape, send nothing and leave Off chosen.
  await serviceField(page).selectOption("off");
  await expect(senderField(page)).toHaveCount(0);
  for (const keep of [() => offDialog(page).getByRole("button", { name: "Keep it", exact: true }).click(), () => page.keyboard.press("Escape")]) {
    await saveButton(page).click();
    await expect(offDialog(page)).toBeVisible();
    await expect(offDialog(page)).toHaveAccessibleDescription('The service key and the sender address will be deleted, and "Forgot password" will tell people to ask an administrator. You can set up email again later.');
    await expect(offDialog(page).getByRole("button")).toHaveText(["Turn off email", "Keep it"]);
    await expect(offDialog(page).getByRole("button", { name: "Keep it", exact: true })).toBeFocused();
    await keep();
    await expect(offDialog(page)).toHaveCount(0);
    await expect(saveButton(page)).toBeFocused();
    await expect(serviceField(page)).toHaveValue("off");
  }
  expect(saves, "nothing sent before the answer").toHaveLength(1);
  expect((await readSettings(origin)).email.service).toBe("resend");
  // Turn off email: the key and the sender are removed.
  await saveButton(page).click();
  await expectAccessible(page);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page, { except: [".settings-dialog"] });
  await offDialog(page).getByRole("button", { name: "Turn off email", exact: true }).click();
  await expect(offDialog(page)).toHaveCount(0);
  await expect(saveButton(page)).toBeFocused();
  await expect(statusOf(page)).toHaveText(`Saved. Email service changed from Resend to Off. Sender address changed from ${sender} to None. Service key removed.`);
  expect(saves).toHaveLength(2);
  expect(Object.keys(saves[1]).sort()).toEqual(["accountId", "service", "version"]);
  expect(saves[1]).toMatchObject({ service: "off", version: saves[0].version + 1 });
  await expect(line(page, OFF)).toBeVisible();
  await expect(testButton(page)).toHaveCount(0);
  await expect(group(page).getByText(/^Saved key ending in/)).toHaveCount(0);
  expect((await readSettings(origin)).email).toMatchObject({ service: "off", sender: null, key: null, working: false });
  // Off saved again asks nothing: there is nothing to delete.
  await saveButton(page).click();
  await expect(statusOf(page)).toHaveText("Nothing changed.");
  await expect(offDialog(page)).toHaveCount(0);
  expect(saves).toHaveLength(3);
});

test("Test accepted (supporting 3): with email saved as on, Send a test message goes to the administrator's own email at the stand-in; the accepted line names it, and Email is working with the time; the fields stay as they were", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const { sender, key } = await turnOn(origin, testInfo, { label: "accepted" });
  const before = standIn.messagesTo(owner.email).length;
  await openSettings(page, testInfo);
  await expect(line(page, NOT_IN_USE)).toBeVisible();
  await expect(group(page).getByText(/^The last message failed/)).toHaveCount(0);
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(accepted(owner.email));
  await expect(group(page).getByText(new RegExp(`^Email is working\\. The service last accepted a message on ${DATE_TIME}\\.$`))).toBeVisible();
  await expect(line(page, NOT_IN_USE)).toHaveCount(0);
  const messages = standIn.messagesTo(owner.email);
  expect(messages.length - before, "one message at the stand-in").toBe(1);
  const message = messages.at(-1);
  expect(message.method).toBe("POST");
  expect(message.path).toBe("/emails");
  expect(message.headers.authorization === `Bearer ${key}`, "the saved key in Resend's header").toBe(true);
  const { installationName } = (await readSettings(origin)).installation;
  expect(message.body).toMatchObject({ to: [owner.email], subject: `Test message from ${installationName}` });
  expect(message.body.from).toContain(sender);
  // The fields stay as they were.
  await expect(serviceField(page)).toHaveValue("resend");
  await expect(senderField(page)).toHaveValue(sender);
  await expect(keyField(page)).toHaveValue("");
  expect((await readSettings(origin)).email.working).toBe(true);
  await expectAccessible(page, ".settings");
});

test("Test refused (supporting 3): the stand-in answers 403 with words holding <b> and <img>; the line shows the status and the words as plain text; email is not working and the last failure is shown", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const { key } = await turnOn(origin, testInfo, { service: "postmark", label: "refused" });
  const words = "The <b>sender</b> is not confirmed <img src=x>";
  standIn.answer(owner.email, { status: 403, body: JSON.stringify({ ErrorCode: 400, Message: words }) });
  try {
    await openSettings(page, testInfo);
    await testButton(page).click();
    await expect(statusOf(page)).toHaveText(`Not sent: the service refused the message (403). The service said: ${words}`);
    await expect(statusOf(page).locator("b, img")).toHaveCount(0);
    await expect(line(page, NOT_IN_USE)).toBeVisible();
    await expect(group(page).getByText(new RegExp(`^The last message failed on ${DATE_TIME}: the service refused it \\(403\\)\\.$`))).toBeVisible();
    const message = standIn.messagesTo(owner.email).at(-1);
    expect(message.path).toBe("/email");
    expect(message.headers["x-postmark-server-token"] === key, "the saved key in Postmark's header").toBe(true);
    expect((await readSettings(origin)).email).toMatchObject({ working: false, lastFailure: { failure: { outcome: "refused", status: 403 } } });
    await expectAccessible(page, ".settings");
  } finally {
    standIn.answer(owner.email, {});
  }
});

test("Not confirmed (supporting 3): the stand-in never answers; the button reads Sending… and is held, Save is held too, and after the server's 10 seconds the line says the service did not confirm it", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await turnOn(origin, testInfo, { label: "hang" });
  standIn.answer(owner.email, { hang: true });
  try {
    const tests = watchRequests(page, EMAIL_TEST);
    const saves = watchRequests(page, EMAIL_SAVE);
    await openSettings(page, testInfo);
    const before = standIn.messagesTo(owner.email).length;
    const started = Date.now();
    await testButton(page).click();
    await expect(testButton(page)).toHaveText("Sending…");
    await expect(testButton(page)).toHaveAttribute("aria-disabled", "true");
    await expect(saveButton(page)).toHaveAttribute("aria-disabled", "true");
    // A second press, and Save, send nothing while the test is on its way.
    await testButton(page).click({ force: true });
    await saveButton(page).click({ force: true });
    await expect(statusOf(page)).toHaveText(UNCONFIRMED, { timeout: 30_000 });
    expect(Date.now() - started, "the line came after the server's limit").toBeGreaterThanOrEqual(9_000);
    expect(tests).toHaveLength(1);
    expect(saves).toHaveLength(0);
    expect(standIn.messagesTo(owner.email).length - before, "one message at the stand-in").toBe(1);
    await expect(testButton(page)).toHaveText(TEST);
    await expect(group(page).getByText(new RegExp(`^The last message failed on ${DATE_TIME}: the service did not confirm it\\.$`))).toBeVisible();
    await expect(line(page, NOT_IN_USE)).toBeVisible();
    expect((await readSettings(origin)).email.working).toBe(false);
  } finally {
    standIn.answer(owner.email, {});
  }
});

test("Accepted, but the group changed meanwhile: while the stand-in holds its reply another session changes the sender; the page shows the accepted line and the group's state from the reply, not Email is working; the fields stay as entered and the next Save is stale", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const { sender } = await turnOn(origin, testInfo, { label: "changed" });
  standIn.answer(owner.email, { hold: true });
  try {
    await openSettings(page, testInfo);
    const before = standIn.messagesTo(owner.email).length;
    await testButton(page).click();
    await expect.poll(() => standIn.messagesTo(owner.email).length - before, { message: "the message reached the stand-in" }).toBe(1);
    await saveEmail(origin, { service: "resend", sender: `other.${sender}` });
    standIn.release(owner.email);
    await expect(statusOf(page)).toHaveText(accepted(owner.email));
    await expect(line(page, NOT_IN_USE)).toBeVisible();
    await expect(group(page).getByText(/^Email is working/)).toHaveCount(0);
    await expect(senderField(page)).toHaveValue(sender);
    expect((await readSettings(origin)).email.working).toBe(false);
    await saveButton(page).click();
    await expect(statusOf(page)).toHaveText(STALE);
    await expect(reloadIn(page)).toBeVisible();
  } finally {
    standIn.answer(owner.email, {});
    standIn.release(owner.email);
  }
});

test("Stale test, email off meanwhile, no answer: a test after another session's save reads Not sent with Reload and sends nothing, and Reload shows the other session's values; email_off (answered by the test) reads Not sent and its text; no answer and internal_error read that it is not known", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const { sender } = await turnOn(origin, testInfo, { label: "stale" });
  await openSettings(page, testInfo);
  const changed = `changed.${sender}`;
  await saveEmail(origin, { service: "resend", sender: changed });
  const before = standIn.messagesTo(owner.email).length;
  const refused = page.waitForResponse((response) => isPath(EMAIL_TEST)(response.url()));
  await testButton(page).click();
  expect((await (await refused).json()).error.code).toBe("settings_changed");
  await expect(statusOf(page)).toHaveText(TEST_STALE);
  expect(standIn.messagesTo(owner.email).length, "nothing sent").toBe(before);
  await reloadIn(page).click();
  await expect(senderField(page)).toHaveValue(changed);
  await expect(groupHeading(page)).toBeFocused();
  await expect(statusOf(page)).toHaveText("");

  await page.route(isPath(EMAIL_TEST), (route) => route.fulfill(jsonReply({ error: { code: "email_off", message: REFUSALS.email_off.message } }, 409)));
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(`Not sent: ${REFUSALS.email_off.message}`);
  await page.unroute(isPath(EMAIL_TEST));
  await page.route(isPath(EMAIL_TEST), (route) => route.abort("connectionreset"));
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(TEST_NO_ANSWER);
  await page.unroute(isPath(EMAIL_TEST));
  await page.route(isPath(EMAIL_TEST), (route) => route.fulfill(jsonReply({ error: { code: "internal_error", message: REFUSALS.internal_error.message } }, 500)));
  const internal = page.waitForResponse((response) => isPath(EMAIL_TEST)(response.url()));
  await testButton(page).click();
  expect((await internal).status()).toBe(500);
  await expect(statusOf(page)).toHaveText(TEST_NO_ANSWER);
  await page.unroute(isPath(EMAIL_TEST));
  expect(standIn.messagesTo(owner.email).length, "nothing sent").toBe(before);
  await expectAccessible(page, ".settings");
});

test("Sender, key and key needed: a sender that is not an address and a short key each show their line and focus goes to the first; a missing key says the service needs one, also for another service than the saved one; nothing is sent; with the saved key kept, a sender change saves", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const saves = watchRequests(page, EMAIL_SAVE);
  await openSettings(page, testInfo);

  /** The field shows `sentence`, is marked invalid and is described by it. */
  async function shows(field, sentence) {
    const shown = line(page, sentence);
    await expect(shown).toBeVisible();
    await expect(field).toHaveAttribute("aria-invalid", "true");
    expect((await field.getAttribute("aria-describedby")).split(" ")).toContain(await shown.getAttribute("id"));
  }

  await serviceField(page).selectOption("resend");
  await senderField(page).fill("not an address");
  await keyField(page).fill("short");
  await saveButton(page).click();
  await shows(senderField(page), SENDER_BOUNDS);
  await shows(keyField(page), KEY_BOUNDS);
  await expect(senderField(page)).toBeFocused();
  await expect(keyField(page)).toHaveValue("short");
  await expectAccessible(page, ".settings");

  const sender = `sender.fields.${testInfo.project.name}@harbourside.example`;
  await senderField(page).fill(sender);
  await keyField(page).fill("");
  await saveButton(page).click();
  await shows(keyField(page), KEY_NEEDED);
  await expect(line(page, SENDER_BOUNDS)).toHaveCount(0);
  await expect(keyField(page)).toBeFocused();
  expect(saves, "nothing sent").toEqual([]);

  // With a Resend key saved, Postmark still needs its own.
  await turnOn(origin, testInfo, { label: "fields" });
  await page.reload();
  await expect(groupHeading(page)).toBeVisible();
  await expect(keyField(page)).toHaveAccessibleDescription(`${KEY_HINT} ${KEEP_HINT} ${NOTICE}`);
  await serviceField(page).selectOption("postmark");
  await expect(line(page, KEEP_HINT)).toHaveCount(0);
  await saveButton(page).click();
  await shows(keyField(page), KEY_NEEDED);
  expect(saves, "nothing sent").toEqual([]);

  // Back to Resend, the saved key kept: a sender change saves with no key sent.
  await serviceField(page).selectOption("resend");
  const before = (await readSettings(origin)).email;
  const changed = `changed.${sender}`;
  await senderField(page).fill(changed);
  await saveButton(page).click();
  await expect(statusOf(page)).toHaveText(`Saved. Sender address changed from ${before.sender} to ${changed}.`);
  expect(saves).toHaveLength(1);
  expect("key" in saves[0], "no key sent").toBe(false);
  expect((await readSettings(origin)).email).toMatchObject({ service: "resend", sender: changed, key: { last4: before.key.last4 } });
});

test("A typed key goes with its service (D-13): chosen Postmark after a key was typed for Resend, the field and its error are empty, Save asks for the key and sends nothing; Postmark's own key is the one saved and sent to it; Off and back leaves no key", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const [first, second] = [generatedKey(), generatedKey()];
  const saves = watchRequests(page, EMAIL_SAVE, "POST", second);
  await openSettings(page, testInfo);
  await serviceField(page).selectOption("resend");
  await senderField(page).fill(`sender.typed.${testInfo.project.name}@harbourside.example`);
  // A key refused by the page stays with its line; another service takes both away.
  await keyField(page).fill("short");
  await saveButton(page).click();
  await expect(line(page, KEY_BOUNDS)).toBeVisible();
  await serviceField(page).selectOption("postmark");
  await expect(line(page, KEY_BOUNDS)).toHaveCount(0);
  await expect(keyField(page)).toHaveValue("");
  await expect(keyField(page)).not.toHaveAttribute("aria-invalid", /.*/);

  // A whole key typed for Resend, then Postmark: no part of it is left, and Save needs Postmark's own.
  await serviceField(page).selectOption("resend");
  await keyField(page).fill(first);
  await serviceField(page).selectOption("postmark");
  expect((await keyField(page).inputValue()) === "", "the key typed for Resend is gone from the field").toBe(true);
  expect(holdsKeyPart(await pageAndStorage(page), first), "the page or its storage holds a part of that key").toBe(false);
  await saveButton(page).click();
  await expect(line(page, KEY_NEEDED)).toBeVisible();
  // Off and back: none either.
  await keyField(page).fill(first);
  await serviceField(page).selectOption("off");
  await serviceField(page).selectOption("postmark");
  expect((await keyField(page).inputValue()) === "", "the key typed before Off is gone").toBe(true);
  expect(saves, "nothing sent").toEqual([]);

  await keyField(page).fill(second);
  await saveButton(page).click();
  await expect(statusOf(page)).toHaveText(/^Saved\. Email service changed from Off to Postmark\./);
  expect(saves.map(({ service, key }) => [service, key]), "one save, with Postmark's own key").toEqual([["postmark", KEY_MATCHES]]);
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(accepted(owner.email));
  const message = standIn.messagesTo(owner.email).at(-1);
  expect(message.path).toBe("/email");
  expect(message.headers["x-postmark-server-token"] === second, "Postmark is sent its own key").toBe(true);
  expect(holdsKeyPart(JSON.stringify(message), first), "Postmark is sent a part of Resend's key").toBe(false);
});

test("Stale save: another session saves the Email group first; this page's save reads Not saved with Reload, the entry kept; Reload shows the stored values, focus on the group's heading", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const { sender } = await turnOn(origin, testInfo, { label: "stale-save" });
  await openSettings(page, testInfo);
  const theirs = `theirs.${sender}`;
  await saveEmail(origin, { service: "resend", sender: theirs });
  const mine = `mine.${sender}`;
  await senderField(page).fill(mine);
  const refused = page.waitForResponse((response) => isPath(EMAIL_SAVE)(response.url()));
  await saveButton(page).click();
  expect((await (await refused).json()).error.code).toBe("settings_changed");
  await expect(statusOf(page)).toHaveText(STALE);
  await expect(senderField(page)).toHaveValue(mine);
  await reloadIn(page).click();
  await expect(senderField(page)).toHaveValue(theirs);
  await expect(groupHeading(page)).toBeFocused();
  await expect(statusOf(page)).toHaveText("");
  expect((await readSettings(origin)).email.sender).toBe(theirs);
});

test("Refusals answered by the test: either deployment key refusal reads the Email group's own line and empties the key field; a plain http: address reads email_needs_https's text; a test refused for the key reads Not sent with that line and the group read again; the limit reads Not sent and its text", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openSettings(page, testInfo);
  const sender = `sender.refusals.${testInfo.project.name}@harbourside.example`;
  for (const [code, message] of [
    ["deployment_key_missing", `Not saved: ${KEY_LINE}`],
    ["deployment_key_mismatch", `Not saved: ${KEY_LINE}`],
    ["email_needs_https", `Not saved: ${REFUSALS.email_needs_https.message}`],
  ]) {
    await page.route(isPath(EMAIL_SAVE), (route) => route.fulfill(jsonReply({ error: { code, message: REFUSALS[code].message } }, REFUSALS[code].status)));
    await serviceField(page).selectOption("resend");
    await senderField(page).fill(sender);
    await keyField(page).fill(generatedKey());
    await saveButton(page).click();
    await expect(statusOf(page)).toHaveText(message);
    await expect(keyField(page)).toHaveValue("");
    await expect(serviceField(page)).toHaveValue("resend");
    await page.unroute(isPath(EMAIL_SAVE));
  }
  expect((await readSettings(origin)).email.service, "nothing was saved").toBe("off");

  await turnOn(origin, testInfo, { label: "refusals" });
  await page.reload();
  await expect(groupHeading(page)).toBeVisible();
  // A key refusal also records the last failure, and its reply holds no group: the group is read again.
  const stored = await readSettings(origin);
  const failed = { ...stored, email: { ...stored.email, lastFailure: { at: new Date().toISOString(), failure: { outcome: "not_prepared" } } } };
  const reads = watchRequests(page, SETTINGS_READ, "GET");
  await page.route(isPath(EMAIL_TEST), (route) => route.fulfill(jsonReply({ error: { code: "deployment_key_mismatch", message: REFUSALS.deployment_key_mismatch.message } }, 503)));
  await page.route(isPath(SETTINGS_READ), (route) => route.fulfill(jsonReply(failed)));
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(`Not sent: ${KEY_LINE}`);
  await expect(group(page).getByText(new RegExp(`^The last message failed on ${DATE_TIME}: the service key could not be read\\.$`))).toBeVisible();
  expect(reads.length, "the group read again").toBeGreaterThanOrEqual(1);
  await page.unroute(isPath(SETTINGS_READ));
  await page.unroute(isPath(EMAIL_TEST));

  // After a stop the reply holds the outcome alone (build 2's note): the line, and the group read again.
  const stopped = { ...stored, email: { ...stored.email, lastFailure: { at: new Date().toISOString(), failure: { outcome: "unconfirmed" } } } };
  const readsAfterStop = watchRequests(page, SETTINGS_READ, "GET");
  await page.route(isPath(EMAIL_TEST), (route) => route.fulfill(jsonReply({ outcome: "unconfirmed", status: null, step: null, words: null, recipient: null, email: null })));
  await page.route(isPath(SETTINGS_READ), (route) => route.fulfill(jsonReply(stopped)));
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(UNCONFIRMED);
  await expect(group(page).getByText(new RegExp(`^The last message failed on ${DATE_TIME}: the service did not confirm it\\.$`))).toBeVisible();
  expect(readsAfterStop.length, "the group read again after the stop").toBeGreaterThanOrEqual(1);
  await page.unroute(isPath(SETTINGS_READ));
  await page.unroute(isPath(EMAIL_TEST));

  await page.route(isPath(EMAIL_TEST), (route) => route.fulfill(jsonReply({ error: { code: "email_limit", message: REFUSALS.email_limit.message } }, 429)));
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(`Not sent: ${REFUSALS.email_limit.message}`);
  await page.unroute(isPath(EMAIL_TEST));
  await expectAccessible(page, ".settings");
});

test("Held: with unsaved changes the test is held with its reason beside it and sends nothing; while the group's save is on its way the test is held", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const { sender } = await turnOn(origin, testInfo, { label: "held" });
  const tests = watchRequests(page, EMAIL_TEST);
  await openSettings(page, testInfo);
  await expect(line(page, TEST_HELD)).toHaveCount(0);
  await senderField(page).fill(`edited.${sender}`);
  await expect(testButton(page)).toHaveAttribute("aria-disabled", "true");
  await expect(line(page, TEST_HELD)).toBeVisible();
  await expect(testButton(page)).toHaveAccessibleDescription(TEST_HELD);
  await testButton(page).click({ force: true });
  await expectAccessible(page, ".settings");
  // Back as saved: the test is offered again.
  await senderField(page).fill(sender);
  await expect(line(page, TEST_HELD)).toHaveCount(0);
  await expect(testButton(page)).not.toHaveAttribute("aria-disabled", /.*/);

  // A save held on its way: the test is held meanwhile.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(isPath(EMAIL_SAVE), async (route) => {
    await held;
    return route.continue();
  });
  const changed = `changed.${sender}`;
  await senderField(page).fill(changed);
  await saveButton(page).click();
  await expect(saveButton(page)).toHaveText("Saving…");
  await expect(testButton(page)).toHaveAttribute("aria-disabled", "true");
  await testButton(page).click({ force: true });
  release();
  await expect(statusOf(page)).toHaveText(`Saved. Sender address changed from ${sender} to ${changed}.`);
  await page.unroute(isPath(EMAIL_SAVE));
  expect(tests, "no test was sent").toEqual([]);
  await expect(testButton(page)).not.toHaveAttribute("aria-disabled", /.*/);
});

/**
 * Opens Settings, with email on, as an administrator of the test's own, so this file's administrator keeps its
 * session; then ends every session of that administrator. Answers `{ email, name, password }`.
 */
async function openSettingsThenEndSession(page, playwright, testInfo, label) {
  const { origin } = server(testInfo);
  const person = { email: emailFor(label, testInfo), name: nameFor(label, testInfo), password: PASSWORD };
  const invited = await owner.api.post(`${origin}/api/v1/invitations`, {
    headers: { origin, ...APP }, data: { accountId: owner.accountId, email: person.email, name: person.name, role: "administrator", projects: [] },
  });
  expect(invited.status(), "inviting through the API").toBe(200);
  const { link } = await invited.json();
  const accepting = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await accepting.post(`${origin}/api/v1/invitations/accept`, {
      headers: { origin, ...APP }, data: { secret: new URL(link).hash.slice(1), name: person.name, password: PASSWORD },
    });
    expect(accept.status(), "accepting through the API").toBe(200);
  } finally {
    await accepting.dispose();
  }
  await turnOn(origin, testInfo, { label });
  await useOwnAddress(page, testInfo);
  await signInThroughApi(page.context(), origin, person);
  await page.goto(`${origin}${SETTINGS_PAGE}`);
  await expect(groupHeading(page)).toBeVisible();
  await endSessionsOf(origin, person);
  return person;
}

/** Ends every session of `person`, as this file's administrator, through the API. */
async function endSessionsOf(origin, person) {
  const { accounts } = await (await owner.api.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
  const { id } = accounts.find((account) => account.email === person.email);
  const ended = await owner.api.post(`${origin}/api/v1/accounts/sign-out`, { headers: { origin, ...APP }, data: { accountId: owner.accountId, userId: id } });
  expect(ended.status(), "signing out everywhere through the API").toBe(200);
}

/** Signs `person` in again in the session-ended dialog. */
async function signBackIn(page, person) {
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(person.email);
  await dialog.getByLabel("Password").fill(person.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
}

/** The settings in `stored` before a test: its Email group with a failure as its last message. */
const olderThanTheTest = (stored) => ({
  ...stored, email: { ...stored.email, working: false, lastAcceptedAt: null, lastFailure: { at: new Date().toISOString(), failure: { outcome: "unconfirmed" } } },
});
/** A test's accepted reply over `stored`, sent to `recipient`: email is working since. */
const acceptedReply = (stored, recipient) => ({
  outcome: "accepted", status: 200, step: null, words: null, recipient,
  email: { ...stored.email, working: true, lastAcceptedAt: new Date().toISOString(), lastFailure: null },
});

/**
 * Holds every settings read of the page from now on, then answers each with `body`; `release()` waits until the
 * page has acted on them. With `next`, only the first is held, and those after it are answered `next` at once.
 */
async function holdSettingsReads(page, body, replies, next = null) {
  const already = await replies.handled();
  let open;
  const held = new Promise((resolve) => { open = resolve; });
  let waiting = 0;
  await page.unroute(isPath(SETTINGS_READ));
  await page.route(isPath(SETTINGS_READ), async (route) => {
    waiting += 1;
    if (next !== null && waiting > 1) return route.fulfill(jsonReply(next));
    await held;
    return route.fulfill(jsonReply(body));
  });
  return {
    arrived: () => expect.poll(() => waiting, { message: "a settings read is held" }).toBeGreaterThanOrEqual(1),
    async release() {
      open();
      await replies.atLeast(already + waiting);
      // The state is drawn in the turns after the reply is handled.
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))));
    },
  };
}

test("A read older than a later test (pull request 34, round 1), answered by the test: the read after a test with no group is still on its way when a second test is accepted; its older state does not replace Email is working, nor the failure of a second test refused for the key; after a second test refused for the limit it is shown", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await turnOn(origin, testInfo, { label: "older-read" });
  const stored = await readSettings(origin);
  const replies = await countHandledReplies(page, SETTINGS_READ);
  await openSettings(page, testInfo);
  await expect(testButton(page)).toHaveText(TEST);
  let held = await holdSettingsReads(page, olderThanTheTest(stored), replies);
  const noGroup = jsonReply({ outcome: "unconfirmed", status: null, step: null, words: null, recipient: null, email: null });
  const refused = (code) => jsonReply({ error: { code, message: REFUSALS[code].message } }, REFUSALS[code].status);
  const answers = [noGroup, jsonReply(acceptedReply(stored, owner.email)), noGroup, refused("deployment_key_mismatch"), noGroup, refused("email_limit")];
  await page.route(isPath(EMAIL_TEST), (route) => route.fulfill(answers.shift()));
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(UNCONFIRMED);
  await held.arrived();
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(accepted(owner.email));
  await expect(group(page).getByText(/^Email is working\./)).toBeVisible();
  await held.release();
  await expect(group(page).getByText(/^Email is working\./)).toBeVisible();
  await expect(group(page).getByText(/^The last message failed/)).toHaveCount(0);
  await expect(statusOf(page)).toHaveText(accepted(owner.email));

  const unconfirmed = group(page).getByText(/^The last message failed on .*: the service did not confirm it\.$/);
  const keyUnread = group(page).getByText(/^The last message failed on .*: the service key could not be read\.$/);
  const keyFailure = { ...stored, email: { ...stored.email, lastFailure: { at: new Date().toISOString(), failure: { outcome: "not_prepared" } } } };
  held = await holdSettingsReads(page, olderThanTheTest(stored), replies, keyFailure);
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(UNCONFIRMED);
  await held.arrived();
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(`Not sent: ${KEY_LINE}`);
  await expect(keyUnread).toBeVisible();
  await held.release();
  await expect(keyUnread).toBeVisible();
  await expect(unconfirmed).toHaveCount(0);

  held = await holdSettingsReads(page, olderThanTheTest(stored), replies);
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(UNCONFIRMED);
  await held.arrived();
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(`Not sent: ${REFUSALS.email_limit.message}`);
  await held.release();
  await expect(unconfirmed).toBeVisible();
});

test("Session lost while testing: a test refused not_signed_in brings the session-ended dialog; signed in again as the same account, the Email group still reads Not sent and the refusal's message, and nothing reached the stand-in", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await openSettingsThenEndSession(page, playwright, testInfo, "session-lost");

  const before = standIn.messagesTo(person.email).length;
  const refused = page.waitForResponse((response) => isPath(EMAIL_TEST)(response.url()));
  await testButton(page).click();
  const reply = await refused;
  expect(reply.status()).toBe(401);
  expect((await reply.json()).error.code).toBe("not_signed_in");
  await signBackIn(page, person);
  await expect(statusOf(page)).toHaveText(`Not sent: ${REFUSALS.not_signed_in.message}`);
  await expect(testButton(page)).toHaveText(TEST);
  expect(standIn.messagesTo(person.email).length, "nothing sent").toBe(before);
});

test("The page's read older than a later test (pull request 34, round 1): the read after signing in again is still on its way when a test, answered by the test, is accepted; its older state does not replace Email is working", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const replies = await countHandledReplies(page, SETTINGS_READ);
  const person = await openSettingsThenEndSession(page, playwright, testInfo, "older-page-read");
  const stored = await readSettings(origin);
  await testButton(page).click();
  const held = await holdSettingsReads(page, olderThanTheTest(stored), replies);
  await signBackIn(page, person);
  await held.arrived();
  await page.route(isPath(EMAIL_TEST), (route) => route.fulfill(jsonReply(acceptedReply(stored, person.email))));
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(accepted(person.email));
  await expect(group(page).getByText(/^Email is working\./)).toBeVisible();
  await held.release();
  await expect(group(page).getByText(/^Email is working\./)).toBeVisible();
  await expect(group(page).getByText(/^The last message failed/)).toHaveCount(0);
  await expect(statusOf(page)).toHaveText(accepted(person.email));
});

test("The page's read older than a test that says nothing of the group (pull request 34, round 2): the read after signing in again is still on its way when a test is refused for the limit, refused as stale, or gets no answer; the test's line stays, beside the read's newer state; a read of a newer version still replaces the group", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const replies = await countHandledReplies(page, SETTINGS_READ);
  const person = await openSettingsThenEndSession(page, playwright, testInfo, "read-after-refusal");
  const stored = await readSettings(origin);
  const read = olderThanTheTest(stored);
  const unconfirmed = group(page).getByText(/^The last message failed on .*: the service did not confirm it\.$/);
  const refused = (code) => (route) => route.fulfill(jsonReply({ error: { code, message: REFUSALS[code].message } }, REFUSALS[code].status));
  const newer = { ...read, email: { ...read.email, version: stored.email.version + 1 } };
  const cases = [
    { answer: refused("email_limit"), text: `Not sent: ${REFUSALS.email_limit.message}`, body: read },
    { answer: refused("settings_changed"), text: TEST_STALE, body: read, reload: 1 },
    { answer: (route) => route.abort("connectionreset"), text: TEST_NO_ANSWER, body: read },
    { answer: refused("settings_changed"), text: TEST_STALE, body: newer, after: "" },
  ];
  for (const [index, { answer, text, body, after = text, reload = 0 }] of cases.entries()) {
    if (index > 0) {
      // Afresh, with no line and the state as stored, and the session ended again.
      await page.unroute(isPath(SETTINGS_READ));
      await page.goto(`${origin}${SETTINGS_PAGE}`);
      await expect(groupHeading(page)).toBeVisible();
      await expect(unconfirmed).toHaveCount(0);
      await endSessionsOf(origin, person);
    }
    // Refused as not signed in: the session-ended dialog, and the read after it, held.
    await testButton(page).click();
    const held = await holdSettingsReads(page, body, replies);
    await signBackIn(page, person);
    await held.arrived();
    await page.route(isPath(EMAIL_TEST), answer);
    await testButton(page).click();
    await expect(statusOf(page)).toHaveText(text);
    await expect(unconfirmed).toHaveCount(0);
    await held.release();
    await expect(unconfirmed).toBeVisible();
    await expect(statusOf(page)).toHaveText(after);
    await expect(reloadIn(page)).toHaveCount(reload);
    await page.unroute(isPath(EMAIL_TEST));
  }
});

// Story 1.17, spec 8 (criteria 5, 9, 16, 17; D-22): "Forgot password" the whole way, with the stand-in service. Each
// test sends under its own address (`useOwnAddress`), so the 10 requests an hour for an address are never reached;
// together the two tests cause 4 messages (two test messages and two reset messages) of the hour's 100 per project.
const FORGOT_PATH = "/api/v1/password/forgot";
const FORGOT_REPLY = "If that email has an account here, a message with a reset link is on its way. The link works for 1 hour. If nothing arrives in a few minutes, check your spam folder or ask an administrator.";
const NEW_PASSWORD = `pw ${randomBytes(18).toString("base64url")}`;
const forgotButton = (page) => page.getByRole("button", { name: "Forgot password", exact: true });
const sendResetButton = (page) => page.getByRole("button", { name: /^(Send reset link|Sending…)$/ });

/** A standard account made through an invitation from this file's administrator, with two-step verification on. Its password is generated and never printed. */
async function accountWithTwoStep(playwright, origin, testInfo, label) {
  const email = emailFor(label, testInfo);
  const name = nameFor(label, testInfo);
  const password = `pw ${randomBytes(18).toString("base64url")}`;
  const invited = await owner.api.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { accountId: owner.accountId, email, name, role: "standard" } });
  expect(invited.status(), "inviting the account").toBe(200);
  const { link } = await invited.json();
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, { headers: { origin, ...APP }, data: { secret: new URL(link).hash.slice(1), name, password } });
    expect(accept.status(), "accepting the invitation").toBe(200);
    await turnOnTwoStep(person, origin, password);
  } finally {
    await person.dispose();
  }
  return { email, name, password };
}

/** Sends a test message to this file's administrator through the API, so email is working. Asserts it was accepted. */
async function makeWorking(origin) {
  const { email } = await readSettings(origin);
  const reply = await owner.api.post(`${origin}${EMAIL_TEST}`, { headers: { origin, ...APP }, data: { accountId: owner.accountId, version: email.version } });
  expect(reply.status(), "the test message through the API").toBe(200);
  expect((await reply.json()).outcome, "the stand-in accepted the test message").toBe("accepted");
  expect((await readSettings(origin)).email.working, "email is working").toBe(true);
}

/** The reset link in the last message the stand-in received for `recipient`, as a path and fragment on this server; null when there is none. Never printed. */
function resetLinkIn(origin, recipient) {
  const message = standIn.messagesTo(recipient).at(-1);
  const found = typeof message?.body?.text === "string" ? message.body.text.match(/https?:\/\/\S+\/reset#[A-Za-z0-9_-]+/)?.[0] : undefined;
  if (!found) return null;
  const url = new URL(found);
  return `${origin}${url.pathname}${url.hash}`;
}

test("Forgot password to a new password (criteria 5, 9, 17; D-22): the person asks on the sign-in page and reads the one reply; the stand-in's message holds a link to the reset page with the emailed lead; a new password is set; the link then refuses with 'Go to sign in'; signing in with the new password asks for the two-step code", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const account = await accountWithTwoStep(playwright, origin, testInfo, "forgotflow");
  await turnOn(origin, testInfo, { label: "forgotflow" });
  await makeWorking(origin);
  const { installationName } = (await readSettings(origin)).installation;
  await useOwnAddress(page, testInfo);
  const sent = watchRequests(page, FORGOT_PATH);
  await page.goto(`${origin}/`);
  await expect(page.getByRole("heading", { name: `Sign in to ${installationName}` })).toBeVisible();
  await forgotButton(page).click();
  const heading = page.getByRole("heading", { name: "Reset your password", exact: true });
  await expect(heading).toBeFocused();
  await expectAccessible(page);
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await page.getByLabel("Email").fill(account.email);
  await sendResetButton(page).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText(FORGOT_REPLY);
  await expect(page.getByRole("main").getByRole("status")).toBeFocused();
  expect(sent).toHaveLength(1);
  // The message arrives from the job, not with the reply.
  await expect.poll(() => standIn.messagesTo(account.email).length, { message: "the reset message reached the stand-in", timeout: 60_000 }).toBe(1);
  const opened = resetLinkIn(origin, account.email);
  expect(opened !== null, "the message holds a reset link").toBe(true);
  await page.goto(opened);
  await expect(page.getByRole("heading", { name: "Set a new password" })).toBeVisible();
  await expect(page.getByText(`This link sets a new password for the account ${account.email} on ${installationName}.`, { exact: true })).toBeVisible();
  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("New password again", { exact: true }).fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Set password" }).click();
  await expect(page.getByTestId("reset-done")).toBeVisible();
  // The link works once: opened again it refuses, with the text link to the sign-in page.
  await page.goto(opened);
  await expect(page.getByRole("heading", { name: "This reset link no longer works." })).toBeVisible();
  await page.getByRole("link", { name: "Go to sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: `Sign in to ${installationName}` })).toBeVisible();
  await page.getByLabel("Email").fill(account.email);
  await page.getByLabel("Password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Two-step verification" })).toBeVisible();
});

test("An email with no account (criterion 16): the page shows the same text for an email with an account and one without; the stand-in receives a message for the first only", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const known = await accountWithTwoStep(playwright, origin, testInfo, "knownemail");
  const unknown = emailFor("nobodyhere", testInfo);
  await turnOn(origin, testInfo, { label: "unknownemail" });
  await makeWorking(origin);
  const { installationName } = (await readSettings(origin)).installation;
  await useOwnAddress(page, testInfo);
  await page.goto(`${origin}/`);
  await expect(page.getByRole("heading", { name: `Sign in to ${installationName}` })).toBeVisible();
  await forgotButton(page).click();
  const texts = [];
  const statuses = [];
  const bodies = [];
  for (const email of [unknown, known.email]) {
    await page.getByLabel("Email").fill(email);
    const answered = page.waitForResponse((response) => new URL(response.url()).pathname === FORGOT_PATH);
    await sendResetButton(page).click();
    const reply = await answered;
    statuses.push(reply.status());
    bodies.push(await reply.text());
    await expect(page.getByRole("main").getByRole("status")).toHaveText(FORGOT_REPLY);
    await expect(page.getByRole("main").getByRole("status")).toBeFocused();
    texts.push(await page.locator("main").innerText());
    await expect(sendResetButton(page)).toHaveText("Send reset link");
  }
  expect(texts[0] === texts[1], "the page's text is the same for both emails").toBe(true);
  expect(statuses[0] === statuses[1], "the same status for both emails").toBe(true);
  expect(bodies[0] === bodies[1], "the same body text for both emails").toBe(true);
  expect(texts[0].includes(known.email) || texts[0].includes(unknown), "the page repeats no email").toBe(false);
  // The job runs in order: once the known account's message is there, the other was handled too.
  await expect.poll(() => standIn.messagesTo(known.email).length, { message: "the message reached the stand-in", timeout: 60_000 }).toBe(1);
  expect(standIn.messagesTo(unknown).length, "nothing for an email with no account").toBe(0);
  await expectAccessible(page);
});

// Story 1.17, spec 9 (criteria 4, 15, 20; D-10, D-11, D-28; wording.md "Invite panel", "Users", "Activity"):
// "Email it" in Users' invite panel, the Unused links row of an emailed link, and the new Activity entries.
// The six tests cause 11 messages a run for each project: one test message in each of four to make email working,
// then 2 invitation messages ("Email an invitation"), 2 ("Refused, not confirmed"), none ("Answered by the
// test" and the two "Session and role", whose replies the test gives), and 3 ("Unused links and Activity": two reset messages and one
// notice), with 2 "Forgot password" requests under that test's own address. An invitation link is a
// secret (standing rule 14): read from the page into a variable, compared as a boolean, never printed.
const EMAIL_INVITATION = "/api/v1/invitations/email";
const USERS_PAGE = "/administration/users";
const ACTIVITY_PAGE = "/administration/activity";
const EMAIL_IT = "Email it";
const EMAIL_AGAIN = "Email it again";
const SENDING = "Sending…";
const sentTo = (email) => `Sent to ${email}. You can still copy the link.`;
const INVITE_REFUSED = "Not sent: the email service refused the message. Copy the link instead.";
const INVITE_UNCONFIRMED = "Not known whether it was sent: the email service did not confirm it. Copy the link to be sure.";
const INVITE_NO_ANSWER = "Not known whether it was sent: there was no answer. Copy the link to be sure.";
const COPY_RESULT = /^(Copied|Select the link and copy it\.)$/;
const emailButton = (page) => invitePanel(page).getByRole("button", { name: /^(Email it|Email it again|Sending…)$/ });
const copyLinkButton = (page) => invitePanel(page).getByRole("button", { name: "Copy link", exact: true });
const emailStatus = (page) => invitePanel(page).getByTestId("invite-email-status");
const copyStatus = (page) => invitePanel(page).getByTestId("invite-copy-status");
const linkFieldFor = (page, name) => invitePanel(page).getByLabel(`Invitation link for ${name}`);

/** Opens Users as this file's administrator, its requests counted under this test's own address. */
async function openUsersPage(page, testInfo) {
  await useOwnAddress(page, testInfo);
  await page.context().addCookies(owner.cookies);
  await page.goto(`${server(testInfo).origin}${USERS_PAGE}`);
  await expect(page.getByTestId("account-name")).toHaveText(owner.name);
}

/** Invites `invitee` through the panel (open or opened here) and waits for the link; answers the link, never printed. */
async function inviteInPanel(page, invitee) {
  if (!(await invitePanel(page).isVisible())) await openInvitePanel(page);
  await invitePanel(page).getByLabel("Email").fill(invitee.email);
  await invitePanel(page).getByLabel("Name", { exact: true }).fill(invitee.name);
  await invitePanel(page).getByRole("button", { name: "Create invitation" }).click();
  const field = linkFieldFor(page, invitee.name);
  await expect(field).toBeVisible();
  return field.inputValue();
}

/** The invitation link in the last message the stand-in received for `recipient`, or null. Never printed. */
function invitationLinkIn(recipient) {
  const message = standIn.messagesTo(recipient).at(-1);
  return typeof message?.body?.text === "string" ? (message.body.text.match(/https?:\/\/\S+\/invite#[A-Za-z0-9_-]+/)?.[0] ?? null) : null;
}

/** The link shown stays on screen, whole and selectable, and Copy link still answers. Booleans only. */
async function linkStillOffered(page, name, link) {
  const field = linkFieldFor(page, name);
  await expect(field).toBeVisible();
  expect((await field.inputValue()) === link, "the link shown is unchanged").toBe(true);
  await copyLinkButton(page).click();
  await expect(copyStatus(page)).toHaveText(COPY_RESULT);
}

test("Email an invitation (criterion 4): with email working, the panel offers Email it beside Copy link; the message the stand-in receives holds the link shown and opens the invitation; Sent to ‹email›; while sending only the button is held and the link still copies; Email it again sends a second message; axe; shared classes", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await turnOn(origin, testInfo, { label: "invite" });
  await makeWorking(origin);
  const { installationName } = (await readSettings(origin)).installation;
  const invitee = { email: emailFor("emailed", testInfo), name: nameFor("emailed", testInfo) };
  const sends = watchRequests(page, EMAIL_INVITATION);
  await openUsersPage(page, testInfo);
  const link = await inviteInPanel(page, invitee);
  await expect(emailButton(page)).toHaveText(EMAIL_IT);
  await expect(emailStatus(page)).toHaveText("");
  if (testInfo.project.name === "chromium") {
    await expectSharedClasses(page);
    // Beside Copy link, after it in the keyboard order.
    await copyLinkButton(page).focus();
    await page.keyboard.press("Tab");
    await expect(emailButton(page)).toBeFocused();
  }
  await expectAccessible(page, ".invite-panel");

  await emailButton(page).click();
  await expect(emailStatus(page)).toHaveText(sentTo(invitee.email));
  await expect(emailButton(page)).toHaveText(EMAIL_AGAIN);
  expect(sends).toHaveLength(1);
  expect(Object.keys(sends[0]).sort()).toEqual(["accountId", "secret"]);
  expect(sends[0].accountId).toBe(owner.accountId);
  expect(sends[0].secret === new URL(link).hash.slice(1), "the secret sent is the shown link's").toBe(true);
  expect(standIn.messagesTo(invitee.email), "one message at the stand-in").toHaveLength(1);
  const message = standIn.messagesTo(invitee.email)[0];
  expect(message.body.to).toEqual([invitee.email]);
  expect(message.body.subject).toBe(`${owner.name} invited you to ${installationName}`);
  expect(invitationLinkIn(invitee.email) === link, "the message's link is the link shown").toBe(true);
  await linkStillOffered(page, invitee.name, link);
  // The two status lines are apart: a copy leaves the email line as it was.
  await expect(emailStatus(page)).toHaveText(sentTo(invitee.email));
  const copied = await copyStatus(page).textContent();
  await expectAccessible(page, ".invite-panel");

  // Again, held at the stand-in: only the button is held; the link stays and copies; a second press sends nothing.
  standIn.answer(invitee.email, { hold: true });
  try {
    await emailButton(page).click();
    await expect(emailButton(page)).toHaveText(SENDING);
    // An Email it press after a Copy leaves the copy line's result.
    await expect(copyStatus(page)).toHaveText(copied);
    await expect(emailButton(page)).toHaveAttribute("aria-disabled", "true");
    await expect.poll(() => standIn.messagesTo(invitee.email).length, { message: "the second message reached the stand-in" }).toBe(2);
    await emailButton(page).click({ force: true });
    await linkStillOffered(page, invitee.name, link);
    standIn.release(invitee.email);
    await expect(emailStatus(page)).toHaveText(sentTo(invitee.email));
  } finally {
    standIn.answer(invitee.email, {});
    standIn.release(invitee.email);
  }
  await expect(emailButton(page)).toHaveText(EMAIL_AGAIN);
  await expect(emailButton(page)).not.toHaveAttribute("aria-disabled", /.*/);
  expect(sends, "two presses sent, the press while sending none").toHaveLength(2);
  expect(standIn.messagesTo(invitee.email), "two messages").toHaveLength(2);
  expect(invitationLinkIn(invitee.email) === link, "the second message's link is the link shown").toBe(true);

  // The message's link opens the invitation.
  const opened = new URL(invitationLinkIn(invitee.email));
  await page.goto(`${origin}${opened.pathname}${opened.hash}`);
  await expect(page.getByRole("heading", { name: `Join ${installationName}` })).toBeVisible();
});

test("Refused, not confirmed, cancelled meanwhile (criterion 15): the stand-in refuses, then never answers: each line, the button kept, the link still copies; an invitation cancelled from Users meanwhile reads invitation_cancelled's text and sends nothing", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await turnOn(origin, testInfo, { label: "refusedinvite" });
  await makeWorking(origin);
  const invitee = { email: emailFor("refusedinvite", testInfo), name: nameFor("refusedinvite", testInfo) };
  await openUsersPage(page, testInfo);
  const link = await inviteInPanel(page, invitee);
  try {
    standIn.answer(invitee.email, { status: 422, body: JSON.stringify({ name: "validation_error", message: "refused" }) });
    await emailButton(page).click();
    await expect(emailStatus(page)).toHaveText(INVITE_REFUSED);
    await expect(emailButton(page)).toHaveText(EMAIL_IT);
    expect(standIn.messagesTo(invitee.email)).toHaveLength(1);
    await linkStillOffered(page, invitee.name, link);
    await expectAccessible(page, ".invite-panel");

    standIn.answer(invitee.email, { hang: true });
    const started = Date.now();
    await emailButton(page).click();
    await expect(emailButton(page)).toHaveText(SENDING);
    await linkStillOffered(page, invitee.name, link);
    await expect(emailStatus(page)).toHaveText(INVITE_UNCONFIRMED, { timeout: 30_000 });
    expect(Date.now() - started, "the line came after the server's limit").toBeGreaterThanOrEqual(9_000);
    await expect(emailButton(page)).toHaveText(EMAIL_IT);
    expect(standIn.messagesTo(invitee.email)).toHaveLength(2);
  } finally {
    standIn.answer(invitee.email, {});
  }

  // Cancelled from Users (through the route, as another session would) while the panel is open.
  const { invitations } = await (await owner.api.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
  const { linkId } = invitations.find((entry) => entry.email === invitee.email);
  const cancelled = await owner.api.post(`${origin}/api/v1/invitations/cancel`, { headers: { origin, ...APP }, data: { accountId: owner.accountId, linkId } });
  expect(cancelled.status(), "cancelling through the API").toBe(200);
  await emailButton(page).click();
  await expect(emailStatus(page)).toHaveText(REFUSALS.invitation_cancelled.message);
  expect(standIn.messagesTo(invitee.email), "nothing sent for a cancelled invitation").toHaveLength(2);
  await expect(linkFieldFor(page, invitee.name)).toBeVisible();
});

test("Answered by the test (criterion 20): over the limit, either deployment key refusal, email off meanwhile, no answer, internal_error and updating each read their line with the link still offered; account_changed reads Not sent and its text (D-32) and the session is read; a reply after Invite another person or after Close is dropped", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await turnOn(origin, testInfo, { label: "answered" });
  await makeWorking(origin);
  const invitee = { email: emailFor("answered", testInfo), name: nameFor("answered", testInfo) };
  await openUsersPage(page, testInfo);
  const link = await inviteInPanel(page, invitee);
  const refusal = (code) => (route) => route.fulfill(jsonReply({ error: { code, message: REFUSALS[code].message } }, REFUSALS[code].status));
  for (const [answer, expected] of [
    [refusal("email_limit"), `Not sent: ${REFUSALS.email_limit.message} Copy the link instead.`],
    [refusal("deployment_key_missing"), `Not sent: ${KEY_LINE} Copy the link instead.`],
    [refusal("deployment_key_mismatch"), `Not sent: ${KEY_LINE} Copy the link instead.`],
    [refusal("email_off"), `Not sent: ${REFUSALS.email_off.message} Copy the link instead.`],
    [refusal("updating"), `Not sent: ${REFUSALS.updating.message}`],
    [refusal("internal_error"), INVITE_NO_ANSWER],
    [(route) => route.abort("connectionreset"), INVITE_NO_ANSWER],
    [(route) => route.fulfill(jsonReply({ outcome: "unconfirmed", status: null, recipient: null })), INVITE_UNCONFIRMED],
  ]) {
    await page.route(isPath(EMAIL_INVITATION), answer);
    await emailButton(page).click();
    await expect(emailStatus(page)).toHaveText(expected);
    await expect(emailButton(page)).toHaveText(EMAIL_IT);
    await page.unroute(isPath(EMAIL_INVITATION));
    await linkStillOffered(page, invitee.name, link);
  }
  await expectAccessible(page, ".invite-panel");

  // account_changed: "Not sent: ", since nothing was being saved, and the session read.
  const sessionReads = watchRequests(page, "/api/v1/session", "GET");
  await page.route(isPath(EMAIL_INVITATION), refusal("account_changed"));
  await emailButton(page).click();
  await expect(emailStatus(page)).toHaveText(`Not sent: ${REFUSALS.account_changed.message}`);
  await expect.poll(() => sessionReads.length, { message: "the session read" }).toBeGreaterThanOrEqual(1);
  await page.unroute(isPath(EMAIL_INVITATION));

  /** Holds the next "Email it" reply until `release()`, then answers it as accepted; `answered` tells when it went. */
  async function holdNextReply() {
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    const state = { answered: false };
    await page.route(isPath(EMAIL_INVITATION), async (route) => {
      await held;
      await route.fulfill(jsonReply({ outcome: "accepted", status: 200, recipient: invitee.email }));
      state.answered = true;
    });
    return { release, state };
  }

  // After "Invite another person": the form, and no line of the earlier link anywhere.
  const another = await holdNextReply();
  await emailButton(page).click();
  await expect(emailButton(page)).toHaveText(SENDING);
  await invitePanel(page).getByRole("button", { name: "Invite another person" }).click();
  await expect(invitePanel(page).getByLabel("Email")).toBeFocused();
  another.release();
  await expect.poll(() => another.state.answered, { message: "the held reply was answered" }).toBe(true);
  await page.waitForTimeout(300);
  await expect(invitePanel(page).getByText(sentTo(invitee.email))).toHaveCount(0);
  await expect(emailStatus(page)).toHaveCount(0);
  await expect(invitePanel(page).getByLabel("Email")).toHaveValue("");
  await page.unroute(isPath(EMAIL_INVITATION));

  // After Close: no panel, and nothing shown on the page.
  const second = { email: emailFor("answeredclose", testInfo), name: nameFor("answeredclose", testInfo) };
  await inviteInPanel(page, second);
  const closed = await holdNextReply();
  await emailButton(page).click();
  await expect(emailButton(page)).toHaveText(SENDING);
  await invitePanel(page).getByRole("button", { name: "Close" }).click();
  await expect(invitePanel(page)).toHaveCount(0);
  closed.release();
  await expect.poll(() => closed.state.answered, { message: "the held reply was answered" }).toBe(true);
  await page.waitForTimeout(300);
  await expect(page.getByText(/^Sent to /)).toHaveCount(0);
  await expect(invitePanel(page)).toHaveCount(0);
  await page.unroute(isPath(EMAIL_INVITATION));
});

test("Session and role, answered by the test: Email it refused not_signed_in with the session live reads the renewed-meanwhile line, the link still offered; administrator_only reads Not sent: access changed., brings the session read and the panel stays (the role did not drop); not_signed_in with the session ended opens the session-ended dialog over the panel, the link kept. No message is sent", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const RENEWED = "That did not go through because your session was renewed meanwhile. Try again.";
  // Email is off on the server; the panel's settings read is answered as working, so the button shows
  // and every "Email it" reply is the test's: nothing reaches the stand-in.
  await page.route(isPath(SETTINGS_READ), async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    return route.fulfill({ response, json: { ...body, email: { ...body.email, working: true } } });
  });
  const invitee = { email: emailFor("sessionrole", testInfo), name: nameFor("sessionrole", testInfo) };
  await openUsersPage(page, testInfo);
  const link = await inviteInPanel(page, invitee);
  await expect(emailButton(page)).toHaveText(EMAIL_IT);
  const refusal = (code) => (route) => route.fulfill(jsonReply({ error: { code, message: REFUSALS[code].message } }, REFUSALS[code].status));

  // not_signed_in with the session still live: the renewed-meanwhile line, the link still offered.
  await page.route(isPath(EMAIL_INVITATION), refusal("not_signed_in"));
  await emailButton(page).click();
  await expect(emailStatus(page)).toHaveText(RENEWED);
  await expect(emailButton(page)).toHaveText(EMAIL_IT);
  await page.unroute(isPath(EMAIL_INVITATION));
  await linkStillOffered(page, invitee.name, link);

  // administrator_only: the session is read; the role did not really drop, so the panel and link stay.
  const sessionReads = watchRequests(page, "/api/v1/session", "GET");
  await page.route(isPath(EMAIL_INVITATION), refusal("administrator_only"));
  await emailButton(page).click();
  await expect(emailStatus(page)).toHaveText("Not sent: access changed.");
  await expect.poll(() => sessionReads.length, { message: "the session read after administrator_only" }).toBeGreaterThanOrEqual(1);
  await expect(emailButton(page)).toHaveText(EMAIL_IT);
  await page.unroute(isPath(EMAIL_INVITATION));
  await page.waitForLoadState("networkidle");
  await expect(invitePanel(page)).toBeVisible();
  await linkStillOffered(page, invitee.name, link);

  // not_signed_in with the session ended (the session read answered signed out): the session-ended dialog over the panel, the link kept.
  const { installationName } = (await readSettings(origin)).installation;
  await page.route(isPath(EMAIL_INVITATION), refusal("not_signed_in"));
  await page.route(isPath("/api/v1/session"), (route) => (route.request().method() === "GET"
    ? route.fulfill(jsonReply({ signedIn: false, installationName, passwordResetByEmail: false }))
    : route.continue()));
  await emailButton(page).click();
  await expect(page.getByRole("dialog", { name: "Your session has ended" })).toBeVisible();
  // By its id: the dialog may hide the panel from the accessibility tree.
  await expect(page.locator("#invite-link")).toHaveCount(1);
  expect((await page.locator("#invite-link").inputValue()) === link, "the link is kept under the dialog").toBe(true);
  await page.unroute(isPath(EMAIL_INVITATION));
  await page.unroute(isPath("/api/v1/session"));
  await page.unroute(isPath(SETTINGS_READ));
});

test("Session and role, the panel closed before the reply, answered by the test: Email it refused administrator_only, account_changed, not_signed_in or access_changed after Close still brings the session read, and shows nothing. No message is sent", async ({ page }, testInfo) => {
  // Email is off on the server; the panel's settings read is answered as working, as in the test above.
  await page.route(isPath(SETTINGS_READ), async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const body = await response.json();
    return route.fulfill({ response, json: { ...body, email: { ...body.email, working: true } } });
  });
  await openUsersPage(page, testInfo);
  const sessionReads = watchRequests(page, "/api/v1/session", "GET");
  for (const code of ["administrator_only", "account_changed", "not_signed_in", "access_changed"]) {
    await inviteInPanel(page, { email: emailFor(`closed-${code.replaceAll("_", "-")}`, testInfo), name: nameFor(`closed ${code}`, testInfo) });
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route(isPath(EMAIL_INVITATION), async (route) => {
      await held;
      return route.fulfill(jsonReply({ error: { code, message: REFUSALS[code].message } }, REFUSALS[code].status));
    });
    await emailButton(page).click();
    await expect(emailButton(page)).toHaveText(SENDING);
    await invitePanel(page).getByRole("button", { name: "Close" }).click();
    await expect(invitePanel(page)).toHaveCount(0);
    // Not "networkidle", which the held request would keep away until the page gave up on it.
    await page.waitForTimeout(300);
    const before = sessionReads.length;
    release();
    await expect.poll(() => sessionReads.length - before, { message: `${code} after Close brought a session read` }).toBeGreaterThanOrEqual(1);
    await expect(invitePanel(page)).toHaveCount(0);
    await expect(page.getByText(/^Not sent: /)).toHaveCount(0);
    await page.unroute(isPath(EMAIL_INVITATION));
  }
  await page.unroute(isPath(SETTINGS_READ));
});

test("Unused links and Activity: an emailed reset link reads Issued by \"Forgot password\" and Cancel cancels it; Activity shows the new entries' Who, What and Detail: the settings changes, Reset link emailed by the network address with its account and, when it cancelled an administrator's unused link, that it did, Reset notice not sent with its account, and a reset with an emailed link (D-28's page part in users-links.spec.mjs)", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await accountWithTwoStep(playwright, origin, testInfo, "unusedemailed");
  const { sender } = await turnOn(origin, testInfo, { label: "unusedemailed" });
  await makeWorking(origin);
  const address = addressFor(testInfo);
  const addressKey = address.replace(/::1$/, "::/64");
  const forgot = await playwright.request.newContext({ ignoreHTTPSErrors: true, extraHTTPHeaders: { "CF-Connecting-IP": address } });
  /** "Forgot password" for the person, under this test's own address; waits for the message number `count`. */
  async function askForReset(count) {
    const reply = await forgot.post(`${origin}${FORGOT_PATH}`, { headers: { origin, ...APP }, data: { email: person.email } });
    expect(reply.status(), "Forgot password through the API").toBe(200);
    await expect.poll(() => standIn.messagesTo(person.email).length, { message: "the reset message reached the stand-in", timeout: 60_000 }).toBe(count);
  }
  try {
    await askForReset(1);
    const emailed = resetLinkIn(origin, person.email);
    expect(emailed !== null, "the message holds a reset link").toBe(true);

    // Unused links: the emailed link's row, issued by "Forgot password"; Cancel cancels it.
    await openUsersPage(page, testInfo);
    const links = page.getByRole("region", { name: "Unused links", exact: true });
    const row = links.locator("tbody tr").filter({ hasText: `(${person.email})` });
    await expect(row).toHaveCount(1);
    await expect(row.locator("th")).toHaveText("Password reset");
    await expect(row.locator("td").nth(1)).toHaveText("Forgot password");
    if (testInfo.project.name === "chromium") await expectSharedClasses(page);
    await links.getByRole("button", { name: `Cancel the password reset for ${person.name}`, exact: true }).click();
    await expect(links.locator(".users-links-status")).toHaveText("Cancelled. The link no longer works.");
    await expect(row).toHaveCount(0);
    const read = await forgot.post(`${origin}/api/v1/reset-links/read`, { headers: { origin, ...APP }, data: { secret: new URL(emailed).hash.slice(1) } });
    expect((await read.json())?.error?.code, "the emailed link refuses once cancelled").toBe("reset_link_cancelled");

    // An administrator's issue whose notice the stand-in refuses: one Reset notice not sent.
    standIn.answer(person.email, { status: 422, body: JSON.stringify({ name: "validation_error", message: "refused" }) });
    const { accounts } = await (await owner.api.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
    const { id } = accounts.find((account) => account.email === person.email);
    const issued = await owner.api.post(`${origin}/api/v1/accounts/reset-link`, { headers: { origin, ...APP }, data: { accountId: owner.accountId, userId: id } });
    expect(issued.status(), "issuing a reset link through the API").toBe(200);
    await expect.poll(() => standIn.messagesTo(person.email).length, { message: "the notice reached the stand-in", timeout: 60_000 }).toBe(2);
    standIn.answer(person.email, {});

    // A second emailed link, used: a password reset with an emailed link.
    await askForReset(3);
    const second = resetLinkIn(origin, person.email);
    expect(second !== null, "the second message holds a reset link").toBe(true);
    const used = await forgot.post(`${origin}/api/v1/reset-links/use`, { headers: { origin, ...APP }, data: { secret: new URL(second).hash.slice(1), password: NEW_PASSWORD } });
    expect(used.status(), "using the emailed link through the API").toBe(200);
  } finally {
    standIn.answer(person.email, {});
    await forgot.dispose();
  }

  // Activity: each new entry's Who, What and Detail.
  await page.goto(`${origin}${ACTIVITY_PAGE}`);
  const table = page.getByRole("table", { name: "Activity on this installation, newest first" });
  await expect(table.locator("tbody tr").first()).toBeVisible();
  const entries = await table.locator("tbody tr").evaluateAll((rows) => rows.map((row) => {
    const cells = row.querySelectorAll("td");
    return {
      who: cells[1]?.textContent.trim() ?? "",
      what: cells[2]?.querySelector(".activity-what")?.textContent.trim() ?? "",
      detail: cells[3]?.textContent.trim() ?? "",
    };
  }));
  const has = (who, what, detail) => entries.some((entry) => entry.who === who && entry.what === what && (detail instanceof RegExp ? detail.test(entry.detail) : entry.detail === detail));
  expect(has(owner.name, "Setting changed", "Email service: from Off to Resend."), "Setting changed: the service").toBe(true);
  expect(has(owner.name, "Setting changed", `Sender address: from None to ${sender}.`), "Setting changed: the sender").toBe(true);
  expect(has(owner.name, "Secret setting changed", "Email service key saved."), "Secret setting changed").toBe(true);
  // Newest first: the second message cancelled the administrator's unused link, the first had none to cancel (D-33).
  const theirs = `Account: ${person.name} (${person.email}).`;
  const emailedLines = entries.filter((entry) => entry.who === addressKey && entry.what === "Reset link emailed" && entry.detail.startsWith(theirs)).map((entry) => entry.detail.slice(theirs.length));
  expect(emailedLines, "Reset link emailed, by this test's network address, naming the account").toEqual([
    expect.stringMatching(/^ ?Asked for on the sign-in page\. ?Expires [^.]+\. ?The earlier unused reset link was cancelled\.$/),
    expect.stringMatching(/^ ?Asked for on the sign-in page\. ?Expires [^.]+\.$/),
  ]);
  expect(has(owner.name, "Reset notice not sent", `${theirs} The email telling the account's owner that an administrator issued a reset link was not sent or not confirmed.`), "Reset notice not sent").toBe(true);
  expect(has("Holder of a reset link", "Password reset with a reset link", new RegExp(`^Account: ${escaped(person.name)} \\(${escaped(person.email)}\\)\\. ?Used an emailed reset link\\. ?Every session ended\\.`)), "Password reset with an emailed link").toBe(true);
  await expectAccessible(page);
});
