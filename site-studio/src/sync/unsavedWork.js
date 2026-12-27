// What leaving the page would lose (version 6 story 2.3; E03-REQ-01 to 05): one answer, for the browser's leave-page
// warning, for the warning before signing out and for keeping the page under the session-ended dialog.
//
// `wouldBeLost` works the answer out, `{ edits, unfinished }`: `edits` is the number of items that the header counts as
// Saving or Unsaved, a half-typed value included (saveState.js), and `unfinished` whether work is begun that the header
// does not count. `createHeldWork` holds the page's latest answer, and has the browser warn while it is not empty.

export const NOTHING_LOST = Object.freeze({ edits: 0, unfinished: false });

/**
 * `unsaved` is the rows of `notSaved`. `drawing`: a shape, a path or an area is being drawn, or an alignment made.
 * `noteChanged`: a survey note's form holds a change. `typedName`: the name the form of a building or a floor holds
 * that it did not open with, `{ kind, name, buildingId }`, or null. `formRows` is the rows of those forms: a name that
 * one of them has, sent and not known to be saved, is counted there and is not unfinished too.
 */
export function wouldBeLost({ unsaved, drawing = false, noteChanged = false, typedName = null, formRows = [] }) {
  const nameTyped = typedName !== null && !formRows.some(({ named }) => named.kind === typedName.kind && named.name === typedName.name
    && (typedName.buildingId === undefined || named.buildingId === typedName.buildingId));
  return { edits: unsaved.size, unfinished: drawing || noteChanged || nameTyped };
}

export const holdsWork = ({ edits, unfinished }) => edits > 0 || unfinished;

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
  const listeners = new Set();
  const ask = (event) => {
    event.preventDefault();
    event.returnValue = '';
  };
  function listen() {
    const wanted = !gone && holdsWork(lost);
    if (wanted === asking) return;
    asking = wanted;
    page[wanted ? 'addEventListener' : 'removeEventListener']('beforeunload', ask);
  }
  return {
    now: () => lost,
    holds: () => holdsWork(lost),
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
