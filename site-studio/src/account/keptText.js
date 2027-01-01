// What the offer says of one kept edit (version 6 story 2.3, story 6; E03-REQ-26; INV-5), from what the entry holds
// (keptEdits.js): its reasons in words that are true where they are read, its values by the names the list of unsaved edits
// uses, and the text that is copied, in the form of story 3 (sync/unsavedText.js). All of it is data, shown as text.

import { sameValue } from '../sync/sameValue.js';
import { unsavedText, valueLines } from '../sync/unsavedText.js';

const MAY = 'This may have been saved.';
const NOT_KNOWN_DEVICE = 'a device whose name is not known here';
const SINCE = { changedSince: 'changed', deletedSince: 'deleted', used: 'deleted' };
/** What the list's lines ask of a person on the page that holds the edit, or say of that page. None of it is said here. */
const OF_THE_OTHER_PAGE = /\b(Reload(ing)?|sent again|Save again|sign in|signed in|Finish typing|set up|Ask someone|cannot open this project)/i;

/** The sentences of a line of the list that are true away from the page that holds the edit, or ''. */
export const stillTrue = line => line.split(/(?<=\.)\s+/).filter(sentence => !OF_THE_OTHER_PAGE.test(sentence)).join(' ');

/**
 * Whether one of the sendings without an answer would make each of the values shown, so that it is they that may be saved.
 * A sending is taken over `base`, the item as it was: the queue writes more values than it sends, all of an item found
 * deleted and both halves of a position.
 */
function isAmong(values, sent, base) {
  const names = Object.keys(values ?? {});
  return names.length === 0 || sent.some((each) => {
    if (each === null) return false;
    const made = { ...base, ...each };
    return names.every(name => sameValue(made[name], values[name]));
  });
}

/**
 * What of a kept edit may have been saved (INV-5): `may`, which names what had no answer and is null where nothing of the
 * edit's values had one, and `deletion`, the line on a deletion beside them, or null. "May have been saved" is said of each
 * edit with a sending that had no answer, and names what that sending was: what is shown, an earlier change where no
 * sending holds what is shown, a deletion, or a change made before a deletion that was never sent.
 */
export function savedSubjects({ sent, action, name, values, base, deletionNotSaved = false }) {
  const mayBeDeleted = sent.includes(null);
  const mayBeChanged = sent.some(values => values !== null);
  const isDeletion = action === 'delete' && !deletionNotSaved;
  let deletion = null;
  let may = mayBeChanged ? 'This' : null;
  if (deletionNotSaved) deletion = `The deletion of ${name} ${mayBeDeleted ? 'may have been saved' : 'was not saved'}.`;
  else if (isDeletion && mayBeDeleted) may = 'This';
  else if (mayBeDeleted) deletion = 'Its deletion may have been saved.';
  if (mayBeChanged && ((isDeletion && !mayBeDeleted) || (action === 'delete' && deletionNotSaved) || !isAmong(values, sent, base))) may = 'An earlier change of it';
  return { deletion, may, mayBeDeleted };
}

/**
 * The reason of one kept edit, as one or two lines. "Not saved" is said only of what is known not to be.
 */
export function keptReasons(edit) {
  const { why, line, action } = edit;
  const { deletion, may, mayBeDeleted } = savedSubjects(edit);

  const lines = deletion ? [deletion] : [];
  const before = may ? `${may} may have been saved.` : '';
  const after = text => lines.push([before, text].filter(Boolean).join(' '));
  if (Object.hasOwn(SINCE, why)) lines.push(`${may ?? 'This'} may have been saved, and was ${SINCE[why]} since.`);
  // The person's own deletion may be what did it.
  else if (why === 'deleted' && mayBeDeleted) after('It has been deleted since.');
  // A deletion that may have been saved is not called anything that says it was not.
  else if (why === 'access') after(may || mayBeDeleted ? 'Your access had changed.' : 'not saved: access changed');
  // Not who changed it: an entry does not say, and a conflict that was put back may be the person's own change.
  else if (why === 'changed') after(may || mayBeDeleted ? 'It has been changed since.' : 'not saved: this was changed since.');
  else if (why === 'deleted') after(may || mayBeDeleted ? 'Someone else deleted it.' : 'not saved: someone else deleted this.');
  else if (why === 'refused') {
    const said = stillTrue(line ?? '');
    const refused = said.startsWith('not saved: ') ? `A save of it was refused: ${said.slice('not saved: '.length)}` : '';
    if (may || mayBeDeleted) after(refused);
    else lines.push(said || 'not saved: this was still waiting to be saved.');
  } else if (may) after('');
  else if (!deletion) lines.push(action === 'typed' ? 'not saved: this was still being typed.' : 'not saved: this was still waiting to be saved.');
  return lines;
}

/**
 * The label of a device that a kept edit names: from the project, where the page has it (`inProject(id)`), else from a kept
 * edit of that device among `rows`; null when neither has it.
 */
export function deviceNames(rows, inProject = () => null) {
  const kept = new Map(rows.filter(({ edit }) => edit.item === 'device').map(({ edit }) => [edit.id, edit.name]));
  return id => inProject(id) ?? kept.get(id) ?? null;
}

/** `text` as the lines of a part of a value, each under the name. */
const under = lines => lines.flatMap(each => each.split('\n')).map(each => `  ${each}`);

/**
 * The lines of the edit's values: those not saved, and under them those of its sendings without an answer where it holds
 * none of its own or no sending holds what it shows.
 */
function shownValues({ item, values, sent, base, floor }, device) {
  const lines = values ? valueLines(item, values, values, device, { showsAll: true, noDevice: NOT_KNOWN_DEVICE }) : [];
  if (!values || Object.keys(values).length === 0 || !isAmong(values, sent, base)) {
    for (const each of sent) {
      // Half a position is completed from the item as it was.
      if (each) lines.push(['Sent without an answer:', ...under(valueLines(item, each, { ...base, ...each }, device, { showsAll: true, noDevice: NOT_KNOWN_DEVICE }))].join('\n'));
    }
  }
  if (floor) lines.push(`First floor: ${floor.name}`);
  return lines;
}

/**
 * One kept edit as the panel shows it, `{ kind, name, place, reasons, typed, values }`, and as it is copied, `text`.
 * `left` are the lines that "Put back" said as it left the edit (account/putBack.js), which take the place of its reason.
 */
export function keptView(edit, device, left = null) {
  const { item, kind, place, action, typed = [], deletionNotSaved = false } = edit;
  const isDeleted = action === 'delete' && !deletionNotSaved;
  // Marked as the list marks a deleted item.
  const name = isDeleted ? `${edit.name} (deleted)` : edit.name;
  const reasons = left ?? keptReasons(edit);
  const values = shownValues(edit, device);
  const text = unsavedText({ item, kind, name, place, reasons, typed, isDeleted, lines: values }, device);
  return { kind, name, place, reasons, typed, values, text };
}
