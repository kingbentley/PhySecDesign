import { expect, test } from "@playwright/test";
import { expectSharedClasses } from "./shared-classes.mjs";

// The shared-class helper itself (story 1.21, spec 6; D-15): on small static markup it passes on
// conforming controls and fails, naming the element, for each kind it checks. `page.setContent`
// needs no server and no app data (the config's web servers start for the whole run all the same).
// Desktop Chromium only, as the helper is used.
test.skip(({ browserName }) => browserName !== "chromium", "the shared-class helper runs in desktop Chromium only (D-15)");

/** The failure message of the helper on the page as it is, without terminal colour codes; null when it passes. */
async function failure(page, options) {
  try {
    await expectSharedClasses(page, options);
    return null;
  } catch (error) {
    const message = String(error.message).replace(/\u001b\[[0-9;]*m/g, "");
    // only the helper's own assertion is a failure to report; a timeout or any other error is rethrown
    if (!message.includes("standing rule 17")) throw error;
    return message;
  }
}

/** The same on this markup, set as the page; a `<dialog data-modal>` in it is opened as a modal (showModal). */
async function failureOn(page, html, options) {
  await page.setContent(`<!doctype html><html><body>${html}</body></html>`);
  await page.evaluate(() => document.querySelectorAll("dialog[data-modal]").forEach((dialog) => dialog.showModal()));
  return failure(page, options);
}

/** Every control of every kind the helper checks, each with its shared class. */
const CONFORMING = `
  <button class="ui-button ui-button-primary">Save</button>
  <input class="ui-button" type="submit" value="Send">
  <input class="ui-button" type="button" value="Press">
  <input class="ui-button" type="reset" value="Reset">
  <input class="ui-button" type="image" alt="Go" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
  <input class="ui-field-control" aria-label="Plain">
  <input class="ui-field-control" type="email" aria-label="Email">
  <input class="ui-field-control" type="password" aria-label="Password">
  <input class="ui-field-control" type="number" aria-label="Number">
  <select class="ui-field-control" aria-label="Pick"><option>One</option></select>
  <textarea class="ui-field-control" aria-label="Notes"></textarea>
  <input class="ui-choice" type="radio" aria-label="Radio">
  <input class="ui-choice" type="checkbox" aria-label="Check">
  <dialog open class="ui-panel-raised" aria-label="Native panel">Native panel</dialog>
  <dialog data-modal class="ui-dialog-backdrop ui-dialog-backdrop-solid" aria-label="Solid modal">Solid modal</dialog>
  <dialog data-modal class="ui-dialog-backdrop ui-dialog-backdrop-dim" aria-label="Dim modal">Dim modal</dialog>
  <div role="dialog" class="ui-panel-raised" aria-label="Panel">Panel</div>`;

/** What the helper ignores: hidden elements, input types that are neither text-like nor button-like, a closed dialog. */
const IGNORED = `
  <button hidden class="hidden-button">Hidden attribute</button>
  <button style="display:none" class="none-button">Display none</button>
  <div style="display:none"><button class="inside-none">Inside a hidden box</button></div>
  <input class="no-class-hidden" type="text" hidden aria-label="Hidden text">
  <input class="hidden-input" type="hidden" value="x">
  <input class="range-input" type="range" aria-label="Range">
  <input class="file-input" type="file" aria-label="File">
  <input class="radio-hidden" type="radio" style="display:none" aria-label="Hidden radio">
  <dialog class="closed-dialog" aria-label="Closed">Closed</dialog>
  <div role="dialog" style="display:none" class="hidden-panel" aria-label="Hidden panel">Hidden</div>`;

test("passes on conforming markup, one control of every kind", async ({ page }) => {
  expect(await failureOn(page, CONFORMING)).toBeNull();
});

test("a hidden element, a type that is not text-like and a closed dialog are ignored, with no class on any", async ({ page }) => {
  // nothing here is checked at all, so the empty-scope rule is waived
  expect(await failureOn(page, IGNORED, { allowEmpty: true })).toBeNull();
  expect(await failureOn(page, CONFORMING + IGNORED)).toBeNull();
});

test("a button without ui-button fails, naming the element", async ({ page }) => {
  const message = await failureOn(page, `${CONFORMING}<button class="save-draft">Save draft</button>`);
  expect(message).not.toBeNull();
  expect(message).toContain("button.save-draft");
  expect(message).toContain("Save draft");
  expect(message).toContain("lacks ui-button");
  // a button with no class at all is named too
  expect(await failureOn(page, "<button>Bare</button>")).toMatch(/button\.\(no class\).*Bare.*lacks ui-button/);
});

test("a text-like input without ui-field-control fails, naming the element: a typed one, and one with no type attribute", async ({ page }) => {
  for (const [markup, kind] of [
    ['<input class="email-field" type="email" aria-label="Email address">', "email-field"],
    ['<input class="search-field" type="search" aria-label="Search words">', "search-field"],
    ['<input class="bare-field" aria-label="No type">', "bare-field"],
  ]) {
    const message = await failureOn(page, CONFORMING + markup);
    expect(message, markup).not.toBeNull();
    expect(message).toContain(`input.${kind}`);
    expect(message).toContain("lacks ui-field-control");
  }
});

test("a select and a textarea without ui-field-control fail, naming the element", async ({ page }) => {
  const select = await failureOn(page, `${CONFORMING}<select class="plain-pick" aria-label="Which one"><option>A</option></select>`);
  expect(select).toContain("select.plain-pick");
  expect(select).toContain("Which one");
  expect(select).toContain("lacks ui-field-control");
  const area = await failureOn(page, `${CONFORMING}<textarea class="plain-area" aria-label="Free text"></textarea>`);
  expect(area).toContain("textarea.plain-area");
  expect(area).toContain("lacks ui-field-control");
});

test("a radio button or a checkbox without ui-choice fails, naming the element", async ({ page }) => {
  const radio = await failureOn(page, `${CONFORMING}<input class="role-radio" type="radio" aria-label="Administrator">`);
  expect(radio).toContain("input.role-radio");
  expect(radio).toContain("Administrator");
  expect(radio).toContain("lacks ui-choice");
  const check = await failureOn(page, `${CONFORMING}<input class="agree-box" type="checkbox" aria-label="I agree">`);
  expect(check).toContain("input.agree-box");
  expect(check).toContain("lacks ui-choice");
  // ui-field-control is not what a choice needs
  expect(await failureOn(page, '<input class="ui-field-control" type="checkbox" aria-label="Wrong class">')).toContain("lacks ui-choice");
});

test("an open native dialog that is not a modal is a panel: without ui-panel-raised it fails, naming the element", async ({ page }) => {
  const message = await failureOn(page, `${CONFORMING}<dialog open class="plain-dialog" aria-label="Confirm removal">Confirm</dialog>`);
  expect(message).not.toBeNull();
  expect(message).toContain("dialog.plain-dialog");
  expect(message).toContain("Confirm removal");
  expect(message).toContain("lacks ui-panel-raised");
  expect(await failureOn(page, '<dialog open class="ui-panel-raised" aria-label="Raised">Raised</dialog>')).toBeNull();
  // the modal's classes do not make a panel of it
  expect(await failureOn(page, '<dialog open class="ui-dialog-backdrop ui-dialog-backdrop-solid" aria-label="Wrong kind">x</dialog>')).toContain("lacks ui-panel-raised");
});

test("a native dialog open as a modal needs ui-dialog-backdrop and its solid or dim variant", async ({ page }) => {
  // the dialog opened by showModal() is open as well, and is judged as a modal
  const bare = await failureOn(page, `${CONFORMING}<dialog data-modal class="modal-dialog" aria-label="Modal">Modal</dialog>`);
  expect(bare).toContain("dialog.modal-dialog");
  expect(bare).toContain("lacks ui-dialog-backdrop");
  // ui-panel-raised alone no longer satisfies a modal
  expect(await failureOn(page, '<dialog data-modal class="ui-panel-raised" aria-label="Raised modal">x</dialog>')).toContain("lacks ui-dialog-backdrop");
  // the backdrop class without a variant fails
  const noVariant = await failureOn(page, `${CONFORMING}<dialog data-modal class="ui-dialog-backdrop no-variant" aria-label="No variant">x</dialog>`);
  expect(noVariant).toContain("dialog.ui-dialog-backdrop");
  expect(noVariant).toContain("lacks ui-dialog-backdrop-solid or ui-dialog-backdrop-dim");
  // the variant without the backdrop class fails
  expect(await failureOn(page, '<dialog data-modal class="ui-dialog-backdrop-dim" aria-label="Variant only">x</dialog>')).toContain("lacks ui-dialog-backdrop");
  // both variants pass; except still skips a modal (nothing else is checked there, so the empty scope is waived)
  expect(await failureOn(page, '<dialog data-modal class="ui-dialog-backdrop ui-dialog-backdrop-solid" aria-label="Solid">x</dialog>')).toBeNull();
  expect(await failureOn(page, '<dialog data-modal class="ui-dialog-backdrop ui-dialog-backdrop-dim" aria-label="Dim">x</dialog>')).toBeNull();
  expect(await failureOn(page, '<dialog data-modal class="modal-dialog" aria-label="Skipped">x</dialog>', { except: ["dialog"], allowEmpty: true })).toBeNull();
});

test("a button-like input (submit, button, reset, image) needs ui-button and is not asked for ui-field-control", async ({ page }) => {
  for (const [markup, kind] of [
    ['<input class="send" type="submit" value="Send">', "send"],
    ['<input class="press" type="button" value="Press">', "press"],
    ['<input class="clear" type="reset" value="Clear">', "clear"],
    ['<input class="go" type="image" alt="Go" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">', "go"],
  ]) {
    const message = await failureOn(page, CONFORMING + markup);
    expect(message, markup).not.toBeNull();
    expect(message).toContain(`input.${kind}`);
    expect(message).toContain("lacks ui-button");
    expect(message).not.toContain("ui-field-control");
    // with ui-button it passes, with no ui-field-control
    expect(await failureOn(page, CONFORMING + markup.replace(`class="${kind}"`, `class="ui-button ${kind}"`)), markup).toBeNull();
  }
  // a hidden one is not looked at
  expect(await failureOn(page, `${CONFORMING}<input class="send" type="submit" value="Send" hidden>`)).toBeNull();
});

test("a scope in which no element was checked fails; allowEmpty: true waives it; the count of checked elements is returned", async ({ page }) => {
  // a page with nothing on it, one not rendered yet, one whose only control is hidden, and one skipped by except
  for (const [html, options] of [
    ["", undefined],
    ["<p>Not rendered yet</p>", undefined],
    ['<div style="display:none"><button class="ui-button">Hidden</button></div>', undefined],
    ['<button class="legacy">Legacy</button>', { except: [".legacy"] }],
    ['<section class="scope"><p>Empty</p></section><button class="ui-button">Outside</button>', { within: ".scope" }],
  ]) {
    const message = await failureOn(page, html, options);
    expect(message, html).not.toBeNull();
    expect(message).toContain("at least one control was checked");
  }
  expect(await failureOn(page, "", { allowEmpty: true })).toBeNull();
  expect(await failureOn(page, '<button class="legacy">Legacy</button>', { except: [".legacy"], allowEmpty: true })).toBeNull();
  // the count: every control in CONFORMING is counted once, and IGNORED's none
  await page.setContent(`<!doctype html><html><body>${CONFORMING}${IGNORED}</body></html>`);
  await page.evaluate(() => document.querySelectorAll("dialog[data-modal]").forEach((dialog) => dialog.showModal()));
  expect(await expectSharedClasses(page)).toBe(17);
  expect(await expectSharedClasses(page, { within: "dialog[aria-label='Solid modal']" })).toBe(1);
});

test("a visible [role=dialog] without its class fails, naming the element; a hidden one does not", async ({ page }) => {
  const message = await failureOn(page, `${CONFORMING}<div role="dialog" class="plain-panel" aria-label="Invite a person">Invite</div>`);
  expect(message).not.toBeNull();
  expect(message).toContain("div.plain-panel");
  expect(message).toContain("Invite a person");
  expect(message).toContain("lacks ui-panel-raised");
  expect(await failureOn(page, '<div role="dialog" style="display:none" class="plain-panel" aria-label="Hidden">Hidden</div>', { allowEmpty: true })).toBeNull(); // nothing visible to check here
});

test("every offender is listed, not only the first", async ({ page }) => {
  const message = await failureOn(page, '<button class="one">One</button><select class="two" aria-label="Two"></select><input class="three" type="radio" aria-label="Three">');
  expect(message).toContain("button.one");
  expect(message).toContain("select.two");
  expect(message).toContain("input.three");
});

test("within limits the check to inside, and including, that element", async ({ page }) => {
  const outside = '<button class="outside-button">Outside</button><input class="outside-field" aria-label="Outside field">';
  const scope = (inner) => `<section class="scope">${inner}</section>`;
  // an offender outside the scope is not looked at
  expect(await failureOn(page, outside + scope('<button class="ui-button">Inside</button>'), { within: ".scope" })).toBeNull();
  // the same markup without within fails on the outside ones
  expect(await failureOn(page, outside + scope('<button class="ui-button">Inside</button>'))).toContain("button.outside-button");
  // an offender inside the scope is found, and the outside one is not named
  const inside = await failureOn(page, outside + scope('<button class="inside-button">Inside</button>'), { within: ".scope" });
  expect(inside).toContain("button.inside-button");
  expect(inside).not.toContain("outside-button");
  // a deeply nested one too
  expect(await failureOn(page, scope('<div><div><select class="deep" aria-label="Deep"></select></div></div>'), { within: ".scope" })).toContain("select.deep");
  // the root itself is checked: here the scope is a button without ui-button
  const root = await failureOn(page, '<button class="scope">Root</button><button class="other">Other</button>', { within: ".scope" });
  expect(root).toContain("button.scope");
  expect(root).not.toContain("button.other");
  // and a dialog panel that is the root is checked as a panel
  expect(await failureOn(page, '<div role="dialog" class="scope" aria-label="Root panel">x</div>', { within: ".scope" })).toContain("div.scope");
  expect(await failureOn(page, '<div role="dialog" class="scope ui-panel-raised" aria-label="Root panel">x</div>', { within: ".scope" })).toBeNull();
});

test("except skips the elements that match a listed selector, and only those", async ({ page }) => {
  const legacy = '<button class="legacy-button">Legacy</button><dialog open class="legacy-dialog" aria-label="Legacy dialog">x</dialog>';
  expect(await failureOn(page, CONFORMING + legacy, { except: [".legacy-button", ".legacy-dialog"] })).toBeNull();
  expect(await failureOn(page, CONFORMING + legacy, { except: [".legacy-button"] })).toContain("dialog.legacy-dialog");
  const other = await failureOn(page, `${CONFORMING}${legacy}<button class="not-listed">Not listed</button>`, { except: [".legacy-button", ".legacy-dialog"] });
  expect(other).toContain("button.not-listed");
  expect(other).not.toContain("legacy");
  // within and except together
  expect(await failureOn(page, '<div class="scope"><button class="legacy-button">Legacy</button></div>', { within: ".scope", except: [".legacy-button"], allowEmpty: true })).toBeNull(); // the only control is skipped
});
