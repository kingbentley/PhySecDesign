// The ADMIN_RECOVERY secret's parser (story 1.13, spec 2; D-3), pinned to the recovery command's
// real output (spec 1) with a stand-in put. Codes are made at run time and never written to a file
// or printed.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { register } from "node:module";
import { describe, it } from "node:test";
import { ADMIN_RECOVERY_TEST_LIFE_MS, SECRET_KEYS as SERVE_SECRET_KEYS } from "../browser-tests/serve.mjs";
import { ADMIN_RECOVERY_LIFE_MS, recoverySecretValue, runRecover } from "../scripts/recover-administrator.mjs";

// shared/adminRecovery.ts imports shared/setup without an extension, as the bundler and workerd
// resolve it, so this process resolves a relative import that is not found to the same path with
// `.ts` (the hook route-class-build.test.mjs uses; `register` works on every Node the engines field
// allows). It acts only on a relative import that would otherwise fail.
const hook = `export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || specifier.endsWith(".ts")) throw error;
    return nextResolve(specifier + ".ts", context);
  }
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);
const { ADMIN_RECOVERY_CLOCK_TOLERANCE_MS, ADMIN_RECOVERY_TTL_MS, adminRecoverySecret, parseAdminRecoverySecret } = await import("../shared/adminRecovery.ts");
const { normaliseSetupCode } = await import("../shared/setup.ts");

const T = Date.UTC(2026, 11, 7, 14, 5, 30);

/** One run of the command with stand-ins; answers the value it put and the code it printed, kept in memory only. */
async function commandOutput() {
  const puts = [];
  const lines = [];
  const exitCode = await runRecover({
    argv: ["--email", "  Admin@Example.COM ", "--name", "site-studio-test"],
    listSecrets: async () => ["DEPLOYMENT_KEY", "SETUP_CODE"],
    putSecret: async (worker, name, value) => puts.push({ worker, name, value }),
    print: (line) => lines.push(line),
    printError: (line) => lines.push(line),
    now: () => T,
  });
  assert.equal(exitCode, 0);
  assert.equal(puts.length, 1);
  assert.equal(puts[0].name, "ADMIN_RECOVERY");
  const line = lines.find((entry) => entry.startsWith("Administrator recovery code for "));
  return { value: puts[0].value, code: line.slice(line.lastIndexOf(" ") + 1) };
}

describe("parseAdminRecoverySecret", () => {
  it("parses the recovery command's real output: the email, the hash of the printed code and the expiry", async () => {
    const { value, code } = await commandOutput();
    const parsed = parseAdminRecoverySecret(value);
    assert.deepEqual(parsed, {
      v: 1,
      email: "admin@example.com",
      codeHash: createHash("sha256").update(normaliseSetupCode(code)).digest("hex"),
      expiresAt: T + ADMIN_RECOVERY_TTL_MS,
    });
  });

  it("answers null for a missing key, an extra key, bad hex and text that is not JSON, without throwing or repeating the text", async () => {
    const { value } = await commandOutput();
    const good = JSON.parse(value);
    const { expiresAt: _dropped, ...missing } = good;
    const cases = {
      missing: JSON.stringify(missing),
      extra: JSON.stringify({ ...good, code: "unused" }),
      badHex: JSON.stringify({ ...good, codeHash: good.codeHash.toUpperCase() }),
      notJson: value.slice(0, -1),
    };
    for (const [what, text] of Object.entries(cases)) {
      assert.equal(parseAdminRecoverySecret(text), null, what);
    }
  });

  it("answers null for no value, an empty one, another version, an expiry that is not a safe positive integer and a bad email", async () => {
    const good = JSON.parse((await commandOutput()).value);
    for (const text of [
      undefined,
      null,
      "",
      42,
      "null",
      "[]",
      JSON.stringify({ ...good, v: 2 }),
      JSON.stringify({ ...good, v: "1" }),
      JSON.stringify({ ...good, expiresAt: 0 }),
      JSON.stringify({ ...good, expiresAt: -1 }),
      JSON.stringify({ ...good, expiresAt: 1.5 }),
      JSON.stringify({ ...good, expiresAt: Number.MAX_SAFE_INTEGER + 2 }),
      JSON.stringify({ ...good, expiresAt: String(good.expiresAt) }),
      JSON.stringify({ ...good, codeHash: good.codeHash.slice(1) }),
      JSON.stringify({ ...good, email: "not an email" }),
    ]) {
      assert.equal(parseAdminRecoverySecret(text), null, String(text));
    }
  });

  it("uses one hour and ten minutes' tolerance", () => {
    assert.equal(ADMIN_RECOVERY_TTL_MS, 3_600_000);
    assert.equal(ADMIN_RECOVERY_CLOCK_TOLERANCE_MS, 600_000);
  });
});

describe("the secret's rules, kept in copies (whole-story review #11)", () => {
  it("the command's code life is the Worker's ADMIN_RECOVERY_TTL_MS; browser-tests/serve.mjs checks exactly the schema's keys, which the command's value has; the browser tests' code life is under the Worker's life plus its clock tolerance", () => {
    assert.equal(ADMIN_RECOVERY_LIFE_MS, ADMIN_RECOVERY_TTL_MS);
    const schemaKeys = Object.keys(adminRecoverySecret.shape).sort().join();
    assert.equal(SERVE_SECRET_KEYS, schemaKeys);
    const value = JSON.parse(recoverySecretValue({ email: "a@example.com", codeHash: "0".repeat(64), expiresAt: T }));
    assert.equal(Object.keys(value).sort().join(), schemaKeys);
    // At least a code's own hour, so the code stays live through a run as long as a real one would.
    assert.ok(ADMIN_RECOVERY_TEST_LIFE_MS >= ADMIN_RECOVERY_TTL_MS);
    assert.ok(ADMIN_RECOVERY_TEST_LIFE_MS < ADMIN_RECOVERY_TTL_MS + ADMIN_RECOVERY_CLOCK_TOLERANCE_MS);
  });
});
