// Dates and times as the pages write them: day, month name and year, with a 24-hour time where one is
// shown, in the viewer's time zone. One implementation for Administration's tables and links and the
// projects list (story 2.1, review round 2). Built from `formatToParts`, so an engine's own separators
// never show. `timeZone` is for tests.

/**
 * One formatter per option set (time zone, with or without the time), made on first use and reused,
 * so a table of many rows does not build one per value (pull request 21, round 1, finding 5). The
 * viewer's own zone (no `timeZone`) is the one the browser had at first use, for the page's life.
 */
const formatters = new Map();

function formatterFor(timeZone, withTime) {
  const key = `${timeZone ?? ''}|${withTime ? 'time' : 'date'}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone,
      ...(withTime ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : {}),
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/** The parts of `at` in the viewer's time zone, in the format My account's session list uses. */
function dateParts(at, timeZone, withTime) {
  const parts = formatterFor(timeZone, withTime).formatToParts(new Date(at));
  return (type) => parts.find((item) => item.type === type)?.value ?? '';
}

/** A date: "6 December 2026". */
export function dateText(at, timeZone) {
  const part = dateParts(at, timeZone, false);
  return `${part('day')} ${part('month')} ${part('year')}`;
}

/** A date and a 24-hour time: "6 December 2026, 14:05". */
export function dateTimeText(at, timeZone) {
  const part = dateParts(at, timeZone, true);
  return `${part('day')} ${part('month')} ${part('year')}, ${part('hour')}:${part('minute')}`;
}
