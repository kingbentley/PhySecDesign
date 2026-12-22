// node take-screenshots.mjs: walks a fresh installation, in order, and retakes every picture.
// Set MANUAL_RUN_FILE to the run file that start-installation.mjs wrote.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ONE_AFTER_ANOTHER = ["1-set-up", "2-sign-in", "3-people-and-projects", "4-accept-invitations", "5-project-members", "6-user-details", "8-reset-link", "7-settings-and-email", "8-forgot-password", "8-my-account", "14-activity-and-recovery"];
const TWO_AT_A_TIME = [["9-workspace", "10-workspace-tasks"], ["11-survey-and-revisions", "12-align-and-search"], ["13-workspace-phone", "15-floors-and-backup"], ["16-shared-browser"]];
const only = process.argv.slice(2);
const unknown = only.filter((name) => ![...ONE_AFTER_ANOTHER, ...TWO_AT_A_TIME.flat()].includes(name));
if (unknown.length) throw new Error(`There is no script called ${unknown.join(", ")}. Give names without .mjs, for example 1-set-up.`);
const walk = (name) => new Promise((done) => {
  const started = Date.now();
  let output = "";
  const child = spawn(process.execPath, [`${HERE}/${name}.mjs`], { env: { ...process.env, MANUAL_LOG: `${process.env.MANUAL_RUN_FILE}.${name}.log` } });
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => { output += data; });
  child.on("exit", (code) => { console.log(`${name}: ${code === 0 ? "ok" : `FAILED\n${output}`} (${Math.round((Date.now() - started) / 1000)} s)`); done(code === 0); });
});
const wanted = (name) => only.length === 0 || only.includes(name);
JSON.parse(readFileSync(process.env.MANUAL_RUN_FILE, "utf8"));
let good = true;
for (const name of ONE_AFTER_ANOTHER) if (wanted(name) && !(await walk(name))) { good = false; if (only.length === 0) break; }
if (good || only.length) for (const pair of TWO_AT_A_TIME) good = (await Promise.all(pair.filter(wanted).map(walk))).every(Boolean) && good;
process.exitCode = good ? 0 : 1;
