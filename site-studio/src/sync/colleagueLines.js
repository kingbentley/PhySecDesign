// What the page says of another's change where it touches what the person is at (version 6 story 2.4, story 3; E04-REQ-30 to
// 35): the news that waits for an edit begun (saveQueue.js, `onWaiting`), what a check changed of the selected item, and
// the name in the reason of an edit that is not sent. The words are the epic's. No React, so that each can be tested alone.
import { itemKey } from './saveState.js';
import { REASONS } from './unsavedReasons.js';

/** Who did it, `by` being `{ accountId, name, tokenName }` of a check and `me` the page's account (E04-REQ-33). */
export const who = ({ accountId, name, tokenName }, me) => (tokenName !== null ? `${tokenName}, an agent of ${name}` : accountId === me ? 'you, in another window' : name);

/** Before a verb: a name with words after a comma is closed by another. */
const subject = name => (name.includes(', ') ? `${name},` : name);
const sentence = text => text[0].toUpperCase() + text.slice(1);

/** The rows of the queue, the one who changed or deleted an item named where its reason says "someone else" (E04-REQ-34). */
export const named = (rows, me) => rows.map(row => {
  if (!row.by || (row.reason !== REASONS.changed && row.reason !== REASONS.deleted)) return row;
  const by = subject(who(row.by, me));
  return { ...row, reason: row.reason.replace('someone else', () => by), namedBy: by };
});
/** A line with the name taken out again, so that a name that comes later is not told as a new reason (E04-REQ-35). */
export const unnamed = (line, row) => (row.namedBy ? line.replace(row.namedBy, () => 'someone else') : line);

const inUse = (news, me) => sentence(`${subject(who(news.by, me))} ${news.isDeletion
  ? 'deleted this while you were working on it. Your input is kept on this page and cannot be saved.'
  : 'changed this while you were working on it. Your input is kept. If you save it, it stays on this page as not saved.'}`);

/**
 * The lines that stand now, `{ id, key, text, spoken }`: `key` is the item's, `spoken` what is told where the line is not on
 * the screen, with the item's name. A line keeps its `id` while it says the same thing of the same item, also as later
 * changes come, so that it is told once (E04-REQ-35).
 *
 * `waiting` as `onWaiting` has it. `told` is what a check did to the selected item, `{ key, by, at }`, with `gone`, its
 * name, where it was deleted, or null. `shown` is the key of the item whose properties are shown, and `nameOf(item)` the
 * name of an item of the project.
 */
export function colleagueLines({ waiting, told, shown, unsaved, me, nameOf, timeText }) {
  const lines = waiting.map(news => {
    const key = itemKey(news);
    const text = inUse(news, me);
    return { id: `use ${key} ${news.isDeletion}`, key, text, spoken: `${nameOf(news)}: ${text}` };
  });
  // Gone once another item is chosen, or the person has edited this one (E04-REQ-31).
  if (told && told.key === shown && (told.gone || !unsaved.has(told.key)) && !lines.some(line => line.key === told.key)) {
    const text = told.gone ? `${sentence(told.gone)} was deleted by ${who(told.by, me)}.` : `Changed by ${who(told.by, me)}, ${timeText(told.at)}.`;
    lines.push({ id: `told ${told.key} ${told.gone ?? ''}`, key: told.key, text, spoken: told.gone ? text : `${nameOf(told)}: ${text}` });
  }
  return lines;
}
