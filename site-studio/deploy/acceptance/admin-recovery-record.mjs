// Story 1.13, spec 5: the run record of the deployed administrator recovery run (D-14, criterion
// 14). Only this file's own fields reach the record: the date, Wrangler's version, the commit the
// run was made from and whether its checkout had local changes, the Worker's name, and per run the
// seconds to success and the reply codes seen. Never a code, a password, a hash, a key, a set-up
// code, a cookie or an address.

export const yesNo = (value) => (value ? "yes" : "no");

/** The number of timed runs (D-14). */
export const RUNS = 3;

/** How many more times the second use is posted, once a second, after `admin_recovery_replaced`. */
export const SECOND_USE_FOLLOW_UPS = 10;

/**
 * 0 only when nothing stopped the run, nothing went wrong (a withheld line counts), all three runs
 * and their second uses pass, and the sign-in and the clean-up pass.
 */
export function exitCodeFor(record) {
  if (record.stopped || record.error) return 1;
  const runs = Array.isArray(record.runs) ? record.runs : [];
  if (runs.length !== RUNS) return 1;
  for (const run of runs) if (!run?.pass || !run?.secondUse?.pass) return 1;
  if (!record.signIn?.pass || !record.cleanup?.pass) return 1;
  return 0;
}

const pick = (source, fields) => {
  if (!source || typeof source !== "object") return null;
  const out = {};
  for (const field of fields) if (field in source) out[field] = source[field];
  return out;
};

const REPLY_LABEL = /^(?:ok|no answer|status \d{1,3}|[a-z_]{1,64})$/;
const label = (value) => (typeof value === "string" && REPLY_LABEL.test(value) ? value : value === null || value === undefined ? null : "other");
const number = (value) => (typeof value === "number" && Number.isFinite(value) ? value : null);

const COMMIT = /^[0-9a-f]{40}$/;
const YES_NO_UNKNOWN = ["yes", "no", "unknown"];

/** The commit the run was made from and whether its checkout had local changes; null when not read. */
function pickSource(source) {
  if (!source || typeof source !== "object") return null;
  return {
    commit: typeof source.commit === "string" && COMMIT.test(source.commit) ? source.commit : "unknown",
    localChanges: YES_NO_UNKNOWN.includes(source.localChanges) ? source.localChanges : "unknown",
  };
}

/** One run's record: its own fields only, every reply a label (a code, "ok", "no answer" or "status n"). */
export function pickRun(run) {
  const command = pick(run?.command, ["exitCode", "timedOut", "codeLines"]) ?? {};
  return {
    number: number(run?.number),
    command: { exitCode: number(command.exitCode), timedOut: command.timedOut === "yes" ? "yes" : "no", codeLines: number(command.codeLines) },
    succeeded: run?.succeeded === "yes" ? "yes" : "no",
    seconds: number(run?.seconds),
    pass: run?.pass === true,
    replies: (Array.isArray(run?.replies) ? run.replies : []).map((entry) => ({ reply: label(entry?.reply), count: number(entry?.count) })),
    transientReplies: (Array.isArray(run?.transientReplies) ? run.transientReplies : []).map((entry) => ({ reply: label(entry?.reply), count: number(entry?.count) })),
    unexpectedReplies: (Array.isArray(run?.unexpectedReplies) ? run.unexpectedReplies : []).map(label),
    secondUse: {
      reply: label(run?.secondUse?.reply),
      replies: (Array.isArray(run?.secondUse?.replies) ? run.secondUse.replies : []).map((entry) => ({ reply: label(entry?.reply), count: number(entry?.count) })),
      settled: run?.secondUse?.settled === "yes" ? "yes" : "no",
      pass: run?.secondUse?.pass === true,
    },
  };
}

/** The run record handed back and printed: only the builder's fields. Times are ISO 8601 in UTC. */
export function buildRunRecord(observed) {
  const record = {
    startedAt: observed.startedAt ?? null,
    finishedAt: observed.finishedAt ?? null,
    worker: typeof observed.worker === "string" ? observed.worker : null,
    wranglerVersion: typeof observed.wranglerVersion === "string" ? observed.wranglerVersion : "unknown",
    source: pickSource(observed.source),
    account: pick(observed.account, ["whoamiExit", "readable", "accounts", "namedAccountPresent", "name"]),
    safety: pick(observed.safety, ["notFound", "exitCode"]),
    deploy: pick(observed.deploy, ["exitCode", "timedOut", "setupCodeLines", "deploymentKeyLines", "addressReported", "addressIsWorkers"]),
    setup: pick(observed.setup, ["status", "refusal", "retries"]),
    runs: (Array.isArray(observed.runs) ? observed.runs : []).map(pickRun),
    signIn: pick(observed.signIn, ["status", "secondStep", "pass", "notRun"]),
    cleanup: pick(observed.cleanup, ["deleteExit", "confirmedGone", "pass"]),
    stopped: typeof observed.stopped === "string" ? observed.stopped : null,
    error: typeof observed.error === "string" ? observed.error : null,
  };
  record.exitCode = exitCodeFor(record);
  return record;
}

/** A run's replies in order, a repeat shown once with its count: `admin_recovery_not_issued ×3, ok`. */
export function repliesText(replies) {
  if (!Array.isArray(replies) || replies.length === 0) return "none";
  return replies.map((entry) => (entry.count > 1 ? `${entry.reply} ×${entry.count}` : `${entry.reply}`)).join(", ");
}

const cell = (value) => (value === null || value === undefined ? "–" : String(value));

/** The record as the markdown file `deploy/acceptance/runs/admin-recovery-‹date›.md` holds it. */
export function buildRecordMarkdown(source) {
  const record = buildRunRecord(source);
  const date = typeof record.startedAt === "string" ? record.startedAt.slice(0, 10) : "unknown";
  const lines = [
    "# Administrator recovery on Cloudflare: run record",
    "",
    "Story 1.13, spec 5 (criterion 14, D-14). Written by `deploy/acceptance/admin-recovery.mjs`. It holds no code, password, hash, key, set-up code, cookie or address.",
    "",
    `- Date: ${date} (started ${cell(record.startedAt)}, finished ${cell(record.finishedAt)})`,
    `- Wrangler: ${record.wranglerVersion}`,
    `- Source: ${record.source ? `commit ${record.source.commit}, local changes in site-studio/ (run records aside) ${record.source.localChanges}` : "not recorded"}`,
    `- Worker: ${cell(record.worker)}`,
    `- Result: ${record.exitCode === 0 ? "PASS" : "FAIL"} (exit code ${record.exitCode})`,
  ];
  if (record.stopped) lines.push(`- Stopped: ${record.stopped}`);
  if (record.error) lines.push(`- Error: ${record.error}`);
  if (record.account) lines.push(`- Account check: ${record.account.name === undefined ? "FAIL" : "pass"} (accounts ${cell(record.account.accounts)}, test account present: ${cell(record.account.namedAccountPresent)})`);
  if (record.safety) lines.push(`- Worker absent before the deploy: ${cell(record.safety.notFound)} (listing exit ${cell(record.safety.exitCode)})`);
  if (record.deploy) lines.push(`- Deploy: exit ${cell(record.deploy.exitCode)}, timed out ${cell(record.deploy.timedOut)}, set-up code lines ${cell(record.deploy.setupCodeLines)}, deployment key lines ${cell(record.deploy.deploymentKeyLines)}, address reported ${cell(record.deploy.addressReported)}, the Worker's workers.dev address ${cell(record.deploy.addressIsWorkers)}`);
  if (record.setup) lines.push(`- Set-up: status ${cell(record.setup.status)}${record.setup.refusal ? ` (${record.setup.refusal})` : ""}, retries ${cell(record.setup.retries)}`);
  lines.push(
    "",
    "## Runs",
    "",
    "Seconds are counted from the recovery command's exit to the use's success reply; a use is posted once a second for at most 60 seconds, and a run passes when its use succeeds within 60 seconds of the exit.",
    "Replies in the window: `admin_recovery_replaced`, `admin_recovery_not_issued`, `admin_recovery_code_wrong` and `admin_recovery_wait` are expected and noted; \"no answer\" and `signin_busy` are transport or load noise: they are listed as transient with their counts and do not fail a run, though the 60-second limit still holds; any other reply (any other \"status n\" included) is listed as unexpected and fails the run.",
    "Second use: one more use of the same code must be refused. The spec's matrix names `admin_recovery_used`; as built (D-4) a used current code answers `admin_recovery_not_issued`, and `admin_recovery_used` goes only to the loser of two uses at once. Either counts as refused (ruled 2026-12-09). `admin_recovery_not_issued` comes from a Worker copy holding the current code, or from a copy still holding no code at all, as copies can while the first code spreads (run 1).",
    `\`admin_recovery_replaced\` on the second use comes from a Worker copy still holding an older code: the installation refuses that code as replaced before the entered code is compared. It shows the code was not accepted, but not that a copy holding the current code refused it. It counts as refused (ruled 2026-12-09), and the use is then posted again once a second, at most ${SECOND_USE_FOLLOW_UPS} more times, until a copy answers \`admin_recovery_not_issued\` or \`admin_recovery_used\`. "Settled" says whether the last reply was one of those two. In runs 2 and 3 that means a copy holding the current code refused the use; in run 1 a settled \`admin_recovery_not_issued\` may also come from a copy still holding no code, so it shows no more than \`admin_recovery_replaced\` does. Every reply is recorded in order; any success, and any other reply ("no answer" included: no reply is transient for the second use), fails the run.`,
    "",
    "| Run | Command exit | Seconds to success | Replies, in order | Transient replies | Unexpected replies | Pass | Second use, replies in order | Second use settled | Second use refused | Command timed out | Code lines |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|",
  );
  for (const run of record.runs) {
    lines.push(`| ${cell(run.number)} | ${cell(run.command.exitCode)} | ${run.seconds === null ? "–" : run.seconds.toFixed(1)} | ${repliesText(run.replies)} | ${run.transientReplies.length ? repliesText(run.transientReplies) : "none"} | ${run.unexpectedReplies.length ? run.unexpectedReplies.join(", ") : "none"} | ${run.pass ? "pass" : "FAIL"} | ${run.secondUse.replies.length ? repliesText(run.secondUse.replies) : "not tried"} | ${run.secondUse.replies.length ? run.secondUse.settled : "–"} | ${run.secondUse.pass ? "pass" : "FAIL"} | ${run.command.timedOut} | ${cell(run.command.codeLines)} |`);
  }
  if (record.runs.length === 0) lines.push("| – | – | – | none | none | none | not run | – | – | – | – | – |");
  lines.push("");
  const tried = record.runs.filter((run) => run.secondUse.replies.length > 0);
  lines.push(`- Second uses settled: ${tried.filter((run) => run.secondUse.settled === "yes").length} of ${tried.length} tried (a second use refused only by copies holding an older code still counts as refused)`);
  if (record.signIn) {
    lines.push(record.signIn.notRun
      ? `- Sign-in with the newest password: not run (${record.signIn.notRun})`
      : `- Sign-in with the newest password: status ${cell(record.signIn.status)}, second step asked: ${cell(record.signIn.secondStep)}, ${record.signIn.pass ? "pass" : "FAIL"}`);
  } else {
    lines.push("- Sign-in with the newest password: not reached");
  }
  if (record.cleanup) {
    lines.push(`- Worker deleted: ${record.cleanup.confirmedGone === "yes" ? "yes" : "NO"} (delete exit ${cell(record.cleanup.deleteExit)}, confirmed gone: ${cell(record.cleanup.confirmedGone)})`);
  } else {
    lines.push("- Worker deleted: nothing was deployed");
  }
  lines.push("");
  return lines.join("\n");
}

/** Whether `text` holds any of `values` (empty and non-string values ignored). */
export function holdsAny(text, values) {
  const haystack = String(text);
  return values.some((value) => typeof value === "string" && value.length > 0 && haystack.includes(value));
}
