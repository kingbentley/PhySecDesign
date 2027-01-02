import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Buildings, CaretDown, CaretRight, FileImage, Plus, PencilSimple, Trash, Check, WarningCircle, Stack } from '@phosphor-icons/react';
import SaveMark, { saveStateText } from './sync/SaveMark.jsx';
import { isLoaded } from './floorLoaded.js';
import { SHARED_PROJECT_MESSAGES } from './projects/sharedProject.js';
import CompareButton from './sync/CompareButton.jsx';
import { CONFLICT } from './sync/saveState.js';
import DeletePlaceBox from './DeletePlaceBox.jsx';
import './floors.css';

const cleanName = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');
// The rules for a name in the browser's own project. A shared project gives the server's instead (story 2.1), with
// the words before a reason; its form then takes any length, so that a name too long is refused and not cut.
const OWN_NAME_RULES = {
  clean: cleanName,
  same: (a, b) => cleanName(a).toLocaleLowerCase() === cleanName(b).toLocaleLowerCase(),
  problem: (name) => !name ? 'Enter a name to continue.' : name.length > 80 ? 'Use 80 characters or fewer.' : '',
  refused: (reason) => reason,
  maxLength: 80,
};
const plural = (count, singular) => `${count} ${singular}${count === 1 ? '' : 's'}`;

// Renaming the project and removing a floor are offered only where their handler is given: a shared
// project gives neither (story 2.1). Without `mayEdit` nothing is: the list only shows and chooses floors.
//
// In a shared project Save hands the name over and the form closes, with the focus on the button that the form belongs to
// (version 6 story 2.3, story 8). `names` then answers how the store has each name: `stateOf(item, id)` is SAVING, UNSAVED,
// CONFLICT or undefined; `isHeld(floorId)` whether the store has the floor, which can be opened only then, and `canRename` whether
// its name can be changed; `canRemove(item, id)` whether it may be removed from the page, and `remove` does so;
// `saved(item, id)` what the store holds of it, and `mayHold` what it may come to hold; `formOpened()` hears of each
// form opened. Of a floor or a building that was deleted and is still on the page (version 6 story 2.6, part 3),
// `deleted(item, one)` answers the line that says who deleted it, or null, `unsaved(item, id)` how many items there are
// not saved, and `showUnsaved(item, id)` shows them; one is not renamed or given a floor, and its name is free.
// A floor that is not loaded (version 6 story 2.6, E06-REQ-16, 17) says "Not opened yet", with the number of
// its devices while that is still true, and nothing of its drawing, walls or obstructions; `opening` is the one being read.
//
// `removal`, of a shared project alone, is the deletion of a floor or a building (version 6 story 2.6, part 4):
// `{ current, focus, refusalOf(item, id), ask(item, id), confirm(), close() }`, `current` being what DeletePlaceBox.jsx
// shows with its `item` and `id`, or null, and `focus` `{ key }`, a new one each time the list is to take the focus at
// the control with that `data-focus`. `reveal`, `{ buildingId, form }`, is the building to unfold, and with `form`, `{ item, id }`, the item
// whose form is opened with the focus in its field. `onTyped(typed, of)` hears of the name the open form holds that it did not
// open with, or of null (version 6 story 2.3), with `of`, `{ item, id, buildingId }` of that form, `item` being
// 'newFloor' or 'newBuilding' for a new one.
export default function FloorManager({
  project,
  onSelectFloor,
  onAddBuilding,
  onRenameBuilding,
  onAddFloor,
  onRenameFloor,
  onRemoveFloor,
  onRenameProject,
  nameRules = OWN_NAME_RULES,
  names = null,
  onTyped,
  missingLine,
  opening = null,
  removal = null,
  reveal = null,
  disabled = false,
  mayEdit = true,
}) {
  const [managingChosen, setManaging] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const [openEditor, setEditor] = useState(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState(null);
  const [pending, setPending] = useState(false);
  const managing = mayEdit && managingChosen;
  const editor = mayEdit ? openEditor : null;
  const inputId = useId();
  const input = useRef(null);
  const section = useRef(null);
  /** The button of a shared project that takes the focus once it is drawn again, by its `data-focus`. */
  const focusNext = useRef(null);
  const buildings = project?.buildings ?? [];
  const floors = project?.floors ?? [];
  const locked = disabled || pending;
  const activeBuildingId = floors.find((floor) => floor.id === project?.activeFloorId)?.buildingId;

  // With the name the item has by now, which may not be the one the form began with.
  const presentName = editor?.kind === 'floor' ? floors.find((floor) => floor.id === editor.id)?.name : editor?.kind === 'building' ? buildings.find((building) => building.id === editor.id)?.name : undefined;
  const typed = editor && [editor.name, presentName ?? editor.name].every((name) => nameRules.clean(draft) !== nameRules.clean(name)) ? nameRules.clean(draft) : null;
  useLayoutEffect(() => { onTyped?.(typed, typed === null ? null : { item: editor.kind, id: editor.id, buildingId: editor.buildingId }); }, [typed, editor?.kind, editor?.id]);
  useLayoutEffect(() => () => onTyped?.(null, null), []);

  useEffect(() => {
    if (activeBuildingId) setCollapsed((state) => ({ ...state, [activeBuildingId]: false }));
  }, [project?.activeFloorId, activeBuildingId]);

  const current = removal?.current ?? null;
  const isOut = current?.phase === 'sending' || current?.phase === 'unknown';
  /** Whether the building or floor `id` is being deleted: it is then neither renamed nor given a floor. */
  const isGoing = (item, id) => isOut && current.item === item && current.id === id;

  // The building of the floor that an answer is shown at is unfolded.
  useLayoutEffect(() => {
    if (current?.item !== 'floor') return;
    const buildingId = floors.find((floor) => floor.id === current.id)?.buildingId;
    if (buildingId) setCollapsed((state) => ({ ...state, [buildingId]: false }));
  }, [current?.id, current?.phase]);

  // Where a deleted floor or building was (E06-REQ-58). Without "Manage" open, its button.
  useLayoutEffect(() => {
    const key = removal?.focus?.key;
    if (!key) return;
    (section.current.querySelector(`[data-focus="${key}"]`) ?? section.current.querySelector('.floor-manage-button'))?.focus();
  }, [removal?.focus]);

  // A person who may no longer edit: a form left open is closed.
  useEffect(() => {
    if (mayEdit) return;
    if (openEditor) closeEditor();
    setManaging(false);
    setRemoving(null);
    if (current?.phase === 'asking') removal.close();
  }, [mayEdit]);

  useEffect(() => {
    if (!reveal) return;
    setCollapsed((state) => ({ ...state, [reveal.buildingId]: false }));
    if (reveal.form) openFor(reveal.form);
  }, [reveal]);

  /** `from` is where the focus returns to from a comparison. */
  function startEditor(kind, id, name = '', buildingId, from) {
    // A name in conflict is compared, not typed over (version 6 story 2.5, E05-REQ-11).
    if ((kind === 'building' || kind === 'floor') && names?.stateOf(kind, id) === CONFLICT) {
      names.compare(kind, id, from);
      return false;
    }
    names?.formOpened();
    closeQuestion();
    // `seen` is the item's name as the form has shown it.
    setEditor({ kind, id, buildingId, name, seen: name });
    setDraft(name);
    setError('');
    setRemoving(null);
    if (buildingId) setCollapsed((state) => ({ ...state, [buildingId]: false }));
    return true;
  }

  /** Opens the form of the building or floor `id`, as chosen in the list of unsaved edits, with the focus in its field. */
  function openFor({ item, id }) {
    const found = (item === 'floor' ? floors : buildings).find((one) => one.id === id);
    if (locked || !mayEdit || !found || names?.deleted(item, found)) return;
    setManaging(true);
    // Chosen in the list, which closed with the focus on the save status.
    toFocus.current = startEditor(item, id, found.name, item === 'floor' ? found.buildingId : undefined, document.activeElement);
  }
  // A form that was open already keeps its field, which does not take the focus again by itself.
  const toFocus = useRef(false);
  useEffect(() => {
    if (!toFocus.current || !input.current) return;
    toFocus.current = false;
    input.current.focus();
  });
  useLayoutEffect(() => {
    if (!focusNext.current) return;
    // A button that a form stands in place of: the form's field.
    (section.current.querySelector(`[data-focus="${focusNext.current}"]`) ?? input.current)?.focus();
    focusNext.current = null;
  });

  const isBuildingForm = (kind) => kind === 'building' || kind === 'newBuilding';

  function closeEditor() {
    setEditor(null);
    setDraft('');
    setError('');
  }

  /** The form closes by Save or Cancel: in a shared project the focus goes to the button that it belongs to. */
  function leaveEditor() {
    if (names) focusNext.current = editor.id ? `rename ${editor.id}` : editor.kind === 'newFloor' ? `add floor ${editor.buildingId}` : 'add building';
    closeEditor();
  }

  /** A question or an answer that stays open is closed as the person goes on to something else. */
  function closeQuestion() {
    if (current && !isOut) removal.close();
  }

  /** Cancel or Close under a floor or building: the focus goes back to its Delete button. */
  function leaveQuestion() {
    focusNext.current = `delete ${current.id}`;
    removal.close();
  }

  const deleteButton = (item, one) => {
    // One that the store has nothing of is removed, not deleted.
    if (!removal || names.canRemove(item, one.id) || names.deleted(item, one)) return null;
    const refused = removal.refusalOf(item, one.id);
    const refusedId = `${inputId}-keeps-${one.id}`;
    return <>
      <button type="button" className="floor-icon-button floor-remove-button floor-delete-button" aria-label={SHARED_PROJECT_MESSAGES.deleteName(one.name)} title={refused || 'Delete'} data-focus={`delete ${one.id}`} aria-disabled={Boolean(refused) || undefined} aria-describedby={refused ? refusedId : undefined} disabled={locked || isOut} onClick={() => {
        // A form that holds a typed name stays: it is something begun, which the page says to finish first.
        if (typed === null) closeEditor();
        removal.ask(item, one.id);
      }}><Trash size={13} /></button>
      {refused && <span id={refusedId} className="sr-only">{refused}</span>}
    </>;
  };

  const deleteBox = (item, one) => current?.item === item && current.id === one.id && <DeletePlaceBox current={current} disabled={locked || !mayEdit} onConfirm={removal.confirm} onClose={leaveQuestion} />;

  /** Why the form does not save `name`, or ''. */
  function refusalOf(name) {
    if (names && editor.kind !== 'project') {
      // A deleted one's name is free (E06-REQ-49). The one that the form is of stays, so that its own name is known.
      const live = {
        buildings: buildings.filter((one) => one.id === editor.id || !names.deleted('building', one)),
        floors: floors.filter((one) => one.id === editor.id || !names.deleted('floor', one)),
      };
      const reason = nameRules.form({ kind: isBuildingForm(editor.kind) ? 'building' : 'floor', id: editor.id, buildingId: editor.buildingId, opened: editor.seen }, name, live, names.mayHold);
      // The person has seen the other name now: a second Save replaces it.
      if (reason === nameRules.changed) setEditor({ ...editor, seen: presentName });
      return reason;
    }
    const problem = nameRules.problem(name);
    if (problem) return problem;
    let siblings = [];
    if (isBuildingForm(editor.kind)) siblings = buildings;
    if (editor.kind === 'floor' || editor.kind === 'newFloor') siblings = floors.filter((floor) => floor.buildingId === editor.buildingId);
    if (!siblings.some((item) => item.id !== editor.id && nameRules.same(item.name, name))) return '';
    return isBuildingForm(editor.kind) ? 'A building already uses this name.' : 'A floor in this building already uses this name.';
  }

  function saveName(event) {
    event.preventDefault();
    if (locked || !editor) return;
    const name = nameRules.clean(draft);
    const reason = refusalOf(name);
    if (reason) { setError(nameRules.refused(reason)); return; }
    leaveEditor();
    if (editor.kind === 'project') onRenameProject(name);
    if (editor.kind === 'building') onRenameBuilding(editor.id, name);
    if (editor.kind === 'newBuilding') onAddBuilding(name);
    if (editor.kind === 'floor') onRenameFloor(editor.id, name);
    if (editor.kind === 'newFloor') onAddFloor(editor.buildingId, name);
  }

  /** Takes a building or a floor that the store has nothing of from the page. */
  function removeUnsaved(item, one) {
    setRemoving(null);
    if (!names.remove(item, one.id)) return;
    // A form of what goes with it is closed; any other keeps what was typed in it.
    if (editor && (editor.id === one.id || editor.buildingId === one.id || floors.some((floor) => floor.id === editor.id && floor.buildingId === one.id))) closeEditor();
    focusNext.current = item === 'floor' ? `add floor ${one.buildingId}` : 'add building';
  }

  const removeButton = (item, one) => names?.canRemove(item, one.id) && <button className="floor-icon-button floor-remove-button" aria-label={`Remove ${one.name}`} title="Remove" data-focus={`remove ${one.id}`} disabled={locked} onClick={() => {
    // What is on it would go with it, and there is no way back: asked first.
    if (!names.holds(item, one.id)) { removeUnsaved(item, one); return; }
    closeEditor();
    closeQuestion();
    setRemoving(one.id);
  }}><Trash size={13} /></button>;

  /** The question before a new building or floor goes with what is on it, in the look of the question of a deletion. */
  const removeBox = (item, one) => mayEdit && removing === one.id && names?.canRemove(item, one.id) && <div className="delete-place" role="group" aria-label={`Confirm removal of ${one.name}`} onKeyDown={(event) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    keepUnsaved(one);
  }}>
    <h3 className="delete-place-title">{SHARED_PROJECT_MESSAGES.removeQuestion(one.name)}</h3>
    <p>{SHARED_PROJECT_MESSAGES.removeWhat}</p>
    <div className="delete-place-actions">
      <button type="button" className="ui-button ui-button-quiet delete-place-close" autoFocus onClick={() => keepUnsaved(one)}>{SHARED_PROJECT_MESSAGES.cancel}</button>
      <button type="button" className="ui-button ui-button-danger delete-place-confirm" disabled={locked} onClick={() => removeUnsaved(item, one)}>{SHARED_PROJECT_MESSAGES.removeYes[item]}</button>
    </div>
  </div>;

  /** Cancel or Escape in that question: the focus goes back to Remove. */
  function keepUnsaved(one) {
    focusNext.current = `remove ${one.id}`;
    setRemoving(null);
  }

  /** Who deleted the building or floor, and the button to what is not saved there; nothing of one that was not deleted. */
  const deletedLine = (item, one) => {
    const said = names?.deleted(item, one);
    if (!said) return null;
    const count = names.unsaved(item, one.id);
    return <p className="floor-deleted-line">{said}{count > 0 && <> <button type="button" className="ui-button ui-button-quiet" aria-label={`${SHARED_PROJECT_MESSAGES.showNotSaved(count)} in ${one.name}`} onClick={() => names.showUnsaved(item, one.id)}>{SHARED_PROJECT_MESSAGES.showNotSaved(count)}</button></>}</p>;
  };

  async function removeFloor(id) {
    if (locked || floors.length <= 1) return;
    setPending(true);
    setError('');
    try { await onRemoveFloor(id); setRemoving(null); }
    catch (reason) { setError(reason?.message || 'This floor could not be removed. Try again.'); }
    finally { setPending(false); }
  }

  function editorForm(label, placeholder, isNew = false) {
    const saved = editor.id && names?.saved(editor.kind, editor.id)?.name;
    // Where the store holds another name than the page shows, or has given the page another since the form opened.
    const isSavedShown = Boolean(saved) && (saved !== presentName || presentName !== editor.name);
    return <form className="floor-inline-form" onSubmit={saveName} onKeyDown={(event) => {
      if (event.key === 'Escape') { event.stopPropagation(); leaveEditor(); }
    }}>
      <label htmlFor={inputId}>{label}</label>
      <input ref={input} id={inputId} autoFocus autoComplete="off" maxLength={nameRules.maxLength} value={draft} placeholder={placeholder} disabled={locked} aria-invalid={Boolean(error)} aria-describedby={[isSavedShown && `${inputId}-saved`, error && `${inputId}-error`].filter(Boolean).join(' ') || undefined} onChange={(event) => { setDraft(event.target.value); setError(''); }} />
      {isSavedShown && <p id={`${inputId}-saved`} className="floor-form-help floor-saved-name">Saved name: {saved}</p>}
      {editor?.kind === 'newFloor' && <p className="floor-form-help">Import a drawing after adding the floor.</p>}
      {error && <p id={`${inputId}-error`} className="floor-form-error" role="alert">{error}</p>}
      <div className="floor-form-actions">
        <button className="floor-action-muted" type="button" onClick={leaveEditor}>Cancel</button>
        <button className="floor-action-primary" type="submit" disabled={locked || !cleanName(draft)}>{isNew ? 'Add' : 'Save'}<Check size={13} weight="bold" /></button>
      </div>
    </form>;
  }

  // A held Enter goes on to whatever has just taken the focus: it would save the form that the press opened, open one on
  // the button that the focus went to, or both in turn. One press does one thing.
  const ignoreHeldEnter = (event) => { if (event.key === 'Enter' && event.repeat) event.preventDefault(); };

  return <section ref={section} className="floor-manager" aria-label="Project buildings and floors" onKeyDown={ignoreHeldEnter}>
    <div className="floor-heading"><h2>Project</h2>{mayEdit && <button className={'floor-manage-button' + (managing ? ' is-active' : '')} disabled={locked} aria-expanded={managing} onClick={() => {
      setManaging((value) => !value); closeEditor(); setRemoving(null); closeQuestion();
    }}>{managing ? <><Check size={12} />Done</> : 'Manage'}</button>}</div>

    <div className="floor-project-title"><Buildings size={18} /><strong title={project?.name}>{project?.name || 'Untitled project'}</strong>{managing && onRenameProject && <button className="floor-icon-button" aria-label="Rename project" title="Rename project" disabled={locked} onClick={() => startEditor('project', undefined, project?.name)}><PencilSimple size={14} /></button>}</div>
    {editor?.kind === 'project' && editorForm('Project name', 'Name this project')}

    <div className="floor-building-list">
      {buildings.map((building) => {
        const buildingFloors = floors.filter((floor) => floor.buildingId === building.id);
        const isCollapsed = Boolean(collapsed[building.id]);
        const buildingState = names?.stateOf('building', building.id);
        const isBuildingGone = Boolean(names?.deleted('building', building));
        return <div className="floor-building-group" key={building.id}>
          <div className="floor-building-heading">
            <button className="floor-building-toggle" data-focus={`building ${building.id}`} aria-expanded={!isCollapsed} disabled={locked} onClick={() => setCollapsed((state) => ({ ...state, [building.id]: !isCollapsed }))} title={building.name}>
              {isCollapsed ? <CaretRight size={12} weight="bold" /> : <CaretDown size={12} weight="bold" />}<Buildings size={16} /><span>{building.name}</span>{buildingState && <SaveMark state={buildingState} />}<small>{buildingFloors.filter((floor) => !names?.deleted('floor', floor)).length}</small>
            </button>
            {managing && !isBuildingGone && <button className="floor-icon-button" aria-label={`Rename ${building.name}`} title="Rename building" data-focus={`rename ${building.id}`} disabled={locked || isGoing('building', building.id)} onClick={event => startEditor('building', building.id, building.name, undefined, event.currentTarget)}><PencilSimple size={14} /></button>}
            {managing && removeButton('building', building)}
            {managing && deleteButton('building', building)}
          </div>
          {deleteBox('building', building)}
          {removeBox('building', building)}
          {buildingState === CONFLICT && <CompareButton of={{ item: 'building', id: building.id }}/>}
          {deletedLine('building', building)}
          {editor?.kind === 'building' && editor.id === building.id && editorForm('Building name', 'e.g. Building A')}
          {!isCollapsed && <div className="floor-list">
            {buildingFloors.map((floor) => {
              const active = floor.id === project?.activeFloorId;
              const loaded = isLoaded(floor);
              const deviceCount = loaded ? floor.devices.length : floor.devicesTold;
              const routeCount = floor.routes?.length ?? 0;
              const barrierCount = floor.barriers?.length ?? 0;
              const hasDrawing = loaded && Boolean(floor.plan?.url);
              // In a shared project, a floor whose drawing is placed and not on this page names it (E01-REQ-38).
              const missing = loaded ? missingLine?.(floor.plan) : null;
              const drawing = hasDrawing ? 'Drawing' : missing ? 'Drawing not saved' : 'No drawing';
              const unread = opening === floor.id ? SHARED_PROJECT_MESSAGES.opening : SHARED_PROJECT_MESSAGES.notOpened;
              const state = names?.stateOf('floor', floor.id);
              // One that the store does not have yet cannot be opened.
              const isWaiting = names && !names.isHeld(floor.id);
              const gone = names?.deleted('floor', floor);
              // A deleted floor that was never read has nothing to open.
              const isShut = isWaiting || Boolean(gone && !loaded);
              const waitingId = `${inputId}-waiting-${floor.id}`;
              return <div className="floor-item-wrap" key={floor.id}>
                <div className={'floor-row' + (active ? ' is-active' : '')}>
                  <button className="floor-select" data-focus={`floor ${floor.id}`} aria-current={active ? 'page' : undefined} aria-label={[floor.name, ...(loaded ? [hasDrawing ? 'drawing attached' : missing ? 'drawing not saved' : 'no drawing', plural(deviceCount, 'device'), plural(barrierCount, 'barrier')] : [unread.toLowerCase().replace('\u2026', ''), ...(deviceCount === undefined ? [] : [plural(deviceCount, 'device')])]), ...(state ? [saveStateText({ state }).toLowerCase()] : []), ...(gone ? ['deleted'] : [])].join(', ')} title={floor.name} disabled={locked} aria-disabled={isShut || undefined} aria-describedby={isWaiting && !gone ? waitingId : undefined} onClick={() => { if (!isShut) onSelectFloor(floor.id); }}>
                    {hasDrawing ? <FileImage size={17} /> : <Stack size={17} />}
                    <span className="floor-row-copy"><strong>{floor.name}</strong>{loaded ? <small><span className={hasDrawing ? 'floor-drawing-present' : 'floor-drawing-missing'}>{drawing}</span><span className="floor-meta-dot">·</span>{plural(deviceCount, 'device')}</small> : <small className="floor-unread"><span>{unread}</span>{deviceCount !== undefined && opening !== floor.id && <><span className="floor-meta-dot">·</span>{plural(deviceCount, 'device')}</>}</small>}{state && <SaveMark state={state} />}</span>
                  </button>
                  {managing && <div className="floor-row-actions">{(!names || (!gone && names.canRename(floor.id))) && <button className="floor-icon-button" aria-label={`Rename floor ${floor.name}`} title="Rename floor" data-focus={`rename ${floor.id}`} disabled={locked || isGoing('floor', floor.id)} onClick={event => startEditor('floor', floor.id, floor.name, building.id, event.currentTarget)}><PencilSimple size={13} /></button>}{removeButton('floor', floor)}{deleteButton('floor', floor)}{onRemoveFloor && <button className="floor-icon-button floor-remove-button" aria-label={`Remove floor ${floor.name}`} title={floors.length <= 1 ? 'Keep at least one floor in the project' : 'Remove floor'} disabled={locked || floors.length <= 1} onClick={() => { setRemoving(floor.id); closeEditor(); }}><Trash size={13} /></button>}</div>}
                </div>
                {deleteBox('floor', floor)}
                {removeBox('floor', floor)}
                {state === CONFLICT && <CompareButton of={{ item: 'floor', id: floor.id }}/>}
                {deletedLine('floor', floor)}
                {isWaiting && !gone && <p id={waitingId} className="floor-waiting-line">Can be opened once it is saved.</p>}
                {missing && <p className="drawing-line">{missing}</p>}
                {editor?.kind === 'floor' && editor.id === floor.id && editorForm('Floor name', 'e.g. Ground floor')}
                {onRemoveFloor && mayEdit && removing === floor.id && <div className="floor-remove-confirm" role="group" aria-label={`Confirm removal of ${floor.name}`}>
                  <div className="floor-remove-title"><WarningCircle size={16} /><strong>Remove “{floor.name}”?</strong></div>
                  <p>This removes {hasDrawing ? 'its drawing, ' : ''}{plural(deviceCount, 'device')}, {plural(routeCount, 'route')}, {plural(barrierCount, 'barrier')}, and {plural(floor.surveyNotes?.length ?? 0, 'survey note')} including attached photos.</p>
                  {error && <p className="floor-form-error" role="alert">{error}</p>}
                  <div className="floor-form-actions"><button className="floor-action-muted" disabled={pending} onClick={() => { setRemoving(null); setError(''); }}>Cancel</button><button className="floor-action-danger" disabled={locked || floors.length <= 1} onClick={() => removeFloor(floor.id)}>{pending ? 'Removing…' : 'Remove floor'}</button></div>
                </div>}
              </div>;
            })}
            {buildingFloors.length === 0 && <p className="floor-empty-building">No floors added</p>}
            {managing && !isBuildingGone && !(editor?.kind === 'newFloor' && editor.buildingId === building.id) && <button className="floor-add-button" data-focus={`add floor ${building.id}`} disabled={locked || isGoing('building', building.id)} onClick={() => startEditor('newFloor', undefined, '', building.id)}><Plus size={13} />Add floor</button>}
            {editor?.kind === 'newFloor' && editor.buildingId === building.id && editorForm(`New floor in ${building.name}`, 'e.g. Level 2', true)}
          </div>}
        </div>;
      })}
    </div>
    {managing && <div className="floor-management-footer">
      {editor?.kind === 'newBuilding' ? editorForm('New building', 'e.g. Building B', true) : <button className="floor-add-building" data-focus="add building" disabled={locked} onClick={() => startEditor('newBuilding')}><Plus size={14} />Add building</button>}
      <p>Each floor has its own drawing, devices, cable routes, walls and obstructions.</p>
    </div>}
  </section>;
}
