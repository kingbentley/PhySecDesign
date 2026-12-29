import assert from "node:assert/strict";
import { test } from "node:test";
import { NOTHING_LOST, createHeldWork, holdsWork, noteDiffers, wouldBeLost } from "../src/sync/unsavedWork.js";

// Version 6 story 2.3, story 1 (E03-REQ-01 to 05): the one answer to what leaving the page would lose.

const rows = (...states) => new Map(states.map((state, index) => [`device ${index}`, { state }]));

test("every item not saved counts, on its way or not; unfinished work is said apart", () => {
  assert.deepEqual(wouldBeLost({ unsaved: rows() }), { edits: 0, unfinished: false });
  assert.deepEqual(wouldBeLost({ unsaved: rows("saving", "unsaved") }), { edits: 2, unfinished: false });
  for (const begun of [{ drawing: true }, { noteChanged: true }, { typedName: { kind: "Building", name: "Annex" } }]) {
    assert.deepEqual(wouldBeLost({ unsaved: rows(), ...begun }), { edits: 0, unfinished: true }, JSON.stringify(begun));
  }
  assert.equal(holdsWork(NOTHING_LOST), false);
  assert.equal(holdsWork({ edits: 1, unfinished: false }), true);
  assert.equal(holdsWork({ edits: 0, unfinished: true }), true);
});

const note = { title: "", notes: "", measurements: [], photos: [] };
/** A note as its form holds it: the value of a measurement as text, and row identifiers of its own. */
const draft = (more) => ({ ...note, ...more });

test("a note's form differs from its note only when something in it was changed", () => {
  assert.equal(noteDiffers(draft(), note), false);
  assert.equal(noteDiffers(draft({ title: "Door" }), note), true);
  assert.equal(noteDiffers(draft({ notes: "High" }), note), true);
  assert.equal(noteDiffers(draft({ measurements: [{ rowId: "a", label: "", value: "", unit: "m" }] }), note), true);
  assert.equal(noteDiffers(draft({ photos: [{ rowId: "p", name: "a.png", dataUrl: "data:," }] }), note), true);
  const saved = { ...note, title: "Door", measurements: [{ label: "Height", value: 2, unit: "m" }] };
  const same = draft({ title: "Door", measurements: [{ rowId: "b", label: "Height", value: "2", unit: "m" }] });
  assert.equal(noteDiffers(same, saved), false, "typed and taken back again");
  for (const change of [{ label: "Width" }, { value: "3" }, { unit: "ft" }]) {
    assert.equal(noteDiffers({ ...same, measurements: [{ ...same.measurements[0], ...change }] }, saved), true, JSON.stringify(change));
  }
});

/** A window that records the listeners it is given. */
function fakePage() {
  const listeners = new Set();
  return {
    listeners,
    addEventListener: (type, run) => { assert.equal(type, "beforeunload"); listeners.add(run); },
    removeEventListener: (type, run) => { assert.equal(type, "beforeunload"); listeners.delete(run); },
  };
}

test("the browser is asked to warn only while something would be lost", () => {
  const page = fakePage();
  const held = createHeldWork(page);
  assert.equal(page.listeners.size, 0);
  held.report({ edits: 1, unfinished: false });
  held.report({ edits: 2, unfinished: false });
  assert.equal(page.listeners.size, 1);
  const event = { prevented: false, returnValue: undefined, preventDefault() { this.prevented = true; } };
  [...page.listeners][0](event);
  assert.deepEqual([event.prevented, event.returnValue], [true, ""]);
  held.report(NOTHING_LOST);
  assert.equal(page.listeners.size, 0);
  assert.equal(held.holds(), false);
});

test("a page covered for another account holds work and is asked about, whatever the workspace says, until it goes on", () => {
  let asking = 0;
  const held = createHeldWork({ addEventListener: () => { asking += 1; }, removeEventListener: () => { asking -= 1; } });
  held.keepAll(true);
  held.report({ edits: 0, unfinished: false });
  assert.deepEqual([held.holds(), asking], [true, 1]);
  held.keepAll(false);
  assert.deepEqual([held.holds(), asking], [false, 0]);
});

test("a page that loads again for another account asks nothing, whatever it hears afterwards", () => {
  const page = fakePage();
  const held = createHeldWork(page);
  held.report({ edits: 1, unfinished: false });
  held.letGo();
  assert.equal(page.listeners.size, 0);
  held.report({ edits: 3, unfinished: true });
  assert.equal(page.listeners.size, 0);
});

test("those who show what would be lost hear of each change, and of no repeat", () => {
  const held = createHeldWork(fakePage());
  let heard = 0;
  const leave = held.subscribe(() => { heard += 1; });
  held.report({ edits: 1, unfinished: false });
  const first = held.now();
  held.report({ edits: 1, unfinished: false });
  assert.equal(heard, 1);
  assert.equal(held.now(), first, "the same answer while nothing changes");
  held.report({ edits: 1, unfinished: true });
  assert.equal(heard, 2);
  leave();
  held.report(NOTHING_LOST);
  assert.equal(heard, 2);
});

test("a note's photos are compared as they are, never written out", () => {
  const dataUrl = { toJSON() { throw new Error("a photo was written out"); } };
  const photo = { name: "a.png", dataUrl };
  assert.equal(noteDiffers(draft({ photos: [{ ...photo, rowId: "p" }] }), { ...note, photos: [photo] }), false);
  assert.equal(noteDiffers(draft({ photos: [{ name: "b.png", dataUrl }] }), { ...note, photos: [photo] }), true);
});
