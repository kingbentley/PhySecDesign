import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { LIST_PATH } from '../projects/projectAddress.js';
import { roleHeld } from './roleHeld.js';
import { USERS_MESSAGES } from './usersClient.js';

// The administrator who loses the role with Administration open (SCRUM-274; the page stays, story
// 1.10's D-17). AdministrationPage provides `{ reasonId, told, onTold }` here while the role is
// lost, and null otherwise: each section's controls that would be refused are held (`useRoleLost`),
// described by the reason, and the notice says so, once, to whoever can hear it.

export const ROLE_LOST_MESSAGES = {
  // What describes a held control, also behind a dialog.
  reason: 'You are no longer an administrator.',
  notice: 'You are no longer an administrator. Nothing on this page can be changed. You can still copy text from the fields.',
};

export const RoleLost = createContext(null);

/** `roleHeld`'s answer for the page's present role. */
export const useRoleLost = () => roleHeld(useContext(RoleLost)?.reasonId ?? null);

/** How long the page is given to be reachable before the notice is put in, a dialog over it perhaps closing just now (as SCRUM-328's status). */
const ANNOUNCE_DELAY_MS = 100;

/**
 * The notice, drawn where it can be heard: on the page, and in the invite panel, which stays open
 * over it (D-17). Its live region is there from the start, and only one of the two places is given
 * the notice to announce (`told`); the other draws it plainly. While another dialog is over this
 * place, which is then hidden from a screen reader, it waits for that to close. No focus moves.
 */
export function RoleLostNotice() {
  const value = useContext(RoleLost);
  const lost = value !== null;
  const told = value?.told ?? false;
  const onTold = value?.onTold;
  const region = useRef(null);
  // Null, 'live' (in the region, so announced) or 'plain'.
  const [place, setPlace] = useState(null);
  if (!lost && place !== null) setPlace(null);

  useEffect(() => {
    if (!lost || place !== null) return undefined;
    if (told) {
      setPlace('plain');
      return undefined;
    }
    // The dialog this region is drawn in, if any.
    const own = region.current.closest('[aria-modal="true"]');
    const reachable = () => [...document.querySelectorAll('[aria-modal="true"]')].every((dialog) => dialog === own);
    const put = () => {
      setPlace('live');
      onTold();
    };
    let timer = null;
    const wait = () => {
      if (!reachable()) {
        clearTimeout(timer);
        timer = null;
        return;
      }
      timer ??= setTimeout(() => {
        timer = null;
        if (reachable()) put();
      }, ANNOUNCE_DELAY_MS);
    };
    const observer = new MutationObserver(wait);
    observer.observe(document.body, { childList: true, subtree: true });
    wait();
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [lost, place, told, onTold]);

  const notice = (
    <div className="ui-notice role-lost">
      <p>{ROLE_LOST_MESSAGES.notice}</p>
      <a href={LIST_PATH} className="ui-button ui-button-secondary users-button secondary">{USERS_MESSAGES.toProjects}</a>
    </div>
  );
  return (
    <>
      <div ref={region} className="ui-live-line role-lost-region" aria-live="polite" aria-atomic="true">{lost && place === 'live' && notice}</div>
      {lost && place === 'plain' && notice}
    </>
  );
}
