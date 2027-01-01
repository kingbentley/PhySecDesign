// What leaving the page would lose (version 6 story 2.3; E03-REQ-01 to 05): one answer, for the browser's leave-page
// warning, for the warning before signing out and for keeping the page under the session-ended dialog.
//
// `wouldBeLost` works the answer out, `{ edits, unfinished }`: `edits` is the number of items that the header counts as
// Saving, Unsaved or Conflict, a half-typed value included (saveState.js), and `unfinished` whether work is begun that the header
// does not count. `createHeldWork` holds the page's latest answer, and has the browser warn while it is not empty.

import { itemKey } from './saveState.js';

export const NOTHING_LOST = Object.freeze({ edits: 0, unfinished: false });

/**
 * `unsaved` is the rows of `notSaved`. `drawing`: a shape, a path or an area is being drawn, or an alignment made.
 * `noteChanged`: a survey note's form holds a change. `typedName`: the name the form of a building or a floor holds
 * that it did not open with, or null. A name saved in such a form closes it, and is counted as an edit.
 */
export function wouldBeLost({ unsaved, drawing = false, noteChanged = false, typedName = null }) {
  return { edits: unsaved.size, unfinished: drawing || noteChanged || typedName !== null };
}

export const holdsWork = ({ edits, unfinished }) => edits > 0 || unfinished;

/**
 * The page's unsaved edits as they are kept for another account (version 6 story 2.3, story 5): what `queue`
 * (saveQueue.js) says of each item, with the texts that `typedValues` (typedValues.js) holds of it.
 */
export function editsToKeep(queue, typedValues) {
  const edits = new Map(queue.kept().map(edit => [itemKey(edit), edit]));
  for (const { of, texts, isKept } of typedValues.typed()) {
    const key = itemKey(of);
    const edit = edits.get(key) ?? { ...queue.describe(of), action: 'typed', sent: [] };
    // A text that stayed as the right to edit went is never sent by itself.
    edits.set(key, {
      ...edit, ...(isKept && !edit.why ? { why: 'access' } : {}),
      typed: texts.map(({ field, text, isUnreadable }) => ({ field, text, ...(isUnreadable ? { isUnreadable: true } : {}) })),
    });
  }
  return [...edits.values()];
}

/** Whether a survey note's form, `draft`, holds other values than `note`, which it began with (empty for a new one). */
export function noteDiffers(draft, note) {
  // Compared as they are: a photo is long, and this is asked at each render of the form.
  const differ = (ours, theirs, same) => ours.length !== theirs.length || ours.some((row, index) => !same(row, theirs[index]));
  return draft.title !== note.title || draft.notes !== note.notes
    || differ(draft.measurements, note.measurements, (a, b) => a.label === b.label && String(a.value) === String(b.value) && a.unit === b.unit)
    || differ(draft.photos, note.photos, (a, b) => a.name === b.name && a.dataUrl === b.dataUrl);
}

/** The latest answer of the page's workspace, on `page` (the window). */
export function createHeldWork(page) {
  let lost = NOTHING_LOST;
  let asking = false;
  let gone = false;
  let source = null;
  let isKeepingAll = false;
  const listeners = new Set();
  const ask = (event) => {
    event.preventDefault();
    event.returnValue = '';
  };
  const holds = () => isKeepingAll || holdsWork(lost);
  function listen() {
    const wanted = !gone && holds();
    if (wanted === asking) return;
    asking = wanted;
    page[wanted ? 'addEventListener' : 'removeEventListener']('beforeunload', ask);
  }
  return {
    now: () => lost,
    /**
     * The workspace says how its unsaved edits are had, for when the page goes for another account
     * (account/pageAccount.js): `{ gather, release }`. Answers what ends that.
     */
    provide(next) {
      source = next;
      return () => {
        if (source === next) source = null;
      };
    },
    source: () => source,
    holds,
    /**
     * With `is`, the page holds work whatever the workspace says: it is covered for another account, and its queue, being
     * stopped, says nothing more of what it holds.
     */
    keepAll(is) {
      isKeepingAll = is;
      listen();
    },
    report(next) {
      if (next.edits === lost.edits && next.unfinished === lost.unfinished) return;
      lost = next;
      listen();
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** The app is about to load the page again for another account: the browser must not ask, as the person could stay. */
    letGo() {
      gone = true;
      listen();
    },
  };
}
