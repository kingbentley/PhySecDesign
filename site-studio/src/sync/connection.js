// Whether the page is connected to its server (version 6 story 2.3, story 2; E03-REQ-06 to 08). "Not connected" says only
// what the page knows: the browser says that the network is gone, or a request that the page repeats by itself got no
// answer at all. An answer of any kind is a connection.
//
// The request layer says what it heard (`noteAnswered`), and whoever repeats a request says when one got no answer
// (`noteNoAnswer`) and whether it still has one (`watchUnanswered`). No imports, so `tests/` loads it under `node --test`.

const ANSWERED = 'site-survey-design:answered';
const NO_ANSWER = 'site-survey-design:no-answer';
const CHECK_ANSWERED = 'site-survey-design:check-answered';
const WAIT_ENDED = 'site-survey-design:wait-ended';

const note = (name) => {
  const target = globalThis.window;
  if (typeof target?.dispatchEvent === 'function') target.dispatchEvent(new Event(name));
};
/**
 * Whether an answer came since the page was loaded, or since the browser last said that the network was gone. A page
 * that starts to watch then knows better than the browser's word: the server may be on the same computer, or on a network
 * with no way out of it.
 */
let answered = false;
export const forgetAnswers = () => { answered = false; };
globalThis.window?.addEventListener?.('offline', forgetAnswers);

/** The server answered a request, whatever it said. */
export const noteAnswered = () => { answered = true; note(ANSWERED); };
/**
 * A check for others' changes was answered (version 6 story 2.4). It is a connection, but while a request that the page
 * repeats by itself is still without an answer the page goes on saying that it has none, as when the browser says that
 * the network is back: else the line would come and go with every check.
 */
export const noteCheckAnswered = () => { answered = true; note(CHECK_ANSWERED); };
/** A request that the page repeats by itself got no answer. */
export const noteNoAnswer = () => note(NO_ANSWER);

/** A request without an answer is no longer repeated, with no answer to tell of it: a floor that is wanted no more. */
export const noteWaitEnded = () => note(WAIT_ENDED);

/** Each asks one who repeats requests whether it has one that is still without an answer. */
const unanswered = new Set();
export function watchUnanswered(isUnanswered) {
  unanswered.add(isUnanswered);
  return () => unanswered.delete(isUnanswered);
}

/** The connection as the page on `page` (the window) knows it, from `open` to `close`. */
export function createConnection(page) {
  const saysOffline = () => page.navigator?.onLine === false;
  let down = saysOffline() && !answered;
  const listeners = new Set();
  const set = (next) => {
    if (next === down) return;
    down = next;
    for (const listener of listeners) listener();
  };
  const isStillWaiting = () => set([...unanswered].some((isUnanswered) => isUnanswered()));
  const heard = {
    [ANSWERED]: () => set(false),
    [CHECK_ANSWERED]: isStillWaiting,
    [NO_ANSWER]: () => set(true),
    offline: () => { forgetAnswers(); set(true); },
    online: isStillWaiting,
    // No answer came: where the browser says that the network is gone, it still is.
    [WAIT_ENDED]: () => { if (!saysOffline() || answered) isStillWaiting(); },
  };
  return {
    isDown: () => down,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    open() {
      for (const [name, listener] of Object.entries(heard)) page.addEventListener(name, listener);
      if (saysOffline() && !answered) set(true);
    },
    close() {
      for (const [name, listener] of Object.entries(heard)) page.removeEventListener(name, listener);
    },
  };
}

/**
 * Has `run(source)` when the browser says that the network is back ('online') and when the page is shown again
 * ('visible'), and returns what ends that.
 */
export function onBack(run, page = window, doc = document) {
  const online = () => run('online');
  const visible = () => { if (doc.visibilityState === 'visible') run('visible'); };
  page.addEventListener('online', online);
  doc.addEventListener('visibilitychange', visible);
  return () => {
    page.removeEventListener('online', online);
    doc.removeEventListener('visibilitychange', visible);
  };
}
