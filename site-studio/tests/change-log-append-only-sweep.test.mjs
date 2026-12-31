// Nothing in the product changes or removes an entry of a project's change log (version 6 story 2.4, E04-REQ-40): a
// source sweep over server/, shared/, src/, scripts/ and deploy/. The table and the constant that holds its name appear
// only in server/project-room/changeLog.ts, which holds its creation, its index, one insertion and readings, and no
// other statement. Nothing empties a project's whole store either. Each rule is shown to catch a planted breakage.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOG_FILE = "server/project-room/changeLog.ts";
const TABLE = "${CHANGE_LOG_TABLE}";

const SWEPT = ["server", "shared", "src", "scripts", "deploy"].flatMap((folder) =>
  readdirSync(path.join(root, folder), { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /\.(ts|tsx|mts|js|jsx|mjs)$/.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .filter((full) => !full.split(path.sep).includes("node_modules"))
    .map((full) => [path.relative(root, full).split(path.sep).join("/"), readFileSync(full, "utf8")]));

/** Every string literal of a text, its comments removed, without its quotes and with whitespace collapsed. */
function literals(text) {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  return (code.match(/`(?:[^`\\]|\\.)*`|'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/gs) ?? []).map((one) => one.slice(1, -1).replace(/\s+/g, " ").trim());
}

/** What the sources break of the rule, as a list of findings; empty when they keep it. */
function findings(files) {
  const found = [];
  for (const [name, text] of files) {
    if (name !== LOG_FILE && /change_log|CHANGE_LOG_TABLE/.test(text)) found.push(`${name} names the table`);
    if (/\bdeleteAll\s*\(/.test(text)) found.push(`${name} empties a whole store`);
  }
  // A statement may name the table itself and not by the constant: it is judged the same. The name alone is the constant's.
  const statements = literals(files.find(([name]) => name === LOG_FILE)[1])
    .map((one) => (one === "change_log" ? one : one.replace(/\bchange_log\b/gi, TABLE)))
    .filter((one) => one.includes(TABLE) && one !== `${TABLE}_at`);
  const allowed = [`CREATE TABLE IF NOT EXISTS ${TABLE} (`, `CREATE INDEX IF NOT EXISTS ${TABLE}_at ON ${TABLE} (at)`, `INSERT INTO ${TABLE} (`, "SELECT "];
  for (const statement of statements) {
    if (!allowed.some((start) => statement.startsWith(start))) found.push(`a statement that is not allowed: ${statement.slice(0, 40)}`);
    // Nothing is appended to an allowed one.
    if (/;|\b(UPDATE|DELETE|DROP|ALTER|REPLACE|UPSERT|ON CONFLICT|TRIGGER)\b/i.test(statement)) found.push(`a statement that changes: ${statement.slice(0, 40)}`);
  }
  const insertions = statements.filter((one) => /\bINSERT\b/i.test(one));
  if (insertions.length !== 1) found.push(`${insertions.length} insertions`);
  return found;
}

const withLog = (change) => SWEPT.map(([name, text]) => (name === LOG_FILE ? [name, change(text)] : [name, text]));
const planted = (statement) => withLog((text) => `${text}\nconst planted = \`${statement}\`;\n`);

describe("the change log is only added to (E04-REQ-40)", () => {
  it("has its creation, its index, one insertion and readings, in one file, and no other statement anywhere", () => {
    assert.ok(SWEPT.some(([name]) => name === LOG_FILE));
    assert.deepEqual(findings(SWEPT), []);
  });

  for (const [what, files] of [
    ["an update", planted(`UPDATE ${TABLE} SET account_name = 'x' WHERE id = 1`)],
    ["a deletion", planted(`DELETE FROM ${TABLE} WHERE id = 1`)],
    ["a deletion that names the table itself", planted("DELETE FROM change_log WHERE id = 1")],
    ["a removal of the table", planted(`DROP TABLE ${TABLE}`)],
    ["a second writer", planted(`INSERT INTO ${TABLE} (at) VALUES (1)`)],
    ["a writer that replaces", withLog((text) => text.replace("INSERT INTO", "INSERT OR REPLACE INTO"))],
    ["the table named elsewhere", [...SWEPT, ["server/planted.ts", "sql.exec('DELETE FROM change_log')"]]],
    ["a whole store emptied", [...SWEPT, ["server/planted.ts", "await ctx.storage.deleteAll();"]]],
  ]) {
    it(`would catch ${what}`, () => assert.notDeepEqual(findings(files), []));
  }
});
