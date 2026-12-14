// The backdrop checks of the native modal dialogs, shared by the browser files (story 1.21, D-17; before, three
// identical copies and one for Settings). Each also asserts the dialog is a real modal (`:modal`), so the
// `open`-attribute fallback cannot pass.
import { expect, test } from "@playwright/test";

/**
 * The element's own background and its `::backdrop`'s, as `{ element, backdrop }` (story 1.20, D-12).
 * A `::backdrop` read that answers with the element's own padding is the element's style, not the
 * backdrop's (the element has padding, its backdrop has none), so it is read as "".
 */
export const BACKDROP_COLOUR = "rgb(238, 243, 241)";
export async function readBackdropColours(locator) {
  return locator.evaluate((element) => {
    const own = getComputedStyle(element);
    const pseudo = getComputedStyle(element, "::backdrop");
    return { element: own.backgroundColor, backdrop: pseudo.paddingTop === own.paddingTop ? "" : pseudo.backgroundColor };
  });
}

/** Both colours are exactly #eef3f1; WebKit may answer "" for the `::backdrop`, and then only the element is asserted there, with a note on the test and in the output. */
export async function expectBackdropColours(page, locator) {
  expect(await locator.evaluate((element) => element.matches(":modal")), "the dialog is a modal (showModal), not the open-attribute fallback").toBe(true);
  const read = await readBackdropColours(locator);
  expect(read.element, "the dialog's own background").toBe(BACKDROP_COLOUR);
  if (read.backdrop === "" && page.context().browser()?.browserType().name() === "webkit") {
    const description = "WebKit ::backdrop read was empty or equal to the element's own style; only the element's colour asserted";
    test.info().annotations.push({ type: "D-12", description });
    console.log(`D-12: ${description}`);
    return;
  }
  expect(read.backdrop, "the dialog's ::backdrop (\"\" = the read matched the element's own padding-top, so it was rejected)").toBe(BACKDROP_COLOUR);
}

/**
 * The Remove key dialog's `::backdrop` colour is #17312665 (story 1.20, D-2, D-12): Chromium reports
 * `rgba(23, 49, 38, 0.396)`. A `::backdrop` read that answers with the element's own padding is the
 * element's style, so it is read as "". In WebKit, if the read is empty or equals the element's own
 * background, the limit is recorded; WebKit otherwise gives the same form as Chromium.
 */
export const SETTINGS_BACKDROP = "rgba(23, 49, 38, 0.396)";
export async function expectSettingsBackdrop(page, locator) {
  expect(await locator.evaluate((element) => element.matches(":modal")), "the dialog is a modal (showModal), not the open-attribute fallback").toBe(true);
  const read = await locator.evaluate((element) => {
    const own = getComputedStyle(element);
    const pseudo = getComputedStyle(element, "::backdrop");
    return { element: own.backgroundColor, backdrop: pseudo.paddingTop === own.paddingTop ? "" : pseudo.backgroundColor };
  });
  expect(read.element, "the dialog's own background").toBe("rgb(255, 255, 255)");
  if (page.context().browser()?.browserType().name() === "webkit") {
    if (read.backdrop === "" || read.backdrop === read.element) {
      const description = "Settings ::backdrop not verified in WebKit";
      test.info().annotations.push({ type: "D-12", description });
      console.log(`D-12: ${description}`);
      return;
    }
  }
  expect(read.backdrop, "the dialog's ::backdrop (\"\" = the read matched the element's own padding-top, so it was rejected)").toBe(SETTINGS_BACKDROP);
}
