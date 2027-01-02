// Which map the workspace shows, and what its list of maps says of Google Maps (version 6 story 2.7, part 1;
// E07-REQ-11 to 25). One state holds both of the epic's machines, so that what is decided and what is shown cannot
// drift apart. The page (MapCanvas.jsx) does what the state says in the same step as the event that changed it.
//
// The list's answer, about the saved Google Maps key:
//
// | The list's answer | list opened | answer | no answer, unusable, 10 s | says session ended, deactivated, set-up owed | list closed | session-ended or set-up dialog | left, signed out, other account |
// | --- | --- | --- | --- | --- | --- | --- | --- |
// | Closed | asking | a late one: nothing | nothing | nothing | - | nothing | ended |
// | Asking: "Looking for Google Maps…" | - | ready, none or unreadable | not known | nothing taken; the session is read | closed, request abandoned | closed, abandoned | ended, abandoned |
// | Ready: Google Maps can be chosen | - | does not happen: one request, one answer | the same | the same | closed, key forgotten unless Google was chosen | closed, key forgotten | ended, key forgotten |
// | None, unreadable or not known: its line | - | the same | the same | the same | closed | closed | ended |
// | Ended | nothing | nothing | nothing | nothing | nothing | nothing | nothing |
//
// After an answer about the session the open list says nothing of Google (`nothing`), and asks again when next opened.
//
// The map:
//
// | The map | Google chosen | another map chosen | script ready | script failed, or 20 s | Google refuses the key | pointer held down | session-ended or set-up dialog | left, signed out, other account |
// | --- | --- | --- | --- | --- | --- | --- | --- | --- |
// | Own map (street or aerial) | opening | that map | (from an abandoned opening) nothing | nothing | nothing | - | stays | gone |
// | Opening Google: the own map stays | stays; its key is the one of this opening | that map; the opening abandoned | Google's map at the same view; the line goes | own map; the line says so; the frame goes | own map; the line says so; the frame goes | "ready" waits until it is let go | goes on; the line is there afterwards | gone, with frame and key |
// | Google's map | stays | that map; frame and key go | does not happen: once for each frame | does not happen | own map of the same kind at the same view; the line; frame and key go | the exchange waits until it is let go | stays under the dialog | gone, with frame and key |
//
// | What else can come | What happens |
// | --- | --- |
// | Google refuses twice, or after the frame has gone | Nothing |
// | Ready and refused in one moment, with a pointer held | The later one counts: the own map stays |
// | Street or Satellite pressed while Google is opened | The own map changes; Google's opens in that kind |
// | The floor, the role or an alignment changes meanwhile | The map is exchanged all the same; what is drawn comes from the workspace |
// | The same person signs in again in the session-ended dialog | The page and its map go on |
// | A page covered for another account is shown to its own account again | As a new start with the own map (`back`) |
//
// In the state, `choice` is the map the person's last word asks for, `shown` the one under the design, and `frame` the
// one Google frame there is, `{ id, key, isReady, isRefused }`, or null. The two differ while Google is opened, and
// while an exchange waits for a pointer to be let go.

export const MAP_TEXT = Object.freeze({
  looking: 'Looking for Google Maps…',
  name: 'Google Maps',
  kinds: 'Street & satellite',
  canBeChosen: 'Google Maps can be chosen.',
  unreadable: 'Google Maps cannot be used: its saved key cannot be read. Ask an administrator.',
  unknown: 'Could not find out whether Google Maps can be used. Open this list again to try once more.',
  removed: 'The Google Maps key was removed. The map shown stays until you choose another.',
  opening: 'Opening Google Maps…',
  failed: 'Google Maps could not be opened. The map you had is still shown.',
  refused: "Google refused this installation's Google Maps key, so another map is shown. Ask an administrator to check the key.",
});

/**
 * The view that one map engine gives the next (E07-REQ-47): the same middle, and the zoom as a whole number within what
 * both maps have, 3 to 22. Google's map can stand between two zooms.
 */
export const handedView = ({ lat, lng, zoom }) => ({ lat, lng, zoom: Math.min(22, Math.max(3, Math.round(zoom))) });

const START = Object.freeze({ isEnded: false, asked: 0, list: null, choice: 'own', shown: 'own', frame: null, line: null, isHeld: false });

export const initialChoice = () => START;

/** `state` with `changes`, or `state` itself where nothing differs, so that those who watch hear of changes alone. */
const changed = (state, changes) => (Object.entries(changes).every(([key, value]) => Object.is(state[key], value)) ? state : { ...state, ...changes });

/** What may be exchanged now is: nothing while a pointer is held down on the map (E07-REQ-22). */
function settle(state) {
  if (state.isHeld) return state;
  if (state.choice === 'own' && state.shown === 'google') return { ...state, shown: 'own', frame: null };
  if (state.choice === 'google' && state.shown === 'own' && state.frame?.isReady) return { ...state, shown: 'google' };
  return state;
}

function step(state, event) {
  if (event.type === 'back') return state.isEnded ? { ...START, asked: state.asked } : state;
  if (state.isEnded) return state;
  // The frame's own events count for the frame that is there, and for no other.
  const isOfFrame = () => state.frame?.id === event.id && !state.frame.isRefused;
  switch (event.type) {
    case 'gone':
      return { ...START, isEnded: true, asked: state.asked };
    case 'open':
      return state.list ? state : { ...state, asked: state.asked + 1, list: { id: state.asked + 1, state: 'asking' } };
    case 'close':
    case 'dialog':
      return changed(state, { list: null });
    case 'answer': {
      if (state.list?.id !== event.id || state.list.state !== 'asking') return state;
      const { kind, key } = event.answer;
      const told = kind === 'ready' ? { state: 'ready', key } : { state: ['none', 'unreadable', 'unknown'].includes(kind) ? kind : 'nothing' };
      return { ...state, list: { id: event.id, ...told } };
    }
    case 'chooseGoogle': {
      if (state.list?.state !== 'ready') return state;
      const { key } = state.list;
      // Already chosen: the map or the opening that there is goes on, with the key it has. A refused one is not taken up.
      if (state.choice === 'google' || state.frame?.isRefused) return { ...state, list: null };
      const frame = state.frame ?? { id: state.asked + 1, key, isReady: false, isRefused: false };
      return { ...state, asked: Math.max(state.asked, frame.id), list: null, choice: 'google', line: null, frame };
    }
    case 'chooseOwn':
      return changed(state, { list: null, choice: 'own', line: null, frame: state.shown === 'own' ? null : state.frame });
    case 'ready':
      return isOfFrame() && !state.frame.isReady ? { ...state, frame: { ...state.frame, isReady: true } } : state;
    case 'failed':
      // Also a map that could not be made of a ready script: the own map then, at once.
      return isOfFrame() ? { ...state, choice: 'own', shown: 'own', frame: null, line: 'failed' } : state;
    case 'refused':
      if (!isOfFrame()) return state;
      return { ...state, choice: 'own', line: 'refused', frame: state.shown === 'own' ? null : { ...state.frame, isRefused: true } };
    case 'held':
      return changed(state, { isHeld: event.isHeld });
    case 'dismiss':
      return changed(state, { line: null });
    default:
      return state;
  }
}

export function nextChoice(state, event) {
  const next = step(state, event);
  return next === state ? state : settle(next);
}

/** The line above the map about Google Maps: 'opening', 'failed', 'refused' or null. */
export function lineOf({ choice, shown, line }) {
  if (choice === 'google' && shown === 'own') return 'opening';
  return shown === 'own' ? line : null;
}

/**
 * What the list of maps says in Google's place, from `list` (its state's name, or null while closed) and the map
 * shown: `{ isOffered, line, said }`, `line` being the text written there and `said` what is announced once.
 */
export function listEntry(list, shown) {
  if (list === 'asking') return { isOffered: false, line: MAP_TEXT.looking, said: '' };
  if (list === 'ready') return { isOffered: true, line: null, said: MAP_TEXT.canBeChosen };
  const line = list === 'unreadable' ? MAP_TEXT.unreadable : list === 'unknown' ? MAP_TEXT.unknown : list === 'none' && shown === 'google' ? MAP_TEXT.removed : null;
  return { isOffered: false, line, said: line ?? '' };
}

/**
 * The state with what it sends. `ask(signal)` asks the server for the key and answers `{ kind }`: 'ready' with `key`,
 * 'none', 'unreadable', 'unknown' or 'session'. One request is out at most, and one that nobody waits for any more is
 * abandoned. `onSession(answer)` hears of an answer about the session that was waited for. With `ask` null the app runs
 * without a server (E07-REQ-27): nothing is sent, and the list is answered that there is no key.
 *
 * `subscribe(listener)` hears of every change, in the step that made it. `view()` is what the page writes, the same
 * object while none of it changes, and never holds the key.
 */
export function createMapChoice({ ask, onSession = () => {} }) {
  let state = START;
  let request = null;
  let view = viewOf(state);
  const listeners = new Set();

  function viewOf({ list, choice, shown, line }) {
    return { list: list?.state ?? null, choice, shown, line: lineOf({ choice, shown, line }) };
  }

  function send(event) {
    const next = nextChoice(state, event);
    if (next === state) return;
    state = next;
    if (request && request.id !== state.list?.id) {
      request.controller.abort();
      request = null;
    }
    const seen = viewOf(state);
    if (Object.keys(seen).some((key) => seen[key] !== view[key])) view = seen;
    if (state.list?.state === 'asking' && !request) begin(state.list.id);
    for (const listener of [...listeners]) listener();
  }

  function begin(id) {
    if (!ask) {
      send({ type: 'answer', id, answer: { kind: 'none' } });
      return;
    }
    const controller = new AbortController();
    request = { id, controller };
    const answered = (answer) => {
      if (controller.signal.aborted) return;
      const isAwaited = state.list?.id === id && state.list.state === 'asking';
      send({ type: 'answer', id, answer });
      if (isAwaited && answer.kind === 'session') onSession(answer);
    };
    new Promise((resolve) => resolve(ask(controller.signal))).then(answered, () => answered({ kind: 'unknown' }));
  }

  return {
    send,
    get: () => state,
    view: () => view,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
