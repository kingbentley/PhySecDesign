// The line about another's change, under the heading of an item's properties or beside its row in a window (version 6 story
// 2.4, story 3), and before it "Compare" for an item in conflict (story 2.5, E05-REQ-11). The page says what it reads, so that no properties panel needs to be handed it; a page with no server gives nothing.
import { createContext, useContext } from 'react';
import { itemKey } from './saveState.js';
import CompareButton from './CompareButton.jsx';

export const TheirText = createContext(null);

/** `of` is the item of a row in a window; without it the line is that of the item whose properties are shown. */
export default function TheirLine({ of }) {
  const textOf = useContext(TheirText);
  const text = textOf?.(of && itemKey(of));
  return <><CompareButton of={of}/>{text && <div className="ui-notice colleague-line">{text}</div>}</>;
}
