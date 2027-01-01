// A floor is not changed under a hand (version 6 story 2.6, E06-REQ-13; src/floorTakenUp.js): each way of having begun
// something since the floor was chosen, and what is none.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isTakenUp } from "../src/floorTakenUp.js";

const FLOOR = { id: "f1", devices: [{ id: "d1", label: "C-01", name: "Gate", lat: 1 }], barriers: [] };
const SELECTED = { kind: "plan" };
const WORK = { floor: FLOOR, tool: "select", selected: SELECTED, placementItem: null, activeZoneId: null, measurement: null, analysisCameraId: null, alignmentUndo: null };
const asked = (more = {}) => ({ begun: { work: WORK }, forms: 1, choices: 2, field: null, text: undefined, ...more });
const now = (more = {}, work = {}) => ({ work: { ...WORK, ...work }, busy: false, noteChanged: false, ...more });
const page = (more = {}) => ({ isPointerHeld: false, forms: 1, choices: 2, focused: null, ...more });

test("nothing begun: the floor is changed, also after the map was moved, which is none of what is begun", () => {
  assert.equal(isTakenUp(asked(), now(), page()), false);
});

test("a number that the store gave meanwhile is no edit of the person's", () => {
  const numbered = { ...FLOOR, devices: [{ ...FLOOR.devices[0], label: "C-07", provisional: true }] };
  assert.equal(isTakenUp(asked(), now({}, { floor: numbered }), page()), false);
});

for (const [what, of, held] of [
  ["a wall, a route, a zone, an area or an alignment begun, a window open, a ruler or a file being chosen", now({ busy: true }), page()],
  ["a note's form changed", now({ noteChanged: true }), page()],
  ["a device being dragged", now(), page({ isPointerHeld: true })],
  ["a device dragged and let go", now({}, { floor: { ...FLOOR, devices: [{ ...FLOOR.devices[0], lat: 2 }] } }), page()],
  ["something else selected", now({}, { selected: { kind: "device", id: "d1" } }), page()],
  ["another tool taken", now({}, { tool: "camera" }), page()],
  ["a form of a building or a floor opened", now(), page({ forms: 2 })],
  ["another floor chosen", now(), page({ choices: 3 })],
  ["a text being typed in a field", now(), page({ focused: { value: "G" } })],
]) {
  test(`${what}: the floor stays`, () => assert.equal(isTakenUp(asked(), of, held), true));
}

test("the field that had the focus as the floor was chosen counts once its text or the field is another", () => {
  const field = { value: "Gate" };
  const from = asked({ field, text: "Gate" });
  assert.equal(isTakenUp(from, now(), page({ focused: field })), false, "a press that moves no focus leaves it there");
  assert.equal(isTakenUp(from, now(), page({ focused: { value: "Gate" } })), true, "another field");
  field.value = "Gate 2";
  assert.equal(isTakenUp(from, now(), page({ focused: field })), true, "typed in since");
});
