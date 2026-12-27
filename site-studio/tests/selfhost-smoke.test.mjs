// The self-hosted smoke suite's failure text for the key state (deploy/selfhost/smoke.mjs), without
// starting workerd: importing the suite starts nothing. Pull request 13's review, finding C6.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { describe, it } from "node:test";
import { parseKeyState } from "../scripts/deploy-cloudflare.mjs";
import { accountReadProblem, codeStillAccepted, keyStateReply, tokenReadProblem } from "../deploy/selfhost/smoke.mjs";

describe("deploy/selfhost/smoke.mjs account read check (story 1.6, spec 4b)", () => {
  const session = { current: true, device: null, lastUsedAt: "2026-11-26T12:00:00.000Z", address: null, city: null, country: null };
  const reply = { accountId: "a1", name: "Smoke Test Renamed", email: "smoke-admin@example.test", sessions: [session, { ...session, current: false }] };

  it("accepts the expected name with no place for any session", () => {
    assert.equal(accountReadProblem(200, reply, "Smoke Test Renamed"), null);
  });

  it("refuses a wrong name, a place, a refusal or an invalid reply, naming no value from the reply", () => {
    const leaked = randomBytes(16).toString("hex");
    const cases = [
      [200, { ...reply, name: leaked }, "did not answer the expected name"],
      [200, { ...reply, sessions: [{ ...session, city: leaked, country: "US" }] }, "listed a place for a session, which self-hosted has none"],
      [200, { ...reply, sessions: [{ ...session, country: leaked }] }, "listed a place for a session, which self-hosted has none"],
      [200, { ...reply, sessions: [] }, "answered an invalid reply"],
      [200, { ...reply, sessions: [null] }, "answered an invalid reply"],
      [200, { ...reply, sessions: [{ current: true, lastUsedAt: session.lastUsedAt }] }, "answered an invalid reply"],
      [200, { ...reply, accountId: 7 }, "answered an invalid reply"],
      [200, { ...reply, accountId: "" }, "answered an invalid reply"],
      [200, null, "answered an invalid reply"],
      [401, { error: { code: leaked } }, "answered 401"],
    ];
    for (const [status, body, expected] of cases) {
      const text = accountReadProblem(status, body, "Smoke Test Renamed");
      assert.equal(text, expected);
      assert.ok(!text.includes(leaked), "a value from the reply was printed");
    }
  });
});

describe("deploy/selfhost/smoke.mjs access token check (story 1.19, build 14)", () => {
  it("accepts the projects read's declared reply for a token whose owner is a member of no project", () => {
    assert.equal(tokenReadProblem(200, { canCreate: false, projects: [], projectsTruncated: false }), null);
  });

  it("refuses a refusal or any other reply, naming its status and only what is in the form of a code", () => {
    const leaked = randomBytes(32).toString("base64url");
    const cases = [
      [401, { error: { code: "token_not_accepted", message: leaked } }, "answered 401 token_not_accepted"],
      [401, { error: { code: leaked } }, "answered 401 (nothing in the form of a code)"],
      [500, null, "answered 500 (nothing in the form of a code)"],
      [200, null, "answered an invalid reply"],
      [200, { canCreate: true, projects: [], projectsTruncated: false }, "answered an invalid reply"],
      [200, { canCreate: false, projects: [{ name: leaked }], projectsTruncated: false }, "answered an invalid reply"],
      [200, { canCreate: false, projects: leaked, projectsTruncated: false }, "answered an invalid reply"],
      [200, { canCreate: false, projects: [], projectsTruncated: false, extra: leaked }, "answered an invalid reply"],
      [200, { canCreate: false }, "answered an invalid reply"],
      [200, { canCreate: false, projects: [] }, "answered an invalid reply"],
      [200, { canCreate: false, projects: [], projectsTruncated: true }, "answered an invalid reply"],
    ];
    for (const [status, body, expected] of cases) {
      const text = tokenReadProblem(status, body);
      assert.ok(!text.includes(leaked), "a value from the reply was printed");
      assert.equal(text, expected);
    }
  });
});

describe("the replay check's code window (pull request 13, review round 2)", () => {
  it("counts a replay as evidence only while the code's step is still accepted, with two seconds to spare", () => {
    const step = 1_000_000;
    const start = step * 30_000;
    // Accepted window at a time: the previous, current and next step.
    assert.equal(codeStillAccepted(step, start + 10_000), true, "its own step");
    assert.equal(codeStillAccepted(step, start + 30_000 + 27_000), true, "the next step, 3 s before it ends");
    assert.equal(codeStillAccepted(step, start + 30_000 + 28_500), false, "the next step, under 2 s before it ends");
    assert.equal(codeStillAccepted(step, start + 60_000 + 1_000), false, "two steps later: expired");
    assert.equal(codeStillAccepted(null, start), false);
  });
});

describe("the replay check's code window, above (pull request 13, review round 3)", () => {
  it("does not count a code ahead of the window, where the server refuses it as out of window", () => {
    const step = 1_000_000;
    const start = step * 30_000;
    assert.equal(codeStillAccepted(step + 1, start + 10_000), true, "one step ahead, well inside the step");
    // `nextCode` takes such a code about 50 ms into a step after a wait: it must count (review layer).
    assert.equal(codeStillAccepted(step + 1, start + 50), true, "one step ahead, just after the step began");
    assert.equal(codeStillAccepted(step + 2, start + 10_000), false, "two steps ahead: out of window");
    assert.equal(codeStillAccepted(step + 2, start + 29_999), false, "two steps ahead, at the end of the step");
  });
});

describe("deploy/selfhost/smoke.mjs key-state failure text", () => {
  it("shows a reply's values only when they are values D-18 allows; otherwise its status and invalid (C6)", () => {
    assert.equal(keyStateReply(200, { fingerprint: "stored", key: "mismatch" }), "200 with fingerprint stored and key mismatch");
    // A made-up stand-in for a key a faulty route might answer: it must never be printed.
    const leaked = randomBytes(32).toString("base64url");
    for (const body of [{ fingerprint: "stored", key: leaked }, { fingerprint: leaked, key: "matches" }, { fingerprint: "stored", key: "matches", extra: leaked }, { key: leaked }, leaked, [leaked], null]) {
      const text = keyStateReply(500, body);
      assert.ok(!text.includes(leaked), "a value the route should not answer was printed");
      assert.equal(text, "500 with an invalid reply");
    }
  });

  it("allows exactly the values the deploy command's parseKeyState allows", () => {
    for (const fingerprint of ["none", "stored", "None", "", "fingerprint"]) {
      for (const key of ["none", "present", "matches", "mismatch", "MATCHES", "unknown"]) {
        const valid = parseKeyState({ fingerprint, key }) !== null;
        assert.equal(keyStateReply(200, { fingerprint, key }) !== "200 with an invalid reply", valid, `${fingerprint}/${key}`);
      }
    }
  });
});
