// Story 1.14, spec 6: the run record of the deployed 100,000-entry export (D-17, criterion 17). Only
// this file's own fields reach the record: the date, the commit the run was made from and whether its
// checkout had local changes, Wrangler's version, the Worker's name, the rows exported and the log's
// size, the seed time and the export time, the clean-up and the rebuild, and pass or fail. Never a
// password, a set-up code, a deployment key, a cookie or an address.

export const yesNo = (value) => (value ? "yes" : "no");

/** The seed: 100 calls of 1,000 entries (D-17). */
export const SEED_CALLS = 100;
export const SEED_COUNT = 1000;
/** The export must hold at least this many rows, equal to the log's size just before it (criterion 17). */
export const MIN_ROWS = SEED_CALLS * SEED_COUNT;
/** The download must complete within 15 minutes of pressing Export CSV (criterion 17). */
export const EXPORT_LIMIT_MS = 15 * 60_000;

/**
 * The export's header, as `src/admin/activityExport.js` writes it (wording.md's Export text). Kept
 * here because this script runs under plain Node, which cannot load that module's TypeScript import;
 * tests/acceptance-activity-export.test.mjs checks the two are the same.
 */
export const EXPORT_HEADER = Object.freeze(["Time (UTC)", "Last time (UTC)", "Who", "Via", "What", "Detail", "Account", "Account's email", "Project", "Network address", "Count", "Marks"]);

/** What a deleted Worker that could not be confirmed gone is recorded as (D-17). */
export const LEFT_DEPLOYED = "Worker left deployed";

const COMMIT = /^[0-9a-f]{40}$/;
const YES_NO_UNKNOWN = ["yes", "no", "unknown"];
const REFUSAL = /^[a-z_]{1,64}$/;

const number = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const yn = (value) => (value === "yes" ? "yes" : "no");
const pick = (source, fields) => {
  if (!source || typeof source !== "object") return null;
  const out = {};
  for (const field of fields) if (field in source) out[field] = source[field];
  return out;
};

/** The commit the run was made from and whether its checkout had local changes; null when not read. */
function pickSource(source) {
  if (!source || typeof source !== "object") return null;
  return {
    commit: typeof source.commit === "string" && COMMIT.test(source.commit) ? source.commit : "unknown",
    localChanges: YES_NO_UNKNOWN.includes(source.localChanges) ? source.localChanges : "unknown",
  };
}

/**
 * The export's facts, its pass decided here from them alone: the file downloaded within 15 minutes
 * with the export's header, and its rows equal to the log's size read just before the export, which
 * is at least 100,000 and at least the size read before the seed plus 100,000 (D-17).
 */
export function pickExport(source) {
  if (!source || typeof source !== "object") return null;
  const picked = {
    downloaded: yn(source.downloaded),
    timedOut: yn(source.timedOut),
    header: yn(source.header),
    rows: number(source.rows),
    logSize: number(source.logSize),
    sizeBeforeSeed: number(source.sizeBeforeSeed),
    seconds: number(source.seconds),
  };
  picked.pass =
    picked.downloaded === "yes" &&
    picked.timedOut === "no" &&
    picked.header === "yes" &&
    picked.rows !== null &&
    picked.logSize !== null &&
    picked.rows === picked.logSize &&
    picked.logSize >= MIN_ROWS &&
    picked.sizeBeforeSeed !== null &&
    picked.logSize >= picked.sizeBeforeSeed + MIN_ROWS &&
    picked.seconds !== null &&
    picked.seconds * 1000 <= EXPORT_LIMIT_MS;
  return picked;
}

/** The seed's facts: the calls that succeeded, the entries they appended, the seconds, the failed call. */
export function pickSeed(source) {
  if (!source || typeof source !== "object") return null;
  const picked = {
    calls: number(source.calls),
    entries: number(source.entries),
    seconds: number(source.seconds),
    failedCall: number(source.failedCall),
    failedStatus: number(source.failedStatus),
    failedRefusal: typeof source.failedRefusal === "string" && REFUSAL.test(source.failedRefusal) ? source.failedRefusal : null,
  };
  picked.pass = picked.calls === SEED_CALLS && picked.entries === MIN_ROWS && picked.failedCall === null;
  return picked;
}

/** The clean-up's facts: the delete's exit, whether the Worker was confirmed gone, and "Worker left deployed" when not. */
export function pickCleanup(source) {
  if (!source || typeof source !== "object") return null;
  const confirmedGone = yn(source.confirmedGone);
  const deleteExit = typeof source.deleteExit === "number" || source.deleteExit === null || source.deleteExit === "failed to run" ? source.deleteExit : null;
  return { deleteExit, confirmedGone, leftDeployed: confirmedGone === "yes" ? null : LEFT_DEPLOYED, pass: confirmedGone === "yes" };
}

/** The rebuild without the variable: its exit, whether the rebuilt bundle holds the seed route, and whether it passed. */
export function pickRebuild(source) {
  if (!source || typeof source !== "object") return null;
  const exitCode = number(source.exitCode);
  const timedOut = yn(source.timedOut);
  const seedInDist = YES_NO_UNKNOWN.includes(source.seedInDist) ? source.seedInDist : "unknown";
  return { exitCode, timedOut, seedInDist, pass: exitCode === 0 && timedOut === "no" && seedInDist === "no" };
}

/**
 * 0 only when nothing stopped the run and nothing went wrong (a withheld line counts), the seed and
 * the export pass, the Worker was confirmed deleted and the rebuild without the variable passed.
 */
export function exitCodeFor(record) {
  if (record.stopped || record.error) return 1;
  if (!record.seed?.pass || !record.export?.pass) return 1;
  if (!record.cleanup?.pass || !record.rebuild?.pass) return 1;
  return 0;
}

/** The run record handed back and printed: only the builder's fields. Times are ISO 8601 in UTC. */
export function buildRunRecord(observed) {
  const record = {
    startedAt: typeof observed.startedAt === "string" ? observed.startedAt : null,
    finishedAt: typeof observed.finishedAt === "string" ? observed.finishedAt : null,
    worker: typeof observed.worker === "string" ? observed.worker : null,
    wranglerVersion: typeof observed.wranglerVersion === "string" ? observed.wranglerVersion : "unknown",
    source: pickSource(observed.source),
    account: pick(observed.account, ["whoamiExit", "readable", "accounts", "namedAccountPresent", "name"]),
    safety: pick(observed.safety, ["notFound", "exitCode"]),
    deploy: pick(observed.deploy, ["exitCode", "timedOut", "setupCodeLines", "deploymentKeyLines", "addressReported", "addressIsWorkers"]),
    setup: pick(observed.setup, ["status", "refusal", "retries"]),
    signIn: pick(observed.signIn, ["status", "signedIn"]),
    seed: pickSeed(observed.seed),
    export: pickExport(observed.export),
    cleanup: pickCleanup(observed.cleanup),
    rebuild: pickRebuild(observed.rebuild),
    stopped: typeof observed.stopped === "string" ? observed.stopped : null,
    error: typeof observed.error === "string" ? observed.error : null,
  };
  record.exitCode = exitCodeFor(record);
  record.result = record.exitCode === 0 ? "pass" : "fail";
  return record;
}

const cell = (value) => (value === null || value === undefined ? "–" : String(value));
const grouped = (value) => (typeof value === "number" ? value.toLocaleString("en-GB") : "–");

/** The record as the markdown file `deploy/acceptance/runs/activity-export-‹date›.md` holds it. */
export function buildRecordMarkdown(source) {
  const record = buildRunRecord(source);
  const date = typeof record.startedAt === "string" ? record.startedAt.slice(0, 10) : "unknown";
  const lines = [
    "# The activity export on Cloudflare: run record",
    "",
    "Story 1.14, spec 6 (criterion 17, D-17). Written by `deploy/acceptance/activity-export.mjs`. It holds no password, set-up code, deployment key, cookie or address.",
    "",
    `- Date: ${date} (started ${cell(record.startedAt)}, finished ${cell(record.finishedAt)})`,
    `- Commit: ${record.source ? `${record.source.commit} (local changes in site-studio/, run records aside: ${record.source.localChanges})` : "not recorded"}`,
    `- Wrangler: ${record.wranglerVersion}`,
    `- Worker: ${cell(record.worker)}`,
    `- Result: ${record.exitCode === 0 ? "PASS" : "FAIL"} (exit code ${record.exitCode})`,
  ];
  if (record.stopped) lines.push(`- Stopped: ${record.stopped}`);
  if (record.error) lines.push(`- Error: ${record.error}`);
  lines.push(
    "",
    "## Export",
    "",
    `- Rows exported: ${grouped(record.export?.rows)} (the log's size just before the export: ${grouped(record.export?.logSize)}, before the seed: ${grouped(record.export?.sizeBeforeSeed)}; the rows must equal the size, which must be at least ${grouped(MIN_ROWS)} and at least the size before the seed plus ${grouped(MIN_ROWS)})`,
    `- Export time: ${record.export?.seconds === null || record.export?.seconds === undefined ? "–" : `${record.export.seconds.toFixed(1)} s`} (limit ${EXPORT_LIMIT_MS / 60_000} minutes), downloaded ${cell(record.export?.downloaded)}, timed out ${cell(record.export?.timedOut)}, header ${cell(record.export?.header)}: ${record.export?.pass ? "pass" : "FAIL"}`,
    `- Seed time: ${record.seed?.seconds === null || record.seed?.seconds === undefined ? "–" : `${record.seed.seconds.toFixed(1)} s`} for ${cell(record.seed?.calls)} of ${SEED_CALLS} calls of ${grouped(SEED_COUNT)} (${grouped(record.seed?.entries)} entries)${record.seed?.failedCall ? `; call ${record.seed.failedCall} failed (status ${cell(record.seed.failedStatus)}${record.seed.failedRefusal ? `, ${record.seed.failedRefusal}` : ""}) and was not retried` : ""}: ${record.seed?.pass ? "pass" : "FAIL"}`,
    "",
    "## Steps",
    "",
  );
  if (record.account) lines.push(`- Account check: ${record.account.name === undefined ? "FAIL" : "pass"} (accounts ${cell(record.account.accounts)}, test account present: ${cell(record.account.namedAccountPresent)})`);
  if (record.safety) lines.push(`- Worker absent before the deploy: ${cell(record.safety.notFound)} (listing exit ${cell(record.safety.exitCode)})`);
  if (record.deploy) lines.push(`- Deploy (built with SITE_STUDIO_ACTIVITY_SEED=1): exit ${cell(record.deploy.exitCode)}, timed out ${cell(record.deploy.timedOut)}, set-up code lines ${cell(record.deploy.setupCodeLines)}, deployment key lines ${cell(record.deploy.deploymentKeyLines)}, the Worker's workers.dev address ${cell(record.deploy.addressIsWorkers)}`);
  if (record.setup) lines.push(`- Set-up: status ${cell(record.setup.status)}${record.setup.refusal ? ` (${record.setup.refusal})` : ""}, retries ${cell(record.setup.retries)}`);
  if (record.signIn) lines.push(`- Sign-in through the API: status ${cell(record.signIn.status)}, signed in ${cell(record.signIn.signedIn)}`);
  if (record.cleanup) {
    lines.push(
      record.cleanup.pass
        ? `- Worker deleted: yes (delete exit ${cell(record.cleanup.deleteExit)}, confirmed gone: yes)`
        : `- Worker deleted: NO: ${LEFT_DEPLOYED} (delete exit ${cell(record.cleanup.deleteExit)}, confirmed gone: no). Delete it by hand.`,
    );
  } else {
    lines.push("- Worker deleted: nothing was deployed");
  }
  if (record.rebuild) {
    lines.push(`- Rebuilt without SITE_STUDIO_ACTIVITY_SEED: ${record.rebuild.pass ? "yes" : "NO"} (exit ${cell(record.rebuild.exitCode)}, timed out ${record.rebuild.timedOut}, seed route in dist/worker/: ${record.rebuild.seedInDist})`);
  } else {
    lines.push("- Rebuilt without SITE_STUDIO_ACTIVITY_SEED: not needed, nothing was built");
  }
  lines.push("");
  return lines.join("\n");
}

/** Whether `text` holds any of `values` (empty and non-string values ignored). */
export function holdsAny(text, values) {
  const haystack = String(text);
  return values.some((value) => typeof value === "string" && value.length > 0 && haystack.includes(value));
}
