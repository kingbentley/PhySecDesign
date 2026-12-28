// Copying a text, such as that of an unsaved edit (version 6 story 2.3, story 3; E03-REQ-14, 15, 17): the button and its
// "Copied.", and where the browser does not let the page copy, the text in a field, selected, to be copied by hand.
// The buttons of one place share one `useCopying`, as the clipboard holds one text.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { copyText } from '../ui/copyText.js';

const TEXT = {
  copy: 'Copy',
  copied: 'Copied.',
  refused: 'Copying is not allowed here. Select the text and copy it.',
  close: 'Close the text',
};

/**
 * `said` is what the last press came to, `{ id, text, holds, status }`, `status` being 'copied' or 'refused', or null.
 * `copy(id, text, holds)` copies `text` for the button `id`, `holds` naming what the text is of, and `forget()` takes away
 * what was said.
 */
export function useCopying() {
  const [said, setSaid] = useState(null);
  const presses = useRef(0);
  // "Copied." goes at the next key typed or value moved anywhere: a field may hold what it has not yet told the page.
  useEffect(() => {
    if (said?.status !== 'copied') return undefined;
    const typed = () => setSaid(null);
    document.addEventListener('input', typed, true);
    return () => document.removeEventListener('input', typed, true);
  }, [said]);
  return {
    said,
    async copy(id, text, holds = []) {
      const press = ++presses.current;
      setSaid(null);
      const pending = copyText(text);
      const copied = pending !== false && await pending;
      // An answer to an earlier press, or to one before the place was closed, is dropped.
      if (press === presses.current) setSaid({ id, text, holds, status: copied ? 'copied' : 'refused' });
    },
    forget() {
      presses.current += 1;
      setSaid(null);
    },
  };
}

/**
 * The button `id` of `copying`, a Copy or with `label` another, which copies what `text()` answers when it is pressed.
 * "Copied." stays while that is still the text and nothing is typed. `holds` is handed to `said`, and `describedBy` names
 * what it copies, for a screen reader.
 */
export function CopyButton({ copying, id, text, holds, label = TEXT.copy, describedBy }) {
  const { said } = copying;
  const copied = said?.id === id && said.status === 'copied' && said.text === text();
  return <div className="copy-text">
    <button type="button" className="ui-button ui-button-quiet copy-text-button" data-copy={id} aria-describedby={describedBy}
      // A field being typed in keeps the focus and its text.
      onMouseDown={event => event.preventDefault()} onClick={() => copying.copy(id, text(), holds)}>{label}</button>
    {/* On the page from the start, so that a screen reader is told of the line. With no role: another status would be one of two. */}
    <span className="copy-text-done" aria-live="polite">{copied && TEXT.copied}</span>
  </div>;
}

/**
 * The text that could not be copied, in a field with the focus, all of it selected. `onClose()` ends that. A field that was
 * being typed in keeps its text while this one has the focus (`data-keeps-typed`, sync/typedValues.js).
 */
export function CopyRefused({ copying, onClose }) {
  const id = useId();
  const field = useRef(null);
  const { said } = copying;
  const text = said?.status === 'refused' ? said.text : null;
  useLayoutEffect(() => {
    if (text === null) return;
    field.current.focus();
    field.current.select();
  }, [said]);
  if (text === null) return null;
  return <div className="copy-text-refused">
    <label htmlFor={id}>{TEXT.refused}</label>
    <textarea id={id} ref={field} className="ui-field-control" data-keeps-typed readOnly rows={8} value={text}/>
    <button type="button" className="ui-button ui-button-quiet copy-text-button" onClick={onClose}>{TEXT.close}</button>
  </div>;
}
