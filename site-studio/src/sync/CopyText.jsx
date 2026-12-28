// Copying a text, such as that of an unsaved edit (version 6 story 2.3, story 3; E03-REQ-14, 15, 17): the button and its
// "Copied.", and where the browser does not let the page copy, the text in a field, selected, to be copied by hand. That
// text is a picture of the moment Copy was pressed, and says so: it stays, whatever becomes of the item, until it is
// closed, a Copy is pressed again, or the place it is in closes.
// The buttons of one place share one `useCopying`, as the clipboard holds one text.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { copyText } from '../ui/copyText.js';

const TEXT = {
  copy: 'Copy',
  copied: 'Copied.',
  refused: 'Copying is not allowed here. This is the text as it was when you pressed Copy: select it and copy it.',
  close: 'Close the text',
};

/**
 * `said` is what the last press came to, `{ id, text, status }`, `status` being 'copied' or 'refused', or null; a refused one
 * has `takesFocus` too. `copy(id, text, button)` copies `text` for the button `id`, and `forget()` takes away what was said.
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
    async copy(id, text, button = null) {
      const press = ++presses.current;
      // A text already shown stays until the answer, which takes its place.
      setSaid(before => (before?.status === 'refused' ? before : null));
      // An answer may come late: what the person has done since is heard.
      const focusAt = document.activeElement;
      let hasTyped = false;
      const typed = () => { hasTyped = true; };
      document.addEventListener('input', typed, true);
      const pending = copyText(text);
      const copied = pending !== false && await pending;
      document.removeEventListener('input', typed, true);
      // An answer to an earlier press, or to one before the place was closed, is dropped.
      if (press !== presses.current) return;
      // The shown text goes: the focus leaves it first, to the button pressed.
      if (copied && document.activeElement?.closest('.copy-text-refused')) button?.focus();
      setSaid({ id, text, status: copied ? 'copied' : 'refused', takesFocus: !hasTyped && document.activeElement === focusAt });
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
 * The text that could not be copied, in a field. It takes the focus, all of it selected, unless the person has typed or
 * gone elsewhere since the press. `onClose()` takes it away.
 */
export function CopyRefused({ copying, onClose }) {
  const id = useId();
  const field = useRef(null);
  const { said } = copying;
  const text = said?.status === 'refused' ? said.text : null;
  useLayoutEffect(() => {
    if (text === null) return;
    if (said.takesFocus) field.current.focus();
    // Selecting in a field without the focus would give it the focus in some browsers.
    if (document.activeElement === field.current) field.current.select();
  }, [said]);
  if (text === null) return null;
  return <div className="copy-text-refused">
    <label htmlFor={id}>{TEXT.refused}</label>
    <textarea id={id} ref={field} className="ui-field-control" readOnly rows={8} value={text}/>
    {/* Pressed, it leaves the focus in the text, from where it then goes on. */}
    <button type="button" className="ui-button ui-button-quiet copy-text-button" onMouseDown={event => event.preventDefault()} onClick={onClose}>{TEXT.close}</button>
  </div>;
}
