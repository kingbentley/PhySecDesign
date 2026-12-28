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
 * `said` is what the last press came to, `{ id, text, status }`, `status` being 'copied' or 'refused', or null.
 * `copy(id, text, button)` copies `text` for the button `id`, and `forget()` takes away what was said.
 */
export function useCopying() {
  const [said, setSaid] = useState(null);
  const presses = useRef(0);
  // What was said goes, the line or the shown text, at the next key typed or value moved anywhere: a field may hold
  // what it has not yet told the page.
  useEffect(() => {
    if (!said) return undefined;
    const typed = () => setSaid(null);
    document.addEventListener('input', typed, true);
    return () => document.removeEventListener('input', typed, true);
  }, [said]);
  return {
    said,
    async copy(id, text, button = null) {
      const press = ++presses.current;
      // A text shown to be copied by hand stays until the answer: a field may be waiting for the focus to leave it.
      setSaid(before => (before?.status === 'refused' ? before : null));
      const pending = copyText(text);
      const copied = pending !== false && await pending;
      // An answer to an earlier press, or to one before the place was closed, is dropped.
      if (press !== presses.current) return;
      // The shown text goes: the focus leaves it first, to the button pressed.
      if (copied && document.activeElement?.closest('.copy-text-refused')) button?.focus();
      setSaid({ id, text, status: copied ? 'copied' : 'refused' });
    },
    forget() {
      presses.current += 1;
      setSaid(null);
    },
  };
}

/**
 * The button `id` of `copying`, a Copy or with `label` another, which copies what `text()` answers when it is pressed.
 * "Copied." stays while that is still the text and nothing is typed. `describedBy` names what it copies, for a screen
 * reader.
 */
export function CopyButton({ copying, id, text, label = TEXT.copy, describedBy }) {
  const { said } = copying;
  const copied = said?.id === id && said.status === 'copied' && said.text === text();
  return <div className="copy-text">
    <button type="button" className="ui-button ui-button-quiet copy-text-button" data-copy={id} aria-describedby={describedBy}
      // A field being typed in keeps the focus and its text.
      onMouseDown={event => event.preventDefault()} onClick={event => copying.copy(id, text(), event.currentTarget)}>{label}</button>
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
