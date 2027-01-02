import { useRef } from 'react';
import { Buildings, CaretDown, Check, MapPin, MapTrifold, Stack, WarningCircle, X } from '@phosphor-icons/react';
import { MAP_TEXT, listEntry } from './mapChoice.js';
import './map-sources.css';

// The list of maps at the top right of the map, and the line above the map about Google Maps (version 6 story 2.7,
// part 1). `view` is what mapChoice.js's `view()` answers; the key is not in it. `children` is the street and satellite
// switch, under the button.
export default function MapSources({ view, label, mapStyle, isOpen, onToggle, onClose, onOwn, onGoogle, children }) {
  const opener = useRef(null);
  const isGoogle = view.shown === 'google';
  const entry = isOpen ? listEntry(view.list, view.shown) : { isOffered: false, line: null, said: '' };
  // The choice takes its own button away: the focus goes back to what opened the list.
  const choose = (press) => () => { press(); opener.current?.focus(); };
  // Escape closes the list and leaves everything else as it is: the window's handler does not hear of it. So that the
  // key comes here, the button that opens the list takes the focus also where a press by mouse gives it none (Safari).
  const escape = (event) => {
    if (event.key !== 'Escape' || !isOpen) return;
    event.stopPropagation();
    onClose();
    opener.current?.focus();
  };
  const choice = (isChosen, press, Icon, name, about) => (
    <button type="button" className="ui-button ui-button-quiet source-choice" aria-current={isChosen ? 'true' : undefined} onClick={choose(press)}>
      <Icon size={21}/><span><strong>{name}</strong><small>{about}</small></span>{isChosen && <Check size={18}/>}
    </button>
  );
  return (
    <div className="source-wrap" onKeyDown={escape}>
      <button ref={opener} type="button" className={'ui-button ui-button-quiet map-source' + (isOpen ? ' open' : '')} onClick={() => { opener.current.focus(); onToggle(); }} aria-expanded={isOpen} aria-label={`${label}, choose map provider`}>
        <Stack size={19}/><span>{label}</span><CaretDown size={14}/>
      </button>
      {isOpen && (
        <div className="source-menu ui-panel">
          <span className="eyebrow">BASEMAP</span>
          {choice(!isGoogle && mapStyle === 'street', () => onOwn('street'), MapTrifold, 'OpenStreetMap', 'Street map · no key needed')}
          {choice(!isGoogle && mapStyle === 'satellite', () => onOwn('satellite'), Buildings, 'USGS Imagery', 'Satellite / aerial · U.S. coverage')}
          {entry.isOffered && choice(isGoogle, onGoogle, MapPin, MAP_TEXT.name, MAP_TEXT.kinds)}
          {entry.line && <p className="source-line">{entry.line}</p>}
        </div>
      )}
      {/* On the page while empty, so that what comes into it is announced, once (E07-REQ-17). */}
      <span className="sr-only source-said" aria-live="polite">{entry.said}</span>
      {children}
    </div>
  );
}

/** "Opening Google Maps…", or why it is not shown. The region is on the page while it is empty, to be announced. */
export function GoogleLine({ line, onDismiss }) {
  return (
    <div className="map-google-line" aria-live="polite">
      {line === 'opening' && <div className="map-line ui-notice">{MAP_TEXT.opening}</div>}
      {(line === 'failed' || line === 'refused') && (
        <div className="ui-warning map-error">
          <WarningCircle size={18}/><span>{MAP_TEXT[line]}</span>
          <button type="button" className="ui-button map-line-dismiss" aria-label="Dismiss Google Maps message" onClick={onDismiss}><X size={16}/></button>
        </div>
      )}
    </div>
  );
}
