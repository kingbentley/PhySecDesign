import React, { createContext, useContext, useCallback, useId, useReducer, useState, useSyncExternalStore, useRef, useEffect, useLayoutEffect, useMemo, lazy, Suspense } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Cube, CaretDown, CaretRight, Buildings, TreeStructure, Stack, Eye, EyeSlash, LockKey, LockKeyOpen, FileImage, UploadSimple, DownloadSimple, VideoCamera, CreditCard, Lightbulb, Cursor, Ruler, MagnifyingGlass, Crosshair, Plus, Minus, ArrowUp, ArrowDown, ArrowLeft, ArrowRight, X, Check, CheckCircle, WarningCircle, Trash, MapPin, ArrowSquareOut, ShieldCheck, ArrowsOut, NavigationArrow, DotsThree, Info, GearSix, Door, BellRinging, Phone, Network, HardDrives, Path, Package, PlusCircle, Wall, Polygon, NotePencil, ArrowUUpLeft, ArrowUUpRight } from '@phosphor-icons/react';
import { BrandMark } from './BrandMark.jsx';
import { AccountMenu, PendingNotice } from './AccountMenu.jsx';
import { Message } from './ui/Message.jsx';
import MapCanvas from './MapCanvas.jsx';
import AddressSearch from './AddressSearch.jsx';
import MapSources, { GoogleLine, PictureLine } from './MapSources.jsx';
import { createMapPictures } from './mapPictures.js';
import { MAP_TEXT, createMapChoice } from './mapChoice.js';
import { askGoogleKey } from './mapsKeyClient.js';
import AlignmentGuide from './AlignmentGuide.jsx';
import { computeTwoPointAlignment } from './alignment.js';
import { createBlankPlan, hasPlacement, withoutMissingDrawings, makeId, normalizeArea, normalizeProject, randomUuid, exportPortableProject, normalizeSecurityZone, normalizeSurveyNote, MAX_FLOOR_ZONES, createProjectRevision, MAX_PROJECT_FILE_BYTES } from './projectModel.js';
import { deviceLabel, nextDeviceLabel } from './deviceLabel.js';
import SavedText from './sync/SavedText.jsx';
import { useProjectHistory, useProjectStore } from './projectStorage.js';
import { WHY, whyStep } from './projects/whyEnded.js';
import { OBSTRUCTIONS_PER_FLOOR, PLAN_TEXT_MAX, ROUTE_WAYPOINTS_MAX } from '../shared/itemLimits.ts';
import { SHARED_PROJECT_MESSAGES, barrierEdit, editedBarrier, editedFields, keptLabels, nameRemoved, nameSaved, sharedProjectModel, withAdded, withLoaded, withoutCounts, keptUpToDateLine } from './projects/sharedProject.js';
import { floorsNotLoaded, isLoaded, wholeProject } from './floorLoaded.js';
import { goneFloor, isFormOpenOn, liveProject, rowsOn, withoutPlaces } from './deletedPlaces.js';
import { countOn, floorAgain } from './floorAgain.js';
import DeletedPanel from './DeletedPanel.jsx';
import { restoredDesign } from './restoredDesign.js';
import { floorAfter, focusAfter, isLastOne, isUnfinished, refusalLines } from './placeDeletion.js';
import EveryFloor from './EveryFloor.jsx';
import { isTakenUp } from './floorTakenUp.js';
import SaveMark, { saveStateText } from './sync/SaveMark.jsx';
import SaveStatus from './sync/SaveStatus.jsx';
import AccessList from './sync/AccessList.jsx';
import { AccessListHost } from './sync/accessListHost.js';
import KeptNotices from './account/KeptNotices.jsx';
import { decidePutBack, putBackKept, putBackPage } from './account/putBack.js';
import { unsavedText } from './sync/unsavedText.js';
import { ITEM_KINDS, isOnlyOne, itemOf, takeLabels, withNumbers, withoutDevice, withPlaced, withPutBack, withTakenIn } from './sync/itemKinds.js';
import { CONFLICT, SAVED, itemKey, notSaved, projectState, standingReasons } from './sync/saveState.js';
import { Comparing } from './sync/CompareButton.jsx';
import ComparePanel from './sync/ComparePanel.jsx';
import { NOTHING_LOST, editsToKeep, wouldBeLost } from './sync/unsavedWork.js';
import { createConnection, onBack, watchUnanswered } from './sync/connection.js';
import { createWait, waitAfter } from './sync/waits.js';
import { loadPage } from './pageCode.js';
import { listed, newsText, placeOf } from './sync/unsavedList.js';
import { statusPlace } from './modalLayer.js';
import { colleagueLines, named, who } from './sync/colleagueLines.js';
import TheirLine, { TheirText } from './sync/TheirLine.jsx';
import { dateTimeText } from './dateTimeText.js';
import { TypedValues, createTypedValues, useTypedValue } from './sync/typedValues.js';
import { scopeText } from './projects/projectsClient.js';
import { sameDesignValue } from './projectHistory.js';
import { importedAgain, isImportedAgain, keptDrawing } from './drawing.js';
import { planName } from '../shared/itemLimits.ts';
import { DEVICE_TYPES, EQUIPMENT_CATALOG, catalogItem } from './catalog.js';
import { buildBOM, bomToCsv } from './materials.js';
import FloorManager from './FloorManager.jsx';
import EquipmentPanel from './EquipmentPanel.jsx';
import MaterialsPanel, { QuantitiesPanel } from './MaterialsPanel.jsx';
import RevisionPanel from './RevisionPanel.jsx';
import { RevisionReviewOwner } from './RevisionReview.jsx';
import RouteInspector from './RouteInspector.jsx';
import BarrierInspector from './BarrierInspector.jsx';
import CameraControls from './CameraControls.jsx';
import { computeCameraCoverage, computeCombinedCoverage } from './coverage.js';
import { defaultCoverageArea } from './coverageArea.js';
import CombinedCoveragePanel from './CombinedCoveragePanel.jsx';
import { CoverageStyleControl, DoriLegend } from './DoriControls.jsx';
import { detectableArea } from './dori.js';
import ZoneInspector, { ZoneCameraSummary, ZoneResult } from './ZoneInspector.jsx';
import { ZONE_TYPES, zoneCoverage } from './securityZones.js';
import ItemValues, { READING_BODY } from './ItemValues.jsx';
import SurveyInspector, { SurveyNoteList, SurveyNoteView } from './SurveyInspector.jsx';
import ReportExportPanel from './ReportExportPanel.jsx';
import CapacityPanel, { CapacityDeviceSettings } from './CapacityPanel.jsx';
import { normalizeDeviceCapacity } from './capacity.js';
import { surveyPhotoSize, surveyPosition, SURVEY_LIMITS, SURVEY_PHOTO_LIMIT_MESSAGE } from './survey.js';
import './floors.css';
import './project-panels.css';
import './routes.css';
import './workflow.css';
import './projects/shared-project.css';
// The PDF window's code is the one part of the workspace loaded when first needed. A failure of it stays in that window
// (version 6 story 2.3): past here it would take the whole page, and with it every unsaved edit.
const importPdfPicker=()=>import('./PdfPagePicker.jsx');
class PdfPickerNotLoaded extends Error {}
// `lazy` keeps a failed load, so another one is made as it fails, whether or not its window is still open.
const lazyPdfPicker=()=>lazy(()=>loadPage(importPdfPicker,'PdfPagePicker').catch(error=>{
  PdfPagePicker=lazyPdfPicker();
  throw new PdfPickerNotLoaded('',{cause:error});
}));
let PdfPagePicker=lazyPdfPicker();
const PDF_PICKER_NOT_LOADED='The PDF importer could not be loaded. Check the connection and try again.';
const PDF_PICKER_FAILED='The PDF importer stopped working. Try again, or close this window and choose the file again.';
class PdfPickerBoundary extends React.Component {
  // The one of this window, kept while it loads: a newer one would be asked for again and again by each render.
  constructor(props){super(props);this.state={failed:'',Picker:PdfPagePicker};this.box=React.createRef()}
  static getDerivedStateFromError(error){return {failed:error instanceof PdfPickerNotLoaded?PDF_PICKER_NOT_LOADED:PDF_PICKER_FAILED}}
  // The button goes with the line: the focus goes to the window's heading first.
  tryAgain(){
    const heading=this.box.current?.closest('dialog')?.querySelector('h2');
    if(heading){heading.tabIndex=-1;heading.classList.add('ui-focus-target');heading.focus()}
    this.setState({failed:'',Picker:PdfPagePicker});
  }
  render(){
    const {failed,Picker}=this.state;
    if(!failed)return this.props.children(Picker);
    return <div ref={this.box} className="pdf-opening"><Message className="pdf-failed">{failed}</Message><button type="button" className="ui-button ui-button-secondary button secondary" onClick={()=>this.tryAgain()}>Try again</button></div>;
  }
}

const INITIAL_PLAN = {url:'/assets/ground-floor.png',name:'Ground floor',filename:'Ground floor.png',lat:41.8898,lng:-87.6366,width:140,height:105,rotation:0,opacity:0.94,visible:true,locked:false};
// What a shared project does not have yet (story 2.1), by the window that says so.
const UNAVAILABLE_TITLES={revisions:'Design revisions',review:'Review the design','open-file':'Open a project file'};
// The windows that are there to change the project: closed when the person may no longer edit it.
const EDITING_WINDOWS=['import','pdf','open-file'];
const IMPORTED_AGAIN='Drawing imported again at its saved place.';
const EMPTY_BARRIERS=[];
const EMPTY_ZONES=[];
const EMPTY_SURVEY_NOTES=[];
// A shared project's control that removes the item whose field is in use: a press of it takes no focus, as leaving the
// field would commit its text, send the item again and take the control away before the release. By keyboard the focus
// moves to it, and the field waits (sync/typedValues.js). The text goes with the item.
const PRESSED_OVER_TYPING={'data-keeps-typed':true,onMouseDown:event=>event.preventDefault()};
const TYPE_ICONS={camera:VideoCamera,reader:CreditCard,light:Lightbulb,door:Door,sensor:BellRinging,intercom:Phone,switch:Network,cabinet:HardDrives};
const TYPE_META=Object.fromEntries(Object.entries(DEVICE_TYPES).map(([type,meta])=>[type,{...meta,Icon:TYPE_ICONS[type]||Cube}]));
// What the aerial map without a key says of itself for as long as it is shown (version 6 story 2.7, E07-REQ-54).
const AERIAL_NOTE='USGS aerial · U.S. coverage · dates & detail vary';
function IconButton({label,children,...props}) {return <button className="icon-button" title={label} aria-label={label} {...props}>{children}</button>}
function NumberField({label,value,onChange,min,max,step=1,unit,digits}) {
  const [draft,setDraft]=useState(String(value));
  useEffect(()=>setDraft(digits!==undefined?Number(value).toFixed(digits):String(value)),[value,digits]);
  function commit(){const n=Number(draft);if(draft.trim()===''||!Number.isFinite(n)){setDraft(String(value));return;}const bounded=Math.min(max??Infinity,Math.max(min??-Infinity,n));if(bounded!==Number(digits!==undefined?Number(value).toFixed(digits):value))onChange(bounded);setDraft(String(bounded));}
  return <label className="number-label"><span>{label}</span><span className="number-wrap"><input type="number" aria-label={label} value={draft} step={step} min={min} max={max} onChange={e=>setDraft(e.target.value)} onBlur={commit} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>{unit&&<span className="unit">{unit}</span>}</span></label>
}
// The same for a shared project's drawing (story 2.2; E01-REQ-02, 62 to 64): a number is passed on once it is committed
// (sync/typedValues.js). One out of range waits, and takes the nearest limit when the field is left, as above.
function SavedNumberField({of,label,value,exact,onChange,min,max,step=1,unit,digits}) {
  const show=number=>digits!==undefined?number.toFixed(digits):String(number);
  const typed=text=>text.trim()!==''&&Number.isFinite(Number(text))?Number(text):undefined;
  const {text,onChange:onType,onBlur}=useTypedValue({of,name:label,value:Number(show(value)),exact:exact??value,show,onCommit:onChange,
    read:draft=>{const n=typed(draft);return n>=min&&n<=max?n:undefined;},
    leave:draft=>{const n=typed(draft);return n===undefined?undefined:Math.min(max,Math.max(min,n));}});
  return <label className="number-label"><span>{label}</span><span className="number-wrap"><input type="number" aria-label={label} value={text} step={step} min={min} max={max} onChange={onType} onBlur={onBlur} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>{unit&&<span className="unit">{unit}</span>}</span></label>
}
/**
 * The opacity slider of a saved drawing: it passes its value on when it is let go (E01-REQ-03), and by keys as a typed
 * value. `onFade(percent)` hears of where it is meanwhile, so that the map shows it, and null once that is passed on.
 */
function SavedOpacitySlider({of,value,exact,onCommit,onFade}) {
  const {text,onChange,onBlur,onKeyDown,onPointerDown,onPointerUp}=useTypedValue({of,name:'Opacity',value,exact,read:Number,onCommit});
  const fade=useRef(onFade);fade.current=onFade;
  useEffect(()=>{fade.current(null);return()=>fade.current(null)},[value]);
  const released=()=>{if(onPointerUp())fade.current(null)};
  return <><label htmlFor="opacity">Opacity<strong>{text}%</strong></label><input id="opacity" type="range" min="0" max="100" value={text} onChange={event=>{fade.current(Number(event.target.value));onChange(event)}} onBlur={event=>{onBlur(event);fade.current(null)}} onKeyDown={event=>{onKeyDown(event);if(event.key==='Enter')fade.current(null)}} onPointerDown={onPointerDown} onPointerUp={released} onPointerCancel={released} onLostPointerCapture={released}/></>;
}
/** Whether the element is on the screen: not in a panel that is closed, scrolled away or covered. */
function isSeen(element){
  const box=element?.getBoundingClientRect();
  return Boolean(box?.width)&&element.contains(document.elementFromPoint(box.left+box.width/2,box.top+box.height/2));
}
// The open window's status region, where App shows its short messages: the browser draws a modal dialog
// over the page and makes the page inert, so a message left on the page is blurred and not announced.
const NoticeHostContext=createContext(null);
function Modal({title,description,children,onClose,wide=false,className=''}) {
  const dialog=useRef(null);
  const noticeHost=useContext(NoticeHostContext);
  useEffect(()=>{const previous=document.activeElement;dialog.current?.showModal();return()=>previous?.focus?.()},[]);
  return <dialog ref={dialog} aria-label={title} className={'modal '+(wide?'wide':'')+' '+className} onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===e.currentTarget)onClose()}}><div className="modal-heading"><div><h2>{title}</h2>{description&&<p>{description}</p>}</div><IconButton label="Close dialog" onClick={onClose}><X size={20}/></IconButton></div>{children}<div ref={noticeHost} role="status"/></dialog>
}
// `account` is the signed-in person ({ name }) with `onSignedOut`, or null where there is no
// server (the Sites package), which has no account menu (story 1.3). `onAccountChanged` and
// `onSessionChanging` go to the account menu and My account (story 1.6, spec 6); `onSessionLost`
// takes their requests refused as not signed in (spec 7a2, E1). `onDeliberateOpening` sends the use
// ping when the menu opens My account or the invite panel, and `onSessionRotated` tells the other
// tabs of My account's own token rotation (spec 7b). `pendingInput`, `myAccountRequest` and
// `pendingSignOut` go to the account menu, and `pendingOffer` ({ onReview, onDiscard }, or null)
// shows the notice offering pending input again under the header (spec 8, D-14).
//
// `shared` is the project the server answered for this address (story 2.1), or null where there is no
// server. A shared project shows the server's name, scope, buildings and floors, sends every item, the capacity
// settings and the names of buildings and floors among them, as it is drawn or placed, added, changed or deleted
// (story 2.2; version 6 story 2.3, story 8), outside undo and redo, and says in the header, in the list that
// its status opens and on the item whether the server holds it and, if not, why (sync/).
// It offers no undo and redo, which would change the page and not the server. Of what is in the project, a drawing's
// image alone stays in this page's memory, and the browser's stored project is never read or written. It says so in a
// notice, and says "not available yet" for what would replace the whole project: named revisions, review
// and opening a project file. `saving` comes with it: how its items are saved and the rules for its buildings' and
// floors' names (projects/projectChanges.js), passed in so that a page with no server does not load them; and `readInVain`, a count
// of the times the project was read again and could not be, after which what is unsaved goes on too. Without `shared` the project is the browser's own, with every control.
//
// `mayEdit` is the one place that says whether the person may edit: always, but for a Viewer of a shared project
// (E01-REQ-27). Without it the header says "View only", every control that would change the project is left out of
// the page, and the project's store changes nothing whatever asks it to (projectStorage.js, useProjectHistory).
export function App({ shared = null, ...props } = {}){
  return shared ? <SharedWorkspace shared={shared} {...props}/> : <BrowserWorkspace {...props}/>;
}
function BrowserWorkspace(props){
  const store = useProjectStore();
  return <Workspace store={store} {...props}/>;
}
/** For a page with no connection to tell of. */
const NEVER_CHANGES=()=>()=>{};
const NOT_DOWN=()=>false;

function SharedWorkspace({ shared, role, ...props }){
  // The project as it was when opened: a later read of the same project never replaces what is on the page. The
  // queue does, item by item: with what a save of this page made, and with what a check says others changed.
  // The role is the page's (ProjectPage.jsx): it follows every later read and check, those of a save included.
  const mayEdit = role === 'editor';
  const history = useProjectHistory(() => sharedProjectModel(shared), { mayEdit });
  return <Workspace store={{ ...history, ready: true, saveStatus: null, error: '' }} shared={shared} mayEdit={mayEdit} {...props}/>;
}
function Workspace({ store, shared = null, mayEdit = true, onRole, roleMark, backTimes = 0, upkeep = null, onChecked, onNews, floorLine = null, onSigning, ended = false, confined = false, onReadRole, saving = null, account = null, onSignedOut, onAccountChanged, onSessionChanging, onSessionLost, onDeliberateOpening, onSessionRotated, runSetupConfirm, onWork, onKeeper, pendingInput, pendingOffer = null, myAccountRequest = 0, pendingSignOut }){
  const { project, revisions, setProject, replaceProject, setActiveFloor, takeSaved, addRevision, removeRevision,
    undo, redo, undoTarget, redoTarget, ready, saveStatus, error: saveError } = store;
  // What a finished drawing is called: in a shared project it is on this page only, until the server saves it.
  const savedText = shared ? 'Applied' : 'Saved';
  // The floor shown is always one that is loaded: another is shown only once it is (version 6 story 2.6, E06-REQ-12).
  const shownBefore=useRef(null);
  // The one shown before stands in if neither is there, which nothing is known to bring about: the page does not fail.
  const floor=project.floors.find(f=>f.id===project.activeFloorId)||project.floors.find(isLoaded)||shownBefore.current;
  shownBefore.current=floor;
  const building=project.buildings.find(b=>b.id===floor.buildingId);
  // Hiding the drawing changes the project. A person who may not edit hides it for themselves, by floor.
  const [ownPlanViews,setOwnPlanViews]=useState({});
  const ownPlanView=mayEdit?undefined:ownPlanViews[floor.id];
  // Where a saved drawing's opacity slider is, while it is not yet passed on: shown, and saved once it is let go.
  const [fading,setFading]=useState(null);
  const fadingHere=fading?.id===floor.id?fading.opacity:undefined;
  const plan=useMemo(()=>ownPlanView===undefined&&fadingHere===undefined?floor.plan
    :{...floor.plan,...(ownPlanView===undefined?{}:{visible:ownPlanView}),...(fadingHere===undefined?{}:{opacity:fadingHere})},[floor.plan,ownPlanView,fadingHere]);
  const devices=floor.devices,routes=floor.routes,barriers=floor.barriers||EMPTY_BARRIERS;
  const zones = floor.zones ?? EMPTY_ZONES;
  const surveyNotes = floor.surveyNotes ?? EMPTY_SURVEY_NOTES;
  // The drawing's image is on the page; and the floor has a drawing placed, which in a shared project may be without its
  // image, as that is not saved yet (story 2.2, E01-REQ-38).
  const hasImage=Boolean(plan.url);
  const isPlaced=shared?hasPlacement(plan):hasImage;
  const isMissing=isPlaced&&!hasImage;
  // A saved plan name may be empty, and the heading takes the focus: the file's name then.
  const planHeading=shared?plan.name.trim()||plan.filename:plan.name;
  const missingLine=drawing=>(drawing&&!drawing.url&&hasPlacement(drawing)?SHARED_PROJECT_MESSAGES[mayEdit?'drawingMissing':'drawingMissingViewOnly'](drawing.filename):null);
  // How the project's items stand in its store (sync/saveState.js): those that the queue has not saved, and those of the
  // fields that hold a typed value. An item in neither is saved.
  const [queueRows,setQueueRows]=useState([]);
  // The page failed to show what the save queue gave it: nothing more is sent from it, and no kept edit is put on it. The
  // queue says so (`hasFailed`), and whatever acts asks it; this has the page drawn again.
  const [pageFailed,setPageFailed]=useState(false);
  const [typedRows,setTypedRows]=useState([]);
  // `plainItems` tells a reason once; what is drawn has the name of who changed or deleted an item in it (story 2.4).
  const plainItems=useMemo(()=>notSaved(queueRows,typedRows),[queueRows,typedRows]);
  const unsavedItems=useMemo(()=>named(plainItems,account?.accountId),[plainItems]);
  // What the page says of another's change where it touches what the person is at (version 6 story 2.4, story 3): the news
  // that waits for an edit begun, as the queue says it, and what a check last did to the selected item.
  const [newsWaiting,setNewsWaiting]=useState([]),[toldSelected,setToldSelected]=useState(null);
  // The floors and buildings that were deleted and are still on the page, as the queue says them (version 6 story 2.6;
  // deletedPlaces.js): every count, window and file is made from `live`, which has none of them.
  const [places,setPlaces]=useState([]),knownGone=useRef(new Set());
  const live=useMemo(()=>liveProject(project,places),[project,places]);
  // The one whose unsaved work the window of it shows.
  const [deletedPlace,setDeletedPlace]=useState(null);
  // The person's own deletion of a floor or a building (part 4; placeDeletion.js): what is shown under it in the list,
  // `{ item, id, phase, title?, names?, more? }`, or null; the one whose request is out, `{ item, id, isAnswered }`, or
  // null; and where the list is to take the focus once one is gone.
  const [deletion,setDeletion]=useState(null),deleting=useRef(null),[listFocus,setListFocus]=useState(null);
  /**
   * Whether the person's deletion of the floor or building is not answered yet. Until then the page keeps it and marks
   * it as nothing else, also where the news of the deletion has come before the answer (E06-REQ-53).
   */
  const isBeingDeleted=(item,id)=>Boolean(deleting.current)&&!deleting.current.isAnswered&&deleting.current.item===item&&deleting.current.id===id;
  // Begun and not finished, which the header does not count: what the note's form and a building's or a floor's say.
  const [noteChanged,setNoteChanged]=useState(false),[typedName,setTypedName]=useState(null);
  // The form of a building or a floor that holds a typed name, `{ item, id, buildingId }`, or null.
  const [formOpen,setFormOpen]=useState(null);
  // While a sign-out is on its way, nothing beside the account menu takes anything: what were begun then would be lost
  // without having been named.
  const appRef=useRef(null);
  const [signingOut,setSigningOut]=useState(false);
  // The checks for others' changes wait for a sign-out on its way (version 6 story 2.4, E04-REQ-05).
  useLayoutEffect(()=>{onSigning?.(signingOut)},[signingOut]);
  useLayoutEffect(()=>{
    if(!signingOut)return undefined;
    const made=[];
    for(let at=appRef.current?.querySelector('.account-menu');at&&at!==appRef.current;at=at.parentElement){
      for(const other of at.parentElement.children)if(other!==at&&!other.inert){other.inert=true;made.push(other)}
    }
    return()=>{for(const element of made)element.inert=false};
  },[signingOut]);
  const barrierItem=id=>({item:'obstruction',id,floorId:floor.id});
  const deviceItem=id=>({item:'device',id,floorId:floor.id});
  const routeItem=id=>({item:'route',id,floorId:floor.id});
  const zoneItem=id=>({item:'zone',id,floorId:floor.id});
  const noteItem=id=>({item:'note',id,floorId:floor.id});
  const analysisItem={item:'analysis',id:floor.id,floorId:floor.id};
  const capacityItem={item:'capacity',id:project.id,floorId:null};
  const drawingItem={item:'placement',id:floor.id,floorId:floor.id};
  // Every label the store has named to this page, of devices it does not show too, one entry for each: no guess takes one of their numbers.
  const takenLabels=useRef(new Map());
  // What pointers press on the map, from a press to the end of the last, as the map says: a device, to move or to aim it, or
  // a shape or a path by one of its handles; 'analysis' for the analysis area's. And the note whose form holds an edit not saved.
  const heldOnMap=useRef(new Set()),editedNote=useRef(null);
  // A Viewer has nothing to save, so "Saved" is said to an Editor alone; what is left unsaved when the role goes is still shown.
  const saveStateOf=item=>shared?unsavedItems.get(itemKey(item))?.state??(mayEdit?SAVED:null):null;
  const saveStatusShown=Boolean(shared)&&(mayEdit||unsavedItems.size>0);
  /** How an item stands, with why, for its properties: nothing where there is no store. */
  const savedAs=item=>shared?{item,saveState:saveStateOf(item),reasons:standingReasons(unsavedItems.get(itemKey(item)))}:{};
  // A floor that never had analysis settings has no item to say anything of.
  const analysisState=ITEM_KINDS.analysis.read(floor).length>0||unsavedItems.has(itemKey(analysisItem))?saveStateOf(analysisItem):null;
  // Nor capacity settings.
  const capacityState=ITEM_KINDS.capacity.read(project).length>0||unsavedItems.has(itemKey(capacityItem))?saveStateOf(capacityItem):null;
  const rowMark=item=>saveStateOf(item)&&<small className="save-row"><SaveMark state={saveStateOf(item)}/></small>;
  // How the drawing's placement stands, and with it what is said of the drawing itself (E01-REQ-37): "Position saved" only
  // once it is.
  const drawingState=shared&&isPlaced?saveStateOf(drawingItem):null;
  const drawingSaid=!shared||!isPlaced?null:missingLine(plan)??(drawingState===SAVED?SHARED_PROJECT_MESSAGES.placementSaved:SHARED_PROJECT_MESSAGES.drawingNotSaved);
  const drawingStatus=drawingSaid&&<>{drawingState&&<SaveMark state={drawingState}/>}{standingReasons(unsavedItems.get(itemKey(drawingItem))).map(reason=><p key={reason} className="save-reason">{reason}</p>)}<p className="drawing-line">{drawingSaid}</p></>;
  const canUndo=mayEdit&&!shared;
  const updateFloor=(id,update,group)=>setProject(p=>({...p,floors:p.floors.map(f=>f.id===id?update(f):f)}),group ? id + ':' + group : null);
  const setPlan=(update,group)=>updateFloor(floor.id,f=>({...f,plan:typeof update==='function'?update(f.plan):update}),group);
  const setDevices=(update,group)=>updateFloor(floor.id,f=>({...f,devices:typeof update==='function'?update(f.devices):update}),group);
  const sharedNoticeId=useId();
  const [routeDraft,setRouteDraft]=useState(null);
  const [barrierDraft,setBarrierDraft]=useState(null);
  const [barrierError,setBarrierError]=useState('');
  // The wall whose shape is being drawn anew, as it was when that began; a route's path and a zone's boundary the same.
  const reshaped=useRef(null),rerouted=useRef(null),redrawnZone=useRef(null);
  const [analysisCameraId,setAnalysisCameraId]=useState(null);
  const [showCoverage,setShowCoverage]=useState(true);
  const [dori,setDori]=useState(false);
  const [coverageMode,setCoverageMode]=useState('single');
  const [coverageAreaDraft,setCoverageAreaDraft]=useState(null);
  const [coverageAreaError,setCoverageAreaError]=useState('');
  const [activeZoneId, setActiveZoneId] = useState(null);
  const [zoneDraft, setZoneDraft] = useState(null);
  const [zoneError, setZoneError] = useState('');
  const [newSurvey, setNewSurvey] = useState(null);
  const [placementItem,setPlacementItem]=useState(null);
  const [alignment,setAlignment]=useState(null);
  const [alignmentError,setAlignmentError]=useState('');
  const [alignmentUndo,setAlignmentUndo]=useState(null);
  const [compactPanel,setCompactPanel]=useState(null);
  const [selected,setSelected]=useState({kind:'plan'});
  const [tool,setTool]=useState('select');
  const [visibleTypes,setVisibleTypes]=useState(Object.fromEntries(Object.keys(TYPE_META).map(type=>[type,true])));
  // Which map is under the design, and what the list of maps says of Google Maps (mapChoice.js; version 6 story 2.7).
  // The saved key is in there, in memory alone, from an answer that holds it until Google's map goes or the list is
  // closed without choosing it. What the answer says of the session is heard as a check's is (E07-REQ-16).
  const sessionSaid=useRef(()=>{});
  const [mapChoice]=useState(()=>createMapChoice({ask:shared?signal=>askGoogleKey({signal}):null,onSession:answer=>sessionSaid.current(answer)}));
  sessionSaid.current=answer=>{
    // Set-up owed has its own hook, which the request has called (twoStepRequired.js).
    if(answer.why==='setupOwed')return;
    if(answer.why==='deactivated'&&answer.accountId===account?.accountId)onRole?.(null);
    onSessionLost?.(answer.message);
  };
  const mapView=useSyncExternalStore(mapChoice.subscribe,mapChoice.view);
  const sourceMenu=mapView.list!==null;
  const closeSourceMenu=()=>mapChoice.send({type:'close'});
  // The page left, or covered for another account, takes Google's frame and the key with it (E07-REQ-25). Under the
  // dialog for an ended session or for two-step set-up the list closes and the map stays.
  const {isCovered=false}=useContext(AccessListHost);
  useLayoutEffect(()=>{
    if(isCovered)return undefined;
    mapChoice.send({type:'back'});
    return()=>mapChoice.send({type:'gone'});
  },[mapChoice,isCovered]);
  useLayoutEffect(()=>{if(ended||confined)mapChoice.send({type:'dialog'})},[mapChoice,ended,confined]);
  const [mapStyle,setMapStyle]=useState('street');
  const [activeTab,setActiveTab]=useState('Design');
  const [inspectorTab,setInspectorTab]=useState('Alignment');
  const [modal,setModal]=useState(null);
  const [reviewRevision, setReviewRevision] = useState(null);
  const [notice,setNotice]=useState(''),[noticeCount,setNoticeCount]=useState(0);
  const [windowNoticeHost,setWindowNoticeHost]=useState(null);
  // Which line is said of pictures that are missing (mapPictures.js; E07-REQ-51 to 53). MapCanvas.jsx counts them.
  const [mapPictures]=useState(createMapPictures);
  const pictureLine=useSyncExternalStore(mapPictures.subscribe,mapPictures.view);
  const sourceOpener=useRef(null);
  const [measurement,setMeasurement]=useState(null);
  const [changed,setChanged]=useState(false);
  const [importBusy,setImportBusy]=useState(false),[choosingFile,setChoosingFile]=useState(false);
  const [pdfFile,setPdfFile]=useState(null);
  const [pdfImportToken,setPdfImportToken]=useState(null);
  // All import paths share ownership so a late read cannot replace a newer floor or file.
  const importRequest=useRef({controller:null,reader:null,token:0});
  const mapApi=useRef(null), fileInput=useRef(null), projectInput=useRef(null), toastTimer=useRef(null);
  // The names of the items that the message shown says are back on the page, for one that replaces it: it names them too.
  const putBackNames=useRef([]);
  const currentDevice=selected.kind==='device'?devices.find(d=>d.id===selected.id):null;
  const currentRoute=routeDraft||(selected.kind==='route'?routes.find(r=>r.id===selected.id):null);
  const currentBarrier=barrierDraft||(selected.kind==='barrier'?barriers.find(b=>b.id===selected.id):null);
  const activeZone = zones.find(zone => zone.id === activeZoneId);
  const currentZone = zoneDraft ?? (selected.kind === 'zone' ? activeZone : null);
  const currentSurvey = selected.kind === 'survey'
    ? newSurvey ?? surveyNotes.find(note => note.id === selected.id)
    : null;
  const surveyDevice = currentSurvey?.anchor.kind === 'device'
    ? devices.find(device => device.id === currentSurvey.anchor.deviceId)
    : null;
  const deviceNotes = currentDevice ? surveyNotes.filter(note => note.anchor.kind === 'device' && note.anchor.deviceId === currentDevice.id) : EMPTY_SURVEY_NOTES;
  const surveying = tool === 'survey' || Boolean(currentSurvey);
  const zonePoints = activeZone?.points;
  const hasZoneTarget = Boolean(activeZone?.targetLevel);
  // Where a saved camera's bearing slider is, while it is not yet passed on: shown, and saved once it is let go.
  const [aiming,setAiming]=useState(null);
  const shownDevices=useMemo(()=>aiming?devices.map(d=>d.id===aiming.id?{...d,bearing:aiming.bearing}:d):devices,[devices,aiming]);
  const analysisCamera=shownDevices.find(d=>d.type==='camera'&&d.id===analysisCameraId)||shownDevices.find(d=>d.type==='camera');
  const effectiveBarriers=useMemo(()=>{
    if(!barrierDraft||barrierDraft.points.length<(barrierDraft.kind==='wall'?2:3))return barriers;
    return [...barriers.filter(b=>b.id!==barrierDraft.id),barrierDraft];
  },[barriers,barrierDraft]);
  const coverageResult=useMemo(()=>{
    if(!analysisCamera||alignment)return null;
    try{return computeCameraCoverage(analysisCamera,effectiveBarriers,{cellSize:0.75,maxCells:6000,dori,contours:coverageMode==='single'&&showCoverage})}
    catch(error){return {nominalPolygons:[],visiblePolygons:[],blockedPolygons:[],nearBlindPolygons:[],stats:null,warnings:[error?.message||'Coverage could not be calculated. Check the camera settings and barrier outline.']}}
  },[analysisCamera,effectiveBarriers,alignment,dori,coverageMode,showCoverage]);
  const floorCameras=useMemo(()=>shownDevices.filter(d=>d.type==='camera'),[shownDevices]);
  const defaultArea=useMemo(()=>defaultCoverageArea(plan,floorCameras),[plan,floorCameras]);
  const analysisArea=floor.coverageArea||defaultArea;
  const areaSource=floor.coverageArea?'Custom area':defaultArea.source;
  const combinedTargetHeight=floor.coverageTargetHeight??0;
  const zoneAnalysis = useMemo(() => {
    if (!zonePoints || !hasZoneTarget || alignment || zoneDraft) return null;
    return computeCombinedCoverage(floorCameras, effectiveBarriers, {
      area: zonePoints, targetHeight: combinedTargetHeight, dori: true,
      cellSize: 0.75, maxCells: 10000, contours: true,
    });
  }, [zonePoints, hasZoneTarget, floorCameras, effectiveBarriers, combinedTargetHeight, alignment, zoneDraft]);
  const zoneResult = useMemo(() => activeZone && zoneCoverage(activeZone, zoneAnalysis), [activeZone, zoneAnalysis]);
  const combinedResult=useMemo(()=>{
    if(coverageMode!=='combined'||alignment||coverageAreaDraft||activeZone)return null;
    try{return computeCombinedCoverage(floorCameras,effectiveBarriers,{area:analysisArea.points,targetHeight:combinedTargetHeight,cellSize:0.75,maxCells:10000,dori,contours:showCoverage})}
    catch(error){return {invalid:true,boundaryPolygons:[],singlePolygons:[],overlapPolygons:[],uncoveredPolygons:[],stats:null,warnings:[error?.message||'Combined coverage could not be calculated. Check the analysis area and camera settings.']}}
  },[coverageMode,floorCameras,effectiveBarriers,analysisArea,combinedTargetHeight,alignment,coverageAreaDraft,dori,showCoverage,activeZone]);
  const coverageData=useMemo(()=>coverageMode==='combined'?{mode:'combined',combined:combinedResult}:{selectedId:analysisCamera?.id,cameras:coverageResult?[{id:analysisCamera.id,result:coverageResult}]:[]},[coverageMode,combinedResult,analysisCamera,coverageResult]);
  // Of the whole project, or not at all: null while a floor is not loaded (INV-1).
  const whole=wholeProject(live);
  const allDevices=whole&&whole.floors.flatMap(f=>f.devices);
  const allRoutes=whole&&whole.floors.flatMap(f=>f.routes);
  const counts=Object.fromEntries(Object.keys(TYPE_META).map(t=>[t,devices.filter(d=>d.type===t).length]));
  /** Who did it, for a line about a deletion: 'you' for one's own, and 'someone else' where none is told. */
  const deleter=record=>!record.by?'someone else':record.by.accountId===account?.accountId&&record.by.tokenName===null?'you':who(record.by,account?.accountId);
  const isOwn=record=>deleter(record)==='you';
  const toast=message=>{setNotice(message);setNoticeCount(count=>count+1);putBackNames.current=[];clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>{putBackNames.current=[];setNotice('')},4500)};
  const dismissToast=()=>{putBackNames.current=[];setNotice('')};
  const changePlan=(partial,field)=>{if(alignment)return;if(['lat','lng','width','height','rotation','url'].some(key=>key in partial))setAlignmentUndo(null);setPlan(p=>({...p,...partial}),field ? 'plan:' + field : null);setChanged(true)};
  const changeDevice=(id,partial,field)=>{setDevices(ds=>ds.map(d=>d.id===id?{...d,...partial}:d),field ? id + ':' + field : null);setChanged(true)};
  function changeCapacityDevice(floorId, deviceId, partial) {
    updateFloor(floorId, item => ({
      ...item, devices: item.devices.map(device => {
        if (device.id !== deviceId) return device;
        const capacity = { ...normalizeDeviceCapacity(device), ...partial };
        return { ...device, capacity: normalizeDeviceCapacity({ ...device, capacity }) };
      }),
    }));
  }
  const choose = selection => {
    setNewSurvey(null);
    clearZoneDraft();
    setCoverageAreaDraft(null);setCoverageAreaError('');setRouteDraft(null);setBarrierDraft(null);setBarrierError('');
    if (selection.kind === 'zone' && selection.id) setActiveZoneId(selection.id);
    if (selection.kind === 'coverage-area') setActiveZoneId(null);
    if(selection.kind==='device'&&devices.find(d=>d.id===selection.id)?.type==='camera')setAnalysisCameraId(selection.id);
    setCompactPanel('inspector');setSelected(selection);setTool('select');setInspectorTab('Alignment');
  };
  // The drawing's number fields: in a shared project they hold what is typed until it is committed.
  const PlanNumber=shared?SavedNumberField:NumberField;
  function resetEditing(){setNewSurvey(null);clearZoneDraft();setActiveZoneId(null);setCoverageAreaDraft(null);setCoverageAreaError('');setBarrierDraft(null);setBarrierError('');setAnalysisCameraId(null);setAlignment(null);setAlignmentError('');setAlignmentUndo(null);setRouteDraft(null);setSelected({kind:'plan'});setTool('select');setMeasurement(null);setPlacementItem(null);}
  /**
   * Chooses the floor `id`, and answers whether it is shown. One that is not loaded is read first, and shown when it is
   * there (version 6 story 2.6, E06-REQ-11); meanwhile the floor shown stays. With `placed`, the caller takes the map to a
   * place on the floor itself: a fit of its items would come after that.
   */
  function selectFloor(id,{placed=false,keepList=false}={}){
    // A shared project's floor is opened only once the store has it (E03-REQ-47).
    if(id!==floor.id&&shared&&!queue.isHeld({item:'floor',id}))return false;
    const next=project.floors.find(f=>f.id===id);
    if(id!==floor.id&&next&&!isLoaded(next)){if(!goneFloor(places,next))openWhenRead(id,{keepList});return false}
    // Another choice ends the one before it (E06-REQ-14).
    giveUpChoice();
    if(id!==floor.id)showFloor(id,{placed,keepList});
    return true;
  }
  /** With `keepList`, a phone's list of floors stays open: the person is deleting in it. */
  function showFloor(id,{placed=false,keepList=false}={}){
    cancelImport();setModal(null);resetEditing();if(!keepList)setCompactPanel(null);
    setActiveFloor(id);
    // As the page has it by now: a floor that was just read is in it.
    const next=working.current.project.floors.find(f=>f.id===id);if(next&&!placed)openAt(next);
  }
  function openWhenRead(id,{keepList=false}={}){
    // What was typed before this press is committed, as by the switch of floors that takes its field away. The floor shown
    // stays, and so may the focus in the field, by a press that moves none (Safari's): what is typed after is what counts.
    flushSync(()=>typedValues.leaveAll());
    const field=document.activeElement?.matches('input, textarea, select')?document.activeElement:null;
    choices.current+=1;
    chosen.current={id,keepList,begun:working.current,forms:formsOpened.current,choices:choices.current,field,text:field?.value};
    setFloorWord({kind:'opening',floorId:id});
    floorLine.choose(id,()=>{if(chosen.current?.id!==id)return;chosen.current=null;setFloorWord({kind:'failed',floorId:id})});
  }
  function giveUpChoice(){
    setFloorWord(null);
    if(!chosen.current)return;
    chosen.current=null;choices.current+=1;
    floorLine.choose(null);
  }
  /** Whether the person has begun something since they asked for the floor that is there now (floorTakenUp.js). */
  const isBegunSince=asked=>isTakenUp(asked,working.current,{isPointerHeld:pointerHeld.current,forms:formsOpened.current,choices:choices.current,
    focused:document.activeElement?.matches('input, textarea, select')?document.activeElement:null});
  /** Takes in the floor that the line has read, and shows it where it is the one chosen. Answers whether it is loaded. */
  function takeFloor(floorId,items){
    if(!queue.load(floorId,items))return false;
    // Deleted meanwhile, and gone from the page: there is nothing of it to show.
    if(!working.current.project.floors.some(f=>f.id===floorId))return true;
    const asked=chosen.current;
    if(asked?.id!==floorId)return true;
    chosen.current=null;
    if(isBegunSince(asked))setFloorWord({kind:'openable',floorId});
    else{setFloorWord(null);flushSync(()=>showFloor(floorId,{keepList:asked.keepList}))}
    return true;
  }
  const floorTake=useRef(takeFloor);floorTake.current=takeFloor;
  useEffect(()=>floorLine?.onFloor((floorId,items)=>floorTake.current(floorId,items)),[floorLine]);
  /**
   * Has every floor read for a file that is about to be made, and resolves to the whole project as it is then, or to null
   * where a floor cannot be loaded or `signal` ends the wait: nothing is made from a part (E06-REQ-18; INV-1).
   */
  function readEveryFloor(signal){
    const now=()=>liveProject(working.current.project,working.current.places);
    const ids=floorsNotLoaded(now());
    if(!ids.length)return Promise.resolve(now());
    return new Promise(resolve=>{
      const left=new Set(ids);
      let end=()=>{};
      const answer=whole=>{signal.removeEventListener('abort',stop);end();resolve(whole)};
      const stop=()=>answer(null);
      signal.addEventListener('abort',stop);
      end=floorLine.need(ids,(floorId,isRead)=>{
        left.delete(floorId);
        if(!isRead)answer(null);
        else if(!left.size)answer(wholeProject(now()));
      });
    });
  }
  // Where a floor is opened (E01-REQ-41): at its drawing's placement, and in a shared project with none at the items on it. Only when
  // a floor is shown, never as an answer comes in.
  const itemPoints=next=>shared&&!hasPlacement(next.plan)?[
    ...next.devices,
    ...[...(next.barriers??[]),...(next.zones??[])].flatMap(shape=>shape.points),
    ...next.routes.flatMap(route=>route.via),
    ...(next.surveyNotes??[]).map(note=>note.anchor).filter(anchor=>anchor.kind==='point'),
    ...(next.coverageArea?.points??[]),
  ]:[];
  // "Fit plan" and the logo: the drawing, and in a shared project with none the items, as the floor was opened.
  function fitFloor(){if(itemPoints(floor).length)openAt(floor);else mapApi.current?.fitPlan();}
  function openAt(next){
    const points=itemPoints(next);
    if(points.length)mapApi.current?.fitArea(points.map(({lat,lng})=>({lat,lng})),19);
    else mapApi.current?.goTo(next.plan.lat,next.plan.lng,19);
  }
  const hasOpened=useRef(false);
  function mapReady(api){
    mapApi.current=api;
    if(hasOpened.current)return;
    hasOpened.current=true;
    if(shared)openAt(floor);
  }
  // What the page has begun, which an added floor waits to see unchanged before it is shown (`addShared`).
  const working=useRef(null);
  // A pointer held down is a drag or a drawing under way, which nothing else says until it ends.
  const pointerHeld=useRef(false);
  useEffect(()=>{
    if(!shared)return;
    const down=()=>{pointerHeld.current=true},up=()=>{pointerHeld.current=false};
    const events=[['pointerdown',down],['pointerup',up],['pointercancel',up]];
    for(const [name,handler] of events)window.addEventListener(name,handler,true);
    return()=>{for(const [name,handler] of events)window.removeEventListener(name,handler,true)};
  },[shared]);
  /** What another's change sets of what is shown was begun by nobody: an added floor waiting to be opened still is. */
  function setByOthers(values){
    const{work}=working.current;
    for(const each of waitingToOpen()){
      const begun={...each.begun.work};
      for(const name in values)if(begun[name]===work[name])begun[name]=values[name];
      each.begun={work:begun};
    }
  }
  /** In the step that shows what others saved (`onTakeIn`): what is said of the selected item and of an alignment's undo. */
  function tellOfTaken(items){
    const{shownKey,work}=working.current;
    for(const taken of items){
      const{item,id,object,before,by,at}=taken,key=itemKey(taken);
      // "Undo last alignment" would write over it (E04-REQ-37). It is of the floor that is shown.
      if(item==='placement'&&id===work.floor.id){setAlignmentUndo(null);setByOthers({alignmentUndo:null})}
      const nameNow=()=>ITEM_KINDS[item].about(object??before).name?.trim()||ITEM_KINDS[item].about(object??before).kind;
      // The person's own addition that they had deleted (E04-REQ-23).
      if(taken.isBack)toast(nameNow()+' was saved after all and is shown again.');
      if(key!==shownKey)continue;
      // What a reading found names nobody, and ends what was said of an earlier change.
      if(object||!by){setToldSelected(by?{key,item,id,by,at}:null);continue}
      // Deleted while selected: the floor's properties, and which it was (E04-REQ-32).
      const floorShown={kind:'plan'};
      setSelected(floorShown);setByOthers({selected:floorShown});
      if(item==='zone'){setActiveZoneId(null);setByOthers({activeZoneId:null})}
      // The focus would fall to the page with the properties it was in: it goes to the heading of those shown instead.
      if(document.activeElement?.closest('.inspector'))setWentTo({});
      setToldSelected({key:itemKey({item:'placement',id:work.floor.id}),item:'placement',id:work.floor.id,by,at,gone:nameNow()});
    }
  }
  // What the server holds is saved by itself (story 2.2): the queue compares the project with what it holds
  // each time it changes, and says how each item stands (`queueRows`). A project read again, after the person signed in
  // again say, or the Editor's role given back lets it go on after a refusal; the reading itself goes nowhere.
  // Made for a Viewer too, and idle: the role may change, and what it holds must be what the page first showed.
  const [queue]=useState(()=>shared&&saving.createQueue({
    contents:shared,accountId:account?.accountId,
    onSignedOut:reason=>working.current.onSessionLost?.(reason),
    onRole:role=>working.current.onRole?.(role),
    roleMark:()=>working.current.roleMark?.(),
    mayEdit:()=>working.current.mayEdit,
    onStates:setQueueRows,
    onWaiting:setNewsWaiting,
    onFailed:()=>setPageFailed(true),
    // What a colleague saved is on the page and on the map in the step that takes it in, before any press or key can
    // come (version 6 story 2.4). `drawNow` first, so that what is set and not yet drawn is an edit by then.
    drawNow:()=>flushSync(()=>takeSaved(p=>p)),
    // A floor that was read, on the page in the step in which the queue takes it in (E06-REQ-22).
    onFloor:({floorId,items})=>{
      let failed=null;
      flushSync(()=>takeSaved(p=>{try{return withLoaded(p,floorId,items)}catch(error){failed={error};return p}}));
      if(failed)throw failed.error;
    },
    onDeviceNews:floorIds=>takeSaved(p=>withoutCounts(p,floorIds)),
    // Floors and buildings that were deleted (version 6 story 2.6, part 3): marked, and those that nothing needs taken off
    // the page, in one step. The floors among them are wished for no longer.
    onPlaces:({places:now,removed})=>{
      const before=working.current.project,all=[...now,...removed];
      const learned=all.filter(({item,id})=>!knownGone.current.has(item+' '+id));
      for(const{item,id}of all)knownGone.current.add(item+' '+id);
      const focused=document.activeElement,list=focused?.closest('.floor-manager');
      flushSync(()=>{setPlaces(now);if(removed.length)takeSaved(p=>withoutPlaces(p,removed))});
      // The focus would fall to the page with the row it was in: it goes to a control of the list that stays (E06-REQ-42).
      if(list&&!focused.isConnected){
        for(const control of list.querySelectorAll('.floor-manage-button, .floor-row.is-active .floor-select, .floor-select, .floor-building-toggle')){
          control.focus();
          if(document.activeElement===control)break;
        }
      }
      tellOfGone(learned,before);
    },
    // Whether the page shows the floor, or has anything begun on it or in the building (deletedPlaces.js).
    isPlaceInUse:(item,id)=>{
      const{work,formOpen}=working.current;
      // The person's own deletion is not answered yet: nothing of it leaves the page before that (E06-REQ-53).
      if(isBeingDeleted(item,id))return true;
      if(item==='floor'&&(work.floor.id===id||typedValues.typed().some(text=>text.of.floorId===id)))return true;
      return isFormOpenOn(formOpen,{item,id});
    },
    onTakeIn:items=>{
      // What fails as the new values are worked out would else fail as the page is drawn, which takes the page away: it is
      // thrown from here instead, and the queue sends nothing more (version 6 story 2.5, E05-REQ-06). Once before anything
      // is changed or told of, so that the page announces nothing that it does not show.
      withTakenIn(working.current.project,items);
      typedValues.tookIn(items);
      let failed=null;
      flushSync(()=>{takeSaved(p=>{try{return withTakenIn(p,items)}catch(error){failed={error};return p}});tellOfTaken(items)});
      if(failed)throw failed.error;
      // A floor waiting to be opened is opened unless the floor shown was changed since it was asked for: what others changed is taken into what was shown then.
      for(const each of waitingToOpen())each.begun={work:{...each.begun.work,floor:withTakenIn({buildings:[],floors:[each.begun.work.floor]},items).floors[0]}};
    },
    onNumbered:devices=>{takeLabels(takenLabels.current,devices);const taken=[...takenLabels.current.values()];takeSaved(p=>withNumbers(p,devices,taken));},
    // A building's or a floor's name is compared by its form, and held in none of these.
    isInUse:item=>!ITEM_KINDS[item.item].isName&&(typedValues.holds(item)||working.current.openKeys.includes(itemKey(item))||editedNote.current===item.id||(item.item==='analysis'||item.item==='placement'?item.id===working.current.work.floor.id&&heldOnMap.current.has(item.item):heldOnMap.current.has(item.id))),
    onPutBack:items=>{
      takeSaved(p=>withPutBack(p,items));
      const names=[...putBackNames.current,...items.map(({item,object})=>{const{kind,name}=ITEM_KINDS[item].about(object);return name.trim()||kind;})];
      const line=SHARED_PROJECT_MESSAGES.putBack(names);
      // The page may just have said that it is view-only, or be about to.
      toast(working.current.mayEdit?line:SHARED_PROJECT_MESSAGES.becameViewOnly+' '+line);
      putBackNames.current=names;
    },
  }));
  const [typedValues]=useState(()=>shared?createTypedValues({mayEdit:()=>working.current.mayEdit,onRows:setTypedRows}):null);
  // What was added and is yet to be told of as saved, each with what was begun as Add was pressed, the last pressed last;
  // and how many forms of buildings and floors have been opened since the page was.
  const added=useRef([]),formsOpened=useRef(0);
  // A floor that is not loaded, chosen and being read, as `added` has one: `{ id, begun, forms, choices }`, or null; how
  // often a floor has been chosen; and what the line above the map says of the last one, `{ kind, floorId }`.
  const chosen=useRef(null),choices=useRef(0);
  const [floorWord,setFloorWord]=useState(null);
  /** The floors that wait to be opened: those added and not saved yet, and the one chosen and not read yet. */
  const waitingToOpen=()=>chosen.current?[...added.current,chosen.current]:added.current;
  /**
   * In the step that learns of deletions (`onPlaces`), `before` being the project as it was: a floor that is being opened
   * is said to be deleted and the floor shown stays (E06-REQ-48), no window waits for one, and unsaved work on a floor
   * that is not shown is said once.
   */
  function tellOfGone(learned,before){
    const floorIds=learned.filter(({item})=>item==='floor').map(({id})=>id);
    if(!floorIds.length)return;
    for(const record of learned.filter(({item})=>item==='floor')){
      // The person's own deletion is told once, by what its answer says (part 4): nothing of it here.
      if(deleting.current?.item==='floor'&&deleting.current.id===record.id){
        if(chosen.current?.id===record.id){chosen.current=null;choices.current+=1}
        setFloorWord(word=>(word?.floorId===record.id?null:word));
        continue;
      }
      const name=before.floors.find(f=>f.id===record.id)?.name;
      const isChosen=chosen.current?.id===record.id;
      if(isChosen){chosen.current=null;choices.current+=1}
      setFloorWord(word=>(isChosen||word?.floorId===record.id?{kind:'deleted',floorId:record.id,name,record}:word));
      const count=rowsOn(working.current.unsaved,working.current.project,record).length;
      if(count&&record.id!==working.current.work.floor.id)toast(SHARED_PROJECT_MESSAGES.deletedUnsaved(name,deleter(record),count));
    }
    floorLine.gone(floorIds);
  }
  /** The record of the deletion that the building or floor `id` is gone by, or undefined. */
  const deletionOf=(item,id)=>{
    if(item==='building')return places.find(place=>place.item==='building'&&place.id===id);
    const found=project.floors.find(f=>f.id===id);
    return found&&goneFloor(places,found);
  };
  /**
   * What the window of a deleted floor or building shows, and its "Let it all go": the one that was deleted, which for a
   * floor that is not yet saved in a deleted building is the building.
   */
  function showDeleted(item,id){const record=deletionOf(item,id);if(!record)return;setDeletedPlace({item:record.item,id:record.id});setModal('deleted')}
  /** Whether the item is one that the window of its deleted floor or building alone gives up: a name, a drawing's place. */
  const isGivenUpThere=of=>Boolean(shared)&&(ITEM_KINDS[of.item].isName||of.item==='placement')&&queue.isOnDeleted(of);
  /** The deletion in whose window such an item of the list of unsaved items is, or null for any other item. */
  const placeGivingUp=of=>(shared&&(ITEM_KINDS[of.item].isName||of.item==='placement')?deletionOf(of.item==='building'?'building':'floor',of.id)??null:null);
  /** Whether something is begun on the floors `floors` of the deleted `place` that is in no item yet. */
  const isBegunThere=(floors,place)=>(floors.has(floor.id)&&(historyLocked||noteChanged||choosingFile))||typedValues.typed().some(text=>!text.isKept&&floors.has(text.of.floorId))
    // A name typed in a form there: of a floor, of the building, or of a new floor in it.
    ||(formOpen?.item==='floor'&&floors.has(formOpen.id))||isFormOpenOn(formOpen,place);
  /** Where the focus goes as a window of a deleted place closes with its work gone from there. */
  const focusAfterGivingUp=()=>appRef.current?.querySelector('.floor-manage-button, .save-status')?.focus();
  /** Answers why nothing was let go, or nothing. */
  function letGo(place,name){
    const floors=new Set(place.item==='floor'?[place.id]:project.floors.filter(f=>f.buildingId===place.id).map(f=>f.id));
    // Also what is begun and is in no item yet: a shape, a note's form, a file being read, a value being typed.
    const answer=isBegunThere(floors,place)?{refused:'busy'}:queue.letGo(place);
    if(answer.refused==='busy')return SHARED_PROJECT_MESSAGES.letGoBusy;
    if(answer.refused)return SHARED_PROJECT_MESSAGES[answer.refused==='viewer'?'letGoViewer':'letGoOver'];
    typedValues.prune(of=>floors.has(of.floorId));
    flushSync(()=>setModal(null));
    // A page that failed says so itself, and nothing may be said to have become of the work.
    if(answer.isFailed)return;
    queue.judgeNews();
    toast(SHARED_PROJECT_MESSAGES.letGoDone(name));
    focusAfterGivingUp();
  }
  /**
   * Adds the deleted floor again as a new one, with what the page has on it (version 6 story 2.6, part 5; E06-REQ-61 to
   * 64). Answers why nothing was done, or nothing.
   */
  function addFloorAgain(floorId){
    const floors=new Set([floorId]);
    // A text kept since the role was lost is no edit yet, and would be dropped with the old floor.
    if(typedValues.typed().some(text=>text.isKept&&floors.has(text.of.floorId)))return SHARED_PROJECT_MESSAGES.addAgainTyped;
    const ids=new Map(),newId=key=>ids.get(key)??ids.set(key,randomUuid()).get(key);
    const plan=createBlankPlan(mapApi.current?.getCenter()||working.current.plan);
    const compose=p=>floorAgain(p,floorId,{newId,plan,isGone:of=>queue.isOnDeleted(of),taken:[...takenLabels.current.values()]});
    // Stays undefined where `compose` threw, which is not its answer that something is missing.
    let made;
    const answer=isBegunThere(floors,{item:'floor',id:floorId})?{refused:'busy'}:queue.addAgain(floorId,()=>{
      made=compose(working.current.project);
      if(!made)return false;
      // The same again on what the history holds: a failure there is thrown from here, not as the page is drawn.
      let failed=null;
      showDrawn(p=>{try{return compose(p).project}catch(error){failed={error};return p}});
      if(failed)throw failed.error;
    });
    if(answer.refused){
      const why=answer.refused==='failed'&&made===null?'Missing':{viewer:'Viewer',busy:'Busy',failed:'Failed'}[answer.refused]??'Over';
      return SHARED_PROJECT_MESSAGES['addAgain'+why];
    }
    typedValues.prune(of=>floors.has(of.floorId));
    flushSync(()=>setModal(null));
    if(answer.isFailed)return;
    queue.judgeNews();
    const name=working.current.project.floors.find(f=>f.id===made.floorId)?.name;
    toast(SHARED_PROJECT_MESSAGES.addedAgain(name)+(answer.mayBeSaved?' '+SHARED_PROJECT_MESSAGES.mayBeSavedBefore:''));
    // Opened once the store has it, as any floor that the person adds (E03-REQ-50).
    added.current.push({item:'floor',id:made.floorId,floorId:made.floorId,isAgain:true,begun:working.current,forms:formsOpened.current,choices:choices.current});
    focusAfterGivingUp();
  }
  /** A shared project's new building or floor goes on the page at once, and is saved as any item (version 6 story 2.3). */
  function addShared(item,buildingId,name){
    const id=randomUuid(),floorId=item==='building'?randomUuid():id,blank=createBlankPlan(mapApi.current?.getCenter()||plan);
    added.current.push({item,id,floorId,begun:working.current,forms:formsOpened.current,choices:choices.current});
    setProject(p=>withAdded(p,{item,id,buildingId,floorId,name},blank));
  }
  // The floor added last is shown once the store has it, unless something else was begun, or another floor chosen, while it
  // was saved (E03-REQ-50). The addition itself changes none of what is compared: the floor shown stays the object it was.
  useEffect(()=>{
    const last=added.current.at(-1),saved=added.current.filter(each=>queue.isHeld(each));
    added.current=added.current.filter(each=>!saved.includes(each));
    for(const each of saved){
      const {floorId,item,id,isAgain}=each,now=working.current;
      // By the name it has now, which may have been corrected since Add.
      const name=project[item+'s'].find(one=>one.id===id)?.name;
      // None where someone else has deleted the new building's floor already.
      if(each!==last||!project.floors.some(floor=>floor.id===floorId)||queue.isOnDeleted({item:'floor',id:floorId})){toast(name+' added.');continue}
      if(!now.mayEdit||isBegunSince(each)){toast(name+' added.'+(now.mayEdit?'':' '+SHARED_PROJECT_MESSAGES.becameViewOnly));continue}
      giveUpChoice();cancelImport();setActiveFloor(floorId);resetEditing();
      // A floor added again has what it had.
      toast(name+' added.'+(isAgain?'':item==='building'?' Import a drawing for its ground floor.':' Import its drawing to begin.'));
    }
  },[queueRows,project]);
  function addBuilding(name){
    if(shared){addShared('building',undefined,name);return}
    const id=makeId('building'),floorId=makeId('floor'),center=mapApi.current?.getCenter()||plan;
    cancelImport();setModal(null);
    setProject(p=>({...p,buildings:[...p.buildings,{id,name}],floors:[...p.floors,{id:floorId,buildingId:id,name:'Ground floor',plan:createBlankPlan(center),devices:[],routes:[],barriers:[]}],activeFloorId:floorId}));
    resetEditing();toast(name+' added. Import a drawing for its ground floor.');
  }
  function addFloor(buildingId,name){
    if(shared){addShared('floor',buildingId,name);return}
    const id=makeId('floor'),center=mapApi.current?.getCenter()||plan;
    cancelImport();setModal(null);
    setProject(p=>({...p,floors:[...p.floors,{id,buildingId,name,plan:createBlankPlan(center),devices:[],routes:[],barriers:[]}],activeFloorId:id}));
    resetEditing();toast(name+' added. Import its drawing to begin.');
  }
  function renameBuilding(id,name){
    if(shared)nameSaved(queue,project,setProject,'building',id,name);
    else setProject(p=>({...p,buildings:p.buildings.map(b=>b.id===id?{...b,name}:b)}));
  }
  function renameFloor(id,name){
    if(shared)nameSaved(queue,project,setProject,'floor',id,name);
    else updateFloor(id,f=>({...f,name}));
  }
  /** What the list of floors asks of a shared project about each name (FloorManager.jsx). */
  const namesInList=shared&&{
    deleted(item,one){
      if(isBeingDeleted(item,one.id))return null;
      const record=item==='floor'?goneFloor(places,one):places.find(place=>place.item==='building'&&place.id===one.id);
      return record?SHARED_PROJECT_MESSAGES.deletedBy(deleter(record)):null;
    },
    unsaved:(item,id)=>rowsOn(unsavedItems,project,{item,id}).length,
    showUnsaved:showDeleted,
    stateOf:(item,id)=>unsavedItems.get(itemKey({item,id}))?.state,
    isHeld:id=>queue.isHeld({item:'floor',id}),
    // Not the first floor of a building that is not saved: it has no addition of its own to carry its new name.
    canRename:id=>queue.isHeld({item:'floor',id})||unsavedItems.has(itemKey({item:'floor',id})),
    canRemove:(item,id)=>Boolean(queueRows.find(row=>row.item===item&&row.id===id)?.unsent),
    // Whether something unsaved on it goes with Remove, which is then asked about first: a floor added again has items.
    holds:(item,id)=>rowsOn(unsavedItems,project,{item,id}).some(row=>!ITEM_KINDS[row.item].isName),
    remove(item,id){
      const name=project[item+'s'].find(one=>one.id===id).name;
      if(!nameRemoved(queue,setProject,item,id))return false;
      toast(name+' removed.');
      return true;
    },
    saved:(item,id)=>queue.saved({item,id}),
    compare:(item,id,from)=>openCompare({item,id},from),
    mayHold:(item,id)=>queue.mayHold({item,id}),
    formOpened(){formsOpened.current+=1},
  };
  // The person's own deletion in a shared project (version 6 story 2.6, part 4; E06-REQ-50 to 59).
  const placeName=(list,{item,id})=>(item==='floor'?list.floors:list.buildings).find(one=>one.id===id)?.name;
  /** Why the floor or building cannot be deleted as it is the last one, or ''. */
  const keptAsLast=(item,id)=>(isLastOne({item},live,(kind,each)=>queue.isHeld({item:kind,id:each}))?SHARED_PROJECT_MESSAGES.keepsOne[item]:'');
  /** Whether the page holds something unsaved or begun on it, as it is now and not as the list was drawn. */
  function holdsUnfinished(place){
    const now=working.current;
    return isUnfinished(place,{project:now.project,rows:now.unsaved,typed:typedValues.typed(),formOpen:now.formOpen,shownFloorId:now.work.floor.id,
      isBegunOnShown:now.isBegun||heldOnMap.current.size>0});
  }
  const deleteHeading=()=>appRef.current?.querySelector('[data-delete-box] .delete-place-title');
  /** Shows `next` under the floor or building, with the focus on its heading, which a screen reader then reads. */
  function showDeletion(next){
    flushSync(()=>setDeletion(next));
    deleteHeading()?.focus();
  }
  function askDelete(item,id){
    if(deleting.current||!mayEdit)return;
    const why=keptAsLast(item,id)||(holdsUnfinished({item,id})?SHARED_PROJECT_MESSAGES.unsavedThere[item]:'');
    showDeletion(why?{item,id,phase:'said',title:why}:{item,id,phase:'asking'});
  }
  function confirmDelete(){
    if(!deletion||deleting.current||!mayEdit)return;
    const place={item:deletion.item,id:deletion.id};
    const name=placeName(project,place);
    // Someone else's deletion has come while the question was open (E06-REQ-56).
    if(queue.isOnDeleted(place)){showDeletion({...place,phase:'said',title:SHARED_PROJECT_MESSAGES.deletedAlready(name)});return}
    // Asked again: the question may have been open for a while.
    const version=queue.known(place)?.version;
    const why=keptAsLast(place.item,place.id)||(version===undefined||holdsUnfinished(place)?SHARED_PROJECT_MESSAGES.unsavedThere[place.item]:'');
    if(why){showDeletion({...place,phase:'said',title:why});return}
    deleting.current={...place,isAnswered:false};
    const isStarted=queue.deletePlace({...place,version},{
      mayStill:()=>working.current.mayEdit&&!holdsUnfinished(place),
      onState:()=>deletionWaits.current(place),
      onEnd:result=>void deletionEnded.current(place,name,result),
    });
    if(isStarted)showDeletion({...place,phase:'sending'});
    else deleting.current=null;
  }
  /** A request of the deletion got no answer. Said once: under the row, or where that cannot be seen as a message. */
  function noteNotKnown(place){
    if(deletion?.phase==='unknown')return;
    flushSync(()=>setDeletion({...place,phase:'unknown'}));
    if(!deleteHeading()?.checkVisibility())toast(SHARED_PROJECT_MESSAGES.notKnown(placeName(project,place)));
  }
  const deletionWaits=useRef(null);deletionWaits.current=noteNotKnown;
  /** Whether the focus is still with the deletion, so that it is moved with it: not where the person has gone on. */
  const isFocusWithDeletion=()=>{const at=document.activeElement;return !at||at===document.body||Boolean(at.closest('[data-delete-box]'))};
  /** The deletion has ended, as `result` of placeDeletion.js says; `name` is the one it had when it was sent. */
  async function endDeletion(place,name,result){
    let {kind}=result;
    const now=working.current,shownName=placeName(now.project,place)??name;
    // The news may say that it is gone where no answer of this request does.
    if(kind!=='deleted'&&kind!=='already'&&queue.isOnDeleted(place)){
      const record=now.places.find(one=>one.item===place.item&&one.id===place.id);
      kind=record&&isOwn(record)?'deleted':'already';
    }
    const isFocused=isFocusWithDeletion();
    if(kind!=='deleted'&&kind!=='already'){
      deleting.current=null;
      const said=kind==='held'?{title:SHARED_PROJECT_MESSAGES.unsavedThere[place.item]}:refusalLines(shownName,result);
      flushSync(()=>setDeletion({...place,phase:'said',...said}));
      queue.judgeNews();
      const heading=deleteHeading();
      if(isFocused&&heading?.checkVisibility())heading.focus();
      else toast(said.names?.length?SHARED_PROJECT_MESSAGES.notDeleted(shownName):said.title);
      return;
    }
    const key=focusAfter(now.project,now.places,place);
    deleting.current={...place,isAnswered:true};
    flushSync(()=>setDeletion(null));
    // The same way as the news of it (story 3): the page is marked, and what nothing needs is taken off.
    await queue.placeDeleted(place,kind==='deleted'?{by:{accountId:account.accountId,name:account.name,tokenName:null},at:new Date().toISOString()}:{});
    deleting.current=null;
    afterDeletion.current(place,{name:shownName,kind,key:isFocused?key:null});
  }
  const deletionEnded=useRef(null);deletionEnded.current=endDeletion;
  /** What follows once the page knows that it is gone: said once, the next floor, and the focus (E06-REQ-57, 58). */
  function followDeletion(place,{name,kind,key}){
    const now=working.current;
    const count=place.item==='floor'?rowsOn(now.unsaved,now.project,place).length:0;
    toast(SHARED_PROJECT_MESSAGES[kind==='deleted'?'deleted':'deletedAlready'](name)+(count?' '+SHARED_PROJECT_MESSAGES.notSavedCount(count):''));
    // The next floor, unless something has been begun meanwhile, which opening another would drop: the floor then stays,
    // with its line, until the person chooses. Nor where they chose a floor that is still being read: the last choice
    // counts (E06-REQ-14), and that floor is opened once it is there.
    const isBegun=now.busy||now.noteChanged||pointerHeld.current||heldOnMap.current.size>0||typedValues.typed().some(text=>text.of.floorId===place.id)
      ||Boolean(document.activeElement?.matches('input, textarea, select'));
    if(place.item==='floor'&&now.work.floor.id===place.id&&!chosen.current&&!isBegun){
      const next=floorAfter(now.project,now.places,id=>queue.isHeld({item:'floor',id}),place.id);
      if(next)selectFloor(next,{keepList:true});
    }
    if(key)flushSync(()=>setListFocus({key}));
  }
  const afterDeletion=useRef(null);afterDeletion.current=followDeletion;
  function removeFloor(id){
    if(project.floors.length<2)return;
    cancelImport();setModal(null);
    const next=project.floors.filter(f=>f.id!==id);
    setProject(p=>({...p,floors:p.floors.filter(f=>f.id!==id),activeFloorId:p.activeFloorId===id?next[0].id:p.activeFloorId}));
    if(id===floor.id){resetEditing();mapApi.current?.goTo(next[0].plan.lat,next[0].plan.lng,19)}
    toast('Floor and its equipment and routes removed.');
  }
  const place=(type,pos)=>{
    const meta=TYPE_META[type];if(!meta)return;
    const item=placementItem?.type===type?placementItem:EQUIPMENT_CATALOG.find(i=>i.type===type);
    const label=shared?undefined:nextDeviceLabel(allDevices,type,meta.prefix);
    // In a shared project two people may give one label, so the identity is random and the label the store's to give
    // (story 2.2): until it has, the one shown is a guess, marked as provisional. The guess is worked out as the device is
    // added (`withPlaced`), not from what the page last drew.
    const identity=shared?{id:randomUuid(),provisional:true}:{id:label},id=identity.id;
    const defaults={bearing:180,fov:72,range:28,height:3.2,lens:4,mounting:'',...item?.defaults};
    const device={...defaults,...identity,type,name:item?.name||'New '+meta.singular.toLowerCase(),catalogId:item?.id||'',model:item?.model||'Generic',lat:pos.lat,lng:pos.lng,notes:'',requirement:'',status:'proposed'};
    if(shared)setProject(p=>withPlaced(p,floor.id,device,meta.prefix,[...takenLabels.current.values()]));
    else setDevices(ds=>[...ds,device]);
    if(type==='camera')setAnalysisCameraId(id);
    setSelected({kind:'device',id});setCompactPanel('inspector');setTool('select');setChanged(true);setVisibleTypes(v=>({...v,[type]:true}));toast((shared?meta.singular:label)+' placed on '+floor.name+'.');
  };
  /** A text field of the chosen device. In a shared project what is typed is held until it is committed (sync/). */
  function deviceText(key,name,attributes,multiline=false){
    const {id}=currentDevice,value=currentDevice[key]||'';
    if(shared)return <SavedText key={id+':'+key} of={deviceItem(id)} name={name} value={value} multiline={multiline} onCommit={next=>changeDevice(id,{[key]:next},key)} {...attributes}/>;
    const Tag=multiline?'textarea':'input';
    return <Tag {...attributes} value={value} onChange={event=>changeDevice(id,{[key]:event.target.value},key)}/>;
  }
  function chooseCatalog(item){clearZoneDraft();setCoverageAreaDraft(null);setCoverageAreaError('');setBarrierDraft(null);setBarrierError('');setPlacementItem(item);setTool(item.type);setRouteDraft(null);setModal(null);setActiveTab('Design');setCompactPanel(null);toast('Click the map to place '+item.name+'.')}
  const connects=(route,id)=>route.fromDeviceId===id||route.toDeviceId===id;
  /** The routes that go with the device: in a shared project those that the store has nothing of. */
  const routesGoing=id=>routes.filter(route=>connects(route,id)&&!(shared&&queue.stored(routeItem(route.id))));
  // In a shared project only a device that the store has nothing of may be removed (E01-REQ-36), and nothing saved that
  // was pointed at it is deleted with it (`withoutDevice`).
  function removeDevice(id){
    if(shared&&!queue.isUnsent(deviceItem(id)))return;
    const device=devices.find(d=>d.id===id);
    const onIt=surveyNotes.filter(note=>note.anchor.kind==='device'&&note.anchor.deviceId===id);
    const stored=(item,objectId)=>shared?queue.stored({item,id:objectId}):null;
    const gone=routesGoing(id).length;
    const back=routes.some(route=>connects(route,id)&&stored('route',route.id))||onIt.some(note=>stored('note',note.id));
    const pinned=onIt.filter(note=>!stored('note',note.id)).length;
    // Asked of each route and note that the page has as the change is made: one may have been put back since it was drawn.
    updateFloor(floor.id, f => withoutDevice(f, device, stored));
    choose({kind:'plan'});setChanged(true);
    if(shared)toast('Device removed.'+(gone?' Its unsaved routes went with it.':'')+(pinned?' Survey notes kept at its last location.':'')+(back?' Its other routes and notes are back at their earlier devices or places.':''));
    else toast(pinned ? 'Device removed. Survey notes kept at its last location.' : 'Device and its connected routes removed.');
  }
  function changeRoute(id,partial){updateFloor(floor.id,f=>({...f,routes:f.routes.map(r=>r.id===id?{...r,...partial}:r)}));setChanged(true)}
  function startRoute(existing=null){
    if(devices.length<2){toast('Place at least two devices on this floor to connect a cable route.');return}
    rerouted.current=existing;
    clearZoneDraft();setCoverageAreaDraft(null);setCoverageAreaError('');setBarrierDraft(null);setBarrierError('');
    const target=devices.find(d=>d.id!==devices[0].id&&(d.type==='switch'||d.type==='cabinet'))||devices[1];
    setRouteDraft(existing?{...existing,via:[...existing.via]}:{name:'Cable route '+(routes.length+1),fromDeviceId:devices[0].id,toDeviceId:target.id,via:[],cableType:'cat6',slackPercent:10});
    setTool('route');setCompactPanel('inspector');setSelected({kind:'route'});setMeasurement(null);
  }
  function saveRoute(){
    if(!routeDraft||routeDraft.fromDeviceId===routeDraft.toDeviceId||!devices.some(d=>d.id===routeDraft.fromDeviceId)||!devices.some(d=>d.id===routeDraft.toDeviceId))return;
    const route={...routeDraft,id:routeDraft.id||(shared?randomUuid():makeId('route'))};
    // The store keeps no control character, which a pasted name may hold, as of a typed name of a saved route.
    if(shared)route.name=(route.name??'').replace(/\p{Cc}/gu,' ');
    // In a shared project only what was drawn anew goes on a route there is: the rest may have changed since.
    const drawn=shared&&routeDraft.id?editedFields(rerouted.current,route,route):route;
    updateFloor(floor.id,f=>({...f,routes:routeDraft.id?f.routes.map(r=>r.id===route.id?{...r,...drawn}:r):[...f.routes,route]}));
    setRouteDraft(null);setTool('select');setSelected({kind:'route',id:route.id});toast('Cable route '+savedText.toLowerCase()+'. Length and materials updated.');
  }
  function pickRoutePoint(point){
    if(routeDraft?.via.length>=ROUTE_WAYPOINTS_MAX){toast('Use up to '+ROUTE_WAYPOINTS_MAX+' waypoints for a route.');return;}
    setRouteDraft(d=>d?{...d,via:[...d.via,point]}:d);
  }
  function cancelRoute(){setRouteDraft(null);setTool('select');setSelected({kind:'plan'})}
  function startBarrier(kind,existing=null){
    clearZoneDraft();setCoverageAreaDraft(null);setCoverageAreaError('');setRouteDraft(null);setBarrierError('');setPlacementItem(null);setMeasurement(null);
    reshaped.current=existing;
    setBarrierDraft(existing?{...existing,points:existing.points.map(p=>({...p}))}:{name:(kind==='wall'?'Wall ':'Obstruction ')+(barriers.filter(b=>b.kind===kind).length+1),kind,points:[],height:kind==='wall'?3:2,enabled:true});
    setTool(kind);setCompactPanel('inspector');setSelected({kind:'barrier'});setShowCoverage(true);
  }
  function normalizeBarriers(next,id){
    // In a shared project only the one drawn: the others may be someone else's.
    if(shared){
      if(next.length>OBSTRUCTIONS_PER_FLOOR)throw new Error('A floor holds at most '+OBSTRUCTIONS_PER_FLOOR+' walls and obstructions.');
      return next.map(b=>b.id===id?editedBarrier(undefined,b):b);
    }
    return normalizeProject({...project,floors:project.floors.map(f=>f.id===floor.id?{...f,barriers:next}:f)},{allowLocalAssets:true}).floors.find(f=>f.id===floor.id).barriers;
  }
  // An edit of a wall of a shared project: only what was edited goes on the wall as it is by then, as a field that goes
  // away passes its value on after the page has changed. A wall that is gone stays gone.
  function editBarrier(before,after,more){
    const edited={...barrierEdit(before,after),...more};
    updateFloor(floor.id,f=>({...f,barriers:f.barriers.map(b=>b.id===before.id?{...b,...edited}:b)}));
  }
  function saveBarrier(){
    if(!barrierDraft)return;
    if(shared&&barrierDraft.id){
      try{editBarrier(reshaped.current,barrierDraft)}catch(error){setBarrierError(error.message||'Check the outline and try again.');return}
      finishBarrier(barrierDraft);return;
    }
    const barrier={...barrierDraft,id:barrierDraft.id||(shared?randomUuid():makeId('barrier'))};
    let next=barrierDraft.id?barriers.map(b=>b.id===barrier.id?barrier:b):[...barriers,barrier];
    try{next=normalizeBarriers(next,barrier.id)}catch(error){setBarrierError(error.message||'Check the outline and try again.');return}
    // In a shared project the new one alone, on the list as it is by then: a wall put back may not be drawn yet.
    updateFloor(floor.id,f=>({...f,barriers:shared?[...f.barriers,next.at(-1)]:next}));finishBarrier(barrier);
  }
  function finishBarrier(barrier){
    setBarrierDraft(null);setBarrierError('');setTool('select');setSelected({kind:'barrier',id:barrier.id});toast((barrier.kind==='wall'?'Wall':'Obstruction')+' '+savedText.toLowerCase()+'. Camera coverage updated.');
  }
  function changeBarrier(id,partial){
    if(shared){
      const before=barriers.find(b=>b.id===id);
      if(!before)return;
      // The name as it was typed, spaces too, but for a control character, which a pasted name may hold and the server refuses.
      const name=Object.hasOwn(partial,'name')?{name:partial.name.replace(/\p{Cc}/gu,' ')}:null;
      try{editBarrier(before,{...before,...partial},name)}catch(error){toast(error.message||'This outline is invalid.');updateFloor(floor.id,f=>({...f,barriers:[...f.barriers]}));return}
      setChanged(true);return;
    }
    let next=barriers.map(b=>b.id===id?{...b,...partial}:b);
    try{next=normalizeBarriers(next,id)}catch(error){toast(error.message||'This outline is invalid.');updateFloor(floor.id,f=>({...f,barriers:[...(f.barriers||[])]}));return}
    // Normalize geometry immediately, while keeping spaces the user is still typing.
    if(Object.hasOwn(partial,'name'))next=next.map(b=>b.id===id?{...b,name:partial.name}:b);
    updateFloor(floor.id,f=>({...f,barriers:next}));setChanged(true);
  }
  function cancelBarrier(){setBarrierDraft(null);setBarrierError('');setTool('select');setSelected({kind:'plan'})}
  function pickBarrierPoint(point){setBarrierDraft(d=>d?{...d,points:[...d.points,point]}:d);setBarrierError('')}
  function changeCoverageOverlay(value){
    setActiveZoneId(null);
    setDori(value);
    setShowCoverage(true);
    setVisibleTypes(types => types.camera ? types : {...types,camera:true});
  }
  function openCombinedCoverage(){
    setActiveZoneId(null);
    choose({kind:'coverage'});setCoverageMode('combined');setShowCoverage(true);setVisibleTypes(v=>({...v,camera:true}));
  }
  function startCoverageArea(){
    openCombinedCoverage();setCoverageAreaDraft({points:[]});setTool('coverage-area');setMeasurement(null);setPlacementItem(null);
  }
  function normalizeCoverageArea(points){
    // As for a wall: in a shared project only the one drawn, so that a device the store refuses does not stop it.
    if(shared)return normalizeArea({points});
    return normalizeProject({...project,floors:project.floors.map(f=>f.id===floor.id?{...f,coverageArea:{points}}:f)},{allowLocalAssets:true}).floors.find(f=>f.id===floor.id).coverageArea;
  }
  function saveCoverageArea(){
    if(!coverageAreaDraft)return;
    try{
      const area=normalizeCoverageArea(coverageAreaDraft.points);
      updateFloor(floor.id,f=>({...f,coverageArea:area}));setCoverageAreaDraft(null);setCoverageAreaError('');setTool('select');setSelected({kind:'coverage-area'});toast('Analysis area '+savedText.toLowerCase()+'. Combined coverage updated.');
    }catch(error){setCoverageAreaError(error.message||'Check the analysis area outline.');}
  }
  function changeCoverageArea(points){
    try{const area=normalizeCoverageArea(points);updateFloor(floor.id,f=>({...f,coverageArea:area}));setCoverageAreaError('');}
    catch(error){setCoverageAreaError(error.message||'Check the analysis area outline.');updateFloor(floor.id,f=>({...f,coverageArea:f.coverageArea?{...f.coverageArea}:null}));}
  }
  function cancelCoverageArea(){setCoverageAreaDraft(null);setCoverageAreaError('');setTool('select');setSelected({kind:'coverage'});}
  function pickCoverageAreaPoint(point){
    if(coverageAreaDraft?.points.length>=100){setCoverageAreaError('Use up to 100 corners for the analysis area.');return;}
    setCoverageAreaDraft(d=>d?{points:[...d.points,point]}:d);setCoverageAreaError('');
  }
  function clearZoneDraft() {
    setZoneDraft(null);
    setZoneError('');
  }

  function startZone(existing = null) {
    if (!existing && zones.length >= MAX_FLOOR_ZONES) {
      toast('This floor has reached the security zone limit.');
      return;
    }
    choose({ kind: 'zone', id: existing?.id });
    setTool('zone');
    setPlacementItem(null);
    setMeasurement(null);
    redrawnZone.current = existing;
    setZoneDraft(existing ? { ...existing, points: [] } : {
      id: shared ? randomUuid() : makeId('zone'), name: 'Zone ' + (zones.length + 1),
      type: 'other', targetLevel: null, targetPercent: 90, points: [],
    });
  }

  function pickZonePoint(point) {
    if (zoneDraft?.points.length >= 100) {
      setZoneError('Use up to 100 corners for this zone.');
      return;
    }
    setZoneDraft(draft => draft && { ...draft, points: [...draft.points, point] });
    setZoneError('');
  }

  function saveZone() {
    if (!zoneDraft) return;
    try {
      const zone = normalizeSecurityZone(zoneDraft);
      const before = redrawnZone.current;
      // In a shared project only what was changed goes on a zone there is, and one that is gone stays gone.
      const drawn = shared && before ? editedFields(before, zoneDraft, zone) : zone;
      updateFloor(floor.id, currentFloor => {
        const currentZones = currentFloor.zones ?? [];
        const nextZones = currentZones.some(item => item.id === zone.id)
          ? currentZones.map(item => item.id === zone.id ? { ...item, ...drawn } : item)
          : shared && before ? currentZones : [...currentZones, zone];
        return { ...currentFloor, zones: nextZones };
      });
      choose({ kind: 'zone', id: zone.id });
      toast('Security zone ' + savedText.toLowerCase() + '.');
    } catch (error) {
      setZoneError(error.message);
    }
  }

  function changeZone(id, partial) {
    const zone = zones.find(item => item.id === id);
    if (!zone) return;
    try {
      const next = normalizeSecurityZone({ ...zone, ...partial });
      // Preserve the outline reference for metadata-only changes.
      if (!partial.points) next.points = zone.points;
      // In a shared project only what was edited: the rest stays as another person or an agent saved it.
      const edited = shared ? Object.fromEntries(Object.keys(partial).map(key => [key, next[key]])) : next;
      updateFloor(floor.id, currentFloor => ({
        ...currentFloor, zones: currentFloor.zones.map(item => item.id === id ? { ...item, ...edited } : item),
      }));
      setZoneError('');
    } catch (error) {
      setZoneError(error.message);
      // Redraw the saved outline if an invalid vertex drag was rejected.
      updateFloor(floor.id, currentFloor => ({ ...currentFloor, zones: [...currentFloor.zones] }));
    }
  }

  function closeZoneReview() {
    setActiveZoneId(null);
    if (selected.kind === 'zone') choose({ kind: 'plan' });
  }

  function removeZone(zone) {
    updateFloor(floor.id, currentFloor => ({
      ...currentFloor, zones: currentFloor.zones.filter(item => item.id !== zone.id),
    }));
    closeZoneReview();
    toast('Security zone removed.');
  }

  function startSurveyPin() {
    if (surveyNotes.length >= SURVEY_LIMITS.notesPerFloor) {
      toast('This floor has reached the survey note limit.');
      return;
    }
    choose({ kind: 'plan' });
    setTool('survey');
    setCompactPanel(null);
    setMeasurement(null);
  }

  function createSurvey(anchor) {
    if (surveyNotes.length >= SURVEY_LIMITS.notesPerFloor) {
      toast('This floor has reached the survey note limit.');
      return;
    }
    const note = {
      id: shared ? randomUuid() : makeId('survey'), anchor, title: '', notes: '', measurements: [], photos: [],
    };
    choose({ kind: 'survey', id: note.id });
    setNewSurvey(note);
  }

  function locateSurvey(note) {
    const position = surveyPosition(note, devices);
    if (position) mapApi.current?.goTo(position.lat, position.lng, Math.max(19, mapApi.current?.getView?.().zoom ?? 19));
  }

  function closeSurvey(note) {
    choose(note.anchor.kind === 'device' ? { kind: 'device', id: note.anchor.deviceId } : { kind: 'plan' });
  }

  // `from` is the note as the form began with it: what the person changed is told from that, not from what is there now.
  function saveSurvey(draft,from) {
    let note = normalizeSurveyNote(draft, new Set(devices.map(device => device.id)));
    const before = surveyNotes.find(saved => saved.id === note.id);
    const existing = Boolean(before);
    // In a shared project only what was changed: the rest stays as another person or an agent saved it.
    if (shared && existing) note = { ...before, ...editedFields(from, draft, { ...note, measurements: keptLabels(note.measurements, draft.measurements, from.measurements) }) };
    if (!existing && surveyNotes.length >= SURVEY_LIMITS.notesPerFloor) throw new Error('This floor has reached the survey note limit.');
    const next = existing ? surveyNotes.map(saved => saved.id === note.id ? note : saved) : [...surveyNotes, note];
    // A shared project's notes hold no photo yet, so its other floors, loaded or not, add nothing to the limit.
    const photoChars = (shared ? [floor] : project.floors).reduce((sum, item) =>
      sum + surveyPhotoSize(item.id === floor.id ? next : item.surveyNotes ?? []), 0);
    if (photoChars > SURVEY_LIMITS.totalPhotoChars) throw new Error(SURVEY_PHOTO_LIMIT_MESSAGE);
    updateFloor(floor.id, currentFloor => ({ ...currentFloor, surveyNotes: next }));
    choose({ kind: 'survey', id: note.id });
    toast('Survey note ' + savedText.toLowerCase() + '.');
  }

  function removeSurvey(note) {
    // In a shared project only a note that the store has nothing of may be removed (E01-REQ-36).
    if (shared && !queue.isUnsent(noteItem(note.id))) return;
    updateFloor(floor.id, currentFloor => ({
      ...currentFloor, surveyNotes: currentFloor.surveyNotes.filter(item => item.id !== note.id),
    }));
    closeSurvey(note);
    toast('Survey note removed.');
  }
  function locateDevice(floorId,id){
    // Reached from windows that hold every floor, so the floor is shown at once.
    if(floorId!==floor.id&&!selectFloor(floorId,{placed:true}))return;
    const d=project.floors.find(f=>f.id===floorId)?.devices.find(d=>d.id===id);
    closeModal();choose({kind:'device',id});if(d?.type==='camera')setAnalysisCameraId(id);if(d)mapApi.current?.goTo(d.lat,d.lng,19);
  }
  useEffect(()=>{const escape=e=>{if(e.key==='Escape'){cancelImport();setNewSurvey(null);clearZoneDraft();setCoverageAreaDraft(null);setCoverageAreaError('');setTool('select');mapChoice.send({type:'close'});setModal(null);setAlignment(null);setAlignmentError('');setRouteDraft(null);setBarrierDraft(null);setBarrierError('')}};window.addEventListener('keydown',escape);return()=>{window.removeEventListener('keydown',escape);clearTimeout(toastTimer.current);importRequest.current.token+=1;importRequest.current.controller?.abort();importRequest.current.reader?.abort()}},[]);
  function setWidth(value){changePlan({width:value,height:plan.height*value/plan.width})}
  function nudge(east,north){changePlan({lat:plan.lat+north/111320,lng:plan.lng+east/(111320*Math.cos(plan.lat*Math.PI/180))})}
  function toggleLock(){changePlan({locked:!plan.locked});toast(plan.locked?'Alignment unlocked. Move the plan or adjust its corners.':'Alignment locked. Choose a device tool to place it on the map.')}
  /**
   * Puts the drawing just read from a file, `fresh`, of `size` in pixels, on the floor, and answers whether it is one
   * imported again: on a floor of a shared project whose placement says this file and page, and whose image is not on the
   * page, it takes the saved placement (E01-REQ-39).
   */
  function placeDrawing(fresh,size){
    if(!shared){setPlan(fresh);return false;}
    const drawing=keptDrawing(fresh);
    setPlan(current=>(isImportedAgain(current,drawing)?importedAgain(current,drawing.url,size):drawing));
    return isImportedAgain(working.current.plan,drawing);
  }
  async function importImage(file){
    if(alignment){toast('Finish or cancel alignment before importing a plan.');return;}
    if(!file)return;
    const token=cancelImport();
    if(fileInput.current)fileInput.current.value='';
    if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){if(file.size>50*1024*1024){toast('Choose a PDF smaller than 50 MB.');return;}setPdfFile(file);setPdfImportToken(token);setModal('pdf');return;}
    if(!/^image\/(png|jpeg|webp)$/.test(file.type)){toast('Choose a PDF, PNG, JPG, or WebP drawing.');return;}
    if(file.size>12*1024*1024){toast('Choose an image smaller than 12 MB.');return}
    setImportBusy(true);
    try {
      const url=await new Promise((resolve,reject)=>{const r=new FileReader();importRequest.current.reader=r;r.onload=()=>resolve(r.result);r.onerror=reject;r.onabort=()=>reject(new DOMException('Import canceled','AbortError'));r.readAsDataURL(file)});
      if(token!==importRequest.current.token)return;
      importRequest.current.reader=null;
      const dimensions=await new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve({width:im.naturalWidth,height:im.naturalHeight});im.onerror=reject;im.src=url});
      if(token!==importRequest.current.token)return;
      const center=mapApi.current?.getCenter()||plan;
      setAlignmentUndo(null);
      const again=placeDrawing({...INITIAL_PLAN,url,filename:file.name,name:planName(file.name),lat:center.lat,lng:center.lng,width:140,height:140*dimensions.height/dimensions.width,opacity:0.75,locked:false},dimensions);
      choose({kind:'plan'});setChanged(true);setModal(null);toast(again?IMPORTED_AGAIN:'Plan imported. Align it with the map, then lock its position.');
    } catch {if(token===importRequest.current.token)toast('That image could not be opened. Try a PNG or JPG.')}
    finally {if(token===importRequest.current.token){importRequest.current.reader=null;setImportBusy(false)}}
  }
  function importPdfPage(image,token){
    if(token!==importRequest.current.token)return;
    const center=mapApi.current?.getCenter()||plan;
    const width=Math.min(140,2000*image.width/image.height),height=width*image.height/image.width;
    if(width<5||height<1){toast('This sheet is too narrow for a site plan. Crop it to the drawing area and try again.');return;}
    const sourcePdf={filename:image.filename,pageNumber:image.pageNumber,pageCount:image.pageCount,pageLabel:image.pageLabel||String(image.pageNumber),widthPoints:image.widthPoints,heightPoints:image.heightPoints,rasterWidth:image.width,rasterHeight:image.height};
    cancelImport();
    setAlignmentUndo(null);
    const again=placeDrawing({...INITIAL_PLAN,url:image.url,name:planName(image.filename,sourcePdf),filename:image.filename+' · Page '+image.pageNumber,lat:center.lat,lng:center.lng,width,height,opacity:0.65,visible:true,locked:false,sourcePdf},image);
    choose({kind:'plan'});setMapStyle('satellite');setChanged(true);setModal(null);setPdfFile(null);
    toast(again?IMPORTED_AGAIN:'PDF page '+image.pageNumber+' imported. Use two-point alignment to match it to the building.');
  }
  function cancelImport(){
    const request=importRequest.current;
    request.token+=1;
    request.controller?.abort();request.controller=null;
    request.reader?.abort();request.reader=null;
    setImportBusy(false);setChoosingFile(false);setPdfFile(null);setPdfImportToken(null);
    return request.token;
  }
  async function openSamplePdf(){
    if(importBusy)return;
    const token=cancelImport(),abort=new AbortController();
    importRequest.current.controller=abort;
    setImportBusy(true);
    try {
      const response=await fetch('/assets/demo-campus-plans.pdf',{signal:abort.signal});
      if(abort.signal.aborted||token!==importRequest.current.token)return;
      if(!response.ok)throw new Error();
      const blob=await response.blob();
      if(abort.signal.aborted||token!==importRequest.current.token)return;
      const file=new File([blob],'Demo campus plans.pdf',{type:'application/pdf'});
      setPdfFile(file);setPdfImportToken(token);setModal('pdf');
    } catch {
      if(!abort.signal.aborted&&token===importRequest.current.token)toast('The sample PDF could not be opened. Choose a PDF from your computer.');
    } finally {
      if(token===importRequest.current.token){importRequest.current.controller=null;setImportBusy(false);}
    }
  }
  function downloadFile(content,type,filename){
    const url=URL.createObjectURL(new Blob([content],{type}));
    const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  /** `whole` is the project with every floor (`readEveryFloor`). */
  async function exportProject(whole){
    const portable=await exportPortableProject({...whole,revisions});
    const file=new Blob([JSON.stringify(portable,null,2)],{type:'application/json'});
    if(file.size>MAX_PROJECT_FILE_BYTES)throw new Error('This backup exceeds 100 MB. Remove unused revisions or reduce drawing and photo sizes, then export again.');
    downloadFile(file,'application/json',(whole.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')||'project')+'.physec.json');
    setChanged(false);toast(shared?'Project file exported.':'Project backup exported with saved revisions.');
  }
  function exportMaterials(whole){downloadFile(bomToCsv(buildBOM(whole),{priced:!shared}),'text/csv;charset=utf-8','materials.csv');toast('Bill of materials exported as CSV.')}
  async function importProject(file){
    if(!file)return;
    const token=cancelImport();
    if(projectInput.current)projectInput.current.value='';
    setImportBusy(true);
    try{
      if(file.size>MAX_PROJECT_FILE_BYTES)throw new Error('Project files must be under 100 MB.');
      const contents=await file.text();
      if(token!==importRequest.current.token)return;
      const restored=withoutMissingDrawings(normalizeProject(JSON.parse(contents),{labels:false}));
      cancelImport();
      replaceProject(restored);resetEditing();setChanged(false);setModal(null);setActiveTab('Design');
      const f=restored.floors.find(f=>f.id===restored.activeFloorId)||restored.floors[0];mapApi.current?.goTo(f.plan.lat,f.plan.lng,19);
      toast('Project restored with '+restored.floors.length+' floors.');
    }catch(cause){if(token===importRequest.current.token)toast(cause.message||'This is not a supported PhySec project file.')}
    finally{if(token===importRequest.current.token)setImportBusy(false)}
  }
  // `style` is the own map's kind; Google's map opens in the kind that is chosen then.
  function chooseOwnMap(style){setMapStyle(style);mapChoice.send({type:'chooseOwn'});}
  function chooseGoogleMap(){mapChoice.send({type:'chooseGoogle'});}
  function toggleSourceMenu(){mapChoice.send({type:sourceMenu?'close':'open'});}
  // A place that was found moves the view and nothing else: the tool, the selection and everything begun stay (version 6
  // story 2.7, E07-REQ-35). On a phone the open panel closes, so that the map can be seen.
  function locateProperty(place){mapApi.current?.goTo(place.lat,place.lng,19);setCompactPanel(null);}
  function bringPlanTo(place){
    if(plan.locked){toast('Unlock alignment before moving your plan.');return;}
    changePlan({lat:place.lat,lng:place.lng,visible:true,opacity:0.5});
    choose({kind:'plan'});
    toast('Plan moved here at 50% opacity. Rotate and resize it to match the building. Devices keep their coordinates.');
  }
  const isGoogleShown=mapView.shown==='google';
  const basemapLabel=isGoogleShown?MAP_TEXT.name:mapStyle==='satellite'?'USGS Imagery':'OpenStreetMap';
  // Each takes its own button away: the focus goes to the button of the list of maps.
  function offerForPictures(line){
    sourceOpener.current?.focus();
    if(line==='street')mapChoice.send({type:'open'});else chooseOwnMap('street');
  }
  function dismissPictures(source){sourceOpener.current?.focus();mapPictures.send({type:'dismiss',source});}
  const openNav=tab=>{setActiveTab(tab);if(tab!=='Design')setModal(tab.toLowerCase())};
  const closeModal=()=>{cancelImport();setModal(null);setActiveTab('Design')};
  const exportAction=whole=>exportProject(whole).catch(cause=>toast(cause.message || 'Export failed. Please try again.'));
  const openExport=()=>setModal('export');
  const openProjectFile=()=>{if(shared)setModal('open-file');else projectInput.current?.click()};
  // A shape, a path or an area being drawn, or an alignment being made.
  const drawing = Boolean(alignment || routeDraft || barrierDraft || zoneDraft || coverageAreaDraft);
  const historyLocked = drawing || Boolean(newSurvey || importBusy);
  // The item whose properties are shown, in the order the inspector chooses them; null for one not yet drawn.
  const shownItem=!shared?null:alignment?drawingItem
    :currentSurvey?(newSurvey?null:noteItem(currentSurvey.id))
    :currentZone?(currentZone.id?zoneItem(currentZone.id):null)
    :(selected.kind==='coverage'||selected.kind==='coverage-area'||coverageAreaDraft)?analysisItem
    :currentBarrier?barrierItem(currentBarrier.id):currentRoute?routeItem(currentRoute.id):currentDevice?deviceItem(currentDevice.id):drawingItem;
  const shownKey=shownItem&&itemKey(shownItem);
  useLayoutEffect(() => { working.current = { mayEdit, onRole, roleMark, busy: historyLocked || Boolean(modal) || tool === 'ruler' || choosingFile || Boolean(comparing), plan, onSessionLost, project, noteChanged, isBegun: historyLocked || noteChanged || choosingFile || modal === 'import' || modal === 'pdf', shownKey, places, formOpen, unsaved: unsavedItems,
    // What a drawing or a form on the page has begun to change.
    // An area or an alignment on the floor; and a window that a drawing is being chosen in, which will replace its placement.
    openKeys: [barrierDraft && itemKey(barrierItem(barrierDraft.id)), routeDraft && itemKey(routeItem(routeDraft.id)), zoneDraft && itemKey(zoneItem(zoneDraft.id)),
      coverageAreaDraft && itemKey(analysisItem), (alignment || modal === 'import' || modal === 'pdf' || importBusy || choosingFile) && itemKey(drawingItem)],
    work: { floor, tool, selected, placementItem, activeZoneId, measurement, analysisCameraId, alignmentUndo } }; });
  // After the effect above, which says whether the person may edit. The queue is given an edit before the page is painted
  // with it, so that no page reads "Saved" beside an edit that is not.
  useLayoutEffect(()=>{queue?.take(project)},[queue,project]);
  /** The project as the page last drew it, or null once the page is gone (`showDrawn`). */
  const drawn=useRef(null);
  useLayoutEffect(()=>{drawn.current=project},[project]);
  useLayoutEffect(()=>()=>{drawn.current=null},[]);
  // What leaving a shared project's page would lose (version 6 story 2.3), told as the page is painted with it.
  const lost=wouldBeLost({unsaved:unsavedItems,drawing,noteChanged,typedName});
  useLayoutEffect(()=>{if(shared)onWork?.(lost)},[lost.edits,lost.unfinished]);
  useLayoutEffect(()=>()=>onWork?.(NOTHING_LOST),[]);
  useEffect(()=>{if(!queue)return;queue.open();return()=>queue.close()},[queue]);
  // As of when the page knows the project: its reading, and then each check that it took in whole, one that brought
  // nothing too (version 6 story 2.4, E04-REQ-38). An edit kept since may be of what it does not have. Those who hear of
  // news are told after each such check.
  const readAt=useRef(shared?.readAt??Date.now());
  const newsHeard=useRef(new Set());
  const onNewsTaken=useCallback(listener=>{newsHeard.current.add(listener);return()=>newsHeard.current.delete(listener)},[]);
  // What a check says others have changed goes into the queue, a whole answer in one step (version 6 story 2.4, story 2).
  useEffect(()=>queue?onNews?.((operations,askedAt)=>{
    const taken=queue.takeNews(operations);
    if(taken&&askedAt)readAt.current=askedAt;
    if(taken)for(const listener of newsHeard.current)listener();
    return taken;
  }):undefined,[queue,onNews]);
  // How the page's unsaved edits are had as it goes for another account (version 6 story 2.3, E03-REQ-22): the queue stops
  // first, so that nothing more is sent, then each typed value is taken as if its field were left, and the queue and the
  // typed values say what they hold. `release` has the page go on, the account being back.
  useEffect(()=>shared?onKeeper?.({
    gather(){
      queue.close();
      flushSync(()=>typedValues.leaveAll());
      return {projectId:shared.id,edits:editsToKeep(queue,typedValues)};
    },
    release(){queue.open();queue.resume()},
  }):undefined,[queue]);
  // Whether the page is connected (version 6 story 2.3, E03-REQ-06 to 09), and what waits is tried at once when the network
  // is back or the page is shown again. A shared project's alone: the other has no server to reach.
  const [connection]=useState(()=>shared?createConnection(window):null);
  const isDown=useSyncExternalStore(connection?.subscribe??NEVER_CHANGES,connection?.isDown??NOT_DOWN);
  // The one line that says the page is not kept up to date, or that its entries wait (E04-REQ-10, 12, 14).
  const keptUpLine=keptUpToDateLine({isFailed:pageFailed,isDown,holdsEntries:saveStatusShown,upkeep});
  useEffect(()=>{
    if(!queue)return undefined;
    connection.open();
    const ends=[watchUnanswered(queue.isUnanswered),onBack(()=>{
      // In a task of its own, so that the page's own reading of the session, which the same event starts, is under way for
      // the queue to join (E03-REQ-09).
      setTimeout(()=>queue.tryNow());
    })];
    // Back on the page: what could not be looked for in the project is, with the next check that is answered.
    // By an answered check alone, on purpose: a return sends one at once, and where none is answered the page says so.
    const returned=()=>queue.lookAtOnce();
    window.addEventListener('focus',returned);
    return()=>{window.removeEventListener('focus',returned);for(const end of ends)end();connection.close()};
  },[queue,connection]);
  // What was not saved when the role went stays as it is when the role is back: it waits for "Save again" (version 6 story
  // 2.3, E03-REQ-12, 13).
  useEffect(()=>{if(!queue)return;if(mayEdit)queue.resume();else queue.mayEditChanged()},[queue,mayEdit]);
  // "Put back" (version 6 story 2.3, story 7): the kept edits `rows` become the page's own unsaved edits, and are saved as
  // any other. `take(refs)` takes them out of the browser and answers those it took. All of it is done at once, so that
  // each edit is at every moment in the browser or on the page (account/putBack.js). Null for a person who may not edit, and
  // once the page has failed.
  function keptPage(){
    const now=working.current;
    // What the page is editing of an item and the queue has not heard of: a typed value, a shape, a note's form.
    const busy=of=>queue.isUnsaved(of)||(!ITEM_KINDS[of.item].isName&&(typedValues.holds(of)||now.openKeys.includes(itemKey(of))||(now.noteChanged&&editedNote.current===of.id)));
    return putBackPage({project:now.project,queue,busy,openedAt:readAt.current});
  }
  // "Put back" reads the floors of the kept edits first (version 6 story 2.6, E06-REQ-27): null where all are loaded,
  // else `{ done, cancel }`, `done` resolving once each floor is loaded or cannot be.
  function loadKeptFloors(rows){
    const unloaded=new Set(floorsNotLoaded(working.current.project));
    const ids=[...new Set(rows.filter(({edit})=>!ITEM_KINDS[edit.item].isName&&unloaded.has(edit.floorId)&&!queue.isOnDeleted({item:'floor',id:edit.floorId})).map(({edit})=>edit.floorId))];
    if(!ids.length)return null;
    let settle,end=()=>{};
    const done=new Promise(resolve=>{settle=resolve});
    const left=new Set(ids);
    end=floorLine.need(ids,floorId=>{left.delete(floorId);if(!left.size)settle()});
    return {done,cancel(){end();settle()}};
  }
  // The change, drawn at once; it throws where the page could not draw it. A failure while React draws does not come back
  // from `flushSync`: the page is then gone, or stands as it was.
  function showDrawn(update){
    const before=drawn.current;
    flushSync(()=>setProject(update));
    if(!drawn.current||drawn.current===before)throw new Error('The page could not draw what was put back.');
  }
  function putBack(rows,take,hold){
    const now=working.current;
    // Asked of the queue: a press that waited for the session runs with what the page had when it was made.
    if(!shared||!now.mayEdit||queue.hasFailed())return null;
    return putBackKept({rows,page:keptPage(),take,hold,queue,change:showDrawn,plan:createBlankPlan(mapApi.current?.getCenter()||now.plan),taken:[...takenLabels.current.values()]});
  }
  // The typed values first: the queue then sends each item once, with them.
  function saveAgain(){typedValues.takeUp();queue.sendAgain()}
  // While edits are held for the role that went, a check that is answered has the queue look again for those it could
  // not look for in the project (E03-REQ-39). A check sends nothing (E04-REQ-13).
  const holdsMarked=[...unsavedItems.values()].some(row=>row.marked);
  useEffect(()=>{
    if(!holdsMarked||!onChecked)return undefined;
    return onChecked(()=>queue.lookAgain());
  },[holdsMarked,onChecked]);
  // A session found ended with edits unsaved: a reading of the project says whether a deactivation ended it, and then the
  // dialog offers them (E03-REQ-18). One that could not say is made again when the page is back.
  // Not while the list is barred: the session may then be another account's, and the answer would be taken for this one's.
  const {host:accessListHost,isBarred,sayDeactivated}=useContext(AccessListHost);
  // Why it ended is the dialog's own (projects/whyEnded.js).
  const [why,tellWhy]=useReducer(whyStep,WHY.UNKNOWN);
  useEffect(()=>{if(!ended)tellWhy({type:'closed'})},[ended]);
  const deactivated=ended&&why===WHY.DEACTIVATED;
  // The session-ended dialog asks a deactivated person for no sign-in; not while the session may be another's (INV-1).
  const isSaidDeactivated=Boolean(shared&&deactivated&&!isBarred);
  useEffect(()=>{
    if(!isSaidDeactivated)return undefined;
    sayDeactivated?.(true);
    return ()=>sayDeactivated?.(false);
  },[isSaidDeactivated]);
  const isAskingWhy=ended&&!isBarred&&!deactivated&&unsavedItems.size>0;
  useEffect(()=>{
    if(!isAskingWhy||!onReadRole)return undefined;
    // One that could not say is made again after a while: a person who stays on the page has no other way to the list.
    let isTold=false,isLeft=false,tries=0;
    const wait=createWait();
    const ask=()=>{if(isTold||isLeft)return;tellWhy({type:'asked'});onReadRole({anew:true,isWanted:()=>!isLeft}).then(outcome=>{
      if(!isLeft)tellWhy({type:'answered',outcome});
      isTold||=outcome?.kind==='signedOut';
      if(!isTold&&!isLeft)wait.after(waitAfter(tries++),ask);
    })};
    ask();
    const leave=onBack(ask);
    window.addEventListener('focus',ask);
    return()=>{isLeft=true;wait.drop();leave();window.removeEventListener('focus',ask)};
  },[isAskingWhy,onReadRole]);
  // What was told of an edit goes from the dialog with the list, as it names the item (INV-1).
  // And when the list is back, what was told before it went is not said again.
  useEffect(()=>{setUnsavedNews(null)},[isBarred]);
  // A text kept of an item that has since been removed has nowhere to go.
  useEffect(()=>{typedValues?.prune(of=>!isOnlyOne(of.item)&&!itemOf(project,of))},[typedValues,project]);
  // The computer's file window may be open from the input's `click` until a file comes or the window is dismissed. React
  // hears `cancel` of a dialog alone, so the input is listened to itself.
  const chooserRef=useCallback(input=>{
    const end=()=>setChoosingFile(false);
    fileInput.current=input;input.addEventListener('cancel',end);
    return()=>{input.removeEventListener('cancel',end);fileInput.current=null;end()};
  },[]);
  // Something begun may have ended with no edit: what a colleague changed meanwhile is then shown (E04-REQ-25). After
  // the queue has been given the project, so that an edit it did end with is there first.
  // So may what kept a deleted floor on the page have: another floor is shown, or its name's form is closed.
  useEffect(()=>{queue?.judgeNews()},[queue,typedRows,noteChanged,shownKey,barrierDraft,routeDraft,zoneDraft,coverageAreaDraft,alignment,modal,importBusy,choosingFile,floor.id,formOpen]);
  // The person is back: a dialog over the page has closed, and the project was read again or could not be. The same person
  // is signed in again, or has set up two-step verification. Nothing else has the queue go on for a reading or a check.
  useEffect(()=>{queue?.resume()},[queue,backTimes]);
  // An edit that is refused or not answered is told to a screen reader; typing, saving and saved are not (story 2.2). An
  // open window or dialog makes the page behind it silent, so the line goes into the one on top then: a window of this page
  // (`Modal`), or a dialog over it, such as My account (modalLayer.js). It stays there, and is not said again on the page.
  const [unsavedNews,setUnsavedNews]=useState(null),toldUnsaved=useRef(new Map());
  // An item is told of once for each reason it has, with the number that the header shows then; the line goes when either
  // is no longer so.
  useEffect(()=>{
    const reasons=new Map([...plainItems].map(([key,row])=>[key,standingReasons(row).join(' ')]).filter(([,reason])=>reason));
    // A text that is kept as the role goes comes a moment after the edits, which have told why: told by itself only when alone.
    const toldBefore=toldUnsaved.current,toldWhy=new Set(toldBefore.values());
    const more=new Map([...unsavedItems].filter(([key,row])=>reasons.has(key)&&reasons.get(key)!==toldBefore.get(key)&&!(row.typed.length&&toldWhy.has(reasons.get(key)))));
    toldUnsaved.current=reasons;
    const {state,count}=projectState(unsavedItems);
    // The comparison that is open tells of its own item itself (version 6 story 2.5, E05-REQ-18).
    if(comparing)more.delete(itemKey(comparing));
    const text=more.size?saveStateText({state,count})+'. '+newsText(listed(more,project)):'';
    const stands=news=>news.count===count&&[...news.reasons].every(([key,reason])=>reasons.get(key)===reason);
    setUnsavedNews(before=>text?{count,text,reasons:new Map([...more.keys()].map(key=>[key,reasons.get(key)])),host:statusPlace()??windowNoticeHost,number:(before?.number??0)+1}:before&&stands(before)?before:null);
  },[unsavedItems]);
  // The window of a deleted floor or building ends with what it lists.
  useEffect(()=>{if(modal==='deleted'&&deletedPlace&&!rowsOn(unsavedItems,project,deletedPlace).length)setModal(null)},[modal,deletedPlace,unsavedItems]);
  // The comparison of an item in conflict (version 6 story 2.5): the page keeps which item it is of, and nothing of its
  // values, which are read from the queue at each drawing. `compareSeen` is what was last shown.
  const [comparing,setComparing]=useState(null),compareFrom=useRef(null),compareSeen=useRef(null);
  // Not while the list is barred, as another account may be signed in (E05-REQ-20): nothing of it is on the page then, and
  // it is there again only for the person's own session, as the page is reloaded for another's.
  const compared=comparing&&!isBarred?queue.comparing(comparing):null;
  function openCompare(of,from){
    // A deleted floor's or building's name, or its drawing's place, is not compared: the window of what is not saved there.
    const deleted=placeGivingUp(of);
    if(deleted){showDeleted(deleted.item,deleted.id);return}
    compareFrom.current=from;compareSeen.current=null;setComparing({item:of.item,id:of.id});
  }
  // The comparison that a press has ended, so that the effect below says nothing of its own of it.
  const chosenOf=useRef(null),[,drawAgain]=useState(0);
  /**
   * A press in the comparison (version 6 story 2.5, E05-REQ-24 to 35): the queue does it, or says why not. `shown` is what
   * the panel was drawn with, and the press names that, not what the queue has by now.
   */
  function pressCompare(shown,use,{name,floorId}){
    const of=comparing,added=use.addAgain?randomUuid():null;
    chosenOf.current=of;
    const made=queue.choose(of,shown,added?{addAs:added}:use);
    if(made.refused){chosenOf.current=null;drawAgain(n=>n+1);return made.refused}
    // Closed first: the focus then finds what is on the page without the conflict.
    closeCompare();
    // A page that failed says so itself, and nothing may be said to have become of the item.
    if(made.isFailed)return;
    toast(name+(added?' was added again.':use.isLetGo?' was let go.':use.isDelete?' is being deleted.':made.isSent?': your choices are being saved.':' is shown as saved.'));
    // The new item is selected, on its floor; not over something begun that choosing would drop: a drawing, a note's form,
    // a measurement or a tool in the hand.
    if(added&&!historyLocked&&!noteChanged&&tool==='select'){
      if(floorId===floor.id||selectFloor(floorId))choose(ITEM_KINDS[of.item].select(added));
    }
  }
  /** What a "Compare" of `of`, or of the item shown, does; null where that is not in conflict (CompareButton.jsx). */
  function compareOf(of=shownItem){
    return of&&unsavedItems.get(itemKey(of))?.state===CONFLICT?from=>openCompare(of,from):null;
  }
  // To where it was opened from, or else to the save status; in an open window, which makes the header inert, to its own.
  function focusBack(){
    const from=compareFrom.current;
    (from?.isConnected?from:document.querySelector('dialog.modal[open] button')??document.querySelector('.save-status')??viewOnlyMark.current)?.focus();
  }
  function closeCompare(){flushSync(()=>setComparing(null));focusBack()}
  // The conflict is over: the panel is gone, and says why where the item is saved.
  useEffect(()=>{
    if(!comparing||isBarred||chosenOf.current===comparing)return;
    if(compared){compareSeen.current=compared;return}
    // Its floor or building was deleted while it was open: the window of that place takes over, which says so.
    if(isGivenUpThere(comparing)){
      const record=placeGivingUp(comparing);
      // Not yet drawn as deleted: at the next drawing.
      if(!record)return;
      setComparing(null);
      focusBack();
      showDeleted(record.item,record.id);
      return;
    }
    setComparing(null);
    if(!queue.isUnsaved(comparing)){
      const seen=compareSeen.current,now=itemOf(project,comparing)?.object;
      // The person's own values as they were: then it is the saved ones that came to be the same.
      const bySomeone=seen&&now&&sameDesignValue(ITEM_KINDS[comparing.item].values(now),seen.mine);
      // Gone from the page: both deleted it.
      toast(bySomeone?'This is saved now: the same values were saved by someone else.':now?'This is saved now.':'This is deleted now: someone else deleted it too.');
    }
    focusBack();
  });
  // What is said of another's change (version 6 story 2.4, E04-REQ-30 to 35). Not while the list is barred, as it names
  // items; what was said before stays said once it is back.
  const nameOfItem=of=>{const{kind,name,spoken}=ITEM_KINDS[of.item].about(itemOf(project,of)?.object??{});return spoken??(name?.trim()||kind)};
  const theirLines=!shared||isBarred?[]:colleagueLines({waiting:newsWaiting,told:toldSelected,shown:shownKey,unsaved:unsavedItems,me:account?.accountId,nameOf:nameOfItem,timeText:dateTimeText});
  // Under the heading of the item shown, and beside an item's row in a window, there only while its news waits.
  const theirText=key=>theirLines.find(line=>key?line.key===key&&line.waits:line.key===shownKey)?.text;
  const lineIds=theirLines.map(line=>line.id).join('\n');
  useEffect(()=>{if(toldSelected&&(toldSelected.key!==shownKey||(!toldSelected.gone&&unsavedItems.has(toldSelected.key))))setToldSelected(null)},[toldSelected,shownKey,unsavedItems]);
  // Each line is told once. Where it stands under the item's heading and can be seen, to a screen reader alone; else in
  // the short message at the top, or, under a dialog that has a place of its own, there. It goes when its line does.
  const saidLines=useRef(new Set()),saidToast=useRef(null),saidNumber=useRef(0);
  const [theirNews,setTheirNews]=useState(null);
  useEffect(()=>{
    const stands=new Set(theirLines.map(line=>line.id)),gone=said=>said&&!said.ids.every(id=>stands.has(id));
    if(gone(saidToast.current)){const{text}=saidToast.current;setNotice(shown=>shown===text?'':shown);saidToast.current=null}
    setTheirNews(news=>gone(news)?null:news);
    if(isBarred)return;
    const fresh=theirLines.filter(line=>!saidLines.current.has(line.id));
    saidLines.current=stands;
    if(!fresh.length)return;
    const said={ids:fresh.map(line=>line.id),text:fresh.map(line=>line.spoken).join(' ')},host=statusPlace();
    if(host||(fresh.every(line=>line.key===shownKey)&&isSeen(document.querySelector('.inspector .colleague-line'))))setTheirNews({...said,host,number:++saidNumber.current});
    else{toast(said.text);saidToast.current=said}
  },[lineIds,isBarred]);
  // "Undo last alignment" would write the earlier place over another's (E04-REQ-37): gone also while their change of the
  // drawing waits, or is kept beside an edit of it.
  useEffect(()=>{
    if(alignmentUndo&&(unsavedItems.get(itemKey(drawingItem))?.by||newsWaiting.some(news=>itemKey(news)===itemKey(drawingItem)))){setAlignmentUndo(null);setByOthers({alignmentUndo:null})}
  },[alignmentUndo,unsavedItems,newsWaiting]);
  // The text of an item in that list, to be copied (version 6 story 2.3, E03-REQ-16), as things stand when it is asked.
  // Of the devices that the page has: one on a floor that is not loaded is not known here, which is not said to be gone.
  const deviceById=id=>project.floors.filter(isLoaded).flatMap(each=>each.devices).find(each=>each.id===id)??null;
  const labelInProject=id=>{const device=deviceById(id);return device?deviceLabel(device):null};
  const compareRow=compared&&listed(unsavedItems,project).find(row=>row.key===itemKey(comparing));
  const comparePanel=compareRow&&<ComparePanel key={compareRow.key} item={comparing.item} about={compareRow} data={compared} me={account?.accountId} timeText={dateTimeText}
    device={labelInProject} place={deviceById} mayChoose={mayEdit&&!queue.isStopped('access')} mayAddAgain={!queue.isOnDeleted(comparing)} onClose={closeCompare}
    // A text kept since the role was lost is no edit yet, and nothing takes it in by itself.
    inUseLine={typedValues.typed().some(text=>text.isKept&&itemKey(text.of)===compareRow.key)?'First choose \u201cSave again\u201d in the list of unsaved items, or type the value again: a text that you typed is not taken in yet.':undefined}
    isInUse={()=>queue.inUse(comparing)} onPress={(shown,use)=>pressCompare(shown,use,{name:compareRow.name,floorId:compareRow.row.floorId})}/>;
  function textOfUnsaved({row,kind,name,place,reasons}){
    const saved={...queue.unsaved(row),typed:typedValues.texts(row)};
    return unsavedText({item:row.item,kind,name,place,reasons,...saved},labelInProject);
  }
  // Choosing an item in the list of the save status: its floor, with it selected and its properties' heading in focus; for a
  // building's or a floor's name the list of floors with its form, the floor shown staying, so that a drawing under way
  // goes on (E03-REQ-45); for one that is deleted its floor alone. The focus else stays on the status.
  const [wentTo,setWentTo]=useState(null);
  function goToUnsaved(row){
    const deleted=placeGivingUp(row);
    if(deleted){showDeleted(deleted.item,deleted.id);return}
    const {floorId,select,at,inList,buildingId}=placeOf(row,project);
    if(inList){
      setCompactPanel('project');
      // While an alignment is being made the list of floors takes nothing.
      setWentTo({reveal:{buildingId,form:mayEdit&&!alignment?{item:row.item,id:row.id}:undefined}});
      return;
    }
    // The capacity settings are edited in their window.
    if(select?.kind==='capacity'){openNav('Capacity');return}
    // A new floor that the store does not have yet cannot be opened: its row in the list, which says so (version 6 story
    // 2.6, part 5: a floor added again has items on it).
    if(floorId&&shared&&floorId!==floor.id&&!queue.isHeld({item:'floor',id:floorId})){
      setCompactPanel('project');
      setWentTo({reveal:{buildingId:project.floors.find(f=>f.id===floorId)?.buildingId}});
      setListFocus({key:'floor '+floorId});
      return;
    }
    // What is not saved is on a floor that is loaded.
    if(floorId&&!selectFloor(floorId,{placed:Boolean(at)}))return;
    choose(select??{kind:'plan'});
    // A floor's analysis settings are with the combined coverage's properties.
    if(select?.kind==='coverage')openCombinedCoverage();
    // Of another floor, `choose` does not know yet that it is a camera.
    if(select?.kind==='device')setAnalysisCameraId(select.id);
    if(!select)setCompactPanel(null);
    else if(at)mapApi.current?.goTo(at.lat,at.lng,19);
    if(select)setWentTo({});
  }
  useEffect(()=>{if(wentTo&&!wentTo.reveal)document.querySelector('.inspector :is(h1,h2)[tabindex]')?.focus()},[wentTo]);

  // A person who becomes a Viewer while the project is open: what they had half done ends, and the design stays as it is.
  const viewOnlyMark=useRef(null),couldEdit=useRef(mayEdit);
  // Asked while the mark is still there: as the role comes back it goes, and the focus it had would fall to the page.
  const markHadFocus=useRef(false);
  if(mayEdit&&!couldEdit.current)markHadFocus.current=document.activeElement===viewOnlyMark.current;
  const [editingEnded,setEditingEnded]=useState(0);
  useLayoutEffect(()=>{
    if(couldEdit.current===mayEdit)return;
    couldEdit.current=mayEdit;
    if(mayEdit){if(markHadFocus.current)appRef.current?.querySelector('.save-status')?.focus();return}
    cancelImport();
    if(EDITING_WINDOWS.includes(modal)){setModal(null);setActiveTab('Design');}
    const kept=routeDraft?{kind:'route',id:routeDraft.id}:barrierDraft?{kind:'barrier',id:barrierDraft.id}:null;
    if(kept)setSelected(kept.id?kept:{kind:'plan'});
    else if(newSurvey?.anchor.kind==='device')setSelected({kind:'device',id:newSurvey.anchor.deviceId});
    else if(newSurvey||(zoneDraft&&!activeZone))setSelected({kind:'plan'});
    setNewSurvey(null);clearZoneDraft();setCoverageAreaDraft(null);setCoverageAreaError('');setRouteDraft(null);setBarrierDraft(null);setBarrierError('');
    setAlignment(null);setAlignmentError('');setAlignmentUndo(null);setPlacementItem(null);
    if(tool!=='ruler')setTool('select');
    const back=putBackNames.current;
    toast(SHARED_PROJECT_MESSAGES.becameViewOnly+(back.length?' '+SHARED_PROJECT_MESSAGES.putBack(back):''));
    putBackNames.current=back;
    setEditingEnded(count=>count+1);
  },[mayEdit]);
  // The focus, when it was on something that is gone: to the open window, or to the mark that says why.
  useEffect(()=>{
    if(!editingEnded||document.activeElement!==document.body)return;
    (document.querySelector('dialog.modal[open] button')??viewOnlyMark.current)?.focus({preventScroll:true});
  },[editingEnded]);

  function centerOnDesign(design) {
    const target = design.floors.find(item => item.id === design.activeFloorId);
    if (target) mapApi.current?.goTo(target.plan.lat, target.plan.lng, 19);
  }

  function travelHistory(direction) {
    const target = direction === 'undo' ? undoTarget : redoTarget;
    if (!canUndo || !target || historyLocked || modal) return;
    if (direction === 'undo') undo();
    else redo();
    setAlignmentUndo(null);
    const nextFloor = target.floors.find(item => item.id === floor.id);
    if (target.activeFloorId !== floor.id || !nextFloor) {
      resetEditing();
      setCompactPanel(null);
      centerOnDesign(target);
    } else {
      const collection = { device: nextFloor.devices, route: nextFloor.routes, barrier: nextFloor.barriers,
        zone: nextFloor.zones, survey: nextFloor.surveyNotes }[selected.kind];
      if (selected.id && !collection?.some(item => item.id === selected.id)) choose({ kind: 'plan' });
      if (activeZoneId && !nextFloor.zones?.some(zone => zone.id === activeZoneId)) setActiveZoneId(null);
    }
    setChanged(true);
    toast(direction === 'undo' ? 'Edit undone.' : 'Edit redone.');
  }

  useEffect(() => {
    function handleHistoryShortcut(event) {
      if (!canUndo || event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey) || event.repeat ||
        event.target?.closest?.('input, textarea, select, [contenteditable], [role="textbox"]') || historyLocked || modal) return;
      const key = event.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      event.preventDefault();
      travelHistory(key === 'y' || event.shiftKey ? 'redo' : 'undo');
    }
    window.addEventListener('keydown', handleHistoryShortcut);
    return () => window.removeEventListener('keydown', handleHistoryShortcut);
  });

  function restoreRevision(revision) {
    if (historyLocked) return;
    // No building or floor is deleted or renamed by a restore (version 6 story 2.6, E06-REQ-60).
    const { design, isRenumbered } = restoredDesign(project, revision.design);
    if (sameDesignValue(project, design)) {
      toast('This revision matches the working draft.');
      return;
    }
    // What stays and what comes back may be more together than a project holds, which could then not be opened again.
    try { normalizeProject(design, { allowLocalAssets: true }); } catch (cause) {
      toast('Not restored: with what was added since, ' + (cause?.message || 'the project would be too large.'));
      return;
    }
    setProject(design);
    resetEditing();
    setCompactPanel(null);
    centerOnDesign(design);
    closeModal();
    setChanged(true);
    toast('Restored ' + revision.name + '. Buildings and floors added since stay, and names are as they are now.'
      + (isRenumbered ? ' A device on a floor added since has a new number.' : '') + ' Undo returns to your previous draft.');
  }
  function downloadReport(blob,filename){downloadFile(blob,'application/pdf',filename);toast('Design report downloaded.');}
  function cancelAlignment(){setAlignment(null);setAlignmentError('');setTool('select');}
  function startAlignment(){
    if(!hasImage){setModal('import');return;}
    clearZoneDraft();setCoverageAreaDraft(null);setCoverageAreaError('');setRouteDraft(null);setBarrierDraft(null);setBarrierError('');
    if(plan.locked){toast('Unlock alignment before matching points.');return;}
    setAlignment({phase:'source',originalPlan:{...plan},sourcePoints:[],targetPoints:[],result:null,previewOpacity:0.5});
    setAlignmentError('');setCompactPanel(null);setSelected({kind:'plan'});setTool('select');setMeasurement(null);setMapStyle('satellite');closeSourceMenu();
    mapApi.current?.fitPlanForAlignment?.();
  }
  function pickAlignmentPoint(point){
    if(!alignment||alignment.phase==='preview')return;
    if(alignment.phase==='source'){
      if(alignment.sourcePoints.length===2)return;
      if(alignment.sourcePoints.length===1){
        const a=alignment.sourcePoints[0],p=alignment.originalPlan;
        if(Math.hypot((point.u-a.u)*p.width,(point.v-a.v)*p.height)<Math.hypot(p.width,p.height)*0.01){setAlignmentError('Choose a second point farther away from the first.');return;}
      }
      setAlignment({...alignment,sourcePoints:[...alignment.sourcePoints,point]});setAlignmentError('');return;
    }
    const targetPoints=[...alignment.targetPoints,point];
    if(targetPoints.length===1){setAlignment({...alignment,targetPoints});setAlignmentError('');return;}
    try {const result=computeTwoPointAlignment(alignment.originalPlan,alignment.sourcePoints,targetPoints);setAlignment({...alignment,targetPoints,result,phase:'preview'});setAlignmentError('');}
    catch(error){setAlignmentError(error.message);}
  }
  function backAlignment(){
    if(!alignment)return;setAlignmentError('');
    if(alignment.phase==='preview'){setAlignment({...alignment,phase:'target',targetPoints:alignment.targetPoints.slice(0,1),result:null});return;}
    if(alignment.phase==='target'){setAlignment(alignment.targetPoints.length?{...alignment,targetPoints:alignment.targetPoints.slice(0,-1)}:{...alignment,phase:'source'});return;}
    setAlignment({...alignment,sourcePoints:alignment.sourcePoints.slice(0,-1)});
  }
  function restartAlignment(){if(!alignment)return;setAlignment({...alignment,phase:'source',sourcePoints:[],targetPoints:[],result:null});setAlignmentError('');mapApi.current?.fitPlanForAlignment?.();}
  function applyAlignment(){
    if(!alignment?.result)return;
    const before=alignment.originalPlan;
    setAlignmentUndo({lat:before.lat,lng:before.lng,width:before.width,height:before.height,rotation:before.rotation,opacity:before.opacity,visible:before.visible});
    setPlan(p=>({...p,...alignment.result,visible:true,opacity:alignment.previewOpacity}));
    setChanged(true);cancelAlignment();setCompactPanel('inspector');setInspectorTab('Alignment');
    toast('Two-point alignment applied. Check the remaining edges, then lock alignment.');
  }
  function undoAlignment(){if(!alignmentUndo||plan.locked)return;setPlan(p=>({...p,...alignmentUndo}));setAlignmentUndo(null);setChanged(true);toast('Previous plan alignment restored.');}
  const displayPlan=!alignment?plan:alignment.phase==='source'?{...alignment.originalPlan,visible:true,opacity:1,locked:true}:alignment.phase==='target'?{...alignment.originalPlan,visible:false,locked:true}:{...alignment.originalPlan,...alignment.result,visible:true,opacity:alignment.previewOpacity,locked:true};
  // The card over the middle of a floor with nothing to see: not over the walls that another member finds there.
  const isBlankFloor=!hasImage&&devices.length===0&&!(shared&&barriers.length)&&tool==='select'&&!routeDraft&&!barrierDraft&&!activeZone&&!currentSurvey&&coverageMode!=='combined';
  const toolText=tool==='survey'?'Pin a survey note · click the location on this floor':tool==='zone'?'Draw security zone · click each corner, then save':tool==='coverage-area'?'Draw analysis boundary · click each corner, then finish the area':tool==='wall'?'Draw wall · click each corner, then save':tool==='obstacle'?'Outline obstruction · click its corners, then save':tool==='route'?'Cable route · click the map to add path points':tool==='select'?(mayEdit&&selected.kind==='plan'&&!plan.locked&&plan.visible&&(!shared||hasImage)?'Align plan · drag the center or resize with the corners':isMissing&&!isBlankFloor?missingLine(plan):null):tool==='ruler'?'Measure · click two points on the map':('Place '+(TYPE_META[tool]?.singular||'device').toLowerCase()+' · click a location on the map');
  // Untrue once the floor it names is shown, or gone from the page; "cannot be loaded" once something else has loaded it.
  const wordOf=floorWord&&floorWord.floorId!==floor.id?project.floors.find(f=>f.id===floorWord.floorId):null;
  const floorLineText=floorWord?.kind==='deleted'&&floorWord.floorId!==floor.id?SHARED_PROJECT_MESSAGES.wasDeleted(floorWord.name,deleter(floorWord.record))
    :wordOf&&floorWord.kind!=='deleted'&&!(floorWord.kind==='failed'&&isLoaded(wordOf))&&SHARED_PROJECT_MESSAGES[{opening:'openingFloor',openable:'canBeOpened',failed:'floorFailed'}[floorWord.kind]](wordOf.name);
  // The floor shown was deleted (E06-REQ-43): said above the map for as long as it is shown.
  const shownGone=shared&&!isBeingDeleted('floor',floor.id)?goneFloor(places,floor):undefined;
  const shownGoneText=shownGone&&(isOwn(shownGone)?SHARED_PROJECT_MESSAGES.deletedByYou(shownGone.item)
    :<><span className="floor-gone-name">{floor.name}</span>{SHARED_PROJECT_MESSAGES.deletedShown.by}<span className="floor-gone-name">{deleter(shownGone)}</span><span className="floor-gone-more">{SHARED_PROJECT_MESSAGES.deletedShown.more}</span></>);
  const shownGoneCount=shownGone?rowsOn(unsavedItems,project,{item:'floor',id:floor.id}).length:0;
  // The deleted floor or building whose window is open, while it is on the page.
  const inWindow=modal==='deleted'&&deletedPlace?(deletedPlace.item==='floor'?project.floors:project.buildings).find(one=>one.id===deletedPlace.id):null;
  const inWindowRows=inWindow?listed(new Map(rowsOn(unsavedItems,project,deletedPlace).map(row=>[itemKey(row),row])),project):[];
  // The floors that the window offers to add again: its own, or each of a deleted building's that has something unsaved.
  const againFloors=!inWindow?[]:deletedPlace.item==='floor'?[inWindow]:project.floors.filter(f=>f.buildingId===inWindow.id&&rowsOn(unsavedItems,project,{item:'floor',id:f.id}).length);
  const againLabel=f=>deletedPlace.item==='floor'?SHARED_PROJECT_MESSAGES.addAgain(countOn(f)):SHARED_PROJECT_MESSAGES.addFloorAgain(f.name,countOn(f));
  if(!ready)return <div className="project-loading"><BrandMark size={72}/><h1>Opening your workspace</h1><p>Restoring your local project…</p></div>;
  // Keyed by message, so the same message again is a new card, which a screen reader announces again.
  const noticeCard=notice&&<div key={noticeCount} className="toast"><CheckCircle size={19}/><span>{notice}</span><IconButton label="Dismiss notification" onClick={dismissToast}><X size={15}/></IconButton></div>;
  const unsavedLine=unsavedNews&&<span key={unsavedNews.number}>{unsavedNews.text}</span>;
  const colleagueNews=theirNews&&<span key={theirNews.number}>{theirNews.text}</span>;
  return <NoticeHostContext value={setWindowNoticeHost}><TypedValues value={typedValues}><TheirText value={theirText}><Comparing value={compareOf}><div ref={appRef} className={'app'+(shared?' shared-project':'')+(alignment?' alignment-active':'')+(mayEdit?'':' view-only')}>
    <header className="app-header" inert={alignment?true:undefined}>
      <a href="#" className="brand" onClick={e=>{e.preventDefault();fitFloor();choose({kind:'plan'})}}><BrandMark size={32}/><span>Phy<b>Sec</b></span></a>
      <span className="studio-label">Site Survey Design</span>
      <div className="breadcrumb"><span>Projects</span><span className="slash">/</span><strong>{project.name}</strong><CaretDown size={13}/></div>
      <span className="stage-badge">Concept design</span>
      {!mayEdit&&<span ref={viewOnlyMark} tabIndex={-1} className="ui-chip ui-focus-target view-only-mark">{SHARED_PROJECT_MESSAGES.viewOnly}</span>}
      {shared&&<SaveStatus shown={saveStatusShown} status={projectState(unsavedItems)} list={()=>listed(unsavedItems,project)} textOf={textOfUnsaved} onGo={goToUnsaved} onGone={()=>viewOnlyMark.current?.focus()} onSaveAgain={mayEdit?saveAgain:null}/>}
      {shared&&deactivated&&accessListHost&&unsavedItems.size>0&&createPortal(<AccessList rows={listed(unsavedItems,project)} textOf={textOfUnsaved}/>,accessListHost)}
      {!shared&&<span className={'draft-status '+(saveStatus==='error'?'save-error':'')} title={saveError||'Saved in this browser on this device'}><span className={'status-dot '+(saveStatus!=='saved'?'changed':'')}/>{saveStatus==='saved'?'Saved locally':saveStatus==='error'?'Save failed':'Saving…'}</span>}
      <button className="button secondary export-button" onClick={openExport}><DownloadSimple size={18}/>Export</button>
      <button className="button primary" onClick={()=>{setModal('review');setActiveTab('Review')}}>Review design<ArrowSquareOut size={16}/></button>
      {account && <AccountMenu onSigningOut={setSigningOut} name={account.name} role={account.role} accountId={account.accountId} onSignedOut={onSignedOut} onAccountChanged={onAccountChanged} onSessionChanging={onSessionChanging} onSessionLost={onSessionLost} onDeliberateOpening={onDeliberateOpening} onSessionRotated={onSessionRotated} runSetupConfirm={runSetupConfirm} pendingInput={pendingInput} myAccountRequest={myAccountRequest} pendingSignOut={pendingSignOut}/>}
    </header>
    {/* Always there, so that a screen reader hears the banner come; no role, which would make a status elsewhere one of two.
        It is for whoever has entries: an Editor, and anyone with an edit not saved. */}
    {shared && <div className="connection-line" aria-live="polite">{keptUpLine&&<p className="ui-notice connection-banner">{keptUpLine}</p>}</div>}
    {account && pendingOffer && <PendingNotice onReview={pendingOffer.onReview} onDiscard={pendingOffer.onDiscard} inert={alignment?true:undefined}/>}
    {shared && <KeptNotices where={{page:'project',projectId:shared.id}} isDown={isDown} inProject={labelInProject} inert={alignment?true:undefined} onPutBack={mayEdit&&!pageFailed?putBack:undefined} onLoadFloors={loadKeptFloors} judge={mayEdit&&!pageFailed?rows=>decidePutBack(rows,keptPage()):undefined} onNewsTaken={onNewsTaken}/>}
    {shared && <div className="shared-project-notice" role="note" aria-labelledby={sharedNoticeId}>
      <p id={sharedNoticeId} className="shared-project-notice-label"><WarningCircle size={16} weight="fill" aria-hidden="true"/>{SHARED_PROJECT_MESSAGES.noticeLabel}</p>
      <p>{mayEdit?SHARED_PROJECT_MESSAGES.notice:SHARED_PROJECT_MESSAGES.noticeViewOnly}</p>
    </div>}
    <nav inert={alignment?true:undefined} className="workflow-nav" aria-label="Project workflow">
      {canUndo&&<div className="revision-edit-controls" role="group" aria-label="Edit history">
        <IconButton label="Undo" disabled={!undoTarget || historyLocked} aria-keyshortcuts="Control+Z Meta+Z" onClick={()=>travelHistory('undo')}><ArrowUUpLeft size={18}/></IconButton>
        <IconButton label="Redo" disabled={!redoTarget || historyLocked} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y" onClick={()=>travelHistory('redo')}><ArrowUUpRight size={18}/></IconButton>
      </div>}
      {['Overview','Design','Revisions','Equipment','Materials','Capacity','Review'].map(tab=><button key={tab} className={activeTab===tab?'active':''} onClick={()=>openNav(tab)}>{tab}</button>)}<div className="nav-caption"><span className="small-dot"/>Planning workspace</div>
    </nav>
    <div inert={alignment?true:undefined} className="compact-panels" aria-label="Workspace panels"><button aria-pressed={compactPanel==='project'} onClick={()=>setCompactPanel(p=>p==='project'?null:'project')}><Stack size={16}/>Project & layers</button><button aria-pressed={compactPanel==='inspector'} onClick={()=>setCompactPanel(p=>p==='inspector'?null:'inspector')}><GearSix size={16}/>Properties</button>{mayEdit&&<button onClick={()=>setModal('import')}><UploadSimple size={16}/>Import plan</button>}</div>
    <main className={'workspace'+(alignment?' aligning':'')} data-panel={compactPanel||'map'}>
      <aside className="sidebar" inert={alignment?true:undefined}>
        <div className="sidebar-main">
          {shared && <p className="shared-project-scope"><span>{SHARED_PROJECT_MESSAGES.scopeLabel}</span> {scopeText(shared.scope)}</p>}
          <FloorManager project={project} onSelectFloor={selectFloor} onAddBuilding={addBuilding} onRenameBuilding={renameBuilding} onAddFloor={addFloor} onRenameFloor={renameFloor} nameRules={shared?saving.nameRules:undefined} names={shared?namesInList:undefined} onTyped={(name,of)=>{setTypedName(name);setFormOpen(of)}} missingLine={shared?missingLine:undefined} opening={floorWord?.kind==='opening'?floorWord.floorId:null} reveal={wentTo?.reveal} onRemoveFloor={shared?undefined:removeFloor} removal={shared?{current:deletion&&{...deletion,name:placeName(project,deletion)},focus:listFocus,refusalOf:keptAsLast,ask:askDelete,confirm:confirmDelete,close:()=>setDeletion(null)}:null} onRenameProject={shared?undefined:name=>setProject(p=>({...p,name}))} disabled={Boolean(alignment)} mayEdit={mayEdit}/>
          <div className="side-divider"/>
          {(mayEdit||isPlaced)&&<><div className="section-heading"><h2>Floor drawing</h2><span className="count">{isPlaced?1:0}</span></div>
          <div className={'plan-row '+(selected.kind==='plan'?'selected':'')}>
            <button className="plan-select" onClick={()=>choose({kind:'plan'})}>{hasImage?<img src={plan.url} alt={floor.name+" drawing thumbnail"}/>:<FileImage size={30}/>}<span><strong>{plan.filename||'Import a drawing'}</strong><small>{plan.sourcePdf?'PDF · Page '+plan.sourcePdf.pageNumber+' of '+plan.sourcePdf.pageCount:floor.name+' · Plan overlay'}</small></span></button>
            {/* A person who may not edit has nothing to show or hide of a drawing that is not here. */}
            <div className="plan-meta" hidden={!isPlaced||(isMissing&&!mayEdit)}><span className="plan-opacity">{Math.round(plan.opacity*100)}% opacity</span><IconButton label={plan.visible?'Hide site plan':'Show site plan'} aria-pressed={plan.visible} onClick={()=>mayEdit?changePlan({visible:!plan.visible}):setOwnPlanViews(views=>({...views,[floor.id]:!plan.visible}))}>{plan.visible?<Eye size={18}/>:<EyeSlash size={18}/>}</IconButton>{mayEdit&&<IconButton label={plan.locked?'Unlock plan':'Lock plan'} onClick={toggleLock}>{plan.locked?<LockKey size={17}/>:<LockKeyOpen size={17}/>}</IconButton>}</div>
            {drawingStatus}
          </div>
          <div className="side-divider"/></>}
          <div className="section-heading"><h2>Security layers</h2><span className="count">{devices.length}</span></div>
          {Object.entries(TYPE_META).filter(([type])=>counts[type]>0).map(([type,meta])=><div className="layer-row" key={type}><IconButton label={(visibleTypes[type]?'Hide ':'Show ')+meta.label.toLowerCase()} onClick={()=>setVisibleTypes(v=>({...v,[type]:!v[type]}))} aria-pressed={visibleTypes[type]}>{visibleTypes[type]?<Eye size={18}/>:<EyeSlash size={18}/>}</IconButton><meta.Icon size={19}/><span>{meta.label}</span><span className="layer-count">{counts[type]}</span></div>)}
          <button className="text-button all-devices" onClick={()=>setModal('equipment')}>{mayEdit?'Catalog & equipment':'Equipment schedule'}<CaretRight size={14}/></button>
          <button className="combined-sidebar-button" aria-pressed={coverageMode==='combined'} onClick={openCombinedCoverage}><Stack size={18}/><span>Combined coverage<small>Overlap & blind spots</small></span><CaretRight size={14}/></button>
          {(mayEdit||zones.length>0)&&<><div className="side-divider"/>
          <div className="section-heading"><h2>Security zones</h2><span className="count">{zones.length}</span></div>
          <div className="barrier-sidebar-list zone-sidebar-list">
            {zones.map(zone => <button key={zone.id} className={activeZone?.id === zone.id ? 'selected' : ''} onClick={() => choose({kind:'zone', id:zone.id})}>
              <Polygon size={17}/><span>{zone.name}</span><small>{ZONE_TYPES[zone.type]}</small>{rowMark(zoneItem(zone.id))}
            </button>)}
          </div>
          {mayEdit&&<button className="text-button" onClick={() => startZone()}><Plus size={15}/>Draw zone</button>}</>}
          {(mayEdit||surveyNotes.length>0)&&<><div className="side-divider"/>
          <div className="section-heading"><h2>Site survey</h2><span className="count">{surveyNotes.length}</span></div>
          <SurveyNoteList notes={surveyNotes} devices={devices} selectedId={currentSurvey?.id} showAnchor markOf={note => rowMark(noteItem(note.id))} onOpen={note => {
            choose({kind:'survey', id:note.id});
            locateSurvey(note);
          }}/>
          {mayEdit&&<button className="text-button" onClick={startSurveyPin}><MapPin size={15}/>Pin survey note</button>}</>}
          {(mayEdit||barriers.length>0)&&<><div className="side-divider"/><div className="section-heading"><h2>Walls & obstructions</h2><span className="count">{barriers.length}</span></div>
          <div className="barrier-sidebar-list">{barriers.map(b=><button key={b.id} className={(selected.kind==='barrier'&&selected.id===b.id?'selected ':'')+(!b.enabled?'disabled-barrier':'')} onClick={()=>choose({kind:'barrier',id:b.id})}>{b.kind==='wall'?<Wall size={17}/>:<Polygon size={17}/>}<span>{b.name}</span><small>{b.height} m</small>{saveStateOf(barrierItem(b.id))&&<small className="save-row"><SaveMark state={saveStateOf(barrierItem(b.id))}/></small>}</button>)}</div>
          {mayEdit&&<div className="barrier-add-actions"><button className="text-button" onClick={()=>startBarrier('wall')}><Plus size={14}/>Wall</button><button className="text-button" onClick={()=>startBarrier('obstacle')}><Plus size={14}/>Obstruction</button></div>}</>}
          {(mayEdit||routes.length>0)&&<><div className="side-divider"/><div className="section-heading"><h2>Cable routes</h2><span className="count">{routes.length}</span></div>
          <div className="route-sidebar-list">{routes.map(r=><button key={r.id} className={selected.kind==='route'&&selected.id===r.id?'selected':''} onClick={()=>{setRouteDraft(null);choose({kind:'route',id:r.id})}}><Path size={17}/><span>{r.name}</span>{rowMark(routeItem(r.id))}</button>)}</div>
          {mayEdit&&<button className="text-button" onClick={()=>startRoute()}><Plus size={15}/>Add cable route</button>}</>}
        </div>
        <div className="sidebar-bottom">{mayEdit&&<button className="button secondary import-button" onClick={()=>setModal('import')}><UploadSimple size={19}/>Import site plan</button>}<div className="workspace-label"><Buildings size={17}/><div>{shared?'Shared project':'Local proof of concept'}<small>{live.floors.length} floors{allDevices&&' · '+allDevices.length+' devices'}</small></div>{mayEdit&&<IconButton label="Open saved project" onClick={openProjectFile}><UploadSimple size={16}/></IconButton>}</div></div>
      </aside>
      <section className="map-viewport" aria-label="Interactive site design map" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(mayEdit)importImage(e.dataTransfer.files[0])}}>
        <MapCanvas mayEdit={mayEdit} plan={displayPlan} alignment={alignment} onAlignmentPick={pickAlignmentPoint} onAlignmentError={setAlignmentError} onAlignmentCancel={cancelAlignment} devices={shownDevices} visibleTypes={visibleTypes} selected={selected} tool={tool} choice={mapChoice} pictures={mapPictures} mapStyle={mapStyle} barriers={barriers} barrierDraft={barrierDraft} coverage={coverageData} showCoverage={showCoverage} surveyNotes={surveyNotes} surveyDraft={currentSurvey===newSurvey?newSurvey:null} surveyDeviceId={surveyDevice?.id} suspendCoverage={surveying} onSurveyPoint={point=>createSurvey({kind:'point',...point})} zones={zones} zoneDraft={zoneDraft} activeZoneId={activeZone?.id} zoneResult={zoneResult} onZonePoint={pickZonePoint} onZoneBoundaryChange={(id,points)=>changeZone(id,{points})} coverageArea={floor.coverageArea} coverageAreaDraft={coverageAreaDraft} onCoverageAreaPoint={pickCoverageAreaPoint} onCoverageAreaChange={changeCoverageArea} onBarrierPoint={pickBarrierPoint} onBarrierChange={changeBarrier} routes={routes} routeDraft={routeDraft} onRoutePoint={pickRoutePoint} onRouteChange={changeRoute} onSelect={selection=>{if(!routeDraft&&!barrierDraft&&!coverageAreaDraft&&!zoneDraft)choose(selection)}} onPlanChange={changePlan} onDeviceChange={changeDevice} onPlace={place} onMeasure={setMeasurement} onMapReady={mapReady} onDeviceHeld={id=>{if(id!==null){heldOnMap.current.add(id);return}heldOnMap.current.clear();queue?.judgeNews()}}/>
        {saveStatus==='error'&&<div className="autosave-warning" role="alert">Local save failed. Export your project to keep a copy. {saveError}</div>}<div className={'map-topbar'+(alignment?.phase==='source'?' marking-drawing':'')}>
          <AddressSearch key={project.id} isCovered={isCovered} onLocation={locateProperty} onPlacePlan={bringPlanTo} onImportPlan={()=>setModal('import')} planLocked={plan.locked||Boolean(alignment)} disablePlanActions={Boolean(alignment)} mayEdit={mayEdit} canMovePlan={!shared||isPlaced}/>
          <MapSources view={mapView} label={basemapLabel} mapStyle={mapStyle} isOpen={sourceMenu} onToggle={toggleSourceMenu} onClose={closeSourceMenu} onOwn={chooseOwnMap} onGoogle={chooseGoogleMap} openerRef={sourceOpener}>
            <div className="basemap-style" role="group" aria-label="Map view"><button type="button" className="ui-button" aria-pressed={mapStyle==='street'} onClick={()=>setMapStyle('street')}>Street</button><button type="button" className="ui-button" aria-pressed={mapStyle==='satellite'} onClick={()=>setMapStyle('satellite')}>Satellite</button></div>
          </MapSources>
        </div>
        {isBlankFloor&&<div className="blank-floor-card"><Stack size={26}/><strong>{building?.name} / {floor.name}</strong>{mayEdit?<><p>{isMissing?missingLine(plan):'Import a drawing for this floor, or place equipment directly on the map.'}</p><button className="button primary" onClick={()=>setModal('import')}><UploadSimple size={17}/>Import floor drawing</button></>:<p>{isMissing?missingLine(plan):'No drawing or devices on this floor yet.'}</p>}</div>}
        {/* Always there, so that a screen reader is told of the line (version 6 story 2.6, E06-REQ-12, 13, 26). */}
        {shared&&<div className="floor-line" role="status">{shownGoneText&&<p className="ui-notice">{shownGoneText}{shownGoneCount>0&&<button type="button" className="ui-button ui-button-quiet" onClick={()=>showDeleted('floor',floor.id)}>{SHARED_PROJECT_MESSAGES.showNotSaved(shownGoneCount)}</button>}</p>}{floorLineText&&<p className="ui-notice">{floorLineText}</p>}</div>}
        <div className="north"><NavigationArrow size={22} weight="fill"/><span>N</span></div>
        {/* The line at the foot of the map is put away during an alignment, which is made on the aerial map: it is said
            above it then (version 6 story 2.7, E07-REQ-54). */}
        {alignment&&!isGoogleShown&&mapStyle==='satellite'&&<div className="alignment-imagery-note ui-notice">{AERIAL_NOTE}</div>}
        {!alignment&&toolText&&<div className={'map-hint'+(isMissing&&tool==='select'?' drawing-hint':'')}><Crosshair size={16}/><span>{toolText}</span></div>}
        <div className="map-lines"><GoogleLine line={mapView.line} onDismiss={()=>mapChoice.send({type:'dismiss'})}/>
        <PictureLine line={pictureLine} onOffer={offerForPictures} onDismiss={dismissPictures}/></div>
        {measurement!==null&&<div className="measurement"><Ruler size={18}/><strong>{measurement.toFixed(1)} m</strong><span>measured distance</span><IconButton label="Clear measurement" onClick={()=>{setMeasurement(null);setTool('select')}}><X size={15}/></IconButton></div>}
        {!alignment && !surveying && activeZone && !zoneDraft && <section className="coverage-map-card zone-map-card" aria-label="Security zone review">
          <div className="coverage-map-heading">
            <strong>{activeZone.name}</strong>
            <IconButton label="Close zone overlay" onClick={closeZoneReview}><X size={16}/></IconButton>
          </div>
          <ZoneResult zone={activeZone} result={zoneResult} compact mayEdit={mayEdit}/>
          <button className="text-button" onClick={() => choose({ kind: 'zone', id: activeZone.id })}>{mayEdit?'Zone settings':'Zone details'}<ArrowRight size={13}/></button>
        </section>}
        {!alignment&&!surveying&&!activeZone&&!zoneDraft&&(analysisCamera||coverageMode==='combined')&&<section className={'coverage-map-card '+(!showCoverage?'coverage-hidden':'')} aria-label="Camera coverage analysis">
          <div className="coverage-map-heading"><label htmlFor="coverage-camera">{coverageMode==='combined'?'Combined coverage':'Camera coverage'}</label><button className="icon-button" aria-label={showCoverage?'Hide camera coverage':'Show camera coverage'} onClick={()=>setShowCoverage(v=>!v)}>{showCoverage?<Eye size={17}/>:<EyeSlash size={17}/>}</button></div>
          <select id="coverage-camera" aria-label="Coverage view" disabled={Boolean(barrierDraft||routeDraft||coverageAreaDraft)} value={coverageMode==='combined'?'all':analysisCamera?.id||'all'} onChange={e=>{if(e.target.value==='all'){openCombinedCoverage();return;}setCoverageMode('single');setAnalysisCameraId(e.target.value);choose({kind:'device',id:e.target.value});}}><option value="all">All cameras · this floor ({floorCameras.length})</option>{floorCameras.map(d=><option key={d.id} value={d.id}>{deviceLabel(d)} · {d.name}</option>)}</select>
          <CoverageStyleControl dori={dori} onChange={changeCoverageOverlay}/>
          {showCoverage && <>
            {dori ? <DoriLegend combined={coverageMode==='combined'}/> : coverageMode==='combined' ?
              <div className="coverage-map-legend"><span><i className="coverage-visible-key"/>1 camera</span><span><i className="coverage-overlap-key"/>2+ cameras</span><span><i className="coverage-blocked-key"/>Blind spot</span></div> :
              <div className="coverage-map-legend"><span><i className="coverage-visible-key"/>Visible</span><span><i className="coverage-blocked-key"/>Blocked</span><span><i className="coverage-near-key"/>Near blind (approx.)</span></div>}
            {coverageMode==='combined' ? <>
              <p>{coverageAreaDraft ? 'Draw the analysis boundary on the map.' : <>
                {barrierDraft?'Preview · ':''}{areaSource} · target {combinedTargetHeight} m<br/>
                {dori && <>Best camera per point · IEC 2014<br/></>}
                {!combinedResult?.invalid && combinedResult?.stats?.area > 0 ? <>
                  {dori && combinedResult.dori
                    ? `${(100 * detectableArea(combinedResult.dori) / combinedResult.stats.area).toFixed(1)}% Detect or better`
                    : `${combinedResult.stats.coveredPercent.toFixed(0)}% covered · ${combinedResult.stats.uncoveredPercent.toFixed(0)}% unseen`}
                  {combinedResult.stats.sampledCells > 0 && <><br/>{combinedResult.stats.cellSize.toFixed(2)} m sampling</>}
                </> : mayEdit ? 'Check analysis settings' : 'No analysis available'}
              </>}</p>
              <button className="text-button" onClick={()=>{
                if(barrierDraft||routeDraft||coverageAreaDraft){toast('Save or cancel the current drawing before opening analysis settings.');return;}
                openCombinedCoverage();
              }}>{mayEdit?'Area & analysis settings':'Analysis details'}<ArrowRight size={13}/></button>
            </> : <>
              <p>{barrierDraft?'Preview · ':''}{deviceLabel(analysisCamera)} · target {analysisCamera?.targetHeight??0} m<br/>
                {dori && <>Pixel density estimate · IEC 2014<br/></>}
                {coverageResult?.stats?.nominalArea > 0.000001
                  ? <>{coverageResult.stats.blockedPercent.toFixed(0)}% of view blocked · {coverageResult.stats.cellSize.toFixed(2)} m sampling</>
                  : 'No target-plane coverage'}
              </p>
              <button className="text-button" onClick={()=>{
                if(barrierDraft||routeDraft){toast('Save or cancel the current drawing before editing camera settings.');return;}
                choose({kind:'device',id:analysisCamera.id});
              }}>{mayEdit?'Adjust camera':'Camera details'}<ArrowRight size={13}/></button>
            </>}
          </>}
        </section>}
        <div className="map-bottom"><div className="canvas-note"><span className="small-dot"/>Geometric coverage estimate{!isGoogleShown&&mapStyle==='satellite'&&<span className="imagery-source-note">{AERIAL_NOTE}</span>}</div><div className="tool-dock" role="toolbar" aria-label="Map drawing tools">{[{type:'select',label:'Select',Icon:Cursor},{type:'camera',label:'Camera',Icon:VideoCamera},{type:'reader',label:'Reader',Icon:CreditCard},{type:'light',label:'Light',Icon:Lightbulb},{type:'wall',label:'Wall',Icon:Wall},{type:'obstacle',label:'Obstacle',Icon:Polygon},{type:'zone',label:'Zone',Icon:Polygon},{type:'survey',label:'Survey',Icon:NotePencil},{type:'coverage',label:'Coverage',Icon:Stack},{type:'catalog',label:'Catalog',Icon:Package},{type:'route',label:'Cable',Icon:Path},{type:'ruler',label:'Measure',Icon:Ruler}].filter(({type})=>mayEdit||['select','coverage','ruler'].includes(type)).map(({type,label,Icon})=><button key={type} aria-label={label+' tool'} className={tool===type?'active':''} onClick={()=>{if(type==='survey'){startSurveyPin();return;}if(type==='zone'){startZone();return;}if(type==='coverage'){openCombinedCoverage();return;}if(type==='wall'||type==='obstacle'){startBarrier(type);return}if(type==='catalog'){setModal('equipment');return}if(type==='route'){startRoute();return}clearZoneDraft();setCoverageAreaDraft(null);setCoverageAreaError('');setRouteDraft(null);setBarrierDraft(null);setBarrierError('');setPlacementItem(null);setTool(type);if(type==='ruler')setMeasurement(null)}} aria-pressed={tool===type}><Icon size={22} weight={tool===type?'fill':'regular'}/><span>{label}</span></button>)}</div><div className="map-controls"><IconButton label="Fit plan" onClick={fitFloor}><ArrowsOut size={19}/></IconButton><div className="zoom-group"><IconButton label="Zoom in" onClick={()=>mapApi.current?.zoomIn()}><Plus size={19}/></IconButton><IconButton label="Zoom out" onClick={()=>mapApi.current?.zoomOut()}><Minus size={19}/></IconButton></div></div></div>
      </section>
      <aside className={'inspector'+(alignment?' alignment-inspector':'')}>
        {alignment?<AlignmentGuide alignment={alignment} error={alignmentError} onBack={backAlignment} onNext={()=>{setAlignment(a=>({...a,phase:'target',targetPoints:[]}));setAlignmentError('')}} onRestart={restartAlignment} onCancel={cancelAlignment} onApply={applyAlignment} onOpacity={value=>setAlignment(a=>({...a,previewOpacity:value}))}/>:currentSurvey&&!mayEdit?<SurveyNoteView key={floor.id + ':' + currentSurvey.id} note={currentSurvey} device={surveyDevice} floorName={floor.name} {...savedAs(noteItem(currentSurvey.id))}
          onClose={() => closeSurvey(currentSurvey)} onLocate={() => locateSurvey(currentSurvey)}
        />:currentSurvey?<SurveyInspector onEdited={id=>{editedNote.current=id}} onChanged={setNoteChanged} {...(newSurvey?{}:savedAs(noteItem(currentSurvey.id)))} shared={Boolean(shared)}
          key={floor.id + ':' + currentSurvey.id + (newSurvey ? ':new' : '')}
          note={currentSurvey} isNew={Boolean(newSurvey)} device={surveyDevice} floorName={floor.name}
          onSave={saveSurvey} onClose={() => closeSurvey(currentSurvey)}
          onLocate={() => locateSurvey(currentSurvey)} onRemove={!shared||unsavedItems.get(itemKey(noteItem(currentSurvey.id)))?.unsent?() => removeSurvey(currentSurvey):undefined}
        />:currentZone?<ZoneInspector
          key={currentZone.id + (zoneDraft ? '-draft' : '-saved')}
          zone={currentZone} drawing={Boolean(zoneDraft)} {...(zoneDraft?{}:savedAs(zoneItem(currentZone.id)))} coverage={zoneAnalysis} result={zoneResult}
          targetHeight={combinedTargetHeight} error={zoneError} mayEdit={mayEdit}
          onChange={partial => zoneDraft ? setZoneDraft(draft => ({ ...draft, ...partial })) : changeZone(currentZone.id, partial)}
          onUndo={() => { setZoneDraft(draft => ({ ...draft, points: draft.points.slice(0,-1) })); setZoneError(''); }}
          onSave={saveZone} onCancel={() => choose(activeZone ? {kind:'zone', id:activeZone.id} : {kind:'plan'})}
          onFit={() => mapApi.current?.fitArea?.(currentZone.points)} onRedraw={() => startZone(currentZone)}
          onRemove={() => removeZone(currentZone)} onClose={closeZoneReview}
        />:(selected.kind==='coverage'||selected.kind==='coverage-area'||coverageAreaDraft)?<CombinedCoveragePanel mayEdit={mayEdit} {...savedAs(analysisItem)} saveState={analysisState} result={combinedResult} dori={dori} onOverlayChange={changeCoverageOverlay} cameraCount={floorCameras.length} targetHeight={combinedTargetHeight} onTargetHeightChange={value=>updateFloor(floor.id,f=>({...f,coverageTargetHeight:value}))} areaSource={areaSource} hasCustomArea={Boolean(floor.coverageArea)} savedText={savedText} isDrawing={Boolean(coverageAreaDraft)} pointCount={coverageAreaDraft?.points.length||0} error={coverageAreaError} onFitArea={()=>mapApi.current?.fitArea?.(analysisArea.points)} onStartDrawing={startCoverageArea} onFinishDrawing={saveCoverageArea} onCancelDrawing={cancelCoverageArea} onUndoPoint={()=>{setCoverageAreaDraft(d=>({...d,points:d.points.slice(0,-1)}));setCoverageAreaError('');}} onEditArea={()=>{choose({kind:'coverage-area'});toast('Drag the numbered boundary corners to adjust the analysis area.');}} onResetArea={()=>{updateFloor(floor.id,f=>({...f,coverageArea:null}));choose({kind:'coverage'});}}/>:currentBarrier?<BarrierInspector mayEdit={mayEdit} barrier={currentBarrier} item={shared?barrierItem(currentBarrier.id):undefined} saveState={saveStateOf(barrierItem(currentBarrier.id))} reasons={standingReasons(unsavedItems.get(itemKey(barrierItem(currentBarrier.id))))} isDraft={Boolean(barrierDraft)} savedText={savedText} error={barrierError} onChange={partial=>barrierDraft?setBarrierDraft(b=>({...b,...partial})):changeBarrier(currentBarrier.id,partial)} onSave={saveBarrier} onCancel={cancelBarrier} onEditShape={()=>startBarrier(currentBarrier.kind,currentBarrier)} onRemove={()=>{updateFloor(floor.id,f=>({...f,barriers:f.barriers.filter(b=>b.id!==currentBarrier.id)}));cancelBarrier();toast('Barrier removed. Coverage updated.')}} onUndoPoint={()=>{setBarrierDraft(b=>({...b,points:b.points.slice(0,-1)}));setBarrierError('')}}/>:currentRoute?<RouteInspector mayEdit={mayEdit} {...(routeDraft?{}:savedAs(routeItem(currentRoute.id)))} route={currentRoute} devices={devices} isDraft={Boolean(routeDraft)} savedText={savedText} onChange={partial=>routeDraft?setRouteDraft(d=>({...d,...partial})):changeRoute(currentRoute.id,partial)} onSave={saveRoute} onCancel={cancelRoute} onEditPath={()=>startRoute(currentRoute)} onRemove={()=>{updateFloor(floor.id,f=>({...f,routes:f.routes.filter(r=>r.id!==currentRoute.id)}));cancelRoute();toast('Route removed.')}} onUndoPoint={()=>setRouteDraft(d=>({...d,via:d.via.slice(0,-1)}))}/>:currentDevice?<><div className="inspector-header device-inspector-header"><span className="eyebrow">{TYPE_META[currentDevice.type].singular.toUpperCase()} PROPERTIES</span><div className="title-row"><h1 tabIndex={-1} className="ui-focus-target">{deviceLabel(currentDevice)}</h1><span className="proposed-badge">{currentDevice.status==='existing'?'Existing':'Proposed'}</span>{saveStateOf(deviceItem(currentDevice.id))&&<SaveMark state={saveStateOf(deviceItem(currentDevice.id))}/>}</div><p>{currentDevice.name}</p>{standingReasons(unsavedItems.get(itemKey(deviceItem(currentDevice.id)))).map(reason=><p key={reason} className="save-reason">{reason}</p>)}<TheirLine/></div><div className="inspector-body">
          <div className="device-heading" style={{color:TYPE_META[currentDevice.type].color}}>{React.createElement(TYPE_META[currentDevice.type].Icon,{size:36,weight:'duotone'})}<div><strong>{catalogItem(currentDevice.catalogId)?.name||TYPE_META[currentDevice.type].singular}</strong><small>{currentDevice.model||'Generic design object'}</small></div></div>
          {(mayEdit||deviceNotes.length>0)&&<div className="survey-device-section">
            <SurveyNoteList notes={deviceNotes} markOf={note => rowMark(noteItem(note.id))}
              onOpen={note => choose({kind:'survey', id:note.id})}/>
            {mayEdit&&<button className="text-button" onClick={() => createSurvey({kind:'device', deviceId:currentDevice.id})}>
              <NotePencil size={16}/>Add device survey note
            </button>}
          </div>}
          {currentDevice.type==='camera'&&activeZone&&<ZoneCameraSummary mayEdit={mayEdit} zone={activeZone} result={zoneResult} onOpen={() => choose({kind:'zone', id:activeZone.id})}/>}
          {currentDevice.type==='camera'&&!activeZone&&coverageMode==='combined'&&<div className="combined-camera-note">Map: all cameras at {combinedTargetHeight} m target height.<button className="text-button" onClick={openCombinedCoverage}>View combined summary<ArrowRight size={13}/></button></div>}
          {currentDevice.type==='camera'&&<CameraControls mayEdit={mayEdit} item={shared?deviceItem(currentDevice.id):undefined} key={'camera:' + currentDevice.id} camera={currentDevice} aimed={aiming?.id===currentDevice.id?aiming.bearing:undefined} onAim={bearing=>setAiming(bearing===null?null:{id:currentDevice.id,bearing})} dori={dori} reviewingZone={Boolean(activeZone)} onOverlayChange={changeCoverageOverlay} analysis={analysisCamera?.id===currentDevice.id?coverageResult:null} onChange={partial=>changeDevice(currentDevice.id,partial,'bearing' in partial ? 'bearing' : null)}/>}
          <CapacityDeviceSettings mayEdit={mayEdit} item={shared?deviceItem(currentDevice.id):undefined} key={'capacity:' + currentDevice.id} device={currentDevice} onChange={partial=>changeCapacityDevice(floor.id,currentDevice.id,partial)}/>
          {mayEdit?<><label className="text-field"><span>Device name</span>{deviceText('name','Device name')}</label>
          <label className="text-field"><span>Model / specification</span>{deviceText('model','Model / specification')}</label>
          <label className="text-field"><span>Installation status</span><select value={currentDevice.status||'proposed'} onChange={e=>changeDevice(currentDevice.id,{status:e.target.value})}><option value="proposed">Proposed · include in materials</option><option value="existing">Existing · retain on plan</option></select></label>
          <label className="text-field"><span>Mounting / installation</span>{deviceText('mounting','Mounting / installation',{placeholder:'Wall, ceiling, pole…'})}</label>
          <div className="side-divider"/><h3>Design intent</h3><label className="text-field"><span className="sr-only">Design intent</span>{deviceText('requirement','Design intent',{rows:'3',placeholder:'What should this device protect?'},true)}</label>
          <label className="text-field"><span>Installation notes</span>{deviceText('notes','Installation notes',{rows:'2'},true)}</label></>:<ItemValues items={[
            ['Device name',currentDevice.name],['Model / specification',currentDevice.model],
            ['Installation status',currentDevice.status==='existing'?'Existing · retain on plan':'Proposed · include in materials'],
            ['Mounting / installation',currentDevice.mounting],['Design intent',currentDevice.requirement],['Installation notes',currentDevice.notes],
          ]}/>}<div className="note amber"><WarningCircle size={19}/><span>Coverage models geometry and opaque barriers. Verify dimensions, lighting and image detail on site.</span></div>
          {mayEdit&&(!shared||unsavedItems.get(itemKey(deviceItem(currentDevice.id)))?.unsent)&&<button className="button danger" {...(shared?{...PRESSED_OVER_TYPING,onPointerDown:event=>{if(!(event.button>0))typedValues.press(window)}}:{})} onClick={()=>removeDevice(currentDevice.id)}><Trash size={17}/>Remove device{routesGoing(currentDevice.id).length?' & connected routes':''}</button>}
        </div></>:!mayEdit?<><div className="inspector-header drawing-inspector-header"><span className="eyebrow">PLAN OVERLAY</span><div className="title-row"><h1 tabIndex={-1} className="ui-focus-target">{planHeading}</h1></div><p>{plan.filename}</p>{drawingStatus}<TheirLine/></div>
          <div className="inspector-body ui-focus-ring" {...READING_BODY}>{!isPlaced?<div className="empty-floor-inspector"><FileImage size={38}/><h3>No drawing on this floor</h3></div>:<ItemValues items={[
            ...(plan.sourcePdf?[['Source PDF',plan.sourcePdf.filename],['Selected page',plan.sourcePdf.pageNumber+' of '+plan.sourcePdf.pageCount]]:[]),
            ['Building',building?.name],['Level',floor.name],['Dimensions',plan.width.toFixed(1)+' × '+plan.height.toFixed(1)+' m'],
            ['Rotation',Number(plan.rotation.toFixed(2))+'°'],['Position',plan.lat.toFixed(5)+', '+plan.lng.toFixed(5)],
            ['Opacity',Math.round(plan.opacity*100)+'%'],['Alignment',plan.locked?'Locked':'Not locked'],['Map coordinates','WGS 84'],
          ]}/>}</div></>:<><div className="inspector-header drawing-inspector-header"><span className="eyebrow">PLAN OVERLAY</span><div className="title-row"><h1 tabIndex={-1} className="ui-focus-target">{planHeading}</h1><IconButton label="Plan details" onClick={()=>setInspectorTab('Details')}><DotsThree size={21}/></IconButton></div><p>{plan.filename}</p>{drawingStatus}<TheirLine/><div className="segmented" role="tablist" aria-label="Plan inspector">{['Alignment','Details'].map(t=><button role="tab" aria-selected={inspectorTab===t} className={inspectorTab===t?'active':''} key={t} onClick={()=>setInspectorTab(t)}>{t}</button>)}</div></div>
          <div className="inspector-body">
            {isMissing&&<button className="button primary full-width" onClick={()=>setModal('import')}><UploadSimple size={18}/>Import drawing</button>}
            {!isPlaced?<div className="empty-floor-inspector"><FileImage size={38}/><h3>No drawing on this floor</h3><p>Import a PDF page or image, then align it to the property.</p><button className="button primary full-width" onClick={()=>setModal('import')}>Import drawing</button></div>:inspectorTab==='Alignment'?<>
              <button className="button secondary full-width two-point-trigger" disabled={plan.locked||!hasImage} onClick={startAlignment}><Crosshair size={18}/>Two-point alignment</button><p className="two-point-help">Match two plan corners to the building.</p>
              {alignmentUndo&&<button className="text-button undo-alignment" disabled={plan.locked} onClick={undoAlignment}>Undo last alignment</button>}
              <div className="slider-field">{shared?<SavedOpacitySlider key={floor.id} of={drawingItem} value={Math.round(floor.plan.opacity*100)} exact={floor.plan.opacity*100} onFade={percent=>setFading(percent===null?null:{id:floor.id,opacity:percent/100})} onCommit={percent=>changePlan({opacity:percent/100})}/>:<><label htmlFor="opacity">Opacity<strong>{Math.round(plan.opacity*100)}%</strong></label><input id="opacity" type="range" min="0" max="100" value={Math.round(plan.opacity*100)} onChange={e=>changePlan({opacity:Number(e.target.value)/100},'opacity')}/></>}<div className="range-labels"><span>Map</span><span>Plan</span></div></div>
              <div className="alignment-quick-actions"><button onClick={()=>changePlan({opacity:0.5,visible:true})}>50% overlay</button><button onClick={()=>changePlan({visible:!plan.visible})}>{plan.visible?<EyeSlash size={14}/>:<Eye size={14}/>} {plan.visible?'Hide plan':'Show plan'}</button></div>
              <button className="button secondary full-width align-here" disabled={plan.locked} onClick={()=>{const center=mapApi.current?.getCenter();if(center)bringPlanTo(center)}}><Crosshair size={16}/>Bring plan to map center</button>
              <fieldset className="alignment-fields" disabled={plan.locked}><PlanNumber of={drawingItem} key={floor.id+':rotation'} label="Rotation" value={plan.rotation} min={-180} max={180} unit="°" onChange={v=>changePlan({rotation:v})}/><PlanNumber of={drawingItem} key={floor.id+':width'} label="Width" value={Number(plan.width.toFixed(1))} exact={plan.width} min={5} max={1000} step={1} unit="m" onChange={setWidth}/><p className="field-hint">Height scales proportionally.</p><div className="position-title">Position</div><div className="coordinate-fields"><PlanNumber of={drawingItem} key={floor.id+':lat'} label="Latitude" value={plan.lat} min={-85} max={85} step={0.00001} digits={5} onChange={v=>changePlan({lat:v})}/><PlanNumber of={drawingItem} key={floor.id+':lng'} label="Longitude" value={plan.lng} min={-180} max={180} step={0.00001} digits={5} onChange={v=>changePlan({lng:v})}/></div><div className="nudge-buttons"><IconButton label="Nudge plan north 1 metre" onClick={()=>nudge(0,1)}><ArrowUp size={18}/></IconButton><IconButton label="Nudge plan south 1 metre" onClick={()=>nudge(0,-1)}><ArrowDown size={18}/></IconButton><IconButton label="Nudge plan west 1 metre" onClick={()=>nudge(-1,0)}><ArrowLeft size={18}/></IconButton><IconButton label="Nudge plan east 1 metre" onClick={()=>nudge(1,0)}><ArrowRight size={18}/></IconButton></div></fieldset>
              <div className="side-divider"/><p className="alignment-help">{plan.locked?'Your plan position is locked. Devices can still be added and adjusted.':'Align a known wall or boundary with the map.'}</p><button className="button primary full-width" onClick={toggleLock}>{plan.locked?<LockKeyOpen size={18}/>:<LockKey size={18}/>} {plan.locked?'Unlock alignment':'Lock alignment'}</button><button className="text-button reset-link" disabled={plan.locked} onClick={()=>{changePlan({rotation:0,width:INITIAL_PLAN.width,height:INITIAL_PLAN.width*plan.height/plan.width});toast('Rotation and scale reset.')}}>Reset rotation & scale</button>
              <div className="note teal next-step"><VideoCamera size={22}/><div><strong>Next: place your devices</strong><p>Select a camera to analyze coverage. Draw walls and obstructions to test blind spots.</p></div></div>
            </>:<>
              <label className="text-field"><span>Plan name</span>{shared?<SavedText key={floor.id} of={drawingItem} name="Plan name" value={plan.name} maxLength={PLAN_TEXT_MAX} onCommit={name=>changePlan({name})}/>:<input value={plan.name} onChange={e=>changePlan({name:e.target.value},'name')}/>}</label><div className="detail-list">{plan.sourcePdf&&<><div><span>Source PDF</span><strong>{plan.sourcePdf.filename}</strong></div><div><span>Selected page</span><strong>{plan.sourcePdf.pageNumber} of {plan.sourcePdf.pageCount}</strong></div></>}<div><span>Building</span><strong>{building?.name}</strong></div><div><span>Level</span><strong>{floor.name}</strong></div><div><span>Dimensions</span><strong>{plan.width.toFixed(1)} × {plan.height.toFixed(1)} m</strong></div><div><span>Alignment</span><strong>{plan.locked?'Locked':'Editable'}</strong></div><div><span>Map coordinates</span><strong>WGS 84</strong></div></div>
              <button className="button secondary full-width" disabled={plan.locked} onClick={()=>{const c=mapApi.current?.getCenter();if(c)bringPlanTo(c)}}><Crosshair size={18}/>Move plan to map center</button><button className="button secondary full-width" onClick={()=>fileInput.current?.click()}><UploadSimple size={18}/>{isMissing?'Import drawing':'Replace drawing'}</button><div className="note"><Info size={18}/><span>The sample plan is fictional and is not surveyed to this location. Align your own drawing before using measurements.</span></div>
            </>}
          </div></>}
        {!shared&&<div className="inspector-footer" hidden={Boolean(alignment)}><ShieldCheck size={15}/><span>Saved on this device · export a backup</span></div>}
      </aside>
    </main>
    <div role="status">{!windowNoticeHost&&noticeCard}</div>
    {windowNoticeHost&&createPortal(noticeCard,windowNoticeHost)}
    {shared&&<div role="status" className="sr-only">{unsavedNews?.host===null&&unsavedLine}</div>}
    {shared&&<div className="sr-only"><div role="status" className="colleague-news">{theirNews?.host===null&&colleagueNews}</div></div>}
    {!isBarred&&theirNews?.host?.isConnected&&createPortal(<span className="sr-only">{colleagueNews}</span>,theirNews.host)}
    {!isBarred&&unsavedNews?.host?.isConnected&&createPortal(<span className="sr-only">{unsavedLine}</span>,unsavedNews.host)}
    {mayEdit&&<input ref={chooserRef} className="sr-only" type="file" accept="application/pdf,.pdf,image/png,image/jpeg,image/webp" onClick={()=>setChoosingFile(true)} onChange={e=>{setChoosingFile(false);importImage(e.target.files[0])}}/>}
    {!shared&&<input ref={projectInput} className="sr-only" type="file" accept=".json" onChange={e=>importProject(e.target.files[0])}/>}
    {mayEdit&&modal==='import'&&<Modal title="Bring your site into focus" description="Import a drawing for the active floor, then align it to the site." onClose={closeModal}><button className="upload-zone" onClick={()=>fileInput.current?.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();importImage(e.dataTransfer.files[0])}}><UploadSimple size={34}/><strong>{importBusy?'Opening your plan…':'Choose a site plan'}</strong><span>or drag a drawing here</span><small>PDF up to 50 MB · PNG, JPG or WebP up to 12 MB</small></button><div className="import-steps"><span><b>1</b> Choose drawing</span><span><b>2</b> Align to map</span><span><b>3</b> Place devices</span></div><p className="modal-note">PDFs open in a page picker. The selected page replaces only this floor’s drawing; its device coordinates are retained. Add another floor to keep more pages. CAD drawings can be exported as PDF first.</p><button className="text-button sample-pdf-button" disabled={importBusy} onClick={openSamplePdf}><FileImage size={17}/>Try a sample PDF drawing set</button><br/><button className="text-button" onClick={openProjectFile}>Open an exported PhySec project instead<ArrowRight size={15}/></button></Modal>}
    {inWindow&&!isBarred&&<Modal title={SHARED_PROJECT_MESSAGES.deletedTitle(inWindow.name)} onClose={closeModal}><DeletedPanel rows={inWindowRows} textOf={textOfUnsaved} again={mayEdit?againFloors.map(f=>({id:f.id,label:againLabel(f),press:()=>addFloorAgain(f.id)})):[]} onLetGo={mayEdit?()=>letGo(deletedPlace,inWindow.name):undefined} onClose={closeModal}/></Modal>}
    {mayEdit&&modal==='pdf'&&pdfFile&&<Modal wide className="pdf-modal" title="Choose a PDF page" description={pdfFile.name} onClose={closeModal}><PdfPickerBoundary key={pdfImportToken}>{Picker=><Suspense fallback={<div className="pdf-opening" role="status">Opening PDF importer…</div>}><Picker key={pdfImportToken} file={pdfFile} onImport={image=>importPdfPage(image,pdfImportToken)} onChooseAnother={()=>{cancelImport();setModal('import')}} onCancel={closeModal}/></Suspense>}</PdfPickerBoundary></Modal>}
    {modal==='overview'&&<Modal title={project.name} description="A property-wide physical security concept." onClose={closeModal}><div className="project-overview"><Buildings size={40} weight="duotone"/><div><strong>{live.buildings.length} buildings · {live.floors.length} floors</strong><p>{allDevices?allDevices.length+' devices · '+allRoutes.length+' cable routes':SHARED_PROJECT_MESSAGES.countedOnce}</p></div></div><div className="detail-list"><div><span>Active floor</span><strong>{building?.name} / {floor.name}</strong></div>{!shared&&<div><span>Local save</span><strong>{saveStatus==='saved'?'Saved on this device':saveStatus}</strong></div>}<div><span>Basemap</span><strong>{basemapLabel}</strong></div></div><div className="note"><Info size={20}/><span>Each floor keeps its own drawing, alignment, equipment and routes.{!shared&&' Export a project file to transfer or back up your work.'}</span></div><div className="modal-actions">{mayEdit&&<button className="button secondary" onClick={openProjectFile}><UploadSimple size={18}/>Open project</button>}<button className="button primary" onClick={closeModal}>{mayEdit?'Continue designing':'Close'}</button></div></Modal>}
    {modal==='equipment'&&<Modal wide className="workflow-modal" title="Equipment" description={mayEdit?'Choose a generic device or review equipment across the property.':'Review equipment across the property.'} onClose={closeModal}><EquipmentPanel mayEdit={mayEdit} project={live} waiting={<EveryFloor project={live} floorLine={floorLine} isDown={isDown}>{()=>null}</EveryFloor>} saved={!shared} onPlace={chooseCatalog} onLocate={locateDevice} onClose={closeModal}/></Modal>}
    {shared&&UNAVAILABLE_TITLES[modal]&&<Modal key={modal} title={UNAVAILABLE_TITLES[modal]} onClose={closeModal}><p>{SHARED_PROJECT_MESSAGES.unavailable}</p></Modal>}
    {!shared&&modal==='revisions'&&<Modal wide className="workflow-modal" title="Design revisions" description="Save named versions, compare layouts, or return to a previous design." onClose={closeModal}>
      <RevisionPanel project={project} revisions={revisions} locked={historyLocked}
        onSave={name=>addRevision(createProjectRevision(project,name))} onRestore={restoreRevision} onDelete={removeRevision}
        onReview={revision => { setReviewRevision(revision); setModal('revision-review'); }}/>
    </Modal>}
    {!shared&&modal==='revision-review'&&reviewRevision&&<Modal wide className="workflow-modal" title="Share and review" onClose={closeModal}>
      <RevisionReviewOwner key={reviewRevision.id} revision={reviewRevision} onBack={() => setModal('revisions')}/>
    </Modal>}
    {modal==='materials'&&<Modal wide className="workflow-modal" title="Bill of materials" description={shared?'Review equipment and routed cable across the property.':'Review equipment, routed cable, accessories, and optional installation labor.'} onClose={closeModal}>{shared?<EveryFloor project={live} floorLine={floorLine} isDown={isDown}>{whole=><QuantitiesPanel mayEdit={mayEdit} project={whole} costsLine={SHARED_PROJECT_MESSAGES.costsUnavailable} onExportCsv={()=>exportMaterials(whole)} onClose={closeModal}/>}</EveryFloor>:<MaterialsPanel project={project} onCostsChange={costs=>setProject(p=>({...p,costs}))} onEstimateChange={estimate=>setProject(p=>({...p,estimate}))} onExportCsv={()=>exportMaterials(project)} onClose={closeModal}/>}</Modal>}
    {modal==='capacity'&&<Modal wide className="workflow-modal" title="Capacity planning" description="Estimate recording storage, camera bandwidth, switch ports and PoE across the property." onClose={closeModal}>
      <EveryFloor project={live} floorLine={floorLine} isDown={isDown}>{whole=><CapacityPanel mayEdit={mayEdit} saved={Boolean(shared)} savedAs={savedAs} retentionState={capacityState} project={whole}
        onRetentionChange={retentionDays=>setProject(current=>({...current,capacity:{retentionDays}}))}
        onChangeDevice={changeCapacityDevice} onLocate={locateDevice}/>}</EveryFloor>
      {comparePanel}
    </Modal>}
    {modal==='export'&&<Modal title="Export design" onClose={closeModal} wide className="report-export-modal">
      <ReportExportPanel project={live} floor={goneFloor(places,floor)?null:floor} dori={dori} photos={!shared} isDown={isDown} readEveryFloor={readEveryFloor} onDownload={downloadReport} onBackup={mayEdit?exportAction:undefined}/>
    </Modal>}
    {!shared&&modal==='review'&&<Modal title="Review the design" description="A clear checkpoint before taking the concept into the field." onClose={closeModal}><div className="review-summary"><div><strong>{project.floors.length}</strong><span>Floors</span></div><div><strong>{allDevices.length}</strong><span>Devices</span></div><div><strong>{allRoutes.length}</strong><span>Cable routes</span></div></div><div className="review-check"><span className={plan.locked?'check-good':'check-warn'}>{plan.locked?<CheckCircle size={24}/>:<WarningCircle size={24}/>}</span><div><strong>{plan.locked?'Plan alignment is locked':'Plan alignment is still editable'}</strong><p>{plan.locked?'Confirm the scale against a known site dimension.':'Align and lock the plan before finalizing device locations.'}</p></div></div><div className="review-check"><WarningCircle className="check-warn" size={24}/><div><strong>Field verification required</strong><p>Confirm coverage, obstructions, lighting, mounting positions and access requirements on site.</p></div></div><div className="review-check"><FileImage size={24}/><div><strong>Save a portable design file</strong><p>Export includes floors, drawings, equipment, routes, survey notes, photos and estimates. No API key is included.</p></div></div><div className="modal-actions"><button className="button secondary" onClick={closeModal}>Back to design</button><button className="button primary" onClick={openExport}><DownloadSimple size={18}/>Export design</button></div></Modal>}
    {/* In the Capacity window where it was opened there: the browser draws that window over everything else. */}
    {modal!=='capacity'&&comparePanel&&createPortal(comparePanel,document.body)}
  </div></Comparing></TheirText></TypedValues></NoticeHostContext>
}
