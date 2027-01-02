// Which line the map says about pictures that are missing (version 6 story 2.7, part 3; E07-REQ-51 to 53). A source is
// one thing that is asked for pictures: 'street' (OpenStreetMap's tiles), 'aerial' (USGS's tiles) and 'closer' (the one
// closer aerial picture of a view, from zoom 16). Google's maps tell nothing of their own pictures. MapCanvas.jsx counts
// what is in sight of each source and sends it here; the page writes what `lineOfPictures` answers.
//
// A source's line, from the pictures that are in sight now:
//
// | The source | 1 to 3 missing | 4 missing, or all of fewer than 4 | all in sight have come, or none is in sight | the map moved or zoomed | dismissed | another map |
// | --- | --- | --- | --- | --- | --- | --- |
// | Quiet | quiet | said | quiet | quiet | - | quiet |
// | Said | said | said | quiet | said | dismissed | quiet |
// | Dismissed | dismissed | dismissed | quiet | quiet: a later failure says it | - | quiet |
//
// Neither come nor missing is a picture still asked for: it takes no line away, and a line that is said stays while the
// pictures of a moved map are asked for again. `- ` means that there is no line to dismiss.
//
// One line is said at a time, and each source keeps its own state beneath it: the street line, or the aerial one, or
// else the closer one, which says that the coarser pictures are shown and so is said only while one of them has come.

export const PICTURE_TEXT = Object.freeze({
  street: 'Some street map pictures could not be loaded. Check your connection, or choose another map.',
  aerial: 'Aerial pictures could not be loaded here. They cover the United States only. Choose Street, or Google Maps if it is offered.',
  closer: 'The closer aerial pictures could not be loaded. The coarser ones are shown.',
});

export const MISSING_ENOUGH = 4;

const SOURCES = Object.keys(PICTURE_TEXT);
const QUIET = Object.freeze({ isSaid: false, isSilenced: false, come: 0 });

export const initialPictures = () => Object.freeze(Object.fromEntries(SOURCES.map((source) => [source, QUIET])));

/** `counts` is what is in sight now: `{ inSight, come, missing }`, the rest being asked for. */
function judged(state, { inSight, come, missing }) {
  if (come >= inSight) return { ...QUIET, come };
  const isEnough = missing >= MISSING_ENOUGH || (missing > 0 && missing >= inSight);
  return { isSaid: state.isSaid || (isEnough && !state.isSilenced), isSilenced: state.isSilenced, come };
}

const same = (one, other) => one.isSaid === other.isSaid && one.isSilenced === other.isSilenced && one.come === other.come;

/**
 * The events: `counts` of one `source`; `moved`, the map moved or zoomed; `dismiss` of one `source`; `reset`, another
 * map is shown.
 */
export function nextPictures(state, event) {
  const change = (source) => {
    const before = state[source];
    if (event.type === 'counts') return source === event.source ? judged(before, event) : before;
    if (event.type === 'moved') return before.isSilenced ? { ...before, isSilenced: false } : before;
    if (event.type === 'dismiss') return source === event.source && before.isSaid ? { ...before, isSaid: false, isSilenced: true } : before;
    if (event.type === 'reset') return QUIET;
    return before;
  };
  const next = Object.fromEntries(SOURCES.map((source) => [source, change(source)]));
  return SOURCES.every((source) => same(next[source], state[source])) ? state : Object.freeze(next);
}

/** The source whose line is said, or null. */
export function lineOfPictures({ street, aerial, closer }) {
  if (street.isSaid) return 'street';
  if (aerial.isSaid) return 'aerial';
  return closer.isSaid && aerial.come > 0 ? 'closer' : null;
}

/** The state with those who watch it: `view()` is the line, and `subscribe` hears of each change of it. */
export function createMapPictures() {
  let state = initialPictures();
  const listeners = new Set();
  return {
    send(event) {
      const before = lineOfPictures(state);
      state = nextPictures(state, event);
      if (lineOfPictures(state) !== before) for (const listener of [...listeners]) listener();
    },
    view: () => lineOfPictures(state),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
