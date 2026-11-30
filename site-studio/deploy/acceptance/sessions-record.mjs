// Story 1.6, spec 9: the record builder of the deployed sessions run (D-16). Each check's pass test
// takes what was observed and answers `{ pass, record }`; the record keeps outcomes only. Of a
// session's place it keeps the country code and whether a city and an address were present, never
// a city, an address, a cookie or a password (tests/acceptance-sessions.test.mjs).

export const yesNo = (value) => (value ? "yes" : "no");

/** Check 4's secret name: a name with spaces, which the API should refuse (story 1.5 spec 9, check 10). */
export const INVALID_SECRET_NAME = "ACCEPTANCE INVALID NAME";

/** A two-character country code as Cloudflare gives it (ISO 3166-1, or T1 and XX), else null. */
export function countryCode(value) {
  return typeof value === "string" && /^[A-Z][A-Z0-9]$/.test(value) ? value : null;
}

// The app's own device words (server/auth/device.ts): a label is recorded only when it is made of them.
const BROWSER_WORDS = ["Edge", "Opera", "Firefox", "Samsung Internet", "Chrome", "Safari", "Unknown browser"];
const SYSTEM_WORDS = ["iPhone", "iPad", "Android", "ChromeOS", "Windows", "macOS", "Linux", "unknown system"];

/** A device label as the app makes it, else "present (not the app's words)", or null when absent. */
export function deviceWords(value) {
  if (typeof value !== "string" || value.trim() === "") return null;
  const [browser, system, ...rest] = value.split(" on ");
  return rest.length === 0 && BROWSER_WORDS.includes(browser) && SYSTEM_WORDS.includes(system) ? value : "present (not the app's words)";
}

const present = (value) => typeof value === "string" && value.trim() !== "";

/** What the record keeps of one session from `GET /api/v1/account`. */
export function sessionFacts(session) {
  return {
    current: yesNo(session?.current === true),
    device: deviceWords(session?.device),
    lastUsedAtPresent: yesNo(present(session?.lastUsedAt)),
    addressPresent: yesNo(present(session?.address)),
    cityPresent: yesNo(present(session?.city)),
    countryPresent: yesNo(present(session?.country)),
    country: countryCode(session?.country),
  };
}

const sessionsOf = (accountRead) => (accountRead?.status === 200 && Array.isArray(accountRead.sessions) ? accountRead.sessions : null);

/** Check 1: two sign-ins, the account read; two sessions, one current, device labels present. */
export function check1Pass({ signIns, accountRead }) {
  const sessions = sessionsOf(accountRead);
  const facts = sessions ? sessions.map(sessionFacts) : [];
  const signedIn = Array.isArray(signIns) && signIns.length === 2 && signIns.every((entry) => entry?.status === 200 && entry.signedIn === true);
  const current = facts.filter((entry) => entry.current === "yes").length;
  const labels = facts.length > 0 && facts.every((entry) => entry.device !== null);
  const record = {
    signIns: (signIns ?? []).map((entry) => ({ status: entry?.status ?? null, signedIn: yesNo(entry?.signedIn === true) })),
    accountReadStatus: accountRead?.status ?? null,
    sessions: facts.length,
    current,
    currentFirst: yesNo(facts[0]?.current === "yes"),
    deviceLabelsPresent: yesNo(labels),
    devices: facts.map((entry) => entry.device),
  };
  return { pass: signedIn && sessions !== null && facts.length === 2 && current === 1 && labels, record };
}

/**
 * Check 2: `country` present on each session (the city recorded as present or absent); absent on
 * both is recorded as "Cloudflare supplied none", not a failure.
 */
export function check2Pass({ accountRead }) {
  const sessions = sessionsOf(accountRead);
  const facts = sessions ? sessions.map(sessionFacts) : [];
  // "Present" means a country code the record can keep; anything else counts as absent.
  const withCountry = facts.filter((entry) => entry.country !== null).length;
  let outcome;
  let pass;
  if (!sessions || facts.length === 0) {
    outcome = "account not read";
    pass = false;
  } else if (facts.length !== 2) {
    outcome = "not two sessions";
    pass = false;
  } else if (withCountry === facts.length) {
    outcome = "country on each session";
    pass = true;
  } else if (withCountry === 0) {
    outcome = "Cloudflare supplied none";
    pass = true;
  } else {
    outcome = "country on some sessions only";
    pass = false;
  }
  const record = {
    outcome,
    sessions: facts.map(({ current, country, countryPresent, cityPresent, addressPresent }) => ({ current, countryPresent, country, cityPresent, addressPresent })),
  };
  return { pass, record };
}

/** Check 3: "Sign out everywhere else"; the other jar's next session read answers signed out. */
export function check3Pass({ signOutOthers, otherRead, currentRead, sessionsAfter }) {
  const record = {
    signOutOthersStatus: signOutOthers?.status ?? null,
    sessionsEnded: Number.isInteger(signOutOthers?.sessionsEnded) ? signOutOthers.sessionsEnded : null,
    otherReadStatus: otherRead?.status ?? null,
    otherSignedOut: yesNo(otherRead?.status === 200 && otherRead.signedIn === false),
    currentStillSignedIn: yesNo(currentRead?.status === 200 && currentRead.signedIn === true),
    sessionsListedAfter: Number.isInteger(sessionsAfter) ? sessionsAfter : null,
  };
  const pass = signOutOthers?.status === 200 && record.sessionsEnded === 1 && record.otherSignedOut === "yes" && record.currentStillSignedIn === "yes" && record.sessionsListedAfter === 1;
  return { pass, record };
}

/**
 * Check 4 (row 11): the invalid-name put's exit code and whether the name is in the next list. A
 * record, complete when the put ended within its limit and the list was read.
 */
export function check4Pass({ put, list, name }) {
  const names = list?.exitCode === 0 && Array.isArray(list.names) ? list.names : null;
  const listed = names === null ? null : names.includes(name ?? INVALID_SECRET_NAME);
  const exitCode = typeof put?.exitCode === "number" ? put.exitCode : null;
  let outcome;
  if (put?.timedOut || exitCode === null) outcome = "not shown (the put did not end within its limit)";
  else if (listed === null) outcome = "not shown (the next list could not be read)";
  else if (exitCode !== 0) outcome = listed ? "failed put exited non-zero, yet the name is listed" : "failed put exited non-zero: refused and not stored";
  else outcome = listed ? "accepted: exit 0 and the name stored, so no failed put was made" : "failed put exited 0: nothing stored (the case row 11 exists to catch)";
  const record = {
    putExit: exitCode,
    putTimedOut: yesNo(Boolean(put?.timedOut)),
    listExit: list?.exitCode ?? null,
    nameListed: listed === null ? "list not read" : yesNo(listed),
    secretsListed: names === null ? null : names.length,
    outcome,
  };
  return { pass: !put?.timedOut && exitCode !== null && listed !== null, record };
}

/** Check 5: the Worker deleted and gone from the list. */
export function check5Pass({ deleteExit, confirmedGone }) {
  return { pass: confirmedGone === true, record: { deleteExit: deleteExit ?? null, confirmedGone: yesNo(confirmedGone === true) } };
}

/** 0 only when the run did not stop and checks 1 to 5 each meet their pass column. */
export function exitCodeFor(record) {
  if (record.stopped) return 1;
  for (const number of ["1", "2", "3", "4", "5"]) if (!record.checks?.[number]?.pass) return 1;
  return 0;
}

const pick = (source, fields) => {
  if (!source || typeof source !== "object") return null;
  const out = {};
  for (const field of fields) if (field in source) out[field] = source[field];
  return out;
};

// The fields each check's record may hold; anything else handed in is dropped.
const CHECK_FIELDS = {
  1: ["signIns", "accountReadStatus", "sessions", "current", "currentFirst", "deviceLabelsPresent", "devices", "error", "notRun"],
  2: ["outcome", "sessions", "error", "notRun"],
  3: ["signOutOthersStatus", "sessionsEnded", "otherReadStatus", "otherSignedOut", "currentStillSignedIn", "sessionsListedAfter", "error", "notRun"],
  4: ["putExit", "putTimedOut", "listExit", "nameListed", "secretsListed", "outcome", "error", "notRun"],
  5: ["deleteExit", "confirmedGone", "error", "notRun"],
};

/**
 * The run record: only the builder's own fields. Each check is `{ pass, record, at }`; times are
 * ISO 8601 in UTC.
 */
export function buildRunRecord({ startedAt, finishedAt, account, safety, deploy, setup, stopped, error, checks }) {
  const record = {
    startedAt: startedAt ?? null,
    finishedAt: finishedAt ?? null,
    account: pick(account, ["whoamiExit", "readable", "accounts", "namedAccountPresent", "name", "id"]),
    safety: pick(safety, ["worker", "notFound", "exitCode"]),
    deploy: pick(deploy, ["exitCode", "timedOut", "setupCodeLines", "deploymentKeyLines", "addressReported"]),
    setup: pick(setup, ["status", "refusal", "retries"]),
    stopped: typeof stopped === "string" ? stopped : null,
    error: typeof error === "string" ? error : null,
    checks: {},
  };
  for (const number of ["1", "2", "3", "4", "5"]) {
    const entry = checks?.[number];
    if (!entry) continue;
    record.checks[number] = { pass: Boolean(entry.pass), record: pick(entry.record, CHECK_FIELDS[number]) ?? {}, at: entry.at ?? null };
  }
  record.exitCode = exitCodeFor(record);
  return record;
}

/** Whether `text` holds any of `values` (empty and non-string values ignored). */
export function holdsAny(text, values) {
  const haystack = String(text);
  return values.some((value) => typeof value === "string" && value.length > 0 && haystack.includes(value));
}
