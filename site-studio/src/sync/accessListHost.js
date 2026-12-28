import { createContext } from 'react';

/**
 * The element of the session-ended dialog that the unsaved edits of a deactivated person are drawn into (AccessList.jsx;
 * version 6 story 2.3, E03-REQ-18), or null. Apart from the list, so that `main.jsx` loads none of the workspace for it.
 */
export const AccessListHost = createContext(null);
