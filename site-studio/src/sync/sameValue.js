// Whether two values are the same, for the save queue and for what the offer of kept edits says of them: one rule.

/** A number that JSON cannot carry (NaN) goes as null. */
const asSent = value => (typeof value === 'number' && !Number.isFinite(value) ? null : value);

/** Whether two values are the same as JSON carries them. */
export function sameValue(left, right) {
  const [a, b] = [asSent(left), asSent(right)];
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && sameValue(a[key], b[key]));
}
