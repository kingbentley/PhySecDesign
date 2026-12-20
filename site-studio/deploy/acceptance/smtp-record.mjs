// Story 1.18, spec 4: what the real SMTP run concludes and records (deploy/acceptance/smtp.mjs): how an
// attempt with the server's number is judged, each host's result (D-1), the guard that keeps secrets out of
// every line, and the record. Nothing here has an outside effect.
//
// The record is built from fixed words, times, numbers and checked labels. It never holds the mailbox's
// address, user name or password, a key, a code, a cookie, a path or the mail server's words.
import { secretShaped } from "./admin-recovery.mjs";
import { yesNo } from "./two-step.mjs";

/** The two forms of encryption (D-4), in the order they are tried. */
export const FORMS = Object.freeze([
  Object.freeze({ encryption: "tls", port: 465, name: "From the start" }),
  Object.freeze({ encryption: "starttls", port: 587, name: "STARTTLS" }),
]);

/** `EMAIL_SEND_OUTCOMES`, and `SMTP_STEPS` with `SMTP_LIMITS`, of shared/email.ts; a test compares them. */
export const OUTCOMES = Object.freeze(["accepted", "unconfirmed", "refused", "not_reached", "secure_failed", "no_secure", "sign_in_not_offered", "not_smtp", "connection_lost", "timed_out"]);
export const STEPS = Object.freeze(["greeting", "hello", "sign_in", "sender", "recipient", "data", "message", "connect", "secure", "reply", "whole"]);

/** Whether a message may have gone, so that its arrival is worth asking about. */
export const mayHaveGone = (attempt) => ["accepted", "unconfirmed", "no answer"].includes(attempt?.outcome);

/** A connection lost once encryption was up and before any whole reply over it (server/email/smtp.ts). */
const DROPPED = "dropped while securing, no sign-in sent";
/** The result of a host that lacks only a ruling on such a drop. */
const PASS_IF_RULED = "pass only if the product owner rules that a connection dropped while securing counts as a refusal (D-1)";

const delivered = (message) => message?.answer === "arrived" || message?.answer === "in spam";

/**
 * An attempt with the server's number, whose certificate names another host: "refused" as wanted; "taken"
 * when its outcome comes only after encryption was up; `DROPPED`, which is neither; else "not shown".
 */
export function judgeNumber(form, attempt) {
  if (!attempt) return "not shown";
  const { outcome, step } = attempt;
  if (outcome === "secure_failed") return "refused";
  if (outcome === "connection_lost" && step === "secure") return DROPPED;
  if (["accepted", "unconfirmed", "sign_in_not_offered"].includes(outcome)) return "taken";
  // With STARTTLS the greeting and the first hello come before encryption, so there they show nothing.
  const early = form.encryption === "tls";
  if (outcome === "refused") return ["greeting", "hello"].includes(step) ? (early ? "taken" : "not shown") : "taken";
  // From the start, a connection lost without the step `secure` was lost after a whole reply over encryption.
  return ["not_smtp", "connection_lost"].includes(outcome) && early ? "taken" : "not shown";
}

/**
 * A host's result (D-1): `missing` says what a pass lacks; `goesBack` whether it is a case D-1 gives back to
 * the product owner (one form alone delivered, or a wrong certificate not shown to be refused), or lacks only
 * their ruling on a connection dropped while securing.
 */
export function judgeHost(host) {
  const of = (form) => `port ${form.port} (${form.name})`;
  const forms = FORMS.map((form, index) => {
    const attempt = host?.numbers?.[index]?.attempt ?? null;
    return { form, attempt, delivered: delivered(host?.messages?.[index]), number: judgeNumber(form, attempt) };
  });
  const missing = [];
  for (const { form, attempt, delivered: arrived, number } of forms) {
    if (number === "taken") missing.push(`the wrong certificate was taken on ${of(form)}`);
    if (!arrived) missing.push(`no message was delivered by ${of(form)}`);
    else if (number === DROPPED) missing.push(`the connection was dropped while securing, with no sign-in sent, on ${of(form)}`);
    else if (number === "not shown") {
      // For this form it comes only once encryption was reported as ready, perhaps before any reply: worth a closer look.
      const late = form.encryption === "tls" && attempt?.outcome === "timed_out" && attempt.step === "reply";
      missing.push(`the wrong certificate was not shown to be refused on ${of(form)}${late ? " (a reply over encryption did not come in time: look closer)" : ""}`);
    }
  }
  if (forms.some(({ number }) => number === "taken")) return { result: "not a pass: the wrong certificate was taken", missing, goesBack: false };
  if (missing.length === 0) return { result: "pass", missing, goesBack: false };
  const arrived = forms.filter((form) => form.delivered);
  const goesBack = host?.complete === true && arrived.length > 0;
  // A pass was answered above, so here at least one attempt was dropped.
  if (forms.every((form) => form.delivered && form.number !== "not shown")) return { result: PASS_IF_RULED, missing, goesBack };
  return { result: "not a pass", missing, goesBack };
}

/** What a result that goes back asks of the product owner, for the record and the last lines. */
export const goesBackText = ({ result }) =>
  `This goes back to the product owner with ${result === PASS_IF_RULED ? "one question to rule: whether a connection dropped while securing counts as a refusal (D-1)" : "D-1's choices: one form alone, D-5 (b), or a failure"}`;

// ---------------------------------------------------------------------------------------------
// Secrets.

/** The forms a value could be shown in, lower-cased; base64 without its padding, so that it is found either way. */
function formsOf(value) {
  const forms = [];
  for (const text of new Set([value, value.toLowerCase()])) {
    const bytes = Buffer.from(text, "utf8");
    forms.push(text, bytes.toString("base64").replace(/=+$/, ""), bytes.toString("base64url"), JSON.stringify(text).slice(1, -1), encodeURIComponent(text));
  }
  return forms.map((form) => form.toLowerCase());
}

/** Holds the run's secrets in memory and says whether a text holds one, in any of its forms, or anything shaped like a key or a code. */
export function createSecretGuard() {
  const forms = new Set();
  const holdsValue = (text) => {
    const haystack = String(text).toLowerCase();
    return [...forms].some((form) => haystack.includes(form));
  };
  const add = (value) => {
    if (typeof value === "string" && value.trim() !== "") for (const form of formsOf(value)) forms.add(form);
  };
  return {
    add,
    /** A user name and password, also as `AUTH PLAIN` sends them. */
    addSignIn(user, password) {
      for (const value of [user, password, `\0${user}\0${password}`]) add(value);
    },
    /** Whether the text holds one of the values; `holds` also finds anything shaped like a key or a code. */
    holdsValue,
    holds: (text) => secretShaped(text) || holdsValue(text),
  };
}

// ---------------------------------------------------------------------------------------------
// The record.

export const HOSTS = Object.freeze({ cloudflare: "Cloudflare", selfhost: "Self-hosted" });

/** 0 only for a pass on both hosts, with nothing stopped or withheld and the clean-up confirmed. */
export function exitCodeFor(observed) {
  const passed = Object.keys(HOSTS).every((kind) => judgeHost(observed.hosts?.[kind]).result === "pass");
  return passed && !observed.stopped && !observed.withheld && cleanupConfirmed(observed.cleanup) ? 0 : 1;
}

/** Whether every part of the clean-up that was needed is confirmed. */
export const cleanupConfirmed = (cleanup) => Array.isArray(cleanup) && cleanup.every(({ state }) => state !== "NOT CONFIRMED");

const refusedAtSignIn = (attempt) => attempt?.outcome === "refused" && attempt.step === "sign_in";

/** What else was not as it should be on a host that was reached. It does not change the gate's result. */
export function remarksOn(kind, host) {
  if (!host) return [];
  const remarks = [];
  if (host.hostKind !== kind) remarks.push(host.hostKind ? `Settings names the host as ${host.hostKind}, not the expected ${kind}` : "the kind of host in Settings was not read");
  if (!host.wrong.attempt) remarks.push(`the wrong password was not tried: ${host.wrong.notTried ?? "the run stopped before it"}`);
  else if (!refusedAtSignIn(host.wrong.attempt)) remarks.push(`the wrong password was NOT refused at the sign-in: ${outcomeText(host.wrong.attempt)}`);
  return remarks;
}

const REMOVED = { yes: "confirmed by the product owner", no: "no, not yet, the product owner says" };
const seconds = (ms) => (ms === null ? "–" : (ms / 1000).toFixed(1));
const cell = (value) => (value === null || value === undefined ? "–" : String(value));

/** An attempt's outcome, with the installation's own refusal where nothing was tried. */
export const outcomeText = ({ outcome, refusal }) => (refusal ? `${outcome} (${refusal})` : outcome);

function hostLines(kind, host) {
  const lines = ["", `## ${HOSTS[kind]}`, ""];
  if (!host) return [...lines, "Not reached."];
  lines.push(
    `- Set-up and sign-in: ${host.signedIn ? "done" : "not done"}`,
    `- Settings names the host as \`${host.hostKind ?? "not read"}\`${host.hostKind && host.hostKind !== kind ? `: NOT the expected \`${kind}\`` : ""}`,
    "",
    "| Attempt | Port | Encryption | Started (UTC) | Outcome | Number | Step | Seconds | Tries | Seen |",
    "|---|---|---|---|---|---|---|---|---|---|",
  );
  const row = (what, form, { attempt, notTried }, seen) => {
    const head = `| ${what} | ${form.port} | ${form.name} |`;
    if (!attempt) return `${head} – | not tried: ${notTried ?? "the run stopped before it"} | – | – | – | – | ${seen} |`;
    return `${head} ${attempt.at} | ${outcomeText(attempt)} | ${cell(attempt.number)} | ${cell(attempt.step)} | ${seconds(attempt.ms)} | ${attempt.tries} | ${seen} |`;
  };
  host.messages.forEach((message, index) => lines.push(row("Message to the mailbox", FORMS[index], message, message.answer ? `${message.answer}${message.reading ? `; ${message.reading}` : ""}` : (mayHaveGone(message.attempt) ? "not answered" : "not asked"))));
  lines.push(row("Wrong password", host.wrong.form ?? FORMS[0], host.wrong, host.wrong.attempt ? (refusedAtSignIn(host.wrong.attempt) ? "refused, as expected" : "not as expected") : "–"));
  host.numbers.forEach((number, index) => lines.push(row("Server by its number", FORMS[index], number, `wrong certificate: ${judgeNumber(FORMS[index], number.attempt)}`)));
  return lines;
}

function logLine(log) {
  if (!log) return "not asked";
  if (log.answer !== "yes") return log.answer;
  return `yes, ${log.reason ?? "which was not answered"}`;
}

/** The record, one entry a line. `observed` is the run's own notes; every free value in it was checked when noted. */
export function buildRecordMarkdown(observed) {
  const { hosts = {}, cleanup, d21 = {} } = observed;
  const results = Object.keys(HOSTS).map((kind) => [kind, judgeHost(hosts[kind])]);
  const lines = [
    "# Email by SMTP on both hosts: run record",
    "",
    "Story 1.18, spec 4: experiment R13 (criteria 2, 3, 12 and 13; D-1, D-2, D-5, D-21). Written by `deploy/acceptance/smtp.mjs`. It holds no address, user name, password, key, code or cookie, and none of the mail server's words.",
    "",
    `- Started ${cell(observed.startedAt)}, finished ${cell(observed.finishedAt)}`,
    `- Source: commit ${observed.source?.commit ?? "unknown"}, local changes in site-studio/ (run records aside): ${observed.source?.localChanges ?? "unknown"}`,
    `- Versions: Wrangler ${observed.versions?.wrangler ?? "unknown"}, workerd ${observed.versions?.workerd ?? "unknown"}, Node ${observed.versions?.node ?? "unknown"}`,
    `- Mail server: ${cell(observed.provider)}${observed.number ? `, by its number ${observed.number}` : ""}`,
    `- Workers: ${cell(observed.worker)} (the installation), ${cell(observed.probe)} (the clock probe)`,
    `- Account check: ${observed.accountOk ? "pass" : "FAIL"}; both names free before the run: ${yesNo(observed.namesFree)}`,
  ];
  if (observed.stopped) lines.push(`- Stopped: ${observed.stopped.why}${observed.stopped.where ? `, at: ${observed.stopped.where}` : ""}`);
  for (const { why, where } of observed.later ?? []) lines.push(`- Failed later: ${why}, at: ${where}`);
  if (observed.withheld) lines.push("- A line was withheld, since it would have held a secret value");
  lines.push("", "## Result", "");
  for (const [kind, judged] of results) {
    const { result, missing, goesBack } = judged;
    lines.push(`- ${HOSTS[kind]}: ${result}${missing.length && hosts[kind] ? `. ${missing.join("; ")}` : hosts[kind] ? "" : ". The run did not reach it"}`);
    for (const remark of remarksOn(kind, hosts[kind])) lines.push(`  - ${remark}`);
    if (goesBack) lines.push(`  - ${goesBackText(judged)}`);
  }
  const passed = exitCodeFor(observed) === 0;
  lines.push(`- The run: ${passed ? "pass on both hosts" : "not a pass on both hosts, or not complete"}`);
  lines.push("- The gate is the product owner's to rule, in `decisions.md`: only that opens builds 6 and 7.");
  lines.push("", "A pass on a host is D-1's: both forms delivered (a spam folder counts), and for both the server called by its number refused while encryption was being set up.");
  for (const kind of Object.keys(HOSTS)) lines.push(...hostLines(kind, hosts[kind]));
  if (hosts.selfhost) {
    const reasons = observed.reasons;
    lines.push("", `- workerd's log held NotValidForName: ${reasons ? yesNo(reasons.NotValidForName) : "not read"}; UnknownIssuer: ${reasons ? yesNo(reasons.UnknownIssuer) : "not read"}. Nothing else of it was kept.`);
  }
  if (observed.selfHostedStarted) lines.push("- The self-hosted configuration was `deploy/selfhost/config.capnp`, its network included, with one line more in a temporary copy: a `SETUP_CODE` binding read from the environment, since set-up needs a code and the delivered file has no binding for one.");

  lines.push("", "## Cloudflare's log", "", `- The installation's log showed the reason: ${logLine(observed.log)} (read by the product owner in the dashboard)`);
  if (observed.log && observed.log.reason !== "NotValidForName") lines.push("- The line for a failed secure connection on Cloudflare (`wording.md`) needs a ruling before build 6.");

  lines.push("", "## Two older questions (D-21)", "", "They do not decide the gate.", "");
  if (d21.routes?.entries) {
    lines.push(`- On Cloudflare every test route answered as the made-up one: ${d21.routes.same ? "yes, not found" : "NO"}`);
    for (const { method, path, answer } of d21.routes.entries) lines.push(`  - ${method} ${path}: ${answer}`);
  } else lines.push(`- The test routes on Cloudflare: not asked (${d21.routes?.notRun ?? "the run stopped before it"})`);
  for (const kind of Object.keys(HOSTS)) {
    const clock = d21.clock?.[kind];
    lines.push(`- The clock after a password hash inside a Durable Object, less the clock before, ${HOSTS[kind]}: ${clock?.values ? clock.values.map((value) => `${value} ms`).join(", ") : `not measured (${clock?.notRun ?? "the run stopped before it"})`}`);
  }

  lines.push("", "## Clean-up", "");
  if (!cleanup?.length) lines.push("- Nothing had been made or deployed.");
  for (const { what, state } of cleanup ?? []) lines.push(`- ${what}: ${state}`);
  lines.push(`- The app password or the mailbox removed: ${REMOVED[observed.removed] ?? "not confirmed"}`);

  lines.push(
    "",
    "## Not shown",
    "",
    "- Whether the server ever answered with a number alone: the product's answer does not tell.",
    "- `expectedServerHostname`: the product does not give one, so the attempts by number show what each host does without it.",
    ...(Object.values(hosts).some((host) => host.numbers.some(({ attempt }) => attempt)) ? ["- The attempts by number used a made-up user name and password, so that a certificate wrongly taken could not cost the mailbox a failed sign-in."] : []),
    "- Any other mail provider, port or kind of sign-in; a self-hosted installation on Linux or in Docker.",
    "",
  );
  return lines.join("\n");
}
