// Story 1.19, spec 13: how the deployed run on access tokens is judged, and its record (criterion 54, D-12,
// D-24). Both are made from facts alone: counts, the spread of the waits, times, versions, the log check's reply
// and answer, and the clean-up. Never a password, a code, a key, a cookie, a token or an address.
import { LEFT_DEPLOYED } from "./activity-export-record.mjs";
import { yesNo } from "./sessions-record.mjs";

export { LEFT_DEPLOYED };

/** What is sent, and what must come back: the token's 300 a minute accepted (CG-04), the rest refused. */
export const REQUESTS = 360;
export const ACCEPTED = 300;
export const REFUSED = REQUESTS - ACCEPTED;
/** The connections the answers must have come over, at the least. */
export const CONNECTIONS_MIN = 6;
/** Every request must start within this time of the first. */
export const START_WITHIN_MS = 20_000;
/** A burst that took longer shows nothing: the limit counts a sliding minute, so the first requests no longer count. */
export const BURST_WITHIN_MS = 60_000;

/** The keys the product owner may press about Cloudflare's log, and what each says. */
export const LOG_ANSWERS = Object.freeze({ h: "hidden", s: "shown", n: "request not found" });
export const NOT_ANSWERED = "not answered";
/** How the product refuses a token in the address (D-12). */
export const LOG_CHECK_STATUS = 400;
export const LOG_CHECK_REFUSAL = "token_in_address";

const seconds = (ms) => (ms / 1000).toFixed(1);

/** A `Retry-After` as whole seconds from 1 to 60, or null. */
function waitOf(retryAfter) {
  const wait = typeof retryAfter === "string" && /^[1-9]\d?$/.test(retryAfter) ? Number(retryAfter) : null;
  return wait !== null && wait <= 60 ? wait : null;
}

function spreadOf(waits) {
  if (waits.length === 0) return null;
  const sorted = [...waits].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  const median = Number.isInteger(middle) ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[Math.floor(middle)];
  return { least: sorted[0], median, most: sorted.at(-1) };
}

/**
 * A burst's facts from its answers, `{ status, retryAfter, startedAt, endedAt }`, status 0 for a request that got
 * none. A request without an answer counts in the times too: it took until it was given up.
 */
export function summariseBurst({ answers, connections }) {
  const statuses = {};
  const waits = [];
  let badWaits = 0;
  for (const { status, retryAfter } of answers) {
    statuses[status] = (statuses[status] ?? 0) + 1;
    if (status !== 429) continue;
    const wait = waitOf(retryAfter);
    if (wait === null) badWaits += 1;
    else waits.push(wait);
  }
  const first = answers.reduce((least, { startedAt }) => Math.min(least, startedAt), Infinity);
  const after = (field) => answers.reduce((most, answer) => Math.max(most, answer[field] - first), 0);
  return { sent: answers.length, statuses, waits: spreadOf(waits), badWaits, connections, lastStartMs: after("startedAt"), lastAnswerMs: after("endedAt") };
}

/**
 * `{ result, reasons }`: "pass", "fail", or "shows nothing" for a burst that was too slow, which is decided first.
 */
export function judgeBurst({ sent, statuses, badWaits, connections, lastStartMs, lastAnswerMs }) {
  const slow = [];
  if (lastAnswerMs > BURST_WITHIN_MS) slow.push(`the requests took longer than ${BURST_WITHIN_MS / 1000} seconds`);
  if (lastStartMs > START_WITHIN_MS) slow.push(`a request started more than ${START_WITHIN_MS / 1000} seconds after the first`);
  if (slow.length > 0) return { result: "shows nothing", reasons: slow };
  const { 200: accepted = 0, 429: refused = 0, 0: unanswered = 0, ...others } = statuses;
  const reasons = [];
  if (sent !== REQUESTS) reasons.push(`${sent} requests were sent, not ${REQUESTS}`);
  if (accepted !== ACCEPTED) reasons.push(`${accepted} answered 200, not ${ACCEPTED}`);
  if (refused !== REFUSED) reasons.push(`${refused} answered 429, not ${REFUSED}`);
  for (const [status, count] of Object.entries(others)) reasons.push(`${count} answered ${status}`);
  if (unanswered > 0) reasons.push(`${unanswered} got no answer`);
  if (badWaits > 0) reasons.push(`${badWaits} answered 429 without a Retry-After from 1 to 60`);
  if (connections < CONNECTIONS_MIN) reasons.push(`the answers came over ${connections} connections, fewer than ${CONNECTIONS_MIN}`);
  return { result: reasons.length === 0 ? "pass" : "fail", reasons };
}

const text = (value) => (typeof value === "string" ? value : null);

function pickLogCheck(source) {
  if (!source) return null;
  const { at, status, refusal, answer } = source;
  const refused = status === LOG_CHECK_STATUS && refusal === LOG_CHECK_REFUSAL;
  return { at, status, refusal, answer, result: refused && answer === LOG_ANSWERS.h ? "pass" : "fail" };
}

/**
 * The run's record: this builder's fields alone, each result decided here. It passes only when nothing stopped the
 * run, the last burst passed, the made-up value was refused and is hidden in the log, and the Worker is gone.
 */
export function buildRunRecord(observed) {
  const bursts = (observed.bursts ?? []).map(({ at, sinceDeployMs, facts }) => ({ at, sinceDeployMs, ...facts, ...(facts ? judgeBurst(facts) : { result: "not finished", reasons: [] }) }));
  const record = {
    startedAt: text(observed.startedAt),
    finishedAt: text(observed.finishedAt),
    worker: text(observed.worker),
    wranglerVersion: text(observed.wranglerVersion) ?? "unknown",
    commit: text(observed.source?.commit) ?? "unknown",
    localChanges: text(observed.source?.localChanges) ?? "unknown",
    deployExit: observed.deployExit ?? "unknown",
    bursts,
    limit: bursts.at(-1)?.result ?? "not run",
    logCheck: pickLogCheck(observed.logCheck),
    cleanup: observed.cleanup ? { deleteExit: observed.cleanup.deleteExit, confirmedGone: yesNo(observed.cleanup.confirmedGone) } : null,
    stopped: text(observed.stopped),
    error: text(observed.error),
  };
  const passed = record.limit === "pass" && record.logCheck?.result === "pass" && record.cleanup?.confirmedGone === "yes" && !record.stopped && !record.error;
  return { ...record, exitCode: passed ? 0 : 1, result: passed ? "pass" : "fail" };
}

function burstLines(burst, index) {
  const started = [`### Try ${index + 1}, at ${burst.at}: ${burst.result}`, "", `- Started ${seconds(burst.sinceDeployMs)} s after the deploy command ended`];
  if (burst.result === "not finished") return [...started, ""];
  const { 200: accepted = 0, 429: refused = 0, 0: unanswered = 0, ...others } = burst.statuses;
  const other = Object.entries(others).map(([status, count]) => `, ${count} × ${status}`);
  const { waits } = burst;
  return [
    ...started,
    ...burst.reasons.map((reason) => `- Reason: ${reason}`),
    `- Answers to ${burst.sent} requests: ${accepted} × 200, ${refused} × 429${other.join("")}, ${unanswered} without an answer`,
    `- \`Retry-After\` of the 429s: ${waits ? `least ${waits.least} s, median ${waits.median} s, most ${waits.most} s` : "none"}; missing or not from 1 to 60: ${burst.badWaits}`,
    `- Connections: ${burst.connections} (at least ${CONNECTIONS_MIN})`,
    `- After the first start: the last request started at ${seconds(burst.lastStartMs)} s (within ${START_WITHIN_MS / 1000} s), the last answer came at ${seconds(burst.lastAnswerMs)} s (within ${BURST_WITHIN_MS / 1000} s)`,
    "",
  ];
}

/** The record as `deploy/acceptance/runs/tokens-‹date›.md` holds it. */
export function buildRecordMarkdown(observed) {
  const record = buildRunRecord(observed);
  const { logCheck, cleanup } = record;
  const lines = [
    "# Access tokens on Cloudflare: run record",
    "",
    "Story 1.19, spec 13 (criterion 54, D-12, D-24). Written by `deploy/acceptance/tokens.mjs`. It holds no password, code, key, cookie, access token or address.",
    "",
    `- Started ${record.startedAt}, finished ${record.finishedAt}`,
    `- Commit: ${record.commit} (local changes in site-studio/, run records aside: ${record.localChanges})`,
    `- Wrangler: ${record.wranglerVersion}`,
    `- Worker: ${record.worker}`,
    `- Result: ${record.result === "pass" ? "PASS" : "FAIL"}`,
  ];
  if (cleanup) lines.push(`- Deploy command: exit ${record.deployExit}`);
  if (record.stopped) lines.push(`- Stopped: ${record.stopped}`);
  if (record.error) lines.push(`- Error: ${record.error}`);
  lines.push("", `## ${ACCEPTED} requests a minute with one token: ${record.limit}`, "", ...record.bursts.flatMap(burstLines));
  lines.push(`## A made-up value in an address, in Cloudflare's log: ${logCheck?.answer ?? "not run"}`, "");
  if (logCheck) lines.push(`- Sent at ${logCheck.at}; answered: ${logCheck.status === 0 ? "nothing" : `status ${logCheck.status}`}${logCheck.refusal ? ` (${logCheck.refusal})` : ""}`, "");
  lines.push("## Clean-up", "");
  if (!cleanup) lines.push("- Nothing was deployed, so nothing was deleted");
  else if (cleanup.confirmedGone === "no") lines.push(`- ${LEFT_DEPLOYED}: ${record.worker} (delete exit ${cleanup.deleteExit}), not confirmed gone. Delete it by hand.`);
  else if (cleanup.deleteExit === 0) lines.push("- Worker deleted: yes (delete exit 0), and confirmed gone");
  else lines.push(`- The Worker is not there, confirmed (delete exit ${cleanup.deleteExit})`);
  lines.push("");
  return lines.join("\n");
}
