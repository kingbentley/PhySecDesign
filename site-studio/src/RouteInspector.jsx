import React, { useContext, useEffect, useState } from 'react';
import { ArrowCounterClockwise, Check, Info, Path, PencilSimple, Trash } from '@phosphor-icons/react';
import { CABLE_TYPES, routeBillableMeters, routeLengthMeters } from './cables.js';
import { deviceLabel, labelById } from './deviceLabel.js';
import ItemValues, { READING_BODY } from './ItemValues.jsx';
import SaveMark from './sync/SaveMark.jsx';
import SavedText from './sync/SavedText.jsx';
import { TypedValues, useTypedValue } from './sync/typedValues.js';
import './routes.css';
import TheirLine from './sync/TheirLine.jsx';

const formatLength = value => `${value.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m`;

const slackOf = text => (text.trim() === '' || !Number.isFinite(Number(text)) ? undefined : Number(text));
const inRange = slack => Math.min(100, Math.max(0, slack));

function SlackInput(props) {
  return <label className="route-field route-slack-field">
    <span>Slack allowance</span>
    <div className="route-number-field">
      <input type="number" min="0" max="100" step="1" {...props} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}/>
      <span aria-hidden="true">%</span>
    </div>
    <small>Extra cable for service loops and termination.</small>
  </label>;
}

function SlackField({ value, onChange }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  function commit() {
    const parsed = slackOf(draft);
    const next = parsed === undefined ? value : inRange(parsed);
    setDraft(String(next));
    if (next !== value) onChange(next);
  }

  return <SlackInput value={draft} onChange={event => {
    const next = event.target.value;
    setDraft(next);
    const parsed = slackOf(next);
    if (parsed !== undefined && inRange(parsed) === parsed) onChange(parsed);
  }} onBlur={commit}/>;
}

/** The slack of a saved route of a shared project: passed on once it is committed (sync/typedValues.js), not at each key. */
function SavedSlackField({ of, value, onChange }) {
  const { text, onChange: onType, onBlur } = useTypedValue({
    of, name: 'Slack allowance', value, onCommit: onChange,
    read: typed => { const slack = slackOf(typed); return slack !== undefined && inRange(slack) === slack ? slack : undefined; },
    leave: typed => { const slack = slackOf(typed); return slack === undefined ? undefined : inRange(slack); },
  });
  return <SlackInput value={text} onChange={onType} onBlur={onBlur}/>;
}

/**
 * `item` is the route as the project's store knows it, and `saveState` and `reasons` say how it stands there; they are left
 * out where there is no store, and for a route being drawn.
 */
export default function RouteInspector({ route, devices = [], isDraft = false, mayEdit = true, savedText = 'Saved', item, saveState = null, reasons = [], onChange, onSave, onCancel, onEditPath, onRemove, onUndoPoint }) {
  const typed = useContext(TypedValues);
  if (!route) return null;
  // What is typed into a drawing under way goes to that drawing at once, as in a project with no server.
  const heldBack = typed !== null && !isDraft;

  const fromId = route.fromDeviceId || '';
  const toId = route.toDeviceId || '';
  const fromExists = devices.some(device => device.id === fromId);
  const toExists = devices.some(device => device.id === toId);
  const validEndpoints = fromExists && toExists && fromId !== toId;
  const pointCount = Array.isArray(route.via) ? route.via.length : 0;
  const slack = typeof route.slackPercent === 'number' && Number.isFinite(route.slackPercent) ? Math.min(100, Math.max(0, route.slackPercent)) : 10;
  const cableType = CABLE_TYPES[route.cableType] ? route.cableType : 'cat6';
  const estimateRoute = { ...route, slackPercent: slack };
  const drawnLength = validEndpoints ? routeLengthMeters(estimateRoute, devices) : null;
  const cableLength = validEndpoints ? routeBillableMeters(estimateRoute, devices) : null;

  function endpointField(label, field, value, otherId) {
    return <label className="route-field">
      <span>{label}</span>
      <select value={value} onChange={event => onChange({ [field]: event.target.value })}>
        <option value="" disabled>Choose a device</option>
        {value && !devices.some(device => device.id === value) && <option value={value} disabled>{labelById(devices, value)} — unavailable</option>}
        {devices.map(device => <option key={device.id} value={device.id} disabled={device.id === otherId}>
          {deviceLabel(device)}{device.name ? ` — ${device.name}` : ''}
        </option>)}
      </select>
    </label>;
  }

  const deviceText = id => {
    const device = devices.find(item => item.id === id);
    return device ? deviceLabel(device) + (device.name ? ` — ${device.name}` : '') : id && `${labelById(devices, id)} — unavailable`;
  };

  return <>
    <div className="inspector-header route-inspector-header">
      <div className="eyebrow">CABLE ROUTE</div>
      <div className="title-row"><h1 tabIndex={-1} className="ui-focus-target">{isDraft ? 'Trace a cable route' : route.name?.trim() || 'Cable route'}</h1>
        {item ? saveState && <SaveMark state={saveState}/> : mayEdit && <span className="route-status">{isDraft ? 'Draft' : savedText}</span>}
      </div>
      <p>{isDraft ? 'Connect equipment on this floor' : CABLE_TYPES[cableType].label}</p>
      {reasons.map(reason => <p key={reason} className="save-reason">{reason}</p>)}
      <TheirLine/>
    </div>
    <div className={'inspector-body route-inspector-body' + (mayEdit ? '' : ' ui-focus-ring')} {...(mayEdit ? null : READING_BODY)}>
      {isDraft && <div className="route-guide"><Path size={20} aria-hidden="true"/><p>Choose two devices, then click the map to trace the cable path.</p></div>}

      {mayEdit ? <>
      <label className="route-field">
        <span>Route name</span>
        {heldBack ? <SavedText key={route.id} of={item} name="Route name" value={route.name || ''} maxLength={100} placeholder="e.g. Lobby camera to network cabinet" onCommit={name => onChange({ name })}/>
          : <input value={route.name || ''} maxLength={100} placeholder="e.g. Lobby camera to network cabinet" onChange={event => onChange({ name: event.target.value })}/>}
      </label>

      <div className="route-endpoints">
        {endpointField('From device', 'fromDeviceId', fromId, toId)}
        {endpointField('To device', 'toDeviceId', toId, fromId)}
      </div>
      {devices.length < 2 && <p className="route-field-message">Place at least two devices on this floor to create a route.</p>}
      {devices.length >= 2 && fromId && toId && !validEndpoints && <p className="route-field-message">Choose two different devices on this floor.</p>}

      <label className="route-field">
        <span>Cable type</span>
        <select value={cableType} onChange={event => onChange({ cableType: event.target.value })}>
          {Object.entries(CABLE_TYPES).map(([key, type]) => <option key={key} value={key}>{type.label}</option>)}
        </select>
      </label>
      {heldBack ? <SavedSlackField key={route.id} of={item} value={slack} onChange={value => onChange({ slackPercent: value })}/>
        : <SlackField value={slack} onChange={value => onChange({ slackPercent: value })}/>}
      </> : <ItemValues items={[['From device', deviceText(fromId)], ['To device', deviceText(toId)], ['Slack allowance', `${slack}%`]]}/>}

      <div className="route-length-card" aria-live="polite" aria-atomic="true">
        <div className="route-length-heading"><Path size={18} aria-hidden="true"/><span>Length estimate</span></div>
        <div className="route-length-row"><span>Drawn route</span><strong>{drawnLength === null ? '—' : formatLength(drawnLength)}</strong></div>
        <div className="route-length-row route-length-total"><span>With {slack}% slack</span><strong>{cableLength === null ? '—' : formatLength(cableLength)}</strong></div>
      </div>

      <div className="route-path-summary">
        <div><strong>{pointCount} {pointCount === 1 ? 'waypoint' : 'waypoints'}</strong><span>{pointCount ? 'Between the two devices' : 'Direct device-to-device connection'}</span></div>
        {isDraft && <button type="button" className="route-undo" onClick={onUndoPoint} disabled={!pointCount} title="Undo last waypoint" aria-label="Undo last waypoint"><ArrowCounterClockwise size={18}/></button>}
      </div>

      {isDraft ? <div className="route-actions">
        <button type="button" className="button primary full-width" onClick={onSave} disabled={!validEndpoints}><Check size={17}/>Save route</button>
        <button type="button" className="button secondary full-width" onClick={onCancel}>Cancel</button>
      </div> : mayEdit && <div className="route-actions">
        <button type="button" className="button secondary full-width" onClick={onEditPath}><PencilSimple size={17}/>Edit path</button>
        <button type="button" className="button danger full-width" onClick={onRemove}><Trash size={17}/>Remove route</button>
      </div>}

      <p className="route-estimate-note"><Info size={16} aria-hidden="true"/><span>Lengths are plan-view estimates. Allow separately for vertical runs and installation conditions.</span></p>
    </div>
  </>;
}
