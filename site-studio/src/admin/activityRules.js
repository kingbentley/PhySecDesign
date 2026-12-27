// The Activity page's pure rules (story 1.14, spec 4; D-9, D-19), apart from the page so that
// `tests/activity-page-rules.test.mjs` loads them under `node --test`. No imports.
//
// - Dates (D-9): a date field's value (`YYYY-MM-DD`) is a day in the viewer's time zone. From is the
//   start of its day, as `new Date(y, m, d)`; To is the start of the following day, as `new Date(y, m,
//   d + 1)`, exclusive (both through `setFullYear`, so a year below 100 stays itself). Both are calendar arithmetic in local time, never "add 24 hours" and never the
//   value read as UTC, so a daylight-saving day of 23 or 25 hours is whole.
// - Times (D-19): "‹day› ‹month name› ‹year›, ‹HH›:‹mm›:‹ss›" assembled from
//   `Intl.DateTimeFormat('en-GB', …).formatToParts` in the viewer's time zone, never from `format`,
//   whose literal between the date and the time differs between engines (" at " in Chromium, ", " in
//   WebKit).

const DATE_FIELD = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Local midnight of `day` of `month` (0 to 11) of `year`, by the calendar: `setFullYear` on a local
 * midnight, as `new Date(y, m, d)` would, except that it does not read years 0 to 99 as 1900 to 1999.
 * A day past the month's end rolls over into the next month.
 */
function localDay(year, month, day) {
  const date = new Date(2000, 0, 1);
  date.setFullYear(year, month, day);
  return date;
}

/** The year, month (0 to 11) and day of a date field's value, or null when it is not a real date. */
function fieldDate(value) {
  const match = typeof value === 'string' ? DATE_FIELD.exec(value) : null;
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  const date = localDay(year, month, day);
  // A day the month does not have (30 February) rolls over: not a date.
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) return null;
  return { year, month, day };
}

/** The start of the date field's day in the viewer's time zone, or null for no date. */
export function dayStart(value) {
  const date = fieldDate(value);
  return date ? localDay(date.year, date.month, date.day) : null;
}

/** The start of the day after the date field's day in the viewer's time zone, or null for no date. */
export function dayAfter(value) {
  const date = fieldDate(value);
  return date ? localDay(date.year, date.month, date.day + 1) : null;
}

/**
 * The filters the read is sent with, from the form `{ person, group, agents, from, to }` (the select
 * values, empty for Everyone and All kinds, whether Agent actions only is ticked (story 1.19, D-19),
 * and the date fields' values): `{ ok: true, filters }`, holding
 * only what is set, with `from` and `to` as ISO 8601 instants; `{ ok: false, reason: 'badDate',
 * fields }` when a date field holds a value that is not a day this page reads (a year of five digits,
 * which a date field can hold; pull request 26, review round 1), naming the fields, `from` before
 * `to`: an empty field is no date, but a value the page cannot use is never read as none; or
 * `{ ok: false, reason: 'toBeforeFrom' }` when To's day is before From's. Either refusal shows its
 * line, and nothing is read.
 */
export function appliedFilters(form) {
  const filters = {};
  if (form.person) filters.person = form.person;
  if (form.group) filters.group = form.group;
  if (form.agents) filters.agents = true;
  const unusable = ['from', 'to'].filter((field) => typeof form[field] === 'string' && form[field] !== '' && fieldDate(form[field]) === null);
  if (unusable.length > 0) return { ok: false, reason: 'badDate', fields: unusable };
  const from = dayStart(form.from);
  const to = dayAfter(form.to);
  if (from && to && to <= from) return { ok: false, reason: 'toBeforeFrom' };
  if (from) filters.from = from.toISOString();
  if (to) filters.to = to.toISOString();
  return { ok: true, filters };
}

/** The Time cell's text from `formatToParts`' parts, whatever literals the engine put between them. */
export function timeTextFromParts(parts) {
  const part = (type) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('day')} ${part('month')} ${part('year')}, ${part('hour')}:${part('minute')}:${part('second')}`;
}

/**
 * One formatter per time zone, made on first use and reused, so a table of many rows does not build
 * one per value. The viewer's own zone (no `timeZone`) is the one the browser had at first use.
 */
const formatters = new Map();

function formatterFor(timeZone) {
  const key = timeZone ?? '';
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone,
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/** An ISO 8601 instant as the Time cell writes it (D-19), in the viewer's time zone (`timeZone` is for tests). */
export function activityTimeText(iso, timeZone) {
  return timeTextFromParts(formatterFor(timeZone).formatToParts(new Date(iso)));
}
