// The life of the search at the top of the map (version 6 story 2.7, part 2; E07-REQ-29 to 45): one state, with no React
// and no DOM, so that any order of events can be run against it. AddressSearch.jsx draws it.
//
// | The search | text changed, cleared,   | pressed: an address          | pressed:    | pressed: unread- | answer          | no answer, refused,  | result  | gone (project left,      |
// |            | closed (Escape, Dismiss) |                              | coordinates | able or empty    |                 | unusable, 10 s       | chosen  | signed out, other        |
// |            |                          |                              |             |                  |                 |                      |         | account)                 |
// | idle       | idle                     | asking, or found from memory | placed      | idle, the reason | nothing         | nothing              | -       | ended                    |
// | asking     | idle, abandoned          | nothing                      | nothing     | nothing          | found           | idle, the reason     | -       | ended, abandoned         |
// | found      | idle                     | asking, or found from memory | placed      | idle, the reason | nothing         | nothing              | placed  | ended                    |
// | placed     | idle; the map stays      | asking, or found from memory | placed      | idle, the reason | nothing         | nothing              | -       | ended                    |
// | ended      | nothing                  | nothing                      | nothing     | nothing          | nothing         | nothing              | nothing | `back`: idle, all empty  |
//
// A floor that is changed or a dialog over the page is no event here: the search stays, and an answer is taken. Closing
// changes no text. An answer is taken only by the request that is awaited: an earlier one is told by its number.
// `ended` forgets the text, the results, the request and the answers kept in memory (E07-REQ-42); `back` is the page that
// goes on, uncovered, or React's second mount.
import { askAddresses, readSearch } from './geocoding.js';

const CACHE_LIMIT = 30;

export const SEARCH_TEXT = {
  disclosure: 'An address is sent to Photon, a public address service. Coordinates are not sent.',
  searching: 'Searching addresses…',
  choose: 'Choose a property',
  none: 'No matching address found',
  suggest: 'Try a street number, city and postcode, or enter coordinates.',
  located: 'Property located',
  empty: 'Enter an address, place name, or latitude, longitude.',
  short: 'Enter an address or place name with at least 3 characters.',
  long: 'Please shorten the address to 240 characters or fewer.',
  unreadable: 'Write coordinates as latitude, longitude in decimal degrees, for example 41.8898, -87.6366. Nothing was sent.',
  range: 'Latitude must be between -85 and 85, and longitude between -180 and 180. Nothing was sent.',
  busy: 'Address search is busy. Wait a moment and try again.',
  timeout: 'Address search did not answer in time. Try again, or enter coordinates.',
  unreachable: 'Address search could not be reached. Check your connection, or enter coordinates.',
  unavailable: 'Address search is not available right now. Try again later, or enter coordinates.',
  unusable: 'Address search answered something that cannot be used. Try again, or enter coordinates.',
};

const saidOfResults = (count) => (count === 0 ? `${SEARCH_TEXT.none}. ${SEARCH_TEXT.suggest}`
  : `${count} ${count === 1 ? 'address' : 'addresses'} found. ${SEARCH_TEXT.choose}.`);

const empty = { phase: 'idle', text: '', reason: null, results: [], place: null };

/**
 * `go(place)` moves the map, and is called only from within a press or a choice; `ask` is the request to the address
 * service. `view()` answers what is drawn: `{ phase, text, reason, results, place, said, turn }`, `said` being what a
 * screen reader is told and `turn` a number that is new for each outcome, so that the same one is told again.
 */
export function createPropertySearch({ go, ask = askAddresses }) {
  let state = { ...empty, said: '', turn: 0 };
  /** The request that is awaited, and how many have been made. */
  let request = null;
  let made = 0;
  /** Earlier answers of this page, the oldest first (E07-REQ-42: they go with it). */
  const known = new Map();
  const listeners = new Set();

  function put(next) {
    state = { ...state, ...next, turn: state.turn + 1 };
    for (const listener of [...listeners]) listener();
  }
  function abandon() {
    const awaited = request;
    request = null;
    awaited?.controller.abort();
  }
  const idle = (next) => put({ phase: 'idle', reason: null, results: [], place: null, said: '', ...next });
  const found = (results) => put({ phase: 'found', reason: null, results, place: null, said: saidOfResults(results.length) });
  // The typed words stay in the field: a further press can then send nothing but what the person typed.
  function placed(place) {
    put({ phase: 'placed', reason: null, results: [], place, said: `${SEARCH_TEXT.located}: ${place.label}` });
    go(place);
  }

  function press() {
    const read = readSearch(state.text);
    if (read.kind === 'coordinates') {
      placed({ id: 'coordinates', label: read.text, detail: 'Coordinates', lat: read.lat, lng: read.lng });
      return;
    }
    if (read.kind !== 'address') { idle({ reason: read.kind }); return; }
    const key = read.text.toLocaleLowerCase();
    if (known.has(key)) {
      const results = known.get(key);
      known.delete(key);
      known.set(key, results);
      found(results);
      return;
    }
    const controller = new AbortController();
    const id = made += 1;
    request = { id, key, controller };
    put({ phase: 'asking', reason: null, results: [], place: null, said: SEARCH_TEXT.searching });
    ask(read.text, { signal: controller.signal }).then(
      (places) => take(id, () => {
        known.set(key, places);
        if (known.size > CACHE_LIMIT) known.delete(known.keys().next().value);
        found(places);
      }),
      (error) => take(id, () => idle({ reason: SEARCH_TEXT[error?.why] ? error.why : 'unavailable' })),
    );
  }

  function take(id, run) {
    if (request?.id !== id) return;
    request = null;
    run();
  }

  function send(event) {
    if (state.phase === 'ended') {
      if (event.type === 'back') idle({ text: '' });
      return;
    }
    switch (event.type) {
      case 'text': abandon(); idle({ text: event.text }); break;
      case 'close': abandon(); idle(); break;
      case 'press': if (state.phase !== 'asking') press(); break;
      case 'choose': {
        const place = state.phase === 'found' && state.results.find(({ id }) => id === event.id);
        if (place) placed(place);
        break;
      }
      case 'gone': abandon(); known.clear(); put({ ...empty, phase: 'ended', said: '' }); break;
      default: break;
    }
  }

  return {
    send,
    view: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
