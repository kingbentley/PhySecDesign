// Values being typed in a shared project's fields (story 2.2; E01-REQ-02, 62 to 64). A typed value is committed when its
// field is left, on Enter, or once it was valid and unchanged for two seconds; until then the item counts as unsaved. A
// field keeps the text itself and says here that it holds one.
//
// A text kept from a field that went away as the person became view-only stays until they choose to send it (version 6
// story 2.3, E03-REQ-12, 13: `takeUp`, the list's "Save again"), or set that value again: by typing in a field of the same
// name of the item, or by changing the value the field shows.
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
 * person may no longer edit has that too, in `typed`, with `marked` and `again` (saveQueue.js). `mayEdit()` is whether the
 * person may edit now.
 */
export function createTypedValues({ mayEdit, onRows }) {
  const fields = new Map();
  /** The sliders that a pointer holds, each with its item: in use also before they are moved (E04-REQ-24). */
  const grasped = new Map();
  /** How often what another saved of an item was taken in, by item. */
  const heard = new Map();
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
  const tell = () => onRows([...fields.values()].map(({ of, typed }) => ({ ...of, state: UNSAVED, ...(typed ? { reason: REASONS.access, typed, marked: true, again: true } : { reason: REASONS.typing }) })));
  /** The fields whose text is kept, of the item and the field's name. */
  const keptAs = (of, name) => [...fields].filter(([, { of: its, typed }]) => typed && its.item === of.item && its.id === of.id && typed.field === name);
  /** Takes away the texts kept of the item's field called `name`, and answers whether there was one. */
  const dropKept = (of, name) => keptAs(of, name).filter(([field]) => fields.delete(field)).length > 0;
  return {
    mayEdit,
    /** `items` are about to be shown as another saved them: said before the fields are drawn with that. */
    tookIn(items) {
      for (const { item, id } of items) heard.set(`${item} ${id}`, (heard.get(`${item} ${id}`) ?? 0) + 1);
    },
    heard: ({ item, id }) => heard.get(`${item} ${id}`) ?? 0,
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
    /**
     * `field` (any object that stands for it) holds a typed value of the item `of`; `read()` answers it, `{ field, text }`,
     * and `leave()` commits it as leaving the field would, when the text is a value.
     */
    hold(field, of, read, leave) {
      if (fields.has(field)) return;
      // Typed anew: the text kept earlier of this value is not wanted any more.
      dropKept(of, read().field);
      fields.set(field, { of, read, leave });
      tell();
    },
    /**
     * The page is about to go for another account (version 6 story 2.3, story 5): each typed text that is a value is
     * committed. The others, and those kept without their field, stay.
     */
    leaveAll() {
      for (const { leave } of [...fields.values()]) leave?.();
    },
    /** Each item of which a text is typed and not committed, `{ of, texts, isKept }`, `isKept` for one kept without its field. */
    typed() {
      const items = new Map();
      for (const { of, typed, read } of fields.values()) {
        const text = typed ?? read();
        if (text.text === null) continue;
        const key = `${of.item} ${of.id}`;
        const item = items.get(key) ?? { of, texts: [], isKept: false };
        items.set(key, item);
        item.texts.push(text);
        item.isKept ||= Boolean(typed);
      }
      return [...items.values()];
    },
    /** The texts typed for the item and not committed, as they are now, `{ field, text }` each, also those kept. */
    texts: ({ item, id }) => [...fields.values()].filter(({ of }) => of.item === item && of.id === id)
      .map(({ typed, read }) => typed ?? read()).filter(({ text }) => text !== null),
    /** Whether a field holds a typed value of the item. */
    holds: ({ item, id }) => [...[...fields.values()].map(({ of }) => of), ...grasped.values()].some(of => of.item === item && of.id === id),
    grasp(field, of) {
      grasped.set(field, of);
    },
    /** Told as a row that ends is, so that the page judges at once what waited for the slider. */
    letGoOf(field) {
      if (grasped.delete(field)) tell();
    },
    drop(field) {
      if (fields.delete(field)) tell();
    },
    /**
     * `field` went away because the person may no longer edit: its item stays unsaved with what was `typed`,
     * `{ field, text }`, and `commit` waits until they choose it. `value` is what the field's item had then.
     */
    keep(field, of, typed, commit, value) {
      dropKept(of, typed.field);
      fields.set(field, { of, typed, commit, value });
      tell();
    },
    /**
     * A field called `name` of the item is on the page, for a person who may edit, and shows `value`. Another value than
     * the kept text was typed over says that it was set since, and the text goes. Else `commit` is what the field would
     * do with the kept text, as it knows the item as it is now.
     */
    seen(of, name, value, commit) {
      let isGone = false;
      for (const [field, kept] of keptAs(of, name)) {
        if (Object.is(kept.value, value)) kept.commit = commit(kept.commit);
        else isGone = fields.delete(field);
      }
      if (isGone) tell();
    },
    /** Takes away the texts kept of the items that `isGone(item)` says are not there any more. */
    prune(isGone) {
      const gone = [...fields].filter(([, { of, typed }]) => typed && isGone(of));
      for (const [field] of gone) fields.delete(field);
      if (gone.length) tell();
    },
    /** The person chooses to send what is not saved (the list's "Save again"): what was kept is committed. */
    takeUp() {
      for (const [field, { typed, commit }] of [...fields]) {
        if (!typed) continue;
        this.drop(field);
        commit.run();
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
 * passed on while the field is in use, as it would change another value with it. `exact` is the item's value unrounded,
 * where `value` is rounded: once another has changed it by less than the field shows, the next committed text is
 * compared with `exact` and passed on if it is not just that, also when it is what was sent before (E04-REQ-36); `read`,
 * `leave` and `timed` are told `isPassedOn` then.
 *
 * The field belongs to one item: give it a `key` that changes with the item.
 */
export function useTypedValue({ of, name, value, exact = value, show = String, read, leave = read, timed = read, onCommit }) {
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
  /** Another has changed the item's value since the field last passed one on. */
  const moved = useRef(false);
  /** How often the field has passed a value on: set with what `onCommit` sets, so that one render has both. */
  const [commits, setCommits] = useState(0);
  const heard = typed?.heard(of) ?? 0;
  const [drawn, setDrawn] = useState({ value, commits, exact, heard });
  // The item's value changed under a text that was passed on: someone else's was taken in, and it is shown, so that the
  // next key does not write over it. The field's own value coming back leaves the text as typed (E01-REQ-64), whatever it
  // came back as: that is the one of the render that has the commit, and of no later one.
  const isNew = !Object.is(drawn.value, value);
  if (!Object.is(drawn.exact, exact) && drawn.heard !== heard) {
    // Only a change the field did not show: one it shows is its text now, and a step there and back is no edit.
    moved.current = show(drawn.value) === show(value);
    sent.current = null;
  }
  if (isNew || drawn.commits !== commits || !Object.is(drawn.exact, exact) || drawn.heard !== heard) {
    setDrawn({ value, commits, exact, heard });
    if (isNew && drawn.commits !== commits) passedOn.current = value;
    else if (isNew) {
      sent.current = null;
      if (draft !== null && pending.current === null && show(value) !== show(passedOn.current)) setDraft(null);
    }
  }
  const now = useRef(null);
  useLayoutEffect(() => { now.current = { of, name, value, exact, read, timed, onCommit }; });
  const isPassedOn = () => sent.current !== null || moved.current;
  /** What is typed, `{ field, text }`; `isUnreadable` where the browser gives no text for what the field shows. */
  const typedNow = () => ({ field: now.current.name, text: pending.current, ...(element.current?.validity?.badInput ? { isUnreadable: true } : {}) });
  /** As if the field had been left, for a text that is a value: one that is not stays, and is kept as typed. */
  function leaveNow() {
    if (pending.current === null) return;
    const next = now.current.read(pending.current, isPassedOn());
    if (next === undefined) return;
    commit(next);
    setDraft(null);
    sent.current = null;
  }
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
    const before = sent.current ?? (moved.current ? now.current.exact : now.current.value);
    moved.current = false;
    passedOn.current = next;
    // Unchanged, nothing is passed on: the field's text does not become one that is.
    if (next === before) return;
    sent.current = next;
    setCommits(count => count + 1);
    now.current.onCommit(next);
  }
  /**
   * What "Save again" does with `text` kept without its field, as if the field had been left: it is saved when `read` takes
   * it. A field of the same name that is on the page later does it in this one's place (`seen`).
   */
  const taking = (text, isPassedOn, read) => ({ text, isPassedOn, run: () => { commit((read ?? now.current.read)(text, isPassedOn)); sent.current = null; } });
  useEffect(() => {
    if (typed?.mayEdit()) typed.seen(of, name, value, before => taking(before.text, before.isPassedOn));
  });
  // An effect of its own kind on purpose: when it runs, the page knows already whether the person may still edit.
  useEffect(() => () => {
    typed?.letGoOf(field.current);
    stopWaiting();
    const text = pending.current;
    if (text === null) return;
    const { read: valid } = now.current;
    const wasPassedOn = isPassedOn();
    if (typed.mayEdit()) { commit(valid(text, wasPassedOn)); return; }
    clearTimeout(timer.current);
    typed.keep(field.current, now.current.of, typedNow(), taking(text, wasPassedOn, valid), now.current.value);
  }, []);

  return {
    text: draft ?? show(value),
    onChange(event) {
      if (!typed.mayEdit()) return;
      element.current = event.target;
      const text = event.target.value;
      setDraft(text);
      pending.current = text;
      typed.hold(field.current, of, typedNow, leaveNow);
      clearTimeout(timer.current);
      if (held.current) return;
      timer.current = setTimeout(() => typed.whenNotPressed(field.current, () => {
        // Left or typed on meanwhile, it is committed or waits for its own two seconds.
        if (pending.current !== text) return;
        const next = now.current.timed(text, isPassedOn());
        if (next !== undefined) commit(next);
      }), TYPED_FOR_MS);
    },
    onBlur(event) {
      held.current = false;
      typed.letGoOf(field.current);
      stopWaiting();
      if (!typed.mayEdit()) return;
      const finish = () => {
        if (pending.current !== null) commit(leave(pending.current, isPassedOn()));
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
        waited.onBlur = () => {
          if (next.isConnected) queueMicrotask(() => { if (next.isConnected) waited.finish(); });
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
      typed.grasp(field.current, of);
      clearTimeout(timer.current);
    },
    /** Answers whether it let go of the field. Which button is released says nothing: with two held, one release is heard. */
    onPointerUp() {
      if (!held.current) return false;
      held.current = false;
      typed.letGoOf(field.current);
      if (pending.current !== null) commit(leave(pending.current, isPassedOn()));
      setDraft(null);
      sent.current = null;
      return true;
    },
    /** For a field that stays in use on Enter. One that is left on Enter needs only `onBlur`. */
    onKeyDown(event) {
      if (event.key === 'Enter' && !event.nativeEvent.isComposing && pending.current !== null) commit(leave(pending.current, isPassedOn()));
    },
  };
}
