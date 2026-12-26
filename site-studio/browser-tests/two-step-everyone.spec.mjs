import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { REFUSALS } from "../shared/refusal.ts";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { currentCode, emailFor as emailForSpec, expectAccessible, turnOnThroughApi } from "./two-step-helpers.mjs";

// "Require two-step verification" for everyone (story 1.16, spec 3; D-3, D-10, D-12 to D-14, D-17,
// D-20; criteria 1, 5 and 11, supporting 7, 8 and 9), against the real built Worker, on each
// project's second sign-in server (`signInServers(project)[1]`), which other files share. Every case
// that turns the setting on is in this file and no other (D-14).
//
// The file makes its own administrator through an invitation and sets up that administrator's
// two-step verification, so it is never confined while the setting is on. Its session is kept in one
// request context opened in `beforeAll`, and every browser here takes the session's cookie from that
// context: a code is refused again within its 30-second step, so no test signs in again, and no test
// signs the administrator out or deactivates it. The setting is on only inside a test: `beforeAll`
// fails at once if it is found on, `afterEach` turns it off through that administrator's session even
// when the test failed part way, and `afterAll` turns it off again if found on and asserts it is off
// (in serial mode a failed test skips the rest of the file, so the end check is a hook, not a test).
// A failed restore fails the file naming the setting; the files that follow on this server are then at
// risk. Every password here is made up at run time and none is printed or written.

test.describe.configure({ mode: "serial", timeout: 180_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = `pw ${randomBytes(18).toString("base64url")}`;
const SETTINGS_PAGE = "/administration/settings";
const USERS_PATH = "/administration/users";
const SETTINGS_READ = "/api/v1/settings";
const SIGN_IN_SAVE = "/api/v1/settings/sign-in";
const SETTING_NAME = "Require two-step verification (Settings, Sign-in)";

const LABEL = "Require two-step verification";
const HINT = "Everyone without two-step verification must set it up at their next request before doing anything else. Turn on your own in My account first.";
const SAVED_ON = "Saved. Two-step verification is now required for everyone.";
const SAVED_OFF = "Saved. Two-step verification is no longer required for everyone.";
const SELF_REQUIRED = "Not saved: Turn on two-step verification for your own account in My account first. Nothing was changed.";
const NOTE_EVERYONE = "Required for everyone in Settings.";
const NOTE_OWN = "Required by an administrator.";
const REQUIRED_CHIP = "Required but not set up";
const REMOVED = "Requirement removed.";
const RESET_DONE = "Two-step verification reset.";
const RESET_DETAIL_REQUIRED = "Their authenticator app and recovery codes stop working. Two-step verification is required for them, so they must set it up again before doing anything else, from their next request.";
const TURN_OFF_REFUSED = "An administrator requires two-step verification for your account, so it cannot be turned off. Nothing was changed.";

const server = (testInfo) => signInServers(testInfo.project.name)[1];
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "everyone");
const nameFor = (label, testInfo) => `Everyone ${label} ${testInfo.project.name} ${testInfo.repeatEachIndex}`;

const settingsHeading = (page) => page.getByRole("heading", { name: "Settings", exact: true, level: 2 });
const group = (page, name) => page.getByRole("form", { name, exact: true });
const groupHeading = (page, name) => page.getByRole("heading", { name, exact: true, level: 3 });
const statusOf = (page, name) => group(page, name).locator(".settings-status");
const saveIn = (page, name) => group(page, name).getByRole("button", { name: "Save", exact: true });
const requireField = (page) => page.getByLabel(LABEL, { exact: true });
const usersTable = (page) => page.getByRole("table", { name: "People on this installation" });
const rowFor = (page, email) => usersTable(page).getByRole("row").filter({ has: page.getByRole("cell", { name: email, exact: true }) });
const detail = (page) => page.locator(".user-detail");
const detailHeading = (page, name) => page.getByRole("heading", { name, exact: true, level: 2 });
const twoStepSection = (page) => detail(page).getByRole("region", { name: "Two-step verification", exact: true });
const statusLine = (page) => detail(page).locator(".user-detail-status");
const step = (page, question) => detail(page).getByRole("group", { name: question, exact: true });
const chipIn = (scope) => scope.locator(".users-twostep");

/** The chip shows `label` and one icon of its own kind (`on`, `off` or `required`). */
async function expectChip(chip, label, kind) {
  await expect(chip).toHaveText(label);
  await expect(chip).toHaveClass(new RegExp(`\\busers-twostep-${kind}\\b`));
  await expect(chip.locator("svg")).toHaveCount(1);
  await expect(chip.locator("svg")).toHaveAttribute("data-shape", { on: "check", off: "circle", required: "warning" }[kind]);
}

/** This file's administrator: its request context (kept open), account id and the session's cookies. */
let owner = null;

/** The settings as the read answers them to this file's administrator. */
async function readSettings(origin) {
  const reply = await owner.api.get(`${origin}${SETTINGS_READ}`, { headers: APP });
  expect(reply.status(), "the settings read").toBe(200);
  return reply.json();
}

/** Sets the setting through the API as this file's administrator, re-reading the group's version first. */
async function setRequired(origin, value) {
  const { signIn } = await readSettings(origin);
  const { version, sessionIdleMinutes, invitationDays, standardUsersCreate } = signIn;
  const reply = await owner.api.post(`${origin}${SIGN_IN_SAVE}`, {
    headers: { origin, ...APP },
    data: { accountId: owner.accountId, version, sessionIdleMinutes, invitationDays, standardUsersCreate, requireTwoStep: value },
  });
  expect(reply.status(), `${SETTING_NAME} saved through the API`).toBe(200);
}

/** Puts the setting off if it is on, and asserts it is off. A failure names the setting. */
async function restoreOff(origin) {
  if (owner === null) return;
  try {
    if ((await readSettings(origin)).signIn.requireTwoStep) await setRequired(origin, false);
    if ((await readSettings(origin)).signIn.requireTwoStep) throw new Error("it is still on");
  } catch (cause) {
    throw new Error(`${SETTING_NAME} could not be restored and may still be on: the files that follow on this server are at risk.`, { cause });
  }
}

/** The accounts read's entry for `email`, from this file's administrator. */
async function entryOf(origin, email) {
  const reply = await owner.api.get(`${origin}/api/v1/accounts`, { headers: APP });
  expect(reply.status(), "the accounts read").toBe(200);
  const found = (await reply.json()).accounts.find((account) => account.email === email);
  expect(found, `an account for ${email}`).toBeTruthy();
  return found;
}

/** Invites as this file's administrator, without accepting. Answers the link, which is never printed. */
async function invite(origin, { email, name, role }) {
  const reply = await owner.api.post(`${origin}/api/v1/invitations`, {
    headers: { origin, ...APP }, data: { accountId: owner.accountId, email, name, role, projects: [] },
  });
  expect(reply.status(), "inviting through the API").toBe(200);
  return (await reply.json()).link;
}

/**
 * Makes an account with `role` through an invitation, from request contexts of its own, so the browser
 * holds no session for it. With `twoStep`, the new person turns two-step verification on from their own
 * session. Answers `{ email, name, id, cookies }`: the person's session as cookies, to give a page.
 */
async function newAccount(origin, playwright, testInfo, label, { role = "standard", twoStep = false } = {}) {
  const email = emailFor(label, testInfo);
  const name = nameFor(label, testInfo);
  const link = await invite(origin, { email, name, role });
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, {
      headers: { origin, ...APP }, data: { secret: new URL(link).hash.slice(1), name, password: PASSWORD },
    });
    expect(accept.status(), "accepting through the API").toBe(200);
    if (twoStep) await turnOnThroughApi(person, origin, PASSWORD);
    const { cookies } = await person.storageState();
    const { id } = await entryOf(origin, email);
    return { email, name, id, cookies };
  } finally {
    await person.dispose();
  }
}

/** Gives the page the session `cookies` hold and opens `path`. */
async function openAs(page, origin, cookies, path) {
  await page.context().addCookies(cookies);
  await page.goto(`${origin}${path}`);
}

async function openSettings(page, origin, cookies) {
  await openAs(page, origin, cookies, SETTINGS_PAGE);
  await expect(settingsHeading(page)).toBeVisible();
  await expect(groupHeading(page, "Maps")).toBeVisible();
}

async function openDetail(page, origin, person) {
  await openAs(page, origin, owner.cookies, `${USERS_PATH}/${encodeURIComponent(person.id)}`);
  await expect(detailHeading(page, person.name)).toBeVisible();
}

/** The JSON bodies the page posts to `path`, from now on. */
function watchPosts(page, path) {
  const bodies = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === path) bodies.push(request.postDataJSON());
  });
  return bodies;
}

test.beforeAll(async ({ playwright }, testInfo) => {
  const { origin, code } = server(testInfo);
  const request = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  let link;
  try {
    await setUpSecondServer(request, { origin, code });
    // The invitation is made by SECOND, who is not touched otherwise: the invited administrator is this file's own.
    await signInThroughApi({ request }, origin, SECOND);
    // The guard at the start, first: with the setting on, SECOND (no two-step) is confined and cannot invite.
    const early = await request.get(`${origin}${SETTINGS_READ}`, { headers: APP });
    const earlyBody = await early.json().catch(() => null);
    if (earlyBody?.error?.code === "two_step_setup_required" || earlyBody?.signIn?.requireTwoStep === true) {
      throw new Error(`${SETTING_NAME} is on at the start of this file.`);
    }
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
    await turnOnThroughApi(api, origin, PASSWORD);
    const { accountId } = await (await api.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const { cookies } = await api.storageState();
    owner = { api, accountId, cookies };
    // The guard at the start: the setting is off.
    expect((await readSettings(origin)).signIn.requireTwoStep, `${SETTING_NAME} is on at the start of this file`).toBe(false);
  } catch (error) {
    owner = null;
    await api.dispose();
    throw error;
  }
});

// Whatever a test did, the setting is put back off through the administrator's session.
test.afterEach(async ({}, testInfo) => {
  await restoreOff(server(testInfo).origin);
});

// The guard at the end, as a hook: it runs after a failed test too.
test.afterAll(async ({}, testInfo) => {
  if (owner === null) return;
  try {
    await restoreOff(server(testInfo).origin);
  } finally {
    await owner.api.dispose();
    owner = null;
  }
});

test("Turn on (criterion 1): ticking Require two-step verification and Saving says it is now required for everyone; read again, the box is ticked", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await openSettings(page, origin, owner.cookies);
  // Between the invitation life and project creation (D-20), with its hint (D-12).
  await expect(group(page, "Sign-in").locator("label")).toHaveText([
    "Sign out after this long without use", "Invitations last", LABEL, "Standard users may create projects",
  ]);
  await expect(requireField(page)).not.toBeChecked();
  await expect(requireField(page)).toHaveAccessibleDescription(HINT);
  const saves = watchPosts(page, SIGN_IN_SAVE);
  await requireField(page).check();
  await saveIn(page, "Sign-in").click();
  await expect(statusOf(page, "Sign-in")).toHaveText(SAVED_ON);
  expect(saves).toHaveLength(1);
  expect(saves[0].requireTwoStep).toBe(true);
  await expect(requireField(page)).toBeChecked();
  expect((await readSettings(origin)).signIn.requireTwoStep, "stored").toBe(true);
  await page.reload();
  await expect(groupHeading(page, "Maps")).toBeVisible();
  await expect(requireField(page)).toBeChecked();
});

test("Turn off: unticking Require two-step verification and Saving says it is no longer required for everyone", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await setRequired(origin, true);
  await openSettings(page, origin, owner.cookies);
  await expect(requireField(page)).toBeChecked();
  await requireField(page).uncheck();
  await saveIn(page, "Sign-in").click();
  await expect(statusOf(page, "Sign-in")).toHaveText(SAVED_OFF);
  await expect(requireField(page)).not.toBeChecked();
  expect((await readSettings(origin)).signIn.requireTwoStep, "stored").toBe(false);
});

test("Remove while on (D-10): with the setting on, Remove the requirement on an account with its own flag says Requirement removed.; the chip stays Required but not set up and the Settings note stays", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await newAccount(origin, playwright, testInfo, "remove");
  const { version } = await entryOf(origin, person.email);
  const flagged = await owner.api.post(`${origin}/api/v1/accounts/two-step/require`, {
    headers: { origin, ...APP }, data: { accountId: owner.accountId, userId: person.id, version, required: true },
  });
  expect(flagged.status(), "requiring through the API").toBe(200);
  await setRequired(origin, true);
  await openDetail(page, origin, person);
  await expectChip(chipIn(twoStepSection(page)), REQUIRED_CHIP, "required");
  await expect(twoStepSection(page).getByText(NOTE_EVERYONE, { exact: true })).toBeVisible();
  await expect(twoStepSection(page).getByText(NOTE_OWN, { exact: true })).toBeVisible();
  await twoStepSection(page).getByRole("button", { name: "Remove the requirement", exact: true }).click();
  await expect(statusLine(page)).toHaveText(REMOVED);
  await expect(twoStepSection(page).getByText(NOTE_OWN, { exact: true })).toHaveCount(0);
  await expectChip(chipIn(twoStepSection(page)), REQUIRED_CHIP, "required");
  await expect(twoStepSection(page).getByText(NOTE_EVERYONE, { exact: true })).toBeVisible();
  expect((await entryOf(origin, person.email)).twoStepRequired, "the account's own flag").toBe(false);
});

test("Own two-step off (criterion 9): an administrator without two-step ticks the box and Saves; it reads Not saved with the reason, the box stays ticked and nothing is sent again", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await newAccount(origin, playwright, testInfo, "self", { role: "administrator" });
  await openSettings(page, origin, person.cookies);
  // What is stored before the save, so the check afterwards does not depend on the default.
  const before = (await readSettings(origin)).signIn;
  const typed = before.invitationDays === 3 ? 4 : 3;
  const saves = watchPosts(page, SIGN_IN_SAVE);
  await requireField(page).check();
  // Another entered value in the same save, and Save pressed from the keyboard.
  await page.getByLabel("Invitations last", { exact: true }).fill(String(typed));
  await saveIn(page, "Sign-in").focus();
  await page.keyboard.press("Enter");
  await expect(statusOf(page, "Sign-in")).toHaveText(SELF_REQUIRED);
  await expect(requireField(page)).toBeChecked();
  await expect(page.getByLabel("Invitations last", { exact: true })).toHaveValue(String(typed));
  await expect(saveIn(page, "Sign-in")).toBeFocused();
  expect(saves).toHaveLength(1);
  const stored = (await readSettings(origin)).signIn;
  expect(stored.requireTwoStep, "nothing was stored").toBe(false);
  expect(stored.invitationDays, "the other value was not stored").toBe(before.invitationDays);
  expect(stored, "the whole group, its version too, as before the save").toEqual(before);
  // Entered values are kept and nothing is re-sent on its own.
  await page.waitForTimeout(500);
  expect(saves).toHaveLength(1);
});

test("Key refusals (criterion 9): a Sign-in save answered deployment_key_missing, then deployment_key_mismatch (mocked) reads Not saved with the whole line, the box stays ticked and each press of Save sends one request", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const lines = {
    deployment_key_missing: "Not saved: Two-step verification is not available on this installation yet: it has no deployment key. Ask an administrator.",
    deployment_key_mismatch: "Not saved: Two-step verification cannot be checked on this installation: its deployment key does not match the one its secrets were saved with. Ask an administrator to deploy it again with the original key.",
  };
  let code = "deployment_key_missing";
  await page.route((url) => new URL(url).pathname === SIGN_IN_SAVE, (route) => route.fulfill({
    status: REFUSALS[code].status, contentType: "application/json", body: JSON.stringify({ error: { code, message: REFUSALS[code].message } }),
  }));
  await openSettings(page, origin, owner.cookies);
  const saves = watchPosts(page, SIGN_IN_SAVE);
  await requireField(page).check();
  let presses = 0;
  for (code of Object.keys(lines)) {
    await saveIn(page, "Sign-in").click();
    presses += 1;
    await expect(statusOf(page, "Sign-in")).toHaveText(lines[code]);
    await expect(requireField(page)).toBeChecked();
    await page.waitForTimeout(300);
    expect(saves, "one request per press of Save").toHaveLength(presses);
  }
  expect((await readSettings(origin)).signIn.requireTwoStep, "never stored on").toBe(false);
});

test("Users (criterion 5): with the setting on, the chips read On for an account with two-step, Required but not set up for one without, for a deactivated one without and for an invitation", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const withTwoStep = await newAccount(origin, playwright, testInfo, "users-on", { twoStep: true });
  const without = await newAccount(origin, playwright, testInfo, "users-off");
  const deactivated = await newAccount(origin, playwright, testInfo, "users-deact");
  const { version } = await entryOf(origin, deactivated.email);
  const off = await owner.api.post(`${origin}/api/v1/accounts/deactivate`, {
    headers: { origin, ...APP }, data: { accountId: owner.accountId, userId: deactivated.id, version },
  });
  expect(off.status(), "deactivating through the API").toBe(200);
  const invitedEmail = emailFor("users-invited", testInfo);
  await invite(origin, { email: invitedEmail, name: nameFor("users-invited", testInfo), role: "standard" });
  await setRequired(origin, true);
  await openAs(page, origin, owner.cookies, USERS_PATH);
  await expect(usersTable(page)).toBeVisible();
  await expectChip(chipIn(rowFor(page, withTwoStep.email)), "On", "on");
  await expectChip(chipIn(rowFor(page, without.email)), REQUIRED_CHIP, "required");
  await expectChip(chipIn(rowFor(page, deactivated.email)), REQUIRED_CHIP, "required");
  await expectChip(chipIn(rowFor(page, invitedEmail)), REQUIRED_CHIP, "required");
});

test("Detail note (criterion 11): with the setting on, an account without its own flag shows Required for everyone in Settings. and Require is offered", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await newAccount(origin, playwright, testInfo, "note");
  await setRequired(origin, true);
  await openDetail(page, origin, person);
  await expectChip(chipIn(twoStepSection(page)), REQUIRED_CHIP, "required");
  await expect(twoStepSection(page).getByText(NOTE_EVERYONE, { exact: true })).toBeVisible();
  await expect(twoStepSection(page).getByText(NOTE_OWN, { exact: true })).toHaveCount(0);
  await expect(twoStepSection(page).getByRole("button", { name: "Require two-step verification", exact: true })).toBeVisible();
});

test("Reset confirmation (supports 8): with the setting on, Reset two-step verification on an account with two-step asks in its required variant, and after Confirm the chip reads Required but not set up", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await newAccount(origin, playwright, testInfo, "reset", { twoStep: true });
  await setRequired(origin, true);
  await openDetail(page, origin, person);
  await expectChip(chipIn(twoStepSection(page)), "On", "on");
  await twoStepSection(page).getByRole("button", { name: "Reset two-step verification", exact: true }).click();
  const confirm = step(page, `Reset ${person.name}'s two-step verification?`);
  await expect(confirm).toBeVisible();
  await expect(confirm).toContainText(RESET_DETAIL_REQUIRED);
  await confirm.getByRole("button", { name: "Reset two-step verification", exact: true }).click();
  await expect(statusLine(page)).toHaveText(RESET_DONE);
  await expectChip(chipIn(twoStepSection(page)), REQUIRED_CHIP, "required");
  await expect(twoStepSection(page).getByText(NOTE_EVERYONE, { exact: true })).toBeVisible();
});

test("My account (supports 7): with the setting on, a user with two-step who tries Turn off is refused by the button; the chip stays On and says Required by an administrator.", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await newAccount(origin, playwright, testInfo, "myaccount", { twoStep: true });
  await setRequired(origin, true);
  await openAs(page, origin, person.cookies, "/projects");
  await expect(page.getByRole("heading", { name: "Projects", level: 1 })).toBeVisible();
  await page.locator(".account-trigger").click();
  await page.getByRole("button", { name: "My account" }).click();
  const myAccount = page.getByRole("dialog", { name: "My account" });
  const section = myAccount.getByTestId("two-step-section");
  await expect(section.getByTestId("two-step-chip")).toHaveText("On");
  await expect(section.getByText(NOTE_OWN, { exact: true })).toBeVisible();
  await section.getByRole("button", { name: "Turn off two-step verification" }).click();
  await section.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await section.getByRole("button", { name: "Turn off", exact: true }).click();
  await expect(section.getByRole("alert")).toHaveText(TURN_OFF_REFUSED);
  // The form stays open beside the refusal; the chip is drawn again once it is closed, still On.
  await expect(section.getByRole("heading", { name: "Turn off two-step verification" })).toBeVisible();
  await section.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(section.getByTestId("two-step-chip")).toHaveText("On");
  await expect(section.getByText(NOTE_OWN, { exact: true })).toBeVisible();
});

test("axe: Settings, Users and the user detail with the setting on show no serious or critical violation, and every control carries its shared class", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const chromium = testInfo.project.name === "chromium";
  const person = await newAccount(origin, playwright, testInfo, "axe");
  await setRequired(origin, true);
  await openSettings(page, origin, owner.cookies);
  await expect(requireField(page)).toBeChecked();
  if (chromium) await expectSharedClasses(page);
  await expectAccessible(page, ".settings");
  await openAs(page, origin, owner.cookies, USERS_PATH);
  await expect(usersTable(page)).toBeVisible();
  await expect(rowFor(page, person.email)).toBeVisible();
  if (chromium) await expectSharedClasses(page);
  await expectAccessible(page);
  await openDetail(page, origin, person);
  await expect(twoStepSection(page).getByText(NOTE_EVERYONE, { exact: true })).toBeVisible();
  if (chromium) await expectSharedClasses(page);
  await expectAccessible(page, ".user-detail");
});

// ---------------------------------------------------------------------------------------------
// Story 1.16, spec 4: the invitation path and the open pages under the setting (D-8, D-9, D-14, D-15,
// D-19; criterion 4, supporting 2, 3 and 12; deferred row 1050). The other browser is a second context.

const DIALOG = "Set up two-step verification";
const OFFER = "Protect your account";
const ENDED_HEADING = "Your session has ended";
const SETUP_REQUIRED = "Set up two-step verification to continue. An administrator requires it for your account.";
const STATE_PATH = "/api/v1/account/two-step";
const START_PATH = "/api/v1/account/two-step/start";
const SESSION_PATH = "/api/v1/session";

const setupDialog = (page) => page.getByRole("dialog", { name: DIALOG });
const offerDialog = (page) => page.getByRole("dialog", { name: OFFER });
const endedDialog = (page) => page.getByRole("dialog", { name: ENDED_HEADING });
const projectsHeading = (page) => page.getByRole("heading", { name: "Projects", level: 1 });
const signInHeading = (page) => page.getByRole("heading", { name: `Sign in to ${SECOND.installationName}` });

/** Signs in on the sign-in page with the password alone (the account has no two-step). */
async function signInOnPage(page, origin, email) {
  await page.goto(`${origin}/`);
  await expect(signInHeading(page)).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  const reply = page.waitForResponse((response) => new URL(response.url()).pathname === "/api/v1/session/sign-in");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  return (await reply).json();
}

/** The password, the code from the key the page shows, then the recovery codes, in `dialog`. */
async function setUpIn(dialog, { finish = true } = {}) {
  await expect(dialog.getByRole("heading", { name: "Confirm it is you" })).toBeVisible();
  await dialog.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog.getByRole("heading", { name: "Scan this code with your authenticator app" })).toBeVisible();
  const key = await dialog.getByTestId("two-step-key").textContent();
  await dialog.getByLabel("Code from the app").fill(currentCode(key).code);
  await dialog.getByRole("button", { name: "Turn on" }).click();
  await expect(dialog.getByRole("heading", { name: "Save your recovery codes" })).toBeVisible();
  if (finish) await dialog.getByRole("button", { name: "I have saved my codes" }).click();
}

/** Fills the invitation page's accept form for the link's secret and presses its button. */
async function acceptOnPage(page, origin, link) {
  await page.goto(`${origin}/invite#${new URL(link).hash.slice(1)}`);
  await expect(page.getByRole("button", { name: "Set password and sign in" })).toBeVisible();
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Password again").fill(PASSWORD);
  await page.getByRole("button", { name: "Set password and sign in" }).click();
}

async function setVisibility(page, state) {
  await page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => value });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value === "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
}

/** A session read on the page: it becomes visible again. */
async function readSessionOn(page) {
  await setVisibility(page, "hidden");
  await setVisibility(page, "visible");
}

test("Invitation (criterion 4): with the setting on, accepting an invitation opens the app with the set-up-only dialog, with no offer and no Skip for now, and Sign out works", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const chromium = testInfo.project.name === "chromium";
  await setRequired(origin, true);
  const link = await invite(origin, { email: emailFor("invitee", testInfo), name: nameFor("invitee", testInfo), role: "standard" });
  await page.goto(`${origin}/invite#${new URL(link).hash.slice(1)}`);
  await expect(page.getByRole("button", { name: "Set password and sign in" })).toBeVisible();
  if (chromium) await expectSharedClasses(page);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Password again").fill(PASSWORD);
  const stateRead = page.waitForResponse((response) => new URL(response.url()).pathname === STATE_PATH);
  await page.getByRole("button", { name: "Set password and sign in" }).click();
  // The page leaves for the app at once, so the reply's body is gone; the state read was made.
  expect((await stateRead).status(), "the two-step state read after the accept").toBe(200);
  const dialog = setupDialog(page);
  await expect(dialog).toBeVisible();
  expect(new URL(page.url()).pathname, "the app, not the invitation page").not.toBe("/invite");
  await expect(page.getByRole("button", { name: "Skip for now" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: OFFER })).toHaveCount(0);
  await expect(dialog.getByRole("heading", { name: DIALOG })).toBeFocused();
  if (chromium) await expectSharedClasses(page, { within: "dialog.two-step-modal-backdrop" });
  await dialog.getByRole("button", { name: "Sign out" }).click();
  await expect(signInHeading(page)).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

test("Sign-in (supports 2): with the setting on, an account without two-step signs in and meets the set-up-only dialog before any page content can be used", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await newAccount(origin, playwright, testInfo, "signin");
  await setRequired(origin, true);
  await signInOnPage(page, origin, person.email);
  await expect(setupDialog(page)).toBeVisible();
  await expect(page.locator("#root")).toHaveAttribute("inert", "");
  await expect(page.getByRole("button", { name: "Skip for now" })).toHaveCount(0);
});

test("Open page, other tab (supports 3): an administrator's open page, a gated action after the setting is turned on is not saved, the dialog opens and the typed text stays", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await newAccount(origin, playwright, testInfo, "opentab", { role: "administrator" });
  await openAs(page, origin, person.cookies, "/projects");
  await expect(projectsHeading(page)).toBeVisible();
  await page.getByRole("button", { name: "Create project" }).click();
  const field = page.getByLabel("Project name");
  await field.fill("Typed before the setting");
  await setRequired(origin, true);
  await page.getByRole("button", { name: "Create", exact: true }).click();
  const dialog = setupDialog(page);
  await expect(dialog).toBeVisible();
  await expect(page.locator('#root [role="alert"]').filter({ hasText: SETUP_REQUIRED })).toBeAttached();
  await expect(page.getByText("Project created.")).toHaveCount(0);
  await expect(field).toHaveValue("Typed before the setting");
  const listed = await owner.api.get(`${origin}/api/v1/projects`, { headers: APP });
  expect(listed.status(), "the project list read").toBe(200);
  const { projects } = await listed.json();
  // The list is an array, so a changed reply shape fails here instead of passing the name check by accident.
  expect(Array.isArray(projects), "the list holds an array of projects").toBe(true);
  expect(projects.some((project) => project.name === "Typed before the setting"), "the project was saved").toBe(false);
});

test("Set up, then free (D-19, ruling 4): completing set-up in the dialog closes it; another tab of the same browser shares the new cookie, closes its own dialog and keeps working; only the session in another browser ends and meets the session-ended dialog", async ({ page, playwright, browser }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await newAccount(origin, playwright, testInfo, "free");
  await setRequired(origin, true);
  await openAs(page, origin, person.cookies, "/projects");
  await expect(setupDialog(page)).toBeVisible();
  const second = await page.context().newPage();
  await second.goto(`${origin}/projects`);
  await expect(setupDialog(second)).toBeVisible();
  // Another browser, with a session of its own opened with the password alone, which has typed something.
  const elsewhere = await browser.newContext({ ignoreHTTPSErrors: true, baseURL: origin });
  try {
    const signIn = await elsewhere.request.post(`${origin}/api/v1/session/sign-in`, { headers: { origin, ...APP }, data: { email: person.email, password: PASSWORD } });
    expect(signIn.status(), "the other browser's sign-in").toBe(200);
    const far = await elsewhere.newPage();
    await far.goto(`${origin}/projects`);
    await expect(setupDialog(far)).toBeVisible();
    await setupDialog(far).getByLabel("Password", { exact: true }).fill("typed and not sent");

    await setUpIn(setupDialog(page));
    await expect(setupDialog(page)).toHaveCount(0);
    await expect(projectsHeading(page)).toBeVisible();
    // The other tab reads again on the first tab's message and is free, with no session-ended dialog.
    await expect(setupDialog(second)).toHaveCount(0);
    await expect(endedDialog(second)).toHaveCount(0);
    await expect(projectsHeading(second)).toBeVisible();
    expect((await second.request.get(`${origin}/api/v1/projects`, { headers: APP })).status(), "the other tab's next request").toBe(200);
    // The session in the other browser ended.
    await readSessionOn(far);
    await expect(endedDialog(far)).toBeVisible();
  } finally {
    await elsewhere.close();
  }
});

test("Turning off (supports 12): a confined account's dialog closes at the session read once the setting is turned off and the window regains focus", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await newAccount(origin, playwright, testInfo, "off");
  await setRequired(origin, true);
  await signInOnPage(page, origin, person.email);
  await expect(setupDialog(page)).toBeVisible();
  await setRequired(origin, false);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(setupDialog(page)).toHaveCount(0);
  await expect(projectsHeading(page)).toBeFocused();
});

test("Not required: with the setting off, accepting an invitation shows story 1.5's offer, and Skip for now reaches the app", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  const link = await invite(origin, { email: emailFor("notrequired", testInfo), name: nameFor("notrequired", testInfo), role: "standard" });
  await acceptOnPage(page, origin, link);
  await expect(page.getByRole("heading", { name: OFFER })).toBeVisible();
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(projectsHeading(page)).toBeVisible();
  await expect(setupDialog(page)).toHaveCount(0);
});

const NOT_CHECKED = "Whether two-step verification can be set up now could not be checked. Try again in a moment.";

for (const [availability, code] of [["no_key", "deployment_key_missing"], ["key_mismatch", "deployment_key_mismatch"]]) {
  test(`Key ${availability === "no_key" ? "missing" : "mismatched"} (SCRUM-321): with the setting on, the dialog says that set-up is not available in place of the steps; Try again says when there is no answer, and brings the steps once it is available; Sign out works (axe, phone width)`, async ({ page }, testInfo) => {
    const { origin } = server(testInfo);
    await setRequired(origin, true);
    const email = emailFor(`keyrefused-${availability}`, testInfo);
    const link = await invite(origin, { email, name: nameFor(`keyrefused-${availability}`, testInfo), role: "standard" });
    // The state read answers the key's state, as a mocked reply, until the test says otherwise.
    const state = (now) => ({ status: 200, contentType: "application/json", body: JSON.stringify({ enabled: false, recoveryCodesRemaining: 0, availability: now, email, required: true }) });
    let answer = (route) => route.fulfill(state(availability));
    await page.route((url) => url.pathname === STATE_PATH, (route) => answer(route));
    const starts = watchPosts(page, START_PATH);
    await acceptOnPage(page, origin, link);
    const dialog = setupDialog(page);
    const line = dialog.getByRole("alert");
    const again = dialog.getByRole("button", { name: "Try again" });
    await expect(line).toHaveText(REFUSALS[code].message);
    await expect(line).toBeFocused();
    await expect(dialog.getByText("but it cannot be set up now.")).toBeVisible();
    await expect(dialog.getByText("Set it up to continue."), "not asked for what cannot be done").toHaveCount(0);
    await expect(page.getByRole("heading", { name: OFFER })).toHaveCount(0);
    await expect(dialog.getByLabel("Password", { exact: true }), "no steps the server would refuse").toHaveCount(0);
    await expect(dialog.getByRole("button")).toHaveText(["Try again", "Sign out"]);
    await expectAccessible(page, '[data-testid="two-step-required"]');
    await expectSharedClasses(page, { within: "dialog.two-step-modal-backdrop" });
    const size = page.viewportSize();
    await page.setViewportSize({ width: 390, height: 844 });
    for (const part of [line, again, dialog.getByRole("button", { name: "Sign out" })]) await expect(part).toBeInViewport({ ratio: 1 });
    expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth), "no sideways scrolling at 390 px").toBe(true);
    await expectAccessible(page, '[data-testid="two-step-required"]');
    await page.screenshot({ path: testInfo.outputPath("unavailable-phone.png") });
    await page.setViewportSize(size);
    await page.screenshot({ path: testInfo.outputPath("unavailable.png") });

    // Still so: said again, and taking focus again. Pressed from the keyboard, so the button has focus in either browser.
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    answer = async (route) => { await held; await route.fulfill(state(availability)); };
    await again.focus();
    await page.keyboard.press("Enter");
    await expect(dialog.getByRole("button", { name: "Checking…" })).toBeFocused();
    release();
    await expect(line).toBeFocused();
    await expect(line).toHaveText(REFUSALS[code].message);
    await expect(again).toBeVisible();
    // No answer: the page does not know whether it is still so, and does not say it.
    answer = (route) => route.abort("connectionreset");
    await again.click();
    await expect(line).toHaveText(NOT_CHECKED);
    await expect(line).toBeFocused();
    await expect(dialog.getByText("cannot be set up"), "nor in the words above it").toHaveCount(0);
    // The key is back: the steps, from the first, with its field ready.
    answer = (route) => route.fulfill(state("available"));
    await again.click();
    await expect(dialog.getByLabel("Password", { exact: true })).toBeFocused();
    await expect(line).toHaveCount(0);
    expect(starts, "nothing was sent that would be refused").toEqual([]);
    await dialog.getByRole("button", { name: "Sign out" }).click();
    await expect(signInHeading(page)).toBeVisible();
  });
}

test("A late first state read (SCRUM-321): one answered before the steps were used, and coming after, does not take them away", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await setRequired(origin, true);
  const email = emailFor("latestate", testInfo);
  const link = await invite(origin, { email, name: nameFor("latestate", testInfo), role: "standard" });
  // The invitation page's own read, lost; then the dialog's, held until a step has been refused.
  let release;
  const held = new Promise((resolve) => { release = resolve; });
  let reads = 0;
  await page.route((url) => url.pathname === STATE_PATH, async (route) => {
    reads += 1;
    if (reads === 1) return route.abort();
    await held;
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ enabled: false, recoveryCodesRemaining: 0, availability: "no_key", email, required: true }) });
  });
  // Refused at once, with no slow hash: the held read must still be waiting when its answer is let through.
  const wrong = REFUSALS.two_step_password_wrong;
  await page.route((url) => url.pathname === START_PATH, (route) => route.fulfill({ status: wrong.status, contentType: "application/json", body: JSON.stringify({ error: { code: "two_step_password_wrong", message: wrong.message } }) }));
  await acceptOnPage(page, origin, link);
  const dialog = setupDialog(page);
  const password = dialog.getByLabel("Password", { exact: true });
  await password.fill("not this person's password");
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(REFUSALS.two_step_password_wrong.message);
  expect(reads).toBe(2);
  const answered = page.waitForResponse((response) => new URL(response.url()).pathname === STATE_PATH);
  release();
  await (await answered).finished();
  // The answer has reached the page once a later request of the page's has been answered too.
  await page.evaluate(() => fetch("/api/v1/status").then((reply) => reply.text()));
  await expect(password).toBeVisible();
  await expect(dialog.getByText("cannot be set up")).toHaveCount(0);
});

test("Try again while leaving, and once it is on (SCRUM-321): an answer that comes while the sign-out is being sent moves no focus; one that says it is already on says so, and the session read after it closes the dialog", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await setRequired(origin, true);
  const email = emailFor("lookagain", testInfo);
  const link = await invite(origin, { email, name: nameFor("lookagain", testInfo), role: "standard" });
  const state = (now) => ({ status: 200, contentType: "application/json", body: JSON.stringify({ enabled: false, recoveryCodesRemaining: 0, availability: "no_key", email, required: true, ...now }) });
  let answer = (route) => route.fulfill(state());
  await page.route((url) => url.pathname === STATE_PATH, (route) => answer(route));
  await acceptOnPage(page, origin, link);
  const dialog = setupDialog(page);
  // Not the sign-out's own line below.
  const line = dialog.locator(".two-step-modal-steps").getByRole("alert");
  const again = dialog.getByRole("button", { name: "Try again" });
  await expect(line).toHaveText(REFUSALS.deployment_key_missing.message);

  // Sign out not confirmed keeps the dialog; the held answer to Try again comes while Sign out is being sent.
  let releaseState;
  const heldState = new Promise((resolve) => { releaseState = resolve; });
  let releaseSignOut;
  const heldSignOut = new Promise((resolve) => { releaseSignOut = resolve; });
  answer = async (route) => { await heldState; await route.fulfill(state({ availability: "available" })); };
  await page.route((url) => url.pathname === "/api/v1/session/sign-out", async (route) => { await heldSignOut; await route.abort("connectionreset"); });
  await again.click();
  await dialog.getByRole("button", { name: "Sign out" }).focus();
  await page.keyboard.press("Enter");
  await expect(dialog.getByRole("button", { name: "Signing out…" })).toBeFocused();
  releaseState();
  await expect(again).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Signing out…" }), "focus stays where the person is").toBeFocused();
  await expect(dialog.getByLabel("Password", { exact: true })).toHaveCount(0);
  releaseSignOut();
  await expect(dialog.getByRole("button", { name: "Sign out" })).toBeVisible();

  // On already, while the session cannot be read: said, and the dialog stays.
  answer = (route) => route.fulfill(state({ enabled: true, recoveryCodesRemaining: 10, availability: "available" }));
  let sessionReads = 0;
  let lost = Infinity;
  await page.route((url) => url.pathname === SESSION_PATH, (route) => { sessionReads += 1; return sessionReads <= lost ? route.abort() : route.continue(); });
  await again.click();
  await expect(line).toHaveText(REFUSALS.two_step_already_on.message);
  await expect.poll(() => sessionReads, "read once more after the state's answer").toBeGreaterThanOrEqual(2);
  await expect(again).toBeVisible();
  // The read beside the state's is lost, the one after it is answered: set-up is no longer required, and the dialog closes.
  await setRequired(origin, false);
  sessionReads = 0;
  lost = 1;
  await again.click();
  await expect(dialog).toHaveCount(0);
  await expect(projectsHeading(page)).toBeVisible();
});

test("Key found missing by a step (SCRUM-321): when the state read was lost, the start's refusal takes the steps' place; Try again closes the dialog once the requirement is gone", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await setRequired(origin, true);
  const link = await invite(origin, { email: emailFor("keybystep", testInfo), name: nameFor("keybystep", testInfo), role: "standard" });
  await page.route((url) => url.pathname === STATE_PATH, (route) => route.abort());
  const { status, message } = REFUSALS.deployment_key_missing;
  await page.route((url) => url.pathname === START_PATH, (route) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ error: { code: "deployment_key_missing", message } }) }));
  await acceptOnPage(page, origin, link);
  const dialog = setupDialog(page);
  await dialog.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await dialog.getByRole("button", { name: "Continue" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(message);
  await expect(dialog.getByRole("alert")).toBeFocused();
  await expect(dialog.getByLabel("Password", { exact: true })).toHaveCount(0);
  await setRequired(origin, false);
  await dialog.getByRole("button", { name: "Try again" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(projectsHeading(page)).toBeVisible();
});

test("State read fails: with the setting on, an accept whose two-step state read is lost goes to the app, and the dialog opens", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await setRequired(origin, true);
  const link = await invite(origin, { email: emailFor("statelost", testInfo), name: nameFor("statelost", testInfo), role: "standard" });
  // The state read is lost on the network (a mocked route, not a held script).
  await page.route((url) => url.pathname === STATE_PATH, (route) => route.abort());
  await acceptOnPage(page, origin, link);
  await expect(setupDialog(page)).toBeVisible();
  expect(new URL(page.url()).pathname).not.toBe("/invite");
  await expect(page.getByRole("button", { name: "Skip for now" })).toHaveCount(0);
});

test("Offer hold (D-15, row 1050): the setting turned on while the offer's set-up shows its QR step leaves the offer in place, no new set-up starts, the confirm succeeds with the scanned code, and the recovery codes stay until their closing button, after which no dialog opens", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await newAccount(origin, playwright, testInfo, "hold", { twoStep: true });
  const reset = await owner.api.post(`${origin}/api/v1/accounts/two-step/reset`, {
    headers: { origin, ...APP }, data: { accountId: owner.accountId, userId: person.id },
  });
  expect(reset.status(), "the two-step reset through the API").toBe(200);
  const starts = watchPosts(page, START_PATH);
  // The page beneath's projects read is held until the requirement is on, then refused for it: the list
  // must read again once the person is released.
  let releaseProjects;
  const projectsReleased = new Promise((resolve) => { releaseProjects = resolve; });
  let projectsHeld = false;
  await page.route((url) => url.pathname === "/api/v1/projects", async (route) => {
    if (route.request().method() !== "GET" || projectsHeld) return route.fallback();
    projectsHeld = true;
    await projectsReleased;
    await route.fulfill({
      status: REFUSALS.two_step_setup_required.status, contentType: "application/json",
      body: JSON.stringify({ error: { code: "two_step_setup_required", message: REFUSALS.two_step_setup_required.message } }),
    });
  });
  const body = await signInOnPage(page, origin, person.email);
  expect(body.offerTwoStep).toBe(true);
  await expect.poll(() => projectsHeld, { message: "the list beneath asked for its projects" }).toBe(true);
  const offer = offerDialog(page);
  await expect(offer.getByRole("heading", { name: OFFER })).toBeFocused();
  await offer.getByRole("button", { name: "Set up two-step verification" }).click();
  await offer.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await offer.getByRole("button", { name: "Continue" }).click();
  await expect(offer.getByRole("heading", { name: "Scan this code with your authenticator app" })).toBeVisible();
  const key = await offer.getByTestId("two-step-key").textContent();
  // The setting turned on before the code is confirmed; the page learns of it at its next session read.
  await setRequired(origin, true);
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === SESSION_PATH && response.request().method() === "GET");
  await readSessionOn(page);
  expect((await (await read).json()).twoStepSetupRequired, "the read says set-up is owed").toBe(true);
  releaseProjects();
  await page.waitForTimeout(500);
  await expect(offer).toBeVisible();
  await expect(setupDialog(page)).toHaveCount(0);
  // Compared as a boolean, so a failure prints no authenticator key.
  await expect.poll(async () => (await offer.getByTestId("two-step-key").textContent()) === key, { message: "the scanned key is still shown" }).toBe(true);
  await offer.getByLabel("Code from the app").fill(currentCode(key).code);
  await offer.getByRole("button", { name: "Turn on" }).click();
  await expect(offer.getByRole("heading", { name: "Save your recovery codes" })).toBeVisible();
  // A session read now, on the new cookie, leaves the codes where they are.
  await readSessionOn(page);
  await page.waitForTimeout(500);
  await expect(offer.getByTestId("two-step-codes")).toBeVisible();
  await expect(setupDialog(page)).toHaveCount(0);
  // A count: each start's body holds the password, which a failure must not print.
  expect(starts.length, "no new set-up replaced the scanned one").toBe(1);
  await offer.getByRole("button", { name: "Continue to Site Survey Design" }).click();
  await expect(offer).toHaveCount(0);
  await expect(setupDialog(page)).toHaveCount(0);
  await expect(projectsHeading(page)).toBeVisible();
  // The page beneath read its projects again once released, so the list shows, not the refused read's failure.
  await expect(page.getByText("You have not been added to a project yet. Ask an administrator.", { exact: true })).toBeVisible();
  await expect(page.getByText("The projects could not be loaded. Check the connection and try again.", { exact: true })).toHaveCount(0);
  expect((await entryOf(origin, person.email)).twoStep, "two-step verification is on").toBe(true);
});

/** Brings the offer's set-up, after a sign-in, to its QR step; answers `{ offer, key, person }`. */
async function offerAtQrStep(page, playwright, testInfo, label) {
  const { origin } = server(testInfo);
  const person = await newAccount(origin, playwright, testInfo, label, { twoStep: true });
  const reset = await owner.api.post(`${origin}/api/v1/accounts/two-step/reset`, {
    headers: { origin, ...APP }, data: { accountId: owner.accountId, userId: person.id },
  });
  expect(reset.status(), "the two-step reset through the API").toBe(200);
  await signInOnPage(page, origin, person.email);
  const offer = offerDialog(page);
  await expect(offer).toBeVisible();
  await offer.getByRole("button", { name: "Set up two-step verification" }).click();
  await offer.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await offer.getByRole("button", { name: "Continue" }).click();
  await expect(offer.getByRole("heading", { name: "Scan this code with your authenticator app" })).toBeVisible();
  const key = await offer.getByTestId("two-step-key").textContent();
  return { offer, key, person, origin };
}

/** Records, from the first script on, whether an element with `testId` was ever in the page. */
async function watchTestId(page, testId) {
  await page.addInitScript((id) => {
    window.__seenIds = window.__seenIds ?? {};
    const check = () => { if (document.querySelector(`[data-testid="${id}"]`)) window.__seenIds[id] = true; };
    new MutationObserver(check).observe(document, { childList: true, subtree: true });
  }, testId);
}
const seenTestId = (page, testId) => page.evaluate((id) => window.__seenIds?.[id] === true, testId);

/**
 * Turns the requirement on and has the page read the session, proving that read said set-up is owed (as
 * "Offer hold" does). That proves the reply arrived, not that the page applied it, so it then waits a
 * moment, as "Offer hold" does, for the page to act on the reply before the test goes on.
 */
async function requirementReaches(page, origin) {
  await setRequired(origin, true);
  const read = page.waitForResponse((response) => new URL(response.url()).pathname === SESSION_PATH && response.request().method() === "GET");
  await readSessionOn(page);
  expect((await (await read).json()).twoStepSetupRequired, "the read says set-up is owed").toBe(true);
  await page.waitForTimeout(500);
}

test("Offer, closing button (D-15): with the requirement applied and the confirm done, pressing the closing button with no session read in between never draws the set-up-only dialog and focus goes to the page heading", async ({ page, playwright }, testInfo) => {
  await watchTestId(page, "two-step-required");
  const { offer, key, origin } = await offerAtQrStep(page, playwright, testInfo, "closing");
  await requirementReaches(page, origin);
  await expect(offer).toBeVisible();
  await offer.getByLabel("Code from the app").fill(currentCode(key).code);
  await offer.getByRole("button", { name: "Turn on" }).click();
  await expect(offer.getByRole("heading", { name: "Save your recovery codes" })).toBeVisible();
  await offer.getByRole("button", { name: "Continue to Site Survey Design" }).click();
  await expect(offer).toHaveCount(0);
  await expect(page.locator("#root h1")).toBeFocused();
  expect(await seenTestId(page, "two-step-required"), "the set-up-only dialog never appeared").toBe(false);
});

test("Offer, closing reads fail (D-15): when both of the closing button's session reads fail (exactly two are made) the codes stay; with the route removed a second press closes the offer", async ({ page, playwright }, testInfo) => {
  const { offer, key, origin } = await offerAtQrStep(page, playwright, testInfo, "closingfail");
  await requirementReaches(page, origin);
  await offer.getByLabel("Code from the app").fill(currentCode(key).code);
  await offer.getByRole("button", { name: "Turn on" }).click();
  await expect(offer.getByRole("heading", { name: "Save your recovery codes" })).toBeVisible();
  // Only the reads made after the press are counted: the route is set once the codes are on screen, and
  // nothing else (focus, visibility, a message) is triggered after it.
  let reads = 0;
  const readRoute = (url) => url.pathname === SESSION_PATH;
  await page.route(readRoute, (route) => {
    if (route.request().method() === "GET") reads += 1;
    return route.abort();
  });
  await offer.getByRole("button", { name: "Continue to Site Survey Design" }).click();
  await expect.poll(() => reads, { message: "the closing button's second read" }).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(800);
  expect(reads, "one read, then one more, and no third").toBe(2);
  await expect(offer.getByTestId("two-step-codes")).toBeVisible();
  await page.unroute(readRoute);
  await offer.getByRole("button", { name: "Continue to Site Survey Design" }).click();
  await expect(offer).toHaveCount(0);
  await expect(setupDialog(page)).toHaveCount(0);
});

test("Offer, closing first read fails (D-15): when only the first of the closing button's session reads fails, the second answers and the offer closes on the one press, with exactly two reads", async ({ page, playwright }, testInfo) => {
  const { offer, key, origin } = await offerAtQrStep(page, playwright, testInfo, "closingfirst");
  await requirementReaches(page, origin);
  await offer.getByLabel("Code from the app").fill(currentCode(key).code);
  await offer.getByRole("button", { name: "Turn on" }).click();
  await expect(offer.getByRole("heading", { name: "Save your recovery codes" })).toBeVisible();
  let reads = 0;
  await page.route((url) => url.pathname === SESSION_PATH, (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    reads += 1;
    return reads === 1 ? route.abort() : route.fallback();
  });
  await offer.getByRole("button", { name: "Continue to Site Survey Design" }).click();
  await expect(offer).toHaveCount(0);
  await expect(setupDialog(page)).toHaveCount(0);
  await expect(projectsHeading(page)).toBeVisible();
  expect(reads, "the first read failed and the second answered").toBe(2);
});

test("Offer, cancel (D-15): cancelling the offer's set-up after the requirement arrived opens the set-up-only dialog, with no offer and no Skip for now", async ({ page, playwright }, testInfo) => {
  const { offer, origin } = await offerAtQrStep(page, playwright, testInfo, "cancel");
  await requirementReaches(page, origin);
  await expect(offer).toBeVisible();
  await offer.getByRole("button", { name: "Cancel" }).click();
  await expect(setupDialog(page)).toBeVisible();
  await expect(offerDialog(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Skip for now" })).toHaveCount(0);
});

test("Offer state read (D-15): the requirement turned on while the offer's state read is held at the network opens the set-up-only dialog when it is released, and the offer never shows", async ({ page, playwright }, testInfo) => {
  const { origin } = server(testInfo);
  const person = await newAccount(origin, playwright, testInfo, "statehold", { twoStep: true });
  const reset = await owner.api.post(`${origin}/api/v1/accounts/two-step/reset`, {
    headers: { origin, ...APP }, data: { accountId: owner.accountId, userId: person.id },
  });
  expect(reset.status(), "the two-step reset through the API").toBe(200);
  await watchTestId(page, "two-step-offer");
  let held;
  let release;
  const reached = new Promise((resolve) => { held = resolve; });
  const released = new Promise((resolve) => { release = resolve; });
  await page.route((url) => url.pathname === STATE_PATH, async (route) => {
    held();
    await released;
    await route.fallback();
  });
  await signInOnPage(page, origin, person.email);
  await reached;
  await setRequired(origin, true);
  release();
  await expect(setupDialog(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Skip for now" })).toHaveCount(0);
  expect(await seenTestId(page, "two-step-offer"), "the offer never showed").toBe(false);
});

test("Invitation offer post (story 1.16, ruling 1): after the accept's own message, a set-up completed on the invitation page's offer posts session-changed exactly once", async ({ page }, testInfo) => {
  const { origin } = server(testInfo);
  await page.addInitScript(() => {
    window.__posts = [];
    if (typeof BroadcastChannel !== "function") return;
    const post = BroadcastChannel.prototype.postMessage;
    BroadcastChannel.prototype.postMessage = function postMessage(data) {
      window.__posts.push(JSON.stringify(data));
      return post.call(this, data);
    };
  });
  const link = await invite(origin, { email: emailFor("invoffer", testInfo), name: nameFor("invoffer", testInfo), role: "standard" });
  await acceptOnPage(page, origin, link);
  await expect(page.getByRole("heading", { name: OFFER })).toBeVisible();
  // The accept's own (SCRUM-297).
  const changed = JSON.stringify({ kind: "session-changed" });
  expect(await page.evaluate(() => window.__posts)).toEqual([changed]);
  await page.getByRole("button", { name: "Set up two-step verification" }).click();
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Scan this code with your authenticator app" })).toBeVisible();
  const key = await page.getByTestId("two-step-key").textContent();
  await page.getByLabel("Code from the app").fill(currentCode(key).code);
  await page.getByRole("button", { name: "Turn on" }).click();
  await expect(page.getByRole("heading", { name: "Save your recovery codes" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__posts)).toEqual([changed, changed]);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.__posts)).toHaveLength(2);
});
