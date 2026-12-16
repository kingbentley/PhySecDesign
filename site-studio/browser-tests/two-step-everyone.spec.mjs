import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { REFUSALS } from "../shared/refusal.ts";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { expectSharedClasses } from "./shared-classes.mjs";
import { emailFor as emailForSpec, expectAccessible, turnOnThroughApi } from "./two-step-helpers.mjs";

// "Require two-step verification" for everyone (story 1.16, spec 3; D-3, D-10, D-12 to D-14, D-17,
// D-20; criteria 1, 5 and 11, supporting 7, 8, 9 and 10), against the real built Worker, on each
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
  const saves = watchPosts(page, SIGN_IN_SAVE);
  await requireField(page).check();
  // Another entered value in the same save, and Save pressed from the keyboard.
  await page.getByLabel("Invitations last", { exact: true }).fill("3");
  await saveIn(page, "Sign-in").focus();
  await page.keyboard.press("Enter");
  await expect(statusOf(page, "Sign-in")).toHaveText(SELF_REQUIRED);
  await expect(requireField(page)).toBeChecked();
  await expect(page.getByLabel("Invitations last", { exact: true })).toHaveValue("3");
  await expect(saveIn(page, "Sign-in")).toBeFocused();
  expect(saves).toHaveLength(1);
  const stored = (await readSettings(origin)).signIn;
  expect(stored.requireTwoStep, "nothing was stored").toBe(false);
  expect(stored.invitationDays, "the other value was not stored").toBe(7);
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
