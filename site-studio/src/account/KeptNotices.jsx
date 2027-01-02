// The notices that edits are kept in the browser, one for each project a page offers, and the panel that each opens
// (version 6 story 2.3, stories 6 and 7; E03-REQ-25, 26, 27, 30, 31, 34, 35, 36). Which page offers what is keptOffer.js's
// to say, and what "Put back" does with each edit putBack.js's.
import { useContext, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { KeptOffers } from './keptContext.js';
import { keptNotices, noticeText } from './keptOffer.js';
import KeptPanel from './KeptPanel.jsx';
import { NOTHING_LEFT, rowId, saidAfter } from './putBack.js';
import './kept.css';

const SHOW = 'Show them';
const NOT_SHOWN = 'They cannot be shown now: the sign-in could not be checked. Try again.';
const CHECKING = 'Checking the sign-in…';
const NEVER_CHANGES = () => () => {};
const NO_VERSION = () => 0;
/** The browser's lock for tabs, held while one of them takes edits out: to put them back or to discard them (keptEdits.js). */
const TAKE_LOCK = 'site-survey-design:put-back';
const NONE_LEFT = new Map();
/** What "Put back" says of an edit for what it did itself: that stays so, whatever comes in. */
const OF_THE_PRESS = ['copy', 'later', 'laterSaved', 'left', 'unfit', 'laterUnfit', 'notLoaded'];
/** What would go now, or waits only for another that would: its row has the reason it had. */
const NO_LINE = ['put', 'saved', 'later', 'laterSaved'];

/**
 * `where` is the page, as `keptNotices` takes it. `inProject(id)` answers the label of a device of the project the page has
 * open. `inert` as the notice of pending input has it, while an alignment is being made. `onPutBack(rows, take)`, where the
 * person may edit the open project, puts them back and answers as `putBackKept` does, or null, and `judge(rows)` answers as
 * `decidePutBack` does of the page as it is now. `onNewsTaken(listener)` has `listener` told of each check's news.
 * `onLoadFloors(rows)`, for a project opened floor by floor (version 6 story 2.6), answers null where the floors of the
 * rows are loaded, else `{ done, cancel }`: "Put back" waits for `done` before it asks for the browser's lock.
 */
export default function KeptNotices({ where, inProject, inert, isDown = false, onPutBack, onLoadFloors, judge, onNewsTaken }) {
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
   * The press of "Show them", "Put back" or "Discard" whose reading of the session is out, `{ what, projectId }`, or null: one at a
   * time, and one that is taken back does nothing when its answer comes (account/sessionFor.js).
   */
  const press = useRef(null);
  const [pressed, setPressed] = useState(null);
  /** What "Put back" said last: of what was saved after all, or that nothing was left; and of each edit it left. */
  const [said, setSaid] = useState([]);
  const [left, setLeft] = useState(NONE_LEFT);
  /** The `rowId` of each edit whose reason is worked out again while the panel is open (version 6 story 2.4, E04-REQ-39). */
  const judged = useRef(new Set());
  const [, setHeard] = useState(0);
  useEffect(() => onNewsTaken?.(() => setHeard(times => times + 1)), [onNewsTaken]);
  // After each drawing: what was taken in or saved has drawn the page, and each check's news draws this.
  useEffect(() => {
    if (!open || !judge || !judged.current.size) return;
    const next = new Map(left);
    for (const { row, outcome } of judge(open.rows.filter(row => judged.current.has(rowId(row))))) {
      if (NO_LINE.includes(outcome)) next.delete(rowId(row));
      else next.set(rowId(row), outcome);
    }
    if (next.size !== left.size || [...next].some(([key, outcome]) => left.get(key) !== outcome)) setLeft(next);
  });
  /** Whether this page is taking rows out itself, so that a panel that goes with the last one is not another tab's doing. */
  const isOwnTaking = useRef(false);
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
    return () => { live.current = false; press.current?.cancel?.(); };
  }, []);

  function takeBack(what) {
    if (press.current?.what !== what) return;
    press.current.cancel?.();
    press.current = null;
    setPressed(null);
  }
  /** Does `act` for the press `what`, if the session is still this account's and the press is not taken back meanwhile. */
  async function pressFor(what, projectId, options) {
    if (press.current) return 'unwanted';
    const mine = { what, projectId };
    press.current = mine;
    setPressed(mine);
    const ask = () => kept.forAccount({ ...options, isWanted: () => live.current && press.current === mine });
    // Two tabs that press at once: one has taken its edits and written its storage before the other reads it.
    const locks = what === 'show' ? undefined : navigator.locks;
    try {
      const answer = await (locks ? locks.request(TAKE_LOCK, ask) : ask());
      return live.current && press.current === mine ? answer : 'unwanted';
    } finally {
      // Also where the lock could not be asked for: the next press is taken.
      if (press.current === mine) {
        press.current = null;
        if (live.current) setPressed(null);
      }
    }
  }

  // The edits went, or may not be shown any more: the panel goes with them, and is not opened again by itself.
  useLayoutEffect(() => {
    if (openOf === null || open) return;
    // Another tab took them: the one that came second says so (E03-REQ-35).
    if (!isOwnTaking.current && onPutBack && kept?.isShown) setSaid([NOTHING_LEFT]);
    takeBack('load');
    takeBack('putBack');
    takeBack('discard');
    closed.current = openOf;
    setOpenOf(null);
  }, [openOf, open]);
  useEffect(() => { if (open) isOwnTaking.current = false; });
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
    isOwnTaking.current = false;
    const answer = await pressFor('show', projectId, { act: () => { isOpened = true; setOpenOf(projectId); }, orSilent: true });
    // Without a connection it has opened, and there is nothing to say.
    if (answer === 'unknown' && !isOpened) setUncheckedOf(projectId);
  }
  // Nor does anyone but this account discard: that asks for an answer (INV-1, INV-2).
  const discard = rows => pressFor('discard', openOf, { act: () => { isOwnTaking.current = true; kept.watch.discard(kept.accountId, rows); } });
  async function putBack(asked) {
    const projectId = openOf;
    if (press.current) return 'unwanted';
    setSaid([]);
    setLeft(NONE_LEFT);
    judged.current = new Set();
    // The floors of these edits first: none of them is judged on a floor that the page has not loaded.
    const loading = onLoadFloors?.(asked);
    if (loading) {
      const mine = { what: 'load', projectId, cancel: loading.cancel };
      press.current = mine;
      setPressed(mine);
      await loading.done;
      // Taken back meanwhile: the panel closed, Escape, or "Discard".
      if (!live.current || press.current !== mine) return 'unwanted';
      press.current = null;
      setPressed(null);
    }
    let isDone = false;
    const answer = await pressFor('putBack', projectId, {
      act: () => {
        // The press is used up before anything changes, so that the panel that goes with the last row does not take it back.
        isDone = true;
        isOwnTaking.current = true;
        press.current = null;
        setPressed(null);
        // Read from the storage as it is now: another tab may have taken some, of which its event has not been heard.
        kept.watch.changed();
        const rowsNow = () => kept.watch.shown(kept.accountId).find(group => group.projectId === projectId)?.rows ?? [];
        const wanted = new Set(asked.map(rowId));
        const outcome = onPutBack(rowsNow().filter(row => wanted.has(rowId(row))), refs => kept.watch.discard(kept.accountId, refs),
          rows => kept.watch.hold(kept.accountId, rows));
        if (!outcome) return;
        setLeft(outcome.left);
        judged.current = new Set([...outcome.left].filter(([, one]) => !OF_THE_PRESS.includes(one)).map(([key]) => key));
        setSaid(saidAfter(outcome, !rowsNow().length));
      },
    });
    return isDone ? 'own' : answer;
  }
  const takeAllBack = () => { takeBack('load'); takeBack('putBack'); takeBack('discard'); };
  function close() {
    takeAllBack();
    closed.current = openOf;
    setOpenOf(null);
  }

  // Untrue as soon as something is kept again.
  const lines = notices.length ? said.filter(line => line !== NOTHING_LEFT) : said;
  return <>
    {/* On the page from the start, so that a screen reader is told of the line. It stands where the notice was, and stays
        until the page is left (E03-REQ-34, 35). */}
    <div className="kept-said" aria-live="polite">{kept?.isShown && lines.map((line, at) => <p key={at}>{line}</p>)}</div>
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
      pressed={pressed?.what} onTakeBack={takeAllBack} onDiscard={discard} onPutBack={onPutBack ? putBack : undefined}
      said={said} left={left} isDown={isDown}/>, document.body)}
  </>;
}
