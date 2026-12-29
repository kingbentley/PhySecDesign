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
const CHECKING = 'Checking the sign-in…';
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
  /**
   * The press of "Show them" or "Discard" whose reading of the session is out, `{ what, projectId }`, or null: one at a
   * time, and one that is taken back does nothing when its answer comes (account/sessionFor.js).
   */
  const press = useRef(null);
  const [pressed, setPressed] = useState(null);
  /** The project whose "Show them" or panel had the focus as the offer was taken off the page, or null. */
  const lost = useRef(null);
  const wasShown = useRef(false);
  // Read as the page is drawn without the offer, while what had the focus is still there.
  if (wasShown.current && !kept?.isShown) {
    const at = document.activeElement;
    if (at?.closest('.kept-panel')) lost.current = openOf;
    else lost.current = [...buttons.current].find(([, button]) => button === at)?.[0] ?? lost.current;
  }
  wasShown.current = Boolean(kept?.isShown);
  /** The project whose panel has just closed, for the focus. */
  const closed = useRef(null);
  const live = useRef(true);
  const id = useId();
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  function takeBack(what) {
    if (press.current?.what !== what) return;
    press.current = null;
    setPressed(null);
  }
  /** Does `act` for the press `what`, if the session is still this account's and the press is not taken back meanwhile. */
  async function pressFor(what, projectId, options) {
    if (press.current) return 'unwanted';
    const mine = { what, projectId };
    press.current = mine;
    setPressed(mine);
    const answer = await kept.forAccount({ ...options, isWanted: () => live.current && press.current === mine });
    if (!live.current || press.current !== mine) return 'unwanted';
    press.current = null;
    setPressed(null);
    return answer;
  }

  // The edits went, or may not be shown any more: the panel goes with them, and is not opened again by itself.
  useLayoutEffect(() => {
    if (openOf === null || open) return;
    takeBack('discard');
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

  // Escape takes a waiting "Show them" back. Heard on the document: some browsers give a button no focus when it is
  // pressed, so the key does not reach it.
  const isShowing = pressed?.what === 'show';
  useEffect(() => {
    if (!isShowing) return undefined;
    const keydown = (event) => { if (event.key === 'Escape') takeBack('show'); };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [isShowing]);

  // Signed in again with the focus nowhere: it goes back to the notice it was taken from, or to the account menu's button.
  useEffect(() => {
    if (!kept?.isShown || lost.current === null) return;
    const button = buttons.current.get(lost.current);
    lost.current = null;
    if (document.activeElement && document.activeElement !== document.body) return;
    (button ?? document.querySelector('.account-trigger'))?.focus();
  }, [kept?.isShown]);

  async function show(projectId) {
    // Whoever signed in elsewhere meanwhile is shown nothing: the session is read first (INV-1). With no answer at all,
    // and no other tab having said that the session changed, nobody can have signed in just now, and a person without a
    // connection can still copy.
    if (press.current) return;
    setUncheckedOf(null);
    let isOpened = false;
    const answer = await pressFor('show', projectId, { act: () => { isOpened = true; setOpenOf(projectId); }, orSilent: true });
    // Without a connection it has opened, and there is nothing to say.
    if (answer === 'unknown' && !isOpened) setUncheckedOf(projectId);
  }
  // Nor does anyone but this account discard: that asks for an answer (INV-1, INV-2).
  const discard = rows => pressFor('discard', openOf, { act: () => kept.watch.discard(kept.accountId, rows) });
  function close() {
    takeBack('discard');
    closed.current = openOf;
    setOpenOf(null);
  }

  return <>
    {notices.map((notice, place) => <section key={notice.projectId} className="kept-notice" aria-labelledby={`${id}-${place}`} inert={inert}>
      <p id={`${id}-${place}`} className="kept-notice-text">{noticeText(notice)}</p>
      <button ref={button => { if (button) buttons.current.set(notice.projectId, button); else buttons.current.delete(notice.projectId); }}
        type="button" className="ui-button ui-button-primary ui-button-compact ui-button-busy-dim kept-notice-show" aria-describedby={`${id}-${place}`}
        // One press at a time: while one is checked, none of them takes another, and each says so.
        aria-disabled={pressed?.what === 'show' ? true : undefined}
        onClick={() => show(notice.projectId)}>{SHOW}</button>
      {/* On the page from the start, so that a screen reader is told of the line. */}
      <p className="kept-checking" aria-live="polite">{pressed?.what === 'show' && pressed.projectId === notice.projectId && CHECKING}</p>
      <p className="kept-unchecked" role="alert">{uncheckedOf === notice.projectId && NOT_SHOWN}</p>
    </section>)}
    {open && createPortal(<KeptPanel key={open.projectId} notice={open} inProject={inProject} onClose={close}
      isChecking={pressed?.what === 'discard'} onTakeBack={() => takeBack('discard')} onDiscard={discard}/>, document.body)}
  </>;
}
