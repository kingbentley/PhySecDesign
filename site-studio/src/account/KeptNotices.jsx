// The notices that edits are kept in the browser, one for each project a page offers
// (version 6 story 2.3, story 6; E03-REQ-25, 26, 27, 30). Which page offers what is keptOffer.js's to say.
import { useContext, useId, useSyncExternalStore } from 'react';
import { KeptOffers } from './keptContext.js';
import { keptNotices, noticeText } from './keptOffer.js';
import './kept.css';

const NEVER_CHANGES = () => () => {};
const NO_VERSION = () => 0;

/**
 * `where` is the page, as `keptNotices` takes it. `inert` as the notice of pending input has it, while an alignment is being made.
 */
export default function KeptNotices({ where, inert }) {
  const kept = useContext(KeptOffers);
  useSyncExternalStore(kept?.watch.subscribe ?? NEVER_CHANGES, kept?.watch.version ?? NO_VERSION);
  const notices = kept?.isShown ? keptNotices({ groups: kept.watch.shown(kept.accountId), where }) : [];
  const id = useId();

  return notices.map((notice, place) => <section key={notice.projectId} className="kept-notice" aria-labelledby={`${id}-${place}`} inert={inert}>
    <p id={`${id}-${place}`} className="kept-notice-text">{noticeText(notice)}</p>
  </section>);
}
