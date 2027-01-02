// Whether the person has begun something since they asked for a floor that is there now. One rule for a floor that was
// added and is opened once it is saved (version 6 story 2.3, E03-REQ-50) and one that was chosen and is opened once it is
// read (version 6 story 2.6, E06-REQ-13): a floor is not changed under a hand. No React and no DOM, so that each way can
// be tried alone (tests/floor-taken-up.test.mjs).
import { sameDesignValue } from './projectHistory.js';

/** A floor without its devices' labels, which the store gives as answers come in: no edit of the person's. */
const unnumbered = floor => ({ ...floor, devices: floor.devices.map(({ label, provisional, ...device }) => device) });

/**
 * `now` is the page's `{ work, busy, noteChanged }`: `work` what it has begun with, the floor shown among it, `busy` that
 * something is drawn, aligned, imported, compared or measured, or a window is open. `asked` is `{ begun: { work }, forms,
 * choices, field, text }` as it was when the floor was asked for, `field` the field that had the focus then, if any, with
 * its `text`. `page` is `{ isPointerHeld, forms, choices, focused }` now: a pointer held down is a drag or a drawing under
 * way, `forms` and `choices` count the forms of buildings and floors opened and the floors chosen, and `focused` is the
 * field with the focus, or null.
 */
export function isTakenUp(asked, now, { isPointerHeld, forms, choices, focused }) {
  // A field with the focus may hold a value not taken in yet; not the one that had it, unchanged, as the floor was chosen.
  const isTyping = Boolean(focused) && !(focused === asked.field && focused.value === asked.text);
  return now.busy || now.noteChanged || isPointerHeld || isTyping || forms !== asked.forms || choices !== asked.choices
    || Object.keys(now.work).some(key => now.work[key] !== asked.begun.work[key]
      && !(key === 'floor' && sameDesignValue(unnumbered(now.work[key]), unnumbered(asked.begun.work[key]))));
}
