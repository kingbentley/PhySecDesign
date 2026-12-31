// What the start does from the first runtime to its end (story 2.21, D-1, D-7): a table of states and events,
// with no process, timer or file in it. `step(state, event)` answers the next state and what to do.
//
// One code, the last one printed (INV-1): a code is made only when the second runtime is started, and printed
// only once that runtime has said over the socket that set-up is open.
//
// A runtime is known by its number, `run`: 1 has no code, 2 has one. An event of another run is old and does
// nothing.
//
// Set-up completed (F1): `completed` says that installation.json already holds that note. A start that has the
// note and hears `open` has lost records: no code. Without the note, a `closed` is written down (`noting`), and
// while set-up is open the runtime with the code is asked again every few seconds (`waiting`) until it says so.
//
// | State      | answer open          | answer closed       | deadline            | exited                  | stop                    | stop-overdue |
// | ---------- | -------------------- | ------------------- | ------------------- | ----------------------- | ----------------------- | ------------ |
// | new        | -                    | -                   | -                   | -                       | end 0 (nothing started) | -            |
// | asking     | not completed:       | completed: decided: | stop 1: stopping 1  | end 1                   | stop 1: stopping 0      | -            |
// |            | stop 1: restarting.  | serving. Else note, |                     |                         |                         |              |
// |            | completed: stop 1,   | decided: noting     |                     |                         |                         |              |
// |            | records missing:     |                     |                     |                         |                         |              |
// |            | stopping 1           |                     |                     |                         |                         |              |
// | restarting | - (late)             | - (late)            | - (late)            | start 2 with a code:    | stopping 0 (1 is        | kill:        |
// |            |                      |                     |                     | arming                  | already told to stop)   | stopping 1   |
// | arming     | print the code, ask  | note, decided, no   | stop 2: stopping 1  | end 1                   | stop 2: stopping 0      | -            |
// |            | again, decided:      | code: noting        |                     |                         |                         |              |
// |            | waiting              |                     |                     |                         |                         |              |
// | waiting    | - (twice)            | note: noting        | - (late)            | end 1                   | stop: stopping 0        | -            |
// | noting     | - (late)             | - (twice)           | - (late)            | end 1                   | stop: stopping 0        | -            |
// | serving    | - (late)             | - (late)            | - (late)            | end 1                   | stop: stopping 0        | -            |
// | stopping   | - (late)             | - (late)            | - (late)            | end as decided (1 after | - (again)               | kill:        |
// |            |                      |                     |                     | a runtime that failed)  |                         | stopping 1   |
// | ended      | -                    | -                   | -                   | - (again)               | -                       | -            |
//
// The note's own events. In `noting`: `noted` goes to serving; `note-failed` says a line the first time only and
// asks for a `retry`, which writes again. In every other state all three do nothing: late, or twice.
//
// `begin` starts run 1 in the state `new`, and does nothing anywhere else. Never: no answer comes before the
// deadline (the deadline ends the wait); no `closed` comes while waiting (set-up is not completed: it asks on);
// the note is never written (it tries on and serves); a runtime told to stop never ends (stop-overdue kills
// it); no stop ever comes (serving goes on).

export const INITIAL = Object.freeze({ name: "new", run: 0, code: null, completed: false, noteSaid: false });

const to = (state, name, actions = [], more = {}) => ({ state: { ...state, name, ...more }, actions });
const stay = (state) => ({ state, actions: [] });

/** Ends a running runtime and waits for it; `code` is how the start then ends. */
const stop = (state, code, say) => to(state, "stopping", [{ do: "undecide" }, ...(say ? [{ do: "say", line: say }] : []), { do: "stop", run: state.run }], { code });
const end = (state, code, say) => to(state, "ended", [{ do: "undecide" }, ...(say ? [{ do: "say", line: say }] : []), { do: "end", code }], { code });
const start = (state, name, run) => to(state, name, [{ do: "start", run, withCode: run === 2 }], { run });
const serve = (state, actions) => to(state, "serving", [...actions, { do: "decided" }]);
/** An administrator exists: that is written down first, unless the record already says so. */
const closed = (state) => {
  const say = { do: "say", line: "closed" };
  return state.completed ? serve(state, [say]) : to(state, "noting", [say, { do: "note" }, { do: "decided" }]);
};
/** A runtime that answered and serves: it can end by itself, or be stopped. */
const running = {
  exited: (state) => end(state, 1, "ended_by_itself"),
  stop: (state) => stop(state, 0),
};

const TABLE = {
  new: {
    begin: (state) => start(state, "asking", 1),
    stop: (state) => end(state, 0),
  },
  asking: {
    answer: (state, { open }) => {
      if (!open) return closed(state);
      return state.completed ? stop(state, 1, "records_missing") : to(state, "restarting", [{ do: "stop", run: 1 }]);
    },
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
    answer: (state, { open }) => (open ? to(state, "waiting", [{ do: "print-code" }, { do: "watch", run: state.run }, { do: "decided" }]) : closed(state)),
    deadline: (state) => stop(state, 1, "no_answer"),
    exited: (state) => end(state, 1, "ended_before_answer"),
    stop: (state) => stop(state, 0),
  },
  waiting: {
    ...running,
    answer: (state, { open }) => (open ? stay(state) : to(state, "noting", [{ do: "note" }])),
  },
  noting: {
    ...running,
    noted: (state) => to(state, "serving", [], { completed: true }),
    "note-failed": (state, { code }) =>
      to(state, "noting", [...(state.noteSaid ? [] : [{ do: "say", line: "note_failed", detail: code }]), { do: "retry" }], { noteSaid: true }),
    retry: (state) => to(state, "noting", [{ do: "note" }]),
  },
  serving: running,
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
