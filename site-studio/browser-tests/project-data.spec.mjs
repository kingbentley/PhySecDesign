import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import {
  DEMO_PROJECT_NAME, PROJECT_DATABASE, REVIEW_OWNER_PREFIX, SECOND, readProjectData, renameDraft, secondServerAdministrator, secondServerProjects,
  setUpSecondServer, signInThroughApi,
} from "./project-test-helpers.mjs";
import { completeSetupThroughApi, emailFor as emailForSpec, expectAccessible } from "./two-step-helpers.mjs";

// The browser's project data and the claim (story 1.7, spec 4; criterion 6; D-4, CA-49) against the
// real built Worker. Every real project is made on each project's second sign-in server (D-11), as
// SECOND; the "other account" is an administrator invited there by SECOND, so both may open the
// project. IndexedDB and localStorage are read in the page (`readProjectData`). A claim failure is
// caused by an init script that makes `indexedDB.open` throw; a blocked claim by another tab of the
// origin holding the database open at version 1. Every password here is made up for the test; none
// is printed.

// Serial, as each server holds one installation; each sign-in runs a deliberately slow hash.
test.describe.configure({ mode: "serial", timeout: 120_000 });

const APP = { "x-site-survey-design": "1" };
const PASSWORD = "a project data tester's long passphrase";
const CLAIM_FAILED = "Project data in this browser could not be checked, so the project was not opened. Try again, or check that this browser allows sites to store data.";
const CLAIM_BLOCKED = "Project data in this browser could not be checked, so the project was not opened. Close other tabs of Site Survey Design and try again.";
const OPENING = "Opening the project…";
const REVIEW_KEY = `${REVIEW_OWNER_PREFIX}project-1:revision-1`;

const servers = (testInfo) => signInServers(testInfo.project.name);
const emailFor = (label, testInfo) => emailForSpec(label, testInfo, "projectdata");
const prototype = (page) => page.locator(".studio-label");
const draftName = (page) => page.locator(".breadcrumb strong");
const signInHeading = (page) => page.getByRole("heading", { name: `Sign in to ${SECOND.installationName}` });

/** Signs in on the full sign-in page now shown. */
async function fillSignIn(page, who) {
  await expect(signInHeading(page)).toBeVisible();
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** The account the browser context's session shows, through the API (the page's cookies). */
async function accountIdOf(page, origin) {
  const reply = await page.request.get(`${origin}/api/v1/session`, { headers: APP });
  return (await reply.json()).accountId;
}

/** Signs out through the account menu: the full sign-in page at the same address, with no reload. */
async function signOutFromMenu(page) {
  await page.locator(".account-trigger").click();
  await expect(page.getByRole("group", { name: "Account" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(signInHeading(page)).toBeVisible();
}

/** A project on the second server, an invited administrator ("the other account") there, and the browser at the project's address signed in as SECOND with a draft named `named`. */
async function editedAsSecond({ page, playwright }, testInfo, label, named) {
  const [, second] = servers(testInfo);
  const [project] = await secondServerProjects(playwright, second.origin, [`Data ${label}`]);
  const other = await secondServerAdministrator(playwright, second.origin, { email: emailFor(label, testInfo), name: `Other ${label}`, password: PASSWORD });
  await page.goto(`${second.origin}/projects/${project.id}`);
  await fillSignIn(page, SECOND);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await renameDraft(page, named);
  await expect(draftName(page)).toHaveText(named);
  await expect.poll(async () => (await readProjectData(page)).draftName, { message: "the draft autosaved" }).toBe(named);
  return { second, project, other, secondId: await accountIdOf(page, second.origin) };
}

test.beforeEach(async ({ request }, testInfo) => {
  const [first, second] = servers(testInfo);
  await completeSetupThroughApi(request, first);
  await setUpSecondServer(request, second);
});

test("Other account: SECOND edits a project and signs out; another account signing in at its address finds no SECOND draft and no review owner key once the project shows, and sees the demo project (criterion 6; axe; the project shows only after the claim, as the Claim fails test proves)", async ({ page, playwright }, testInfo) => {
  const { project, other } = await editedAsSecond({ page, playwright }, testInfo, "other", "Second's private drawings");
  await page.evaluate((key) => localStorage.setItem(key, "an owner key a review link left"), REVIEW_KEY);
  await signOutFromMenu(page);
  // Signed out, nothing was cleared (sign-out clears nothing, D-4).
  expect((await readProjectData(page)).draftName).toBe("Second's private drawings");
  // A full page load as the other account, at the project's address.
  await page.reload();
  await fillSignIn(page, other);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await expect(page).toHaveTitle(`${project.name} · Site Survey Design`);
  await expect(draftName(page)).toHaveText(DEMO_PROJECT_NAME);
  const otherId = await accountIdOf(page, servers(testInfo)[1].origin);
  const data = await readProjectData(page);
  expect(data.owner, "the data claimed for the other account").toBe(otherId);
  expect(data.draftName, "no SECOND draft").not.toBe("Second's private drawings");
  expect(data.reviewKeys, "no review owner key").toEqual([]);
  // The prototype's own header has colour-contrast failures of its own (`App.jsx`, unchanged here; build record), so axe checks the account menu in it.
  await expectAccessible(page, ".account-menu");
});

test("Same account: SECOND edits, signs out and signs in again at the project's address: the draft is kept (criterion 6)", async ({ page, playwright }, testInfo) => {
  const { secondId } = await editedAsSecond({ page, playwright }, testInfo, "same", "Kept across sign-ins");
  await signOutFromMenu(page);
  await page.reload();
  await fillSignIn(page, SECOND);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await expect(draftName(page)).toHaveText("Kept across sign-ins");
  const data = await readProjectData(page);
  expect(data).toMatchObject({ owner: secondId, draftName: "Kept across sign-ins" });
});

test("In-place other account: SECOND signs out at a project's address and the other account signs in without a reload; the prototype mounts only after the other account's claim, with no SECOND draft (D-4, review finding A10)", async ({ page, playwright }, testInfo) => {
  const { project, other } = await editedAsSecond({ page, playwright }, testInfo, "inplace", "Not for the next account");
  await page.evaluate(() => { window.__samePage = true; });
  await signOutFromMenu(page);
  await expect(page).toHaveURL(new RegExp(`/projects/${project.id}$`));
  await fillSignIn(page, other);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await expect(draftName(page)).toHaveText(DEMO_PROJECT_NAME);
  expect(await page.evaluate(() => window.__samePage), "no reload").toBe(true);
  const otherId = await accountIdOf(page, servers(testInfo)[1].origin);
  const data = await readProjectData(page);
  expect(data.owner).toBe(otherId);
  expect(data.draftName).not.toBe("Not for the next account");
  // The other account's edits are saved: its claim made it the owner.
  await renameDraft(page, "The other account's drawings");
  await expect.poll(async () => (await readProjectData(page)).draftName).toBe("The other account's drawings");
});

test("Write-back: tab 1 shows SECOND's project with its reload blocked; tab 2 signs in as another account; tab 1's next autosave writes nothing and shows Local save failed; a visibility read then reloads tab 1 as the other account (criterion 6; D-4, review finding A9)", async ({ page, context, playwright }, testInfo) => {
  // Tab 1 hears no other tab: its BroadcastChannel is a stub, and it is kept visible (no visibility
  // change), so nothing reloads it before its write. `location.reload` cannot be replaced in a page
  // (its Location members are unforgeable), so the stub of the channel and the absence of a
  // visibility change are what keep it from reloading; the test checks it did not.
  await page.addInitScript(() => {
    window.BroadcastChannel = class {
      postMessage() {}
      addEventListener() {}
      removeEventListener() {}
      close() {}
    };
  });
  const { second, project, other } = await editedAsSecond({ page, playwright }, testInfo, "writeback", "Second's last drawings");
  await page.evaluate(() => { window.__tabOne = true; });
  const tab2 = await context.newPage();
  await tab2.goto(`${second.origin}/projects/${project.id}`);
  await expect(prototype(tab2)).toHaveText("Site Survey Design");
  await signOutFromMenu(tab2);
  await fillSignIn(tab2, other);
  await expect(prototype(tab2)).toHaveText("Site Survey Design");
  const otherId = await accountIdOf(tab2, second.origin);
  expect((await readProjectData(tab2)).owner).toBe(otherId);
  // Tab 1, still showing SECOND's project, edits; past the 350 ms autosave its write is refused.
  expect(await page.evaluate(() => window.__tabOne), "tab 1 not reloaded").toBe(true);
  await renameDraft(page, "Written back after the claim");
  await expect(draftName(page)).toHaveText("Written back after the claim");
  await expect(page.getByRole("alert").filter({ hasText: "Local save failed" })).toBeVisible();
  const data = await readProjectData(tab2);
  expect(data.owner, "IndexedDB still the other account's").toBe(otherId);
  expect(data.draftName, "no SECOND draft written back").not.toBe("Written back after the claim");
  expect(data.draftName).not.toBe("Second's last drawings");
  // A visibility read in tab 1 finds the other account and reloads it as that account.
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  // An evaluate that meets the reload itself fails; it counts as not reloaded yet, and is asked again.
  await expect.poll(() => page.evaluate(() => window.__tabOne === true).catch(() => "reloading")).toBe(false);
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await expect(draftName(page)).not.toHaveText("Written back after the claim");
  await tab2.close();
});

test("Session read fails: a load whose session read answers 500 shows Sign-in cannot be checked and clears nothing; Try again opens the project with the draft kept (criterion 6, D-4)", async ({ page, playwright }, testInfo) => {
  const { secondId } = await editedAsSecond({ page, playwright }, testInfo, "unread", "Not cleared on a failed read");
  await page.evaluate((key) => localStorage.setItem(key, "an owner key a review link left"), REVIEW_KEY);
  const sessionPath = (url) => new URL(url).pathname === "/api/v1/session";
  await page.route(sessionPath, (route) => route.fulfill({ status: 500, body: "" }));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Sign-in cannot be checked" })).toBeVisible();
  const data = await readProjectData(page);
  expect(data).toEqual({ owner: secondId, draftName: "Not cleared on a failed read", reviewKeys: [REVIEW_KEY] });
  await page.unroute(sessionPath);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await expect(draftName(page)).toHaveText("Not cleared on a failed read");
  // The claim for the same account kept the draft and swept the review owner keys (D-4).
  expect(await readProjectData(page)).toEqual({ owner: secondId, draftName: "Not cleared on a failed read", reviewKeys: [] });
});

test("Claim fails: with indexedDB.open failing, the project page shows the claim failure line with Try again and the account menu, and the prototype is not mounted; Try again recovers (criterion 6; D-4, D-8; axe)", async ({ page, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const [project] = await secondServerProjects(playwright, second.origin, ["Data claim fails"]);
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) {
      if (sessionStorage.getItem("test-fail-idb") === "1") throw new DOMException("Refused by the test.", "UnknownError");
      return open.apply(this, args);
    };
  });
  await signInThroughApi(page.context(), second.origin, SECOND);
  await page.goto(`${second.origin}/`);
  await page.evaluate(() => sessionStorage.setItem("test-fail-idb", "1"));
  await page.goto(`${second.origin}/projects/${project.id}`);
  await expect(page.getByText(CLAIM_FAILED)).toBeVisible();
  const tryAgain = page.getByRole("button", { name: "Try again" });
  await expect(tryAgain).toBeVisible();
  await expect(prototype(page)).toHaveCount(0);
  await expect(page.getByText(OPENING)).toHaveCount(0);
  // The header keeps the brand and the account menu, with Projects and Sign out (D-8).
  await page.locator(".account-trigger").click();
  await expect(page.getByRole("group", { name: "Account" }).getByRole("link", { name: "Projects" })).toHaveAttribute("href", "/projects");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press("Escape");
  // Still failing: the line stays, and the prototype is still not mounted.
  await tryAgain.click();
  await expect(page.getByText(CLAIM_FAILED)).toBeVisible();
  await expect(prototype(page)).toHaveCount(0);
  await page.evaluate(() => sessionStorage.removeItem("test-fail-idb"));
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await expect(page.getByText(CLAIM_FAILED)).toHaveCount(0);
});

test("Claim blocked: another tab holding the project data open at version 1 blocks the upgrade, and the project page shows the blocked line; Try again after that tab lets go opens the project (D-4; axe)", async ({ page, context, playwright }, testInfo) => {
  const [, second] = servers(testInfo);
  const [project] = await secondServerProjects(playwright, second.origin, ["Data claim blocked"]);
  await signInThroughApi(context, second.origin, SECOND);
  // A tab of the same origin, on a page that is not the app, opens the database at version 1 and does
  // not let go when asked to upgrade, as a tab of a pre-1.7 build that never closes would.
  const holder = await context.newPage();
  await holder.goto(`${second.origin}/api/v1/setup/state`);
  await holder.evaluate((database) => new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts");
    request.onsuccess = () => { window.__held = request.result; resolve(); };
    request.onerror = () => reject(request.error);
  }), PROJECT_DATABASE);
  await page.goto(`${second.origin}/projects/${project.id}`);
  await expect(page.getByText(CLAIM_BLOCKED)).toBeVisible();
  await expect(prototype(page)).toHaveCount(0);
  await expect(page.locator(".account-trigger")).toBeVisible();
  await expectAccessible(page);
  // Try again while that tab still holds the data: the blocked line and its Try again stay, with focus
  // on it, rather than "Opening the project…" with no way on (pull request 18, review round 1).
  await page.getByRole("button", { name: "Try again" }).click();
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 500)));
  await expect(page.getByText(OPENING)).toHaveCount(0);
  await expect(page.getByText(CLAIM_BLOCKED)).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeFocused();
  await expect(prototype(page)).toHaveCount(0);
  await holder.evaluate(() => window.__held.close());
  await holder.close();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(prototype(page)).toHaveText("Site Survey Design");
});

test("Back again in place: SECOND signs out in tab 1; tab 2 signs in as another account, which claims the data; SECOND signing in again in tab 1 without a reload claims it back, and its edits are saved (D-4; review round 1, B1)", async ({ page, context, playwright }, testInfo) => {
  // Tab 1 hears no other tab, so it stays on the sign-in page while tab 2 signs in.
  await page.addInitScript(() => {
    window.BroadcastChannel = class {
      postMessage() {}
      addEventListener() {}
      removeEventListener() {}
      close() {}
    };
  });
  const { second, project, other, secondId } = await editedAsSecond({ page, playwright }, testInfo, "backagain", "Second's first drawings");
  await page.evaluate(() => { window.__tabOne = true; });
  await signOutFromMenu(page);
  const tab2 = await context.newPage();
  await tab2.goto(`${second.origin}/projects/${project.id}`);
  await fillSignIn(tab2, other);
  await expect(prototype(tab2)).toHaveText("Site Survey Design");
  expect((await readProjectData(tab2)).owner).toBe(await accountIdOf(tab2, second.origin));
  await tab2.close();
  await fillSignIn(page, SECOND);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  expect(await page.evaluate(() => window.__tabOne), "no reload").toBe(true);
  await renameDraft(page, "Second's drawings after coming back");
  await expect.poll(async () => (await readProjectData(page)).draftName).toBe("Second's drawings after coming back");
  expect((await readProjectData(page)).owner).toBe(secondId);
  await expect(page.getByRole("alert").filter({ hasText: "Local save failed" })).toHaveCount(0);
});

test("Back again from the dialog: SECOND's session ends while tab 1 shows its project; tab 2 signs in as another account, which claims the data, and signs out; SECOND signing in again in tab 1's session-ended dialog claims it back, the page under the dialog stays, and its edits are saved (D-4; pull request 18, review round 1)", async ({ page, context, playwright }, testInfo) => {
  // Tab 1 hears no other tab, so only its own visibility read finds the session ended.
  await page.addInitScript(() => {
    window.BroadcastChannel = class {
      postMessage() {}
      addEventListener() {}
      removeEventListener() {}
      close() {}
    };
  });
  const { second, project, other, secondId } = await editedAsSecond({ page, playwright }, testInfo, "dialogback", "Second's drawings before the dialog");
  await page.evaluate(() => { window.__tabOne = true; });
  const tab2 = await context.newPage();
  await tab2.goto(`${second.origin}/projects/${project.id}`);
  await expect(prototype(tab2)).toHaveText("Site Survey Design");
  await signOutFromMenu(tab2);
  await fillSignIn(tab2, other);
  await expect(prototype(tab2)).toHaveText("Site Survey Design");
  const otherId = await accountIdOf(tab2, second.origin);
  // The other account's claim cleared SECOND's draft (its prototype then autosaves the demo project).
  const claimed = await readProjectData(tab2);
  expect(claimed.owner).toBe(otherId);
  expect(claimed.draftName).not.toBe("Second's drawings before the dialog");
  await signOutFromMenu(tab2);
  await tab2.close();
  // A visibility read in tab 1 finds the session signed out: the session-ended dialog over the project.
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Email").fill(SECOND.email);
  await dialog.getByLabel("Password").fill(SECOND.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  expect(await page.evaluate(() => window.__tabOne), "no reload").toBe(true);
  // The page under the dialog stayed: the prototype still shows the draft it held in memory.
  await expect(draftName(page)).toHaveText("Second's drawings before the dialog");
  await expect.poll(async () => (await readProjectData(page)).owner, { message: "claimed back for SECOND" }).toBe(secondId);
  await renameDraft(page, "Second's drawings after the dialog");
  await expect.poll(async () => (await readProjectData(page)).draftName).toBe("Second's drawings after the dialog");
  expect((await readProjectData(page)).owner).toBe(secondId);
  await expect(page.getByRole("alert").filter({ hasText: "Local save failed" })).toHaveCount(0);
});
