import { createContext } from 'react';

/**
 * `{ host, isBarred }`: `host` is the element of the session-ended dialog that the unsaved edits of a deactivated person are
 * drawn into (AccessList.jsx; version 6 story 2.3, E03-REQ-18), or null; `isBarred` while the dialog may say nothing of
 * them, as the session may be another account's (INV-1). `sayDeactivated(is)` tells the dialog that its person cannot sign
 * in again. `isCovered` while the page is covered for another account, its edits not kept (account/pageAccount.js): what is
 * the page's alone, Google's frame and the saved map key, then goes (version 6 story 2.7, E07-REQ-25). Apart from the list, so that `main.jsx` loads none of the
 * workspace for it.
 */
export const AccessListHost = createContext({ host: null, isBarred: false, isCovered: false });
