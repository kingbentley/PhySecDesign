// What the start does from the first runtime to its end (story 2.21, D-1, D-7): a table of states and events,
// with no process, timer or file in it. `step(state, event)` answers the next state and what to do.
//
// One code, the last one printed (INV-1): a code is made only when the second runtime is started, and printed
// only once that runtime has said over the socket that set-up is open.
//
// A runtime is known by its number, `run`: 1 has no code, 2 has one. An event of another run is old and does
// nothing.
//
// | State      | answer open          | answer closed       | deadline            | exited                  | stop                    | stop-overdue |
// | ---------- | -------------------- | ------------------- | ------------------- | ----------------------- | ----------------------- | ------------ |
// | new        | -                    | -                   | -                   | -                       | end 0 (nothing started) | -            |
// | asking     | stop 1: restarting   | decided: serving    | stop 1: stopping 1  | end 1                   | stop 1: stopping 0      | -            |
// | restarting | - (late)             | - (late)            | - (late)            | start 2 with a code:    | stopping 0 (1 is        | kill:        |
// |            |                      |                     |                     | arming                  | already told to stop)   | stopping 1   |
// | arming     | print the code,      | decided, no code:   | stop 2: stopping 1  | end 1                   | stop 2: stopping 0      | -            |
// |            | decided: serving     | serving             |                     |                         |                         |              |
// | serving    | - (late)             | - (late)            | - (late)            | end 1                   | stop: stopping 0        | -            |
// | stopping   | - (late)             | - (late)            | - (late)            | end as decided (1 after | - (again)               | kill:        |
// |            |                      |                     |                     | a runtime that failed)  |                         | stopping 1   |
// | ended      | -                    | -                   | -                   | - (again)               | -                       | -            |
//
// `begin` starts run 1 in the state `new`, and does nothing anywhere else. Never: no answer comes (the
// deadline ends the wait); a runtime told to stop never ends (stop-overdue kills it); no stop ever comes
// (serving goes on).

export const INITIAL = Object.freeze({ name: "new", run: 0, code: null });

const to = (state, name, actions = [], more = {}) => ({ state: { ...state, name, ...more }, actions });
const stay = (state) => ({ state, actions: [] });

/** Ends a running runtime and waits for it; `code` is how the start then ends. */
const stop = (state, code, say) => to(state, "stopping", [{ do: "undecide" }, ...(say ? [{ do: "say", line: say }] : []), { do: "stop", run: state.run }], { code });
const end = (state, code, say) => to(state, "ended", [{ do: "undecide" }, ...(say ? [{ do: "say", line: say }] : []), { do: "end", code }], { code });
const start = (state, name, run) => to(state, name, [{ do: "start", run, withCode: run === 2 }], { run });
const serve = (state, actions) => to(state, "serving", [...actions, { do: "decided" }]);

const TABLE = {
  new: {
    begin: (state) => start(state, "asking", 1),
    stop: (state) => end(state, 0),
  },
  asking: {
    answer: (state, { open }) =>
      open ? to(state, "restarting", [{ do: "stop", run: 1 }]) : serve(state, [{ do: "say", line: "closed" }]),
    deadline: (state) => stop(state, 1, "no_answer"),
    exited: (state) => end(state, 1, "ended_before_answer"),
    stop: (state) => stop(state, 0),
  },
  restarting: {
    exited: (state) => start(state, "arming", 2),
    stop: (state) => to(state, "stopping", [], { code: 0 }),
    "stop-overdue": (state) => to(state, "stopping", [{ do: "say", line: "would_not_stop" }, { do: "kill", run: state.run }], { code: 1 }),
  },
  arming: {
    answer: (state, { open }) => serve(state, open ? [{ do: "print-code" }] : [{ do: "say", line: "closed" }]),
    deadline: (state) => stop(state, 1, "no_answer"),
    exited: (state) => end(state, 1, "ended_before_answer"),
    stop: (state) => stop(state, 0),
  },
  serving: {
    exited: (state) => end(state, 1, "ended_by_itself"),
    stop: (state) => stop(state, 0),
  },
  stopping: {
    // A stop that was asked for is a clean end only when the runtime ended cleanly too.
    exited: (state, { clean }) => end(state, state.code === 0 && clean === false ? 1 : state.code),
    "stop-overdue": (state) => to(state, "stopping", [{ do: "say", line: "would_not_stop" }, { do: "kill", run: state.run }], { code: 1 }),
  },
  ended: {},
};

export function step(state, event) {
  if (event.run !== undefined && event.run !== state.run) return stay(state);
  const handler = TABLE[state.name]?.[event.type];
  return handler ? handler(state, event) : stay(state);
}
