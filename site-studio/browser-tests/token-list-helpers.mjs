// The list of access tokens on a phone (story 1.19, build 12): My account and a user's detail draw the same one, so both
// spec files check it here. Kept out of any *.spec.mjs file, which Playwright would register as tests.
import { expect } from "@playwright/test";

/**
 * In `region`, the list's own scrolling region, on a phone's width: the Name column takes at most half of it and stays
 * in place, opaque and above the other cells, while `revoke`, a row's button, is reached; the button's focus ring is not
 * under it. `inRow` is a name in the list whose row is looked at beside the head.
 */
export async function expectNameStaysInPlace(region, revoke, inRow) {
  await region.scrollIntoViewIfNeeded();
  const measure = () => region.evaluate((element, wanted) => {
    const box = element.getBoundingClientRect();
    const line = [...element.querySelectorAll("tbody tr")].find((row) => row.firstElementChild.textContent === wanted);
    line.scrollIntoView({ block: "center", inline: "nearest" });
    return [element.querySelector("thead tr"), line].map((row) => {
      const cell = row.firstElementChild;
      const { left, right, top, height, width } = cell.getBoundingClientRect();
      const drawn = document.elementFromPoint(right - 2, top + height / 2);
      const [, alpha = "1"] = /^rgba\([^)]*,\s*([\d.]+)\)$/.exec(getComputedStyle(cell).backgroundColor) ?? [];
      return { start: Math.round(left - element.getBoundingClientRect().left), half: width <= box.width / 2, opaque: Number(alpha) === 1, above: drawn !== null && cell.contains(drawn) };
    });
  }, inRow);
  const inPlace = { start: 1, half: true, opaque: true, above: true }; // 1: the region's own border
  expect(await measure(), "the Name column before the list is scrolled").toEqual([inPlace, inPlace]);
  await revoke.focus();
  expect(await region.evaluate((element) => element.scrollLeft), "the list scrolled to Revoke").toBeGreaterThan(0);
  expect(await measure(), "the Name column once the list is scrolled").toEqual([inPlace, inPlace]);
  const clear = await revoke.evaluate((button) => {
    const RING = 5; // the ring's width and its distance from the button, rounded up
    const box = button.getBoundingClientRect();
    return box.left - RING >= button.closest("tr").firstElementChild.getBoundingClientRect().right;
  });
  expect(clear, "Revoke and its focus ring are clear of the Name column").toBe(true);
}
