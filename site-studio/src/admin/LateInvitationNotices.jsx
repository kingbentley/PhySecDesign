import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { LATE_INVITATION_MESSAGES as TEXT } from './lateInvitations.js';

// The notices about invitations whose reply came after the invite panel closed (SCRUM-306), drawn by
// AdministrationPage under its heading, whatever Administration address it shows. The status region is
// always in the page, so what is put in it is announced. A notice is put in only once no dialog is
// open, which would hide it from a screen reader (as SCRUM-328's status), and stays from then on.
// Focus is not moved when one arrives; when the focused one goes, focus moves to the next notice's
// first button, or to what `onLeft` chooses, and when its pressed button goes, to the one left. A line
// that a notice could not be opened stands below the region, so that it is not announced twice.

const dialogOpen = () => Boolean(document.querySelector('[aria-modal="true"]'));
/** How long after the last dialog closes a notice is put in, the page being reachable by then. */
const ANNOUNCE_DELAY_MS = 100;

/** The entries put in the region: each new one waits until no dialog is open. */
function useAnnounced(entries) {
  const [announced, setAnnounced] = useState(() => new Set());
  useEffect(() => {
    if (entries.every((entry) => announced.has(entry.id))) return undefined;
    let timer = null;
    const wait = () => {
      if (dialogOpen()) {
        clearTimeout(timer);
        timer = null;
        return;
      }
      timer ??= setTimeout(() => {
        timer = null;
        if (!dialogOpen()) setAnnounced(new Set(entries.map((entry) => entry.id)));
      }, ANNOUNCE_DELAY_MS);
    };
    const observer = new MutationObserver(wait);
    observer.observe(document.body, { childList: true, subtree: true });
    wait();
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [entries, announced]);
  return entries.filter((entry) => announced.has(entry.id));
}

// A pressed button is focused by script: WebKit does not focus one, and what goes with it must know.
const pressed = (event, act) => {
  event.currentTarget.focus();
  act();
};

function Notice({ entry, opening, onShow, onDismiss }) {
  const textId = useId();
  const who = `${entry.name} (${entry.email})`;
  let text = entry.besideLink ? TEXT.mayBeMadeAfterLink(who) : TEXT.mayBeMade(who);
  if (entry.gone) text = TEXT.gone(who);
  else if (entry.link) text = TEXT.made(who);
  return (
    <div className="ui-notice late-invitation" data-late={entry.id}>
      <p id={textId}>{text}</p>
      <div className="late-invitation-actions">
        {entry.link && (
          <button
            type="button" className="ui-button ui-button-primary ui-button-busy-fill users-button" aria-describedby={textId}
            aria-disabled={opening || undefined} onClick={(event) => pressed(event, () => { if (!opening) onShow(entry); })}
          >
            {TEXT.show}
          </button>
        )}
        <button type="button" className="ui-button ui-button-secondary users-button secondary" aria-describedby={textId} onClick={(event) => pressed(event, () => onDismiss(entry))}>
          {TEXT.dismiss}
        </button>
      </div>
    </div>
  );
}

/**
 * `entries` are the shown account's own; `openingId` the entry whose panel is being opened; `error`
 * `{ id, message }` for one that could not be opened, shown below while its notice is; `onShow(entry)` and `onDismiss(entry)`;
 * `onLeft()` takes focus when the last notice goes while it held it.
 */
export function LateInvitationNotices({ entries, openingId, error, onShow, onDismiss, onLeft }) {
  const shown = useAnnounced(entries);
  const region = useRef(null);
  // The notice that holds focus, and its place among them.
  const focused = useRef(null);
  useLayoutEffect(() => {
    const held = focused.current;
    if (!held) return;
    // Only where the going left focus on nothing: never taken from elsewhere, or from a dialog.
    const onNothing = document.activeElement === document.body && !dialogOpen();
    const notices = [...region.current.querySelectorAll('.late-invitation')];
    const own = notices.find((notice) => Number(notice.dataset.late) === held.id);
    if (own) {
      if (onNothing) own.querySelector('button').focus();
      return;
    }
    focused.current = null;
    if (!onNothing) return;
    const next = notices[Math.min(held.place, notices.length - 1)];
    if (next) next.querySelector('button').focus();
    else onLeft();
  });
  function noteFocus(event) {
    const notice = event.target.closest('.late-invitation');
    focused.current = notice ? { id: Number(notice.dataset.late), place: [...region.current.children].indexOf(notice) } : null;
  }
  function noteBlur(event) {
    const { target, relatedTarget } = event;
    if (relatedTarget) {
      if (!region.current.contains(relatedTarget)) focused.current = null;
      return;
    }
    // Onto nothing. A button that is being removed blurs too, while still in the page: looked at once
    // that is over, one that stayed was left by the person, as by a click on empty page.
    queueMicrotask(() => {
      if (target.isConnected && document.activeElement !== target && document.hasFocus()) focused.current = null;
    });
  }
  return (
    <>
      <div ref={region} role="status" aria-atomic="false" className="late-invitations" onFocus={noteFocus} onBlur={noteBlur}>
        {shown.map((entry) => (
          <Notice key={entry.id} entry={entry} opening={openingId === entry.id} onShow={onShow} onDismiss={onDismiss}/>
        ))}
      </div>
      {shown.some((entry) => entry.id === error?.id) && <p role="alert" className="users-invite-error">{error.message}</p>}
    </>
  );
}
