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
  // The claim for the same account kept the draft and, the owner unchanged, the review owner key
  // (D-4 as amended on 2026-11-30, pull request 18 review round 2).
  expect(await readProjectData(page)).toEqual({ owner: secondId, draftName: "Not cleared on a failed read", reviewKeys: [REVIEW_KEY] });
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

// Pull request 18, review rounds 1 and 2: signing in again in the session-ended dialog (D-4).

/** Makes IndexedDB opens wait while `window.__holdOpens` is set, until `window.__releaseOpens()`; the app's own connection, already open, is not affected. */
async function holdIndexedDbOpens(page) {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    const held = [];
    window.__holdOpens = false;
    window.__heldOpens = () => held.length;
    window.__releaseOpens = () => {
      window.__holdOpens = false;
      for (const run of held.splice(0)) run();
    };
    IDBFactory.prototype.open = function (...args) {
      if (!window.__holdOpens) return open.apply(this, args);
      const factory = this;
      const request = {};
      let real = null;
      Object.defineProperty(request, "result", { get: () => real?.result });
      Object.defineProperty(request, "error", { get: () => real?.error ?? null });
      held.push(() => {
        real = open.apply(factory, args);
        for (const type of ["upgradeneeded", "blocked", "error", "success"]) real[`on${type}`] = (event) => request[`on${type}`]?.(event);
      });
      return request;
    };
  });
}

/** Records, in the page, each text the prototype's save status shows from now on (`window.__statuses`). */
function watchSaveStatus(page) {
  return page.evaluate(() => {
    const status = document.querySelector(".draft-status");
    window.__statuses = [status.textContent];
    new MutationObserver(() => {
      const text = status.textContent;
      if (window.__statuses.at(-1) !== text) window.__statuses.push(text);
    }).observe(status, { subtree: true, childList: true, characterData: true });
  });
}

/**
 * Tab 1 shows SECOND's project with a draft named `named`, hearing no other tab. With `otherClaims`,
 * tab 2 then signs in as the other account (whose claim clears SECOND's draft) and signs out; else
 * it only signs out. A visibility read in tab 1 then finds the session ended: the dialog over the
 * page. With `beforeDialog`, it runs in tab 1 just before that read.
 */
async function endedInTabOne({ page, context, playwright }, testInfo, label, named, { otherClaims, beforeDialog } = {}) {
  await page.addInitScript(() => {
    window.BroadcastChannel = class {
      postMessage() {}
      addEventListener() {}
      removeEventListener() {}
      close() {}
    };
  });
  const edited = await editedAsSecond({ page, playwright }, testInfo, label, named);
  await page.evaluate(() => { window.__tabOne = true; });
  const tab2 = await context.newPage();
  await tab2.goto(`${edited.second.origin}/projects/${edited.project.id}`);
  await expect(prototype(tab2)).toHaveText("Site Survey Design");
  await signOutFromMenu(tab2);
  let otherId = null;
  if (otherClaims) {
    await fillSignIn(tab2, edited.other);
    await expect(prototype(tab2)).toHaveText("Site Survey Design");
    otherId = await accountIdOf(tab2, edited.second.origin);
    // The other account's claim cleared SECOND's draft (its prototype then autosaves the demo project).
    const claimed = await readProjectData(tab2);
    expect(claimed.owner).toBe(otherId);
    expect(claimed.draftName).not.toBe(named);
    await signOutFromMenu(tab2);
  }
  await tab2.close();
  await beforeDialog?.();
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const dialog = page.getByRole("dialog", { name: "Your session has ended" });
  await expect(dialog).toBeVisible();
  return { ...edited, otherId, dialog };
}

/** Signs in as `who` in the session-ended dialog, and waits for it to close. */
async function signInInDialog(dialog, who) {
  await dialog.getByLabel("Email").fill(who.email);
  await dialog.getByLabel("Password").fill(who.password);
  await dialog.getByRole("button", { name: "Sign in" }).click();
  await expect(dialog).toHaveCount(0);
}

test("Back again from the dialog: SECOND's session ends while tab 1 shows its project; tab 2 signs in as another account, which claims the data, and signs out; SECOND signing in again in tab 1's dialog claims it back, the page under the dialog stays, and its drawings are written again with no edit, showing saved only after that write, so a reload still shows them (D-4; pull request 18, review rounds 1 and 2)", async ({ page, context, playwright }, testInfo) => {
  const named = "Second's drawings before the dialog";
  const { secondId, dialog } = await endedInTabOne({ page, context, playwright }, testInfo, "dialogback", named, { otherClaims: true });
  await watchSaveStatus(page);
  await signInInDialog(dialog, SECOND);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  expect(await page.evaluate(() => window.__tabOne), "no reload").toBe(true);
  // The page under the dialog stayed: the prototype still shows the draft it held in memory.
  await expect(draftName(page)).toHaveText(named);
  // With no edit, the drawings are written to the claimed data: the status goes to Saving… after the
  // claim, and says saved again only once that write is done.
  await expect.poll(() => page.evaluate(() => window.__statuses), { message: "Saving… after the claim" }).toContain("Saving…");
  await expect(page.locator(".draft-status")).toHaveText("Saved locally");
  expect(await readProjectData(page)).toMatchObject({ owner: secondId, draftName: named });
  const statuses = await page.evaluate(() => window.__statuses);
  expect(statuses.at(-1), statuses.join(" → ")).toBe("Saved locally");
  await expect(page.getByRole("alert").filter({ hasText: "Local save failed" })).toHaveCount(0);
  await page.reload();
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await expect(draftName(page)).toHaveText(named);
});

test("Edit during the claim: in tab 1's session-ended dialog SECOND signs in again while the claim back from another account is held; an edit made meanwhile waits rather than failing, and is saved once the claim completes (D-4; pull request 18, review round 2)", async ({ page, context, playwright }, testInfo) => {
  await holdIndexedDbOpens(page);
  const { secondId, dialog } = await endedInTabOne({ page, context, playwright }, testInfo, "duringclaim", "Second's drawings before the claim", { otherClaims: true });
  await page.evaluate(() => { window.__holdOpens = true; });
  await signInInDialog(dialog, SECOND);
  await expect.poll(() => page.evaluate(() => window.__heldOpens()), { message: "the claim's open is held" }).toBe(1);
  // The prototype stays mounted while the claim is pending; an edit is made then.
  await renameDraft(page, "Edited while the claim was held");
  await expect(draftName(page)).toHaveText("Edited while the claim was held");
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 1500))); // well past the 350 ms autosave
  await expect(page.getByRole("alert").filter({ hasText: "Local save failed" })).toHaveCount(0);
  await expect(page.locator(".draft-status")).toHaveText("Saving…");
  await page.evaluate(() => window.__releaseOpens());
  await expect(page.locator(".draft-status")).toHaveText("Saved locally");
  expect(await readProjectData(page)).toMatchObject({ owner: secondId, draftName: "Edited while the claim was held" });
  await expect(page.getByRole("alert").filter({ hasText: "Local save failed" })).toHaveCount(0);
});

/**
 * Counts, in the page, the closes of IndexedDB connections opened after `window.__watchOpens` is set
 * (`window.__closes`). A claim opens its own connection and closes it as it finishes, after any
 * removal of the review owner keys; connections opened before (the prototype's) are not counted, so a
 * count that rises after a sign-in marks that claim finished (review round 3).
 */
async function countIndexedDbCloses(page) {
  await page.addInitScript(() => {
    const open = IDBFactory.prototype.open;
    const close = IDBDatabase.prototype.close;
    const watched = new WeakSet();
    window.__watchOpens = false;
    window.__closes = 0;
    IDBFactory.prototype.open = function (...args) {
      const request = open.apply(this, args);
      if (window.__watchOpens) request.addEventListener("success", () => watched.add(request.result));
      return request;
    };
    IDBDatabase.prototype.close = function (...args) {
      if (watched.has(this)) window.__closes += 1;
      return close.apply(this, args);
    };
  });
}

test("Review key: SECOND signing in again in tab 1's session-ended dialog keeps a review owner key, the data's owner unchanged; then the other account signing in removes it (D-4 as amended on 2026-11-30; pull request 18, review rounds 2 and 3)", async ({ page, context, playwright }, testInfo) => {
  await countIndexedDbCloses(page);
  const { second, secondId, other, dialog } = await endedInTabOne({ page, context, playwright }, testInfo, "reviewkey", "Second's drawings with a review link", {
    beforeDialog: () => page.evaluate((key) => localStorage.setItem(key, "an owner key a review link left"), REVIEW_KEY),
  });
  const closesBefore = await page.evaluate(() => { window.__watchOpens = true; return window.__closes; });
  await signInInDialog(dialog, SECOND);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  // Read only once the claim back has finished (its connection closed), so a late removal would show.
  await expect.poll(() => page.evaluate(() => window.__closes), { message: "the claim back finished" }).toBeGreaterThan(closesBefore);
  expect(await readProjectData(page)).toEqual({ owner: secondId, draftName: "Second's drawings with a review link", reviewKeys: [REVIEW_KEY] });
  // Another account's claim changes the owner, and removes it.
  await signOutFromMenu(page);
  await fillSignIn(page, other);
  await expect(page.getByTestId("account-name")).toHaveText(other.name);
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await expect.poll(async () => (await readProjectData(page)).reviewKeys).toEqual([]);
  expect((await readProjectData(page)).owner).toBe(await accountIdOf(page, second.origin));
});

test("Sweep fails after the clear: in tab 1's session-ended dialog SECOND signs in again; the claim back clears the other account's draft and then fails to remove a review owner key; the drawings tab 1 held are written anyway, and Try again opens them with the key removed (D-4; pull request 18, review round 3)", async ({ page, context, playwright }, testInfo) => {
  // The first removal of a review owner key after `window.__failReviewRemoval` is set throws.
  await page.addInitScript((prefix) => {
    const removeItem = Storage.prototype.removeItem;
    window.__failReviewRemoval = false;
    Storage.prototype.removeItem = function (key) {
      if (window.__failReviewRemoval && typeof key === "string" && key.startsWith(prefix)) {
        window.__failReviewRemoval = false;
        throw new DOMException("Refused by the test.", "SecurityError");
      }
      return removeItem.call(this, key);
    };
  }, REVIEW_OWNER_PREFIX);
  const named = "Second's drawings kept through a failed removal";
  const { secondId, dialog } = await endedInTabOne({ page, context, playwright }, testInfo, "sweepfails", named, {
    otherClaims: true,
    beforeDialog: () => page.evaluate((key) => localStorage.setItem(key, "an owner key a review link left"), REVIEW_KEY),
  });
  await page.evaluate(() => { window.__failReviewRemoval = true; });
  await signInInDialog(dialog, SECOND);
  // The claim failed after its clear: the page shows the claim failure line, not the prototype.
  await expect(page.getByText(CLAIM_FAILED)).toBeVisible();
  await expect(prototype(page)).toHaveCount(0);
  // Yet the drawings tab 1 held were written to the data, now SECOND's; the key is still there.
  await expect.poll(async () => (await readProjectData(page)).draftName, { message: "the drawings written after the clear" }).toBe(named);
  expect(await readProjectData(page)).toEqual({ owner: secondId, draftName: named, reviewKeys: [REVIEW_KEY] });
  // Try again finishes the owed removal and opens the drawings.
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(prototype(page)).toHaveText("Site Survey Design");
  await expect(draftName(page)).toHaveText(named);
  expect(await readProjectData(page)).toEqual({ owner: secondId, draftName: named, reviewKeys: [] });
});
