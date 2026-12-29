import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CaretDown, Folders, ShieldCheck, SignOut, UserCircle, UserGear } from '@phosphor-icons/react';
import { USERS_PATH } from './admin/administrationAddress.js';
import { useFocusOnMount } from './ui/useFocusOnMount.js';
import './account-menu.css';

// The account menu in the app header (story 1.3, CAP-4): the signed-in person's name and Sign out.
// A long name is cut short in the header and shown in full in the menu (E-19). Sign-out shows the
// sign-in page only once the server has confirmed it (E-6). For every signed-in person it holds
// "My account" (story 1.5, D-1), which loads and opens the My account dialog. Above "My account",
// for every signed-in person, "Projects" (story 1.7, criterion 8), an ordinary link to the projects
// list, marked as the current page there. For an administrator, between the two, "Administration"
// (story 1.10, D-1), an ordinary link to /administration/users, marked as the current page inside
// Administration; it follows the role on a session read. Inviting moved from this menu to Users'
// "Invite a person" (story 1.10, D-8).

/** What each Sign out says when the server did not confirm it (E-6): it may have been made (story 12.1, E01-REQ-21). */
export const SIGN_OUT_NOT_CONFIRMED = 'You may still be signed in. Sign out again.';
/** The window event for a session signed in again under the open page: that message is then untrue. */
export const SIGNED_IN_AGAIN_EVENT = 'site-survey-design:signed-in-again';
/** What the menu says when My account's code could not be loaded (the dialog's own load-failure text; story 1.6, D-18). */
export const MY_ACCOUNT_NOT_LOADED = 'My account could not be loaded. Check the connection and try again.';
// The warning before a deliberate sign-out with pending input (story 1.6, spec 8; CA-48, D-14).
const WARNING_HEADING = 'Sign out and remove your unsaved change?';
const WARNING_TEXT = 'Your name change on My account has not been saved. Signing out removes it from this browser.';
// The same warning for what a shared project's page holds (version 6 story 2.3, E03-REQ-04).
const WORK_HEADING = 'Sign out and lose what is not saved?';
const editsText = (edits) => (edits === 1
  ? '1 edit of this project may not be saved. If you sign out, this page forgets it.'
  : `${edits} edits of this project may not be saved. If you sign out, this page forgets them.`);
const UNFINISHED_TEXT = 'What you have begun and not finished is lost';
// The edits kept in this browser as the page went for another account (version 6 story 2.3, E03-REQ-29).
const keptText = (kept) => (kept === 1
  ? '1 edit kept in this browser may not be saved. Signing out removes it.'
  : `${kept} edits kept in this browser may not be saved. Signing out removes them.`);
// Of a warning taken back: nothing left to lose does not say that everything was saved.
const NOTHING_WAITING = 'Nothing on this page is waiting to be saved.';
// The notice offering pending input again (CA-20).
const NOTICE_TEXT = 'A change to your name was not saved.';
// A dialog of the app over the page, one of the workspace's native ones included.
const DIALOG = '[aria-modal="true"], dialog[open]';

/**
 * The warning before a deliberate sign-out while something would be lost: the account's pending input (story 1.6, spec 8;
 * E7, E8), what the workspace holds or the edits kept in this browser (version 6 story 2.3). In the account menu and in the dialogs that sign out alike:
 * its heading takes focus as it appears. `pendingSignOut` is the page's: what is held is read from it as it changes.
 * `onConfirm` removes the input and signs out; `onCancel` keeps everything. `onNothingLeft({ hadFocus })` takes the
 * warning back once nothing is left to lose: `hadFocus`, focus was inside it.
 */
export function SignOutWarning({ pendingSignOut, onConfirm, onCancel, onNothingLeft, headingLevel = 3 }) {
  const headingId = useId();
  const heading = useFocusOnMount();
  const group = useRef(null);
  const Heading = `h${headingLevel}`;
  const { edits, unfinished } = useSyncExternalStore(pendingSignOut.subscribe, pendingSignOut.work);
  const hasName = useSyncExternalStore(pendingSignOut.subscribe, pendingSignOut.hasName);
  const kept = useSyncExternalStore(pendingSignOut.subscribe, pendingSignOut.kept);
  const hasWork = edits > 0 || unfinished;
  const hasEdits = hasWork || kept > 0;
  // Before the page is painted with a warning of nothing.
  useLayoutEffect(() => {
    if (!hasEdits && !hasName) onNothingLeft({ hadFocus: group.current.contains(document.activeElement) });
  }, [hasEdits, hasName]);
  return (
    <div ref={group} className="signout-warning" role="group" aria-labelledby={headingId}>
      <Heading id={headingId} ref={heading} tabIndex={-1} className="ui-focus-target signout-warning-heading">{hasEdits ? WORK_HEADING : WARNING_HEADING}</Heading>
      {edits > 0 && <p className="signout-warning-text">{editsText(edits)}</p>}
      {unfinished && <p className="signout-warning-text">{`${UNFINISHED_TEXT}${edits > 0 || hasName ? ' too' : ''}.`}</p>}
      {kept > 0 && <p className="signout-warning-text">{keptText(kept)}</p>}
      {hasName && <p className="signout-warning-text">{WARNING_TEXT}</p>}
      <div className="signout-warning-actions">
        <button type="button" className="ui-button ui-button-danger ui-button-compact signout-warning-confirm" onClick={onConfirm}>{hasEdits ? 'Sign out' : 'Sign out and remove it'}</button>
        <button type="button" className="ui-button ui-button-quiet ui-button-compact signout-warning-cancel" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

/**
 * The line said where a warning was taken back: `[say, line]`, `line` being a live region, which is there before it has
 * anything to say. `say(true)` says it, `say(false)` clears; so does anything that is to lose again. It is no
 * `role="status"`: the session-ended dialog has one status of its own.
 */
export function useSignOutStatus(pendingSignOut) {
  const [said, setSaid] = useState(false);
  useEffect(() => {
    if (!said) return undefined;
    const check = () => { if (pendingSignOut.has()) setSaid(false); };
    const leave = pendingSignOut.subscribe(check);
    // Something may have come to lose between the warning's going and this.
    check();
    return leave;
  }, [said, pendingSignOut]);
  return [setSaid, <p aria-live="polite" className="signout-status">{said ? NOTHING_WAITING : ''}</p>];
}

/**
 * The notice under the header offering pending input again (story 1.6, spec 8; CA-20): "Review"
 * opens My account with the value, "Discard" removes it. A region named by its own text (not a live
 * region: it is there as the page opens). Its buttons go with it, so after Discard focus moves to
 * the account menu's trigger, which stays.
 */
export function PendingNotice({ onReview, onDiscard, inert }) {
  const textId = useId();
  function discard() {
    onDiscard();
    document.querySelector('.account-trigger')?.focus();
  }
  return (
    <section className="pending-notice" data-testid="pending-notice" aria-labelledby={textId} inert={inert}>
      <p id={textId} className="pending-notice-text">{NOTICE_TEXT}</p>
      <div className="pending-notice-actions">
        <button type="button" className="ui-button ui-button-primary ui-button-compact pending-notice-review" onClick={onReview}>Review</button>
        <button type="button" className="ui-button ui-button-secondary ui-button-compact pending-notice-discard" onClick={discard}>Discard</button>
      </div>
    </section>
  );
}

/**
 * A callback ref for an item only an administrator is shown ("Administration"): when the item is
 * detached while it has focus, `lostFocus` is set, so the menu can return focus to its button.
 */
function useRoleItemRef(lostFocus) {
  const item = useRef(null);
  return useCallback((node) => {
    if (node === null && item.current && document.activeElement === item.current) lostFocus.current = true;
    item.current = node;
  }, [lostFocus]);
}

/**
 * `onAccountChanged` re-reads the session after My account saved a change (story 1.6, spec 6);
 * `onSessionChanging` retires the session reads in flight when a change of session is sent or applied
 * (ruling 1): My account's password change and "Sign out everywhere else", and the menu's sign-out
 * when it is sent (its confirmation goes through `onSignedOut`, which does the same).
 * `onSignedOut` is for the menu's deliberate sign-out only; a request of My account refused as not
 * signed in goes to `onSessionLost`, which reads the session first and resolves to the line the form
 * shows, or null (spec 7a2, E1).
 * `onDeliberateOpening` is told when My account opens (the use ping, at most one a minute; spec 7b,
 * D-1); `onSessionRotated`, given to My account, when its password change or
 * "Sign out everywhere else" succeeded, so the other tabs are told (D-11).
 * Story 1.6, spec 8 (D-14): `pendingInput` (the unsaved name held by the page) goes to My account;
 * each change of `myAccountRequest` opens My account (the notice's Review); `pendingSignOut` tells
 * whether something would be lost (`has()`, the warning is shown first; `SignOutWarning` reads the rest
 * of it) and removes the pending input with its in-memory value (`remove()`, on confirming, before the
 * sign-out request is sent).
 * `accountId` is the account the page shows; My account shows that account only (pull request 14,
 * review round 1). `projectsCurrent` is true on the projects list, whose link is then the current page;
 * `administrationCurrent` inside Administration, whose link is then the current page (story 1.10, D-1).
 */
export function AccountMenu({ name, role, accountId = null, projectsCurrent = false, administrationCurrent = false, onSignedOut, onAccountChanged, onSessionChanging, onSessionLost, onDeliberateOpening, onSessionRotated, runSetupConfirm, pendingInput, myAccountRequest = 0, pendingSignOut, onSigningOut }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The sign-out warning while it is shown (spec 8), and where focus goes once it has gone.
  const [warning, setWarning] = useState(false);
  const [sayNothingWaiting, status] = useSignOutStatus(pendingSignOut);
  // The workspace takes nothing while a sign-out is on its way (version 6 story 2.3).
  useLayoutEffect(() => {
    onSigningOut?.(busy);
  }, [busy]);
  useLayoutEffect(() => () => onSigningOut?.(false), []);
  const signOutButton = useRef(null);
  const focusSignOut = useRef(false);
  useLayoutEffect(() => {
    if (!focusSignOut.current || warning) return;
    focusSignOut.current = false;
    signOutButton.current?.focus();
  }, [warning]);
  // The My account dialog's component once loaded and chosen (story 1.5); null while it is closed.
  const [MyAccount, setMyAccount] = useState(null);
  const root = useRef(null);
  const trigger = useRef(null);
  // The latest dialog request: each choice of My account takes the next number, and closing the
  // menu takes one too, unless focus only moved on, so only the latest choice still loading may open
  // its dialog, and none once the menu was dismissed (pull request 13, review round 1).
  const request = useRef(0);
  // Whether focus leaving closed the menu since the latest choice: a press outside then still cancels it.
  const focusClosed = useRef(false);
  // An unconfirmed sign-out's message that no open menu has held yet (SCRUM-290).
  const untold = useRef(false);
  // Whether a sign-out went unconfirmed since My account was last chosen: its code may still be loading.
  const failedSinceChosen = useRef(false);
  // Times signed in again under this page: a sign-out sent before the latest one, unless confirmed, changes nothing.
  const signedInAgain = useRef(0);
  const panelId = useId();
  const isAdministrator = role === 'administrator';

  // An administrator's item ("Administration") removed while it had focus (the role dropped with the
  // menu open): focus would fall to the page, so it returns to this menu's button (whole-story review
  // of story 1.9, finding 3; story 1.10, D-1). The ref is detached before its item leaves the
  // document, so focus is still on it then.
  const roleItemLostFocus = useRef(false);
  const administrationItemRef = useRoleItemRef(roleItemLostFocus);
  useLayoutEffect(() => {
    if (!roleItemLostFocus.current) return;
    roleItemLostFocus.current = false;
    // Only when focus did fall to the page.
    const active = document.activeElement;
    if (!isAdministrator && (active === null || active === document.body)) trigger.current?.focus();
  });

  useLayoutEffect(() => {
    if (open) untold.current = false;
  });

  useEffect(() => {
    const again = () => {
      signedInAgain.current += 1;
      setBusy(false);
      untold.current = false;
      failedSinceChosen.current = false;
      setError((shown) => (shown === SIGN_OUT_NOT_CONFIRMED ? '' : shown));
    };
    window.addEventListener(SIGNED_IN_AGAIN_EVENT, again);
    return () => window.removeEventListener(SIGNED_IN_AGAIN_EVENT, again);
  }, []);

  useEffect(() => {
    const press = (event) => { if (focusClosed.current && !root.current.contains(event.target)) request.current += 1; };
    document.addEventListener('pointerdown', press);
    return () => document.removeEventListener('pointerdown', press);
  }, []);

  async function openMyAccount() {
    if (!untold.current) setError('');
    focusClosed.current = false;
    failedSinceChosen.current = false;
    const mine = ++request.current;
    try {
      // Loaded only when chosen, as the sign-in page is (review finding 27).
      const module = await import('./account/MyAccount.jsx');
      if (mine !== request.current) return;
      // A sign-out that failed meanwhile has its menu closed here, so it is not yet told.
      if (failedSinceChosen.current) {
        untold.current = true;
        setError(SIGN_OUT_NOT_CONFIRMED);
      }
      // Another dialog opened while the code was loading (the invite panel, or the session-ended
      // dialog): the last chosen wins, and My account never opens beside it, as the invite panel
      // does not (story 1.10, whole-story review, ruling 8).
      if (document.querySelector(DIALOG)) {
        setOpen(false);
        return;
      }
      setOpen(false);
      setMyAccount(() => module.default);
      onDeliberateOpening?.();
    } catch {
      // The menu is opened to show it: My account may have been asked for by the notice's Review.
      if (mine === request.current) { setError(MY_ACCOUNT_NOT_LOADED); setOpen(true); }
    }
  }

  function closeMyAccount() {
    setMyAccount(null);
    trigger.current?.focus();
    if (untold.current) setOpen(true);
  }

  // The notice's Review (spec 8): My account opens as from the menu, a deliberate opening.
  const handledRequest = useRef(myAccountRequest);
  useEffect(() => {
    if (myAccountRequest === handledRequest.current) return;
    handledRequest.current = myAccountRequest;
    openMyAccount();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs for each new request only
  }, [myAccountRequest]);

  // Opening or closing the menu clears a failed sign-out's message, once a menu has held it: it
  // described that attempt only.
  function setMenu(next, { keepRequest = false } = {}) {
    if (!untold.current) setError('');
    setWarning(false);
    sayNothingWaiting(false);
    // Closing the menu (Escape, a press outside, the trigger) cancels a dialog still loading; focus
    // moving on does not (`keepRequest`).
    if (!next && !keepRequest) request.current += 1;
    setOpen(next);
  }

  useEffect(() => {
    if (!open) return undefined;
    const menu = root.current;
    // A press in a dialog over the page is not one outside the menu (signing in again in place).
    const outside = (event) => { if (!menu.contains(event.target) && !event.target.closest(DIALOG)) setMenu(false); };
    // SCRUM-290: focus moving from the menu to an element outside it closes it; focus lost to nothing
    // does not, nor does a dialog taking it, which gives it back (the session-ended dialog). A native
    // listener, so My account's portal is not taken for part of the menu.
    const left = (event) => {
      const to = event.relatedTarget;
      if (!to || menu.contains(to) || to.closest(DIALOG)) return;
      focusClosed.current = true;
      setMenu(false, { keepRequest: true });
    };
    // Escape closes the menu wherever focus is, unless a dialog is open; focus goes to the trigger
    // only from the menu or from nowhere. Taken on the window's capture, so nothing behind the menu
    // acts on the same press.
    const escape = (event) => {
      if (event.key !== 'Escape' || document.querySelector(DIALOG)) return;
      event.preventDefault();
      event.stopPropagation();
      const active = document.activeElement;
      const here = !active || active === document.body || menu.contains(active);
      setMenu(false);
      if (here) trigger.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    menu.addEventListener('focusout', left);
    window.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      menu.removeEventListener('focusout', left);
      window.removeEventListener('keydown', escape, true);
    };
  }, [open]);

  // The menu's Sign out (E8): the warning first when the account has pending input (spec 8).
  function signOut() {
    if (busy) return;
    setError('');
    sayNothingWaiting(false);
    if (pendingSignOut?.has()) {
      setWarning(true);
      return;
    }
    sendSignOut();
  }

  // Confirmed: the input is removed (the entry, the in-memory value, the field) before the request.
  // A sign-out not confirmed afterwards leaves it gone (ruling 5).
  function confirmSignOut() {
    pendingSignOut?.remove();
    focusSignOut.current = true;
    setWarning(false);
    sendSignOut();
  }

  function cancelSignOut() {
    focusSignOut.current = true;
    setWarning(false);
  }

  // Focus that was in the warning goes to the menu's button, which signs nobody out; elsewhere it stays.
  function takeBackWarning({ hadFocus }) {
    setWarning(false);
    sayNothingWaiting(true);
    if (hadFocus) trigger.current?.focus();
  }

  async function sendSignOut() {
    if (busy) return;
    setBusy(true);
    untold.current = false;
    setError('');
    const sentAt = signedInAgain.current;
    let confirmed = false;
    try {
      // Loaded only when needed, so the prototype's bundle does not carry the sign-in client.
      const { requestSignOut } = await import('./admin/signInClient.js');
      onSessionChanging?.();
      confirmed = await requestSignOut();
    } catch {
      // The client's code could not be loaded: nothing was sent.
      pendingSignOut?.notSent();
      confirmed = false;
    }
    const stale = sentAt !== signedInAgain.current;
    if (!stale) setBusy(false);
    if (confirmed) {
      onSignedOut();
      return;
    }
    if (stale) return;
    setError(SIGN_OUT_NOT_CONFIRMED);
    untold.current = true;
    failedSinceChosen.current = true;
    // The menu may have been closed meanwhile: it is opened again to show this, unless a dialog is
    // open. Then it shows as My account closes, or when the menu is next opened.
    if (!document.querySelector(DIALOG)) setOpen(true);
  }

  return (
    <div className="account-menu" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="ui-button account-trigger"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`Account: ${name}`}
        title={name}
        onClick={() => {
          // Safari does not focus a clicked button: the menu closes on focus leaving it.
          if (!open) trigger.current.focus();
          setMenu(!open);
        }}
      >
        <UserCircle size={20} aria-hidden="true"/>
        <span className="account-name" data-testid="account-name">{name}</span>
        <CaretDown size={12} aria-hidden="true"/>
      </button>
      {open && (
        <div id={panelId} className="account-panel" role="group" aria-label="Account">
          <p className="account-caption">Signed in as</p>
          <p className="account-full-name" data-testid="account-full-name">{name}</p>
          {error && <p role="alert" className="ui-alert account-error">{error}</p>}
          <a href="/projects" className="ui-button account-item" aria-current={projectsCurrent ? 'page' : undefined}>
            <Folders size={18} aria-hidden="true"/>Projects
          </a>
          {isAdministrator && (
            <a ref={administrationItemRef} href={USERS_PATH} className="ui-button account-item" aria-current={administrationCurrent ? 'page' : undefined}>
              <ShieldCheck size={18} aria-hidden="true"/>Administration
            </a>
          )}
          <button type="button" className="ui-button account-item" onClick={openMyAccount}>
            <UserGear size={18} aria-hidden="true"/>My account
          </button>
          {warning ? (
            <SignOutWarning pendingSignOut={pendingSignOut} onConfirm={confirmSignOut} onCancel={cancelSignOut} onNothingLeft={takeBackWarning}/>
          ) : (
            <button ref={signOutButton} type="button" className="ui-button account-signout" onClick={signOut} aria-disabled={busy ? true : undefined}>
              <SignOut size={18} aria-hidden="true"/>{busy ? 'Signing out…' : 'Sign out'}
            </button>
          )}
          {status}
        </div>
      )}
      {MyAccount && (
        <MyAccount
          accountId={accountId} onClose={closeMyAccount} onSessionLost={onSessionLost} onAccountChanged={onAccountChanged} onSessionChanging={onSessionChanging}
          onSessionRotated={onSessionRotated} runSetupConfirm={runSetupConfirm} pendingInput={pendingInput}
        />
      )}
    </div>
  );
}
