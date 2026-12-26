// Opening a person from the Users table without loading the page again (SCRUM-308). `Signed`
// (main.jsx) keys Administration by the address, so the new address mounts it afresh and it decides
// again whether an administrator opened it (D-17), as after a load. A mount that follows another
// address's in this document was reached in the page (a click here, or Back and Forward), and moves
// focus to what it shows. No `popstate` listener could say so: one added by the page runs after
// `Signed`'s, which has mounted the next page by then.
import { replaceAddress } from '../projects/projectAddress.js';

// The address Administration last showed in this document; none after a load.
let shown = null;

/** Whether a click on a link is for this page: the browser keeps every other one (a new tab or window, a download). */
export function isPlainClick(event) {
  return event.button === 0 && !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}

/**
 * Shows `path` in this document, as a new history entry, from the top: the one place a page adds an
 * entry (projectAddress.js's header, which says that none does, is about its own replacements).
 */
export function openInPage(path) {
  history.pushState(null, '', path);
  // Tells `Signed`; the entry it replaces is the one just added.
  replaceAddress(path);
  window.scrollTo(0, 0);
}

/** Records the address Administration shows. */
export function noteShown(path) {
  shown = path;
}

/**
 * How the page now mounting at `path` was reached, read while it renders, so the page it takes the
 * place of is still drawn: `inPage`, without a load; `load`, so reached but to be loaded after all,
 * with `unsaved` (a name is held) or a dialog open over that page.
 */
export function arrivalAt(path, unsaved) {
  const inPage = shown !== null && shown !== path;
  return { inPage, load: inPage && (unsaved || Boolean(document.querySelector('[aria-modal="true"]'))) };
}
