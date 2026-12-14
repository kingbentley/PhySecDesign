// Story 1.21, spec 10 (review V1, B11): the verdicts of the style-equivalence tools, shown on minimal
// fixtures. Each case builds its folders in a scratch folder under os.tmpdir() (removed afterwards), runs
// the script with the same node, and checks the exit code and a key output line:
//   qa/style-equivalence/compare-computed.mjs, compare-dom.mjs (with --expect and its deny list) and
//   check-no-secrets.mjs.
// Every planted secret is built at run time from pieces, so no line of this file holds a real-looking one.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const tools = path.resolve(here, "..", "qa", "style-equivalence");
const COMPUTED = path.join(tools, "compare-computed.mjs");
const DOM = path.join(tools, "compare-dom.mjs");
const SECRETS = path.join(tools, "check-no-secrets.mjs");
const REAL_EXPECT = path.join(tools, "expected-ui-classes.json");

const scratch = mkdtempSync(path.join(tmpdir(), "style-equivalence-test-"));
after(() => rmSync(scratch, { recursive: true, force: true }));

let counter = 0;
/** A new empty folder under the scratch folder. */
function folder() {
  counter += 1;
  const directory = path.join(scratch, `f${counter}`);
  mkdirSync(directory, { recursive: true });
  return directory;
}

/** Runs a script; answers its exit code and its output (both streams). */
function run(script, args) {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
  return { status: result.status, out: `${result.stdout}${result.stderr}` };
}

const write = (directory, name, content) => writeFileSync(path.join(directory, name), typeof content === "string" ? content : JSON.stringify(content));

// ---- Fixtures in the formats the comparers read -------------------------------------------------

const STATE = "01-one";

/** `<state>-1280.json` for compare-computed.mjs: two elements, two properties each. */
function computedFile({ padding = "1px" } = {}) {
  return {
    state: STATE,
    width: 1280,
    viewport: { width: 1280, height: 800 },
    props: ["padding-top", "margin-top"],
    protoVars: { "--teal": "#007e73" },
    elementCount: 2,
    pseudoCount: 0,
    elements: [{ p: "html", s: ["0px", "0px"] }, { p: "html/body[1]", s: [padding, "2px"] }],
  };
}

/** `<state>-1280.forced.json`: one hover record. */
function forcedFile({ padding = "3px" } = {}) {
  return {
    state: STATE,
    width: 1280,
    viewport: { width: 1280, height: 800 },
    format: "delta",
    targets: 1,
    recordCount: 1,
    records: [{ p: "html/body[1]/button[0]", f: "hover", d: { "padding-top": padding } }],
  };
}

const element = (elementPath, tag, attrs = {}, text = "") => ({ path: elementPath, tag, attrs, text });

/** The default DOM: html, body and one button. */
function baseElements({ buttonAttrs = { class: ["signin-button"], type: "button" }, buttonPath = "html/body[1]/button[0]" } = {}) {
  return [element("html", "html"), element("html/body[1]", "body"), element(buttonPath, "button", buttonAttrs, "Go")];
}

/** `<state>-1280.dom.json` for compare-dom.mjs. */
function domFile(elements, { title = "A page", bodyClass = "" } = {}) {
  return { state: STATE, width: 1280, viewport: { width: 1280, height: 800 }, title, bodyClass, masks: {}, elementCount: elements.length, elements };
}

/**
 * A capture folder holding all four files of one state (each comparer reads only its own). Options change
 * one thing: `computed`, `forced`, `elements`, `dom` (title and body class) and `aria`.
 */
function capture(options = {}) {
  const directory = folder();
  write(directory, `${STATE}-1280.json`, computedFile(options.computed));
  write(directory, `${STATE}-1280.forced.json`, forcedFile(options.forced));
  write(directory, `${STATE}-1280.dom.json`, domFile(options.elements ?? baseElements(), options.dom));
  write(directory, `${STATE}-1280.aria.yml`, options.aria ?? '- button "Go"\n');
  return directory;
}

const compareComputed = (before, after, extra = []) => run(COMPUTED, ["--before", before, "--after", after, ...extra]);
const compareDom = (before, after, extra = []) => run(DOM, ["--before", before, "--after", after, ...extra]);

// ---- compare-computed.mjs -----------------------------------------------------------------------

describe("compare-computed.mjs", () => {
  test("identical folders give 0 differences", () => {
    const result = compareComputed(capture(), capture());
    assert.equal(result.status, 0, result.out);
    assert.match(result.out, /differences 0, errors 0/);
  });

  test("one computed property changed gives DIFF and exit 1", () => {
    const result = compareComputed(capture(), capture({ computed: { padding: "9px" } }));
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /DIFF .*padding-top \| before: 1px \| after: 9px/);
  });

  test("one forced record's value changed gives a [forced hover] DIFF", () => {
    const result = compareComputed(capture(), capture({ forced: { padding: "7px" } }));
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /DIFF .*\[forced hover\] \| padding-top \| before: 3px \| after: 7px/);
  });

  test("a .forced.json without its .json, on both sides, is REFUSED", () => {
    const before = capture();
    const after = capture();
    for (const directory of [before, after]) write(directory, "02-two-1280.forced.json", forcedFile());
    const result = compareComputed(before, after);
    assert.equal(result.status, 2, result.out);
    assert.match(result.out, /REFUSED 02-two-1280 has a \.forced\.json but no \.json/);
  });

  test("a leave-out line naming color is refused", () => {
    const leaveOut = path.join(folder(), "leave-out.txt");
    writeFileSync(leaveOut, `${STATE} | html | color  # a reason\n`);
    const result = compareComputed(capture(), capture(), ["--leave-out", leaveOut]);
    assert.equal(result.status, 2, result.out);
    assert.match(result.out, /REFUSED .*color may never be left out/);
  });

  test("an element whose value list is shorter than the property list is refused", () => {
    const after = capture();
    const file = computedFile();
    file.elements[1].s = ["1px"];
    write(after, `${STATE}-1280.json`, file);
    const result = compareComputed(capture(), after);
    assert.equal(result.status, 2, result.out);
    assert.match(result.out, /REFUSED .*html\/body\[1\] has 1 values \(s\) for 2 properties/);
  });

  test("a forced file whose recordCount is not its records length is refused", () => {
    const after = capture();
    write(after, `${STATE}-1280.forced.json`, { ...forcedFile(), recordCount: 2 });
    const result = compareComputed(capture(), after);
    assert.equal(result.status, 2, result.out);
    assert.match(result.out, /REFUSED .*states recordCount 2 but holds 1 records/);
  });

  test("the same folder twice is refused", () => {
    const directory = capture();
    const result = compareComputed(directory, directory);
    assert.equal(result.status, 2, result.out);
    assert.match(result.out, /REFUSED .*same folder/);
  });

  test("an empty folder is refused", () => {
    const result = compareComputed(folder(), capture());
    assert.equal(result.status, 2, result.out);
    assert.match(result.out, /REFUSED no state file/);
  });
});

// ---- compare-dom.mjs ----------------------------------------------------------------------------

/** A button with the class list `classes` in the default document. */
const withClasses = (classes) => baseElements({ buttonAttrs: { class: classes, type: "button" } });

/** An expect file in the scratch folder. */
function expectFile(content) {
  const file = path.join(folder(), "expect.json");
  writeFileSync(file, JSON.stringify(content));
  return file;
}

describe("compare-dom.mjs", () => {
  test("identical folders give 0 differences", () => {
    const result = compareDom(capture(), capture());
    assert.equal(result.status, 0, result.out);
    assert.match(result.out, /differences 0, errors 0/);
  });

  test("a ui- class added gives 0 differences under --no-expect", () => {
    const result = compareDom(capture(), capture({ elements: withClasses(["signin-button", "ui-button"]) }), ["--no-expect"]);
    assert.equal(result.status, 0, result.out);
    assert.match(result.out, /ui- class tokens added 1/);
  });

  test("a ui- class added without --expect or --no-expect gives a DIFF", () => {
    const result = compareDom(capture(), capture({ elements: withClasses(["signin-button", "ui-button"]) }));
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /DIFF .*class: ui- token added with no --expect map \(ui-button\)/);
  });

  test("--expect and --no-expect together are refused", () => {
    const expect = expectFile({ rules: [{ tag: "button", add: ["ui-button"] }] });
    const result = compareDom(capture(), capture(), ["--expect", expect, "--no-expect"]);
    assert.equal(result.status, 2, result.out);
    assert.match(result.out, /--expect and --no-expect cannot be given together/);
  });

  test("a leave-out line that matched nothing is an ERROR and exit 1; one that excuses a difference passes", () => {
    const leaveOut = path.join(folder(), "leave-out.txt");
    writeFileSync(leaveOut, `${STATE} | html/body[1]/button[0] | data-unused  # a reason\n`);
    const unused = compareDom(capture(), capture(), ["--leave-out", leaveOut]);
    assert.equal(unused.status, 1, unused.out);
    assert.match(unused.out, /ERROR leave-out line 1 matched no compared attribute .*data-unused/);
    const attrs = (value) => baseElements({ buttonAttrs: { class: ["signin-button"], type: "button", "data-unused": value } });
    const used = compareDom(capture({ elements: attrs("a") }), capture({ elements: attrs("b") }), ["--leave-out", leaveOut]);
    assert.equal(used.status, 0, used.out);
  });

  test("an unexpected ui- token under --expect gives a DIFF", () => {
    const expect = expectFile({ rules: [{ tag: "button", add: ["ui-button"] }] });
    const allowed = compareDom(capture(), capture({ elements: withClasses(["signin-button", "ui-button"]) }), ["--expect", expect]);
    assert.equal(allowed.status, 0, allowed.out);
    const result = compareDom(capture(), capture({ elements: withClasses(["signin-button", "ui-chip"]) }), ["--expect", expect]);
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /DIFF .*class: ui- token not in the expected map for this element \(ui-chip\)/);
  });

  test("a class removed gives a DIFF", () => {
    const result = compareDom(capture({ elements: withClasses(["a-class", "signin-button"]) }), capture({ elements: withClasses(["signin-button"]) }));
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /DIFF .*class: token removed \(a-class\)/);
  });

  test("a non-ui class added gives a DIFF", () => {
    const result = compareDom(capture(), capture({ elements: withClasses(["signin-button", "extra-class"]) }));
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /DIFF .*class: token added that is not a ui- class \(extra-class\)/);
  });

  test("an attribute changed gives a DIFF", () => {
    const result = compareDom(capture(), capture({ elements: baseElements({ buttonAttrs: { class: ["signin-button"], type: "submit" } }) }));
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /DIFF .*attribute type \| before: button \| after: submit/);
  });

  test("an element moved gives an ERROR naming the first differing path", () => {
    const result = compareDom(capture(), capture({ elements: baseElements({ buttonPath: "html/body[1]/button[1]" }) }));
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /ERROR .*first differing path at position 2: before html\/body\[1\]\/button\[0\], after html\/body\[1\]\/button\[1\]/);
  });

  test("the aria file changed gives a DIFF", () => {
    const result = compareDom(capture(), capture({ aria: '- button "Go on"\n' }));
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /DIFF .*accessibility snapshot/);
  });

  for (const attribute of ["class", "role", "aria-label", "tabindex", "hidden", "style", "href", "disabled", "type", "id", "inert", "open"]) {
    test(`a leave-out line naming ${attribute} is refused`, () => {
      const leaveOut = path.join(folder(), "leave-out.txt");
      writeFileSync(leaveOut, `${STATE} | html/body[1]/button[0] | ${attribute}  # a reason\n`);
      const result = compareDom(capture(), capture(), ["--leave-out", leaveOut]);
      assert.equal(result.status, 2, result.out);
      assert.match(result.out, /REFUSED .*may never be left out/);
    });
  }

  test("the same folder twice is refused", () => {
    const directory = capture();
    const result = compareDom(directory, directory);
    assert.equal(result.status, 2, result.out);
    assert.match(result.out, /REFUSED .*same folder/);
  });

  test("an empty folder is refused", () => {
    const result = compareDom(folder(), capture());
    assert.equal(result.status, 2, result.out);
    assert.match(result.out, /REFUSED no DOM file/);
  });
});

// ---- compare-dom.mjs --expect with the deny list ------------------------------------------------

/** Elements of a tiny page: html, body, then the given chain of `[tag, attrs]` nested one inside the next from body. */
function chain(links) {
  const elements = [element("html", "html"), element("html/body[1]", "body")];
  let parent = "html/body[1]";
  for (const [tag, attrs] of links) {
    parent = `${parent}/${tag}[0]`;
    elements.push(element(parent, tag, attrs));
  }
  return elements;
}

/** Runs the real expect file on a before page and an after page whose last element gains `tokens`. */
function realExpect(links, tokens, { expect = REAL_EXPECT } = {}) {
  const last = links.length - 1;
  const gained = links.map(([tag, attrs], index) => (index === last ? [tag, { ...attrs, class: [...(attrs.class ?? []), ...tokens].sort() }] : [tag, attrs]));
  return compareDom(capture({ elements: chain(links) }), capture({ elements: chain(gained) }), ["--expect", expect]);
}

describe("compare-dom.mjs --expect: the deny list of expected-ui-classes.json", () => {
  const denied = (result, token, why) => {
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, new RegExp(`DIFF .*class: ui- token denied for this element \\(${token}; ${why}`));
  };

  test("rule 1 (D-8): a link inside user-detail-projects takes no focus class", () => {
    const links = [["div", { class: ["user-detail-projects"] }], ["a", { href: "/somewhere" }]];
    denied(realExpect(links, ["ui-focus-ring"]), "ui-focus-ring", "D-8");
    denied(realExpect(links, ["ui-focus-target"]), "ui-focus-target", "D-8");
  });

  test("rule 2 (D-8): an input inside project-members-roles takes ui-choice only", () => {
    const links = [["fieldset", { class: ["project-members-roles"] }], ["input", { type: "radio" }]];
    denied(realExpect(links, ["ui-field-control"]), "ui-field-control", "D-8");
    denied(realExpect(links, ["ui-focus-ring"]), "ui-focus-ring", "D-8");
    const radio = realExpect(links, ["ui-choice"]);
    assert.equal(radio.status, 0, radio.out);
  });

  test("rule 3 (D-8): the reset page's Done paragraph takes no focus class", () => {
    const links = [["main", {}], ["p", { "data-testid": "reset-done", tabindex: "-1" }]];
    denied(realExpect(links, ["ui-focus-ring"]), "ui-focus-ring", "D-8");
    denied(realExpect(links, ["ui-focus-target"]), "ui-focus-target", "D-8");
  });

  test("rule 4 (D-10): the Settings dialog takes no dialog class, and its buttons still take ui-button and their variants", () => {
    for (const token of ["ui-dialog", "ui-dialog-backdrop", "ui-dialog-backdrop-dim", "ui-dialog-backdrop-solid"]) {
      denied(realExpect([["dialog", { class: ["settings-dialog"] }]], [token]), token, "D-10");
    }
    const links = [["dialog", { class: ["settings-dialog"] }], ["div", { class: ["settings-dialog-actions"] }], ["button", { class: ["users-button"], type: "button" }]];
    const result = realExpect(links, ["ui-button", "ui-button-primary"]);
    assert.equal(result.status, 0, result.out);
  });

  test("rule 5: a prototype element inside app, outside the account menu, takes no ui- token", () => {
    const links = [["div", { class: ["app"] }], ["section", {}], ["button", { class: ["tool"], type: "button" }]];
    denied(realExpect(links, ["ui-button"]), "ui-button", "D-7");
  });

  test("an element that is itself the account-menu class, inside app, may gain ui-button", () => {
    const links = [["div", { class: ["app"] }], ["button", { class: ["account-menu"], type: "button" }]];
    const result = realExpect(links, ["ui-button"]);
    assert.equal(result.status, 0, result.out);
  });

  test("rule 3 does not reach a paragraph with another data-testid", () => {
    const result = realExpect([["main", {}], ["p", { "data-testid": "reset-other", tabindex: "-1" }]], ["ui-focus-target"]);
    assert.doesNotMatch(result.out, /denied for this element/);
  });

  test("the account trigger inside .app .account-menu may gain ui-button", () => {
    const links = [["div", { class: ["app"] }], ["header", {}], ["div", { class: ["account-menu"] }], ["button", { class: ["account-trigger"], type: "button" }]];
    const result = realExpect(links, ["ui-button"]);
    assert.equal(result.status, 0, result.out);
  });

  test("a deny rule wins over an allow rule that gives the same token", () => {
    const expect = expectFile({
      rules: [{ tag: "dialog", add: ["ui-dialog"] }],
      deny: [{ why: "D-10 (a fixture copy of rule 4)", inside: "settings-dialog", tokens: ["ui-dialog"] }],
    });
    const result = realExpect([["dialog", { class: ["settings-dialog"] }]], ["ui-dialog"], { expect });
    assert.equal(result.status, 1, result.out);
    assert.match(result.out, /ui- token denied for this element \(ui-dialog; D-10 \(a fixture copy of rule 4\)\)/);
    // The same page without the deny rule passes, so the refusal is the deny list's.
    const without = expectFile({ rules: [{ tag: "dialog", add: ["ui-dialog"] }] });
    const passes = realExpect([["dialog", { class: ["settings-dialog"] }]], ["ui-dialog"], { expect: without });
    assert.equal(passes.status, 0, passes.out);
  });

  test("a deny rule's why is real in the shipped file, and every rule names its decision", () => {
    const { deny } = JSON.parse(readFileSync(REAL_EXPECT, "utf8"));
    assert.equal(deny.length, 5);
    for (const rule of deny) assert.ok(typeof rule.why === "string" && rule.why.length > 10, "a deny rule without a reason");
  });

  describe("a malformed deny rule is REFUSED (exit 2)", () => {
    const base = { why: "a reason", tag: "a", tokens: ["ui-x"] };
    const bad = {
      "no reason": { ...base, why: "" },
      "no matcher": { why: "a reason", tokens: ["ui-x"] },
      "neither tokens nor only": { why: "a reason", tag: "a" },
      "both tokens and only": { ...base, only: [] },
      "empty tokens": { ...base, tokens: [] },
      "a token that is not ui-": { ...base, tokens: ["plain"] },
      "only with a token that is not ui-": { why: "a reason", tag: "a", only: ["plain"] },
      "an attrs value that is not a string": { ...base, attrs: { a: 1 } },
      "an unknown key": { ...base, extra: true },
      "an empty tag": { ...base, tag: "" },
      "attrs naming class": { ...base, attrs: { class: "x" } },
      "an empty class name": { ...base, classes: [""] },
      "a ui- name in classes": { ...base, classes: ["ui-button"] },
      "a ui- name in not": { ...base, not: ["ui-button"] },
      "notInside alone": { why: "a reason", notInside: "app", only: [] },
    };
    for (const [label, rule] of Object.entries(bad)) {
      test(label, () => {
        const result = compareDom(capture(), capture(), ["--expect", expectFile({ rules: [{ tag: "button", add: ["ui-button"] }], deny: [rule] })]);
        assert.equal(result.status, 2, result.out);
        assert.match(result.out, /REFUSED the expect file .*deny rule 0/);
      });
    }
    test("deny is not an array", () => {
      const result = compareDom(capture(), capture(), ["--expect", expectFile({ rules: [{ tag: "button", add: ["ui-button"] }], deny: {} })]);
      assert.equal(result.status, 2, result.out);
    });
  });
});

// ---- check-no-secrets.mjs -----------------------------------------------------------------------

/** The two generators' alphabets (shared/twoStep.ts RECOVERY_CODE_ALPHABET; scripts/deploy-cloudflare.mjs SETUP_CODE_ALPHABET), written from their rules, not copied from a code. */
const RECOVERY_SYMBOLS = [..."0123456789abcdefghjkmnpqrstvwxyz"];
const ADMIN_SYMBOLS = [..."ABCDEFGHJKLMNPQRSTUVWXYZ23456789"];
/** A value of the two-step recovery code's shape (16 symbols), picked from the alphabet by a fixed stride. */
const recoveryShape = (length = 16) => Array.from({ length }, (_, index) => RECOVERY_SYMBOLS[(index * 5 + 3) % 32]).join("");
/** A value of the administrator and set-up code's shape (24 symbols), from the tail of the alphabet so 8 and 9 occur. */
const adminShape = (length = 24) => Array.from({ length }, (_, index) => ADMIN_SYMBOLS[(index * 7 + 9) % 32]).join("");
/** The text with an 8 at every sixth place, so no base32 run is long: only the admin-code kind could match it. */
const brokenRuns = (text) => [...text].map((symbol, index) => (index % 6 === 5 ? "8" : symbol)).join("");
const groupsOf = (text, size) => text.match(new RegExp(`.{1,${size}}`, "g")).join("-");

/** What each kind plants, built from pieces. A value is never printed by the script and never committed whole. */
const PLANTED = {
  otpauth: ["otp", "auth:", "//kind"].join(""),
  base32: "ABCD".repeat(4),
  "base32 (groups)": ["ABCD", "EFGH", "JKLM", "NPQR"].join("-"),
  "app-address": ["http", "://", "127.0.0.", "1", ":8787/x"].join(""),
  "link-fragment": ["/inv", "ite#", "some-token"].join(""),
  "link-fragment (reset)": ["/res", "et#", "some-token"].join(""),
  "link-fragment (reset slash)": ["/res", "et/#", "some-token"].join(""),
  "app-address (https)": ["https", "://", "local", "host", ":8443/x"].join(""),
  "app-address (ipv6)": ["http", "://", "[::", "1]", ":8787"].join(""),
  uuid: ["0a1b2c3d", "1111", "4222", "8333", "a1b2c3d4e5f6"].join("-"),
  "uuid (upper case)": ["0A1B2C3D", "1111", "4222", "8333", "A1B2C3D4E5F6"].join("-"),
  "recovery-code (plain)": recoveryShape(),
  "recovery-code (groups)": groupsOf(recoveryShape(), 4),
  "admin-code (plain)": adminShape(),
  "admin-code (groups)": groupsOf(adminShape(), 4),
};

/** A capture file with the five made-up constants of today's, as distinct values built at run time. */
const MADE_UP = {
  PASSWORD: ["first", "made", "up", "value"].join(" "),
  NEW_PASSWORD: ["second", "made", "up", "value"].join(" "),
  RECOVERY_PASSWORD: ["third", "made", "up", "value"].join(" "),
  INVITED_PASSWORD: ["fourth", "made", "up", "value"].join(" "),
  MADE_UP_RECOVERY_CODE: ["ZYX", "WVU"].join("") + "-code",
};
function captureSource(constants = MADE_UP) {
  const lines = Object.entries(constants).map(([name, value]) => `const ${name} = ${JSON.stringify(value)};`);
  return `${lines.join("\n")}\nconst NOT_A_SECRET = "a plain constant";\nconst PEOPLE = { one: { password: PASSWORD } };\n`;
}

function secretsFolder(files) {
  const directory = folder();
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(directory, name)), { recursive: true });
    write(directory, name, content);
  }
  return directory;
}

function scan(directory, constants = MADE_UP) {
  const file = path.join(folder(), "capture.spec.mjs");
  writeFileSync(file, captureSource(constants));
  return run(SECRETS, [directory, "--capture-file", file]);
}

describe("check-no-secrets.mjs", () => {
  test("a clean folder passes with one summary line", () => {
    const directory = secretsFolder({ "01-one-1280.dom.json": '{"title":"A page","elements":[]}', "sub/02-two-1280.aria.yml": '- button "Go"\n' });
    const result = scan(directory);
    assert.equal(result.status, 0, result.out);
    assert.match(result.out.trim(), /^NO SECRETS 2 files, \d+ bytes, 8 kinds checked$/);
  });

  test("each kind fails, once per file and kind, and no value is printed", () => {
    const files = {};
    let index = 0;
    const expected = [];
    for (const [label, value] of Object.entries(PLANTED)) {
      index += 1;
      const name = `${String(index).padStart(2, "0")}-planted.txt`;
      files[name] = `before ${value} after ${value}\n`;
      expected.push([name, label.split(" ")[0]]);
    }
    const lonely = Object.keys(MADE_UP)[0];
    files["99-made-up.txt"] = `text ${MADE_UP[lonely]} text\n`;
    expected.push(["99-made-up.txt", "made-up-secret"]);
    const result = scan(secretsFolder(files));
    assert.equal(result.status, 1, result.out);
    for (const [name, kind] of expected) assert.ok(result.out.includes(`SECRET ${name} | ${kind}`), `${name} | ${kind} missing from:\n${result.out}`);
    // Each file named exactly once for its own kind: the same value twice in a file gives one line.
    for (const [name, kind] of expected) {
      const count = result.out.split("\n").filter((line) => line === `SECRET ${name} | ${kind}`).length;
      assert.equal(count, 1, `${name} | ${kind} printed ${count} times`);
    }
    for (const value of [...Object.values(PLANTED), ...Object.values(MADE_UP)]) assert.ok(!result.out.includes(value), "a planted value was printed");
    assert.match(result.out, /FOUND \d+ findings in \d+ of \d+ files/);
  });

  test("near-misses pass clean", () => {
    const lines = [
      "A".repeat(15),
      ["ABCD", "EFGH", "JKLM"].join(" "),
      recoveryShape(15),
      recoveryShape(17),
      groupsOf(recoveryShape(12), 4),
      brokenRuns(adminShape(23)),
      brokenRuns(adminShape(25)),
      "abcdefghijklmnop",
      "/res" + "et and /inv" + "ite/ without a hash",
      "local" + "host without a scheme",
      ["0a1b2c3d", "1111", "4222", "8333", "a1b2c3d4e5f"].join("-"),
    ];
    const result = scan(secretsFolder({ "near.txt": lines.join("\n") }));
    assert.equal(result.status, 0, result.out);
  });

  test("a made-up value is caught in its JSON-escaped and YAML-quoted forms", () => {
    const tricky = { ...MADE_UP, PASSWORD: ["say \"hi\" and it's ", "a\\b", " end"].join("") };
    const value = tricky.PASSWORD;
    const forms = { "json.json": JSON.stringify({ v: value }), "yaml.yml": `- textbox: '${value.replace(/'/g, "''")}'\n` };
    for (const [name, content] of Object.entries(forms)) {
      assert.ok(!content.includes(value), "the fixture must hold only the escaped form");
      const result = scan(secretsFolder({ [name]: content }), tricky);
      assert.equal(result.status, 1, `${name}: ${result.out}`);
      assert.ok(result.out.includes(`SECRET ${name} | made-up-secret`), `${name}: ${result.out}`);
    }
  });

  test("a made-up secret is caught under each constant name", () => {
    for (const name of Object.keys(MADE_UP)) {
      const result = scan(secretsFolder({ "x.txt": `a ${MADE_UP[name]} b` }));
      assert.equal(result.status, 1, `${name}: ${result.out}`);
      assert.ok(result.out.includes("SECRET x.txt | made-up-secret"), `${name}: ${result.out}`);
    }
  });

  test("a folder is refused when it is missing or holds no file", () => {
    const missing = run(SECRETS, [path.join(scratch, "no-such-folder")]);
    assert.equal(missing.status, 2, missing.out);
    const empty = run(SECRETS, [folder()]);
    assert.equal(empty.status, 2, empty.out);
  });

  test("a bad command line is refused", () => {
    assert.equal(run(SECRETS, []).status, 2);
    assert.equal(run(SECRETS, [folder(), "--unknown"]).status, 2);
    assert.equal(run(SECRETS, [folder(), "--capture-file"]).status, 2);
  });

  test("fewer than five made-up constants in the capture file exits 2", () => {
    const { MADE_UP_RECOVERY_CODE: left, ...four } = MADE_UP;
    assert.ok(left);
    const result = scan(secretsFolder({ "x.json": "{}" }), four);
    assert.equal(result.status, 2, result.out);
    assert.match(result.out, /fewer than the 5 expected/);
  });

  test("the real capture file holds at least five constants (the default path works)", () => {
    const result = run(SECRETS, [secretsFolder({ "x.json": "{}" })]);
    assert.equal(result.status, 0, result.out);
  });
});
