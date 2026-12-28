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
/** How long after a press is let go the timers that came due under it run: after the click that the release makes. */
const AFTER_PRESS_MS = 100;
/** What ends a press. */
const ENDS = ['pointerup', 'pointercancel', 'mouseup', 'contextmenu', 'dragend', 'blur'];

/** What `createTypedValues` made for the page, or null where typed values are not held back. */
export const TypedValues = createContext(null);

/**
 * The page's fields that hold a typed value. `onRows(rows)` hears of `{ item, id, floorId, state, reason }`, one row for
 * each such field, when one begins or ends, not at each key. The row of a field that went away with its text because the
 * person may no longer edit has that too, in `typed`. `mayEdit()` is whether the person may edit now.
 */
export function createTypedValues({ mayEdit, onRows }) {
  const fields = new Map();
  /** While a control that takes an item away is pressed: what came due meanwhile, by field. */
  let due = null;
  /** The press that `due` is for: the page that hears its release, and the timer that runs what came due after it. */
  let [pressedOn, after] = [null, 0];
  /**
   * The press is over. As the map does (MapCanvas.jsx): a release as a mouse, the browser's menu, its own drag and a window
   * that loses the focus say so too, as the pointer's release may never be heard.
   */
  const letGo = event => {
    // Only the window itself losing the focus: a field in it loses it at the press.
    if (event.type === 'blur' && event.target !== pressedOn) return;
    for (const name of ENDS) pressedOn.removeEventListener(name, letGo, true);
    after = setTimeout(() => {
      const runs = [...due.values()];
      due = null;
      for (const run of runs) run();
    }, AFTER_PRESS_MS);
  };
  const tell = () => onRows([...fields.values()].map(({ of, typed }) => ({ ...of, state: UNSAVED, ...(typed ? { reason: REASONS.access, typed } : { reason: REASONS.typing }) })));
  return {
    mayEdit,
    /** Runs `run`, the timer of `field`, now, or once a press is let go (`press`). */
    whenNotPressed(field, run) {
      if (due) due.set(field, run);
      else run();
    },
    /**
     * A control that takes an item away, and its typed text with it, is pressed: until it is let go, wherever that is, no
     * field commits by itself, as the save would take the control away from under the press. `page` hears of the release.
     */
    press(page) {
      // Pressed again before what came due has run: it waits for this release.
      clearTimeout(after);
      due ??= new Map();
      pressedOn = page;
      for (const name of ENDS) page.addEventListener(name, letGo, true);
    },
    /** `field` (any object that stands for it) holds a typed value of the item `of`; `read()` answers it, `{ field, text }`. */
    hold(field, of, read) {
      if (fields.has(field)) return;
      fields.set(field, { of, read });
      tell();
    },
    /** The texts typed for the item and not committed, as they are now, `{ field, text }` each, also those kept. */
    texts: ({ item, id }) => [...fields.values()].filter(({ of }) => of.item === item && of.id === id)
      .map(({ typed, read }) => typed ?? read()).filter(({ text }) => text !== null),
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
 * item's. The text stays as typed until the field is left, also when the page rounds what was passed on, or works it out
 * again: the value of the render that `onCommit` brought about is the field's own, and while the field holds that text,
 * what is typed next is compared with the number passed on, not with what it came back as. `read`, `leave` and `timed`
 * are told with `isPassedOn` whether the field holds such a text. `timed(text)` is for a value that may be valid and still not be
 * passed on while the field is in use, as it would change another value with it.
 *
 * The field belongs to one item: give it a `key` that changes with the item.
 */
export function useTypedValue({ of, name, value, show = String, read, leave = read, timed = read, onCommit }) {
  const typed = useContext(TypedValues);
  const [draft, setDraft] = useState(null);
  /** The text typed and not committed, or null; and the object that stands for the field. */
  const pending = useRef(null);
  /** The field's own element, once something was typed in it. */
  const element = useRef(null);
  const timer = useRef(0);
  const field = useRef(null);
  /** A pointer holds the field, a slider's: nothing of it is committed until it is let go (E01-REQ-03). */
  const held = useRef(false);
  /** A control that takes the item away has the focus, and the text waits for it: `{ next, finish, onBlur }`, or null. */
  const waits = useRef(null);
  field.current ??= {};
  /** The value that the field's text stands for: what it last passed on, or the item's as it was then. */
  const passedOn = useRef(value);
  /** The value passed on, for as long as the field holds the text of it and the item's value is its own, else null. */
  const sent = useRef(null);
  /** How often the field has passed a value on: set with what `onCommit` sets, so that one render has both. */
  const [commits, setCommits] = useState(0);
  const [drawn, setDrawn] = useState({ value, commits });
  // The item's value changed under a text that was passed on: someone else's was taken in, and it is shown, so that the
  // next key does not write over it. The field's own value coming back leaves the text as typed (E01-REQ-64), whatever it
  // came back as: that is the one of the render that has the commit, and of no later one.
  const isNew = !Object.is(drawn.value, value);
  if (isNew || drawn.commits !== commits) {
    setDrawn({ value, commits });
    if (isNew && drawn.commits !== commits) passedOn.current = value;
    else if (isNew) {
      sent.current = null;
      if (draft !== null && pending.current === null && show(value) !== show(passedOn.current)) setDraft(null);
    }
  }
  const now = useRef(null);
  useLayoutEffect(() => { now.current = { of, name, value, read, timed, onCommit }; });
  /** What is typed, `{ field, text }`; `isUnreadable` where the browser gives no text for what the field shows. */
  const typedNow = () => ({ field: now.current.name, text: pending.current, ...(element.current?.validity?.badInput ? { isUnreadable: true } : {}) });
  function stopWaiting() {
    waits.current?.next.removeEventListener('blur', waits.current.onBlur);
    waits.current = null;
  }
  // The control may leave the page while it has the focus, and a browser may then say nothing of it. A moment later, so that
  // the page knows by then whether the person may still edit.
  useLayoutEffect(() => {
    const waited = waits.current;
    if (waited && !waited.next.isConnected) queueMicrotask(waited.finish);
  });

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
    if (next === undefined) return;
    const before = sent.current ?? now.current.value;
    passedOn.current = next;
    // Unchanged, nothing is passed on: the field's text does not become one that is.
    if (next === before) return;
    sent.current = next;
    setCommits(count => count + 1);
    now.current.onCommit(next);
  }
  // An effect of its own kind on purpose: when it runs, the page knows already whether the person may still edit.
  useEffect(() => () => {
    stopWaiting();
    const text = pending.current;
    if (text === null) return;
    const { read: valid } = now.current;
    const isPassedOn = sent.current !== null;
    if (typed.mayEdit()) { commit(valid(text, isPassedOn)); return; }
    clearTimeout(timer.current);
    typed.keep(field.current, now.current.of, typedNow(), () => commit(valid(text, isPassedOn)));
  }, []);

  /** Commits `text`, the field's, once it has been valid and unchanged for two seconds in use. */
  function commitAfterWhile(text) {
    clearTimeout(timer.current);
    if (held.current) return;
    timer.current = setTimeout(() => typed.whenNotPressed(field.current, () => {
      // Left or typed on meanwhile, it is committed or waits for its own two seconds.
      if (pending.current !== text) return;
      const next = now.current.timed(text, sent.current !== null);
      if (next !== undefined) commit(next);
    }), TYPED_FOR_MS);
  }

  return {
    text: draft ?? show(value),
    onChange(event) {
      if (!typed.mayEdit()) return;
      element.current = event.target;
      const text = event.target.value;
      setDraft(text);
      pending.current = text;
      typed.hold(field.current, of, typedNow);
      commitAfterWhile(text);
    },
    onBlur(event) {
      held.current = false;
      stopWaiting();
      if (!typed.mayEdit()) return;
      const finish = () => {
        if (pending.current !== null) commit(leave(pending.current, sent.current !== null));
        setDraft(null);
        sent.current = null;
      };
      // The focus is on a control that takes the item away, and its text with it: committed only if it goes on from there.
      const next = event?.relatedTarget;
      if (pending.current !== null && next?.hasAttribute('data-keeps-typed')) {
        clearTimeout(timer.current);
        const waited = { next };
        waited.finish = () => {
          if (waits.current !== waited) return;
          stopWaiting();
          finish();
        };
        // A control that leaves the page may say that it lost the focus: the effect above decides then, once the page knows
        // whether the person may still edit.
        waited.onBlur = (left) => {
          const to = left?.relatedTarget;
          // Back into the field: it is in use again, with its text.
          if (to && to === element.current) {
            stopWaiting();
            if (pending.current !== null) commitAfterWhile(pending.current);
            return;
          }
          if (!next.isConnected) return;
          // Another window has the focus, and this one gives it back to the same place: it is not left.
          const page = next.ownerDocument;
          if (page?.activeElement === next && !page.hasFocus()) return;
          // On to another element: after the focus has arrived, as what the commit draws must not move it meanwhile.
          if (to) setTimeout(() => waited.finish());
          else queueMicrotask(() => { if (next.isConnected) waited.finish(); });
        };
        waits.current = waited;
        next.addEventListener('blur', waited.onBlur);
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
    /** Answers whether it let go of the field. Which button is released says nothing: with two held, one release is heard. */
    onPointerUp() {
      if (!held.current) return false;
      held.current = false;
      if (pending.current !== null) commit(leave(pending.current, sent.current !== null));
      setDraft(null);
      sent.current = null;
      return true;
    },
    /** For a field that stays in use on Enter. One that is left on Enter needs only `onBlur`. */
    onKeyDown(event) {
      if (event.key === 'Enter' && !event.nativeEvent.isComposing && pending.current !== null) commit(leave(pending.current, sent.current !== null));
    },
  };
}
