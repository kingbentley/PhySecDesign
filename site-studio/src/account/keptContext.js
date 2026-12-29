// What the page shows of the kept edits (version 6 story 2.3, story 6): `main.jsx` holds it, and each page draws the notices
// with KeptNotices.jsx. `{ watch, accountId, isShown, mayShow }`, or null where nobody is signed in: `watch` of
// keptOffer.js, the account the page shows, whether it may be shown anything of it now, and `mayShow()`, which reads the
// session and answers 'same' (that account is still the one), 'other' (it is not, and the page does what it does for that),
// 'offline' (no answer at all) or 'unchecked' (an answer that says nothing).
import { createContext } from 'react';

export const KeptOffers = createContext(null);
