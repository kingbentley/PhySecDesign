import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { REFUSALS } from "../shared/refusal.ts";
import { DATE_TIME, escaped, expectSecretField, group, groupHeading, holdsKeyPart, isPath, jsonReply, line, masksText, offDialog, pageAndStorage, reloadIn, saveButton, senderField, serviceField, settingsHeading, statusOf, testButton } from "./email-helpers.mjs";
import { invitePanel, openInvitePanel } from "./invite-helpers.mjs";
import { startMailServer, textOf } from "./mail-server.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, secondServerAdministrator, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { useOwnAddress } from "./test-addresses.mjs";
import { emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";

// Settings' Email group with an SMTP server (story 1.18, spec 6; D-4, D-7, D-8, D-9, D-14, D-15; criteria 1, 6
// and 10), against the real built Worker on each project's second sign-in server, as email.spec.mjs. The two
// files turn email on at the same server but never at once, since a project's files run one after another, and
// follow the same rule: an administrator of their own, email off after every test and at the end, and a number
// of their own in test-addresses.mjs.
//
// Every message goes to the throwaway mail server on this machine (mail-server.mjs), whose certificates' authority
// the served runtime trusts. A refusal, a failure or a host the real ones cannot be brought to give is answered
// by `page.route`. Every user name and password is made up at run time and never printed: a check on one compares
// booleans.

test.describe.configure({ mode: "serial", timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const SETTINGS_PAGE = "/administration/settings";
const SETTINGS_READ = "/api/v1/settings";
const EMAIL_SAVE = "/api/v1/settings/email";
const EMAIL_TEST = "/api/v1/settings/email/test";
const SETTING_NAME = "Email (Settings, Email)";

// Story 1.18's wording.md, "Settings, Email group". Every line of a failure is in tests/settings-client.test.mjs too.
const OFF = "Email is off.";
const NOT_IN_USE = "Email is not in use yet. Send a test message to start using it.";
const STOPPED = "Email has stopped: the mail server refused the sign-in. Send a test message to start using it again.";
const UNKNOWN = "Email is off. It was set up with a service this version does not know. Choose a service, or save Off to remove it.";
const HOST_HINT = "The server's name as its certificate gives it, such as mail.example.com.";
const HOST_BOUNDS = "Enter the mail server's name or address, with no port or path.";
const PORT_BOUNDS = "Enter a port from 1 to 65535.";
const USER_BOUNDS = "Enter the user name for the mail server, of at most 256 characters.";
const PASSWORD_HINT = "It is stored encrypted and never shown again.";
const KEEP_HINT = "Leave this empty to keep the saved password.";
const PASSWORD_BOUNDS = "Enter a password of 8 to 256 characters.";
const PASSWORD_IS_USER = "The password cannot be the same as the user name.";
const PASSWORD_NEEDED = "Enter the password for this server and user name.";
const PASSWORD_LINE = "this installation's deployment key is missing or does not match, so the password cannot be protected or read. Ask the person who deployed it.";
const SENDER_HINT = "The address messages come from. Your mail server must allow this user to send from it.";
const SENDER_BOUNDS = "Enter the email address messages come from.";
const NOTICE = "Whoever runs this mail server can read the messages it carries, reset links included. Use one your organisation trusts.";
const SELFHOST_NOTE = "A mail server on a private network, or with a certificate from your organisation's own authority, needs a deployment setting. It cannot be turned on here. Ask the person who runs this server.";
const CLOUDFLARE_NOTE = "This installation runs on Cloudflare, so it cannot reach a mail server on a private network or use port 25.";
const OFF_TEXT = 'The mail server\'s details, the password and the sender address will be deleted, and "Forgot password" will tell people to ask an administrator. You can set up email again later.';
const STALE = "Not saved: these settings were changed by someone else since you opened them.";
const NO_ANSWER = "Not known whether this was saved: there was no answer. Reload to check before saving again.";
const TEST_STALE = "Not sent: these settings were changed by someone else since you opened them.";
const TEST_NO_ANSWER = "Not known whether the message was sent: there was no answer. Check the mailbox before trying again.";
const NOT_REACHED = "Not sent: the mail server could not be reached. Check its name and port.";
const SECURE_FAILED = "Not sent: the secure connection to the mail server failed.";
const accepted = (email) => `The mail server accepted a test message to ${email}. Check that it arrived.`;

const serverField = (page) => group(page).getByLabel("Mail server", { exact: true });
const encryptionField = (page) => group(page).getByLabel("Encryption", { exact: true });
const portField = (page) => group(page).getByLabel("Port", { exact: true });
const userField = (page) => group(page).getByLabel("User name", { exact: true });
const passwordField = (page) => group(page).getByLabel("Password", { exact: true });
const keyField = (page) => group(page).getByLabel("Service key", { exact: true });
const passwordState = (page) => group(page).getByText(new RegExp(`^A password is saved, saved by ${escaped(owner.name)} on ${DATE_TIME}\\.$`));
const lastFailure = (page, reason) => group(page).getByText(new RegExp(`^The last message failed on ${DATE_TIME}: ${escaped(reason)}$`));

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "smtp");
const nameFor = (label, testInfo) => `Smtp ${label} ${testInfo.project.name} ${testInfo.repeatEachIndex}`;

/** This file's administrator: its request context (kept open), account id, email, name and the session's cookies. */
let owner = null;
/** This project's mail server. */
let mail = null;

/** The settings as the read answers them to this file's administrator. */
async function readSettings(origin) {
  const reply = await owner.api.get(`${origin}${SETTINGS_READ}`, { headers: APP });
  expect(reply.status(), "the settings read").toBe(200);
  return reply.json();
}

/** Posts to one of the group's two routes as this file's administrator, at the group's version as stored. */
async function postEmail(origin, path, values = {}) {
  const { email } = await readSettings(origin);
  const reply = await owner.api.post(`${origin}${path}`, { headers: { origin, ...APP }, data: { accountId: owner.accountId, version: email.version, ...values } });
  expect(reply.status(), `${path} through the API`).toBe(200);
  return reply.json();
}

/** Puts email off if it is on, and asserts it is off. A failure names the setting. */
async function restoreOff(origin) {
  if (owner === null) return;
  try {
    if ((await readSettings(origin)).email.service !== "off") await postEmail(origin, EMAIL_SAVE, { service: "off" });
    const { email } = await readSettings(origin);
    if (email.service !== "off" || email.smtp !== null || email.password !== null || email.sender !== null) throw new Error("it is still on");
  } catch (cause) {
    throw new Error(`${SETTING_NAME} could not be put off and may still be on: the files that follow on this server are at risk.`, { cause });
  }
}

/**
 * A password made up for this run, never printed: three random characters then a "~", over and over, so that
 * every part of 5 characters holds a "~" and cannot match an id or a file's name by chance.
 */
function madeUpPassword() {
  return randomBytes(30).toString("base64url").replace(/(.{3})/g, "$1~");
}
const madeUpUser = () => `mailer-${randomBytes(9).toString("hex")}`;

/** Opens Settings as this file's administrator, its requests counted under this test's own address, and waits for the Email group. */
async function openSettings(page, testInfo) {
  await useOwnAddress(page, testInfo);
  await page.context().addCookies(owner.cookies);
  await page.goto(`${server(testInfo).origin}${SETTINGS_PAGE}`);
  await expect(settingsHeading(page)).toBeVisible();
  await expect(groupHeading(page)).toBeVisible();
}

/** Fills in the mail server's fields on the page. */
async function fillMailServer(page, { port, user, password, sender, encryption = "tls" }) {
  await serverField(page).fill("localhost");
  await encryptionField(page).selectOption(encryption);
  await portField(page).fill(String(port));
  await userField(page).fill(user);
  await passwordField(page).fill(password);
  await senderField(page).fill(sender);
}

/**
 * Every POST the page sends to `path` from now on, its body as JSON without the user name and the password: in
 * place of each is whether it was the one expected, so that no check on what is kept can print one.
 */
function watchPosts(page, path, expected = {}) {
  const seen = [];
  page.on("request", (request) => {
    if (request.method() !== "POST" || !isPath(path)(request.url())) return;
    const body = request.postDataJSON();
    for (const name of ["user", "password"]) if (name in body) body[name] = body[name] === expected[name];
    seen.push(body);
  });
  return seen;
}

/** The path of every request the page sends from now on that holds a part of `password`, in its address, headers or body. */
function watchPassword(page, password) {
  const paths = [];
  page.on("request", (request) => {
    const all = [request.url(), JSON.stringify(request.headers()), request.postData() ?? ""].join("\n");
    if (holdsKeyPart(all, password)) paths.push(new URL(request.url()).pathname);
  });
  return paths;
}

/** The field shows `sentence`, is marked invalid and is described by it. */
async function showsError(page, field, sentence) {
  await expect(line(page, sentence)).toBeVisible();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  expect((await field.getAttribute("aria-describedby")).split(" ")).toContain(await line(page, sentence).getAttribute("id"));
}

/** Waits until the field holds a made-up `value`, or the status line reads `text` with one in it. Booleans, so that a failure prints none. */
const holds = (field, value) => expect.poll(async () => (await field.inputValue()) === value, { message: "the field holds the value expected" }).toBe(true);
const statusReads = (page, text) => expect.poll(async () => (await statusOf(page).textContent()) === text, { message: "the status line reads as expected" }).toBe(true);
/** Whether a secret's field is empty: a boolean, so that a failure prints nothing of it. */
const isEmpty = async (field) => (await field.inputValue()) === "";

/** Saves the mail server through the API, with a made-up user name and password; answers what was saved. */
async function turnOn(origin, testInfo, { port = mail.tls, encryption = "tls", label = "on" } = {}) {
  const details = { sender: `sender.${label}.${testInfo.project.name}@harbourside.example`, port, encryption, user: madeUpUser(), password: madeUpPassword() };
  await postEmail(origin, EMAIL_SAVE, { service: "smtp", host: "localhost", ...details });
  return details;
}

test.beforeAll(async ({ playwright }, testInfo) => {
  const { origin, code } = server(testInfo);
  const request = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await setUpSecondServer(request, { origin, code });
    await signInThroughApi({ request }, origin, SECOND);
    const early = await (await request.get(`${origin}${SETTINGS_READ}`, { headers: APP })).json().catch(() => null);
    if (early?.email?.service !== "off") throw new Error(`${SETTING_NAME} is not off at the start of this file.`);
  } finally {
    await request.dispose();
  }
  const person = { email: emailFor("owner", testInfo), name: nameFor("owner", testInfo), password: `pw ${randomBytes(18).toString("base64url")}` };
  await secondServerAdministrator(playwright, origin, person);
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: api }, origin, person);
    const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { cookies } = await api.storageState();
    owner = { api, accountId, cookies, email: person.email, name: person.name };
  } catch (error) {
    await api.dispose();
    throw error;
  }
  mail = await startMailServer();
});

// Whatever a test did, email is put back off through the administrator's session.
test.afterEach(async ({}, testInfo) => {
  await restoreOff(server(testInfo).origin);
});

// The guard at the end, as a hook: it runs after a failed test too.
test.afterAll(async ({}, testInfo) => {
  try {
    await restoreOff(server(testInfo).origin);
  } finally {
    await owner?.api.dispose();
    owner = null;
    await mail?.close();
    mail = null;
  }
});

test("The served runtime trusts this run's authority (D-17): a test message arrives, signed in, with both forms of encryption; a certificate for another name is refused before the sign-in", async ({}, testInfo) => {
  const { origin } = server(testInfo);
  for (const encryption of ["tls", "starttls"]) {
    const saved = await turnOn(origin, testInfo, { port: mail[encryption], encryption });
    const before = (await mail.messagesTo(owner.email)).length;
    expect((await postEmail(origin, EMAIL_TEST)).outcome, encryption).toBe("accepted");
    const messages = await mail.messagesTo(owner.email);
    expect(messages.length - before, `${encryption}: one message`).toBe(1);
    const { encrypted, signIn } = messages.at(-1);
    expect(encrypted && signIn.user === saved.user && signIn.password === saved.password, `${encryption}: encrypted, and signed in with the saved details`).toBe(true);
    expect(textOf(messages.at(-1)).length).toBeGreaterThan(0);

    const other = await mail.listen(encryption, {}, "other");
    await turnOn(origin, testInfo, { port: other, encryption });
    expect((await postEmail(origin, EMAIL_TEST)).outcome, `${encryption}: a certificate for another name`).toBe("secure_failed");
    expect((await mail.sessionsOf(other)).map(({ secure }) => secure === ""), `${encryption}: nothing was said over it`).toEqual([true]);
  }
});

test("Set up an SMTP server and test it (criterion 1), with both forms: the fields in their order, starting with From the start and 465; saved with the change sentences, the password in the one save alone and nowhere after; the note; the test accepted; Email is working", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openSettings(page, testInfo);
  await expect(line(page, OFF)).toBeVisible();
  await serviceField(page).selectOption({ label: "SMTP server" });
  await expect(encryptionField(page)).toHaveValue("tls");
  await expect(encryptionField(page).locator("option")).toHaveText(["From the start (usually port 465)", "STARTTLS (usually port 587)"]);
  await expect(portField(page)).toHaveValue("465");
  await expect(portField(page)).toHaveAttribute("type", "text");
  await expect(portField(page)).toHaveAttribute("inputmode", "numeric");
  await expect(userField(page)).toHaveAttribute("autocomplete", "off");
  await expectSecretField(page, passwordField(page));
  // `wrangler dev` runs the build's Cloudflare configuration.
  await expect(serverField(page)).toHaveAccessibleDescription(`${HOST_HINT} ${CLOUDFLARE_NOTE}`);
  await expect(passwordField(page)).toHaveAccessibleDescription(`${PASSWORD_HINT} ${NOTICE}`);
  await expect(senderField(page)).toHaveAccessibleDescription(SENDER_HINT);
  await expect(keyField(page)).toHaveCount(0);
  await expect(testButton(page)).toHaveCount(0);
  expect(await group(page).locator("label").allTextContents()).toEqual(["Email service", "Mail server", "Encryption", "Port", "User name", "Password", "Sender address"]);
  if (testInfo.project.name === "chromium") {
    await serviceField(page).focus();
    for (const field of [serverField, encryptionField, portField, userField, passwordField, senderField, saveButton]) {
      await page.keyboard.press("Tab");
      await expect(field(page)).toBeFocused();
    }
  }

  // The port follows the form of encryption only when it is empty or the other form's usual one.
  for (const [before, form, after] of [["465", "starttls", "587"], [" 587 ", "tls", "465"], ["", "starttls", "587"], ["2525", "tls", "2525"], ["587", "starttls", "587"], ["465", "tls", "465"]]) {
    await portField(page).fill(before);
    await encryptionField(page).selectOption(form);
    await expect(portField(page)).toHaveValue(after);
  }

  let version = null;
  let earlier = null;
  for (const [encryption, words] of [["tls", "From the start"], ["starttls", "STARTTLS"]]) {
    const details = { encryption, port: mail[encryption], user: madeUpUser(), password: madeUpPassword(), sender: `sender.setup.${testInfo.project.name}@harbourside.example` };
    const saves = watchPosts(page, EMAIL_SAVE, details);
    const carriers = watchPassword(page, details.password);
    await fillMailServer(page, details);
    await saveButton(page).click();
    const named = `localhost, port ${details.port}`;
    await statusReads(page, earlier === null
      ? `Saved. Email service changed from Off to SMTP server. Sender address changed from None to ${details.sender}. Mail server changed from None to ${named}. Encryption changed from None to ${words}. User name changed from None to ${details.user}. Password saved.`
      : `Saved. Mail server changed from localhost, port ${earlier.port} to ${named}. Encryption changed from From the start to ${words}. User name changed from ${earlier.user} to ${details.user}. Password replaced.`);
    expect(saves).toEqual([{ accountId: owner.accountId, version: expect.any(Number), service: "smtp", host: "localhost", port: details.port, encryption, user: true, password: true, sender: details.sender }]);
    if (version !== null) expect(saves[0].version).toBe(version + 1);
    ({ version } = saves[0]);
    expect(await isEmpty(passwordField(page)), "the password's field is empty").toBe(true);
    await expect(passwordState(page)).toBeVisible();
    await expect(passwordField(page)).toHaveAccessibleDescription(`${PASSWORD_HINT} ${KEEP_HINT} ${NOTICE}`);
    await expect(line(page, NOT_IN_USE)).toBeVisible();

    await testButton(page).click();
    await expect(statusOf(page)).toHaveText(accepted(owner.email));
    await expect(group(page).getByText(new RegExp(`^Email is working\\. The mail server last accepted a message on ${DATE_TIME}\\.$`))).toBeVisible();
    const message = (await mail.messagesTo(owner.email)).at(-1);
    expect(message.port === details.port && message.encrypted && message.signIn.user === details.user && message.signIn.password === details.password, "encrypted, and signed in with the details entered").toBe(true);
    expect(message.from).toBe(`MAIL FROM:<${details.sender}>`);
    await expectAccessible(page, ".settings");

    expect(holdsKeyPart(await pageAndStorage(page), details.password), "the page or its storage holds a part of the password").toBe(false);
    await page.reload();
    await expect(passwordState(page)).toBeVisible();
    expect(await isEmpty(passwordField(page)), "after a reload the password's field is empty").toBe(true);
    await holds(userField(page), details.user);
    await expect(encryptionField(page)).toHaveValue(encryption);
    await expect(portField(page)).toHaveValue(String(details.port));
    expect(holdsKeyPart(await pageAndStorage(page), details.password), "after a reload the page or its storage holds a part of the password").toBe(false);
    expect(carriers, "the requests that held a part of the password").toEqual([EMAIL_SAVE]);
    expect(JSON.stringify(await readSettings(origin)).includes(details.password), "the settings read holds the password").toBe(false);
    earlier = details;
  }
});

test("Each failure's line, from the mail server: a wrong password reads its line with the server's words as text, and email has stopped; with nothing listening it could not be reached; the last failure says each too", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const words = "5.7.8 Not <b>accepted</b> <img src=x>";
  const port = await mail.listen("tls");
  await turnOn(origin, testInfo, { port, label: "failures" });
  await openSettings(page, testInfo);
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(accepted(owner.email));
  // The password was changed at the mail server since.
  await mail.setRules(port, { auth: { reply: `535 ${words}\r\n` } });
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(`Not sent: the mail server refused the user name or password (535). The server said: ${words}`);
  await expect(statusOf(page).locator("b, img")).toHaveCount(0);
  await expect(line(page, STOPPED)).toBeVisible();
  await expect(lastFailure(page, "the mail server refused the user name or password (535).")).toBeVisible();
  await expectAccessible(page, ".settings");
  await mail.setRules(port, {});
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(accepted(owner.email));
  await expect(line(page, STOPPED)).toHaveCount(0);
  await expect(group(page).getByText(/^The last message failed/)).toHaveCount(0);

  await turnOn(origin, testInfo, { port: 1, label: "nothing" });
  await page.reload();
  await expect(portField(page)).toHaveValue("1");
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(NOT_REACHED, { timeout: 30_000 });
  await expect(lastFailure(page, "the mail server could not be reached.")).toBeVisible();
  await expect(line(page, NOT_IN_USE)).toBeVisible();
});

/** Every other outcome of a test message, with its line and the last failure's reason (wording.md). `failure` is how it is stored, where that differs. */
const ANSWERED = [
  { result: { outcome: "refused", status: 550, step: "recipient", words: "no such person" }, failure: { outcome: "refused", status: 550 }, text: "Not sent: the mail server refused the message (550). The server said: no such person", reason: "the mail server refused it (550)." },
  { result: { outcome: "refused", status: 554, step: "greeting" }, failure: { outcome: "refused", status: 554 }, text: "Not sent: the mail server refused the message (554).", reason: "the mail server refused it (554)." },
  // A sign-in refused with another number than 535 (the product owner, 2026-12-19): its own line, never a word of a wrong user name or password.
  { result: { outcome: "refused", status: 454, step: "sign_in", words: "try again later" }, failure: { outcome: "refused", status: 454, signIn: true }, text: "Not sent: the mail server refused the sign-in (454). The server said: try again later", reason: "the mail server refused the sign-in (454)." },
  { result: { outcome: "sign_in_not_offered" }, text: "Not sent: the mail server does not accept a user name and password.", reason: "the mail server does not accept a user name and password." },
  { result: { outcome: "no_secure" }, text: "Not sent: the mail server does not offer a secure connection.", reason: "the mail server does not offer a secure connection." },
  { result: { outcome: "not_smtp" }, text: "Not sent: the server did not answer as a mail server.", reason: "the server did not answer as a mail server." },
  { result: { outcome: "connection_lost" }, text: "Not sent: the mail server closed the connection before it took the message.", reason: "the mail server closed the connection before it took the message." },
  {
    result: { outcome: "connection_lost", step: "secure" },
    text: "Not sent: the mail server's connection closed while the secure connection was being set up. Check that the server's name matches its certificate.",
    reason: "the mail server's connection closed while the secure connection was being set up. Check that the server's name matches its certificate.",
  },
  { result: { outcome: "timed_out", step: "connect" }, text: "Not sent: the mail server could not be reached within 10 seconds.", reason: "the mail server did not reply in time." },
  { result: { outcome: "timed_out", step: "secure" }, text: "Not sent: the secure connection to the mail server was not ready within 10 seconds.", reason: "the mail server did not reply in time." },
  { result: { outcome: "timed_out", step: "reply" }, text: "Not sent: the mail server did not reply within 30 seconds.", reason: "the mail server did not reply in time." },
  { result: { outcome: "timed_out", step: "whole" }, text: "Not sent: the mail server took longer than 50 seconds.", reason: "the mail server did not reply in time." },
  { result: { outcome: "unconfirmed" }, text: "Not known whether the message was sent: the mail server did not confirm it.", reason: "the mail server did not confirm it." },
];

test("The note for each host (criteria 6 and 10), and each failure's line, answered by the test: self-hosted, on Cloudflare with no word of a deployment setting, and both notes when the host is not known", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await turnOn(origin, testInfo, { label: "answered" });
  const stored = await readSettings(origin);
  let given = null;
  await page.route(isPath(SETTINGS_READ), (route) => route.fulfill(jsonReply(given)));
  for (const { kind, notes, notReached, secureFailed } of [
    { kind: { host: "selfhost" }, notes: [SELFHOST_NOTE], notReached: `${NOT_REACHED} If it is on a private network, it needs a deployment setting.`, secureFailed: `${SECURE_FAILED} Look for the reason in the server log.` },
    { kind: { host: "cloudflare" }, notes: [CLOUDFLARE_NOTE], notReached: NOT_REACHED, secureFailed: SECURE_FAILED },
    { kind: { host: null }, notes: [SELFHOST_NOTE, CLOUDFLARE_NOTE], notReached: NOT_REACHED, secureFailed: `${SECURE_FAILED} Look for the reason in the server log.` },
  ]) {
    given = { ...stored, ...kind };
    await openSettings(page, testInfo);
    await expect(serverField(page)).toHaveAccessibleDescription([HOST_HINT, ...notes].join(" "));
    for (const { result, failure = result, text, reason } of [
      ...ANSWERED,
      { result: { outcome: "not_reached" }, text: notReached, reason: "the mail server could not be reached." },
      { result: { outcome: "secure_failed" }, text: secureFailed, reason: "the secure connection to the mail server failed." },
    ]) {
      const email = { ...stored.email, lastFailure: { at: new Date().toISOString(), failure } };
      await page.route(isPath(EMAIL_TEST), (route) => route.fulfill(jsonReply({ status: null, step: null, words: null, recipient: owner.email, ...result, email })));
      await testButton(page).click();
      await expect(statusOf(page)).toHaveText(text);
      await expect(lastFailure(page, reason)).toBeVisible();
      await expect(line(page, NOT_IN_USE)).toBeVisible();
      if (kind.host === "cloudflare") expect(/deployment setting|server log/.test(await group(page).innerText()), "a word of a deployment setting or a server log on Cloudflare").toBe(false);
      await page.unroute(isPath(EMAIL_TEST));
    }
    await expectAccessible(page, ".settings");
  }
});

test("Another host with a saved password (D-8): another server, port or user name asks for the password and sends nothing; as saved again it may be kept, and the sender and the encryption change without it", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const saved = await turnOn(origin, testInfo, { label: "kept" });
  await openSettings(page, testInfo);
  const saves = watchPosts(page, EMAIL_SAVE);
  await expect(line(page, KEEP_HINT)).toBeVisible();
  for (const [field, other, same] of [
    [serverField, "mail.invalid", " LocalHost "],
    [portField, "2525", ` ${saved.port} `],
    [userField, madeUpUser(), ` ${saved.user} `],
  ]) {
    await field(page).fill(other);
    await expect(line(page, KEEP_HINT)).toHaveCount(0);
    // It still says that one is saved, also while another server is typed.
    await expect(passwordState(page)).toBeVisible();
    await saveButton(page).click();
    await showsError(page, passwordField(page), PASSWORD_NEEDED);
    await expect(passwordField(page)).toBeFocused();
    await field(page).fill(same);
    await expect(line(page, KEEP_HINT)).toBeVisible();
    await expect(line(page, PASSWORD_NEEDED)).toHaveCount(0);
  }
  expect(saves, "nothing sent").toEqual([]);

  const sender = `changed.${saved.sender}`;
  await senderField(page).fill(sender);
  await encryptionField(page).selectOption("starttls");
  await saveButton(page).click();
  await expect(statusOf(page)).toHaveText(`Saved. Sender address changed from ${saved.sender} to ${sender}. Encryption changed from From the start to STARTTLS.`);
  expect(saves).toHaveLength(1);
  expect("password" in saves[0], "a password was sent").toBe(false);
  await expect(serverField(page)).toHaveValue("localhost");
  await expect(passwordState(page)).toBeVisible();
});

test("Another encryption on the usual port (D-8): choosing STARTTLS moves port 465 to 587 and asks for the password; choosing From the start again brings 465 and the saved password back; on port 465 typed back, STARTTLS is saved without the password", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  // Saved through the API, which connects to nothing; no test message is sent, since nothing may connect to port 465.
  const saved = await turnOn(origin, testInfo, { port: 465, encryption: "tls", label: "usual" });
  await openSettings(page, testInfo);
  const saves = watchPosts(page, EMAIL_SAVE);
  await expect(portField(page)).toHaveValue("465");
  await expect(line(page, KEEP_HINT)).toBeVisible();

  await encryptionField(page).selectOption("starttls");
  await expect(portField(page)).toHaveValue("587");
  await expect(line(page, KEEP_HINT)).toHaveCount(0);
  await saveButton(page).click();
  await showsError(page, passwordField(page), PASSWORD_NEEDED);
  expect(saves, "nothing sent").toEqual([]);

  await encryptionField(page).selectOption("tls");
  await expect(portField(page)).toHaveValue("465");
  await expect(line(page, KEEP_HINT)).toBeVisible();
  await expect(line(page, PASSWORD_NEEDED)).toHaveCount(0);

  await encryptionField(page).selectOption("starttls");
  await portField(page).fill(String(saved.port));
  await expect(line(page, KEEP_HINT)).toBeVisible();
  expect(saves, "nothing sent").toEqual([]);
  await saveButton(page).click();
  await expect(statusOf(page)).toHaveText("Saved. Encryption changed from From the start to STARTTLS.");
  expect(saves).toHaveLength(1);
  expect("password" in saves[0], "a password was sent").toBe(false);
  await expect(passwordState(page)).toBeVisible();
});

test("Fields out of bounds: each shows its line, focus goes to the first and nothing is sent; a password that is the user name, too short or missing has its own line; a refusal by the server names the same lines", async ({ page }, testInfo) => {
  await openSettings(page, testInfo);
  const saves = watchPosts(page, EMAIL_SAVE);
  await serviceField(page).selectOption("smtp");
  await serverField(page).fill("https://mail.invalid/");
  await portField(page).fill("70000");
  await passwordField(page).fill("short");
  await senderField(page).fill("not an address");
  await saveButton(page).click();
  for (const [field, sentence] of [[serverField, HOST_BOUNDS], [portField, PORT_BOUNDS], [userField, USER_BOUNDS], [passwordField, PASSWORD_BOUNDS], [senderField, SENDER_BOUNDS]]) await showsError(page, field(page), sentence);
  await expect(serverField(page)).toBeFocused();
  await expectAccessible(page, ".settings");
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), "no sideways scroll").toBeLessThanOrEqual(0);
  // For the hand-over, in Playwright's output folder.
  await group(page).screenshot({ path: testInfo.outputPath("email-group-errors.png") });

  await serverField(page).fill("localhost");
  await senderField(page).fill(`sender.bounds.${testInfo.project.name}@harbourside.example`);
  for (const port of ["", "0", "4 65", "465.0", "1e3", "-1", "port"]) {
    await portField(page).fill(port);
    await expect(line(page, PORT_BOUNDS)).toHaveCount(0);
    await saveButton(page).click();
    await showsError(page, portField(page), PORT_BOUNDS);
    await expect(portField(page)).toBeFocused();
  }
  // Changing the encryption gives an empty port the form's usual one, and takes the line away.
  await portField(page).fill("");
  await saveButton(page).click();
  await expect(line(page, PORT_BOUNDS)).toBeVisible();
  await encryptionField(page).selectOption("starttls");
  await expect(portField(page)).toHaveValue("587");
  await expect(line(page, PORT_BOUNDS)).toHaveCount(0);

  // The user name itself, also one too short for a password.
  for (const user of [madeUpUser(), "ann"]) {
    await userField(page).fill(user);
    await passwordField(page).fill(` ${user} `);
    await saveButton(page).click();
    await showsError(page, passwordField(page), PASSWORD_IS_USER);
    await expect(passwordField(page)).toBeFocused();
  }
  // The encryption alone says nothing about it: the line stays, unless the port changes with it.
  await portField(page).fill("2525");
  await saveButton(page).click();
  await encryptionField(page).selectOption("tls");
  await expect(portField(page)).toHaveValue("2525");
  await showsError(page, passwordField(page), PASSWORD_IS_USER);
  await portField(page).fill("465");
  await saveButton(page).click();
  await showsError(page, passwordField(page), PASSWORD_IS_USER);
  await encryptionField(page).selectOption("starttls");
  await expect(portField(page)).toHaveValue("587");
  await expect(line(page, PASSWORD_IS_USER)).toHaveCount(0);
  await passwordField(page).fill("");
  await saveButton(page).click();
  await showsError(page, passwordField(page), PASSWORD_NEEDED);
  expect(saves, "nothing sent").toEqual([]);

  const refused = (field) => (route) => route.fulfill(jsonReply({ error: { code: "invalid_input", message: REFUSALS.invalid_input.message, field } }, REFUSALS.invalid_input.status));
  for (const [name, field, sentence] of [["host", serverField, HOST_BOUNDS], ["port", portField, PORT_BOUNDS], ["user", userField, USER_BOUNDS], ["password", passwordField, PASSWORD_BOUNDS], ["sender", senderField, SENDER_BOUNDS]]) {
    await passwordField(page).fill(madeUpPassword());
    await page.route(isPath(EMAIL_SAVE), refused(name));
    await saveButton(page).click();
    await showsError(page, field(page), sentence);
    await expect(field(page)).toBeFocused();
    expect(await isEmpty(passwordField(page)), "the password's field is empty after the save").toBe(true);
    await page.unroute(isPath(EMAIL_SAVE));
  }
  // A field with no line of its own.
  await passwordField(page).fill(madeUpPassword());
  await page.route(isPath(EMAIL_SAVE), refused("encryption"));
  await saveButton(page).click();
  await expect(statusOf(page)).toHaveText(`Not saved: ${REFUSALS.invalid_input.message}`);
  await page.unroute(isPath(EMAIL_SAVE));
});

test("A password needed, as the server says it: refused where none was sent, the line asks for the password", async ({ page }, testInfo) => {
  await turnOn(server(testInfo).origin, testInfo, { label: "needed" });
  await openSettings(page, testInfo);
  await senderField(page).fill(`changed.needed.${testInfo.project.name}@harbourside.example`);
  await page.route(isPath(EMAIL_SAVE), (route) => route.fulfill(jsonReply({ error: { code: "invalid_input", message: REFUSALS.invalid_input.message, field: "password" } }, REFUSALS.invalid_input.status)));
  await saveButton(page).click();
  await showsError(page, passwordField(page), PASSWORD_NEEDED);
  await page.unroute(isPath(EMAIL_SAVE));
});

test("A field refused after another service was chosen, answered by the test: the save's line says so, since the field is no longer shown", async ({ page }, testInfo) => {
  await openSettings(page, testInfo);
  await serviceField(page).selectOption("smtp");
  await fillMailServer(page, { port: mail.tls, user: madeUpUser(), password: madeUpPassword(), sender: `sender.gone.${testInfo.project.name}@harbourside.example` });
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  await page.route(isPath(EMAIL_SAVE), async (route) => {
    await held;
    return route.fulfill(jsonReply({ error: { code: "invalid_input", message: REFUSALS.invalid_input.message, field: "host" } }, REFUSALS.invalid_input.status));
  });
  await saveButton(page).click();
  await expect(saveButton(page)).toHaveText("Saving…");
  await serviceField(page).selectOption("resend");
  release();
  await expect(statusOf(page)).toHaveText(`Not saved: ${REFUSALS.invalid_input.message}`);
  await expect(serverField(page)).toHaveCount(0);
  await page.unroute(isPath(EMAIL_SAVE));
});

test("A saved mail server whose details or password cannot be read, answered by the test: the group is drawn, the password cannot be kept, and Save asks for it and sends nothing", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const saved = await turnOn(origin, testInfo, { label: "unread" });
  const stored = await readSettings(origin);
  const saves = watchPosts(page, EMAIL_SAVE);
  let given = null;
  await page.route(isPath(SETTINGS_READ), (route) => route.fulfill(jsonReply({ ...stored, email: { ...stored.email, ...given } })));
  for (const { part, details } of [
    { part: { smtp: null }, details: { name: "", user: "", port: "465" } },
    { part: { password: null }, details: { name: "localhost", user: saved.user, port: String(saved.port) } },
  ]) {
    given = part;
    await openSettings(page, testInfo);
    await expect(serviceField(page)).toHaveValue("smtp");
    await expect(serverField(page)).toHaveValue(details.name);
    await holds(userField(page), details.user);
    await expect(encryptionField(page)).toHaveValue("tls");
    await expect(portField(page)).toHaveValue(details.port);
    await expect(passwordState(page)).toHaveCount("password" in part ? 0 : 1);
    await expect(line(page, KEEP_HINT)).toHaveCount(0);
    await saveButton(page).click();
    await showsError(page, passwordField(page), PASSWORD_NEEDED);
  }
  expect(saves, "nothing sent").toEqual([]);
});

test("SMTP, then Resend, then Off: only the chosen service's fields are shown, and what was typed for another goes with it; each change saves; the question before Off speaks of the service saved", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const saved = await turnOn(origin, testInfo, { label: "switch" });
  await openSettings(page, testInfo);
  const smtpFields = [serverField, encryptionField, portField, userField, passwordField];
  const typed = madeUpPassword();
  await serverField(page).fill("typed.invalid");
  await portField(page).fill("99999");
  await passwordField(page).fill(typed);
  await saveButton(page).click();
  await expect(line(page, PORT_BOUNDS)).toBeVisible();

  await serviceField(page).selectOption("resend");
  for (const field of smtpFields) await expect(field(page)).toHaveCount(0);
  await expect(passwordState(page)).toHaveCount(0);
  await expect(keyField(page)).toBeVisible();
  await expect(senderField(page)).toHaveAccessibleDescription("The address messages come from. Your email service must have approved it.");
  expect(holdsKeyPart(await pageAndStorage(page), typed), "the page holds a part of the password typed").toBe(false);
  const key = madeUpPassword();
  await keyField(page).fill(key);
  // Back as saved: nothing typed is left, for either, so nothing is entered.
  await serviceField(page).selectOption("smtp");
  await expect(keyField(page)).toHaveCount(0);
  await expect(serverField(page)).toHaveValue("localhost");
  await expect(portField(page)).toHaveValue(String(saved.port));
  await expect(line(page, PORT_BOUNDS)).toHaveCount(0);
  expect(await isEmpty(passwordField(page)), "the password typed is gone").toBe(true);
  await expect(testButton(page)).not.toHaveAttribute("aria-disabled", /.*/);

  // Off asks in the mail server's words, as that is the one saved; kept, nothing is sent.
  const saves = watchPosts(page, EMAIL_SAVE);
  await serviceField(page).selectOption("off");
  for (const field of [...smtpFields, senderField, keyField]) await expect(field(page)).toHaveCount(0);
  await saveButton(page).click();
  await expect(offDialog(page)).toHaveAccessibleDescription(OFF_TEXT);
  await expectAccessible(page);
  await offDialog(page).getByRole("button", { name: "Keep it", exact: true }).click();
  await expect(saveButton(page)).toBeFocused();
  expect(saves, "nothing sent").toEqual([]);

  await serviceField(page).selectOption("resend");
  expect(await isEmpty(keyField(page)), "the key typed is gone").toBe(true);
  await keyField(page).fill(key);
  await saveButton(page).click();
  await statusReads(page, `Saved. Email service changed from SMTP server to Resend. Mail server changed from localhost, port ${saved.port} to None. Encryption changed from From the start to None. User name changed from ${saved.user} to None. Password removed. Service key saved.`);
  expect((await readSettings(origin)).email).toMatchObject({ service: "resend", smtp: null, password: null });
  // With Resend saved, the mail server's fields start afresh.
  await serviceField(page).selectOption("smtp");
  await expect(serverField(page)).toHaveValue("");
  await holds(userField(page), "");
  await expect(encryptionField(page)).toHaveValue("tls");
  await expect(portField(page)).toHaveValue("465");
  await expect(passwordState(page)).toHaveCount(0);

  await serviceField(page).selectOption("off");
  await saveButton(page).click();
  await expect(offDialog(page)).toHaveAccessibleDescription(/^The service key and the sender address will be deleted/);
  await offDialog(page).getByRole("button", { name: "Turn off email", exact: true }).click();
  await expect(statusOf(page)).toHaveText(/^Saved\. Email service changed from Resend to Off\./);
  await expect(line(page, OFF)).toBeVisible();

  // And from the mail server to Off.
  const last = await turnOn(origin, testInfo, { label: "switch-off" });
  await page.reload();
  await expect(passwordState(page)).toBeVisible();
  await serviceField(page).selectOption("off");
  await saveButton(page).click();
  await offDialog(page).getByRole("button", { name: "Turn off email", exact: true }).click();
  await statusReads(page, `Saved. Email service changed from SMTP server to Off. Sender address changed from ${last.sender} to None. Mail server changed from localhost, port ${last.port} to None. Encryption changed from From the start to None. User name changed from ${last.user} to None. Password removed.`);
});

test("Unknown service (D-14), answered by the test: its state alone, no choice selected, no test, Save held until a choice is made; Off saves at once with no question, and an SMTP server can be set up", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const stored = await readSettings(origin);
  const unknown = { ...stored, email: { ...stored.email, service: "unknown", sender: "later@harbourside.example", lastFailure: { at: new Date().toISOString(), failure: { outcome: "unconfirmed" } } } };
  await page.route(isPath(SETTINGS_READ), (route) => route.fulfill(jsonReply(unknown)));
  await openSettings(page, testInfo);
  const saves = watchPosts(page, EMAIL_SAVE);
  await expect(line(page, UNKNOWN)).toBeVisible();
  await expect(group(page).getByText(/^The last message failed/)).toHaveCount(0);
  await expect(testButton(page)).toHaveCount(0);
  await expect(senderField(page)).toHaveCount(0);
  expect(await serviceField(page).evaluate((list) => [list.selectedOptions[0].textContent, list.selectedOptions[0].disabled]), "the entry selected has no text and cannot be chosen").toEqual(["", true]);
  await expect(saveButton(page)).toHaveAttribute("aria-disabled", "true");
  await expect(saveButton(page)).toHaveAccessibleDescription(UNKNOWN);
  await expect(serviceField(page)).toHaveAccessibleDescription(UNKNOWN);
  await saveButton(page).click({ force: true });
  expect(saves, "nothing sent").toEqual([]);
  await expectAccessible(page, ".settings");

  await page.route(isPath(EMAIL_SAVE), (route) => route.fulfill(jsonReply({
    email: { ...stored.email, version: stored.email.version + 1 },
    changes: [{ setting: "email_service", from: "unknown", to: "off" }, { setting: "email_sender", from: "later@harbourside.example", to: null }],
  })));
  await serviceField(page).selectOption("off");
  await expect(serviceField(page).locator("option")).toHaveText(["Off", "Resend", "Postmark", "SMTP server"]);
  await expect(saveButton(page)).not.toHaveAttribute("aria-disabled", /.*/);
  await expect(serviceField(page)).not.toHaveAttribute("aria-describedby", /.*/);
  await saveButton(page).click();
  await expect(statusOf(page)).toHaveText("Saved. Email service changed from Unknown service to Off. Sender address changed from later@harbourside.example to None.");
  await expect(offDialog(page)).toHaveCount(0);
  await expect(line(page, OFF)).toBeVisible();
  await page.unroute(isPath(EMAIL_SAVE));

  await page.reload();
  await expect(line(page, UNKNOWN)).toBeVisible();
  await serviceField(page).selectOption("smtp");
  await fillMailServer(page, { port: mail.tls, user: madeUpUser(), password: madeUpPassword(), sender: "sender.unknown@harbourside.example" });
  await saveButton(page).click();
  await expect.poll(async () => /^Saved\. .* Password saved\.$/.test(await statusOf(page).textContent()), { message: "the save's line" }).toBe(true);
  expect((await readSettings(origin)).email.service).toBe("smtp");
});

test("Stale, no answer and either deployment key refusal: as for the other services, the entries kept and the password's field empty; the test's refusal speaks of the password", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const saved = await turnOn(origin, testInfo, { label: "stale" });
  await openSettings(page, testInfo);
  const user = madeUpUser();
  /** Enters another user name with a password and saves; the entry stays and the password does not. */
  async function saveAnother(expected) {
    await userField(page).fill(user);
    await passwordField(page).fill(madeUpPassword());
    await saveButton(page).click();
    await expect(statusOf(page)).toHaveText(expected);
    await holds(userField(page), user);
    expect(await isEmpty(passwordField(page)), "the password's field is empty").toBe(true);
  }
  const refusal = (code) => (route) => route.fulfill(jsonReply({ error: { code, message: REFUSALS[code].message } }, REFUSALS[code].status));
  for (const code of ["deployment_key_missing", "deployment_key_mismatch"]) {
    await page.route(isPath(EMAIL_SAVE), refusal(code));
    await saveAnother(`Not saved: ${PASSWORD_LINE}`);
    await page.unroute(isPath(EMAIL_SAVE));
  }
  await page.route(isPath(EMAIL_SAVE), (route) => route.abort("connectionreset"));
  await saveAnother(NO_ANSWER);
  await page.unroute(isPath(EMAIL_SAVE));
  await reloadIn(page).click();
  await expect(groupHeading(page)).toBeFocused();
  await holds(userField(page), saved.user);

  const sender = `theirs.${saved.sender}`;
  await postEmail(origin, EMAIL_SAVE, { service: "smtp", host: "localhost", port: saved.port, encryption: saved.encryption, user: saved.user, sender });
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(TEST_STALE);
  await saveAnother(STALE);
  await reloadIn(page).click();
  await expect(groupHeading(page)).toBeFocused();
  await expect(senderField(page)).toHaveValue(sender);
  await holds(userField(page), saved.user);

  await page.route(isPath(EMAIL_TEST), (route) => route.abort("connectionreset"));
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(TEST_NO_ANSWER);
  await page.unroute(isPath(EMAIL_TEST));
  // A key refusal's reply holds no group: the group is read again, with the failure recorded.
  const stored = await readSettings(origin);
  await page.route(isPath(SETTINGS_READ), (route) => route.fulfill(jsonReply({ ...stored, email: { ...stored.email, lastFailure: { at: new Date().toISOString(), failure: { outcome: "not_prepared" } } } })));
  await page.route(isPath(EMAIL_TEST), refusal("deployment_key_mismatch"));
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(`Not sent: ${PASSWORD_LINE}`);
  await expect(lastFailure(page, "the password could not be read.")).toBeVisible();
});

test("Signed out meanwhile: a save refused for an ended session brings the session-ended dialog; signed in again, the line and the entries are kept, the password's field is empty, and no part of the password is left", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await secondServerAdministrator(playwright, origin, { email: emailFor("ended", testInfo), name: nameFor("ended", testInfo), password: `pw ${randomBytes(18).toString("base64url")}` });
  await turnOn(origin, testInfo, { label: "ended" });
  await useOwnAddress(page, testInfo);
  await signInThroughApi(page.context(), origin, person);
  await page.goto(`${origin}${SETTINGS_PAGE}`);
  await expect(groupHeading(page)).toBeVisible();
  const { accounts } = await (await owner.api.get(`${origin}/api/v1/accounts`, { headers: APP })).json();
  const { id } = accounts.find((account) => account.email === person.email);
  const ended = await owner.api.post(`${origin}/api/v1/accounts/sign-out`, { headers: { origin, ...APP }, data: { accountId: owner.accountId, userId: id } });
  expect(ended.status(), "signing out everywhere through the API").toBe(200);

  const details = { port: mail.starttls, encryption: "starttls", user: madeUpUser(), password: madeUpPassword(), sender: `mine.${testInfo.project.name}@harbourside.example` };
  const carriers = watchPassword(page, details.password);
  await fillMailServer(page, details);
  await saveButton(page).click();
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(person.email);
  await dialog.getByLabel("Password").fill(person.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(statusOf(page)).toHaveText(`Not saved: ${REFUSALS.not_signed_in.message}`);
  await holds(userField(page), details.user);
  await expect(encryptionField(page)).toHaveValue("starttls");
  expect(await isEmpty(passwordField(page)), "the password's field is empty").toBe(true);
  expect(holdsKeyPart(await pageAndStorage(page), details.password), "the page or its storage holds a part of the password").toBe(false);
  expect(carriers, "the requests that held a part of the password").toEqual([EMAIL_SAVE]);
});

test("Held: while the mail server keeps the test waiting, the test and Save are held and send nothing more; with something entered the test is held with its reason", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const port = await mail.listen("tls", { mail: { hold: true } });
  await turnOn(origin, testInfo, { port, label: "held" });
  await openSettings(page, testInfo);
  const tests = watchPosts(page, EMAIL_TEST);
  const saves = watchPosts(page, EMAIL_SAVE);
  await testButton(page).click();
  await expect(testButton(page)).toHaveText("Sending…");
  await expect.poll(async () => (await mail.sessionsOf(port)).at(-1)?.waiting, { message: "the mail server holds the conversation" }).toBe("mail");
  await expect(testButton(page)).toHaveAttribute("aria-disabled", "true");
  await expect(saveButton(page)).toHaveAttribute("aria-disabled", "true");
  await testButton(page).click({ force: true });
  await saveButton(page).click({ force: true });
  await mail.release(port);
  await expect(statusOf(page)).toHaveText(accepted(owner.email));
  expect([tests.length, saves.length]).toEqual([1, 0]);

  await userField(page).fill(madeUpUser());
  await expect(testButton(page)).toHaveAttribute("aria-disabled", "true");
  await expect(testButton(page)).toHaveAccessibleDescription("Save your changes before sending a test message.");
});

test("Style: the group with every field as saved, in the shared classes, with no serious axe violation and no sideways scroll", async ({ page }, testInfo) => {
  await turnOn(server(testInfo).origin, testInfo, { label: "style" });
  await openSettings(page, testInfo);
  await testButton(page).click();
  await expect(statusOf(page)).toHaveText(accepted(owner.email));
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
  await expectAccessible(page, ".settings");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), "no sideways scroll").toBeLessThanOrEqual(0);
  // The user name has no hint to widen it, and is as wide as the mail server's field all the same.
  const widthOf = async (field) => (await field(page).boundingBox()).width;
  expect(await widthOf(userField), "the user name's width").toBeCloseTo(await widthOf(serverField), 0);
  // For the hand-over, in Playwright's output folder.
  await group(page).screenshot({ path: testInfo.outputPath("email-group.png") });
});

// The three secrets' fields (story 1.18, spec 7; D-18): the service key, the mail server's password and the Maps key.
const mapsKeyField = (page) => page.getByLabel("Google Maps key", { exact: true });
const madeUpKey = () => randomBytes(24).toString("base64url");

/** How far two pictures of one thing may differ, of 255: Chromium on Linux draws a rounded corner 1 apart now and then, whatever is typed. */
const DRAWN_ALIKE = 2;
/** The least by which two texts differ somewhere: dark on white. */
const DRAWN_APART = 100;

/**
 * The largest difference between two pictures of a field, of 255, over every point and colour. Pictures of two sizes
 * differ by 255. The page decodes them.
 */
function difference(page, first, second) {
  return page.evaluate(async (pictures) => {
    const [one, two] = await Promise.all(pictures.map(async (picture) => {
      const image = new Image();
      image.src = `data:image/png;base64,${picture}`;
      await image.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, image.width, image.height);
    }));
    if (one.width !== two.width || one.height !== two.height) return 255;
    return one.data.reduce((most, value, at) => Math.max(most, Math.abs(value - two.data[at])), 0);
  }, [first, second].map((picture) => picture.toString("base64")));
}

/**
 * Whether the field draws what is typed as discs: two different made-up values of one length give the same picture
 * of the field, to the eye, and clearly different ones with the mask taken off, so the comparison can tell. Numbers
 * only: no value and no picture is printed.
 */
async function drawsOnlyDiscs(field, one, two) {
  expect(one.length, "the two values have one length").toBe(two.length);
  expect(one === two, "the two values differ").toBe(false);
  const apart = (a, b) => difference(field.page(), a, b);
  const pictureOf = async (value) => {
    await field.fill(value);
    await field.blur();
    return field.screenshot({ animations: "disabled", caret: "hide" });
  };
  const first = await pictureOf(one);
  const second = await pictureOf(two);
  expect(await apart(first, second), "two values of one length are drawn alike").toBeLessThanOrEqual(DRAWN_ALIKE);
  // With the mask off the same two values are drawn differently, which shows that the check could fail.
  await field.evaluate((element) => { element.style.setProperty("-webkit-text-security", "none"); });
  const bareFirst = await pictureOf(one);
  const bareSecond = await pictureOf(two);
  expect(await apart(bareFirst, bareSecond), "without the mask the two values are drawn differently").toBeGreaterThan(DRAWN_APART);
  await field.evaluate((element) => { element.style.removeProperty("-webkit-text-security"); });
  // The same while focused, the value typed by key presses and no blur.
  const typedPicture = async (value) => {
    await field.fill("");
    await field.focus();
    await field.pressSequentially(value);
    await expect(field).toBeFocused();
    return field.screenshot({ animations: "disabled", caret: "hide" });
  };
  const typedFirst = await typedPicture(one);
  const typedSecond = await typedPicture(two);
  expect(await apart(typedFirst, typedSecond), "two values typed by key presses, the field focused, are drawn alike").toBeLessThanOrEqual(DRAWN_ALIKE);
  await field.fill("");
}

test("The secrets' fields (D-18): the service key, the mail server's password and the Maps key are masked text fields with no autocomplete, drawn as discs whatever is typed; the value is the one typed; no serious axe violation", async ({ page }, testInfo) => {
  await openSettings(page, testInfo);
  test.skip(!(await masksText(page)), "This browser does not mask a text field: the next test shows the password field used instead.");
  const typed = { key: madeUpKey(), password: madeUpPassword() };
  await serviceField(page).selectOption("resend");
  expect(await expectSecretField(page, keyField(page)), "the service key's field is the masked kind").toBe(true);
  await drawsOnlyDiscs(keyField(page), madeUpKey(), madeUpKey());
  await keyField(page).fill(typed.key);
  await holds(keyField(page), typed.key);
  await expectAccessible(page, ".settings");
  await serviceField(page).selectOption({ label: "SMTP server" });
  expect(await expectSecretField(page, passwordField(page)), "the password's field is the masked kind").toBe(true);
  await drawsOnlyDiscs(passwordField(page), madeUpPassword(), madeUpPassword());
  await passwordField(page).fill(typed.password);
  await holds(passwordField(page), typed.password);
  await expectAccessible(page, ".settings");
  expect(await expectSecretField(page, mapsKeyField(page)), "the Maps key's field is the masked kind").toBe(true);
  await drawsOnlyDiscs(mapsKeyField(page), madeUpKey(), madeUpKey());
  await mapsKeyField(page).fill(madeUpKey());
  await expectAccessible(page, ".settings");
  if (testInfo.project.name === "chromium") await expectSharedClasses(page);
});

test("Where the browser cannot mask a text field the three fields stay password fields: CSS.supports answers no before the page loads", async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    const supports = CSS.supports.bind(CSS);
    CSS.supports = (...given) => (String(given[0]).includes("-webkit-text-security") ? false : supports(...given));
  });
  await openSettings(page, testInfo);
  expect(await masksText(page), "the page was told the style is not supported").toBe(false);
  await serviceField(page).selectOption("resend");
  expect(await expectSecretField(page, keyField(page)), "the service key's field").toBe(false);
  await serviceField(page).selectOption({ label: "SMTP server" });
  expect(await expectSecretField(page, passwordField(page)), "the password's field").toBe(false);
  expect(await expectSecretField(page, mapsKeyField(page)), "the Maps key's field").toBe(false);
  await expect(passwordField(page)).toHaveAttribute("type", "password");
  await expectAccessible(page, ".settings");
});

test("Invitation by SMTP: with the mail server working, Email it sends the message, which arrives holding the link shown, and the panel reads Sent to the invited email with the link still on screen and copyable", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await turnOn(origin, testInfo, { label: "invite" });
  expect((await postEmail(origin, EMAIL_TEST)).outcome, "the test message").toBe("accepted");
  const invitee = { email: emailFor("invited", testInfo), name: nameFor("invited", testInfo) };
  await useOwnAddress(page, testInfo);
  await page.context().addCookies(owner.cookies);
  await page.goto(`${origin}/administration/users`);
  await expect(page.getByTestId("account-name")).toHaveText(owner.name);
  await openInvitePanel(page);
  const panel = invitePanel(page);
  await panel.getByLabel("Email").fill(invitee.email);
  await panel.getByLabel("Name", { exact: true }).fill(invitee.name);
  await panel.getByRole("button", { name: "Create invitation" }).click();
  const field = panel.getByLabel(`Invitation link for ${invitee.name}`);
  await expect(field).toBeVisible();
  const link = await field.inputValue();
  await panel.getByRole("button", { name: "Email it", exact: true }).click();
  await expect(panel.getByTestId("invite-email-status")).toHaveText(`Sent to ${invitee.email}. You can still copy the link.`);
  await expect.poll(async () => (await mail.messagesTo(invitee.email)).length, { message: "the invitation reached the mail server", timeout: 60_000 }).toBe(1);
  const found = textOf((await mail.messagesTo(invitee.email))[0]).match(/https?:\/\/\S+\/invite#[A-Za-z0-9_-]+/)?.[0];
  expect(found === link, "the message holds the link shown").toBe(true);
  expect((await field.inputValue()) === link, "the link shown is unchanged").toBe(true);
  await panel.getByRole("button", { name: "Copy link", exact: true }).click();
  await expect(panel.getByTestId("invite-copy-status")).toHaveText(/^(Copied|Select the link and copy it\.)$/);
});

test("Forgot password by SMTP (chromium): asked for on the sign-in page, the message arrives at the mail server; its link sets a new password, which signs in", async ({ page, playwright }, testInfo) => {
  test.skip(testInfo.project.name !== "chromium", "The flow is the server's: one browser shows it (email.spec.mjs runs it in both).");
  const { origin } = server(testInfo);
  const person = await secondServerAdministrator(playwright, origin, { email: emailFor("forgot", testInfo), name: nameFor("forgot", testInfo), password: `pw ${randomBytes(18).toString("base64url")}` });
  await turnOn(origin, testInfo, { label: "forgot" });
  expect((await postEmail(origin, EMAIL_TEST)).outcome, "the test message").toBe("accepted");
  await useOwnAddress(page, testInfo);
  await page.goto(`${origin}/`);
  await page.getByRole("button", { name: "Forgot password", exact: true }).click();
  await page.getByLabel("Email").fill(person.email);
  await page.getByRole("button", { name: "Send reset link", exact: true }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText(/^If that email has an account here, a message with a reset link is on its way\./);
  await expect.poll(async () => (await mail.messagesTo(person.email)).length, { message: "the reset message reached the mail server", timeout: 60_000 }).toBe(1);
  const found = textOf((await mail.messagesTo(person.email))[0]).match(/https?:\/\/\S+\/reset#[A-Za-z0-9_-]+/)?.[0];
  expect(found !== undefined, "the message holds a reset link").toBe(true);
  const link = new URL(found);
  await page.goto(`${origin}${link.pathname}${link.hash}`);
  const password = `pw ${randomBytes(18).toString("base64url")}`;
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("New password again", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Set password" }).click();
  await expect(page.getByTestId("reset-done")).toBeVisible();
  await page.goto(`${origin}/`);
  await page.getByLabel("Email").fill(person.email);
  await page.getByLabel("Password").fill(password);
  const answered = page.waitForResponse((response) => isPath("/api/v1/session/sign-in")(response.url()));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  expect((await answered).status(), "signing in with the new password").toBe(200);
});
