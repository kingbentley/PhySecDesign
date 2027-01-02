// The check that no button cuts off its text (from version 6 story 2.6, part 5, W1). Used at 1280 and 375 wide with the
// longest names a window or a row can hold (`TESTING.md`, "When you add something").
import { expect } from "@playwright/test";

/**
 * Every button that `buttons` finds in `box` lies inside `box` and has its whole text inside it, with room round it. The
 * place of the text is measured too: a row that is set to the right runs out on the left, where nothing scrolls and
 * `scrollWidth` does not see it. `box` is a window (a dialog) or any element that holds a row of buttons. At least one
 * button must be there, or the check would pass on nothing.
 */
export async function expectWholeButtons(box, buttons = ".modal-actions button") {
  await expect(box.locator(buttons).first(), "there is a button to measure").toBeVisible();
  await expect.poll(() => box.evaluate((element, selector) => {
    const inside = element.getBoundingClientRect();
    return [...element.querySelectorAll(selector)].filter((button) => button.getClientRects().length > 0).filter((button) => {
      const range = document.createRange();
      range.selectNodeContents(button);
      const [edge, text] = [button.getBoundingClientRect(), range.getBoundingClientRect()];
      return button.scrollHeight > button.clientHeight || button.scrollWidth > button.clientWidth
        || edge.left < inside.left || edge.right > inside.right
        || text.top - edge.top < 4 || edge.bottom - text.bottom < 4 || text.left - edge.left < 8 || edge.right - text.right < 8;
    }).map((button) => button.textContent);
  }, buttons), "no button cuts off its text").toEqual([]);
  expect(await box.evaluate((element) => element.scrollWidth <= element.clientWidth), "no scrolling sideways").toBe(true);
}
