// The line about another's change, under the heading of an item's properties (version 6 story 2.4, story 3). The page says
// what it reads, so that no properties panel needs to be handed it; a page with no server gives nothing.
import { createContext, useContext } from 'react';

export const TheirText = createContext(null);

export default function TheirLine() {
  const text = useContext(TheirText);
  return text ? <div className="ui-notice colleague-line">{text}</div> : null;
}
