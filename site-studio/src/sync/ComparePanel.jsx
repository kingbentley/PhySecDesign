// The comparison of an item in conflict (version 6 story 2.5, E05-REQ-12 to 20): the saved values beside the person's own,
// with who changed the item and when. It only shows: nothing here sends, settles or changes anything. Everything that it
// shows is worked out at each drawing from what the save queue has then (`comparing`, conflict.js) and shown as text.
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { X } from '@phosphor-icons/react';
import { PanelDialog } from '../ui/PanelDialog.jsx';
import { comparison, newsOf, whoLine } from './conflict.js';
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
  noOwn: 'You have no other value here than what is saved.',
  other: 'Also changed, and kept as saved',
  otherThanDeleted: 'What was changed',
  note: { both: 'Changed on both sides.', own: 'The saved value is as it was when you made your edit.' },
};
/** What may have been saved is said so (INV-5). */
const MAY_BE = ['changedSince', 'deletedSince', 'used'];

function Side({ name, lines, className }) {
  const id = useId();
  return <div className={`compare-side ${className}`} role="group" aria-labelledby={id}>
    <p id={id} className="compare-side-name">{name}</p>
    {lines.map(({ label, text }, at) => <p key={label ?? at} className="compare-value">{label && <span className="compare-value-label">{label}: </span>}{text}</p>)}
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

function Row({ row, level: Heading }) {
  const id = useId();
  return <div className="compare-row" role="group" aria-labelledby={id}>
    <Heading id={id} className="compare-row-name">{row.called}</Heading>
    <div className="compare-sides">
      {row.saved && <Side name={TEXT.saved} lines={row.saved} className="compare-saved"/>}
      {row.mine && <Side name={TEXT.mine} lines={row.mine} className="compare-mine"/>}
    </div>
    {row.apart && <p className="compare-note">{row.apart}</p>}
    {row.saved && TEXT.note[row.whose] && <p className="compare-note">{TEXT.note[row.whose]}</p>}
    {row.sketch && <Sketch sketch={row.sketch}/>}
  </div>;
}

/**
 * `item` is the kind, `about` the item as the list of unsaved items has it (`listed`), and `data` what `comparing` of
 * saveQueue.js answers of it now. `me` is the page's account, `timeText(at)` a time in words, `device(id)` and `place(id)`
 * a device's label and position. `onClose()` closes the panel.
 */
export default function ComparePanel({ item, about, data, me, timeText, device, place, onClose }) {
  const id = useId();
  const heading = useRef(null);
  useLayoutEffect(() => { heading.current.focus(); }, []);
  // Each change that comes while the panel is open is told once: the line is on the page from the start.
  const before = useRef(data);
  const [news, setNews] = useState({ text: '', number: 0 });
  useEffect(() => {
    const text = newsOf(before.current, data, me, timeText);
    before.current = data;
    if (text) setNews(said => ({ text, number: said.number + 1 }));
  });
  const { state, own, other } = comparison(item, data, { device, place });
  const title = `Compare: ${about.name}`;

  return <PanelDialog className="compare-backdrop" panelClassName="compare-panel" labelledBy={`${id}-title`} onRequestClose={onClose}>
    <div className="compare-heading">
      <h2 id={`${id}-title`} ref={heading} tabIndex={-1} className="ui-focus-target">{title}</h2>
      <button type="button" className="ui-button ui-button-quiet compare-close" aria-label={TEXT.closeLabel} title={TEXT.closeLabel} onClick={onClose}><X size={18} aria-hidden="true"/></button>
    </div>
    <p className="compare-place">{[about.name === about.kind ? '' : about.kind, about.place].filter(Boolean).join(' \u00b7 ')}</p>
    {state !== 'waiting' && <p className="compare-who">{whoLine(data, me, timeText)}</p>}
    {MAY_BE.includes(data.stuck) && <p className="compare-may-be">{REASONS[data.stuck]}</p>}
    <div className="compare-news" aria-live="polite">{news.text && <p key={news.number} className="ui-notice">{news.text}</p>}</div>
    {state === 'waiting' && <p className="compare-waiting">{TEXT.waiting}</p>}
    {data.isDeletedHere && state === 'sides' && <p className="compare-summary">{TEXT.deletedHere}</p>}
    {state === 'gone' && <p className="compare-summary">{TEXT.gone}</p>}
    {state === 'sides' && !data.isDeletedHere && own.length === 0 && <p className="compare-summary">{TEXT.noOwn}</p>}
    {own.map(row => <Row key={row.key} row={row} level="h3"/>)}
    {other.length > 0 && <section className="compare-other" aria-labelledby={`${id}-other`}>
      <h3 id={`${id}-other`}>{data.isDeletedHere ? TEXT.otherThanDeleted : TEXT.other}</h3>
      {other.map(row => <Row key={row.key} row={row} level="h4"/>)}
    </section>}
    <button type="button" className="ui-button ui-button-secondary compare-done" onClick={onClose}>{TEXT.close}</button>
  </PanelDialog>;
}
