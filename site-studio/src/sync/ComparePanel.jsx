// The comparison of an item in conflict (version 6 story 2.5, E05-REQ-12 to 35): the saved values beside the person's own,
// with who changed the item and when, and the person's choice of a side for each value of theirs. Everything that it shows
// is worked out at each drawing from what the save queue has then (`comparing`, conflict.js) and shown as text. Nothing here
// sends or changes anything: a press tells the page what was chosen and what was shown, and the queue decides (saveQueue.js,
// `choose`). What is chosen is kept here alone, and goes when the panel does.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { X } from '@phosphor-icons/react';
import { PanelDialog } from '../ui/PanelDialog.jsx';
import { comparison, heldChoices, newsOf, whoLine } from './conflict.js';
import { who } from './colleagueLines.js';
import { ITEM_KINDS } from './itemKinds.js';
import { sameValue } from './sameValue.js';
import { REASONS } from './unsavedReasons.js';
import './compare.css';

const TEXT = {
  close: 'Close',
  closeLabel: 'Close the comparison',
  saved: 'Saved',
  mine: 'Yours',
  waiting: 'The saved version is being loaded.',
  gone: 'Your values are not in the project.',
  deletedHere: 'You deleted this. It was changed since.',
  notKnown: 'What was changed is not known here. The page shows the item as it is saved.',
  notKnownBefore: 'What was changed before you put this back is not known here.',
  noOwn: 'You have no other value here than what is saved.',
  other: 'Also changed, and kept as saved',
  otherThanDeleted: 'What was changed',
  note: { both: 'Changed on both sides.', own: 'The saved value is as it was when you made your edit.' },
  apply: 'Use these choices',
  showSaved: 'Show what is saved',
  keep: 'Keep it',
  remove: 'Delete it',
  addAgain: 'Add it again as a new item',
  letGo: 'Let it go',
  missing: 'Choose \u201cSaved\u201d or \u201cYours\u201d for each value first.',
  again: 'Changed again: choose once more.',
  lookAgain: ' Look at the marked values once more.',
  viewer: 'You can no longer edit this project. You can still copy your values from the list.',
  inUse: 'Finish or cancel what you are doing with this item first.',
};

/** What is said of a press that the queue refused as for another version or other values than are there now. */
function changedLine(shown, data, me) {
  const is = data.saved;
  if (is && shown.saved && sameValue(shown.saved, is) && !sameValue(shown.mine, data.mine)) return 'Nothing was changed: your values have changed. Compare again.';
  const name = data.by === undefined ? null : data.by ? who(data.by, me) : 'someone else';
  const what = is?.values === null ? 'deleted this' : 'changed this';
  return `Nothing was changed: ${name ? `${name}${name.includes(', ') ? ',' : ''} ${what}` : `this was ${is?.values === null ? 'deleted' : 'changed'}`} in the meantime. Compare again.`;
}
/** What may have been saved is said so (INV-5). */
const MAY_BE = ['changedSince', 'deletedSince', 'used'];

/** One side of a row. With `choice`, `{ name, isChosen, choose }`, its name is the radio that chooses it. */
function Side({ name, lines, className, choice }) {
  const id = useId();
  const values = `${id}-values`;
  return <div className={`compare-side ${className}${choice?.isChosen ? ' compare-chosen' : ''}`} role="group" aria-labelledby={id}>
    <p id={id} className="compare-side-name">{choice ? <label className="compare-choice">
      <input type="radio" className="ui-choice ui-focus-ring" name={choice.name} checked={choice.isChosen} onChange={choice.choose} aria-describedby={values}/>{name}
    </label> : name}</p>
    <div id={values} className="compare-values">
      {lines.map(({ label, text }, at) => <p key={label ?? at} className="compare-value">{label && <span className="compare-value-label">{label}: </span>}{text}</p>)}
    </div>
  </div>;
}

/** The two lines of an outline at one scale, with what each is. */
function Sketch({ sketch }) {
  const key = (className, words) => <span className="compare-key"><svg className={className} viewBox="0 0 28 8" aria-hidden="true"><path d="M1 4H27"/></svg>{words}</span>;
  return <figure className="compare-sketch">
    <svg viewBox={sketch.viewBox} role="img" aria-label="Sketch of both shapes, north up"><path className="compare-line-saved" d={sketch.saved}/><path className="compare-line-mine" d={sketch.mine}/></svg>
    <figcaption>{key('compare-line-saved', `${TEXT.saved}: full line`)}{key('compare-line-mine', `${TEXT.mine}: broken line`)}<span>North is up.</span></figcaption>
  </figure>;
}

/** `chosen` is what is chosen of the row (conflict.js, `heldChoices`), or nothing where it offers no choice. */
function Row({ row, level: Heading, chosen, onChoose }) {
  const id = useId();
  const choice = side => (chosen ? { name: id, isChosen: chosen.side === side, choose: () => onChoose(row.key, side) } : null);
  return <div className="compare-row" role="group" aria-labelledby={id} data-row-key={row.key}>
    <Heading id={id} className="compare-row-name">{row.called}</Heading>
    {chosen?.again && !chosen.side && <p className="compare-again">{TEXT.again}</p>}
    <div className="compare-sides" role={chosen ? 'radiogroup' : undefined} aria-labelledby={chosen ? id : undefined}>
      {row.saved && <Side name={TEXT.saved} lines={row.saved} className="compare-saved" choice={choice('saved')}/>}
      {row.mine && <Side name={TEXT.mine} lines={row.mine} className="compare-mine" choice={choice('mine')}/>}
    </div>
    {row.apart && <p className="compare-note">{row.apart}</p>}
    {row.saved && TEXT.note[row.whose] && <p className="compare-note">{TEXT.note[row.whose]}</p>}
    {row.sketch && <Sketch sketch={row.sketch}/>}
  </div>;
}

/**
 * `item` is the kind, `about` the item as the list of unsaved items has it (`listed`), and `data` what `comparing` of
 * saveQueue.js answers of it now. `me` is the page's account, `timeText(at)` a time in words, `device(id)` and `place(id)`
 * a device's label and position. `mayChoose` is whether the person may edit. `onPress(shown, use)` acts on a press, `shown`
 * being the `data` that the panel was drawn with and `use` what `choose` of saveQueue.js takes, but `addAgain: true` for its
 * new identifier; it answers why nothing was done, or nothing. `inUseLine` says what to finish first, and `isInUse()`
 * whether there still is such a thing. `onClose()` closes the panel.
 */
export default function ComparePanel({ item, about, data, me, timeText, device, place, mayChoose, mayAddAgain = true, inUseLine = TEXT.inUse, isInUse, onPress, onClose }) {
  const id = useId();
  const heading = useRef(null);
  useLayoutEffect(() => { heading.current.focus(); }, []);
  const view = comparison(item, data, { device, place });
  const { state, own, other } = view;
  // What is chosen is worked out after each drawing's values, so that no choice outlives the two it was made between.
  const chosen = useRef({});
  chosen.current = heldChoices(chosen.current, data, view, mayChoose);
  const [, redraw] = useState(0);
  const takenBack = own.map(({ key }) => key).filter(key => chosen.current[key]?.again && !chosen.current[key].side);
  // Each change that comes while the panel is open is told once: the line is on the page from the start.
  const before = useRef({ data, takenBack });
  const [news, setNews] = useState({ text: '', number: 0 });
  useEffect(() => {
    let text = newsOf(before.current.data, data, me, timeText);
    if (text && takenBack.some(key => !before.current.takenBack.includes(key))) text += TEXT.lookAgain;
    before.current = { data, takenBack };
    if (text) setNews(said => ({ text, number: said.number + 1 }));
  });
  // Why the last press did nothing: 'missing', 'inUse', or `{ shown }` for one that named what is not there now.
  const [refused, setRefused] = useState(null);
  const rows = useRef(null);
  // What was said to be finished first may end by itself, as the opening of a file does.
  useEffect(() => { if (refused?.why === 'inUse' && !isInUse()) setRefused(null); });
  function choose(key, side) {
    chosen.current = { ...chosen.current, [key]: { ...chosen.current[key], side, again: false } };
    setRefused(was => (was?.why === 'missing' ? null : was));
    redraw(n => n + 1);
  }
  function press(use) {
    const why = onPress(data, use);
    setRefused(was => (!why ? null : { why: why === 'changed' ? { shown: data } : why, number: (was?.number ?? 0) + 1 }));
  }
  function apply() {
    const missing = own.find(row => !chosen.current[row.key]?.side);
    if (missing) {
      setRefused(was => ({ why: 'missing', number: (was?.number ?? 0) + 1 }));
      [...rows.current.querySelectorAll('[data-row-key]')].find(row => row.dataset.rowKey === missing.key)?.querySelector('input').focus();
      return;
    }
    press({ keep: own.filter(row => chosen.current[row.key].side === 'mine').flatMap(row => row.names) });
  }
  const refusedText = !refused || !mayChoose ? '' : refused.why === 'missing' ? TEXT.missing : refused.why === 'inUse' ? inUseLine
    : refused.why.shown ? changedLine(refused.why.shown, data, me) : '';
  const isOffered = mayChoose && state !== 'waiting';
  const button = (label, onClick, kind = 'primary') => <button type="button" className={`ui-button ui-button-${kind} compare-action`} onClick={onClick}>{label}</button>;
  const title = `Compare: ${about.name}`;

  return <PanelDialog className="compare-backdrop" panelClassName="compare-panel" labelledBy={`${id}-title`} onRequestClose={onClose}>
    <div className="compare-heading">
      <h2 id={`${id}-title`} ref={heading} tabIndex={-1} className="ui-focus-target">{title}</h2>
      <button type="button" className="ui-button ui-button-quiet compare-close" aria-label={TEXT.closeLabel} title={TEXT.closeLabel} onClick={onClose}><X size={18} aria-hidden="true"/></button>
    </div>
    <p className="compare-place">{[about.name === about.kind ? '' : about.kind, about.place].filter(Boolean).join(' \u00b7 ')}</p>
    {/* With nobody to name, the line on what may have been saved says that it was changed or deleted since. */}
    {state !== 'waiting' && !(data.by === undefined && MAY_BE.includes(data.stuck)) && <p className="compare-who">{whoLine(data, me, timeText)}</p>}
    {MAY_BE.includes(data.stuck) && <p className="compare-may-be">{REASONS[data.stuck]}</p>}
    <div className="compare-news" aria-live="polite">{news.text && <p key={news.number} className="ui-notice">{news.text}</p>}</div>
    {state === 'waiting' && <p className="compare-waiting">{TEXT.waiting}</p>}
    {data.isDeletedHere && state === 'sides' && <p className="compare-summary">{TEXT.deletedHere}</p>}
    {data.isNotKnown && state === 'sides' && <p className="compare-summary">{other.length ? TEXT.notKnownBefore : TEXT.notKnown}</p>}
    {state === 'gone' && <p className="compare-summary">{TEXT.gone}</p>}
    {state === 'sides' && !data.isDeletedHere && own.length === 0 && <p className="compare-summary">{TEXT.noOwn}</p>}
    {!mayChoose && <p className="compare-viewer ui-notice">{TEXT.viewer}</p>}
    <div ref={rows} className="compare-rows">
      {own.map(row => <Row key={row.key} row={row} level="h3" chosen={isOffered && state === 'sides' ? chosen.current[row.key] : null} onChoose={choose}/>)}
    </div>
    {other.length > 0 && <section className="compare-other" aria-labelledby={`${id}-other`}>
      <h3 id={`${id}-other`}>{data.isDeletedHere ? TEXT.otherThanDeleted : TEXT.other}</h3>
      {other.map(row => <Row key={row.key} row={row} level="h4"/>)}
    </section>}
    <div className="compare-refused" role="alert">{refusedText && <p key={refused.number} className="ui-notice">{refusedText}</p>}</div>
    <div className="compare-actions">
      <button type="button" className="ui-button ui-button-secondary compare-done" onClick={onClose}>{TEXT.close}</button>
      {isOffered && state === 'gone' && <>
        {button(TEXT.letGo, () => press({ isLetGo: true }), ITEM_KINDS[item].isDeletable && mayAddAgain ? 'secondary' : 'primary')}
        {ITEM_KINDS[item].isDeletable && mayAddAgain && button(TEXT.addAgain, () => press({ addAgain: true }))}
      </>}
      {isOffered && state === 'sides' && (data.isDeletedHere ? <>
        {button(TEXT.remove, () => press({ isDelete: true }), 'secondary')}
        {button(TEXT.keep, apply)}
      </> : button(own.length ? TEXT.apply : TEXT.showSaved, apply))}
    </div>
  </PanelDialog>;
}
