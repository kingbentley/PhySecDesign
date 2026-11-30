// Pending input bound to its account (story 1.6, spec 8; D-14, CA-20, CA-48). My account's unsaved
// name is held in memory by the page (`main.jsx`) and mirrored here, in `localStorage`, under its
// account's identifier: `site-survey-design:pending:‹accountId›`, holding
// `{ v: 1, items: { name: { value, changedAt } } }` and nothing else. Never a password or a code.
//
// Every access to storage is in try/catch and answers a plain value: a browser whose storage
// throws (a private window, blocked site data) keeps the page working with the value in memory.
// Each function takes the storage it works on, so the rules are tested in Node over a stand-in
// (tests/pending-input.test.mjs); `pageStorage()` gives the page's own, or null.
//
// The 7-day rule (ruling for finding 19): an entry goes when its newest `changedAt` is 604 800 000
// ms or more before now, when it is malformed, or when it is dated in the future. The purge runs at
// every page load and every time a page becomes visible; nothing runs on a timer. A read re-checks
// the age before it answers. The prototype's IndexedDB draft is not touched here (story 1.7, CA-49).

export const PENDING_PREFIX = 'site-survey-design:pending:';
/** 7 days. An entry this old or older is removed (604 799 999 ms is kept). */
export const PENDING_MAX_AGE_MS = 604_800_000;
const ITEMS = new Set(['name']);

/** The page's `localStorage`, or null when there is none or it cannot be reached. */
export function pageStorage() {
  try {
    return typeof window === 'undefined' ? null : window.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The key of an account's entry. */
export function pendingKey(accountId) {
  return `${PENDING_PREFIX}${accountId}`;
}

/** An entry's items when its text is exactly the declared shape; otherwise null. */
export function parseEntry(text) {
  if (typeof text !== 'string') return null;
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  if (Object.keys(data).length !== 2 || data.v !== 1) return null;
  const { items } = data;
  if (!items || typeof items !== 'object' || Array.isArray(items)) return null;
  const names = Object.keys(items);
  if (names.length === 0 || names.some((name) => !ITEMS.has(name))) return null;
  const parsed = {};
  for (const name of names) {
    const item = items[name];
    if (!item || typeof item !== 'object' || Array.isArray(item) || Object.keys(item).length !== 2) return null;
    if (typeof item.value !== 'string' || typeof item.changedAt !== 'number' || !Number.isFinite(item.changedAt)) return null;
    parsed[name] = { value: item.value, changedAt: item.changedAt };
  }
  return parsed;
}

/** Whether a change made at `changedAt` is past keeping at `now`: dated in the future, or 7 days old or more. */
export function pendingExpired(changedAt, now) {
  return changedAt > now || now - changedAt >= PENDING_MAX_AGE_MS;
}

/** The newest `changedAt` among an entry's items: an entry's age is that of its last change. */
export function newestChange(items) {
  return Math.max(...Object.values(items).map((item) => item.changedAt));
}

/** Whether an entry's text is to be removed at `now`: malformed, or its newest change expired. */
export function entryShouldGo(text, now) {
  const items = parseEntry(text);
  if (!items) return true;
  return pendingExpired(newestChange(items), now);
}

/**
 * Removes every entry under the prefix that is to go; other keys are left alone. Never throws.
 * `now` is a clock (`() => number`), read after each entry is read, so an entry another tab writes
 * while the purge runs is never taken as dated in the future (pull request 14, review round 1); a
 * fixed time is accepted too.
 */
export function purgePending({ storage, now }) {
  if (!storage) return;
  const clock = typeof now === 'function' ? now : () => now;
  try {
    const keys = [];
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (typeof key === 'string' && key.startsWith(PENDING_PREFIX)) keys.push(key);
    }
    for (const key of keys) {
      const text = storage.getItem(key);
      if (entryShouldGo(text, clock())) storage.removeItem(key);
    }
  } catch {
    // Storage that cannot be read holds nothing the page can offer.
  }
}

/**
 * The account's pending name, `{ value, changedAt }`, read by its own key only, the age checked
 * again: an entry that is to go is removed and not answered. Null when there is none.
 */
export function readPendingName({ storage, accountId, now }) {
  if (!storage) return null;
  try {
    const key = pendingKey(accountId);
    const text = storage.getItem(key);
    if (text === null) return null;
    if (entryShouldGo(text, now)) {
      storage.removeItem(key);
      return null;
    }
    return parseEntry(text).name ?? null;
  } catch {
    return null;
  }
}

/** Mirrors this tab's pending name for the account; answers whether it was written. */
export function writePendingName({ storage, accountId, value, changedAt }) {
  if (!storage) return false;
  try {
    storage.setItem(pendingKey(accountId), JSON.stringify({ v: 1, items: { name: { value, changedAt } } }));
    return true;
  } catch {
    return false;
  }
}

/**
 * Compare and delete (ruling 4): the account's entry is removed only while it still holds `value`,
 * this tab's own; another tab's later value is kept.
 */
export function removePendingIfEquals({ storage, accountId, value }) {
  if (!storage) return;
  try {
    const key = pendingKey(accountId);
    const items = parseEntry(storage.getItem(key));
    if (items?.name?.value === value) storage.removeItem(key);
  } catch {
    // Nothing to remove that can be reached.
  }
}

/** A deliberate sign-out's removal: that account's entry, whatever it holds, and no other. */
export function removePending({ storage, accountId }) {
  if (!storage) return;
  try {
    storage.removeItem(pendingKey(accountId));
  } catch {
    // Nothing to remove that can be reached.
  }
}

/**
 * Whether a removed entry (a `storage` event's old value) held exactly this tab's draft `{ value,
 * changedAt }`: the same text written again later is a newer draft, and is kept (pull request 14,
 * review round 1).
 */
export function removedEntryHolds(oldValue, draft) {
  if (!draft) return false;
  const name = parseEntry(oldValue)?.name;
  return Boolean(name) && name.value === draft.value && name.changedAt === draft.changedAt;
}

/**
 * The name a removed entry held, from a `storage` event's old value; null when it held none. The
 * page's `storage` listener now uses `removedEntryHolds` (pull request 14, review round 1); this
 * stays as the plain reading, covered by its unit test.
 */
export function removedName(oldValue) {
  return parseEntry(oldValue)?.name?.value ?? null;
}
