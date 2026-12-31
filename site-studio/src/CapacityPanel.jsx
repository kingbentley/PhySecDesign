import React, { useEffect, useMemo, useState } from 'react';
import { CellSignalFull, Crosshair, HardDrives, Info, Network, VideoCamera, WarningCircle, Lightning } from '@phosphor-icons/react';
import { buildCapacityPlan, CAPACITY_LIMITS, normalizeDeviceCapacity } from './capacity.js';
import { deviceLabel, labelById } from './deviceLabel.js';
import ItemValues from './ItemValues.jsx';
import SaveMark from './sync/SaveMark.jsx';
import TheirLine from './sync/TheirLine.jsx';
import { useTypedValue } from './sync/typedValues.js';
import './capacity.css';

const formatNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const number = value => formatNumber.format(value);
const storage = value => value > 0 && value < 1 ? number(value * 1000) + ' GB' : number(value) + ' TB';
const count = (value, noun) => value + ' ' + noun + (value === 1 ? '' : 's');

// A value somebody entered is shown as entered; only what is worked out from it is rounded.
const entered = (value, unit) => value + (unit === '%' ? '' : ' ') + unit;

/** The number of a field's text within its limits, or undefined for one that is not. */
function numberIn(text, minimum, max, whole) {
  const next = Number(text);
  return !text.trim() || !Number.isFinite(next) || next < minimum || next > max || (whole && !Number.isInteger(next)) ? undefined : next;
}

function CapacityLook({ error, unit, whole, minimum, max, ...input }) {
  return <span className="capacity-field">
    <span className={'capacity-input' + (error ? ' capacity-invalid' : '')}>
      <input type="number" aria-invalid={error} min={minimum} max={max} step={whole ? 1 : 'any'} {...input}/>
      {unit && <span>{unit}</span>}
    </span>
    {error && <span className="capacity-field-error" role="status">Enter {whole ? 'a whole number ' : ''}from {minimum} to {max}.</span>}
  </span>;
}

/**
 * The same of a saved device of a shared project (story 2.2): passed on once it is committed (sync/typedValues.js). A
 * value below `keeps` would lower another value with it, and waits until the field is left.
 */
function SavedCapacityInput({ of, name, value, onCommit, setting, whole = false, maximum, unit, keeps }) {
  const [error, setError] = useState(false);
  const [minimum, usualMaximum] = CAPACITY_LIMITS[setting];
  const max = maximum ?? usualMaximum;
  useEffect(() => setError(false), [value, max]);
  const read = typed => numberIn(typed, minimum, max, whole);
  const { text, onChange, onBlur } = useTypedValue({
    of, name, value, onCommit, read,
    timed: typed => { const next = read(typed); return next !== undefined && next < keeps ? undefined : next; },
    leave: typed => { const next = read(typed); if (next === undefined) setError(true); return next; },
  });
  return <CapacityLook error={error} unit={unit} whole={whole} minimum={minimum} max={max} aria-label={name}
    value={text} onChange={event => { setError(false); onChange(event); }} onBlur={onBlur}
    onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}/>;
}

/** A field of a device: with `of`, the item of a shared project, one that is saved. */
const CapacityInput = ({ of, keeps, ...props }) => (of ? <SavedCapacityInput of={of} keeps={keeps} {...props}/> : <BrowserCapacityInput {...props}/>);

function BrowserCapacityInput({ name, value, onCommit, setting, whole = false, maximum, unit }) {
  const [draft, setDraft] = useState(String(value));
  const [error, setError] = useState(false);
  const [minimum, usualMaximum] = CAPACITY_LIMITS[setting];
  const max = maximum ?? usualMaximum;
  useEffect(() => { setDraft(String(value)); setError(false); }, [value, max]);

  function commit() {
    const next = numberIn(draft, minimum, max, whole);
    if (next === undefined) {
      setDraft(String(value));
      setError(true);
      return;
    }
    setError(false);
    setDraft(String(next));
    if (next !== value) onCommit(next);
  }

  return <CapacityLook error={error} unit={unit} whole={whole} minimum={minimum} max={max} aria-label={name}
    value={draft} onChange={event => { setDraft(event.target.value); setError(false); }} onBlur={commit}
    onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}/>;
}

/** A value in a table: a field, or its text for a person who may not change it (story 2.1). */
function CapacityValue({ mayEdit, ...props }) {
  return mayEdit ? <CapacityInput {...props}/> : <span className="capacity-nowrap">{entered(props.value, props.unit)}</span>;
}

function LabeledInput({ label, ...props }) {
  return <label className="capacity-label"><span>{label}</span><CapacityInput {...props}/></label>;
}

function SwitchBudgetFields({ device, capacity, mayEdit, onChange, of }) {
  const id = deviceLabel(device);
  if (!mayEdit) return <ItemValues items={[
    ['Copper ports', capacity.copperPorts], ['PoE ports', capacity.poePorts],
    ['Total PoE budget', entered(capacity.poeBudgetWatts, 'W')], ['Max PoE per port', entered(capacity.poePerPortWatts, 'W')],
  ]}/>;
  return <div className="capacity-device-fields">
    <LabeledInput label="Copper ports" name={id + ' copper ports'} value={capacity.copperPorts} setting="copperPorts" whole of={of} keeps={capacity.poePorts}
      onCommit={value => onChange({ copperPorts: value, poePorts: Math.min(value, capacity.poePorts) })}/>
    <LabeledInput label="PoE ports" name={id + ' PoE ports'} value={capacity.poePorts} setting="poePorts" whole maximum={capacity.copperPorts} of={of}
      onCommit={value => onChange({ poePorts: value })}/>
    <LabeledInput label="Total PoE budget" name={id + ' total PoE budget'} value={capacity.poeBudgetWatts} setting="poeBudgetWatts" unit="W" of={of}
      onCommit={value => onChange({ poeBudgetWatts: value })}/>
    <LabeledInput label="Max PoE per port" name={id + ' max PoE per port'} value={capacity.poePerPortWatts} setting="poePerPortWatts" unit="W" of={of}
      onCommit={value => onChange({ poePerPortWatts: value })}/>
  </div>;
}

/** `item` is the device as the project's store knows it, `{ item, id, floorId }`, and left out where there is no store. */
export function CapacityDeviceSettings({ device, item, mayEdit = true, onChange }) {
  const capacity = normalizeDeviceCapacity(device);
  const camera = device.type === 'camera';
  const isSwitch = device.type === 'switch';
  return <details className="capacity-device-settings">
    <summary><Network size={16}/>{camera ? 'Recording & PoE' : isSwitch ? 'Switch capacity' : 'Network & PoE'}</summary>
    {isSwitch ? <SwitchBudgetFields device={device} capacity={capacity} mayEdit={mayEdit} onChange={onChange} of={item}/> : !mayEdit ? <ItemValues items={[
      ...(camera ? [] : [['Requires a switch port', capacity.networked ? 'Yes' : 'No']]),
      ...(camera && capacity.networked ? [['Stream bitrate', entered(capacity.bitrateMbps, 'Mbps')], ['Recording time', entered(capacity.recordingPercent, '%')]] : []),
      ...(capacity.networked ? [['PoE allocation', entered(capacity.poeWatts, 'W')]] : []),
    ]}/> : <>
      {!camera && <label className="capacity-checkbox">
        <input type="checkbox" checked={capacity.networked} onChange={event => onChange({ networked: event.target.checked })}/>
        Requires a switch port
      </label>}
      {capacity.networked && <div className="capacity-device-fields">
        {camera && <>
          <LabeledInput label="Stream bitrate" name={deviceLabel(device) + ' stream bitrate'} value={capacity.bitrateMbps} setting="bitrateMbps"
            unit="Mbps" of={item} onCommit={value => onChange({ bitrateMbps: value })}/>
          <LabeledInput label="Recording time" name={deviceLabel(device) + ' recording time'} value={capacity.recordingPercent} setting="recordingPercent"
            unit="%" of={item} onCommit={value => onChange({ recordingPercent: value })}/>
        </>}
        <LabeledInput label="PoE allocation" name={deviceLabel(device) + ' PoE allocation'} value={capacity.poeWatts} setting="poeWatts"
          unit="W" of={item} onCommit={value => onChange({ poeWatts: value })}/>
      </div>}
    </>}
    {mayEdit && <p>{isSwitch ? 'Use the switch’s usable copper ports and rated PoE limits.' :
      capacity.networked ? 'Use the switch-side PoE allocation. Enter 0 W for a locally powered device.' :
      'Enable this for an IP device that connects directly to a switch.'}</p>}
  </details>;
}

function Metric({ icon: Icon, title, value, detail }) {
  return <div className="capacity-metric">
    <div><Icon size={17}/><span>{title}</span></div>
    <strong>{value}</strong>
    <small>{detail}</small>
  </div>;
}

/** How an item of a shared project stands, with why when its edit is not saved; `saved` is `{ saveState, reasons }`. */
function Standing({ saveState, reasons = [] }) {
  return <>
    {saveState && <small><SaveMark state={saveState}/></small>}
    {reasons.map(reason => <p key={reason} className="save-reason">{reason}</p>)}
  </>;
}

function DeviceCell({ row, savedAs }) {
  return <div className="capacity-device-name">
    <strong>{deviceLabel(row.device)} · {row.device.name}</strong>
    <small>{row.floorLabel}</small>
    <Standing {...savedAs({ item: 'device', id: row.device.id, floorId: row.floorId })}/>
    <TheirLine of={{ item: 'device', id: row.device.id }}/>
  </div>;
}

function Locate({ row, onLocate }) {
  return <button className="text-button capacity-locate" type="button" onClick={() => onLocate(row.floorId, row.device.id)}>
    <Crosshair size={15}/>Locate
  </button>;
}

function RecordingTable({ plan, mayEdit, savedAs, itemOf, onChangeDevice, onLocate }) {
  return <>
    <p className="capacity-section-note">{mayEdit && 'Enter the configured average bitrate for each camera stream. '}Recording time reduces storage; the bandwidth figure assumes every listed stream is active.</p>
    {!plan.cameras.length ? <p className="capacity-empty">{mayEdit ? 'Place cameras to estimate recording requirements.' : 'No cameras yet.'}</p> :
      <div className="capacity-table-wrap"><table className="capacity-table">
        <thead><tr><th scope="col">Camera</th><th scope="col">Bitrate</th><th scope="col">Recorded time</th><th scope="col">Storage</th><th scope="col">PoE allocation</th><th scope="col">Switch</th><th scope="col"><span className="sr-only">Map</span></th></tr></thead>
        <tbody>{plan.cameras.map(row => {
          const id = deviceLabel(row.device);
          const update = partial => onChangeDevice(row.floorId, row.device.id, partial);
          return <tr key={row.device.id}>
            <td><DeviceCell row={row} savedAs={savedAs}/></td>
            <td><CapacityValue mayEdit={mayEdit} name={id + ' stream bitrate'} value={row.capacity.bitrateMbps} setting="bitrateMbps" unit="Mbps" of={itemOf(row)}
              onCommit={value => update({ bitrateMbps: value })}/></td>
            <td><CapacityValue mayEdit={mayEdit} name={id + ' recording time'} value={row.capacity.recordingPercent} setting="recordingPercent" unit="%" of={itemOf(row)}
              onCommit={value => update({ recordingPercent: value })}/></td>
            <td className="capacity-nowrap">{storage(row.storageTB)}</td>
            <td><CapacityValue mayEdit={mayEdit} name={id + ' PoE allocation'} value={row.watts} setting="poeWatts" unit="W" of={itemOf(row)}
              onCommit={value => update({ poeWatts: value })}/></td>
            <td className="capacity-nowrap">{row.switchId ? labelById(plan.switches.map(item => item.device), row.switchId) : <span className="capacity-attention">Unassigned</span>}</td>
            <td><Locate row={row} onLocate={onLocate}/></td>
          </tr>;
        })}</tbody>
      </table></div>}
  </>;
}

function SwitchTable({ plan, mayEdit, savedAs, itemOf, onChangeDevice, onLocate }) {
  return <>
    <p className="capacity-section-note">A direct same-floor Cat6 route assigns a network endpoint to a switch. Each drawn Cat6 link between switches uses one copper port at each end.{mayEdit && ' Set the available budget for each switch.'}</p>
    {!plan.switches.length && <p className="capacity-empty">{mayEdit ? 'Place switches and connect your endpoints to compare demand with available ports and power.' : 'No switches yet.'}</p>}
    <div className="capacity-switches">{plan.switches.map(row => <article className="capacity-switch" key={row.device.id}>
      <header>
        <DeviceCell row={row} savedAs={savedAs}/>
        <span className={'capacity-status' + (row.limits.length ? ' over' : '')}>{row.limits.length ? 'Over limit' : 'Assigned load within limits'}</span>
        <Locate row={row} onLocate={onLocate}/>
      </header>
      <dl className="capacity-switch-load">
        <div><dt>Copper ports used</dt><dd>{row.usedPorts} / {row.capacity.copperPorts}</dd></div>
        <div><dt>PoE ports used</dt><dd>{row.poweredPorts} / {row.capacity.poePorts}</dd></div>
        <div><dt>PoE allocated</dt><dd>{number(row.poeWatts)} / {number(row.capacity.poeBudgetWatts)} W</dd></div>
      </dl>
      <SwitchBudgetFields device={row.device} capacity={row.capacity} mayEdit={mayEdit} of={itemOf(row)}
        onChange={partial => onChangeDevice(row.floorId, row.device.id, partial)}/>
      <p className="capacity-section-note">{count(row.endpoints.length, 'endpoint')} · {count(row.uplinks, 'copper uplink port')}
        {row.endpoints.length > 0 && <> · {row.endpoints.map(endpoint => deviceLabel(endpoint.device)).join(', ')}</>}</p>
      {row.limits.length > 0 && <p className="capacity-switch-warning"><WarningCircle size={17}/>
        <span>Exceeded: {row.limits.join(', ')}{row.highPowerIds.length > 0 && <> · High-power endpoints: {row.highPowerIds.map(id => labelById(row.endpoints.map(item => item.device), id)).join(', ')}</>}</span>
      </p>}
    </article>)}</div>
  </>;
}

function UnassignedTable({ plan, mayEdit, savedAs, itemOf, onChangeDevice, onLocate }) {
  return <>
    <p className="capacity-section-note">{count(plan.unassigned.length, 'endpoint')} and {number(plan.unassignedPoEWatts)} W need a switch assignment. Their demand is included in the project totals.</p>
    {!plan.unassigned.length ? <p className="capacity-empty">All network endpoints have an unambiguous switch assignment.</p> :
      <div className="capacity-table-wrap"><table className="capacity-table">
        <thead><tr><th scope="col">Endpoint</th><th scope="col">Assignment issue</th><th scope="col">PoE allocation</th><th scope="col"><span className="sr-only">Map</span></th></tr></thead>
        <tbody>{plan.unassigned.map(row => <tr key={row.device.id}>
          <td><DeviceCell row={row} savedAs={savedAs}/></td>
          <td>{row.reason}</td>
          <td><CapacityValue mayEdit={mayEdit} name={deviceLabel(row.device) + ' PoE allocation'} value={row.watts} setting="poeWatts" unit="W" of={itemOf(row)}
            onCommit={value => onChangeDevice(row.floorId, row.device.id, { poeWatts: value })}/></td>
          <td><Locate row={row} onLocate={onLocate}/></td>
        </tr>)}</tbody>
      </table></div>}
  </>;
}

/**
 * `saved` says that the project's store keeps each device and the retention, so that a typed value is held until it is
 * committed; `savedAs(item)` then answers how an item stands, and `retentionState` the retention's own.
 */
export default function CapacityPanel({ project, mayEdit = true, saved = false, savedAs = () => ({}), retentionState = null, onRetentionChange, onChangeDevice, onLocate }) {
  const itemOf = row => (saved ? { item: 'device', id: row.device.id, floorId: row.floorId } : undefined);
  const settingsItem = saved ? { item: 'capacity', id: project.id, floorId: null } : undefined;
  const plan = useMemo(() => buildCapacityPlan(project), [project]);
  const [view, setView] = useState('recording');
  const overLimit = plan.switches.filter(row => row.limits.length).length;
  return <section className="capacity-panel" aria-label="Capacity estimates">
    <div className="capacity-summary">
      <Metric icon={HardDrives} title="Recording storage" value={storage(plan.storageTB)} detail={plan.retentionDays + ' days · footage only'}/>
      <Metric icon={CellSignalFull} title="Camera bandwidth" value={number(plan.bandwidthMbps) + ' Mbps'} detail={count(plan.cameras.length, 'simultaneous stream')}/>
      <Metric icon={Network} title="Copper ports needed" value={plan.switchPorts} detail={count(plan.endpointPorts, 'endpoint') + ' · ' + count(plan.uplinkPorts, 'uplink port')}/>
      <Metric icon={Lightning} title="PoE required" value={number(plan.poeWatts) + ' W'} detail={count(plan.poweredPorts, 'powered endpoint')}/>
    </div>
    <div className="capacity-controls">
      <div>
        {mayEdit ? <LabeledInput label="Retention days" name="Retention days" value={plan.retentionDays} setting="retentionDays" whole unit="days"
          of={settingsItem} onCommit={onRetentionChange}/> : <ItemValues items={[['Retention', count(plan.retentionDays, 'day')]]}/>}
        {saved && <><Standing {...savedAs(settingsItem)} saveState={retentionState}/><TheirLine of={settingsItem}/></>}
      </div>
      <div className="capacity-tabs" role="group" aria-label="Capacity details">
        <button type="button" aria-pressed={view === 'recording'} onClick={() => setView('recording')}><VideoCamera size={16}/>Recording</button>
        <button type="button" aria-pressed={view === 'switches'} onClick={() => setView('switches')}><Network size={16}/>Switches{overLimit > 0 && <span className="capacity-tab-alert">{overLimit} over</span>}</button>
        <button type="button" aria-pressed={view === 'unassigned'} onClick={() => setView('unassigned')}>Unassigned ({plan.unassigned.length})</button>
      </div>
    </div>
    {view === 'recording' && <RecordingTable plan={plan} mayEdit={mayEdit} savedAs={savedAs} itemOf={itemOf} onChangeDevice={onChangeDevice} onLocate={onLocate}/>}
    {view === 'switches' && <SwitchTable plan={plan} mayEdit={mayEdit} savedAs={savedAs} itemOf={itemOf} onChangeDevice={onChangeDevice} onLocate={onLocate}/>}
    {view === 'unassigned' && <UnassignedTable plan={plan} mayEdit={mayEdit} savedAs={savedAs} itemOf={itemOf} onChangeDevice={onChangeDevice} onLocate={onLocate}/>}
    <div className="capacity-assumptions"><Info size={17}/><p>Cameras and IP intercoms start as network endpoints. {mayEdit && 'Enable others under Network & PoE in device properties. '}Storage uses decimal units. Allow separately for RAID, recorder overhead, peak traffic and undrawn uplinks.</p></div>
  </section>;
}
