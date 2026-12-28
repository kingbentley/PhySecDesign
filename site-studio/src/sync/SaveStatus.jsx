import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { X } from '@phosphor-icons/react';
import SaveMark from './SaveMark.jsx';
import { CopyButton, CopyRefused, useCopying } from './CopyText.jsx';
import { UNSAVED } from './saveState.js';
import { allText } from './unsavedText.js';

const TEXT = {
  open: 'Show what is not saved yet',
  title: 'Not saved yet',
  close: 'Close the list',
  copyAll: 'Copy all',
  empty: 'All edits are saved. Drawings are not: import them again after you reload the page. A note, a shape or a name you have not finished is not saved.',
};

/**
 * The project's one save status in the header (story 2.2, E01-REQ-20 to 22), a button that opens the list of the items not
 * saved. The list is no dialog: it stays open beside the work, so that a value still being typed can be seen in it.
 *
 * `status` is `{ state, count }` (`projectState`) and `list` answers the list's rows (`listed` of unsavedList.js); both come
 * from the same rows, so they agree. `onGo(row)` shows an item; the list closes then with the focus on the status, from
 * where `onGo` may move it. With `shown` false there is nothing here, and `onGone` hears that the focus went with it.
 *
 * `textOf(row)` answers the text of an Unsaved row, to be copied (version 6 story 2.3, E03-REQ-14, 15).
 */
export default function SaveStatus({ status, list, textOf, shown, onGo, onGone }) {
  const [isOpen, setOpen] = useState(false);
  const id = useId();
  const root = useRef(null);
  const button = useRef(null);
  /** The row with the focus, `{ key, place }`, or null; and whether the focus is anywhere in here. */
  const onRow = useRef(null);
  const inside = useRef(false);
  const open = shown && isOpen;
  const rows = open ? list() : [];
  const copying = useCopying();
  const unsaved = rows.filter(row => row.state === UNSAVED);

  useEffect(() => { if (!shown) setOpen(false); }, [shown]);
  // What was said of a copy goes with the list.
  useEffect(() => { if (!open) copying.forget(); }, [open]);
  // A text shown to be copied by hand goes once its button would copy another, or is gone: a line of it may not be true
  // any more. The focus goes back only if it is still in there. Looked at a task later: a value that is committed leaves
  // its row out of one drawing, until the queue has taken it.
  useEffect(() => {
    const { said } = copying;
    if (!open || said?.status !== 'refused') return undefined;
    const timer = setTimeout(() => {
      const row = unsaved.find(each => each.key === said.id);
      const now = said.id === 'all' ? unsaved.length > 1 && allText(unsaved.map(textOf)) : row && textOf(row);
      if (now === said.text) return;
      if (root.current?.querySelector('.copy-text-refused')?.contains(document.activeElement)) closeText();
      else copying.forget();
    });
    return () => clearTimeout(timer);
  });
  // A row that goes away or moves takes the focus with it: it goes to that row, or the one now in its place, or the status.
  useLayoutEffect(() => {
    if (!inside.current) return;
    if (document.activeElement !== document.body) {
      // Rows above it may have gone.
      if (onRow.current) onRow.current.place = rows.findIndex(({ key }) => key === onRow.current.key);
      return;
    }
    if (!shown) { inside.current = false; onGone?.(); return; }
    const { key, place } = onRow.current ?? {};
    const at = rows.findIndex(row => row.key === key);
    const next = at < 0 ? Math.min(place, rows.length - 1) : at;
    // Said here too: a window that is not in front tells of no focus (`onFocus`).
    onRow.current = rows[next] ? { key: rows[next].key, place: next } : null;
    (root.current.querySelectorAll('[data-row]')[next] ?? button.current).focus();
  });

  /** Takes away the field of a text that could not be copied, and gives its button the focus back. */
  function closeText() {
    // A row whose Copy has gone takes it itself.
    const { id: of } = copying.said;
    const opener = root.current.querySelector(`[data-copy="${of}"]`) ?? root.current.querySelector(`[data-row="${of}"]`);
    (opener ?? button.current).focus();
    copying.forget();
  }
  function close() {
    button.current.focus();
    setOpen(false);
  }
  function go(row) {
    button.current.focus();
    setOpen(false);
    onGo(row);
  }

  if (!shown) return null;
  return <div ref={root} className="project-save-state"
    onKeyDown={event => {
      if (!open || event.key !== 'Escape') return;
      event.stopPropagation();
      if (copying.said?.status === 'refused') closeText();
      else close();
    }}
    onFocus={event => {
      inside.current = true;
      // The row's Copy is of its row too.
      const row = event.target.closest('li')?.querySelector('[data-row]');
      onRow.current = row ? { key: row.dataset.row, place: rows.findIndex(({ key }) => key === row.dataset.row) } : null;
    }}
    // The window losing the focus is not the row losing it.
    onBlur={event => { if (document.hasFocus() && !root.current?.contains(event.relatedTarget)) { inside.current = false; onRow.current = null; } }}>
    <button ref={button} type="button" className="ui-button save-status" title={TEXT.open} aria-expanded={open} aria-controls={open ? id : undefined}
      // Safari gives a button that is clicked no focus, and Escape is heard only from in here.
      onClick={event => { event.currentTarget.focus(); setOpen(!open); }}><SaveMark {...status}/></button>
    {/* Its text takes the focus of a click, for Escape too. */}
    {open && <section id={id} tabIndex={-1} className="ui-panel ui-panel-raised ui-focus-target save-list" aria-labelledby={id + '-title'}>
      <div className="save-list-heading"><h2 id={id + '-title'}>{TEXT.title}</h2><button type="button" className="ui-button ui-button-quiet save-list-close" aria-label={TEXT.close} title={TEXT.close} onClick={close}><X size={16} aria-hidden="true"/></button></div>
      {/* Two or more: one has its own button. */}
      {unsaved.length > 1 && <CopyButton copying={copying} id="all" label={TEXT.copyAll} text={() => allText(unsaved.map(textOf))}/>}
      <CopyRefused copying={copying} onClose={closeText}/>
      {rows.length === 0 ? <p className="save-list-empty">{TEXT.empty}</p> : <ul>{rows.map((listedRow, place) => {
        const { key, name, place: where, kind, state, typed, reasons } = listedRow;
        return <li key={key}>
          <button type="button" className="ui-button ui-button-quiet save-list-item" data-row={key}
            // Not until the click: a field that is left as the button goes down is saved or dropped, and the rows move under it.
            onMouseDown={event => event.preventDefault()} onClick={() => go(listedRow.row)}>
            <span className="save-list-name"><strong id={`${id}-name-${place}`}>{name}</strong>{' '}<SaveMark state={state}/></span>{' '}
            <span className="save-list-place">{[kind, where].filter(Boolean).join(' · ')}</span>{' '}
            {typed.map(({ field, text }) => <span key={field}>{field}: {text.trim() === '' ? 'left empty' : `“${text}”`}{' '}</span>)}
            {reasons.map(reason => <span key={reason} className="save-reason">{reason}{' '}</span>)}
          </button>
          {state === UNSAVED && <CopyButton copying={copying} id={key} describedBy={`${id}-name-${place}`} text={() => textOf(listedRow)}/>}
        </li>;
      })}</ul>}
    </section>}
  </div>;
}
