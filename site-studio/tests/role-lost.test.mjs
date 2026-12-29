// SCRUM-274: what a control of Administration is given while its administrator has lost the role.
import assert from "node:assert/strict";
import { test } from "node:test";
import { roleHeld } from "../src/admin/roleHeld.js";

test("A held role adds nothing: a control keeps what it says of itself", () => {
  const held = roleHeld(null);
  assert.equal(held.lost, false);
  assert.deepEqual(held.button(), { "aria-disabled": undefined, "aria-describedby": undefined, "data-role-held": undefined });
  assert.deepEqual(held.button({ held: true, describedBy: "why" }), { "aria-disabled": true, "aria-describedby": "why", "data-role-held": undefined });
  assert.deepEqual(held.field("hint"), { readOnly: undefined, "aria-describedby": "hint", "data-role-held": undefined });
  assert.deepEqual(held.choice(), { "aria-disabled": undefined, "aria-describedby": undefined, "data-role-held": undefined });
});

test("A lost role holds buttons and choices, makes fields read-only, and adds the reason to what describes them", () => {
  const held = roleHeld("reason");
  assert.equal(held.lost, true);
  assert.deepEqual(held.button({ describedBy: "why" }), { "aria-disabled": true, "aria-describedby": "why reason", "data-role-held": true });
  assert.deepEqual(held.field(), { readOnly: true, "aria-describedby": "reason", "data-role-held": true });
  assert.deepEqual(held.choice("hint"), { "aria-disabled": true, "aria-describedby": "hint reason", "data-role-held": true });
});
