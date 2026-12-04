import { expect } from "@playwright/test";

// The one way the browser tests reach the invite panel (story 1.10, spec 5; D-8): Users' "Invite a
// person" at /administration/users. Kept out of any *.spec.mjs file, which Playwright would
// register as tests.

export const USERS_PATH = "/administration/users";

/** The invite panel, once it is open. */
export const invitePanel = (page) => page.getByRole("dialog", { name: "Invite a person" });

/** Users' "Invite a person" button. */
export const inviteButton = (page) => page.locator(".administration-main").getByRole("button", { name: "Invite a person" });

/**
 * Opens the invite panel from Users: goes to /administration/users on the page's own origin (unless
 * the page is there already, so a test that must not load the page again can open Users first),
 * presses "Invite a person" and waits for the panel.
 */
export async function openInvitePanel(page) {
  const here = new URL(page.url());
  if (here.pathname !== USERS_PATH) await page.goto(`${here.origin}${USERS_PATH}`);
  await inviteButton(page).click();
  await expect(invitePanel(page)).toBeVisible();
}
