import { useEffect, useLayoutEffect, useState } from 'react';
import './opening.css';

// Whether a mounted Opening shows the line, and when the wait it belongs to began, so that the one
// taking its place begins with both.
let lineShown = false;
let waitingSince = null;

// SCRUM-290: the page while the app's first reads, or a page's code, are pending: nothing for half a
// second, then one line. On its own, the status region is there, empty, from the start, so the line
// is announced as it arrives.
export function Opening() {
  // Read as the new one renders, before the old one is cleaned up.
  const [slow, setSlow] = useState(() => lineShown);
  const [since] = useState(() => waitingSince ?? performance.now());
  useEffect(() => {
    waitingSince = since;
    const timer = setTimeout(() => setSlow(true), Math.max(0, since + 500 - performance.now()));
    return () => {
      waitingSince = null;
      clearTimeout(timer);
    };
  }, [since]);
  useLayoutEffect(() => {
    if (!slow) return undefined;
    lineShown = true;
    return () => { lineShown = false; };
  }, [slow]);
  return <div className="opening" role="status">{slow ? 'Opening Site Survey Design…' : ''}</div>;
}
