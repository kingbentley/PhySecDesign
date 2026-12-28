// The waits of what the page tries again by itself (stories 2.2 and 2.3): one at a time, and one that another has taken
// the place of does nothing later. `now` makes it at once, when the network is back or the page is shown again.

/** How long after the `n`th try that settled nothing, from 0, the next one is made. */
export const waitAfter = n => [2000, 5000, 15000][n] ?? 30000;

/**
 * `later(run, ms)` is the clock. `kind` is left on the timer's function, as `waitFor`: 'repeat' for a request made again,
 * by which the browser tests know those timers apart in the built page (heldRepeats of wall-helpers.mjs).
 */
export function createWait(later = (run, ms) => setTimeout(run, ms), kind = 'session') {
  const state = { waiting: null };
  return {
    after(ms, run) {
      const mine = () => {
        if (state.waiting !== mine) return;
        state.waiting = null;
        run();
      };
      mine.waitFor = kind;
      state.waiting = mine;
      later(mine, ms);
    },
    /** Makes what waits now; nothing when nothing does, one that is under way included. */
    now() {
      state.waiting?.();
    },
    drop() {
      state.waiting = null;
    },
    isWaiting: () => state.waiting !== null,
  };
}
