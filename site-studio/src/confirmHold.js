// The set-up's confirm in flight (story 1.16, spec 4; rulings 2 and 3 of 2026-12-16). A confirm that
// completes owed set-up gives the session a new cookie (D-19), so a session read that was sent while
// a confirm was in flight, or across one, may have presented the cookie the confirm replaced and
// answer signed out: such an answer says nothing about the session now and must never replace a
// set-up or its one-time recovery codes. The page keeps one hold and runs every set-up's confirm
// through it (`run`); a read takes a `mark()` as it is sent and asks `crossed(mark)` when its answer
// comes. Plain module, no React; unit-tested in tests/confirm-hold.test.mjs.

/**
 * @returns {{
 *   run: <T>(request: () => Promise<T>) => Promise<T>,
 *   inFlight: () => boolean,
 *   mark: () => { started: number, settled: number, inFlight: boolean },
 *   crossed: (mark: { started: number, settled: number, inFlight: boolean }) => boolean,
 *   settled: () => Promise<void>,
 * }}
 */
export function createConfirmHold() {
  let active = 0;
  let started = 0;
  let settledCount = 0;
  let waiters = [];

  function release() {
    const waiting = waiters;
    waiters = [];
    for (const resolve of waiting) resolve();
  }

  return {
    /**
     * Runs `request` as one confirm: marked in flight while it runs, and settled (before the caller
     * sees its result) when it answers or throws. Overlapping runs are counted. Answers the request's
     * result and rethrows its error.
     */
    async run(request) {
      active += 1;
      started += 1;
      try {
        return await request();
      } finally {
        active -= 1;
        settledCount += 1;
        if (active === 0) release();
      }
    },
    /** Whether a confirm is in flight now. */
    inFlight() {
      return active > 0;
    },
    /** An opaque value, taken as a session read is sent. */
    mark() {
      return { started, settled: settledCount, inFlight: active > 0 };
    },
    /**
     * Whether a read sent at `mark` crossed a confirm: one is in flight now, was when the mark was
     * taken, or started or settled since.
     */
    crossed(mark) {
      return active > 0 || mark.inFlight || started !== mark.started || settledCount !== mark.settled;
    },
    /** A promise resolved once no confirm is in flight (at once when none is). */
    settled() {
      if (active === 0) return Promise.resolve();
      return new Promise((resolve) => { waiters.push(resolve); });
    },
  };
}
