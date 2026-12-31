// "Compare", wherever an item in conflict is shown (version 6 story 2.5, E05-REQ-10, 11). The page says which items are
// in conflict and opens the comparison, so that no list or properties panel needs to be handed it.
import { createContext, useContext } from 'react';
import './save-state.css';

/** `(of, from)`: opens the comparison of the item `of` and returns the focus to `from`; `(of)` alone answers whether there is one. */
export const Comparing = createContext(null);

/** `of` is the item; without it, the one whose properties are shown. */
export default function CompareButton({ of, describedBy }) {
  const open = useContext(Comparing)?.(of);
  if (!open) return null;
  // The pressed button, not the focused one: Safari gives a button that is clicked no focus.
  return <button type="button" className="ui-button ui-button-secondary compare-open" aria-describedby={describedBy}
    onClick={event => open(event.currentTarget)}>Compare</button>;
}
