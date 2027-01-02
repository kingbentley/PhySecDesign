// The question, the wait and the answer of a floor's or a building's deletion, under its row in the list (version 6 story
// 2.6, part 4; E06-REQ-50 to 59). It holds no data and decides nothing: App.jsx has the state, placeDeletion.js the rules.
//
// `current` is `{ item, name, phase }`: 'asking' the question; 'sending' and 'unknown' while the request is out; 'said'
// with `title`, `names` and `more`, why nothing was deleted or may have been. The heading has the focus target: it is
// what a screen reader reads when the focus is moved to a refusal. The names are entered texts, shown as text alone.
import { useId } from 'react';
import { SHARED_PROJECT_MESSAGES as TEXT } from './projects/sharedProject.js';
import './place-delete.css';

export default function DeletePlaceBox({ current, disabled, onConfirm, onClose }) {
  const id = useId();
  const { item, name, phase, title, names = [], more } = current;
  const isOut = phase === 'sending' || phase === 'unknown';
  return <div className="delete-place" role="group" aria-labelledby={id} data-delete-box onKeyDown={event => {
    if (event.key !== 'Escape' || isOut) return;
    event.stopPropagation();
    onClose();
  }}>
    <h3 id={id} tabIndex={-1} className="delete-place-title ui-focus-target">{phase === 'said' ? title : TEXT.deleteQuestion(name)}</h3>
    {phase === 'asking' && <p>{TEXT.deleteWhat[item]}</p>}
    <p role="status" className="delete-place-status">{phase === 'sending' ? TEXT.deleting : phase === 'unknown' ? TEXT.notKnown(name) : ''}</p>
    {names.length > 0 && <ul>{names.map((each, place) => <li key={place}>{each}</li>)}</ul>}
    {more && <p>{more}</p>}
    {!isOut && <div className="delete-place-actions">
      <button type="button" className="ui-button ui-button-quiet delete-place-close" onClick={onClose}>{phase === 'asking' ? TEXT.cancel : TEXT.close}</button>
      {phase === 'asking' && <button type="button" className="ui-button ui-button-danger delete-place-confirm" disabled={disabled} onClick={onConfirm}>{TEXT.delete}</button>}
    </div>}
  </div>;
}
