// The panel of one project's kept edits (version 6 story 2.3, stories 6 and 7; E03-REQ-26, 27, 31, 33): each edit with its
// values and its reason, with Copy and Copy all, "Put back" for a person who may edit, and Discard, which asks once more. The row and the text for Copy are those of the list of
// unsaved edits (sync/RowDetails.jsx, sync/unsavedText.js), the words around them this offer's. Everything that is read from
// an entry is shown as text.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { X } from '@phosphor-icons/react';
import { PanelDialog } from '../ui/PanelDialog.jsx';
import { CopyButton, CopyRefused, useCopying } from '../sync/CopyText.jsx';
import RowDetails from '../sync/RowDetails.jsx';
import { allText } from '../sync/unsavedText.js';
import { noticeText } from './keptOffer.js';
import { deviceNames, keptView } from './keptText.js';
import { leftLine, rowId } from './putBack.js';
import { SHARED_PROJECT_MESSAGES } from '../projects/sharedProject.js';
import '../sync/save-state.css';

const TEXT = {
  title: 'Edits that may not be saved',
  close: 'Close',
  copyAll: 'Copy all',
  unfinished: 'Shapes, notes and names you had not finished were not kept.',
  discard: 'Discard',
  ask: 'Discard these edits? They cannot be brought back.',
  cancel: 'Cancel',
  notDiscarded: 'Not discarded: the sign-in could not be checked. Try again.',
  checking: 'Checking the sign-in…',
  putBack: 'Put back',
  notPutBack: 'Not put back: the sign-in could not be checked. Try again.',
  loading: 'Loading the floors of these edits…',
};

/**
 * `notice` as `keptNotices` answers it. `inProject(id)` answers the label of a device of the open project. `onClose()`
 * closes the panel. `onDiscard(rows)` reads the session and then takes the rows out of the browser, answering as `run` of
 * account/sessionFor.js does: 'own' when it did, 'unknown' when the sign-in could not be checked; `onPutBack(rows)`, there
 * for a person who may edit the open project, does the same for putting them back. `pressed` is 'discard' or 'putBack'
 * while that reading is out, and `onTakeBack()` takes the press back, so that nothing is done when the answer comes. `said`
 * holds the lines on what "Put back" did, and `left` what it left, by `rowId` (putBack.js).
 */
export default function KeptPanel({ notice, inProject, onClose, onDiscard, onPutBack, pressed, onTakeBack, said, left, isDown = false }) {
  const id = useId();
  const heading = useRef(null);
  const copying = useCopying();
  /** The rows that "Discard" was pressed for, or null: what comes meanwhile was not seen then, and stays. */
  const [asked, setAsked] = useState(null);
  const [isUnchecked, setUnchecked] = useState(false);
  const [isPutBackUnchecked, setPutBackUnchecked] = useState(false);
  const isChecking = pressed === 'discard';
  const isPutting = pressed === 'putBack';
  /** "Put back" waits for the floors of the edits (version 6 story 2.6, E06-REQ-27). */
  const isLoading = pressed === 'load';
  const cancel = useRef(null);
  const discard = useRef(null);
  const wasAsked = useRef(false);
  const device = deviceNames(notice.rows, inProject);
  const rows = notice.rows.map(row => ({ ...row, view: keptView(row.edit, device, leftLine(row.edit, left.get(rowId(row)))) }));

  useLayoutEffect(() => { heading.current.focus(); }, []);
  useEffect(() => {
    if (asked) cancel.current.focus();
    else if (wasAsked.current) discard.current.focus();
    wasAsked.current = Boolean(asked);
  }, [asked]);

  /** Takes away the field of a text that could not be copied; the focus, when it is in there, goes to the button pressed. */
  function closeText() {
    if (document.activeElement?.closest('.copy-text-refused')) {
      (document.querySelector(`.kept-panel [data-copy="${CSS.escape(copying.said.id)}"]`) ?? heading.current).focus();
    }
    copying.forget();
  }
  function ask(rows_) {
    onTakeBack();
    setUnchecked(false);
    setPutBackUnchecked(false);
    setAsked(rows_);
  }
  async function confirmDiscard() {
    setUnchecked(false);
    const answer = await onDiscard(asked);
    if (answer === 'unknown') setUnchecked(true);
    // What is left, of an entry that came meanwhile, is asked about afresh.
    else if (answer === 'own') setAsked(null);
  }
  async function putBack() {
    setPutBackUnchecked(false);
    if (await onPutBack(notice.rows) === 'unknown') setPutBackUnchecked(true);
  }
  function escape() {
    onTakeBack();
    if (copying.said?.status === 'refused') closeText();
    else if (asked) ask(null);
    else onClose();
  }

  return <PanelDialog className="kept-backdrop" panelClassName="kept-panel" labelledBy={`${id}-title`} onRequestClose={escape}>
    <div className="kept-panel-heading">
      <h2 id={`${id}-title`} ref={heading} tabIndex={-1} className="ui-focus-target">{TEXT.title}</h2>
      <button type="button" className="ui-button ui-button-quiet kept-panel-close" aria-label={TEXT.close} title={TEXT.close} onClick={onClose}><X size={18} aria-hidden="true"/></button>
    </div>
    <p className="kept-panel-line">{noticeText(notice)}</p>
    {rows.length > 1 && <CopyButton copying={copying} id="all" label={TEXT.copyAll} text={() => allText(rows.map(({ view }) => view.text))}/>}
    <CopyRefused copying={copying} onClose={closeText}/>
    <ul className="kept-list">{rows.map((row, place) => { const { view } = row; const rowKey = rowId(row); return <li key={rowKey}>
      <div className="kept-row">
        <strong id={`${id}-name-${place}`}>{view.name}</strong>
        <RowDetails kind={view.kind} place={view.place} typed={view.typed} reasons={view.reasons}/>
        {view.values.length > 0 && <span>{view.values.join('\n')}</span>}
      </div>
      <CopyButton copying={copying} id={`row-${rowKey}`} describedBy={`${id}-name-${place}`} text={() => view.text}/>
    </li>; })}</ul>
    <p className="kept-panel-line">{TEXT.unfinished}</p>
    {/* Both on the page from the start, so that a screen reader is told of the lines. */}
    <div className="kept-said" aria-live="polite">{said.map((line, at) => <p key={at}>{line}</p>)}</div>
    {onPutBack && !asked && <div className="kept-put">
      <button type="button" className="ui-button ui-button-primary ui-button-compact ui-button-busy-dim kept-put-back" aria-disabled={isPutting || isLoading || undefined} onClick={putBack}>{TEXT.putBack}</button>
      {/* With why it stands still, as a window that waits for floors says it. */}
      <p className="kept-checking" aria-live="polite">{isLoading ? <>{TEXT.loading}{isDown && <><br/>{SHARED_PROJECT_MESSAGES.loadingOffline}</>}</> : isPutting && TEXT.checking}</p>
      <p className="kept-unchecked" role="alert">{isPutBackUnchecked && TEXT.notPutBack}</p>
    </div>}
    {asked ? <div className="kept-ask" role="group" aria-labelledby={`${id}-ask`}>
      <p id={`${id}-ask`}>{TEXT.ask}</p>
      <button type="button" className="ui-button ui-button-danger ui-button-compact ui-button-busy-dim kept-discard-confirm" aria-describedby={`${id}-ask`} aria-disabled={isChecking || undefined} onClick={confirmDiscard}>{TEXT.discard}</button>
      <button ref={cancel} type="button" className="ui-button ui-button-quiet ui-button-compact kept-discard-cancel" aria-describedby={`${id}-ask`} onClick={() => ask(null)}>{TEXT.cancel}</button>
      <p className="kept-checking" aria-live="polite">{isChecking && TEXT.checking}</p>
      <p className="kept-unchecked" role="alert">{isUnchecked && TEXT.notDiscarded}</p>
    </div> : <button ref={discard} type="button" className="ui-button ui-button-danger ui-button-compact kept-discard" onClick={() => ask(notice.rows)}>{TEXT.discard}</button>}
  </PanelDialog>;
}
