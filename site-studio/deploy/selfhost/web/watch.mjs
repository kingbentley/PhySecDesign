// What happens to a certificate while the web server serves (story 2.21, D-2, 3 and 4). Every look at the files
// is one `look()`; what is read, how a pair reaches the server, the clock and the output come in as arguments.
//
// | The files at a look | What happens |
// | --- | --- |
// | As those in use | Nothing, but for the lines about time |
// | Another pair that passes the checks and holds now | Installed; a line with its serial |
// | ... that the server does not take | The pair in use stays; one line |
// | Another pair that fails the checks, or does not hold now | The pair in use stays; one line, at the second look that finds the same files, as a renewal may be half written |
// | As at a failure already said | Nothing |
//
// A pair that does not hold yet is judged again at each look, so it is taken once its time has come.
import { LINES } from "./lines.mjs";

const DAY = 24 * 60 * 60 * 1000;
const WARN_AHEAD = 14 * DAY;

/** The line a certificate's time calls for at `now`, or null. */
export function timeLine(leaf, now) {
  if (now < leaf.notBefore) return LINES.notYetValid(leaf.notBefore);
  if (now >= leaf.notAfter) return LINES.expired(leaf.notAfter);
  if (leaf.notAfter - now <= WARN_AHEAD) return LINES.expiresSoon(leaf.notAfter);
  return null;
}

/** Why a pair that passes the checks may not replace `current` at `now`, or null. */
function tooEarlyOrLate(leaf, current, now) {
  if (now < leaf.notBefore) return LINES.keptNotYet(leaf.notBefore);
  // An expired certificate is no worse than the expired one in use, and may be the one the operator means.
  if (now >= leaf.notAfter && now < current.notAfter) return LINES.keptExpired(leaf.notAfter);
  return null;
}

/**
 * `first` is the pair the server started with, `{ digest, leaf }`. `read()` answers the files as they are
 * (`{ digest, ... }`), `check(pair)` judges them, `install(pair, leaf)` gives them to the server and answers
 * `"shown"`, `"given"` (given, not yet seen) or `"refused"`.
 */
export function watchCertificate({ first, read, check, install, say, now, host }) {
  let current = { digest: first.digest, leaf: first.leaf };
  /** The files of the last look, and those a line was said about. */
  let seen = first.digest;
  let said = null;
  let timeSaid = null;

  function aboutTime() {
    const line = timeLine(current.leaf, now());
    if (line === null) return;
    // One line at once, and one each day.
    if (timeSaid !== null && now() - timeSaid < DAY) return;
    timeSaid = now();
    say(line);
  }

  return {
    async look() {
      const pair = read();
      const before = seen;
      seen = pair.digest;
      if (pair.digest === current.digest) {
        said = null;
        aboutTime();
        return;
      }
      const result = check(pair);
      const keep = result.ok ? tooEarlyOrLate(result.leaf, current.leaf, now()) : LINES.kept(result, host);
      if (keep === null) {
        if (said?.refused === pair.digest) return aboutTime();
        const taken = await install(pair, result.leaf);
        if (taken === "refused") {
          said = { refused: pair.digest };
          say(LINES.kept({ file: "certificate.pem", fault: "not_taken" }, host));
        } else {
          current = { digest: pair.digest, leaf: result.leaf };
          said = null;
          timeSaid = null;
          say(taken === "shown" ? LINES.inUse(result.leaf) : LINES.notConfirmed(result.leaf));
        }
      } else if (before === pair.digest && said?.line !== `${pair.digest} ${keep}`) {
        said = { line: `${pair.digest} ${keep}` };
        say(keep);
      }
      aboutTime();
    },
    /** The line about time that a start owes. */
    start: aboutTime,
  };
}
