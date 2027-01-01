// The unsaved edits of an account whose page another account takes over (version 6 story 2.3, story 5; E03-REQ-22, 23, 28,
// 29), kept in `localStorage` for that account alone, for 7 days. Nothing else of a shared project is ever written to the
// browser (INV-4). No imports: main.jsx loads it, and Node tests over a stand-in.
//
// One entry for each page that was replaced, so that two tabs never write over each other:
// `site-survey-design:unsaved:‹account›:‹random›`. The account is in the key alone. The value is JSON with exactly:
//
// - `v`: the format's number, 1.
// - `projectId`: the project.
// - `keptAt`: when it was written, in milliseconds. It goes when it is 7 days old, is dated later than now, or does not
//   read as this form.
// - `edits`: one or more, each one unsaved edit of the page as the header counted it:
//   - `item`, `id`, `floorId`: what it is an edit of, as the queue has it (saveQueue.js). `floorId` is null for one of the
//     whole project; of a building it is its first floor's.
//   - `kind`, `name`, `place`: what the list of unsaved edits showed of it: its kind, its name and its building and floor.
//   - `action`: 'add', 'change' or 'delete'; or 'typed' for an item of which a field holds a text and nothing else waits.
//   - `version`: the version of the item that the edit was made on, in the store; null when the store had nothing of it, as
//     for an addition, and for a deletion of an addition that had no answer. It is never a version that a refusal named or that a later reading found someone else's (INV-3): put
//     back, the edit may go only on this version, or on the one that this person's own unanswered save made of it.
//   - `values`: of an addition all its values, of a change those that the store does not have as the page has them, by the
//     names of the values the store saves. Unrounded and uncut. Not of a deletion, nor of a typed edit.
//   - `sent`: the values of each sending of this item that had no answer, any of which the store may have made, or may
//     still make; null for a sending of a deletion. Each was made on `version`, or for an addition on nothing. Empty says
//     that nothing of the edit can have been saved.
//   - `base`: all the values of the item as the store had them at `version`, there exactly when `sent` holds values and
//     `version` is not null. A store's item at the next version is this person's own change only if it is `base` with one
//     of `sent` over it, by the whole item; where a colleague's is that too, nobody can tell. Where several additions of an
//     item were open and it was found changed since, `base` is what the last one asked about would have made.
//   - `why`: why it is not saved, when that stays true: 'access' (the right to edit was lost: never sent by itself),
//     'changed' or 'deleted' (someone else did), 'changedSince', 'deletedSince' or 'used' (it may have been saved, and was
//     changed or deleted since), or 'refused' (the store refused the values), with `line`, what the list said of it, which
//     repeats nothing that was typed. Absent when it only waited to be sent.
//   - `deletionNotSaved`: true when a deletion was taken back and the item is on the page again. With `action` 'delete' there
//     is nothing else of the edit, and it is not to be put back.
//   - `typed`: `{ field, text, isUnreadable }` for each text typed and not a value: the field's name as the list calls it
//     and the text as typed; `isUnreadable` where the browser gave no text for what the field showed.
//   - `floor`: `{ id, name }`, of a new building alone: its first floor, made by the same change.
//
// Never an email, an account's or a project's name, an image, a key, a password or a token.
//
// An entry is changed by reading it and writing it again (`takeKept`). "Put back" and "Discard" hold the browser's lock for
// tabs while they do (KeptNotices.jsx). A page at a plain HTTP address has no lock: there, two tabs that take from one entry
// at the same instant can write over each other, so that an edit one of them took is in the entry again and is offered again.
// No edit that neither took is lost, and one put back twice is saved once, by the store's versions and identifiers.

export const KEPT_PREFIX = 'site-survey-design:unsaved:';
/** 7 days: an entry this old or older is removed. */
export const KEPT_MAX_AGE_MS = 604_800_000;
/** The kinds of item that are saved (sync/itemKinds.js; a test holds the two together, so that main.jsx loads no more). */
export const KEPT_KINDS = ['building', 'floor', 'placement', 'device', 'obstruction', 'route', 'zone', 'note', 'analysis', 'capacity'];
const ACTIONS = ['add', 'change', 'delete', 'typed'];
const WHY = ['access', 'changed', 'changedSince', 'deleted', 'deletedSince', 'used', 'refused'];

const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isText = value => typeof value === 'string';
const isId = value => isText(value) && value !== '';
/** An object with every part that `parts` names as required, and no part that it does not name, each as its check has it. */
const shaped = (value, parts, optional = {}) => isObject(value)
  && Object.entries(parts).every(([name, check]) => Object.hasOwn(value, name) && check(value[name]))
  && Object.keys(value).every(name => Object.hasOwn(parts, name) || (Object.hasOwn(optional, name) && optional[name](value[name])));

const isTyped = value => shaped(value, { field: isText, text: isText }, { isUnreadable: is => is === true });
const isFloor = value => shaped(value, { id: isId, name: isText });
/** Names that no item's value has, and that a later reader could take for something else than a value. */
const NOT_NAMES = ['__proto__', 'constructor', 'prototype'];
const isValues = value => isObject(value) && Object.keys(value).every(name => !NOT_NAMES.includes(name));
/**
 * The store had nothing of the item only for an addition, for a field's text, and for a deletion of an addition that had no
 * answer, which `sent` then holds.
 */
const hasItsVersion = ({ action, version, sent, deletionNotSaved }) => version !== null || action === 'add' || action === 'typed'
  || (action === 'delete' && !deletionNotSaved && sent.some(Boolean));

const isEdit = edit => shaped(edit, {
  item: item => KEPT_KINDS.includes(item),
  id: isId,
  floorId: id => id === null || isId(id),
  kind: isText,
  name: isText,
  place: isText,
  action: action => ACTIONS.includes(action),
  version: version => version === null || (Number.isInteger(version) && version > 0),
  sent: sent => Array.isArray(sent) && sent.every(values => values === null || isValues(values)),
}, {
  values: isValues,
  base: isValues,
  why: why => WHY.includes(why),
  line: isText,
  deletionNotSaved: is => is === true,
  typed: typed => Array.isArray(typed) && typed.length > 0 && typed.every(isTyped),
  floor: isFloor,
}) && (edit.action === 'add' || edit.action === 'change') === Object.hasOwn(edit, 'values')
  && (edit.action !== 'typed' || Object.hasOwn(edit, 'typed'))
  && (!Object.hasOwn(edit, 'line') || edit.why === 'refused')
  && hasItsVersion(edit)
  && Object.hasOwn(edit, 'base') === (edit.action !== 'add' && edit.version !== null && edit.sent.some(Boolean));

/** The entry that `text` holds, or null when it is not exactly this form: the one check, of what is written and read. */
export function parseKept(text) {
  if (!isText(text)) return null;
  let entry;
  try {
    entry = JSON.parse(text);
  } catch {
    return null;
  }
  return shaped(entry, {
    v: v => v === 1,
    projectId: isId,
    keptAt: Number.isFinite,
    edits: edits => Array.isArray(edits) && edits.length > 0 && edits.every(isEdit),
  }) ? entry : null;
}

/** An entry's text. A number that JSON cannot carry goes as null, as it is sent. */
export const keptText = entry => JSON.stringify(entry);

const isExpired = ({ keptAt }, now) => keptAt > now || now - keptAt >= KEPT_MAX_AGE_MS;

/**
 * Writes `entry` under `accountId`, reads it back and compares, as some browsers take a value without keeping it. Answers
 * whether all of it is kept; when not, nothing of it is left. Never throws.
 */
export function writeKept({ storage, accountId, entry, random = () => crypto.randomUUID() }) {
  if (!storage) return false;
  let key;
  try {
    const text = keptText(entry);
    if (!parseKept(text)) return false;
    key = `${KEPT_PREFIX}${accountId}:${random()}`;
    storage.setItem(key, text);
    if (storage.getItem(key) === text) return true;
  } catch {
    // Not kept, whatever stopped it.
  }
  try {
    if (key !== undefined) storage.removeItem(key);
  } catch {
    // Nothing that can be reached is left.
  }
  return false;
}

/** The keys of storage that begin with `prefix`. */
function keysOf(storage, prefix) {
  const keys = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (typeof key === 'string' && key.startsWith(prefix)) keys.push(key);
  }
  return keys;
}

/**
 * Removes every entry that is 7 days old, is dated in the future or cannot be read, whoever's it is; other keys are left
 * alone. `now` is a clock, read after each entry, so that one another tab writes meanwhile is not taken for the future's.
 */
export function purgeKept({ storage, now }) {
  if (!storage) return;
  try {
    for (const key of keysOf(storage, KEPT_PREFIX)) {
      const entry = parseKept(storage.getItem(key));
      if (!entry || isExpired(entry, now())) storage.removeItem(key);
    }
  } catch {
    // Storage that cannot be read holds nothing the page can offer.
  }
}

const prefixOf = accountId => `${KEPT_PREFIX}${accountId}:`;

/**
 * The account's entries that are not yet to go, `{ key, entry }`, the oldest first: read by its own key alone, so no other
 * account's is ever opened (INV-1). Never throws.
 */
export function readKept({ storage, accountId, now }) {
  if (!storage || !accountId) return [];
  try {
    return keysOf(storage, prefixOf(accountId))
      .map(key => ({ key, entry: parseKept(storage.getItem(key)) }))
      .filter(({ entry }) => entry && !isExpired(entry, now))
      .sort((a, b) => a.entry.keptAt - b.entry.keptAt || (a.key < b.key ? -1 : 1));
  } catch {
    return [];
  }
}

/** How many edits are kept for the account. */
export function keptCount({ storage, accountId, now }) {
  return readKept({ storage, accountId, now }).reduce((count, { entry }) => count + entry.edits.length, 0);
}

/**
 * Takes the edits that `refs` name, `{ key, item, id }`, out of the account's entries, and no other's. A ref may have
 * `leaves`, an edit that takes the place of the one taken: what of it stays in the offer (putBack.js). An entry keeps its
 * key and its time with what is left of it, and goes when nothing is. It is read back, as some browsers take a value
 * without keeping it: one that cannot be written back stays whole, and so does one that would be no entry with what a
 * ref leaves.
 * Answers the refs whose edits this call took out: nothing else may be put back, or it would stay in the offer too.
 */
export function takeKept({ storage, accountId, refs }) {
  const taken = [];
  if (!storage || !accountId) return taken;
  for (const key of new Set(refs.map(ref => ref.key))) {
    if (!key.startsWith(prefixOf(accountId))) continue;
    let before;
    let after;
    let isWritten = false;
    const out = new Set();
    try {
      before = storage.getItem(key);
      const entry = parseKept(before);
      if (!entry) continue;
      const edits = entry.edits.flatMap((edit) => {
        const ref = refs.find(each => each.key === key && each.item === edit.item && each.id === edit.id);
        if (!ref) return [edit];
        out.add(ref);
        return ref.leaves ? [ref.leaves] : [];
      });
      if (out.size === 0) continue;
      after = edits.length === 0 ? null : keptText({ ...entry, edits });
      // Nor is what the form refuses written, as `writeKept` has it: the offer could not read it.
      if (after !== null && !parseKept(after)) continue;
      if (after === null) storage.removeItem(key);
      else storage.setItem(key, after);
      isWritten = true;
      if (storage.getItem(key) === after || !restore(storage, key, before)) taken.push(...out);
    } catch {
      // Before the writing nothing is changed. After it, the reading back failed: it is read once more.
      if (!isWritten) continue;
      try {
        if (storage.getItem(key) === after || !restore(storage, key, before)) taken.push(...out);
      } catch {
        // Nothing says how it stands: what was there is written once more, so that no edit is gone and said to be kept.
        try {
          storage.setItem(key, before);
          if (storage.getItem(key) !== before) taken.push(...out);
        } catch {
          // Not to be written, or not to be read back: it goes on the page rather than be nowhere. Were it still in the
          // storage too, the store's versions and identifiers keep it from being saved twice.
          taken.push(...out);
        }
      }
    }
  }
  return taken;
}

/**
 * Writes `before` under `key` again where the writing left something that is no entry, and reads it back. Where nothing is
 * there, or an entry, another tab may have removed or written it, a sign-out say, and that stands. Answers false where the
 * writing back was taken and not kept.
 */
function restore(storage, key, before) {
  const now = storage.getItem(key);
  if (now === null || parseKept(now)) return true;
  storage.setItem(key, before);
  return storage.getItem(key) === before;
}

/**
 * Reads the account's entries that `refs` name, and answers a function that writes them back as they were, for a page that
 * has taken edits out of them and then cannot show them (putBack.js). Never throws.
 */
export function holdKept({ storage, accountId, refs }) {
  const texts = new Map();
  if (storage && accountId) {
    for (const key of new Set(refs.map(ref => ref.key))) {
      if (!key.startsWith(prefixOf(accountId))) continue;
      try {
        texts.set(key, storage.getItem(key));
      } catch {
        // One that cannot be read is not taken from either.
      }
    }
  }
  return () => {
    for (const [key, text] of texts) {
      if (text === null) continue;
      try {
        storage.setItem(key, text);
      } catch {
        // Nothing more can be done: what is on the page is then all there is of it.
      }
    }
  };
}

/** Removes the account's entries, whatever they hold, and no other account's (E03-REQ-29). */
export function removeKept({ storage, accountId }) {
  if (!storage) return;
  try {
    for (const key of keysOf(storage, prefixOf(accountId))) storage.removeItem(key);
  } catch {
    // Nothing to remove that can be reached.
  }
}
