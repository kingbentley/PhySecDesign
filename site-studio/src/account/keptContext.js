// What the page shows of the kept edits (version 6 story 2.3, story 6): `main.jsx` holds it, and each page draws the notices
// with KeptNotices.jsx. `{ watch, accountId, isShown, forAccount }`, or null where nobody is signed
// in: `watch` of keptOffer.js, the account the page shows, whether it may be shown anything of it now, and
// `forAccount({ isWanted, act, orSilent })`, which reads the session and does `act()` only if it is still that account's
// (`run` of sessionFor.js, whose head has the answers).
import { createContext } from 'react';

export const KeptOffers = createContext(null);
