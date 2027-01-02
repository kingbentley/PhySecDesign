// What a person has not saved on a floor or in a building that was deleted (version 6 story 2.6, part 3; E06-REQ-46), in
// a window: each item as the list of the save status has it, to be copied, and "Let it all go". It holds no data of its
// own and decides nothing: the page passes the rows and does the letting go, and answers why it could not.
import { useId, useState } from 'react';
import { SHARED_PROJECT_MESSAGES as TEXT } from './projects/sharedProject.js';
import { CopyButton, CopyRefused, useCopying } from './sync/CopyText.jsx';
import RowDetails from './sync/RowDetails.jsx';
import SaveMark from './sync/SaveMark.jsx';
import { allText } from './sync/unsavedText.js';
import './sync/compare.css';
import './sync/save-state.css';

/**
 * `rows` as `listed` of sync/unsavedList.js has them; `onLetGo` is not given to a person who may not edit. Each of
 * `again`, `{ id, label, press }`, adds one floor again as a new one (part 5): there is none where that cannot be done.
 */
export default function DeletedPanel({ rows, textOf, again = [], onLetGo, onClose }) {
  const id = useId();
  const copying = useCopying();
  const [line, setLine] = useState('');
  return <div className="deleted-panel">
    <p>{TEXT.notSavedThere}</p>
    <ul>{rows.map((row, place) => <li key={row.key}>
      <div>
        <span className="save-list-name"><strong id={`${id}-name-${place}`}>{row.name}</strong>{' '}<SaveMark state={row.state}/></span>{' '}
        <RowDetails kind={row.kind} place={row.place} typed={row.typed} reasons={row.reasons}/>
      </div>
      <CopyButton copying={copying} id={row.key} describedBy={`${id}-name-${place}`} text={() => textOf(row)}/>
    </li>)}</ul>
    {rows.length > 1 && <CopyButton copying={copying} id="all" label={TEXT.copyAll} text={() => allText(rows.map(textOf))}/>}
    <CopyRefused copying={copying} onClose={copying.forget}/>
    <p role="status" className="save-reason">{line}</p>
    <div className="modal-actions">
      <button type="button" className="ui-button ui-button-secondary compare-done" onClick={onClose}>{TEXT.close}</button>
      {again.map(one => <button key={one.id} type="button" className="ui-button ui-button-primary compare-action" onClick={() => setLine(one.press() ?? '')}>{one.label}</button>)}
      {onLetGo && <button type="button" className="ui-button ui-button-danger compare-action" onClick={() => setLine(onLetGo() ?? '')}>{TEXT.letAllGo}</button>}
    </div>
  </div>;
}
