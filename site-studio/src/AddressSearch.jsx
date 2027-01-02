import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { MagnifyingGlass, ArrowRight, X, MapPin, Crosshair, UploadSimple, SpinnerGap } from '@phosphor-icons/react';
import { QUERY_LIMIT } from './geocoding.js';
import { SEARCH_TEXT, createPropertySearch } from './propertySearch.js';
import { Message } from './ui/Message.jsx';
import './property-search.css';

// The search at the top of the map (version 6 story 2.7, part 2); its life is propertySearch.js. `isCovered` while the
// page is covered for another account, which forgets the search (E07-REQ-42).
export default function AddressSearch({onLocation, onPlacePlan, onImportPlan, planLocked, disablePlanActions=false, mayEdit=true, canMovePlan=true, isCovered=false}) {
  const moveTo=useRef(onLocation);
  moveTo.current=onLocation;
  const [search]=useState(()=>createPropertySearch({go:place=>moveTo.current(place)}));
  const {phase,text,reason,results,place,said,turn}=useSyncExternalStore(search.subscribe,search.view);
  useLayoutEffect(()=>{
    if(isCovered)return undefined;
    search.send({type:'back'});
    return()=>search.send({type:'gone'});
  },[search,isCovered]);
  const [isFocused,setFocused]=useState(false);
  const input=useRef(null),card=useRef(null),lineId=useId();
  // How the last press was made. A finger is not given the field back, which would raise a phone's keyboard over the map.
  const hand=useRef('key');
  const isByFinger=()=>hand.current==='touch'||hand.current==='pen';
  const toField=()=>{if(!isByFinger())input.current?.focus();};
  const submit=event=>{event.preventDefault();toField();search.send({type:'press'});};
  const choose=id=>{
    flushSync(()=>search.send({type:'choose',id}));
    // The button pressed is gone: Escape has to be heard here still.
    if(isByFinger())card.current?.focus({preventScroll:true});else input.current?.focus();
  };
  const close=()=>{toField();search.send({type:'close'});};
  // Escape closes what is open here and leaves everything else as it is: the window's handler does not hear of it
  // (E07-REQ-36).
  const keys=event=>{
    hand.current='key';
    if(event.key!=='Escape')return;
    event.stopPropagation();
    input.current?.focus();
    if(phase!=='idle'||reason)search.send({type:'close'});
  };
  const busy=phase==='asking';
  return <div className="search-wrap address-search" onKeyDown={keys} onPointerDown={event=>{hand.current=event.pointerType;}}>
    <form className="coordinate-search" onSubmit={submit} role="search" aria-label="Property search">
      <MagnifyingGlass size={18} className="search-glass"/>
      {/* No spelling service is given the text either: it is sent on a press alone. */}
      <input ref={input} className="ui-field-control" aria-label="Search address or coordinates" aria-describedby={lineId} placeholder="Search address or coordinates" value={text} maxLength={QUERY_LIMIT} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search"
        onChange={event=>search.send({type:'text',text:event.target.value})} onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
        onKeyDown={event=>{if(event.key==='Enter'&&(event.nativeEvent.isComposing||event.keyCode===229))event.preventDefault();}}/>
      {text&&<button type="button" className="ui-button ui-button-quiet search-button" aria-label="Clear address search" onClick={()=>{search.send({type:'text',text:''});input.current?.focus();}}><X size={16}/></button>}
      <button type="submit" className="ui-button ui-button-primary search-button" aria-label="Search property" aria-disabled={busy}>{busy?<SpinnerGap className="search-spinner" size={18}/>:<ArrowRight size={18}/>}</button>
    </form>
    <p id={lineId} className="search-disclosure" hidden={!isFocused&&!text}>{SEARCH_TEXT.disclosure}</p>
    {/* Always there, so that each outcome is told once; the alert below tells its own. */}
    <div className="sr-only search-said" role="status">{said&&<span key={turn}>{said}</span>}</div>
    {busy&&<div className="search-status search-panel ui-panel" aria-hidden="true">{SEARCH_TEXT.searching}</div>}
    <Message className="search-panel search-error" empty={!reason}>{reason&&<span key={turn}>{SEARCH_TEXT[reason]}</span>}</Message>
    {phase==='found'&&<div className="address-results search-panel ui-panel">
      <div className="results-heading"><span>{results.length?SEARCH_TEXT.choose:SEARCH_TEXT.none}</span><button type="button" className="ui-button ui-button-quiet search-button" aria-label="Dismiss search results" onClick={close}><X size={16}/></button></div>
      {results.length?<ul aria-label="Address search results">{results.map(each=><li key={each.id}><button type="button" className="ui-button ui-button-quiet search-result" onClick={()=>choose(each.id)}><MapPin size={18}/><span><strong>{each.label}</strong><small>{each.detail}</small></span><ArrowRight size={16}/></button></li>)}</ul>:<p className="search-empty">{SEARCH_TEXT.suggest}</p>}
      <SearchCredit/>
    </div>}
    {phase==='placed'&&<div ref={card} tabIndex={-1} className="property-found search-panel ui-panel ui-focus-target">
      <div className="results-heading"><span><MapPin size={14}/>{SEARCH_TEXT.located}</span><button type="button" className="ui-button ui-button-quiet search-button" aria-label="Dismiss located property" onClick={close}><X size={16}/></button></div>
      <strong>{place.label}</strong><p>{place.detail}</p>
      {mayEdit&&<><div className="property-actions" hidden={disablePlanActions}>{canMovePlan&&<button type="button" className="ui-button ui-button-primary" disabled={planLocked} title={planLocked?'Unlock plan alignment first':'Move the current plan to this property'} onClick={()=>{close();onPlacePlan(place)}}><Crosshair size={16}/>Bring plan here</button>}<button type="button" className="ui-button ui-button-secondary" onClick={()=>{close();onImportPlan()}}><UploadSimple size={16}/>Import plan</button></div>
      <small>{disablePlanActions?'Map moved. Continue selecting your alignment points.':planLocked&&canMovePlan?'Unlock alignment to move the current plan.':'Search moves the map. Your design stays in place until you move it.'}</small></>}
      {place.id!=='coordinates'&&<SearchCredit/>}
    </div>}
  </div>
}

/** Who the places come from (E07-REQ-44). */
function SearchCredit(){
  return <div className="search-credit">Search: <a className="ui-focus-ring" href="https://photon.komoot.io" target="_blank" rel="noreferrer">Photon</a> · <a className="ui-focus-ring" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></div>
}
