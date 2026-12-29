import { expect, test } from "@playwright/test";
import { openInvitePanel, invitePanel } from "./invite-helpers.mjs";
import { signInServers } from "./playwright.config.mjs";
import { SECOND, person, secondServerProjects, setUpSecondServer, signInThroughApi } from "./project-test-helpers.mjs";
import { emailFor as emailForSpec } from "./two-step-helpers.mjs";

// Gaps of story 1.5 row 48 (SCRUM-294): the dialogs' Tab trap from something after the last item that Tab does not reach
// (`afterLast`, in src/ui/PanelDialog.jsx and src/ui/ModalDialog.jsx; no screen has such an element today, so the test
// adds one), and the invite panel's section line, whose focus must come from a layout effect. The panel's own keys
// are covered by users-invite.spec.mjs (Escape and the wraps) and session-in-place.spec.mjs (under the ended dialog).

test.describe.configure({ mode: "serial", timeout: 150_000 });

const INVITE_PATH = "/api/v1/invitations";
const GONE_LINE = "Not saved: one of the chosen projects is no longer on this installation. The list was read again.";
const servers = (testInfo) => signInServers(testInfo.project.name);
const endedDialog = (page) => page.getByRole("dialog", { name: "Your session has ended" });

/** Adds, after everything in `selector`, an element that takes focus by script and is not in the Tab order, and focuses it. */
async function focusAfterTheLastItem(page, selector) {
  const added = await page.evaluate((found) => {
    const extra = document.createElement("p");
    extra.tabIndex = -1;
    extra.textContent = "After the last item";
    document.querySelector(found).append(extra);
    extra.focus();
    return document.activeElement === extra;
  }, selector);
  expect(added, "the added element has focus").toBe(true);
}

async function openUsersAsAdministrator(page, testInfo) {
  const { origin } = servers(testInfo)[1];
  await signInThroughApi(page.context(), origin, SECOND);
  await page.goto(`${origin}/administration/users`);
}

test.beforeEach(async ({ request }, testInfo) => {
  await setUpSecondServer(request, servers(testInfo)[1]);
});

test("a panel (Invite a person): Tab from after the last item goes to the first item", async ({ page }, testInfo) => {
  await openUsersAsAdministrator(page, testInfo);
  await openInvitePanel(page);
  await focusAfterTheLastItem(page, ".invite-panel");
  await page.keyboard.press("Tab");
  await expect(invitePanel(page).getByRole("button", { name: "Close" })).toBeFocused();
});

test("a modal dialog (the session-ended dialog): Tab from after the last item goes to the first item", async ({ page, playwright }, testInfo) => {
  const { origin } = servers(testInfo)[1];
  const account = await person(playwright, origin, { email: emailForSpec("afterlast", testInfo, "keys"), name: "Afton Afterlast" });
  await signInThroughApi(page.context(), origin, account);
  await page.goto(`${origin}/`);
  // Something done in the app, so a session found signed out shows the dialog over it.
  await page.locator(".account-trigger").click();
  await page.context().clearCookies();
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  const dialog = endedDialog(page);
  await expect(dialog.getByLabel("Email")).toBeVisible();
  await focusAfterTheLastItem(page, '[data-testid="session-ended"] .signin-dialog');
  await page.keyboard.press("Tab");
  await expect(dialog.getByLabel("Email")).toBeFocused();
});

test("the invite panel: a project found gone says so with focus already on the section as the line appears", async ({ page, playwright }, testInfo) => {
  const { origin } = servers(testInfo)[1];
  const [project] = await secondServerProjects(playwright, origin, [`Keys ${testInfo.project.name}.${testInfo.repeatEachIndex}`]);
  await openUsersAsAdministrator(page, testInfo);
  await openInvitePanel(page);
  const panel = invitePanel(page);
  await panel.getByLabel("Email").fill(emailForSpec("gone", testInfo, "keys"));
  await panel.getByLabel("Name", { exact: true }).fill("Gale Gone");
  await panel.getByRole("radiogroup", { name: project.name, exact: true }).getByRole("radio", { name: "Editor" }).check();
  await page.route((url) => url.pathname === INVITE_PATH, (route) => route.fulfill({
    status: 404, contentType: "application/json", body: JSON.stringify({ error: { code: "project_not_found", message: "gone" } }),
  }));
  // The section is a fieldset, which `watchFocusOnAppear` does not know: the same watch, on its line.
  await page.evaluate(() => {
    window.__sectionFocus = [];
    new MutationObserver((records, observer) => {
      const section = document.querySelector(".invite-projects");
      if (!section?.querySelector(".invite-field-error")) return;
      window.__sectionFocus.push(document.activeElement === section);
      observer.disconnect();
    }).observe(document.body, { childList: true, subtree: true });
  });
  await panel.getByRole("button", { name: "Create invitation" }).click();
  await expect(panel.getByRole("group", { name: "Projects (optional)" })).toContainText(GONE_LINE);
  expect(await page.evaluate(() => window.__sectionFocus), "the section had focus as the line appeared").toEqual([true]);
});
