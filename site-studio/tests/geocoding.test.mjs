import test from 'node:test';
import assert from 'node:assert/strict';
import { askAddresses, readSearch } from '../src/geocoding.js';

const point = (lat, lng, properties = {}) => ({
  geometry: { type: 'Point', coordinates: [lng, lat] }, properties,
});
const response = features => ({ ok: true, json: async () => ({ features }) });

/** Every request that `run` makes; each is answered with no place. */
async function requestsOf(t, run) {
  const requests = [];
  const mock = t.mock.method(globalThis, 'fetch', async (url, options) => { requests.push({ url: String(url), options }); return response([]); });
  try { await run(); } finally { mock.mock.restore(); }
  return requests;
}

test('coordinates in decimal degrees are read here, latitude first or by their letters (E07-REQ-32)', () => {
  const place = { lat: 41.8898, lng: -87.6366 };
  for (const text of [
    '41.8898, -87.6366', '41.8898 -87.6366', ' 41.8898 ,-87.6366 ', '+41.8898, -87.6366', 'N 41.8898 W 87.6366', 'N41.8898, W87.6366',
    'n 41.8898 w 87.6366', '41.8898 N 87.6366 W', '87.6366W 41.8898N', 'W 87.6366 N 41.8898', '41.8898N, 87.6366W', 'N 41.8898 87.6366 W',
    '(41.8898°, -87.6366°)', '[41.8898, -87.6366]', '41.8898° N, 87.6366° W', '41.8898º, -87.6366º', '41.8898,−87.6366', '４１.８８９８，－８７.６３６６',
  ]) {
    const read = readSearch(text);
    assert.deepEqual({ kind: read.kind, lat: read.lat, lng: read.lng }, { kind: 'coordinates', ...place }, text);
  }
  assert.deepEqual(readSearch('-33.5, 151'), { kind: 'coordinates', lat: -33.5, lng: 151, text: '-33.5, 151' });
  assert.deepEqual([readSearch('S 33.5 E 151').lat, readSearch('S 33.5 E 151').lng], [-33.5, 151]);
});

test('a sign with a letter, two letters of one way, or a letter on one number alone is not read (E07-REQ-33)', () => {
  for (const text of ['-41.8 S, 87 W', 'N -41.8, W 87', '41.8 S, +87 W', '41.8 N, 87.6 N', '41.8 E 87.6 W', '41.8 N 87.6', '41.8, 87.6 W']) {
    assert.equal(readSearch(text).kind, 'unreadable', text);
  }
});

test('the range is 85 degrees of latitude and 180 of longitude, either way (E07-REQ-34)', () => {
  for (const text of ['85, 0.5', '-85, 180', '85.0, -180', '-90, 0', '85.1, 0.5', '-85.1, 10', '0.5, 180.1', '0.5, -180.1', '90 N 10 E', 'S 86 W 10', '10 E 181 N']) {
    const beyond = !['85, 0.5', '-85, 180', '85.0, -180'].includes(text);
    assert.equal(readSearch(text).kind, beyond ? 'range' : 'coordinates', text);
  }
});

// What a person might write for a place, or copy from elsewhere, that the page does not read. None may leave the page.
export const NEVER_SENT = [
  '41°53\'23"N 87°38\'12"W', '41° 53′ 23″ N, 87° 38′ 12″ W', '41º53\'23\'\'N', '41 53 23 N 87 38 12 W', '41:53:23 N, 87:38:12 W', '41-53-23N 87-38-12W',
  'N 41° 53.390\' W 087° 38.196\'', 'N41 53.390 W087 38.196', '41d53m23s N 87d38m12s W', '41°53\'23"', '41°N 87°W', '41° N', '41°',
  '41 degrees 53 minutes N', '41 deg 53 min N, 87 deg 38 min W', '41 degrees 53 minutes north of the gate', 'north 41.5 west 87.5', 'lat 41.88 lon -87.63',
  'Latitude: 41.8898, Longitude: -87.6366', 'lat=41.8898&lng=-87.6366', 'my site lat 41.8', '41,8898 -87,6366', '41,8898; -87,6366', '41,88 87,63 N W',
  '41.2,', '41.2', '-87.6366', '.5', '41, 22, 33', '41.8898, -87.6366, 12', '-41.8 S, 87 W', 'N -41.8, W 87', '41.8 N, 87.6 N', '41.8 N 87.6',
  'geo:41.8898,-87.6366', 'GEO: 41.8898,-87.6366;u=35', 'https://maps.google.com/?q=41.8898,-87.6366', 'http://example.org/place',
  'www.openstreetmap.org/#map=19/41.8898/-87.6366', 'maps.app.goo.gl/AbCdEf123', 'google.com/maps/@41.8898,-87.6366,17z',
  '41.8898, -87.6366 Chicago', 'Gate at 41.889, -87.636 please', '41.88,-87.63 office', 'Test Hall 41.8898 87.6366', 'yard 41.88980',
  'Yard north of 41.889800 and west of 87.636600', 'Werk 41,8898 Nord 87,6366 Ouest', '北纬41.8898 东经87.6366', 'шир. ٤١٫٨٨٩٨ долг. ٨٧٫٦٣٦٦',
  '41.8898/-87.6366', '41.8898|-87.6366', '41.8898;-87.6366', '<41.8898> <-87.6366>', '41.8898,-87.6366.', '@41.8898,-87.6366,17z', '4​1.8898, -87.6366 !',
  '41 53 23 N 87 38 12 W office', 'door at N41 53.390 W087 38.196', '41.88 N the yard 87.63 W', 'yard N 41.88 fence W 87.63', '41 and 87',
  'gate 41,88 87,63', 'gate -87,636 yard', 'yard -87.63', '41° near 87° tower', 'g.co/kgs/AbCd', 'maps.example.de/@41,-87',
  '16T 448251 4636981', '16TDM4825136981', '448251 4636981', '+41 -87 +12', '41\' 53"',
];
const SENT = [
  '60606', '12 W 34th Street', '233 S Wacker Drive, Chicago', 'Hauptstraße 3, 10115 Berlin', '100 N 200 W, Provo', 'SE1 7SS', 'N1 1AA', 'SW1A 1AA',
  '60606-1234', '00-950', '01310-100', '100-0001', 'N41', 'Calle 1º de Mayo', 'Calle 5 N° 23, Springfield', '5 Long Street', 'Lat Phrao 71',
  'St. John\'s Wood', 'Rue Made-up 12,14, 75001 Paris', 'Unit 3, 12-14 High Street', 'A/B Made-up Yard', '1,000 Oaks Boulevard', 'Building 2, 14.5 Mile Road', 'Test Hall', '8FWC2345+G6',
];

test('what looks like coordinates or a map link is not read and not sent; a postcode and a street are (E07-REQ-33, INV-4)', async t => {
  const requests = await requestsOf(t, async () => {
    for (const text of NEVER_SENT) {
      const read = readSearch(text);
      assert.ok(read.kind !== 'address', `${JSON.stringify(text)} is an address`);
      await assert.rejects(askAddresses(text), TypeError, text);
    }
    for (const text of ['41.8898, -87.6366', '(41.8898°, -87.6366°)', '91, 10', '', '  ', 'ab', 'x'.repeat(241)]) await assert.rejects(askAddresses(text), TypeError, text);
  });
  assert.deepEqual(requests, []);
  for (const text of SENT) assert.equal(readSearch(text).kind, 'address', text);
  const sent = await requestsOf(t, async () => { for (const text of ['60606', '12 W 34th Street']) await askAddresses(text); });
  assert.deepEqual(sent.map(({ url }) => new URL(url).searchParams.get('q')), ['60606', '12 W 34th Street']);
});

// Every pair of ways of writing the two halves, with every way of setting them together.
test('a pair of coordinates written in any of many forms is read here or answered, and never sent (INV-4)', () => {
  const halves = (degrees, letter, sign) => [
    `${sign}${degrees}.8898`, `${sign}${degrees},8898`, `${degrees}.8898 ${letter}`, `${letter} ${degrees}.8898`, `${letter}${degrees}.8898°`, `${sign}${degrees}.8898°`,
    `${degrees}°53'23"${letter}`, `${letter} ${degrees}° 53.390'`, `${degrees} 53 23 ${letter}`, `${degrees}d 53m 23s ${letter}`, `${degrees} deg 53 min ${letter}`,
    `${sign}${degrees}.889°`, `${sign}${degrees}.88`, `${sign}${degrees}`, `${degrees}° ${letter}`,
  ];
  let count = 0;
  for (const north of halves(41, 'N', '')) {
    for (const west of halves(87, 'W', '-')) {
      for (const joined of [', ', ' ', ' , ', '; ', ' / ', '\n', ',', ' and ']) {
        for (const around of [(text) => text, (text) => `(${text})`, (text) => `${text} `]) {
          const text = around(north + joined + west);
          const { kind } = readSearch(text);
          assert.notEqual(kind, 'address', JSON.stringify(text));
          count += 1;
        }
      }
    }
  }
  assert.ok(count > 5000, String(count));
});

test('the request carries the text, the number and the language, no cookie and no path of the page (E07-REQ-30)', async t => {
  const [request, ...more] = await requestsOf(t, () => askAddresses('  12 Made-up   Lane, Springfield '));
  assert.equal(more.length, 0);
  const url = new URL(request.url);
  assert.equal(url.origin + url.pathname, 'https://photon.komoot.io/api/');
  assert.deepEqual([...url.searchParams], [['q', '12 Made-up Lane, Springfield'], ['limit', '5'], ['lang', 'en']]);
  assert.deepEqual([request.options.credentials, request.options.referrerPolicy, request.options.method ?? 'GET', request.options.body], ['omit', 'strict-origin', 'GET', undefined]);
});

test('places are cleaned, each once, five at most, and only with coordinates that can be shown (E07-REQ-38)', async t => {
  t.mock.method(globalThis, 'fetch', async () => response([
    point(41.88, -87.63, { name: 'Test\u0000 Building', housenumber: '233', street: 'S Wacker Dr', city: 'Chicago', state: 'Illinois' }),
    point(41.88, -87.63, { name: 'Test Building' }),
    point(999, 0, { name: 'Invalid' }),
    point('41.88', -87.63, { name: 'Wrong type' }),
    { geometry: { type: 'Polygon', coordinates: [] } },
    point(41.9, -87.7, { housenumber: '42', street: 'Main St', city: 'Chicago' }),
    ...[1, 2, 3, 4, 5].map(n => point(40 + n, -87, { name: `Hall ${n}` })),
  ]));
  const places = await askAddresses('QA test property Chicago');
  assert.deepEqual(places.map(({ label }) => label), ['Test Building', '42 Main St', 'Hall 1', 'Hall 2', 'Hall 3']);
  assert.match(places[0].detail, /233 S Wacker Dr, Chicago, Illinois/);
});

test('each way the service is away has its own name (E07-REQ-43)', async t => {
  let reply;
  t.mock.method(globalThis, 'fetch', async () => reply());
  const cases = [
    ['unreachable', () => { throw new TypeError('Failed to fetch'); }],
    ['unavailable', () => ({ ok: false, status: 403 })],
    ['busy', () => ({ ok: false, status: 429 })],
    ['unavailable', () => ({ ok: false, status: 500 })],
    ['unusable', () => ({ ok: true, json: async () => JSON.parse('<html>') })],
    ['unreachable', () => ({ ok: true, json: async () => { throw new TypeError('cut off'); } })],
    ['unusable', () => ({ ok: true, json: async () => ({ invalid: true }) })],
    ['unusable', () => ({ ok: true, json: async () => null })],
    ['unusable', () => response([point(999, 0), point('1', 2), null])],
  ];
  for (const [why, answer] of cases) {
    reply = answer;
    await assert.rejects(askAddresses('a made-up street'), { why }, why);
  }
  reply = () => response([]);
  assert.deepEqual(await askAddresses('a made-up street'), []);
});

test('no answer within 10 seconds ends the request, also while its body is read (E07-REQ-43)', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let isBody = false;
  const hung = signal => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  t.mock.method(globalThis, 'fetch', (_url, { signal }) => (isBody ? Promise.resolve({ ok: true, json: () => hung(signal) }) : hung(signal)));
  for (const body of [false, true]) {
    isBody = body;
    let settled = false;
    const result = assert.rejects(askAddresses('a made-up street').finally(() => { settled = true; }), { why: 'timeout' });
    t.mock.timers.tick(9999);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(settled, false);
    t.mock.timers.tick(1);
    await result;
  }
});

test('a search that is given up answers no places', async t => {
  const controller = new AbortController();
  t.mock.method(globalThis, 'fetch', async () => { controller.abort(); return response([point(41, -87, { name: 'Late' })]); });
  await assert.rejects(askAddresses('a made-up street', { signal: controller.signal }), { name: 'AbortError' });
  await assert.rejects(askAddresses('another street', { signal: controller.signal }), { name: 'AbortError' });
});
