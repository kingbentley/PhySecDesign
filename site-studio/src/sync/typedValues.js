// Values being typed in a shared project's fields (story 2.2; E01-REQ-02, 62 to 64). A typed value is committed when its
// field is left, on Enter, or once it was valid and unchanged for two seconds; until then the item counts as unsaved. A
// field keeps the text itself and says here that it holds one.
//
// A field takes part with `useTypedValue`. It works only inside `TypedValues`, which a page with no server does not
// give: there the fields pass their values on as they always did.
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { UNSAVED } from './saveState.js';
import { REASONS } from './unsavedReasons.js';

/** How long a valid value must stay unchanged to be committed while its field is still in use. */
export const TYPED_FOR_MS = 2000;

/** What `createTypedValues` made for the page, or null where typed values are not held back. */
export const TypedValues = createContext(null);

/**
 * The page's fields that hold a typed value. `onRows(rows)` hears of `{ item, id, floorId, state, reason }`, one row for
 * each such field, when one begins or ends, not at each key. The row of a field that went away with its text because the
 * person may no longer edit has that too, in `typed`. `mayEdit()` is whether the person may edit now.
 */
export function createTypedValues({ mayEdit, onRows }) {
  const fields = new Map();
  const tell = () => onRows([...fields.values()].map(({ of, typed }) => ({ ...of, state: UNSAVED, ...(typed ? { reason: REASONS.access, typed } : { reason: REASONS.typing }) })));
  return {
    mayEdit,
    /** `field` (any object that stands for it) holds a typed value of the item `of`. */
    hold(field, of) {
      if (fields.has(field)) return;
      fields.set(field, { of });
      tell();
    },
    /** Whether a field holds a typed value of the item. */
    holds: ({ item, id }) => [...fields.values()].some(({ of }) => of.item === item && of.id === id),
    drop(field) {
      if (fields.delete(field)) tell();
    },
    /**
     * `field` went away because the person may no longer edit: its item stays unsaved with what was `typed`,
     * `{ field, text }`, and `commit` waits until they may.
     */
    keep(field, of, typed, commit) {
      fields.set(field, { of, typed, commit });
      tell();
    },
    /** The person may edit again: what was kept is committed. */
    takeUp() {
      for (const [field, { commit }] of [...fields]) {
        if (!commit) continue;
        this.drop(field);
        commit();
      }
    },
  };
}

/**
 * One field's text and handlers. `of` is its item, `{ item, id, floorId }`, `name` what the list of unsaved items calls the
 * field, and `value` the item's value there, shown by `show`. `read(text)` answers the value of a text, or undefined while it is not valid; `leave(text)` the same when
 * the field is left, where a field may correct the text. `onCommit(value)` hears of a committed value that is not the
 * item's. The text stays as typed until the field is left. `timed(text)` is for a value that may be valid and still not be
 * passed on while the field is in use, as it would change another value with it.
 *
 * The field belongs to one item: give it a `key` that changes with the item.
 */
export function useTypedValue({ of, name, value, show = String, read, leave = read, timed = read, onCommit }) {
  const typed = useContext(TypedValues);
  const [draft, setDraft] = useState(null);
  /** The text typed and not committed, or null; and the object that stands for the field. */
  const pending = useRef(null);
  const timer = useRef(0);
  const field = useRef(null);
  /** A pointer holds the field, a slider's: nothing of it is committed until it is let go (E01-REQ-03). */
  const held = useRef(false);
  field.current ??= {};
  const now = useRef(null);
  useLayoutEffect(() => { now.current = { of, name, value, read, timed, onCommit }; });

  /**
   * Commits `next`, or drops the text when that is undefined. Not once the person may no longer edit: the page would refuse
   * the value, and the text would be gone. It is left as it is then, for the clean-up below, which runs a moment after the
   * page became view-only.
   */
  function commit(next) {
    if (!typed.mayEdit()) return;
    clearTimeout(timer.current);
    pending.current = null;
    typed.drop(field.current);
    if (next !== undefined && next !== now.current.value) now.current.onCommit(next);
  }
  // An effect of its own kind on purpose: when it runs, the page knows already whether the person may still edit.
  useEffect(() => () => {
    const text = pending.current;
    if (text === null) return;
    const { read: valid } = now.current;
    if (typed.mayEdit()) { commit(valid(text)); return; }
    clearTimeout(timer.current);
    typed.keep(field.current, now.current.of, { field: now.current.name, text }, () => commit(valid(text)));
  }, []);

  return {
    text: draft ?? show(value),
    onChange(event) {
      if (!typed.mayEdit()) return;
      const text = event.target.value;
      setDraft(text);
      pending.current = text;
      typed.hold(field.current, of);
      clearTimeout(timer.current);
      if (held.current) return;
      timer.current = setTimeout(() => {
        const next = now.current.timed(text);
        if (next !== undefined) commit(next);
      }, TYPED_FOR_MS);
    },
    onBlur(event) {
      held.current = false;
      if (!typed.mayEdit()) return;
      const finish = () => {
        if (pending.current !== null) commit(leave(pending.current));
        setDraft(null);
      };
      // The focus is on a control that takes the item away, and its text with it: committed only if it goes on from there.
      const next = event?.relatedTarget;
      if (pending.current !== null && next?.hasAttribute('data-keeps-typed')) {
        clearTimeout(timer.current);
        next.addEventListener('blur', finish, { once: true });
        return;
      }
      finish();
    },
    /** For a slider: what it is moved to is committed when it is let go. */
    onPointerDown(event) {
      // Another button than the first drags nothing, and its release may not come.
      if (event?.button > 0) return;
      held.current = true;
      clearTimeout(timer.current);
    },
    onPointerUp(event) {
      if (event?.button > 0) return;
      held.current = false;
      if (pending.current !== null) commit(leave(pending.current));
      setDraft(null);
    },
    /** For a field that stays in use on Enter. One that is left on Enter needs only `onBlur`. */
    onKeyDown(event) {
      if (event.key === 'Enter' && !event.nativeEvent.isComposing && pending.current !== null) commit(leave(pending.current));
    },
  };
}
