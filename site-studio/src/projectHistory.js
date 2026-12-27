export const UNDO_LIMIT = 40;
const EDIT_GROUP_MS = 750;

export function sameDesignValue(a, b) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameDesignValue(a[key], b[key]));
}

/**
 * Whether a person may make `action`. One who may only view the project (story 2.1) may choose the floor shown and is
 * given what the server holds; everything else changes the design.
 */
export function admitsAction(action, mayEdit) {
  return mayEdit || action.type === 'navigate' || action.type === 'saved';
}

export function createProjectHistory({ revisions = [], ...project }) {
  return { project, revisions, past: [], future: [], group: null };
}

export function projectHistoryReducer(state, action) {
  switch (action.type) {
    case 'load':
      return action.history;
    case 'navigate':
      return state.project.activeFloorId === action.id ? state
        : { ...state, project: { ...state.project, activeFloorId: action.id }, group: null };
    case 'save-revision':
      return { ...state, revisions: [action.revision, ...state.revisions], group: null };
    case 'remove-revision':
      return { ...state, revisions: state.revisions.filter(revision => revision.id !== action.id), group: null };
    case 'edit': {
      const project = typeof action.update === 'function' ? action.update(state.project) : action.update;
      if (sameDesignValue(project, state.project)) return state;
      const prior = state.past.at(-1);
      const coalesce = prior && action.group && state.group === action.group && action.time - prior.time <= EDIT_GROUP_MS;
      const entry = { before: coalesce ? prior.before : state.project, after: project, time: action.time };
      const earlier = coalesce ? state.past.slice(0, -1) : state.past.slice(1 - UNDO_LIMIT);
      const past = sameDesignValue(entry.before, entry.after) ? earlier : [...earlier, entry];
      return { ...state, project, past, future: [], group: action.group };
    }
    // What the server holds (story 2.1) is no edit: it is put into the project and into every state that undo and
    // redo go back to, so neither takes it away.
    case 'saved': {
      const saved = entry => ({ ...entry, before: action.update(entry.before), after: action.update(entry.after) });
      return { ...state, project: action.update(state.project), past: state.past.map(saved), future: state.future.map(saved), group: null };
    }
    case 'undo': {
      const entry = state.past.at(-1);
      if (!entry) return state;
      return { ...state, project: entry.before, past: state.past.slice(0, -1), future: [...state.future, entry], group: null };
    }
    case 'redo': {
      const entry = state.future.at(-1);
      if (!entry) return state;
      return { ...state, project: entry.after, past: [...state.past, entry], future: state.future.slice(0, -1), group: null };
    }
    default:
      return state;
  }
}
