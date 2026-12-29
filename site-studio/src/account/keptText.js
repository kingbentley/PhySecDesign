// What the offer says of one kept edit (version 6 story 2.3, story 6; E03-REQ-26; INV-5), from what the entry holds
// (keptEdits.js): its reasons in words that are true where they are read, its values by the names the list of unsaved edits
// uses, and the text that is copied, in the form of story 3 (sync/unsavedText.js). All of it is data, shown as text.

import { unsavedText, valueLines } from '../sync/unsavedText.js';

const MAY = 'This may have been saved.';
const NOT_KNOWN_DEVICE = 'a device whose name is not known here';
const SINCE = { changedSince: 'changed', deletedSince: 'deleted', used: 'deleted' };
/** What the list's lines ask of a person on the page that holds the edit, or say of that page. None of it is said here. */
const OF_THE_OTHER_PAGE = /Reload|sent again|Save again|sign in|signed in|Finish typing|set up|Ask someone|cannot open this project/i;

/** The sentences of a line of the list that are still true, or ''. */
const stillTrue = line => line.split(/(?<=\.)\s+/).filter(sentence => !OF_THE_OTHER_PAGE.test(sentence)).join(' ');

/**
 * The reason of one kept edit, as one or two lines. "May have been saved" is said of each edit with a sending that had no
 * answer, and "not saved" of none of those.
 */
export function keptReasons({ why, line, sent, action, name, deletionNotSaved = false }) {
  const lines = [];
  const mayBeDeleted = sent.includes(null);
  if (deletionNotSaved) lines.push(`The deletion of ${name} ${mayBeDeleted ? 'may have been saved' : 'was not saved'}.`);
  // Beside a deletion that was not saved, what may have been saved is an earlier change.
  const may = deletionNotSaved && !mayBeDeleted && sent.length ? 'An earlier change of it may have been saved.' : MAY;
  const isOpen = sent.length > 0;

  if (Object.hasOwn(SINCE, why)) lines.push(`This may have been saved, and was ${SINCE[why]} since.`);
  else if (why === 'access') lines.push(isOpen ? `${may} Your access had changed.` : 'not saved: access changed');
  else if (why === 'changed' || why === 'deleted') lines.push(isOpen ? `${may} Someone else ${why} it.` : `not saved: someone else ${why} this.`);
  else if (why === 'refused') {
    const said = stillTrue(line ?? '');
    if (!isOpen) lines.push(said || 'not saved: this was still waiting to be saved.');
    else if (said.startsWith('not saved: ')) lines.push(`${may} A save of it was refused: ${said.slice('not saved: '.length)}`);
    else lines.push(may);
  } else if (isOpen) lines.push(may);
  else if (!deletionNotSaved) lines.push(action === 'typed' ? 'not saved: this was still being typed.' : 'not saved: this was still waiting to be saved.');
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

/** The lines of the edit's values: those not saved, or where it holds none, those of its sendings without an answer. */
function shownValues({ item, values, sent, floor }, device) {
  const lines = values ? valueLines(item, values, values, device, { showsAll: true, noDevice: NOT_KNOWN_DEVICE }) : [];
  if (!values || Object.keys(values).length === 0) {
    for (const each of sent) {
      if (each) lines.push(['Sent without an answer:', ...under(valueLines(item, each, each, device, { showsAll: true, noDevice: NOT_KNOWN_DEVICE }))].join('\n'));
    }
  }
  if (floor) lines.push(`First floor: ${floor.name}`);
  return lines;
}

/** One kept edit as the panel shows it, `{ kind, name, place, reasons, typed, values }`, and as it is copied, `text`. */
export function keptView(edit, device) {
  const { item, kind, name, place, action, typed = [], deletionNotSaved = false } = edit;
  const reasons = keptReasons(edit);
  const values = shownValues(edit, device);
  const text = unsavedText({ item, kind, name, place, reasons, typed, isDeleted: action === 'delete' && !deletionNotSaved, lines: values }, device);
  return { kind, name, place, reasons, typed, values, text };
}
