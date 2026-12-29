// The notices that edits are kept in the browser, one for each project a page offers, and the panel that each opens
// (version 6 story 2.3, story 6; E03-REQ-25, 26, 27, 30). Which page offers what is keptOffer.js's to say.
import { useContext, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { KeptOffers } from './keptContext.js';
import { keptNotices, noticeText } from './keptOffer.js';
import KeptPanel from './KeptPanel.jsx';
import './kept.css';

const SHOW = 'Show them';
const NOT_SHOWN = 'They cannot be shown now: the sign-in could not be checked. Try again.';
const NEVER_CHANGES = () => () => {};
const NO_VERSION = () => 0;

/**
 * `where` is the page, as `keptNotices` takes it. `inProject(id)` answers the label of a device of the project the page has
 * open. `inert` as the notice of pending input has it, while an alignment is being made.
 */
export default function KeptNotices({ where, inProject, inert }) {
  const kept = useContext(KeptOffers);
  useSyncExternalStore(kept?.watch.subscribe ?? NEVER_CHANGES, kept?.watch.version ?? NO_VERSION);
  const notices = kept?.isShown ? keptNotices({ groups: kept.watch.shown(kept.accountId), where }) : [];
  /** The project whose panel is open, or null. */
  const [openOf, setOpenOf] = useState(null);
  const open = notices.find(notice => notice.projectId === openOf);
  const buttons = useRef(new Map());
  /** The project whose "Show them" could not check the sign-in, or null. */
  const [uncheckedOf, setUncheckedOf] = useState(null);
  /** The project whose panel has just closed, for the focus. */
  const closed = useRef(null);
  const live = useRef(true);
  const id = useId();
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  // The edits went, or may not be shown any more: the panel goes with them, and is not opened again by itself.
  useLayoutEffect(() => {
    if (openOf === null || open) return;
    closed.current = openOf;
    setOpenOf(null);
  }, [openOf, open]);
  // The focus, when the panel took it with it, goes to the notice's button, or to the account menu's, which stays.
  useLayoutEffect(() => {
    if (closed.current === null || openOf !== null) return;
    const button = buttons.current.get(closed.current);
    closed.current = null;
    // Under the session-ended dialog the focus is the dialog's.
    if (!kept?.isShown) return;
    (button ?? document.querySelector('.account-trigger'))?.focus();
  }, [openOf]);

  async function show(projectId) {
    // Whoever signed in elsewhere meanwhile is shown nothing: the session is read first (INV-1). Without any answer
    // nobody can have signed in just now, and a person without a connection can still copy.
    setUncheckedOf(null);
    const answer = await kept.mayShow();
    if (!live.current) return;
    if (answer === 'same' || answer === 'offline') setOpenOf(projectId);
    else if (answer === 'unchecked') setUncheckedOf(projectId);
  }
  // Nor does anyone but this account discard: that asks for an answer (INV-1, INV-2).
  async function discard(rows) {
    const answer = await kept.mayShow();
    if (answer === 'same') kept.watch.discard(kept.accountId, rows);
    return answer === 'offline' || answer === 'unchecked';
  }
  function close() {
    closed.current = openOf;
    setOpenOf(null);
  }

  return <>
    {notices.map((notice, place) => <section key={notice.projectId} className="kept-notice" aria-labelledby={`${id}-${place}`} inert={inert}>
      <p id={`${id}-${place}`} className="kept-notice-text">{noticeText(notice)}</p>
      <button ref={button => { if (button) buttons.current.set(notice.projectId, button); else buttons.current.delete(notice.projectId); }}
        type="button" className="ui-button ui-button-primary ui-button-compact kept-notice-show" aria-describedby={`${id}-${place}`}
        onClick={() => show(notice.projectId)}>{SHOW}</button>
      <p className="kept-unchecked" role="alert">{uncheckedOf === notice.projectId && NOT_SHOWN}</p>
    </section>)}
    {open && createPortal(<KeptPanel key={open.projectId} notice={open} inProject={inProject} onClose={close}
      onDiscard={discard}/>, document.body)}
  </>;
}
