// No page or request in the app issues an administrator recovery code (story 1.13, spec 3; D-12,
// criterion 11): a source sweep over server/, shared/ and src/. Only the recovery command in scripts/
// generates a code and writes ADMIN_RECOVERY; the Worker only reads it, in the recovery routes'
// handlers. Also pins the shared shape check to the command's alphabet and generator. Codes are made
// at run time and never printed.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { register } from "node:module";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { SETUP_CODE_ALPHABET } from "../scripts/deploy-cloudflare.mjs";
import { ADMIN_RECOVERY_SECRET, generateRecoveryCode, groupCode } from "../scripts/recover-administrator.mjs";

// shared/adminRecovery.ts imports shared/setup without an extension, as the bundler and workerd
// resolve it, so a relative import that is not found is resolved to the same path with `.ts` (the
// hook admin-recovery-secret.test.mjs uses).
const hook = `export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || specifier.endsWith(".ts")) throw error;
    return nextResolve(specifier + ".ts", context);
  }
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);
const { ADMIN_RECOVERY_CODE_LENGTH, isWellFormedAdminRecoveryCode } = await import("../shared/adminRecovery.ts");
const { normaliseSetupCode } = await import("../shared/setup.ts");

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = /\.(ts|tsx|mts|js|jsx|mjs)$/;

/** Every source file under a folder, as [relative path, text]. */
function sources(folder) {
  const found = [];
  for (const entry of readdirSync(path.join(root, folder), { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || !SOURCE.test(entry.name)) continue;
    const full = path.join(entry.parentPath ?? entry.path, entry.name);
    found.push([path.relative(root, full).split(path.sep).join("/"), readFileSync(full, "utf8")]);
  }
  return found;
}

const APP = [...sources("server"), ...sources("shared"), ...sources("src")];

// What generating or issuing a code needs: the command's module, the alphabet's name or its literal,
// and the secret's name as a string (how a write through Wrangler or Cloudflare's API names it).
const ISSUING = [
  ["an import of the recovery command", /recover-administrator/],
  ["the code alphabet's name", /SETUP_CODE_ALPHABET/],
  ["the code alphabet itself", new RegExp(SETUP_CODE_ALPHABET)],
  ["the secret's name as a string", /["'`]ADMIN_RECOVERY["'`]/],
  ["an assignment to ADMIN_RECOVERY", /ADMIN_RECOVERY\s*=(?!=)/],
  ["a secret put", /secret\s+put/i],
];

describe("No issuing route: the app's sources (D-12)", () => {
  it("sweeps a real set of files, including the recovery routes' handlers and the shared code", () => {
    const names = APP.map(([name]) => name);
    assert.ok(names.length > 50, String(names.length));
    for (const name of ["server/api/handlers.ts", "shared/adminRecovery.ts", "shared/routes.ts", "server/installation/adminRecoveryStore.ts", "src/main.jsx"]) {
      assert.ok(names.includes(name), name);
    }
  });

  it("finds no import of the recovery command, no code alphabet, and no write of ADMIN_RECOVERY in server/, shared/ or src/", () => {
    const found = [];
    for (const [name, text] of APP) {
      for (const [what, pattern] of ISSUING) if (pattern.test(text)) found.push(`${name}: ${what}`);
    }
    assert.deepEqual(found, []);
  });

  it("finds the alphabet's name and the secret's name in the recovery command itself, so the sweep would see a generator or writer moved into the app", () => {
    const command = readFileSync(path.join(root, "scripts", "recover-administrator.mjs"), "utf8");
    for (const [what, pattern] of ISSUING.filter(([what]) => what === "the code alphabet's name" || what === "the secret's name as a string")) {
      assert.ok(pattern.test(command), what);
    }
    assert.equal(ADMIN_RECOVERY_SECRET, "ADMIN_RECOVERY");
  });

  it("reads ADMIN_RECOVERY from the Worker's env only in the recovery routes' handlers", () => {
    const readers = APP.filter(([, text]) => /\benv\.ADMIN_RECOVERY\b/.test(text)).map(([name]) => name);
    assert.deepEqual(readers, ["server/api/handlers.ts"]);
  });
});

describe("the code's shape check (D-2, D-5)", () => {
  it("accepts every code the command generates, as printed in groups and as retyped in lower case", () => {
    for (let n = 0; n < 200; n += 1) {
      const code = generateRecoveryCode();
      assert.equal(code.length, ADMIN_RECOVERY_CODE_LENGTH);
      assert.ok(isWellFormedAdminRecoveryCode(normaliseSetupCode(groupCode(code))));
      assert.ok(isWellFormedAdminRecoveryCode(normaliseSetupCode(` ${groupCode(code).toLowerCase()} `)));
    }
  });

  it("allows exactly the command's 32 symbols and 24 of them", () => {
    const allowed = [];
    for (let point = 0x21; point < 0x7f; point += 1) {
      const symbol = String.fromCharCode(point);
      if (isWellFormedAdminRecoveryCode(symbol.repeat(ADMIN_RECOVERY_CODE_LENGTH))) allowed.push(symbol);
    }
    assert.equal(allowed.join(""), [...SETUP_CODE_ALPHABET].sort().join(""));
    const code = generateRecoveryCode();
    assert.equal(isWellFormedAdminRecoveryCode(code.slice(1)), false);
    assert.equal(isWellFormedAdminRecoveryCode(`${code}A`), false);
    assert.equal(isWellFormedAdminRecoveryCode(""), false);
  });
});
