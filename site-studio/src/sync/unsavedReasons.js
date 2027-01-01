// Why an item is not saved, in the words the list of the save status shows (story 2.2, E01-REQ-21; the wording is the
// epic's). "not saved:" is said only of what is known not to be in the project's store; of an edit that got no answer the
// line says that it may be. No line repeats what was typed, but for the name of what another item waits for, a
// device or a building.
import { ITEM_KINDS } from './itemKinds.js';

export const REASONS = {
  typing: 'Finish typing to save this.',
  /** No answer, and it is not sent again now: the project is read for it. */
  unanswered: 'The server has not confirmed this, so it may have been saved.',
  unansweredAgain: 'The server has not confirmed this, so it may have been saved. It is sent again by itself and is never saved twice.',
  updating: 'Site Survey Design is updating. This is sent again by itself.',
  data: 'The server cannot open this project’s data yet. This is sent again by itself.',
  changed: 'not saved: someone else changed this.',
  deleted: 'not saved: someone else deleted this.',
  /** A kept edit put back over a change of which nobody is named (version 6 story 2.5). */
  changedSinceEdit: 'not saved: this was changed since your edit.',
  access: 'not saved: access changed',
  otherAccount: 'not saved: another account is signed in in this browser',
  signedOut: 'not saved: you were signed out. This is sent when you sign in again with the same account.',
  twoStep: 'not saved: set up two-step verification first. This is sent when you have.',
  // An edit without an answer, that is not sent again now.
  mayBeSignedOut: 'This may have been saved. It is checked when you sign in again with the same account.',
  mayBeTwoStep: 'This may have been saved. It is checked when you have set up two-step verification.',
  mayBeOtherAccount: 'This may have been saved. Another account is signed in in this browser.',
  mayBeAccess: 'This may have been saved. Your access has changed.',
  mayBeNoMember: 'This may have been saved. Ask someone who can open the project to check.',
  mayBeReload: 'This may have been saved. Reload the page to check.',
  // What a reading of the project found.
  changedSince: 'This may have been saved, and was changed since.',
  deletedSince: 'This may have been saved, and was deleted since.',
  used: 'This was saved, and has been deleted since.',
  /** Version 6 story 2.6 (E06-REQ-40): the floor or the building that the edit is on was deleted. */
  floorDeleted: 'not saved: its floor was deleted.',
  buildingDeleted: 'not saved: its building was deleted.',
  /** The page could not make the request, or the queue failed: nothing was sent. */
  notSent: 'not saved: this could not be sent. It is sent again with your next edit.',
  refused: 'not saved: the server did not accept this change.',
  /** Version 6 story 2.6 (E06-REQ-05): the floor's items take all the room that one floor has. */
  floorFull: 'not saved: this floor\u2019s items take more room than one floor can hold (10 MB).',
  /** The page failed as it was to show something (version 6 story 2.5, E05-REQ-06): nothing more is sent from it. */
  pageFailed: 'This page cannot go on: a change could not be shown. Copy what is not saved, then reload the page.',
};

/** An edit that names an item whose addition is not saved (E01-REQ-28). */
export const waitingFor = name => `Waiting for ${name} to be saved.`;

/** The refusals that come before the project's store has looked, by their code; any other is `refused`. */
const STOPPED = {
  not_signed_in: 'signedOut',
  two_step_setup_required: 'twoStep',
  access_changed: 'access',
  project_not_found: 'access',
  account_changed: 'otherAccount',
};
/** What is said of an edit without an answer while the queue is stopped, by the name of what stopped it. */
export const MAY_BE = { signedOut: REASONS.mayBeSignedOut, twoStep: REASONS.mayBeTwoStep, otherAccount: REASONS.mayBeOtherAccount };
/** Which of `REASONS` a refusal is that stopped the queue. */
export const stopReason = ({ code }) => STOPPED[code] ?? 'refused';

/** Why the project's store refused `change`, one of an item's changes, whose outcome is `{ code, field }`. */
export function refusalReason({ code, field = '' }, { item, values }) {
  const { fields, limit, refusals } = ITEM_KINDS[item];
  if (refusals?.[code]) return refusals[code];
  if (code === 'item_floor_full') return REASONS.floorFull;
  // An addition to a floor, or of a floor to a building, that the project has no more (E06-REQ-40).
  if (code === 'item_not_found' && field.endsWith('.floorId')) return REASONS.floorDeleted;
  if (code === 'item_not_found' && field.endsWith('.buildingId')) return REASONS.buildingDeleted;
  if (code === 'item_limit') return `not saved: this ${limit.per} already has ${limit.max} ${limit.called}, the most it can hold.`;
  const key = field.match(/^changes\.0\.values\.(\w+)/)?.[1];
  if (key === undefined || !Object.hasOwn(fields, key)) return REASONS.refused;
  const { called, wrong } = fields[key];
  return `not saved: ${wrong?.(values?.[key], values) ?? `the server did not accept ${called}.`}`;
}
