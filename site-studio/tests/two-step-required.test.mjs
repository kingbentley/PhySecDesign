// Story 1.11, spec 7 (D-17): the shared hook that turns a `two_step_setup_required` refusal into one
// window event, which main.jsx turns into one session read. The clients that call it are tested in
// their own files (post-json, users-client, projects-client); here the hook itself.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { REFUSALS } from "../shared/refusal.ts";
import { TWO_STEP_DIALOG_OPENED_EVENT, TWO_STEP_SETUP_REQUIRED_EVENT, noteTwoStepSetupRequired } from "../src/twoStepRequired.js";

let raised = 0;
const count = () => { raised += 1; };
beforeEach(() => {
  raised = 0;
  globalThis.window = new EventTarget();
  globalThis.window.addEventListener(TWO_STEP_SETUP_REQUIRED_EVENT, count);
});
afterEach(() => {
  delete globalThis.window;
});

const refusal = (code) => ({ error: { code, message: REFUSALS[code].message } });

test("a two_step_setup_required refusal raises the event once, whatever its message", () => {
  noteTwoStepSetupRequired(refusal("two_step_setup_required"));
  assert.equal(raised, 1);
  noteTwoStepSetupRequired({ error: { code: "two_step_setup_required" } });
  assert.equal(raised, 2);
});

test("any other body raises nothing", () => {
  for (const body of [refusal("not_signed_in"), refusal("access_changed"), refusal("two_step_required"), { name: "Robin" }, null, undefined, "two_step_setup_required", { error: "two_step_setup_required" }]) {
    noteTwoStepSetupRequired(body);
  }
  assert.equal(raised, 0);
});

test("without a window (a client loaded outside the page) it does nothing and does not throw", () => {
  delete globalThis.window;
  assert.doesNotThrow(() => noteTwoStepSetupRequired(refusal("two_step_setup_required")));
});

test("the refusal's event and the dialog's opening event are two different events", () => {
  assert.equal(TWO_STEP_SETUP_REQUIRED_EVENT, "site-survey-design:two-step-setup-required");
  assert.equal(TWO_STEP_DIALOG_OPENED_EVENT, "site-survey-design:two-step-dialog-opened");
  let opened = 0;
  globalThis.window.addEventListener(TWO_STEP_DIALOG_OPENED_EVENT, () => { opened += 1; });
  noteTwoStepSetupRequired(refusal("two_step_setup_required"));
  assert.equal(raised, 1);
  assert.equal(opened, 0);
});
