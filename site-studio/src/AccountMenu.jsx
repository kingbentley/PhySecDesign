import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { CaretDown, Folders, ShieldCheck, SignOut, UserCircle, UserGear, UserPlus } from '@phosphor-icons/react';
import './account-menu.css';

// The account menu in the app header (story 1.3, CAP-4): the signed-in person's name and Sign out.
// A long name is cut short in the header and shown in full in the menu (E-19). Sign-out shows the
// sign-in page only once the server has confirmed it (E-6). For every signed-in person it holds
// "My account" (story 1.5, D-1), which loads and opens the My account dialog; for an administrator
// also "Invite a person" (story 1.4, CAP-1, CAP-9), which loads and opens the invite panel. Above
// "My account", for every signed-in person, "Projects" (story 1.7, criterion 8), an ordinary link to
// the projects list, marked as the current page there. For an administrator, between the two,
// "Administration" (story 1.10, D-1), an ordinary link to /administration/users, marked as the current
// page inside Administration; it follows the role on a session read.

/** What the menu says when the server did not confirm a sign-out (E-6). */
export const SIGN_OUT_NOT_CONFIRMED = 'You are still signed in. Try again.';
/** What the menu says when the invite panel's code could not be loaded. */
export const INVITE_NOT_LOADED = 'The invite panel could not be loaded. Check the connection and try again.';
/** What the menu says when My account's code could not be loaded (the dialog's own load-failure text; story 1.6, D-18). */
export const MY_ACCOUNT_NOT_LOADED = 'My account could not be loaded. Check the connection and try again.';
// The warning before a deliberate sign-out with pending input (story 1.6, spec 8; CA-48, D-14).
const WARNING_HEADING = 'Sign out and remove your unsaved change?';
const WARNING_TEXT = 'Your name change on My account has not been saved. Signing out removes it from this browser.';
// The notice offering pending input again (CA-20).
const NOTICE_TEXT = 'A change to your name was not saved.';

/**
 * The warning before a deliberate sign-out while the account has pending input (story 1.6, spec 8;
 * E7, E8), in the account menu and in the session-ended dialog alike: its heading takes focus as it
 * appears. `onConfirm` removes the input and signs out; `onCancel` keeps both.
 */
export function SignOutWarning({ onConfirm, onCancel, headingLevel = 3 }) {
  const headingId = useId();
  const heading = useRef(null);
  useLayoutEffect(() => { heading.current?.focus(); }, []);
  const Heading = `h${headingLevel}`;
  return (
    <div className="signout-warning" role="group" aria-labelledby={headingId}>
      <Heading id={headingId} ref={heading} tabIndex={-1} className="signout-warning-heading">{WARNING_HEADING}</Heading>
      <p className="signout-warning-text">{WARNING_TEXT}</p>
      <div className="signout-warning-actions">
        <button type="button" className="signout-warning-confirm" onClick={onConfirm}>Sign out and remove it</button>
        <button type="button" className="signout-warning-cancel" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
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
        <button type="button" className="pending-notice-review" onClick={onReview}>Review</button>
        <button type="button" className="pending-notice-discard" onClick={discard}>Discard</button>
      </div>
    </section>
  );
}

/**
 * A callback ref for an item only an administrator is shown: when the item is detached while it has
 * focus, `lostFocus` is set, so the menu can return focus to its button.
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
 * `onSignedOut` is for the menu's deliberate sign-out only; a request of My account or the invite
 * panel refused as not signed in goes to `onSessionLost`, which reads the session first and resolves
 * to the line the form shows, or null (spec 7a2, E1).
 * `onDeliberateOpening` is told when My account or the invite panel opens (the use ping, at most one
 * a minute; spec 7b, D-1); `onSessionRotated`, given to My account, when its password change or
 * "Sign out everywhere else" succeeded, so the other tabs are told (D-11).
 * Story 1.6, spec 8 (D-14): `pendingInput` (the unsaved name held by the page) goes to My account;
 * each change of `myAccountRequest` opens My account (the notice's Review); `pendingSignOut` tells
 * whether the account has pending input in storage (`has()`, the warning is shown first) and removes
 * it with the in-memory value (`remove()`, on confirming, before the sign-out request is sent).
 * `accountId` is the account the page shows; My account shows that account only (pull request 14,
 * review round 1). `projectsCurrent` is true on the projects list, whose link is then the current page;
 * `administrationCurrent` inside Administration, whose link is then the current page (story 1.10, D-1).
 */
export function AccountMenu({ name, role, accountId = null, projectsCurrent = false, administrationCurrent = false, onSignedOut, onAccountChanged, onSessionChanging, onSessionLost, onDeliberateOpening, onSessionRotated, pendingInput, myAccountRequest = 0, pendingSignOut }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The sign-out warning while it is shown (spec 8), and where focus goes once it has gone.
  const [warning, setWarning] = useState(false);
  const signOutButton = useRef(null);
  const focusSignOut = useRef(false);
  useLayoutEffect(() => {
    if (!focusSignOut.current || warning) return;
    focusSignOut.current = false;
    signOutButton.current?.focus();
  }, [warning]);
  // The invite panel's component once loaded and chosen (story 1.4); null while it is closed.
  const [InvitePanel, setInvitePanel] = useState(null);
  // The My account dialog's component once loaded and chosen (story 1.5); null while it is closed.
  const [MyAccount, setMyAccount] = useState(null);
  const root = useRef(null);
  const trigger = useRef(null);
  // The latest dialog request: each choice of My account or Invite a person takes the next number,
  // and closing the menu takes one too, so only the latest choice still loading may open its
  // dialog, and none once the menu was dismissed (pull request 13, review round 1).
  const request = useRef(0);
  const panelId = useId();
  const isAdministrator = role === 'administrator';
  // The role as last rendered, for a load that finishes after a session read dropped it.
  const administratorNow = useRef(isAdministrator);
  useLayoutEffect(() => { administratorNow.current = isAdministrator; }, [isAdministrator]);

  // An administrator's item ("Administration", "Invite a person") removed while it had focus (the
  // role dropped with the menu open): focus would fall to the page, so it returns to this menu's
  // button (whole-story review of story 1.9, finding 3; story 1.10, D-1). Each ref is detached before
  // its item leaves the document, so focus is still on it then.
  const roleItemLostFocus = useRef(false);
  const administrationItemRef = useRoleItemRef(roleItemLostFocus);
  const inviteItemRef = useRoleItemRef(roleItemLostFocus);
  useLayoutEffect(() => {
    if (!roleItemLostFocus.current) return;
    roleItemLostFocus.current = false;
    // Only when focus did fall to the page: choosing the item itself closes the menu and opens the panel.
    const active = document.activeElement;
    if (!isAdministrator && (active === null || active === document.body)) trigger.current?.focus();
  });

  async function openInvite() {
    setError('');
    const mine = ++request.current;
    try {
      // Loaded only when chosen, as the sign-in page is (review finding 27).
      const module = await import('./admin/InvitePanel.jsx');
      if (mine !== request.current) return;
      // The role dropped while the panel's code was loading: it is not opened (story 1.9's D-10).
      if (!administratorNow.current) return;
      setOpen(false);
      setInvitePanel(() => module.default);
      onDeliberateOpening?.();
    } catch {
      if (mine === request.current) setError(INVITE_NOT_LOADED);
    }
  }

  function closeInvite() {
    setInvitePanel(null);
    trigger.current?.focus();
  }

  // The role dropped (a session read applied it, story 1.9's D-10; deferred row A1): the open panel
  // closes, its state is dropped and focus returns to this menu's button, even when it shows a
  // just-made link: the demotion cancelled that invitation (D-8; pull request 20, review round 1,
  // finding 2). The panel is no longer drawn from the render that applied the role; this runs before
  // the browser paints that render.
  useLayoutEffect(() => {
    if (!InvitePanel || isAdministrator) return;
    closeInvite();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- closeInvite reads only refs and setters
  }, [InvitePanel, isAdministrator]);

  async function openMyAccount() {
    setError('');
    const mine = ++request.current;
    try {
      // Loaded only when chosen, as the invite panel is.
      const module = await import('./account/MyAccount.jsx');
      if (mine !== request.current) return;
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
  }

  // The notice's Review (spec 8): My account opens as from the menu, a deliberate opening.
  const handledRequest = useRef(myAccountRequest);
  useEffect(() => {
    if (myAccountRequest === handledRequest.current) return;
    handledRequest.current = myAccountRequest;
    openMyAccount();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs for each new request only
  }, [myAccountRequest]);

  // Opening or closing the menu clears a failed sign-out's message: it described that attempt only.
  function setMenu(next) {
    setError('');
    setWarning(false);
    // Closing the menu (Escape, a press outside, the trigger) cancels a dialog still loading.
    if (!next) request.current += 1;
    setOpen(next);
  }

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => { if (!root.current?.contains(event.target)) setMenu(false); };
    const escape = (event) => {
      if (event.key !== 'Escape') return;
      setMenu(false);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  // The menu's Sign out (E8): the warning first when the account has pending input (spec 8).
  function signOut() {
    if (busy) return;
    setError('');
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

  async function sendSignOut() {
    if (busy) return;
    setBusy(true);
    setError('');
    let confirmed = false;
    try {
      // Loaded only when needed, so the prototype's bundle does not carry the sign-in client.
      const { requestSignOut } = await import('./admin/signInClient.js');
      onSessionChanging?.();
      confirmed = await requestSignOut();
    } catch {
      confirmed = false;
    }
    setBusy(false);
    if (confirmed) onSignedOut();
    else setError(SIGN_OUT_NOT_CONFIRMED);
  }

  return (
    <div className="account-menu" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="account-trigger"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={`Account: ${name}`}
        title={name}
        onClick={() => setMenu(!open)}
      >
        <UserCircle size={20} aria-hidden="true"/>
        <span className="account-name" data-testid="account-name">{name}</span>
        <CaretDown size={12} aria-hidden="true"/>
      </button>
      {open && (
        <div id={panelId} className="account-panel" role="group" aria-label="Account">
          <p className="account-caption">Signed in as</p>
          <p className="account-full-name" data-testid="account-full-name">{name}</p>
          {error && <p role="alert" className="account-error">{error}</p>}
          <a href="/projects" className="account-item" aria-current={projectsCurrent ? 'page' : undefined}>
            <Folders size={18} aria-hidden="true"/>Projects
          </a>
          {isAdministrator && (
            <a ref={administrationItemRef} href="/administration/users" className="account-item" aria-current={administrationCurrent ? 'page' : undefined}>
              <ShieldCheck size={18} aria-hidden="true"/>Administration
            </a>
          )}
          <button type="button" className="account-item" onClick={openMyAccount}>
            <UserGear size={18} aria-hidden="true"/>My account
          </button>
          {isAdministrator && (
            <button ref={inviteItemRef} type="button" className="account-item" onClick={openInvite}>
              <UserPlus size={18} aria-hidden="true"/>Invite a person
            </button>
          )}
          {warning ? (
            <SignOutWarning onConfirm={confirmSignOut} onCancel={cancelSignOut}/>
          ) : (
            <button ref={signOutButton} type="button" className="account-signout" onClick={signOut} aria-disabled={busy ? true : undefined}>
              <SignOut size={18} aria-hidden="true"/>{busy ? 'Signing out…' : 'Sign out'}
            </button>
          )}
        </div>
      )}
      {InvitePanel && isAdministrator && (
        <InvitePanel accountId={accountId} onClose={closeInvite} onSessionLost={onSessionLost} onAccountChanged={onAccountChanged}/>
      )}
      {MyAccount && (
        <MyAccount
          accountId={accountId} onClose={closeMyAccount} onSessionLost={onSessionLost} onAccountChanged={onAccountChanged} onSessionChanging={onSessionChanging}
          onSessionRotated={onSessionRotated} pendingInput={pendingInput}
        />
      )}
    </div>
  );
}
