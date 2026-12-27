// The shared-class check (story 1.21, D-15; standing rule 17): on a converted screen, every visible
// button, text field, select, choice and dialog carries the shared class of its kind. Called once per
// converted screen's browser file, in desktop Chromium, after the screen is shown (and again where a
// file opens a dialog). Chips, panels, notices and alerts are judged in review, not here.
import { expect } from "@playwright/test";

// Runs in the page. `root` is the `within` element (itself included) or null for the whole page.
function collectOffenders({ root, except }) {
  const NOT_TEXT_LIKE = new Set(["hidden", "radio", "checkbox", "range", "file", "submit", "button", "reset", "image"]);
  const BUTTON_LIKE = new Set(["submit", "button", "reset", "image"]);
  const visible = (element) => (typeof element.checkVisibility === "function" ? element.checkVisibility() : element.getClientRects().length > 0);
  const skipped = (element) => except.some((selector) => element.matches(selector));
  const scope = root ?? document;
  const candidates = [...scope.querySelectorAll("button, input, select, textarea, dialog, [role=\"dialog\"]")];
  if (root && root.matches("button, input, select, textarea, dialog, [role=\"dialog\"]")) candidates.unshift(root);
  const nameOf = (element) => {
    const labelled = element.getAttribute("aria-label");
    if (labelled) return labelled;
    const ids = element.getAttribute("aria-labelledby");
    if (ids) {
      const text = ids.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim();
      if (text) return text;
    }
    if (element.labels && element.labels.length > 0) return [...element.labels].map((label) => label.textContent).join(" ").trim();
    return (element.textContent || element.getAttribute("placeholder") || element.getAttribute("title") || "").replace(/\s+/g, " ").trim().slice(0, 60);
  };
  const offenders = [];
  let checked = 0;
  for (const element of candidates) {
    if (skipped(element)) continue;
    const tag = element.tagName.toLowerCase();
    const has = (name) => element.classList.contains(name);
    let missing = null;
    if (tag === "dialog") {
      // an open native dialog (the open attribute, or shown by showModal): one open as a modal is judged
      // as a modal dialog, any other as a panel
      if (element.open) {
        checked += 1;
        if (element.matches(":modal")) {
          if (!has("ui-dialog-backdrop")) missing = "ui-dialog-backdrop";
          else if (!has("ui-dialog-backdrop-solid") && !has("ui-dialog-backdrop-dim")) missing = "ui-dialog-backdrop-solid or ui-dialog-backdrop-dim";
        } else if (!has("ui-panel-raised")) {
          missing = "ui-panel-raised";
        }
      }
    } else if (!visible(element)) {
      continue;
    } else if (element.getAttribute("role") === "dialog") {
      checked += 1;
      if (!has("ui-panel-raised")) missing = "ui-panel-raised";
    } else if (tag === "button") {
      checked += 1;
      if (!has("ui-button")) missing = "ui-button";
    } else if (tag === "select" || tag === "textarea") {
      checked += 1;
      if (!has("ui-field-control")) missing = "ui-field-control";
    } else if (tag === "input") {
      if (element.type === "radio" || element.type === "checkbox") {
        checked += 1;
        if (!has("ui-choice")) missing = "ui-choice";
      } else if (BUTTON_LIKE.has(element.type)) {
        checked += 1;
        if (!has("ui-button")) missing = "ui-button";
      } else if (!NOT_TEXT_LIKE.has(element.type)) {
        checked += 1;
        if (!has("ui-field-control")) missing = "ui-field-control";
      }
    }
    if (missing) offenders.push(`${tag}.${element.classList[0] ?? "(no class)"} "${nameOf(element)}" lacks ${missing}`);
  }
  return { offenders, checked };
}

/**
 * Fails, listing each offender as `tag.firstClass "accessible name"`, when a visible control on the page
 * (or inside and including the `within` selector's element) lacks the shared class of its kind.
 * `except` is a list of selectors whose elements are skipped (for example Settings' confirmation dialog).
 * It also fails when it checked no element at all (a call before the screen renders, or inside a hidden
 * subtree, proves nothing); `allowEmpty: true` is for a call that legitimately finds none, and the call
 * says why in a comment. Returns the number of elements checked.
 */
export async function expectSharedClasses(page, { within, except = [], allowEmpty = false } = {}) {
  // One evaluation in the page; the `within` element is passed as a handle, so the root is checked too.
  const root = within ? await page.locator(within).first().elementHandle() : null;
  const { offenders, checked } = await page.evaluate(collectOffenders, { root, except });
  expect(offenders, "every control on this screen carries the shared class of its kind (standing rule 17)").toEqual([]);
  if (!allowEmpty) expect(checked, "at least one control was checked (standing rule 17); a call before the screen renders proves nothing").toBeGreaterThan(0);
  return checked;
}
