// The workspace's model of a shared project (story 2.1): the server's name, buildings and floors under the
// server's identifiers, with nothing of the demo project or of a browser's stored draft.
import assert from "node:assert/strict";
import { test } from "node:test";
import { sharedProjectModel, withSavedItems } from "../src/projects/sharedProject.js";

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

test("what a change answers goes into the model: a new name on the item, a new building and floor at the end, and everything on a floor kept", () => {
  const opened = sharedProjectModel({
    id: id(1), name: "Head office", buildings: [{ id: id(3), version: 1, name: name("Building A") }],
    floors: [{ id: id(5), buildingId: id(3), version: 1, name: name("Ground floor") }], items: [],
  });
  const model = { ...opened, floors: [{ ...opened.floors[0], devices: ["a camera"] }] };
  const plan = { url: null };
  const after = withSavedItems(model, {
    buildings: [{ id: id(4), version: 1, name: name("Annexe") }],
    floors: [{ id: id(6), buildingId: id(4), version: 1, name: name("Lower") }, { id: id(5), buildingId: id(3), version: 2, name: name("Lobby") }],
  }, plan);
  assert.deepEqual(after.buildings, [{ id: id(3), name: "Building A" }, { id: id(4), name: "Annexe" }]);
  assert.deepEqual(after.floors, [{ ...model.floors[0], name: "Lobby" }, { id: id(6), buildingId: id(4), name: "Lower", plan, devices: [], routes: [], barriers: [] }]);
  assert.equal(after.activeFloorId, model.activeFloorId);
  assert.deepEqual(withSavedItems(after, { buildings: [], floors: [] }, plan), after);
});
