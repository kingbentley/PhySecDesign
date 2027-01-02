// What the search field holds, and the one request that it may send (version 6 story 2.7, E07-REQ-29 to 34, 43).
//
// `readSearch` is the only judge of what may leave the page: coordinates that a person typed, and whatever resembles
// them or a map link, are never sent to the address service (INV-4). `askAddresses` asks it again before it sends.

const DEFAULT_ENDPOINT = 'https://photon.komoot.io/api/';
const ENDPOINT = import.meta.env?.VITE_GEOCODING_URL || DEFAULT_ENDPOINT;
export const QUERY_LIMIT = 240;
export const TIMEOUT_MS = 10000;
const ANSWER_LIMIT = 30;

const cleanText = (value, max = 150) => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
  : '';

/** The digit of a decimal digit of any script: each script's ten lie in a row, from its zero. */
function digitOf(character) {
  let start = character.codePointAt(0);
  while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start -= 1;
  return String((character.codePointAt(0) - start) % 10);
}

/**
 * The text as it is judged, never as it is sent: one form for each way of writing a sign, a degree, a minute, a second,
 * a comma or a digit, and without characters that cannot be seen.
 */
function judged(text) {
  return text
    // Before the compatibility form, which makes the masculine ordinal, typed for a degree sign, the letter "o".
    .replace(/[º˚∘]/g, '°')
    .normalize('NFKC')
    .replace(/\p{Cf}/gu, '')
    .replace(/[‐-―−⁃﹘]/g, '-')
    .replace(/[′’‘ʹʼ´`]/g, "'")
    .replace(/[″“”ʺ]/g, '"')
    .replace(/[٫]/g, '.')
    .replace(/[،、]/g, ',')
    .replace(/\p{Nd}/gu, (digit) => (/[0-9]/.test(digit) ? digit : digitOf(digit)))
    .replace(/\s+/g, ' ')
    .trim();
}

// A number of a coordinate, and one with its hemisphere before it, after it, or with none.
const NUMBER = '(?:\\d+(?:\\.\\d*)?|\\.\\d+)';
const PART = `(?:([NSEW])\\s*([+-]?${NUMBER})\\s*°?|([+-]?${NUMBER})\\s*°?(?:\\s*([NSEW]))?)`;
const PAIR = new RegExp(`^${PART}(?:\\s*,\\s*|\\s+)${PART}$`, 'i');

/** The two numbers that `text` writes as latitude and longitude in decimal degrees, or null where it writes none. */
function readPair(text) {
  const bare = /^\((.*)\)$/.exec(text)?.[1] ?? /^\[(.*)\]$/.exec(text)?.[1] ?? text;
  const match = PAIR.exec(bare.trim());
  if (!match) return null;
  const part = (at) => ({ letter: (match[at] ?? match[at + 3])?.toUpperCase(), number: match[at + 1] ?? match[at + 2] });
  const [first, second] = [part(1), part(5)];
  if (!first.letter && !second.letter) return { lat: Number(first.number), lng: Number(second.number) };
  // With letters, each number has one and no sign, and the letters give the order.
  if (!first.letter || !second.letter || /^[+-]/.test(first.number) || /^[+-]/.test(second.number)) return null;
  const isNorthSouth = ({ letter }) => letter === 'N' || letter === 'S';
  if (isNorthSouth(first) === isNorthSouth(second)) return null;
  const [north, east] = isNorthSouth(first) ? [first, second] : [second, first];
  const signed = ({ letter, number }) => (letter === 'S' || letter === 'W' ? -1 : 1) * Number(number);
  return { lat: signed(north), lng: signed(east) };
}

// The words that a coordinate is written with. A text with no other letters than these is no address.
const COORDINATE_WORDS = new Set(['n', 's', 'e', 'w', 'd', 'm', 'o', 'north', 'south', 'east', 'west',
  'lat', 'latitude', 'lon', 'lng', 'long', 'longitude', 'deg', 'degs', 'degree', 'degrees',
  'min', 'mins', 'minute', 'minutes', 'sec', 'secs', 'second', 'seconds', 'and']);
// A postcode of digits with a hyphen, as in the United States, Poland, Brazil, Portugal and Japan.
const POSTCODE = /^\d{2,5}-\d{3,4}$/;

/** Whether a text that `readPair` does not read still looks like coordinates or a map link. */
function looksLikeCoordinates(text) {
  // A map link, with or without its scheme, and a "geo:" text.
  if (/:\/\/|\bgeo:|\bwww\.|\b[a-z0-9-]+\.(?:com|org|net|gl|app|io|me)\b|\b[a-z0-9-]+\.[a-z]{2,}\/\S/i.test(text)) return true;
  // A number with a sign and decimals, which no address has, and two numbers of degrees.
  if (/(?<![\d\p{L}.,])[+-]\d+[.,]\d{2,}/u.test(text) || (text.match(/\d\s*°/g)?.length ?? 0) >= 2) return true;
  // Degrees before minutes, seconds or a hemisphere, and degrees written out.
  if (/\d\s*°\s*(?:\d|'|"|[NSEW](?![\p{L}]))/iu.test(text)) return true;
  if (/\d\s*(?:deg|degs|degree|degrees)(?![\p{L}])/iu.test(text)) return true;
  // Minutes and then seconds.
  if (/\d\s*'\s*\d+(?:[.,]\d+)?\s*(?:"|'')/.test(text)) return true;
  if (/\b(?:lat|latitude|lon|lng|longitude)\b\s*[:=]?\s*[+-]?\d+[.,]\d/i.test(text)) return true;
  // Degrees, minutes and seconds, or minutes with decimals, as numbers alone beside a hemisphere.
  const minutes = '\\d{1,3} \\d{1,2}(?: \\d{1,2}(?:\\.\\d+)?|\\.\\d+)';
  if (new RegExp(`(?<![\\p{L}\\d])[NSEW] ?${minutes}|(?<![\\d.])${minutes} ?[NSEW](?!\\p{L})`, 'iu').test(text)) return true;
  // A decimal number with a north or south, and one with an east or west.
  const beside = (letters) => new RegExp(`\\d\\.\\d+\\s*°?\\s*[${letters}](?!\\p{L})|(?<!\\p{L})[${letters}]\\s*\\d+\\.\\d`, 'iu').test(text);
  if (beside('NS') && beside('EW')) return true;
  // Two decimal numbers side by side, two long ones anywhere, or one longer than any address has.
  if (/\d[.,]\d+\s*°?\s*[NSEW]?\s*[,;/ ]\s*[NSEW]?\s*[+-]?\d+[.,]\d/i.test(text)) return true;
  if ((text.match(/\d\.\d{3,}/g)?.length ?? 0) >= 2 || (text.match(/\d,\d{3,}/g)?.length ?? 0) >= 2) return true;
  if (/\d\.\d{4,}/.test(text)) return true;
  // A grid reference of the military or the transverse Mercator kind.
  if (/^\d{1,2}\s?[C-X]\s?[A-Z]{2}\s?\d{2,5}\s?\d{2,5}$/i.test(text) || (text.match(/\d{6,}/g)?.length ?? 0) >= 2) return true;
  // Nothing but numbers and the words of a coordinate: two numbers, or one with a point or a mark. A lone number
  // without one is a postcode or the like.
  const words = text.match(/\p{L}+/gu) ?? [];
  if (!words.every((word) => COORDINATE_WORDS.has(word.toLowerCase())) || POSTCODE.test(text)) return false;
  const numbers = text.match(/\d+/g)?.length ?? 0;
  return numbers >= 2 || (numbers === 1 && (/[.,]\d|\d[.,]|[°'"]/.test(text) || /^[+-]/.test(text)));
}

/**
 * What the field holds: `{ kind: 'coordinates', lat, lng, text }`, `{ kind: 'address', text }`, which alone may be
 * sent, or why nothing is done: 'empty', 'short', 'long', 'range' or 'unreadable'.
 */
export function readSearch(raw) {
  const text = cleanText(String(raw ?? ''), QUERY_LIMIT + 1);
  const seen = judged(text);
  if (!seen) return { kind: 'empty' };
  const pair = readPair(seen);
  if (pair) {
    return Math.abs(pair.lat) <= 85 && Math.abs(pair.lng) <= 180 ? { kind: 'coordinates', ...pair, text } : { kind: 'range' };
  }
  if (looksLikeCoordinates(seen)) return { kind: 'unreadable' };
  if (text.length > QUERY_LIMIT) return { kind: 'long' };
  if (text.length < 3) return { kind: 'short' };
  return { kind: 'address', text };
}

/** Up to five places of the service's answer, by name and address; throws where the answer cannot be used. */
function placesOf(data) {
  const features = data?.features;
  if (!Array.isArray(features)) throw failure('unusable');
  const seen = new Set();
  const results = [];
  for (const feature of features.slice(0, ANSWER_LIMIT)) {
    if (feature?.geometry?.type !== 'Point') continue;
    const coordinates = feature.geometry.coordinates;
    if (!Array.isArray(coordinates)) continue;
    const [lng, lat] = coordinates;
    if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180) continue;
    const p = feature.properties || {};
    const address = [cleanText(p.housenumber, 30), cleanText(p.street)].filter(Boolean).join(' ');
    const name = cleanText(p.name);
    const locality = [...new Set([p.city, p.district, p.county, p.state, p.postcode, p.country].map(v => cleanText(v, 90)).filter(Boolean))];
    const label = name || address || locality.shift() || 'Map location';
    const detail = [address && address !== label ? address : '', ...locality].filter(Boolean).join(', ').slice(0, 300);
    const key = lat.toFixed(6) + ',' + lng.toFixed(6) + ':' + label.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    results.push({ id: key, label, detail, lat, lng });
    if (results.length === 5) break;
  }
  // Places were answered and none can be shown: that is not "nothing found".
  if (features.length && !results.length) throw failure('unusable');
  return results;
}

/** A failed search; `why` is 'busy', 'timeout', 'unreachable', 'unavailable' or 'unusable'. */
function failure(why) {
  return Object.assign(new Error(`Address search: ${why}`), { why });
}

const abortError = () => new DOMException('Address search cancelled.', 'AbortError');

/**
 * Asks Photon (OpenStreetMap data) once for an address, from the person's own browser: the text, the number of results
 * and the language, with no cookie and no path of the page (E07-REQ-30). Call on an explicit press only. For production,
 * configure VITE_GEOCODING_URL to a suitable hosted or self-managed Photon endpoint
 * (https://github.com/komoot/photon#demo-server).
 */
export async function askAddresses(query, { signal } = {}) {
  if (signal?.aborted) throw abortError();
  const read = readSearch(query);
  if (read.kind !== 'address') throw new TypeError('Only an address is sent to the address service.');
  const controller = new AbortController();
  let timedOut = false;
  const cancel = () => controller.abort(abortError());
  signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException('Address search timed out.', 'TimeoutError'));
  }, TIMEOUT_MS);
  try {
    const url = new URL(ENDPOINT);
    url.searchParams.set('q', read.text);
    url.searchParams.set('limit', '5');
    url.searchParams.set('lang', 'en');
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' }, credentials: 'omit', referrerPolicy: 'strict-origin' });
    if (!response.ok) throw failure(response.status === 429 ? 'busy' : 'unavailable');
    const data = await response.json();
    if (signal?.aborted) throw abortError();
    return placesOf(data);
  } catch (error) {
    if (signal?.aborted) throw abortError();
    if (timedOut) throw failure('timeout');
    if (error?.why) throw error;
    if (error instanceof SyntaxError) throw failure('unusable');
    throw failure('unreachable');
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}
