// The workspace's model of a shared project (story 2.1): the server's name, buildings and floors under the
// server's identifiers, with nothing of the demo project or of a browser's stored draft.
import assert from "node:assert/strict";
import { test } from "node:test";
import { editedFields, keptLabels, sharedProjectModel, withAdded, withName, withoutPlace } from "../src/projects/sharedProject.js";

const id = (last) => `00000000-0000-4000-8000-00000000000${last}`;
const name = (value) => ({ value, source: "member", ref: id(9) });

test("the model holds the server's buildings and floors in order, each floor empty, the first one shown", () => {
  const model = sharedProjectModel({
    id: id(1), name: "Head office", role: "viewer", scope: { id: id(2), name: "Phase one", state: "in_progress" },
    buildings: [{ id: id(3), version: 1, name: name("Building A") }, { id: id(4), version: 2, name: name("Annexe") }],
    floors: [
      { id: id(5), buildingId: id(3), version: 1, name: name("Ground floor") },
      { id: id(6), buildingId: id(4), version: 3, name: name("Level 1") },
    ],
    items: [],
  });
  assert.equal(model.id, id(1));
  assert.equal(model.name, "Head office");
  assert.equal(model.activeFloorId, id(5));
  assert.deepEqual(model.buildings.map((building) => [building.id, building.name]), [[id(3), "Building A"], [id(4), "Annexe"]]);
  assert.deepEqual(model.floors.map((floor) => [floor.id, floor.buildingId, floor.name]), [[id(5), id(3), "Ground floor"], [id(6), id(4), "Level 1"]]);
  for (const floor of model.floors) {
    assert.deepEqual([floor.devices, floor.routes, floor.barriers], [[], [], []]);
    assert.ok(!floor.plan.url, "no drawing");
  }
});

test("an added floor or building goes on the page with a floor's plan and nothing on it, a name is replaced, and one removed takes its floors", () => {
  const opened = sharedProjectModel({
    id: id(1), name: "Head office", buildings: [{ id: id(3), version: 1, name: name("Building A") }],
    floors: [{ id: id(5), buildingId: id(3), version: 1, name: name("Ground floor") }], items: [],
  });
  const plan = { url: null };
  const empty = { plan, devices: [], routes: [], barriers: [] };
  const added = withAdded(withAdded(opened, { item: "building", id: id(4), floorId: id(6), name: "Annexe" }, plan), { item: "floor", id: id(7), buildingId: id(4), name: "Level 1" }, plan);
  assert.deepEqual(added.buildings, [{ id: id(3), name: "Building A" }, { id: id(4), name: "Annexe" }]);
  assert.deepEqual(added.floors.slice(1), [{ id: id(6), buildingId: id(4), name: "Ground floor", ...empty }, { id: id(7), buildingId: id(4), name: "Level 1", ...empty }]);
  assert.equal(added.activeFloorId, opened.activeFloorId);
  assert.deepEqual(withName(added, "floor", id(5), "Lobby").floors.map((floor) => floor.name), ["Lobby", "Ground floor", "Level 1"]);
  assert.deepEqual(withName(added, "building", id(4), "Store").buildings.map((building) => building.name), ["Building A", "Store"]);
  assert.deepEqual(withoutPlace(added, "floor", id(7)).floors.map((floor) => floor.id), [id(5), id(6)]);
  const without = withoutPlace(added, "building", id(4));
  assert.deepEqual([without.buildings, without.floors], [opened.buildings, opened.floors]);
});

test("a form writes back what was changed since it began, not what another person changed meanwhile", () => {
  const from = { title: "Mine", notes: "Old", measurements: [{ label: " Door height ", value: 2, unit: "m" }] };
  const draft = { ...from, notes: "Typed" };
  // The note on the page holds another's title by now; the untouched title of the draft is not an edit.
  assert.deepEqual(editedFields(from, draft, { title: "Mine", notes: "Typed", measurements: from.measurements }), { notes: "Typed" });
});

test("a measurement's label that was not changed stays as it was saved, spaces around it too; a changed one is as the page's rules made it", () => {
  const before = [{ label: " Door height " }, { label: "Width" }];
  const drafts = [{ label: " Door height " }, { label: " Depth " }];
  assert.deepEqual(keptLabels([{ label: "Door height", value: 2 }, { label: "Depth", value: 3 }], drafts, before), [{ label: " Door height ", value: 2 }, { label: "Depth", value: 3 }]);
});
