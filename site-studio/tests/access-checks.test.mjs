// No store or handler keeps an access check of its own (story 1.8, D-13, criterion 2; deferred-intake
// rows 21 and 72), and none keeps a copy of the two-step rule (story 1.16; the second sweep, below).
// Every source file under server/ is read, except the access gate's two halves
// (server/installation/gate.ts and server/api/gate.ts), and the sweep fails on:
// - a gate code (`not_signed_in`, `administrator_only`, `account_changed`, `access_changed`, and from
//   story 1.11's D-16 `two_step_setup_required`, and from story 1.19's D-7 an access token's
//   `token_not_accepted`, `needs_a_person`, `token_read_only` and, from its build 7, `too_many_requests`) written as a
//   string in code or read as a property (`REFUSALS.not_signed_in`), which covers every way of refusing with one
//   (`new OperationRefusal(…)`, `refused(…)`, `refusalResponse(…)`, or a code kept in a variable first).
//   `agent_access_off` is left out: server/installation/tokenStore.ts also refuses with it as a rule of making a token;
// - a test of an installation role (`=== "administrator"`, `!== "standard"`, `case "administrator"`):
//   stores scope by the gate's `seesAllProjects` (D-2);
// - a `liveSessionAccount(` call: only the sign-in store's own session functions find a session
//   themselves (D-7, D-13).
// What remains is named below in `ALLOWED`, each with its reason and the exact number of uses in its
// function, so a new check in a listed function fails as surely as one in an unlisted file, and a
// listed use that is gone fails too (the list never outlives the code). Comments are not read:
// block comments, also inside a line, and lines starting with `//`. A `//` comment after code on the
// same line is read, so it may fail the sweep, never pass it. A line is read left to right, so a
// quoted string or a `//` comment is recognised before a block comment's delimiters: a `/*` written
// in either opens no block comment (PR 19 review round 1).
//
// Limits (review of spec 6): the sweep reads text, not a parse tree. A regular expression literal is
// not recognised as one: a quote in it is taken to open a string, and a `/*` or `//` in it to start a
// comment; a string taken wrongly only makes the sweep read more, but a `/*` so taken hides the code
// up to the next `*/` (review round 1). Nor is a template literal nested inside another's `${…}`: its
// opening backtick is taken to close the outer one, so a `/*` later in the outer literal's text would
// hide code the same way. A code built by concatenation,
// or taken from a constant whose name is not the code, is not seen; nor is a role named through a
// constant. `within` is the nearest function, method or handler declared above the line, which fits
// this code base's layout (methods and handlers at two spaces, functions at the top level); two
// functions of one name in one file share an entry. Only server/ is read by this sweep (D-13): shared/
// declares the codes and their wording and decides nothing.
//
// A second sweep, further down (story 1.16, D-1; whole-story review finding 7), holds the two-step rule
// to one place, `server/installation/twoStepRule.ts`: it reads server/ and shared/ except that file and
// fails on the two column names of the stored flags (`two_step_required`, `require_two_step`) and on the
// camel-case names that carry them (`twoStepRequired`, `requireTwoStep`) beside a comparison operator,
// each use allowed only by an entry of `TWO_STEP_ALLOWED` in the same form as `ALLOWED`. It reads text
// too, with the same limits; its own are listed above its tests.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** The access gate's two halves: the only files that refuse with the gate's codes (D-2). */
export const GATE_FILES = ["server/installation/gate.ts", "server/api/gate.ts"];

/**
 * The one file the two-step rule may be written in (story 1.16, D-1): "required" is the account's own
 * flag or the installation's setting, "owing set-up" is required with no `two_step` row. Every other
 * place decides or reports it through this file's fragments.
 */
export const TWO_STEP_RULE_FILE = "server/installation/twoStepRule.ts";

/**
 * The second sweep (story 1.16, whole-story review finding 7): a hand-written copy of the two-step
 * rule outside `TWO_STEP_RULE_FILE`, read in `server/` and `shared/`.
 * - "two-step column": the stored flags' two column names, `two_step_required` (the account's own flag,
 *   `users`) and `require_two_step` (the installation's setting, `installation_settings`), written in
 *   SQL or as a row's property. A copy of the rule's condition must name one. Not counted, being no
 *   column: a name quoted alone (`"two_step_required"`, the refusal code and the activity kind, and
 *   `"require_two_step"`, the setting's name in a change) and the property `REFUSALS.two_step_required`.
 *   A name quoted straight after a dot, with or without spaces between (`u."two_step_required"`), is a
 *   table's column, and is counted.
 *   A refusal code or an activity kind written as an object key is counted, and listed below.
 * - "two-step flag comparison": the camel-case names that carry the stored flags in TypeScript,
 *   `twoStepRequired` and `requireTwoStep`, where a comparison or a boolean combination of them could
 *   decide the rule: the name followed by `||`, `&&`, `===`, `!==`, `==`, `!=` or a ternary's `?`, or
 *   one of those operators or a `!` in front of it. The name may be a path (`account.twoStepRequired`,
 *   `this.settings.requireTwoStep`, with a `!` or an index in it), a method called with no argument
 *   (`this.settings.requireTwoStep()`), and be wrapped in brackets (`(entry.twoStepRequired) && x`,
 *   `x && (entry.twoStepRequired)`). The simplest wrong decision, the flag alone in an `if (...)` or
 *   `while (...)`, is read too. A bare use as a field's name, a call's argument, a `??` default, a
 *   `?:` or a `?.` is not read.
 */
export const TWO_STEP_RULES = [
  {
    rule: "two-step column",
    ignore: /(?<!\.\s*)(["'`])(?:two_step_required|require_two_step)\1|\bREFUSALS\.two_step_required\b/g,
    pattern: /\b(?:two_step_required|require_two_step)\b/g,
  },
  {
    rule: "two-step flag comparison",
    pattern:
      /\b(?:twoStepRequired|requireTwoStep)\b(?:\s*\(\s*\))?[\s)\]]*(?:\|\||&&|[!=]==?|\?(?![:.?]))|(?:\|\||&&|[!=]==?|!)[\s(!]*(?:[\w$]+(?:\[[^\]\n]*\])?[?!]?\.)*(?:twoStepRequired|requireTwoStep)\b|\b(?:if|while)\s*\(\s*!?\s*(?:[\w$]+(?:\[[^\]\n]*\])?[?!]?\.)*(?:twoStepRequired|requireTwoStep)\b(?:\s*\(\s*\))?\s*\)/g,
  },
];

const RULES = [
  {
    rule: "gate code",
    pattern:
      /["'`](?:not_signed_in|administrator_only|account_changed|access_changed|two_step_setup_required|token_not_accepted|needs_a_person|token_read_only|too_many_requests)["'`]|\.(?:not_signed_in|administrator_only|account_changed|access_changed|two_step_setup_required|token_not_accepted|needs_a_person|token_read_only|too_many_requests)\b/g,
  },
  {
    rule: "role test",
    pattern: /[!=]==?\s*["'`](?:administrator|standard)["'`]|["'`](?:administrator|standard)["'`]\s*[!=]==?|\bcase\s+["'`](?:administrator|standard)["'`]/g,
  },
  { rule: "live session read", pattern: /\bliveSessionAccount\s*\(/g },
];

/**
 * The uses left outside the gate, each an integrity check or a session function, not an access
 * check (story 1.8, D-7, D-13; orchestrator ruling on spec 5, 2026-12-02). `within` is the function,
 * method or handler the use is written in; `count` the exact number of uses there.
 */
export const ALLOWED = [
  {
    file: "server/http.ts",
    within: "refusalBodyResponse",
    rule: "gate code",
    count: 1,
    reason: "Adds the WWW-Authenticate header to the gate's own token_not_accepted refusal as it is sent (story 1.19, D-7); it refuses nothing.",
  },
  {
    file: "server/api/handlers.ts",
    within: "sessionUse",
    rule: "gate code",
    count: 1,
    reason:
      "The use ping answers signed in only when the ungated recordUse (the session's own function, D-7) found the session live: a session ended between the gate's decision and the record (spec 5 review).",
  },
  {
    file: "server/api/handlers.ts",
    within: "account",
    rule: "gate code",
    count: 1,
    reason: "A consistency check of My account's two gated reads: the profile and the session list must name one account (spec 5).",
  },
  {
    file: "server/installation/accountStore.ts",
    within: "changePassword",
    rule: "gate code",
    count: 2,
    reason:
      "Integrity checks after the gate's decision: the password ticket is bound to the session that made it, and the email the Worker checked the new password against is still the account's (story 1.6, finding 6).",
  },
  {
    file: "server/installation/tokenStore.ts",
    within: "create",
    rule: "gate code",
    count: 2,
    reason:
      "Integrity checks after the gate's decision, as changePassword's: a new access token's ticket is bound to the session that made it, and the account's email is still the one the check was counted for (story 1.19, D-2).",
  },
  {
    file: "server/installation/twoStepStore.ts",
    within: "accountCheck",
    rule: "gate code",
    count: 1,
    reason: "An integrity check after the gate's decision: the account's email is the one read before the awaits, for which the email key was computed.",
  },
  {
    file: "server/installation/twoStepStore.ts",
    within: "earlyAdmitted",
    rule: "gate code",
    count: 2,
    reason:
      "Recognises the gate's own not_signed_in, and its access_changed for a session ended by deactivation (story 1.9, D-2, D-12), from an early decision so a completion skips its cryptography and still consumes its ticket; it refuses nothing, and the decision that binds is the gate's in the deciding step.",
  },
  {
    file: "server/installation/twoStepStore.ts",
    within: "confirmTwoStep",
    rule: "gate code",
    count: 1,
    reason: "An integrity check after the gate's decision: the admitted account is the one whose set-up was decrypted before the awaits.",
  },
  {
    file: "server/installation/signInStore.ts",
    within: "liveSessionAccount",
    rule: "live session read",
    count: 1,
    reason: "The live-session read's own definition.",
  },
  {
    file: "server/installation/signInStore.ts",
    within: "sessionInfo",
    rule: "live session read",
    count: 1,
    reason: "The public session read (story 1.3): a session function, which answers signed in or out and never refuses.",
  },
  {
    file: "server/installation/signInStore.ts",
    within: "recordUse",
    rule: "live session read",
    count: 1,
    reason: "The counted use (story 1.6, D-1): kept ungated so a request the gate then refuses still counts (D-7).",
  },
  {
    file: "server/installation/signInStore.ts",
    within: "endSession",
    rule: "live session read",
    count: 1,
    reason:
      "The sign-out (story 1.3, D-13), the session's own ungated function (D-7): it refuses nothing and always succeeds; the read only tells whether a live session was ended, so one signed_out entry names its account and a repeat writes none (story 1.14, spec 2, D-2).",
  },
];

/**
 * The uses of the two-step sweep left outside `TWO_STEP_RULE_FILE` (story 1.16, whole-story review
 * finding 7), each storing, reporting or naming a flag and none deciding whether a person owes set-up:
 * the decision is `twoStepRule.ts`'s alone. `within` is the nearest function or constant the sweep
 * finds above the line (a type or an object's key is credited to the declaration before it, so a name
 * here may not be the one the line is written in: each reason says what the line is); `count` is the
 * exact number of uses there.
 */
export const TWO_STEP_ALLOWED = [
  {
    file: "server/api/handlers.ts",
    within: "settingsSignIn",
    rule: "two-step flag comparison",
    count: 1,
    reason: "The Worker sends the deployment key to the installation object only when the save asks to turn the setting on (`input.requireTwoStep === true`); it decides no access.",
  },
  {
    file: "server/installation/Installation.ts",
    within: "settingsMapsOperationInput",
    rule: "two-step flag comparison",
    count: 1,
    reason:
      "The Sign-in save's operation asks the key guard for the deployment key's status only when the save asks to turn the setting on (`input.requireTwoStep === true`); the line is credited to the declaration above it, and it decides no access.",
  },
  {
    file: "server/installation/settingsStore.ts",
    within: "saveSignIn",
    rule: "two-step flag comparison",
    count: 4,
    reason:
      "The Sign-in save compares the requested value with the stored one to refuse a turn-on (`requireTwoStep && !current.requireTwoStep`, two uses), to list the change (`requireTwoStep !== current.requireTwoStep`) and to write 1 or 0; the saved value is read back from the column and none of it decides who owes set-up.",
  },
  {
    file: "server/installation/accountAdminStore.ts",
    within: "subjectOf",
    rule: "two-step column",
    count: 1,
    reason: "The row type of the Users read names the account's own flag column (`two_step_required: number`); the line is credited to the function above the type.",
  },
  {
    file: "server/installation/accountAdminStore.ts",
    within: "USERS_READ_COLUMNS",
    rule: "two-step column",
    count: 2,
    reason: "The Users read selects the account's own flag, as the page shows it beside the effective value, which `twoStepRequiredSql` computes (`u.two_step_required AS two_step_required`).",
  },
  {
    file: "server/installation/accountAdminStore.ts",
    within: "usersReadEntryOf",
    rule: "two-step column",
    count: 1,
    reason: "Maps the stored own flag to the entry's `twoStepRequired`, a report that decides nothing (`row.two_step_required === 1`).",
  },
  {
    file: "server/installation/accountAdminStore.ts",
    within: "accounts",
    rule: "two-step column",
    count: 1,
    reason: "The Users read's inner select carries the own flag column up to the outer select that reports it beside the rule's effective value.",
  },
  {
    file: "server/installation/accountAdminStore.ts",
    within: "setTwoStepRequired",
    rule: "two-step column",
    count: 2,
    reason: "The administrator's require and remove-requirement write: the check that the flag is already held, made after the version check and the update of the account's own flag (story 1.11, D-15).",
  },
  {
    file: "server/installation/settingsStore.ts",
    within: "SCHEMA",
    rule: "two-step column",
    count: 4,
    reason: "The `installation_settings` table's definition (the column and its check, once each, and the row type's property and its default beside the schema).",
  },
  {
    file: "server/installation/settingsStore.ts",
    within: "row",
    rule: "two-step column",
    count: 1,
    reason: "The settings row's read selects the stored setting, for the settings read and the Sign-in save.",
  },
  {
    file: "server/installation/settingsStore.ts",
    within: "signInGroup",
    rule: "two-step column",
    count: 1,
    reason: "Maps the stored setting to the Sign-in group's `requireTwoStep`, a report (`row.require_two_step === 1`).",
  },
  {
    file: "server/installation/settingsStore.ts",
    within: "saveSignIn",
    rule: "two-step column",
    count: 1,
    reason: "The Sign-in save's update writes the setting beside the group's other values.",
  },
  {
    file: "server/installation/settingsStore.ts",
    within: "raiseVersion",
    rule: "two-step column",
    count: 2,
    reason: "The first save's insert of the settings row with the other groups' defaults (the column list, and the default it takes from the row read); the lines are credited to the function above them.",
  },
  {
    file: "server/installation/settingsStore.ts",
    within: "requireTwoStep",
    rule: "two-step column",
    count: 1,
    reason: "`requireTwoStep()` reports the stored setting for the Users read and the detail; the access rule never reads it (twoStepRule.ts, D-1).",
  },
  {
    file: "server/installation/setupStore.ts",
    within: "SCHEMA",
    rule: "two-step column",
    count: 2,
    reason: "The `users` table's definition names the account's own flag column and its check (story 1.11, D-15).",
  },
  {
    file: "shared/activity.ts",
    within: "ACTIVITY_DETAILS",
    rule: "two-step column",
    count: 1,
    reason: "The activity kind `two_step_required` as an object key, with its detail schema: the kind is not the column.",
  },
  {
    file: "shared/activity.ts",
    within: "marksOf",
    rule: "two-step column",
    count: 1,
    reason: "The activity kind `two_step_required` as an object key, with its label: the kind is not the column.",
  },
  {
    file: "shared/refusal.ts",
    within: "REFUSALS",
    rule: "two-step column",
    count: 1,
    reason: "The refusal code `two_step_required` as an object key, with its status and message: the code is not the column.",
  },
  {
    file: "shared/settings.ts",
    within: "SECRET_SETTING_NAMES",
    rule: "two-step column",
    count: 1,
    reason: "The setting's name `require_two_step` as an object key of the settings' labels (the line is credited to the constant above it): the name is not the column.",
  },
  {
    file: "shared/settings.ts",
    within: "settingsReadReply",
    rule: "two-step column",
    count: 1,
    reason: "The setting's name `require_two_step` as a key of a setting's value type (the line is credited to the declaration above it): the name is not the column.",
  },
];

const SOURCE = /\.(?:ts|mts|mjs|js)$/;

/** Every source file under `directories`, as `{ file, text }`, `file` relative to site-studio/ with slashes. */
function sourcesUnder(directories) {
  const found = [];
  const walk = (directory) => {
    for (const entry of readdirSync(path.join(root, directory), { withFileTypes: true })) {
      const relative = `${directory}/${entry.name}`;
      if (entry.isDirectory()) walk(relative);
      else if (SOURCE.test(entry.name)) found.push({ file: relative, text: readFileSync(path.join(root, relative), "utf8") });
    }
  };
  for (const directory of directories) walk(directory);
  return found.sort((a, b) => a.file.localeCompare(b.file));
}

/** Every source file under server/, as `{ file, text }`, `file` relative to site-studio/ with slashes. */
export function serverSources() {
  return sourcesUnder(["server"]);
}

/** Every source file under server/ and shared/, which the two-step sweep reads. */
export function twoStepSources() {
  return sourcesUnder(["server", "shared"]);
}

const NOT_A_NAME = new Set(["if", "for", "while", "switch", "catch", "return", "function", "constructor", "super"]);
const DECLARATIONS = [
  /^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*(\w+)/,
  /^(?:export\s+)?(?:const|let)\s+(\w+)\s*=/,
  // A method or handler: at two spaces, its line ending in the parameter list's "(" or the body's "{",
  // so a call statement at two spaces (`  walk(x);`) is not taken for one (review of spec 6).
  /^ {2}(?:(?:private|protected|public|static|readonly|async|get|set|override)\s+)*(\w+)\s*(?:<[^>]*>)?\s*\((?:.*[({])?\s*$/,
];

/** The function, method or handler a line is written in: the nearest declaration above it. */
function enclosingName(lines, index) {
  for (let at = index; at >= 0; at -= 1) {
    for (const declaration of DECLARATIONS) {
      const name = lines[at].match(declaration)?.[1];
      if (name && !NOT_A_NAME.has(name)) return name;
    }
  }
  return "(top level)";
}

/**
 * Each line's code with its comments blanked: block comments (across lines too, or inside one) and
 * `//` lines. Read left to right, so a quoted string or a `//` comment is recognised before a block
 * comment's delimiters: a `/*` inside either opens nothing (PR 19 review round 1). A `//` comment after
 * code is kept, as code. A template literal may run on to later lines; a single or double quote ends
 * with its line.
 */
function codeLines(lines) {
  let inBlock = false;
  let quote = null;
  return lines.map((line) => {
    const startsInString = quote !== null;
    let code = "";
    let at = 0;
    while (at < line.length) {
      if (inBlock) {
        const end = line.indexOf("*/", at);
        if (end < 0) break;
        at = end + 2;
        inBlock = false;
      } else if (quote !== null) {
        const char = line[at];
        const step = char === "\\" ? 2 : 1;
        code += line.slice(at, at + step);
        at += step;
        if (char === quote) quote = null;
      } else if (line.startsWith("//", at)) {
        code += line.slice(at);
        break;
      } else if (line.startsWith("/*", at)) {
        inBlock = true;
        at += 2;
      } else {
        const char = line[at];
        if (char === '"' || char === "'" || char === "`") quote = char;
        code += char;
        at += 1;
      }
    }
    if (quote === '"' || quote === "'") quote = null;
    return !startsInString && code.trim().startsWith("//") ? "" : code;
  });
}

/** The uses of each of `rules` in one file's code, comments left out; a rule's `ignore` text is blanked first. */
export function scanFile({ file, text }, rules = RULES) {
  const lines = codeLines(text.split(/\r?\n/));
  const hits = [];
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    for (const { rule, pattern, ignore } of rules) {
      const read = ignore ? line.replace(ignore, (found) => " ".repeat(found.length)) : line;
      for (const _match of read.matchAll(pattern)) hits.push({ file, line: index + 1, within: enclosingName(lines, index), rule, text: trimmed });
    }
  });
  return hits;
}

/**
 * Sweeps the sources: answers every use not in `allowed` (`unlisted`) and every allowed entry whose
 * number of uses differs (`miscounted`, including an entry with none left). `rules` and the files
 * `skipped` are the access sweep's by default.
 */
export function sweep(sources, allowed = ALLOWED, { rules = RULES, skipped = GATE_FILES } = {}) {
  const hits = sources.filter(({ file }) => !skipped.includes(file)).flatMap((source) => scanFile(source, rules));
  const key = (entry) => `${entry.file}|${entry.within}|${entry.rule}`;
  const listed = new Map(allowed.map((entry) => [key(entry), entry]));
  const unlisted = hits.filter((hit) => !listed.has(key(hit)));
  const miscounted = allowed
    .map((entry) => ({ ...entry, found: hits.filter((hit) => key(hit) === key(entry)) }))
    .filter((entry) => entry.found.length !== entry.count)
    .map(({ file, within, rule, count, found }) => ({ file, within, rule, count, found: found.map((hit) => `${hit.line}: ${hit.text}`) }));
  return { hits, unlisted, miscounted };
}

/** The two-step sweep: `server/` and `shared/`, all but the rule's own file, by the two-step rules. */
export function twoStepSweep(sources, allowed = TWO_STEP_ALLOWED) {
  return sweep(sources, allowed, { rules: TWO_STEP_RULES, skipped: [TWO_STEP_RULE_FILE] });
}

const describeUnlisted = (unlisted) => unlisted.map((hit) => `${hit.file}:${hit.line} (${hit.within}, ${hit.rule}): ${hit.text}`).join("\n");

/** The sources with `line` inserted into `file` after the first line containing `after` (or before the file's last `}`). */
function planted(sources, file, line, after) {
  return sources.map((source) => {
    if (source.file !== file) return source;
    const lines = source.text.split("\n");
    let at = after === undefined ? lines.map((text) => text.trim()).lastIndexOf("}") : lines.findIndex((text) => text.includes(after)) + 1;
    assert.ok(at > 0, `${file}: nowhere to plant after ${after ?? "the last }"}`);
    lines.splice(at, 0, line);
    return { file, text: lines.join("\n") };
  });
}

describe("no access check outside the gate (story 1.8, D-13; criterion 2; deferred-intake rows 21 and 72)", () => {
  const sources = serverSources();

  it("reads every source file under server/, the two gate files among them, and sweeps all but those two", () => {
    const files = sources.map(({ file }) => file);
    for (const gate of GATE_FILES) assert.ok(files.includes(gate), `${gate} exists`);
    for (const expected of ["server/api/handlers.ts", "server/installation/twoStepStore.ts", "server/project-room/ProjectRoom.ts", "server/update/UpdateHost.ts"]) {
      assert.ok(files.includes(expected), expected);
    }
    assert.ok(files.length > 30, `${files.length} files`);
  });

  it("finds no access check outside the gate but the allowed ones, each named with its reason and its exact number of uses", () => {
    const { unlisted, miscounted } = sweep(sources);
    assert.equal(unlisted.length, 0, `access checks outside the gate:\n${describeUnlisted(unlisted)}`);
    assert.deepEqual(miscounted, []);
    for (const entry of ALLOWED) {
      assert.ok(entry.reason.length > 20, `${entry.file} ${entry.within}: a reason`);
      assert.ok(!GATE_FILES.includes(entry.file), `${entry.file}: the gate files are not swept, so never listed`);
    }
  });

  it("catches a planted administrator_only refusal in a store", () => {
    const { unlisted } = sweep(planted(sources, "server/installation/projectStore.ts", `    throw new OperationRefusal("administrator_only");`));
    assert.equal(unlisted.length, 1, describeUnlisted(unlisted));
    assert.equal(unlisted[0].file, "server/installation/projectStore.ts");
    assert.equal(unlisted[0].rule, "gate code");
  });

  it("catches a planted two_step_setup_required refusal outside the gate, written as a string or read as a property (story 1.11, D-16)", () => {
    for (const line of [`    throw new OperationRefusal("two_step_setup_required");`, `    return refused(REFUSALS.two_step_setup_required);`]) {
      const { unlisted } = sweep(planted(sources, "server/installation/twoStepStore.ts", line));
      assert.equal(unlisted.length, 1, describeUnlisted(unlisted));
      assert.equal(unlisted[0].rule, "gate code");
    }
  });

  it("catches a planted refusal of an access token outside the gate, written as a string or read as a property (story 1.19, D-7; the limits, build 7)", () => {
    for (const code of ["token_not_accepted", "needs_a_person", "token_read_only", "too_many_requests"]) {
      for (const line of [`    throw new OperationRefusal("${code}");`, `    return refused(REFUSALS.${code});`]) {
        const { unlisted } = sweep(planted(sources, "server/installation/projectStore.ts", line));
        assert.equal(unlisted.length, 1, `${line.trim()} ${describeUnlisted(unlisted)}`);
        assert.equal(unlisted[0].rule, "gate code");
      }
    }
  });

  it("catches a planted liveSessionAccount( call in a handler", () => {
    const { unlisted } = sweep(
      planted(sources, "server/api/handlers.ts", `    const live = signIn.liveSessionAccount(null, Date.now());`, "async twoStepState("),
    );
    assert.equal(unlisted.length, 1, describeUnlisted(unlisted));
    assert.deepEqual([unlisted[0].file, unlisted[0].within, unlisted[0].rule], ["server/api/handlers.ts", "twoStepState", "live session read"]);
  });

  it("catches a planted role === \"administrator\" test, and one written the other way round", () => {
    for (const line of [`    if (account.role === "administrator") return;`, `    if ("standard" !== role) return;`]) {
      const { unlisted } = sweep(planted(sources, "server/installation/invitationStore.ts", line));
      assert.equal(unlisted.length, 1, describeUnlisted(unlisted));
      assert.equal(unlisted[0].rule, "role test");
    }
  });

  it("catches a refusal kept in a variable, refused(…) and refusalResponse(…), and a new folder's file", () => {
    const extra = [
      { file: "server/project-room/planted.ts", text: `export function x() {\n  const code = "access_changed";\n  return code;\n}\n` },
      { file: "server/api/planted.ts", text: `export function y() {\n  return refused('not_signed_in');\n}\nexport const z = () => refusalResponse(\`account_changed\`);\n` },
    ];
    const { unlisted } = sweep([...sources, ...extra]);
    assert.deepEqual(
      unlisted.map((hit) => [hit.file, hit.within, hit.rule]),
      [
        ["server/project-room/planted.ts", "x", "gate code"],
        ["server/api/planted.ts", "y", "gate code"],
        ["server/api/planted.ts", "z", "gate code"],
      ],
    );
  });

  it("catches one more check inside an allowed function, and an allowed use that is gone", () => {
    const more = sweep(planted(sources, "server/installation/twoStepStore.ts", `    if (!before) throw new OperationRefusal("not_signed_in");`, "async confirmTwoStep("));
    assert.equal(more.unlisted.length, 0);
    assert.deepEqual(
      more.miscounted.map(({ within, count, found }) => [within, count, found.length]),
      [["confirmTwoStep", 1, 2]],
    );
    const gone = sweep(sources, [...ALLOWED, { file: "server/installation/twoStepStore.ts", within: "turnOffTwoStep", rule: "gate code", count: 1, reason: "stale" }]);
    assert.deepEqual(
      gone.miscounted.map(({ within, found }) => [within, found.length]),
      [["turnOffTwoStep", 0]],
    );
  });

  it("does not read comments, but reads code after a block comment on its line, and code after a block comment ends", () => {
    const { hits } = sweep([{ file: "server/api/commented.ts", text: `// refused("not_signed_in")\n/* "administrator_only"\n * role === "administrator"\n */\nconst a = 1; /* "access_changed" */\n` }]);
    assert.deepEqual(hits, []);
    const read = sweep([
      {
        file: "server/api/commented.ts",
        text: `function f() {\n  /* x */ throw new OperationRefusal("not_signed_in");\n  /* a\n   b */ return refused("access_changed");\n}\n`,
      },
    ]);
    assert.deepEqual(
      read.unlisted.map((hit) => [hit.line, hit.within, hit.rule]),
      [
        [2, "f", "gate code"],
        [4, "f", "gate code"],
      ],
    );
  });

  it("does not take a /* in a // comment or a string for a block comment, so the code after it is read (PR 19 review round 1)", () => {
    const { unlisted } = sweep([
      {
        file: "server/api/slash-star.ts",
        text: [
          "// Matches paths like /api/* only.",
          "function g() {",
          '  throw new OperationRefusal("administrator_only");',
          "}",
          "function h() {",
          '  const glob = "/api/*"; // and a /* here',
          "  const tail = `/*",
          "  ` + '/*';",
          '  return refused("access_changed");',
          "}",
          "/* a real",
          '   "not_signed_in" block */',
          "function k() {",
          '  return refused("account_changed");',
          "}",
        ].join("\n"),
      },
    ]);
    assert.deepEqual(
      unlisted.map((hit) => [hit.line, hit.within, hit.rule]),
      [
        [3, "g", "gate code"],
        [9, "h", "gate code"],
        [14, "k", "gate code"],
      ],
    );
  });

  it("keeps a string open past an escaped quote and the other kind of quote, and never blanks a template literal's line that starts with //", () => {
    const { unlisted } = sweep([
      {
        file: "server/api/quotes.ts",
        text: [
          "function m() {",
          `  const a = "say \\"/*\\" now"; const b = "it's /*";`,
          "  const c = `one",
          '// two ${"x"}`; return refused("not_signed_in");',
          "}",
        ].join("\n"),
      },
    ]);
    assert.deepEqual(
      unlisted.map((hit) => [hit.line, hit.within, hit.rule]),
      [[4, "m", "gate code"]],
    );
  });

  it("catches a gate code read as a property, and credits a use to its function, not to a call statement above it", () => {
    const { unlisted } = sweep([
      {
        file: "server/api/planted-property.ts",
        text: `function outer() {\n  walk(x);\n  return refusalResponse(REFUSALS.administrator_only);\n}\n`,
      },
    ]);
    assert.deepEqual(
      unlisted.map((hit) => [hit.within, hit.rule]),
      [["outer", "gate code"]],
    );
  });
});

// The two-step rule is written in one place (story 1.16, D-1; whole-story review finding 7). Limits of
// this sweep, which reads text as the one above does: a copy that names neither column nor a stored
// flag beside a comparison operator on one line is not seen (a flag kept in a variable first, a
// comparison split over two lines with the operator at the end of the first or the start of the next,
// or a column named through a constant); the camel-case names are read only beside an operator or alone
// in an `if (...)` or `while (...)`, so a name kept in a variable, a call's argument, `??`, `?:`, `?.`,
// a method called with an argument, or an index that holds a bracket, is not seen; a name quoted alone
// is taken for the refusal code, the activity kind or the setting's name, so a column quoted with no
// dot before it on its line (`WHERE "two_step_required" = 1`, `row["two_step_required"]`) is not seen,
// while one quoted after a dot (`u."two_step_required"`) is; and `within` is the nearest declaration
// above, which a type or an object key leaves to the one before it. Only `server/` and `shared/` are
// read: the page decides nothing and the rule is the server's.
describe("one copy of the two-step rule (story 1.16, D-1; whole-story review finding 7)", () => {
  const sources = twoStepSources();

  it("reads server/ and shared/, the rule's own file among them, and sweeps all but that file", () => {
    const files = sources.map(({ file }) => file);
    for (const expected of [TWO_STEP_RULE_FILE, "server/installation/settingsStore.ts", "server/installation/twoStepStore.ts", "shared/refusal.ts", "shared/settings.ts"]) {
      assert.ok(files.includes(expected), expected);
    }
    assert.ok(files.every((file) => file.startsWith("server/") || file.startsWith("shared/")));
    assert.equal(twoStepSweep(sources).hits.some((hit) => hit.file === TWO_STEP_RULE_FILE), false);
    // The rule's file does write the columns: it is the one place.
    assert.ok(scanFile(sources.find(({ file }) => file === TWO_STEP_RULE_FILE), TWO_STEP_RULES).length > 0);
  });

  it("finds no copy of the rule outside its file but the allowed uses, each with its reason and its exact number of uses", () => {
    const { unlisted, miscounted } = twoStepSweep(sources);
    assert.equal(unlisted.length, 0, `two-step flags outside twoStepRule.ts:\n${describeUnlisted(unlisted)}`);
    assert.deepEqual(miscounted, []);
    for (const entry of TWO_STEP_ALLOWED) {
      assert.ok(entry.reason.length > 20, `${entry.file} ${entry.within}: a reason`);
      assert.notEqual(entry.file, TWO_STEP_RULE_FILE, "the rule's own file is not swept, so never listed");
    }
  });

  it("catches a planted SQL copy of the rule's condition in a store, and in a handler", () => {
    const copy = "    const owed = this.sql.exec(`SELECT 1 FROM users u WHERE (u.two_step_required = 1 OR EXISTS (SELECT 1 FROM installation_settings s WHERE s.require_two_step = 1))`);";
    for (const file of ["server/installation/invitationStore.ts", "server/api/handlers.ts"]) {
      const { unlisted } = twoStepSweep(planted(sources, file, copy));
      assert.equal(unlisted.length, 2, describeUnlisted(unlisted));
      assert.deepEqual(unlisted.map((hit) => [hit.file, hit.rule, hit.text === copy.trim()]), [
        [file, "two-step column", true],
        [file, "two-step column", true],
      ]);
    }
  });

  it("catches the same copy with its columns quoted after a dot, in each kind of quote, with spaces or none", () => {
    for (const quote of ['"', "'", "`"]) {
      for (const dot of [".", ". ", " .  "]) {
        // The statement's own quote is another kind, so the columns' need no escape.
        const around = quote === "`" ? '"' : "`";
        const column = (alias, name) => `${alias}${dot}${quote}${name}${quote}`;
        const copy = `    const owed = this.sql.exec(${around}SELECT 1 FROM users u, installation_settings s WHERE ${column("u", "two_step_required")} = 1 OR ${column("s", "require_two_step")} = 1${around});`;
        for (const file of ["server/installation/invitationStore.ts", "server/api/handlers.ts"]) {
          const { unlisted } = twoStepSweep(planted(sources, file, copy));
          assert.deepEqual(
            unlisted.map((hit) => [hit.file, hit.rule, hit.text]),
            [
              [file, "two-step column", copy.trim()],
              [file, "two-step column", copy.trim()],
            ],
            `${file}: ${copy.trim()}`,
          );
        }
      }
    }
  });

  it("catches a planted TypeScript comparison of the stored flags, however it is written", () => {
    for (const line of [
      "    if (account.twoStepRequired || this.settings.requireTwoStep()) return;",
      "    return row.twoStepRequired === true;",
      "    const owes = !user.twoStepRequired && settings.requireTwoStep;",
      "    return settings.requireTwoStep ? a : b;",
      "    if (!this.settings.requireTwoStep() && !this.hasTwoStep(id)) return;",
      "    return this.settings.requireTwoStep() && !this.hasTwoStep(id);",
      "    return this.settings.requireTwoStep() || ownFlag;",
      "    return this.settings.requireTwoStep() === true;",
      "    return settings.requireTwoStep() ? a : b;",
      "    return hasRow && (entry.twoStepRequired);",
      "    return (entry.twoStepRequired) && !hasRow;",
      "    return rows[0]!.twoStepRequired || x;",
      "    if (entry.twoStepRequired) return;",
      "    while (this.settings!.requireTwoStep()) next();",
    ]) {
      const { unlisted } = twoStepSweep(planted(sources, "server/installation/projectStore.ts", line));
      assert.ok(unlisted.length >= 1, line);
      assert.ok(unlisted.every((hit) => hit.file === "server/installation/projectStore.ts" && hit.rule === "two-step flag comparison"), `${line}\n${describeUnlisted(unlisted)}`);
    }
  });

  it("catches one more use inside an allowed function, and a listed use that is gone", () => {
    const more = twoStepSweep(planted(sources, "server/installation/accountAdminStore.ts", "    const again = this.sql.exec(`SELECT two_step_required FROM users`);", "  setTwoStepRequired("));
    assert.equal(more.unlisted.length, 0);
    assert.deepEqual(
      more.miscounted.map(({ within, rule, count, found }) => [within, rule, count, found.length]),
      [["setTwoStepRequired", "two-step column", 2, 3]],
    );
    const gone = twoStepSweep(sources, [...TWO_STEP_ALLOWED, { file: "server/installation/gate.ts", within: "decide", rule: "two-step column", count: 1, reason: "a use that is not there any more" }]);
    assert.deepEqual(
      gone.miscounted.map(({ file, within, found }) => [file, within, found.length]),
      [["server/installation/gate.ts", "decide", 0]],
    );
  });

  it("does not read the rule's own file, a comment, a name quoted alone, the property REFUSALS.two_step_required, or the camel-case names beside no operator", () => {
    const { hits } = twoStepSweep([
      { file: TWO_STEP_RULE_FILE, text: "export const a = `u.two_step_required = 1 OR s.require_two_step = 1`;\n" },
      {
        file: "server/installation/fixture.ts",
        text: [
          "// u.two_step_required = 1 OR s.require_two_step = 1, and account.twoStepRequired || settings.requireTwoStep()",
          '/* "x" two_step_required */',
          "export function f(input) {",
          '  const kind = required ? "two_step_required" : "two_step_not_required";',
          "  const code = 'two_step_required';",
          "  const name = `require_two_step`;",
          "  throw new OperationRefusal(REFUSALS.two_step_required.message);",
          "  const a = { requireTwoStep: z.boolean(), twoStepRequiredEffective: true };",
          "  const b = input.requireTwoStep ?? other.requireTwoStep;",
          "  const c: { requireTwoStep?: boolean } = {};",
          "  const d = input.twoStepRequired?.x;",
          "  const e = { requireTwoStep: input.requireTwoStep, twoStepRequired: row.twoStepRequired };",
          "  return g(input.twoStepRequired, row.twoStepRequiredEffective, requireTwoStepForEveryone);",
          "}",
        ].join("\n"),
      },
    ]);
    assert.deepEqual(hits, []);
  });

  it("reads a SQL copy kept in a string with the column first, and the property form of a column, as hits", () => {
    const { hits } = twoStepSweep([
      {
        file: "server/installation/fixture.ts",
        text: ["export function h(sql) {", '  sql.exec("two_step_required = 1");', "  return row.require_two_step === 1;", "}"].join("\n"),
      },
    ]);
    assert.deepEqual(
      hits.map((hit) => [hit.line, hit.within, hit.rule]),
      [
        [2, "h", "two-step column"],
        [3, "h", "two-step column"],
      ],
    );
  });
});
