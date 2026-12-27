// What the set-up and invitation pages' tests share for the refusal of a password too easy to guess
// (story 12.2). Kept out of any *.spec.mjs file, which Playwright would register as tests.
import { expect } from "@playwright/test";

export const TOO_EASY = "This password is too easy to guess. Choose another.";

/**
 * Watches the live region beside `field`, which must be on the page already, empty. The function answered gives the
 * lines that region has taken since, one for each time a line was put into it: what a screen reader is told of.
 */
export async function watchLiveLine(page, field) {
  await field.evaluate((input) => {
    const region = input.parentElement.querySelector(':scope > [aria-live="polite"].ui-live-line');
    if (!region || region.textContent) throw new Error("No empty live region beside the field before the reply.");
    // A region that is not rendered tells a screen reader nothing, however its content changes.
    const style = getComputedStyle(region);
    if (style.display === "none" || style.visibility === "hidden") throw new Error("The live region is hidden while empty.");
    window.__takenLines = [];
    new MutationObserver((records) => {
      for (const record of records) for (const node of record.addedNodes) window.__takenLines.push(node.textContent);
    }).observe(region, { childList: true, subtree: true });
  });
  return () => page.evaluate(() => window.__takenLines);
}

/**
 * The refusal as the page shows it: the fixed line at the password field and tied to it, the focus there, and each
 * of `typed` (label and value, compared in the page so that a failure prints none) as it was.
 */
export async function expectTooEasyShown(page, field, typed) {
  await expect(field).toHaveAccessibleDescription(new RegExp(TOO_EASY.replaceAll(".", "\\.")));
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toBeFocused();
  for (const [label, value] of typed) {
    const kept = await page.getByLabel(label, { exact: true }).evaluate((element, expected) => element.value === expected, value);
    expect(kept, `${label} is as typed`).toBe(true);
  }
}

/**
 * What `field` is described by at the moment it next takes focus: its error line must already be drawn then, so
 * that a screen reader reads it with the field (as reset-page.spec.mjs checks). The function answered gives that
 * text, or null when the field has not taken focus since.
 */
export async function watchDescriptionOnFocus(field) {
  await field.evaluate((input) => {
    input.blur();
    window.__describedOnFocus = null;
    input.addEventListener("focus", () => {
      const ids = (input.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
      window.__describedOnFocus = ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
    }, { once: true });
  });
  return () => field.evaluate(() => window.__describedOnFocus);
}
