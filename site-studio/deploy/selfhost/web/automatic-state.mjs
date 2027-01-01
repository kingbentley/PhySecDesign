// What the web server does about a certificate that comes from an authority (story 2.21, D-2): at its start, and
// at every look while it serves. No process and no file here: what is kept, whether the volume can be written,
// the certificate shown, the clock, the output and "ask anew" come in as arguments.
//
// One table, each row tested by its number (tests/selfhost-web.test.mjs).
//
// | Row | Certificate | Volume certificates-kept | Event | What happens |
// | --- | --- | --- | --- | --- |
// | S1 | None kept | Written | Start | Served; the authority is asked |
// | S2 | None kept | Not written | Start | Refused |
// | S3 | Kept and good | Written | Start | Served |
// | S4 | Kept and good | Not written | Start | Served, with a line: until when it is valid |
// | S5 | Kept, ended or not valid yet | Written | Start | Served; it is renewed |
// | S6 | Kept, ended or not valid yet | Not written | Start | Refused |
// | S7 | Kept and damaged | Written | Start | Moved aside, said once; then as S1, and a second start is S1 |
// | S8 | Kept and damaged | Not written | Start | Refused, nothing moved |
// | S9 | Kept and unreadable | Either | Start | Refused with the file's name, nothing moved |
// | L1 | None yet | Either | Look in the first 30 s | Nothing |
// | L2 | None yet, authority silent or refusing | Written | Look later | That there is none and what to check; again each hour |
// | L3 | None yet | Not written | Look later | That there is none and that the volume cannot be written; again each hour |
// | L4 | None yet | Written again | Look | The authority is asked anew, as a try that could not use the volume is not made again by itself; at most once in an hour, later where it is due sooner |
// | L5 | None after 7 days, and each 7 days | Either | Look | The authority is asked anew: the asking ends for good after 30 days |
// | L6 | One not seen before, however late | Either | Look | Its serial and end, once; seen again: nothing |
// | L7 | Seen, more than a quarter of its lifetime left | Either, not looked at | Look | Nothing |
// | L8 | Seen, a quarter or less left | Written | Look after 30 s | That it has not been renewed; again each day |
// | L9 | Seen, a quarter or less left | Not written | Look after 30 s | The same, with the volume as the thing to mend |
// | L10 | Seen, a quarter or less left | Either | Look in the first 30 s | Only its serial |
// | L11 | Seen, ended | Either | Look | As L8 or L9, "expired" |
// | L12 | Seen, then none shown | Either | Look, or a greeting that never answers | Nothing: one greeting says nothing about the certificate |
//
// A line is said again at once when what it says to check changes (the volume stops or starts being written), so
// that no old line stands as the newest. Looks never overlap: the next is set when one has ended (run.mjs).
import { LINES } from "./lines.mjs";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** How long after the start a line says that there is no certificate yet, or that one is late. */
export const SAID_AFTER = 30_000;
/** How often the volume is tried, which writes 1 MiB, while there is no certificate or it is late. */
export const PROBE_EVERY = 30_000;
/**
 * How long without a certificate before the authority is asked anew. Caddy gives up after 30 days. Each time
 * begins its retries again, about 26 tries in the first day against 4 a day later, which the authority counts:
 * a day would pause the name at Let's Encrypt far sooner (decisions.md, D-2, 22).
 */
export const ASK_ANEW_AFTER = 7 * DAY;

/**
 * Rows S1 to S9. `kept` is "none", "good", "out_of_time", "damaged" or "unreadable". Answers
 * `{ refuse }` with "unreadable" or "unwritable", or `{ refuse: null, setAside, unwritableLine }`.
 */
export function atStart({ kept, writable }) {
  if (kept === "unreadable") return { refuse: "unreadable" };
  if (!writable && kept !== "good") return { refuse: "unwritable" };
  return { refuse: null, setAside: kept === "damaged", unwritableLine: !writable };
}

/**
 * Rows L1 to L12. `probe()` answers null or why the volume cannot be written (keptProblem); `askAnew()` has the program begin
 * its asking again; `named` says that ACME_DIRECTORY names the authority.
 */
export function watchAutomatic({ host, authority, named = false, say, now, probe, askAnew }) {
  const began = now();
  let seen = null;
  let problem = null;
  let probedAt = null;
  /** Whether the volume could not be written at a try since the authority was last asked anew. */
  let blocked = false;
  let askedAt = began;
  /** When it was last asked anew because the volume was written again: with room hovering about 1 MiB, often. */
  let mendedAt = null;
  /** The last line about a missing or late certificate: what it was about, and when. */
  let said = { about: null, at: null };

  function tryVolume(time) {
    if (probedAt === time) return;
    probedAt = time;
    problem = probe();
    if (problem) blocked = true;
  }

  /** Says `line()` when `about` differs from the last line's or `every` has passed, with the volume just tried. */
  function tell(time, every, about, line) {
    if (probedAt === null || time - probedAt >= PROBE_EVERY) tryVolume(time);
    const due = () => said.about !== about(problem) || time - said.at >= every;
    if (!due()) return;
    // True at the moment it is printed: the volume is tried again for the line itself.
    tryVolume(time);
    if (!due()) return;
    said = { about: about(problem), at: time };
    say(line(problem));
  }

  return {
    look(certificate) {
      const time = now();
      if (certificate && certificate.fingerprint !== seen?.fingerprint) {
        seen = certificate;
        said = { about: null, at: null };
        say(LINES.obtained(host, certificate));
      }
      if (!certificate && seen) return;
      if (time - began < SAID_AFTER) return;

      if (!seen) {
        const unwritable = (found) => (found ? "none, volume" : "none");
        tell(time, HOUR, unwritable, (found) => (found ? LINES.noCertificateUnwritable(host, found) : LINES.noCertificate(host, authority, named)));
        const mended = blocked && !problem && (mendedAt === null || time - mendedAt >= HOUR);
        if (mended || time - askedAt >= ASK_ANEW_AFTER) {
          if (mended) mendedAt = time;
          blocked = false;
          askedAt = time;
          askAnew();
        }
        return;
      }
      // Renewal begins with a third left, so a quarter left means that it has been failing for a while.
      if (seen.notAfter - time > (seen.notAfter - seen.notBefore) / 4) return;
      const ended = time >= seen.notAfter;
      tell(time, DAY, (found) => `late ${ended} ${Boolean(found)}`, (found) =>
        found ? LINES.notRenewedUnwritable(host, seen.notAfter, ended, found) : LINES.notRenewed(host, authority, seen.notAfter, ended, named),
      );
    },
  };
}
