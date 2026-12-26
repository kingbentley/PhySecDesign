// No store, handler or shared rule keeps an access check of its own (story 1.8, D-13, criterion 2;
// deferred-intake rows 21 and 72), and none keeps a copy of the two-step rule (story 1.16; the second
// sweep, below). Every source file under server/ and shared/ is read, except the access gate's two halves
// (server/installation/gate.ts and server/api/gate.ts), and the sweep fails on:
// - a gate code (`not_signed_in`, `administrator_only`, `account_changed`, `access_changed`, and from
//   story 1.11's D-16 `two_step_setup_required`, and from story 1.19's D-7 an access token's
//   `token_not_accepted`, `needs_a_person`, `token_read_only` and, from its build 7, `too_many_requests`) as a value,
//   as a member's name (`REFUSALS.not_signed_in`, or a key), or picked out by a regular expression, which covers
//   every way of refusing with one (`new OperationRefusal(…)`, `refused(…)`, `refusalResponse(…)`, or a code kept
//   in a variable first: the variable's value and each use of it count).
//   `agent_access_off` is left out: server/installation/tokenStore.ts also refuses with it as a rule of making a token;
// - a test of an installation role: a comparison or a `case` with "administrator" or "standard", a list or set asked
//   whether it has one, or a regular expression that picks one out. Stores scope by the gate's
//   `seesAllProjects` (D-2);
// - `liveSessionAccount` by any name: only the sign-in store's own session functions find a session
//   themselves (D-7, D-13), and `withEndedSession` asks whether a change ended the request's own (SCRUM-307).
// What remains is named below in `ALLOWED`, each with its reason and the exact number of uses in its
// function, so a new check in a listed function fails as surely as one in an unlisted file, and a
// listed use that is gone fails too (the list never outlives the code).
//
// From SCRUM-285 (2026-12-25) this sweep reads the code's structure through the TypeScript compiler
// (access-sweep.mjs), not its text: joined strings, constants under another name or from another file, regular
// expressions and nested templates are followed, and shared/ is read too.
//
// The sweep is there for a check written outside the gate by mistake or by habit, not for one hidden on purpose,
// which no reading of the source can rule out. Its limits:
// - a value the source does not fix is not known: one part of a joined text that is a parameter or read from
//   storage; a text a function returns; a text added to in a loop; a list filled or an object changed after it is
//   made; a name given its value by taking an object apart in an assignment; string methods other than `concat`,
//   `join` and `toLowerCase`;
// - a role used as a key to look something up, or met only as the item of a loop or of a callback
//   (`TOPS.some((top) => top === role)`), is not seen;
// - inside an SQL statement only `!=`, `==` and `<>` beside a written role are uses. A single `=` is not, since the
//   stores' own rules on the last administrator and the recovered account are written so, nor are `IN`, `IS`,
//   `IS NOT` or a role passed as a parameter;
// - `within` is the outermost function, method or handler, so two functions of one name in one file share an entry.
//
// A second sweep, further down (story 1.16, D-1; whole-story review finding 7), holds the two-step rule
// to one place, `server/installation/twoStepRule.ts`: it reads server/ and shared/ except that file and
// fails on the two column names of the stored flags (`two_step_required`, `require_two_step`) and on the
// camel-case names that carry them (`twoStepRequired`, `requireTwoStep`) beside a comparison operator,
// each use allowed only by an entry of `TWO_STEP_ALLOWED` in the same form as `ALLOWED`. It reads text,
// line by line; its limits are listed above its tests.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { accessUses, GATE_CODES } from "./access-sweep.mjs";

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

/**
 * The uses left outside the gate, each an integrity check, a session function or a declaration, not an
 * access check (story 1.8, D-7, D-13; orchestrator ruling on spec 5, 2026-12-02). `within` is the function,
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
    file: "server/installation/tokenStore.ts",
    within: "end",
    rule: "role test",
    count: 1,
    reason:
      "Not a role: `administrator` here is one of the reasons a token was ended for, asked so that its activity entry says it was ended through Administration (story 1.19, D-18).",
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
    file: "server/installation/Installation.ts",
    within: "withEndedSession",
    rule: "live session read",
    count: 1,
    reason:
      "Asked after an email change or sign out everywhere the gate admitted, only whether that change ended the request's own session, so the Worker clears its cookie (SCRUM-307); it refuses nothing.",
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
  {
    file: "server/installation/signInStore.ts",
    within: "leaveSignIn",
    rule: "live session read",
    count: 1,
    reason: "Leaving a second step (SCRUM-293): ungated like the sign-out; it only tells whether the run's session was live, for its one signed_out entry.",
  },
  {
    file: "shared/refusal.ts",
    within: "REFUSALS",
    rule: "gate code",
    count: GATE_CODES.length,
    reason: "The table of every refusal's status and message: each gate code once, as its key. It declares the codes and refuses nothing.",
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

/** Every source file under server/ and shared/, which both sweeps read. */
export function sweptSources() {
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

/** The uses of each of the two-step sweep's rules in one file's text, comments left out; a rule's `ignore` text is blanked first. */
export function scanFile({ file, text }) {
  const lines = codeLines(text.split(/\r?\n/));
  const hits = [];
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    for (const { rule, pattern, ignore } of TWO_STEP_RULES) {
      const read = ignore ? line.replace(ignore, (found) => " ".repeat(found.length)) : line;
      for (const _match of read.matchAll(pattern)) hits.push({ file, line: index + 1, within: enclosingName(lines, index), rule, text: trimmed });
    }
  });
  return hits;
}

/**
 * Holds the uses found against `allowed`: answers every use not in it (`unlisted`) and every entry whose
 * number of uses differs (`miscounted`, including an entry with none left).
 */
function checked(hits, allowed) {
  const key = (entry) => `${entry.file}|${entry.within}|${entry.rule}`;
  const listed = new Map(allowed.map((entry) => [key(entry), entry]));
  const unlisted = hits.filter((hit) => !listed.has(key(hit)));
  const miscounted = allowed
    .map((entry) => ({ ...entry, found: hits.filter((hit) => key(hit) === key(entry)) }))
    .filter((entry) => entry.found.length !== entry.count)
    .map(({ file, within, rule, count, found }) => ({ file, within, rule, count, found: found.map((hit) => `${hit.line}: ${hit.text}`) }));
  return { hits, unlisted, miscounted };
}

/** The access sweep: `server/` and `shared/`, all but the gate's two files, whose constants are still followed. */
export function sweep(sources, allowed = ALLOWED) {
  return checked(accessUses(sources, GATE_FILES), allowed);
}

/** The two-step sweep: `server/` and `shared/`, all but the rule's own file, by the two-step rules. */
export function twoStepSweep(sources, allowed = TWO_STEP_ALLOWED) {
  return checked(sources.filter(({ file }) => file !== TWO_STEP_RULE_FILE).flatMap(scanFile), allowed);
}

const describeUnlisted = (unlisted) => unlisted.map((hit) => `${hit.file}:${hit.line} (${hit.within}, ${hit.rule}): ${hit.text}`).join("\n");

/**
 * The sources with `line` planted in `file`, where it parses: in a function of its own at the end, or first in
 * the body of the function whose declaration has the text `after`.
 */
function planted(sources, file, line, after) {
  return sources.map((source) => {
    if (source.file !== file) return source;
    if (after === undefined) return { file, text: `${source.text}\nfunction planted() {\n${line}\n}\n` };
    const lines = source.text.split(/\r?\n/);
    const declared = lines.findIndex((text) => text.includes(after));
    const body = lines.findIndex((text, index) => index >= declared && text.endsWith("{"));
    assert.ok(declared >= 0 && body >= 0, `${file}: nowhere to plant after ${after}`);
    lines.splice(body + 1, 0, line);
    return { file, text: lines.join("\n") };
  });
}

describe("no access check outside the gate (story 1.8, D-13; criterion 2; deferred-intake rows 21 and 72)", () => {
  const sources = sweptSources();

  it("reads every source file under server/ and shared/, the two gate files among them, and sweeps all but those two", () => {
    const files = sources.map(({ file }) => file);
    for (const gate of GATE_FILES) assert.ok(files.includes(gate), `${gate} exists`);
    for (const expected of ["server/api/handlers.ts", "server/installation/twoStepStore.ts", "server/project-room/ProjectRoom.ts", "server/update/UpdateHost.ts", "shared/refusal.ts", "shared/routes.ts"]) {
      assert.ok(files.includes(expected), expected);
    }
    assert.ok(files.length > 60, `${files.length} files`);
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
      { file: "server/project-room/planted.ts", text: `export function x() {\n  const code = "access_changed";\n  return code;\n}\n` }, // the value and its use
      { file: "server/api/planted.ts", text: `export function y() {\n  return refused('not_signed_in');\n}\nexport const z = () => refusalResponse(\`account_changed\`);\n` },
    ];
    const { unlisted } = sweep([...sources, ...extra]);
    assert.deepEqual(
      unlisted.map((hit) => [hit.file, hit.within, hit.rule]),
      [
        ["server/project-room/planted.ts", "x", "gate code"],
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

  // SCRUM-285: what the reading of the text missed. Each sample is one file beside the real sources, so its
  // imports are followed to them; the check must find exactly the uses named.
  const EVASIONS = {
    "a joined string": [
      ["with +", `export const f = () => refused("not_" + "signed" + "_in");`, ["gate code"]],
      ["with + in a role test", `export const f = (role) => role !== "adm" + "inistrator";`, ["role test"]],
      ["with join", `export const f = () => refused(["token", "read", "only"].join("_"));`, ["gate code"]],
      ["with concat", `export const f = () => refused("needs_".concat("a_person"));`, ["gate code"]],
      ["with a template", "const who = 'administrator';\nexport const f = () => refused(`${who}_only`);", ["gate code"]],
      ["one part of it one of two", `export const f = (x) => refused((x ? "access" : "project") + "_changed");`, ["gate code"]],
      ["beside a part that is not known, in SQL", "export const f = (sql, table) => sql.exec(`DELETE FROM ${table} WHERE role != 'administrator' AND id = ?`);", ["role test"]],
      ["beside a part that is not known, with the role from a constant", "const TOP = 'administrator';\nexport const f = (sql, table) => sql.exec(`DELETE FROM ${table} WHERE role != '${TOP}'`);", ["role test"]],
      ["beside a part that is not known, in a reply", "export const f = (id) => `{\"error\":\"not_signed_in\",\"id\":${id}}`;", ["gate code"]],
      ["beside another rule's use in it", "export const f = (s) => `{\"error\":\"not_signed_in\",\"account\":${s.liveSessionAccount(null, 0)}}`;", ["gate code", "live session read"]],
      ["beside another use of the same rule in it", "export const f = (id) => `{\"error\":\"not_signed_in\",\"next\":${next(\"access_changed\")}}`;", ["gate code", "gate code"]],
      ["made around another use of the same rule", "const TOP = 'administrator';\nexport const f = (sql, r) => sql.exec(`WHERE role != '${TOP}' AND ${r === TOP}`);", ["role test", "role test"]],
      ["the session read's name", `export const f = (s) => s["liveSession" + "Account"](null, 0);`, ["live session read"]],
    ],
    "a renamed constant": [
      ["compared", `const TOP = "administrator";\nexport const f = (role) => role === TOP;`, ["role test"]],
      ["of another file, renamed as it is imported", `import { INSTALLATION_ROLES as R } from "../../shared/accounts";\nexport const f = (role) => role === R[0];`, ["role test"]],
      ["in an object", `const N = { top: "administrator" } as const;\nexport function f(role) {\n  switch (role) {\n    case N.top:\n      return 1;\n  }\n}`, ["role test"]],
      ["taken out of an object", `const N = { top: "standard" };\nconst { top: kind } = N;\nexport const f = (role) => kind === role;`, ["role test"]],
      ["of an enum", `enum N {\n  Top = "administrator",\n}\nexport const f = (role) => role === N.Top;`, ["role test"]],
      ["of an enum, by its name in brackets", `enum N {\n  Top = "administrator",\n}\nexport const f = (role) => role === N["Top"];`, ["role test"]],
      ["in a frozen object", `const N = Object.freeze({ top: "administrator" });\nexport const f = (role) => role === N.top;`, ["role test"]],
      ["of a module imported whole", `import * as A from "../../shared/accounts";\nexport const f = (role) => role === A["INSTALLATION_ROLES"][0];`, ["role test"]],
      ["of a zod enumeration", `import { installationRole } from "../../shared/accounts";\nexport const f = (role) => role === installationRole.enum.administrator;`, ["role test"]],
      ["of a class", `class N {\n  static readonly TOP = "administrator";\n}\nexport const f = (role) => role === N.TOP;`, ["role test"]],
      ["given its value later", `let top = "";\ntop = "administrator";\nexport const f = (role) => role === top;`, ["role test"]],
      ["given its value in pieces", `let top = "adm";\ntop += "in";\ntop += "istrator";\nexport const f = (role) => role === top;`, ["role test"]],
      ["given its value in pieces, one of them on a condition", `export function f(role, x) {\n  let top = "not_";\n  if (x) top += "un";\n  top += "signed_in";\n  return refused(top);\n}`, ["gate code"]],
      ["given its last piece where it is used", `export function f() {\n  let code = "not_";\n  return refused((code += "signed_in"));\n}`, ["gate code"]],
      ["kept by an assignment that may not be made", `let code = "not_";\ncode ||= "other";\ncode += "signed_in";\nexport const f = () => refused(code);`, ["gate code"]],
      ["passed on in a shorthand", `import { REFUSALS } from "../../shared/refusal";\nconst { administrator_only: status } = REFUSALS;\nconst gone = "access_changed";\nexport const reply = { gone, status };`, ["gate code", "gate code", "gate code"]],
      ["in a list or a set", `const TOP = new Set(["administrator"]);\nexport const f = (role) => TOP.has(role) || ["standard"].includes(role);`, ["role test", "role test"]],
      ["holding a code: its value and its use", `const GONE = "access_changed";\nexport const f = () => refused(GONE);`, ["gate code", "gate code"]],
      ["of the refusals' table", `import { REFUSALS as T } from "../../shared/refusal";\nexport const f = () => T["not_signed_in"];`, ["gate code"]],
      ["of the session read", `export function f(s) {\n  const read = s.liveSessionAccount;\n  return read(null, 0);\n}`, ["live session read"]],
      ["of the session read, taken out of its store", `export function f(s) {\n  const { liveSessionAccount: read } = s;\n  return read(null, 0);\n}`, ["live session read"]],
    ],
    "a regular expression": [
      ["testing a role", `export const f = (role) => /^administrator$/.test(role);`, ["role test"]],
      ["testing a part of a code", `export const f = (code) => /^(?:x|not_signed_in)$/i.test(code);`, ["gate code"]],
      ["made from a joined string", `export const f = (role) => new RegExp("^stand" + "ard$").test(role);`, ["role test"]],
      ["testing a code in quotes", `export const f = (body) => /"code":\\s*"not_signed_in"/.test(body);`, ["gate code"]],
      ["or a beginning or an end, testing a part", `export const f = (role, code) => role.startsWith("stand") || code.endsWith("_signed_in");`, ["role test", "gate code"]],
      ["made from one of two strings", `export const f = (role, x) => new RegExp(x ? "^guest$" : "^standard$").test(role);`, ["role test"]],
      ["kept in a constant", `const TOP = /^admin(?!istrator_)/;\nexport const f = (role) => role.match(TOP);`, ["role test"]],
      ["with a comment's start in it, before a refusal", `export function f(a) {\n  a.replace(/[/*]/g, "");\n  return refused("not_signed_in");\n}`, ["gate code"]],
    ],
    "a nested template": [
      ["that is the code", "export const f = () => refused(`${`${\"access\"}_`}changed`);", ["gate code"]],
      ["with a comment's start in it, before a refusal", "export const a = `${`/* x`}`;\nexport const f = () => refused(\"not_signed_in\"); /* */", ["gate code"]],
    ],
  };
  for (const [evasion, samples] of Object.entries(EVASIONS)) {
    it(`catches ${evasion} (SCRUM-285)`, () => {
      // One program for all of a kind's samples, each in a file of its own.
      const files = samples.map(([, text], index) => ({ file: `server/api/evasion-${index}.ts`, text }));
      const { unlisted, miscounted } = sweep([...sources, ...files]);
      assert.deepEqual(miscounted, []);
      for (const [index, [name, , rules]] of samples.entries()) {
        assert.deepEqual(
          unlisted.filter((hit) => hit.file === files[index].file).map((hit) => hit.rule),
          rules,
          name,
        );
      }
    });
  }

  it("catches a check in shared/, and a constant of the gate's own files used outside them (SCRUM-285)", () => {
    const gate = sources.map((source) =>
      source.file === "server/installation/gate.ts" ? { ...source, text: `${source.text}\nexport const GONE = "access_changed";\n` } : source,
    );
    const { unlisted } = sweep([
      ...gate,
      { file: "shared/planted.ts", text: `export const mayDo = (account) => account.role === "administrator";\n` },
      { file: "server/project-room/planted.ts", text: `import { GONE as code } from "../installation/gate";\nexport function f() {\n  return refused(code);\n}\n` },
    ]);
    assert.deepEqual(
      unlisted.map((hit) => [hit.file, hit.line, hit.within, hit.rule]),
      [
        ["shared/planted.ts", 1, "mayDo", "role test"],
        ["server/project-room/planted.ts", 3, "f", "gate code"],
      ],
    );
  });

  it("follows a constant with many values, and stops at one with too many, naming the line, instead of leaving some out", () => {
    const text = (count) => `export const f = (role, x) =>\n  role === (${Array.from({ length: count }, (_, index) => `x === ${index} ? "x${index}" : `).join("")}"administrator");\n`;
    const { unlisted } = sweep([...sources, { file: "server/api/many.ts", text: text(100) }]);
    assert.deepEqual(unlisted.map((hit) => [hit.file, hit.line, hit.rule]), [["server/api/many.ts", 2, "role test"]]);
    assert.throws(() => sweep([{ file: "server/api/many.ts", text: text(300) }]), /server\/api\/many\.ts:2 can have more than 256 values/);
  });

  it("does not take a type, a role stored or passed on, or a general expression for a check, and refuses a file that does not parse", () => {
    const { hits } = sweep([
      {
        file: "server/api/plain.ts",
        text: [
          'type Role = "administrator" | "standard";',
          'interface Refused { code: "not_signed_in" }',
          'export function f(sql, role: "standard", a) {',
          '  insert(sql, { role: "administrator" }, role);',
          '  if (/^[a-z_]+$/.test(a) || /_/.test(a) || a === "other") return `${a}_only`;',
          '  return ["x", a].join("_") + a;',
          "}",
        ].join("\n"),
      },
    ]);
    assert.deepEqual(hits, []);
    assert.throws(() => sweep([{ file: "server/api/broken.ts", text: 'export function f() { return refused("not_signed_in"; }' }]), /broken\.ts does not parse/);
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
  const sources = sweptSources();

  it("reads server/ and shared/, the rule's own file among them, and sweeps all but that file", () => {
    const files = sources.map(({ file }) => file);
    for (const expected of [TWO_STEP_RULE_FILE, "server/installation/settingsStore.ts", "server/installation/twoStepStore.ts", "shared/refusal.ts", "shared/settings.ts"]) {
      assert.ok(files.includes(expected), expected);
    }
    assert.ok(files.every((file) => file.startsWith("server/") || file.startsWith("shared/")));
    assert.equal(twoStepSweep(sources).hits.some((hit) => hit.file === TWO_STEP_RULE_FILE), false);
    // The rule's file does write the columns: it is the one place.
    assert.ok(scanFile(sources.find(({ file }) => file === TWO_STEP_RULE_FILE)).length > 0);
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
