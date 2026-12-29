// The unsaved edits of a person whose account was deactivated, in the dialog that covers the page (version 6 story 2.3,
// E03-REQ-18): they cannot sign in again, so this is where they copy them. Nothing else of the project is here. The
// workspace draws it into the dialog's place for it (accessListHost.js).
import { useEffect, useId, useState } from 'react';
import { CopyButton, CopyRefused, useCopying } from './CopyText.jsx';
import RowDetails from './RowDetails.jsx';
import SaveMark from './SaveMark.jsx';
import { UNSAVED } from './saveState.js';
import { REASONS } from './unsavedReasons.js';
import { stillTrue } from '../account/keptText.js';
import { allText } from './unsavedText.js';

const TEXT = {
  notSaved: 'Your access has changed, so these edits were not saved. You can still copy them.',
  // With an edit among them that may have been saved, nothing says that they were not.
  mayBeSaved: 'Your access has changed. You can still copy these edits.',
  copyAll: 'Copy all',
};

/** Whether lost access is all there is to say of why an edit is not saved: the first line says no other cause. */
const isNotSaved = ({ state, reasons }) => state === UNSAVED && reasons.length > 0 && reasons.every(reason => reason === REASONS.access);
/**
 * The row as this dialog says it, on the screen and in what is copied: its person cannot come back to the page, so nothing
 * asks them to do anything there, least of all to reload it, which loses every edit.
 */
const asSaidHere = row => ({ ...row, reasons: row.reasons.map(stillTrue).filter(Boolean) });

/** `rows` as `listed` of unsavedList.js has them; `textOf(row)` answers the text of one, to be copied. */
export default function AccessList({ rows, textOf }) {
  const shown = rows.map(asSaidHere);
  const id = useId();
  const copying = useCopying();
  // The line is filled once it is on the page, so that a screen reader is told of it.
  const [isTold, setTold] = useState(false);
  useEffect(() => setTold(true), []);
  /** Closes the shown text; the focus, when it is in there, goes to the button pressed. */
  function closeText() {
    const text = document.activeElement?.closest('.copy-text-refused');
    if (text) document.querySelector(`.access-list [data-copy="${copying.said.id}"]`)?.focus();
    copying.forget();
  }
  // The dialog keeps Escape to itself (ModalDialog.jsx), from the document down: it is taken before that for a shown text.
  const isShown = copying.said?.status === 'refused';
  useEffect(() => {
    if (!isShown) return undefined;
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      closeText();
    };
    window.addEventListener('keydown', escape, true);
    return () => window.removeEventListener('keydown', escape, true);
  });
  return <div className="access-list">
    <p aria-live="polite">{isTold && (rows.every(isNotSaved) ? TEXT.notSaved : TEXT.mayBeSaved)}</p>
    {rows.length > 1 && <CopyButton copying={copying} id="all" label={TEXT.copyAll} text={() => allText(shown.map(textOf))}/>}
    <CopyRefused copying={copying} onClose={closeText}/>
    <ul>{shown.map((row, place) => <li key={row.key}>
      <div className="access-list-item">
        <span className="save-list-name"><strong id={`${id}-name-${place}`}>{row.name}</strong>{' '}<SaveMark state={row.state}/></span>{' '}
        <RowDetails kind={row.kind} place={row.place} typed={row.typed} reasons={row.reasons}/>
      </div>
      <CopyButton copying={copying} id={row.key} describedBy={`${id}-name-${place}`} text={() => textOf(row)}/>
    </li>)}</ul>
  </div>;
}
