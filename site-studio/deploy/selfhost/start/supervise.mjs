// Carries out the table in machine.mjs with a real runtime, or a stand-in for one (story 2.21). Everything
// outside comes in as an argument, so that the order of start, ask and print is tested without Docker.
//
// `deps`:
// - startRuntime(code): a runtime with that set-up code, or without one for null. Answers
//   `{ exited: Promise<{ clean }>, stop(), kill() }`. Throws when it cannot start.
// - askState(): the set-up state, "open", "closed" or null when there is no answer in the exact form.
// - makeCode(), printCode(code), say(line name, detail), decided(), undecide().
// - setUpCompleted: whether installation.json says that set-up was completed. noteSetUp(): writes that; throws.
// - timing (optional): `{ answerMs, pollMs, pollMaxMs, watchMs, stopMs }`.
import { INITIAL, step } from "./machine.mjs";

// `pollMs` doubles up to `pollMaxMs` after each ask without an answer, so that a route that fails for the whole
// time is not asked, and logged, thousands of times. `watchMs` is the pause while set-up is open, and between
// two tries to write the note.
export const TIMING = Object.freeze({ answerMs: 60_000, pollMs: 50, pollMaxMs: 2000, watchMs: 5000, stopMs: 65_000 });

/** Answers `{ stop, done }`: `stop()` asks for a clean end; `done` resolves to the exit code. */
export function supervise(deps) {
  const timing = { ...TIMING, ...deps.timing };
  let state = { ...INITIAL, completed: deps.setUpCompleted === true };
  let code = null;
  const runtimes = new Map();
  const timers = new Set();
  let resolve;
  const done = new Promise((done_) => (resolve = done_));
  let over = false;

  const after = (ms, then) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      then();
    }, ms);
    timers.add(timer);
  };

  function finish(exitCode) {
    if (over) return;
    over = true;
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    resolve(exitCode);
  }

  /** Anything unexpected: no code, the runtimes are ended by force, and the start ends with 1. */
  function fail(error) {
    if (over) return;
    state = { ...state, name: "ended", code: 1 };
    try {
      deps.say("unexpected", error?.code ?? error?.name ?? "unknown");
      deps.undecide();
    } catch {
      // Nothing more to do: the end follows.
    }
    for (const runtime of runtimes.values()) {
      try {
        runtime.kill();
      } catch {
        // Already gone.
      }
    }
    finish(1);
  }

  const pause = (ms) => new Promise((next) => after(ms, next));

  async function poll(run) {
    try {
      let wait = timing.pollMs;
      // Until this run's state has its answer, or has left the states that wait for one.
      while (!over && state.run === run && (state.name === "asking" || state.name === "arming")) {
        const answer = await deps.askState();
        if (answer === "open" || answer === "closed") {
          dispatch({ type: "answer", run, open: answer === "open" });
          return;
        }
        await pause(wait);
        wait = Math.min(wait * 2, timing.pollMaxMs);
      }
    } catch (error) {
      fail(error);
    }
  }

  /** While set-up is open behind a printed code: asks, slowly, until it is completed. */
  async function watch(run) {
    try {
      while (!over && state.name === "waiting") {
        await pause(timing.watchMs);
        if (over || state.name !== "waiting") return;
        const answer = await deps.askState();
        if (answer === "open" || answer === "closed") dispatch({ type: "answer", run, open: answer === "open" });
      }
    } catch (error) {
      fail(error);
    }
  }

  const actions = {
    watch: ({ run }) => watch(run),
    note() {
      let result = { type: "noted" };
      try {
        deps.noteSetUp();
      } catch (error) {
        result = { type: "note-failed", code: error?.code ?? "unknown error" };
      }
      // After this dispatch is done, as the answer to a write.
      queueMicrotask(() => dispatch(result));
    },
    retry: () => after(timing.watchMs, () => dispatch({ type: "retry" })),
    start({ run, withCode }) {
      code = withCode ? deps.makeCode() : null;
      const runtime = deps.startRuntime(code);
      runtimes.set(run, runtime);
      runtime.exited.then(
        ({ clean }) => {
          runtimes.delete(run);
          dispatch({ type: "exited", run, clean });
        },
        (error) => fail(error),
      );
      after(timing.answerMs, () => dispatch({ type: "deadline", run }));
      // After this dispatch is done, so that the answer meets the new state.
      queueMicrotask(() => poll(run));
    },
    stop({ run }) {
      runtimes.get(run)?.stop();
      after(timing.stopMs, () => dispatch({ type: "stop-overdue", run }));
    },
    kill({ run }) {
      runtimes.get(run)?.kill();
    },
    "print-code": () => deps.printCode(code),
    say: ({ line, detail }) => deps.say(line, detail),
    decided: () => deps.decided(),
    undecide: () => deps.undecide(),
    end: ({ code: exitCode }) => finish(exitCode),
  };

  function dispatch(event) {
    if (over) return;
    try {
      const next = step(state, event);
      state = next.state;
      for (const action of next.actions) actions[action.do](action);
    } catch (error) {
      fail(error);
    }
  }

  return {
    begin: () => dispatch({ type: "begin" }),
    stop: () => dispatch({ type: "stop" }),
    done,
  };
}
