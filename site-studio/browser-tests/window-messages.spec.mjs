import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { signInServers } from "./playwright.config.mjs";
import { PROTOTYPE_PATH, answerPrototypeProject, signInThroughApi } from "./project-test-helpers.mjs";
import { SIGN_IN_ADMIN, completeSetupThroughApi } from "./two-step-helpers.mjs";

// The workspace's short messages while a window is open. A window is a native modal dialog, which
// the browser draws above the page and which makes the page behind it inert, so a message left on
// the page is blurred and not announced. Each message must be drawn over its window, whole, and
// inside a status region of that window which was there, empty, before the message.

// Each sign-in runs a deliberately slow hash, and the report is drawn in the browser.
test.describe.configure({ timeout: 120_000 });

const SIZES = [{ width: 1280, height: 720 }, { width: 390, height: 844 }];
const openWindow = (page) => page.locator("dialog[open]");
const windowStatus = (page) => page.locator("dialog[open] > [role=status]");
const pageStatus = (page) => page.locator(".app > [role=status]");
const file = (name, mimeType, text) => ({ name, mimeType, buffer: Buffer.from(text) });

/** Opens the workspace at `size`, signed in, with map tiles refused so the test uses no outside service. */
async function openWorkspace(page, testInfo, size) {
  const [first] = signInServers(testInfo.project.name);
  await page.setViewportSize(size);
  await page.route((url) => new URL(url).hostname !== "127.0.0.1" && /^https?:$/.test(new URL(url).protocol), (route) => route.abort());
  await answerPrototypeProject(page);
  await signInThroughApi(page.context(), first.origin, SIGN_IN_ADMIN);
  await page.goto(`${first.origin}${PROTOTYPE_PATH}`);
  await expect(page.locator(".app")).toBeVisible();
}

/** Opens the import window: from the sidebar, which a phone opens from "Project & layers". */
async function openImport(page) {
  const open = page.getByRole("button", { name: "Import site plan" });
  if (!(await open.isVisible())) await page.getByRole("button", { name: "Project & layers" }).click();
  await open.click();
  await expect(openWindow(page)).toBeVisible();
}

/** Runs `act` in the open window and checks its message: announced there, whole on screen, and with nothing drawn over it. */
async function expectReadable(page, message, act) {
  await expect(windowStatus(page), "the window's status region is there before the message").toHaveCount(1);
  await expect(windowStatus(page)).toBeEmpty();
  await act();
  const text = page.locator(".toast").getByText(message, { exact: true });
  await expect(text).toBeVisible();
  // Read at once in the page: the message leaves after 4.5 seconds.
  const seen = await text.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const covered = [];
    for (const x of [0.05, 0.5, 0.95]) for (const y of [0.2, 0.5, 0.8]) {
      const top = document.elementFromPoint(box.left + box.width * x, box.top + box.height * y);
      if (!top || !element.closest(".toast").contains(top)) covered.push(top?.tagName ?? "nothing");
    }
    const card = element.closest(".toast").getBoundingClientRect();
    return {
      covered,
      onScreen: card.left >= 0 && card.top >= 0 && card.right <= innerWidth && card.bottom <= innerHeight,
      inWindowStatus: Boolean(element.closest("dialog[open] > [role=status]")),
    };
  });
  expect(seen, message).toEqual({ covered: [], onScreen: true, inWindowStatus: true });
  await expect(page.locator(".toast")).toHaveCount(1);
  await expect(openWindow(page)).toHaveCount(1);
}

/** Dismisses the message, so the next one starts from an empty region. The window stays open. */
async function dismiss(page) {
  await page.getByRole("button", { name: "Dismiss notification" }).click();
  await expect(page.locator(".toast")).toHaveCount(0);
  await expect(openWindow(page)).toHaveCount(1);
}

test.beforeEach(async ({ request }, testInfo) => {
  await completeSetupThroughApi(request, signInServers(testInfo.project.name)[0]);
});

for (const size of SIZES) {
  test(`Import window at ${size.width} px: a refused drawing and a refused project file are readable and announced over the window, and move to the page when the window closes`, async ({ page }, testInfo) => {
    await openWorkspace(page, testInfo, size);
    await openImport(page);
    const drawing = page.locator('input[type=file][accept*="application/pdf"]');
    const project = page.locator('input[type=file][accept=".json"]');
    await expectReadable(page, "Choose a PDF, PNG, JPG, or WebP drawing.", () => drawing.setInputFiles(file("notes.txt", "text/plain", "not a drawing")));
    await page.screenshot({ path: testInfo.outputPath("import.png") });
    // The same message again is a new card, so it is announced again.
    await page.locator(".toast").evaluate((card) => { card.dataset.first = "yes"; });
    await drawing.setInputFiles(file("notes.txt", "text/plain", "still not a drawing"));
    await expect(page.locator(".toast:not([data-first])")).toHaveText("Choose a PDF, PNG, JPG, or WebP drawing.");
    await dismiss(page);
    await expectReadable(page, "This is not a supported PhySec project file.", () => project.setInputFiles(file("other.json", "application/json", "{}")));
    // The window closing first: the message moves to the page and stays for its time.
    await page.getByRole("button", { name: "Close dialog" }).click();
    await expect(openWindow(page)).toHaveCount(0);
    await expect(pageStatus(page)).toHaveText("This is not a supported PhySec project file.");
    await expect(pageStatus(page), "the message leaves by itself").toBeEmpty();
  });

  test(`Export and materials windows at ${size.width} px: the backup, report and CSV messages are readable and announced over their windows; restoring the backup closes its window and shows its message on the page, then over a window opened next`, async ({ page }, testInfo) => {
    await openWorkspace(page, testInfo, size);
    await page.locator(".export-button").click();
    const saved = page.waitForEvent("download");
    await expectReadable(page, "Project backup exported with saved revisions.", () => page.getByRole("button", { name: "Download editable project (JSON)" }).click());
    await page.screenshot({ path: testInfo.outputPath("export.png") });
    const backup = readFileSync(await (await saved).path());
    await dismiss(page);
    await page.getByRole("button", { name: "Preview PDF" }).click();
    const download = page.getByRole("button", { name: "Download PDF" });
    await expect(download).toBeVisible({ timeout: 60_000 });
    await expectReadable(page, "Design report downloaded.", () => download.click());
    await dismiss(page);
    await page.getByRole("button", { name: "Close dialog" }).click();
    await page.getByRole("button", { name: "Materials", exact: true }).click();
    await expectReadable(page, "Bill of materials exported as CSV.", () => page.getByRole("button", { name: "Export materials CSV" }).click());
    await page.screenshot({ path: testInfo.outputPath("materials.png") });
    await page.getByRole("button", { name: "Close dialog" }).click();
    await openImport(page);
    await page.locator('input[type=file][accept=".json"]').setInputFiles({ name: "backup.physec.json", mimeType: "application/json", buffer: backup });
    // One update closes the window and sets the message.
    await expect(pageStatus(page)).toHaveText(/^Project restored with \d+ floors\.$/);
    await expect(openWindow(page)).toHaveCount(0);
    // Not Export: on a phone the message lies over that button until it leaves.
    await page.getByRole("button", { name: "Materials", exact: true }).click();
    await expect(windowStatus(page)).toHaveText(/^Project restored with \d+ floors\.$/);
    await expect(pageStatus(page)).toBeEmpty();
  });
}
