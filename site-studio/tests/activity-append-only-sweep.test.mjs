// No page or server function edits or removes an activity log entry (story 1.14, spec 1; D-14,
// criterion 12): a source sweep over every source under server/, shared/, src/, scripts/ and deploy/.
// The log's tables, and the constants that hold their names, appear only in
// server/installation/activityLog.ts, which exports neither; that file holds, per table, exactly one
// INSERT (no ON CONFLICT, OR REPLACE or REPLACE), only D-4's UPDATEs (each targeting one entry by id
// and requiring its first time within the last minute: its whole predicate one of D-4's, and each
// assignment one of the raise's), and no DELETE, DROP or ALTER. Each rule is also shown to catch a
// planted breakage. The route sweep is in server-tests/activity-routes.test.ts.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = /\.(ts|tsx|mts|js|jsx|mjs)$/;
const LOG_FILE = "server/installation/activityLog.ts";

/** Every source file under a folder, as [relative path, text]; installed packages are not sources. */
function sources(folder) {
  const found = [];
  for (const entry of readdirSync(path.join(root, folder), { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || !SOURCE.test(entry.name)) continue;
    const full = path.join(entry.parentPath ?? entry.path, entry.name);
    const relative = path.relative(root, full).split(path.sep).join("/");
    if (relative.split("/").includes("node_modules")) continue;
    found.push([relative, readFileSync(full, "utf8")]);
  }
  return found;
}

const SWEPT = ["server", "shared", "src", "scripts", "deploy"].flatMap(sources);

/** The tables' names and the constants that hold them. */
const NAMES = ["activity_log", "activity_failure_accounts", "ACTIVITY_LOG_TABLE", "ACTIVITY_FAILURE_ACCOUNTS_TABLE"];
const TABLE_CONSTANTS = { activity_log: "ACTIVITY_LOG_TABLE", activity_failure_accounts: "ACTIVITY_FAILURE_ACCOUNTS_TABLE" };

/** The files other than the log's that name a table or its constant. */
function otherNamers(files) {
  return files.filter(([name, text]) => name !== LOG_FILE && NAMES.some((table) => text.includes(table))).map(([name]) => name);
}

/**
 * Every string literal in a text, of any quote kind, after its comments are removed (an apostrophe in
 * a comment would otherwise open a false literal): wherever SQL could be written.
 */
function stringLiterals(text) {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  return code.match(/`(?:[^`\\]|\\.)*`|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/gs) ?? [];
}

/**
 * D-4's raises, whole (pull request 26, review round 1): per table, the only assignments an UPDATE may
 * make and the only complete predicate it may have, whitespace collapsed. A predicate that merely
 * begins with the right bound, or an assignment to any other column, is a finding.
 */
const PERMITTED_UPDATES = {
  log: {
    assignments: [
      "count = count + 1",
      "last_at = MAX(last_at, ?)",
      "detail = json_set(detail, ?, COALESCE(json_extract(detail, ?), 0) + 1)",
      "detail = json_set(detail, '$.otherAccounts', COALESCE(json_extract(detail, '$.otherAccounts'), 0) + 1)",
    ],
    predicate: "id = ? AND at > ?",
  },
  accounts: {
    assignments: ["count = count + 1"],
    predicate: "entry_id = ? AND account_id = ? AND entry_id IN (SELECT id FROM ${ACTIVITY_LOG_TABLE} WHERE id = ? AND at > ?)",
  },
};

/** A literal's text without its quotes, whitespace collapsed. */
const collapsed = (literal) => literal.slice(1, -1).replace(/\s+/g, " ").trim();

/** The top-level comma-separated parts of an assignment list (commas inside parentheses are not split). */
function assignmentsOf(list) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < list.length; index += 1) {
    const char = list[index];
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (char === "," && depth === 0) {
      parts.push(list.slice(start, index).trim());
      start = index + 1;
    }
  }
  parts.push(list.slice(start).trim());
  return parts;
}

/** What the log's file breaks of D-14's rules, as a list of findings; empty when it keeps them all. */
function logFileFindings(text) {
  const findings = [];
  for (const constant of Object.values(TABLE_CONSTANTS)) {
    if (new RegExp(`export\\s+(const|let|var)\\s+${constant}\\b`).test(text)) findings.push(`exports ${constant}`);
    if (new RegExp(`export\\s*\\{[^}]*\\b${constant}\\b`).test(text)) findings.push(`exports ${constant}`);
  }
  if (/export\s+default/.test(text)) findings.push("has a default export");
  const sql = stringLiterals(text);
  for (const [table, constant] of Object.entries(TABLE_CONSTANTS)) {
    const inserts = sql.filter((statement) => new RegExp(`INSERT\\s+(OR\\s+\\w+\\s+)?INTO\\s+(\\$\\{${constant}\\}|${table}\\b)`, "i").test(statement));
    if (inserts.length !== 1) findings.push(`${inserts.length} INSERTs into ${table}`);
  }
  const allInserts = sql.filter((statement) => /\bINSERT\b/i.test(statement));
  if (allInserts.length !== 2) findings.push(`${allInserts.length} INSERT statements in all`);
  for (const statement of sql) {
    for (const [what, pattern] of [
      ["ON CONFLICT", /\bON\s+CONFLICT\b/i],
      ["OR REPLACE", /\bOR\s+REPLACE\b/i],
      ["REPLACE", /\bREPLACE\b/i],
      ["UPSERT", /\bUPSERT\b/i],
      ["DELETE", /\bDELETE\b/i],
      ["DROP", /\bDROP\b/i],
      ["ALTER", /\bALTER\b/i],
      ["TRUNCATE", /\bTRUNCATE\b/i],
      ["INSERT OR", /\bINSERT\s+OR\b/i],
    ]) {
      if (pattern.test(statement)) findings.push(`a statement with ${what}`);
    }
    if (/\bUPDATE\b/i.test(statement)) {
      if (!/\bUPDATE\s+\$\{ACTIVITY_(LOG|FAILURE_ACCOUNTS)_TABLE\}/.test(statement)) findings.push("an UPDATE of an unnamed table");
      const accountRows = /\bUPDATE\s+(\$\{ACTIVITY_FAILURE_ACCOUNTS_TABLE\}|activity_failure_accounts\b)/.test(statement);
      const permitted = PERMITTED_UPDATES[accountRows ? "accounts" : "log"];
      const parts = /^UPDATE\s+\S+\s+SET\s+(.+?)(?:\s+WHERE\s+(.+))?$/i.exec(collapsed(statement));
      const predicate = parts?.[2] ?? null;
      if (accountRows) {
        // An account row is raised only as one account's row of one entry, that entry by its id within its minute.
        if (predicate !== permitted.predicate) findings.push("an account-rows UPDATE not by its entry and account");
      } else if (predicate !== permitted.predicate) {
        // D-4's raise: one entry by its id, and only while its first time is within the last minute.
        findings.push("an UPDATE without the entry's id and the minute's bound");
      }
      // Only the raise's own assignments: the counts, the last time and the detail's counters.
      const assignments = parts ? assignmentsOf(parts[1]) : [""];
      if (assignments.some((assignment) => !permitted.assignments.includes(assignment))) findings.push("an UPDATE assigning what D-4 does not raise");
    }
  }
  // The bound passed to every UPDATE is the deciding time less one minute (D-4).
  if (!/const\s+FAILURE_WINDOW_MS\s*=\s*60_?000\s*;/.test(text)) findings.push("a failure window other than 60 seconds");
  if (!/const\s+windowStart\s*=\s*at\s*-\s*FAILURE_WINDOW_MS\s*;/.test(text)) findings.push("a window start other than one minute before the deciding time");
  return findings;
}

const logFile = SWEPT.find(([name]) => name === LOG_FILE)?.[1];

describe("The activity log is append-only: the sources (D-14, criterion 12)", () => {
  it("sweeps a real set of files, including the log's module, the shared rules, the page, the scripts and the deployed runs", () => {
    const names = SWEPT.map(([name]) => name);
    assert.ok(names.length > 100, String(names.length));
    for (const expected of [LOG_FILE, "shared/activity.ts", "server/installation/Installation.ts", "src/main.jsx", "scripts/deploy-cloudflare.mjs"]) {
      assert.ok(names.includes(expected), expected);
    }
    assert.ok(names.some((name) => name.startsWith("deploy/")));
    assert.ok(logFile);
  });

  it("names the tables and their constants only in activityLog.ts", () => {
    assert.deepEqual(otherNamers(SWEPT), []);
    for (const name of NAMES) assert.ok(logFile.includes(name), name);
  });

  it("holds one INSERT per table, only D-4's bounded UPDATEs, and no delete, replace, upsert, drop or alter, exporting neither constant", () => {
    assert.deepEqual(logFileFindings(logFile), []);
    const updates = stringLiterals(logFile).filter((statement) => /\bUPDATE\b/i.test(statement));
    assert.equal(updates.length, 3);
  });

  it("would catch a table named in another file", () => {
    const planted = [...SWEPT, ["server/installation/accountStore.ts", "const x = `SELECT * FROM activity_log`;"]];
    assert.deepEqual(otherNamers(planted), ["server/installation/accountStore.ts"]);
    const constant = [...SWEPT, ["src/admin/sneaky.js", "import { ACTIVITY_LOG_TABLE } from '../../server/installation/activityLog';"]];
    assert.deepEqual(otherNamers(constant), ["src/admin/sneaky.js"]);
  });

  it("would catch an exported constant, a second insert, an upsert, a delete, a drop or an alter", () => {
    const plant = (extra) => logFileFindings(`${logFile}\n${extra}\n`);
    assert.ok(plant("export { ACTIVITY_LOG_TABLE };").includes("exports ACTIVITY_LOG_TABLE"));
    assert.ok(plant("const again = `INSERT INTO ${ACTIVITY_LOG_TABLE} (at) VALUES (1)`;").includes("2 INSERTs into activity_log"));
    assert.ok(plant("const again = `INSERT OR REPLACE INTO ${ACTIVITY_FAILURE_ACCOUNTS_TABLE} (entry_id) VALUES (1)`;").includes("a statement with OR REPLACE"));
    assert.ok(plant("const up = `INSERT INTO x (a) VALUES (1) ON CONFLICT DO NOTHING`;").includes("a statement with ON CONFLICT"));
    assert.ok(plant("const gone = `DELETE FROM ${ACTIVITY_LOG_TABLE} WHERE id = ?`;").includes("a statement with DELETE"));
    assert.ok(plant("const gone = `DROP TABLE ${ACTIVITY_LOG_TABLE}`;").includes("a statement with DROP"));
    assert.ok(plant("const gone = `ALTER TABLE ${ACTIVITY_LOG_TABLE} ADD COLUMN x`;").includes("a statement with ALTER"));
    // In a quoted string of either kind, not only a template.
    assert.ok(plant("const gone = 'DELETE FROM activity_log WHERE id = ?';").includes("a statement with DELETE"));
    assert.ok(plant('const gone = "DROP TABLE activity_failure_accounts";').includes("a statement with DROP"));
    assert.ok(plant("const again = 'INSERT INTO activity_log (at) VALUES (1)';").includes("2 INSERTs into activity_log"));
  });

  it("would catch an UPDATE without the minute's bound, or one by something other than the entry's id", () => {
    const unbounded = logFile.replace("WHERE id = ? AND at > ?`", "WHERE id = ?`");
    assert.notEqual(unbounded, logFile);
    assert.ok(logFileFindings(unbounded).includes("an UPDATE without the entry's id and the minute's bound"));
    const plant = (extra) => logFileFindings(`${logFile}\n${extra}\n`);
    assert.ok(plant("const edit = `UPDATE ${ACTIVITY_LOG_TABLE} SET detail = ? WHERE kind = ?`;").includes("an UPDATE without the entry's id and the minute's bound"));
    assert.ok(plant("const edit = `UPDATE ${ACTIVITY_LOG_TABLE} SET detail = ?`;").includes("an UPDATE without the entry's id and the minute's bound"));
    // An account-rows UPDATE bounded only by its subquery, raising every account of the entry.
    const everyAccount =
      "const edit = `UPDATE ${ACTIVITY_FAILURE_ACCOUNTS_TABLE} SET count = count + 1 WHERE entry_id = ? AND entry_id IN (SELECT id FROM ${ACTIVITY_LOG_TABLE} WHERE id = ? AND at > ?)`;";
    const everyAccountFindings = plant(everyAccount);
    assert.ok(everyAccountFindings.includes("an account-rows UPDATE not by its entry and account"));
    assert.ok(!everyAccountFindings.includes("an UPDATE without the entry's id and the minute's bound"));
    const longer = logFile.replace(/const\s+FAILURE_WINDOW_MS\s*=\s*60_000\s*;/, "const FAILURE_WINDOW_MS = 3_600_000;");
    assert.ok(logFileFindings(longer).includes("a failure window other than 60 seconds"));
  });

  it("would catch a raise that assigns another column, though no UPDATE is added (pull request 26, review round 1)", () => {
    const updates = (text) => stringLiterals(text).filter((statement) => /\bUPDATE\b/i.test(statement)).length;
    // The entry's raise also editing its project name.
    const renamed = logFile.replace("SET count = count + 1, last_at = MAX(last_at, ?)", "SET count = count + 1, project_name = ?, last_at = MAX(last_at, ?)");
    assert.notEqual(renamed, logFile);
    assert.equal(updates(renamed), 3);
    assert.deepEqual(logFileFindings(renamed), ["an UPDATE assigning what D-4 does not raise"]);
    // An account row's raise also editing its name.
    const accountRenamed = logFile.replace("UPDATE ${ACTIVITY_FAILURE_ACCOUNTS_TABLE} SET count = count + 1", "UPDATE ${ACTIVITY_FAILURE_ACCOUNTS_TABLE} SET count = count + 1, name = ?");
    assert.notEqual(accountRenamed, logFile);
    assert.equal(updates(accountRenamed), 3);
    assert.deepEqual(logFileFindings(accountRenamed), ["an UPDATE assigning what D-4 does not raise"]);
  });

  it("would catch a predicate widened after the right bound, on an entry's raise or an account row's (pull request 26, review round 1)", () => {
    // `OR failure_key IS NULL` also selects every entry that is not a failure (D-14).
    const widened = logFile.replace("WHERE id = ? AND at > ?`", "WHERE id = ? AND at > ? OR failure_key IS NULL`");
    assert.notEqual(widened, logFile);
    assert.deepEqual(logFileFindings(widened), ["an UPDATE without the entry's id and the minute's bound"]);
    // The account rows' subquery widened to every entry.
    const widenedRows = logFile.replace("WHERE id = ? AND at > ?)`", "WHERE id = ? AND at > ? OR 1 = 1)`");
    assert.notEqual(widenedRows, logFile);
    assert.deepEqual(logFileFindings(widenedRows), ["an account-rows UPDATE not by its entry and account"]);
  });
});
