// The Activity page's CSV export (story 1.14, spec 5; D-11, D-16, D-19; criteria 10, 15 and 16,
// supporting 17), built in the browser from the read route.
//
// - `csvCell`: D-11's formula guard first (a cell beginning `=`, `+`, `-`, `@`, a tab or a carriage
//   return gets an apostrophe), then the same apostrophe before a `=`, `+`, `-` or `@` that follows a
//   `;` or a line break inside the value with only white space or quotes between (SCRUM-345: a
//   spreadsheet that splits on `;` takes a quote in the middle of a field as an ordinary character, so
//   it starts a cell there), then RFC 4180 quoting (a cell holding a comma, a quote or a line
//   break is quoted, its quotes doubled), so the apostrophes sit inside the quotes. A reader that
//   splits on commas gets the value with those apostrophes and nothing else changed.
// - `csvRow`, `csvFile`: UTF-8's byte-order mark, wording.md's header row, one row an entry, every
//   line ended by CRLF. Times are ISO 8601 in UTC with seconds (D-19), the times inside a Detail too.
// - `exportActivity`: the read, 500 entries a request, cursor after cursor until `next` is null, with a
//   copy of the filters it was given, so a later Apply changes nothing; it stops on the first read that
//   is not entries, and on its signal, which it hands to every read so the request itself is aborted.
//   It answers the whole file only when every read answered: nothing partial is ever saved.
//
// An entry's Who, What and Detail come from `describeEntry`, and its marks from `marksOf` and
// `ACTIVITY_MARK_LABELS`, in shared/activity.ts (D-10): the export never writes an entry's words
// itself. Via is the name of the access token an agent acted with, or empty (story 1.19, D-19). The
// read's most and the not-known network address words come from there too (story 1.14's whole-story
// review, #14). It imports nothing else, so `tests/` loads it under `node --test`.
import { ACTIVITY_MARK_LABELS, ACTIVITY_READ_MAX, NETWORK_ADDRESS_NOT_KNOWN, UNKNOWN_NETWORK_ADDRESS, describeEntry, marksOf } from '../../shared/activity.ts';

/** The entries an export asks for in each read (D-11): the read's most, from shared/activity.ts. */
export const ACTIVITY_EXPORT_PAGE_SIZE = ACTIVITY_READ_MAX;

/** The header row (wording.md, Export). */
export const ACTIVITY_CSV_HEADER = ['Time (UTC)', 'Last time (UTC)', 'Who', 'Via', 'What', 'Detail', 'Account', "Account's email", 'Project', 'Network address', 'Count', 'Marks'];

/** UTF-8's byte-order mark, so a spreadsheet reads the file as UTF-8. */
const BYTE_ORDER_MARK = '\uFEFF';
const LINE_END = '\r\n';

/** D-11's guard: what a spreadsheet may read as the start of a formula. */
const FORMULA_START = /^[=+\-@\t\r]/;
/** SCRUM-345: where a cell can start inside a value for a reader that splits on `;`, up to a formula character. */
const FORMULA_INSIDE = /([;\r\n][\s"]*)(?=[=+\-@])/g;
/** RFC 4180: what makes a cell quoted. */
const NEEDS_QUOTES = /[",\r\n]/;

/** One cell: the formula guards, then RFC 4180 quoting. A missing value is an empty cell. */
export function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  text = text.replace(FORMULA_INSIDE, "$1'");
  if (NEEDS_QUOTES.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** One line: the cells, each through `csvCell`, joined by commas and ended by CRLF. */
export function csvRow(cells) {
  return `${cells.map(csvCell).join(',')}${LINE_END}`;
}

/** An instant as D-19's export time: ISO 8601 in UTC with seconds (`2026-12-09T14:03:22Z`). */
function utcTime(iso) {
  return new Date(iso).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** The Network address cell (wording.md, Export): the address, the not-known words, or empty. */
function networkCell(address) {
  if (address === null || address === undefined) return '';
  return address === UNKNOWN_NETWORK_ADDRESS ? NETWORK_ADDRESS_NOT_KNOWN : address;
}

/**
 * An entry's cells, in the header's order. A failure entry's Account and Account's email cells are
 * the accounts it names, joined by "; " (D-4, D-11); any other entry's are its subject's, at the time.
 */
function entryCells(entry) {
  const { who, what, detail } = describeEntry(entry, utcTime);
  const marks = marksOf(entry);
  const named = marks.includes('failed');
  return [
    utcTime(entry.at),
    utcTime(entry.lastAt),
    who,
    entry.actor.via?.tokenName ?? '',
    what,
    detail,
    named ? entry.accounts.map((account) => account.name).join('; ') : entry.subject?.name ?? '',
    named ? entry.accounts.map((account) => account.email).join('; ') : entry.subject?.email ?? '',
    entry.project?.name ?? '',
    networkCell(entry.networkAddress),
    entry.count,
    marks.map((mark) => ACTIVITY_MARK_LABELS[mark]).join('; '),
  ];
}

/** The whole file from its row lines: the byte-order mark, the header, then the rows. */
function fileOf(rows) {
  return `${BYTE_ORDER_MARK}${csvRow(ACTIVITY_CSV_HEADER)}${rows.join('')}`;
}

/** The file of `entries` (each as the read answers it), newest first as given. */
export function csvFile(entries) {
  return fileOf(entries.map((entry) => csvRow(entryCells(entry))));
}

/** The file's name in the viewer's date (wording.md): `activity-log-‹YYYY-MM-DD›.csv`. */
export function exportFileName(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `activity-log-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.csv`;
}

/**
 * Exports the log read with `filters` (copied now: the filters applied when the export starts).
 * `readPage(filters, before, { limit, signal })` answers as activityClient.js's `readActivity`
 * does. `onProgress(count)` hears the entries read so far after each read. Answers
 * `{ kind: 'done', count, file }`; `{ kind: 'cancelled' }` once `signal` has fired, whatever the read
 * answered (an aborted read is never a failure); or `{ kind: 'failed', outcome }` for the first read
 * that answered anything but entries, or whose cursor would not move on (then `outcome` is
 * `{ kind: 'failed' }`). Only `done` carries a file.
 *
 * @returns {Promise<{ kind: 'done', count: number, file: string } | { kind: 'cancelled' } | { kind: 'failed', outcome: { kind: string } }>}
 */
export async function exportActivity(filters, readPage, onProgress, signal) {
  const applied = { ...filters };
  const rows = [];
  let before = null;
  for (;;) {
    if (signal?.aborted) return { kind: 'cancelled' };
    const outcome = await readPage(applied, before, { limit: ACTIVITY_EXPORT_PAGE_SIZE, signal });
    if (signal?.aborted) return { kind: 'cancelled' };
    if (outcome.kind !== 'entries') return { kind: 'failed', outcome };
    for (const entry of outcome.entries) rows.push(csvRow(entryCells(entry)));
    onProgress?.(rows.length);
    if (outcome.next === null || outcome.next === undefined) break;
    // A cursor that does not move on would read forever: stopped as a failed read.
    if (outcome.entries.length === 0 || outcome.next === before) return { kind: 'failed', outcome: { kind: 'failed' } };
    before = outcome.next;
  }
  return { kind: 'done', count: rows.length, file: fileOf(rows) };
}
