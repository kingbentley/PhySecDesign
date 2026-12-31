import React, { useContext, useEffect, useState } from 'react';
import { ArrowCounterClockwise, Check, Info, Path, PencilSimple, Trash, WarningCircle } from '@phosphor-icons/react';
import ItemValues, { READING_BODY } from './ItemValues.jsx';
import SaveMark from './sync/SaveMark.jsx';
import { TypedValues, useTypedValue } from './sync/typedValues.js';
import './barriers.css';
import TheirLine from './sync/TheirLine.jsx';

const [MIN_HEIGHT, MAX_HEIGHT] = [0.1, 50];
/** The height a text stands for, or undefined when it is none. */
const heightOf = text => (text.trim() === '' || !Number.isFinite(Number(text)) ? undefined : Number(text));
const inRange = height => Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, height));

function HeightInput(props) {
  return <label className="barrier-field">
    <span>Height above floor</span>
    <div className="barrier-number-field">
      <input type="number" min={MIN_HEIGHT} max={MAX_HEIGHT} step="0.1" {...props} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}/>
      <span aria-hidden="true">m</span>
    </div>
    <small>From this floor level to the top. 0.1–50 m.</small>
  </label>;
}

function HeightField({ value, onChange }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  function commit() {
    const parsed = heightOf(draft);
    const next = parsed === undefined ? value : inRange(parsed);
    setDraft(String(next));
    if (next !== value) onChange(next);
  }

  return <HeightInput value={draft} onChange={event => {
    const next = event.target.value;
    setDraft(next);
    const parsed = heightOf(next);
    if (parsed !== undefined && inRange(parsed) === parsed) onChange(parsed);
  }} onBlur={commit}/>;
}

/** The height of a saved wall of a shared project: passed on once it is committed (sync/typedValues.js), not at each key. */
function SavedHeightField({ of, value, onChange }) {
  const { text, onChange: onType, onBlur } = useTypedValue({
    of, name: 'Height above floor', value, onCommit: onChange,
    read: typed => { const height = heightOf(typed); return height !== undefined && inRange(height) === height ? height : undefined; },
    leave: typed => { const height = heightOf(typed); return height === undefined ? undefined : inRange(height); },
  });
  return <HeightInput value={text} onChange={onType} onBlur={onBlur}/>;
}

/** Its name, the same. Every text is a name, an empty one too. */
function SavedNameInput({ of, value, onChange, ...props }) {
  const { text, onChange: onType, onBlur, onKeyDown } = useTypedValue({ of, name: 'Name', value, onCommit: onChange, read: typed => typed });
  return <input {...props} value={text} onChange={onType} onBlur={onBlur} onKeyDown={onKeyDown}/>;
}

/**
 * `item` is the wall as the project's store knows it, `{ item, id, floorId }`, and `saveState` how it stands there; both
 * are left out where there is no store. `saveState` is null for a wall with nothing to say of it. `reasons` are the lines
 * that say why it is not saved. The heading takes the focus when the wall is chosen in the list of unsaved items.
 */
export default function BarrierInspector({ barrier, item, saveState = null, reasons = [], isDraft = false, mayEdit = true, savedText = 'Saved', onChange, onSave, onCancel, onEditShape, onRemove, onUndoPoint, error }) {
  const typed = useContext(TypedValues);
  if (!barrier) return null;

  const isWall = barrier.kind !== 'obstacle';
  const label = isWall ? 'Wall' : 'Solid obstruction';
  const minPoints = isWall ? 2 : 3;
  const pointCount = Array.isArray(barrier.points) ? barrier.points.length : 0;
  const height = typeof barrier.height === 'number' && Number.isFinite(barrier.height)
    ? Math.min(50, Math.max(0.1, barrier.height)) : isWall ? 3 : 2;
  const blocksViews = barrier.enabled !== false;
  // What is typed into a drawing under way goes to that drawing at once, as in a project with no server.
  const heldBack = typed !== null && !isDraft;
  const Height = heldBack ? SavedHeightField : HeightField;
  const nameProps = { maxLength: 100, placeholder: isWall ? 'e.g. Lobby partition' : 'e.g. Storage enclosure' };

  return <>
    <div className="inspector-header barrier-inspector-header">
      <div className="eyebrow">{label.toUpperCase()}</div>
      <div className="title-row">
        <h1 tabIndex={-1} className="ui-focus-target">{isDraft ? isWall ? 'Trace a wall' : 'Outline an obstruction' : barrier.name?.trim() || label}</h1>
        {item && !isDraft ? saveState && <SaveMark state={saveState}/>
          : mayEdit && <span className="barrier-status">{isDraft ? 'Draft' : savedText}</span>}
      </div>
      <p>{isWall ? 'A wall on the current floor' : 'A solid footprint on the current floor'}</p>
      {!isDraft && reasons.map(reason => <p key={reason} className="save-reason">{reason}</p>)}
      <TheirLine/>
    </div>
    <div className={'inspector-body barrier-inspector-body' + (mayEdit ? '' : ' ui-focus-ring')} {...(mayEdit ? null : READING_BODY)}>
      {isDraft && <div className="barrier-guide"><Path size={20} aria-hidden="true"/><p>{isWall
        ? 'Click the map to trace the wall. Add at least two points.'
        : 'Click the map to outline the solid obstruction. Add at least three points.'}</p></div>}

      {mayEdit ? <>
      <label className="barrier-field">
        <span>{isWall ? 'Wall name' : 'Obstruction name'}</span>
        {heldBack ? <SavedNameInput key={barrier.id} of={item} value={barrier.name || ''} {...nameProps} onChange={name => onChange({ name })}/>
          : <input {...nameProps} value={barrier.name || ''} onChange={event => onChange({ name: event.target.value })}/>}
      </label>
      <Height key={heldBack ? barrier.id : undefined} of={item} value={height} onChange={value => onChange({ height: value })}/>

      <label className="barrier-blocking-control">
        <input type="checkbox" checked={blocksViews} onChange={event => onChange({ enabled: event.target.checked })}/>
        <span><strong>Blocks camera views</strong><small>{blocksViews ? 'Included in camera visibility checks.' : 'Outline stays visible without blocking views.'}</small></span>
      </label>
      </> : <ItemValues items={[['Height above floor', `${height} m`], ['Blocks camera views', blocksViews ? 'Yes' : 'No']]}/>}

      <div className="barrier-shape-summary">
        <div><strong>{pointCount} {pointCount === 1 ? 'point' : 'points'}</strong><span>{isWall ? 'Wall trace' : 'Closed outline'}{mayEdit && ` · minimum ${minPoints} points`}</span></div>
        {isDraft && <button type="button" className="barrier-undo" onClick={onUndoPoint} disabled={!pointCount} title="Undo last point" aria-label="Undo last point"><ArrowCounterClockwise size={18}/></button>}
      </div>

      {error && <div className="barrier-error" role="alert"><WarningCircle size={17} aria-hidden="true"/><span>{error}</span></div>}
      {isDraft ? <div className="barrier-actions">
        <button type="button" className="button primary full-width" onClick={onSave} disabled={pointCount < minPoints}><Check size={17}/>{isWall ? 'Save wall' : 'Save obstruction'}</button>
        <button type="button" className="button secondary full-width" onClick={onCancel}>Cancel</button>
      </div> : mayEdit && <div className="barrier-actions">
        <button type="button" className="button secondary full-width" onClick={onEditShape}><PencilSimple size={17}/>Edit shape</button>
        <button type="button" className="button danger full-width" onClick={onRemove}><Trash size={17}/>{isWall ? 'Remove wall' : 'Remove obstruction'}</button>
      </div>}

      <p className="barrier-inspector-note"><Info size={16} aria-hidden="true"/><span>Visibility uses the height above this floor and the camera’s target height. Outlines stay anchored to the map when the site plan moves.</span></p>
    </div>
  </>;
}
