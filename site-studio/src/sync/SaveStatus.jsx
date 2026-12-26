import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { X } from '@phosphor-icons/react';
import SaveMark from './SaveMark.jsx';

const TEXT = {
  open: 'Show what is not saved yet',
  title: 'Not saved yet',
  close: 'Close the list',
  empty: 'Buildings, floors, walls, obstructions, devices, cable routes, security zones, survey notes, analysis settings and where drawings lie are saved. Retention, costs and the drawings themselves are not saved yet: they are lost when you reload the page. A note, a shape or a name you have not finished is not saved.',
};

/**
 * The project's one save status in the header (story 2.2, E01-REQ-20 to 22), a button that opens the list of the items not
 * saved. The list is no dialog: it stays open beside the work, so that a value still being typed can be seen in it.
 *
 * `status` is `{ state, count }` (`projectState`) and `list` answers the list's rows (`listed` of unsavedList.js); both come
 * from the same rows, so they agree. `onGo(row)` shows an item; the list closes then with the focus on the status, from
 * where `onGo` may move it. With `shown` false there is nothing here, and `onGone` hears that the focus went with it.
 */
export default function SaveStatus({ status, list, shown, onGo, onGone }) {
  const [isOpen, setOpen] = useState(false);
  const id = useId();
  const root = useRef(null);
  const button = useRef(null);
  /** The row with the focus, `{ key, place }`, or null; and whether the focus is anywhere in here. */
  const onRow = useRef(null);
  const inside = useRef(false);
  const open = shown && isOpen;
  const rows = open ? list() : [];

  useEffect(() => { if (!shown) setOpen(false); }, [shown]);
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
    onKeyDown={event => { if (open && event.key === 'Escape') { event.stopPropagation(); close(); } }}
    onFocus={event => {
      inside.current = true;
      const row = event.target.closest('[data-row]');
      onRow.current = row && { key: row.dataset.row, place: rows.findIndex(({ key }) => key === row.dataset.row) };
    }}
    // The window losing the focus is not the row losing it.
    onBlur={event => { if (document.hasFocus() && !root.current?.contains(event.relatedTarget)) { inside.current = false; onRow.current = null; } }}>
    <button ref={button} type="button" className="ui-button save-status" title={TEXT.open} aria-expanded={open} aria-controls={open ? id : undefined}
      // Safari gives a button that is clicked no focus, and Escape is heard only from in here.
      onClick={event => { event.currentTarget.focus(); setOpen(!open); }}><SaveMark {...status}/></button>
    {/* Its text takes the focus of a click, for Escape too. */}
    {open && <section id={id} tabIndex={-1} className="ui-panel ui-panel-raised ui-focus-target save-list" aria-labelledby={id + '-title'}>
      <div className="save-list-heading"><h2 id={id + '-title'}>{TEXT.title}</h2><button type="button" className="ui-button ui-button-quiet save-list-close" aria-label={TEXT.close} title={TEXT.close} onClick={close}><X size={16} aria-hidden="true"/></button></div>
      {rows.length === 0 ? <p className="save-list-empty">{TEXT.empty}</p> : <ul>{rows.map(({ key, row, kind, name, place, state, typed, reasons }) => <li key={key}>
        <button type="button" className="ui-button ui-button-quiet save-list-item" data-row={key}
          // Not until the click: a field that is left as the button goes down is saved or dropped, and the rows move under it.
          onMouseDown={event => event.preventDefault()} onClick={() => go(row)}>
          <span className="save-list-name"><strong>{name}</strong>{' '}<SaveMark state={state}/></span>{' '}
          <span className="save-list-place">{[kind, place].filter(Boolean).join(' · ')}</span>{' '}
          {typed.map(({ field, text }) => <span key={field}>{field}: {text.trim() === '' ? 'left empty' : `“${text}”`}{' '}</span>)}
          {reasons.map(reason => <span key={reason} className="save-reason">{reason}{' '}</span>)}
        </button>
      </li>)}</ul>}
    </section>}
  </div>;
}
