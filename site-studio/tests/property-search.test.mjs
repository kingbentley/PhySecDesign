// The table of the search (src/propertySearch.js; version 6 story 2.7, part 2), row by row and then in random orders.
// The address service is a stand-in: each request is held until the test answers it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SEARCH_TEXT, createPropertySearch } from '../src/propertySearch.js';

const tick = () => new Promise((resolve) => setImmediate(resolve));
const place = (n) => ({ id: `place ${n}`, label: `Hall ${n}`, detail: 'Springfield', lat: 40 + n / 100, lng: -87 });

function made() {
  const asked = [];
  const moves = [];
  const search = createPropertySearch({
    go: (to) => moves.push(to),
    ask: (text, { signal }) => new Promise((resolve, reject) => {
      const request = { text, signal, answer: (places) => resolve(places), fail: (why) => reject(Object.assign(new Error(why), { why })) };
      asked.push(request);
    }),
  });
  const type = (text) => search.send({ type: 'text', text });
  const press = () => search.send({ type: 'press' });
  const now = () => search.view();
  return { search, asked, moves, type, press, now, look: (text) => { type(text); press(); } };
}
/** A search that was brought into `phase`. */
async function inPhase(phase) {
  const s = made();
  if (phase === 'idle') return s;
  s.look('Hall street');
  if (phase === 'asking') return s;
  s.asked[0].answer([place(1), place(2)]);
  await tick();
  if (phase === 'placed') s.search.send({ type: 'choose', id: 'place 2' });
  return s;
}
const PHASES = ['idle', 'asking', 'found', 'placed'];

test('typing sends nothing; a press asks once, and a second press does nothing while it is awaited (E07-REQ-29)', async () => {
  const s = made();
  for (const text of ['H', 'Ha', 'Hal', 'Hall', 'Hall street']) s.type(text);
  assert.equal(s.asked.length, 0);
  s.press();
  s.press();
  s.press();
  assert.deepEqual([s.asked.length, s.asked[0].text, s.now().phase, s.now().said], [1, 'Hall street', 'asking', SEARCH_TEXT.searching]);
});

test('from every phase a changed text, Clear and Escape end in idle with nothing of the search before; Escape keeps the text (E07-REQ-36, 40)', async () => {
  for (const phase of PHASES) {
    for (const event of [{ type: 'text', text: 'Other' }, { type: 'text', text: '' }, { type: 'close' }]) {
      const s = await inPhase(phase);
      const text = event.type === 'close' ? s.now().text : event.text;
      const moves = s.moves.length;
      s.search.send(event);
      const { phase: after, results, place: shown, reason, said, text: kept } = s.now();
      assert.deepEqual([after, results, shown, reason, said, kept, s.moves.length], ['idle', [], null, null, '', text, moves], `${phase} ${event.type}`);
      if (phase === 'asking') assert.equal(s.asked[0].signal.aborted, true, 'the request is given up');
    }
  }
});

test('coordinates move at once from every phase in which Search can be pressed, and ask nothing (E07-REQ-32, 35)', async () => {
  for (const phase of ['idle', 'found', 'placed']) {
    const s = await inPhase(phase);
    const [asked, moves] = [s.asked.length, s.moves.length];
    s.look('41.8898, -87.6366');
    assert.deepEqual([s.asked.length, s.moves.length, s.now().phase, s.now().place.detail], [asked, moves + 1, 'placed', 'Coordinates']);
    assert.deepEqual([s.moves.at(-1).lat, s.moves.at(-1).lng], [41.8898, -87.6366]);
    assert.equal(s.now().said, 'Property located: 41.8898, -87.6366');
  }
});

test('an empty, short, unreadable or out-of-range text moves nothing, sends nothing and names why; the next key takes the line away (E07-REQ-33, 34, 43)', async () => {
  for (const [text, reason] of [['', 'empty'], ['ab', 'short'], ['41.2,', 'unreadable'], ['41°53′N', 'unreadable'], ['86, 10', 'range'], ['10, 181', 'range']]) {
    for (const phase of ['idle', 'found', 'placed']) {
      const s = await inPhase(phase);
      const [asked, moves] = [s.asked.length, s.moves.length];
      s.look(text);
      assert.deepEqual([s.now().phase, s.now().reason, s.asked.length, s.moves.length], ['idle', reason, asked, moves], `${phase} ${text}`);
      assert.ok(SEARCH_TEXT[reason]);
      s.type(`${text}x`);
      assert.equal(s.now().reason, null);
    }
  }
});

test('an answer lists the places, moves nothing until one is chosen, and a choice is taken only from the list (E07-REQ-38, 39)', async () => {
  const s = await inPhase('found');
  assert.deepEqual([s.now().phase, s.now().results.length, s.moves.length, s.now().said], ['found', 2, 0, '2 addresses found. Choose a property.']);
  s.search.send({ type: 'choose', id: 'no such place' });
  assert.equal(s.moves.length, 0);
  s.search.send({ type: 'choose', id: 'place 2' });
  assert.deepEqual([s.moves, s.now().phase, s.now().text, s.now().results], [[place(2)], 'placed', 'Hall street', []]);
  s.search.send({ type: 'choose', id: 'place 2' });
  assert.equal(s.moves.length, 1, 'once');
  s.press();
  assert.deepEqual([s.asked.length, s.now().phase], [1, 'found'], 'the typed words again, from memory: the name of the place is never sent');
  s.look('Nowhere at all');
  s.asked.at(-1).answer([]);
  await tick();
  assert.deepEqual([s.now().phase, s.now().results, s.now().said], ['found', [], `${SEARCH_TEXT.none}. ${SEARCH_TEXT.suggest}`]);
});

test('equal searches are answered from memory, whatever their capitals, 30 at most; a failure is not kept and nothing is repeated by itself (E07-REQ-43)', async () => {
  const s = await inPhase('found');
  s.look('HALL STREET');
  assert.deepEqual([s.asked.length, s.now().phase, s.now().results.length], [1, 'found', 2]);
  s.look('Broken street');
  s.asked.at(-1).fail('busy');
  await tick();
  assert.deepEqual([s.now().phase, s.now().reason, s.now().text, s.asked.length], ['idle', 'busy', 'Broken street', 2]);
  const turn = s.now().turn;
  s.press();
  assert.deepEqual([s.asked.length, s.now().phase], [3, 'asking'], 'asked again only at a press');
  assert.ok(s.now().turn > turn);
  s.asked.at(-1).fail('nothing known');
  await tick();
  assert.equal(s.now().reason, 'unavailable');
  for (let n = 0; n < 30; n += 1) {
    s.look(`street number ${n}`);
    s.asked.at(-1).answer([]);
    await tick();
  }
  const asked = s.asked.length;
  s.look('street number 0');
  assert.equal(s.asked.length, asked, 'the thirtieth back is kept');
  s.look('Hall street');
  assert.equal(s.asked.length, asked + 1, 'the oldest went');
});

test('only the request that is awaited is answered: not after a change of the text, Clear or a newer search, in either order (E07-REQ-40)', async () => {
  for (const between of [(s) => s.type('Newer street'), (s) => s.type(''), (s) => s.search.send({ type: 'close' })]) {
    for (const late of ['answer', 'fail']) {
      const s = await inPhase('asking');
      between(s);
      const shown = s.now();
      s.asked[0][late](late === 'answer' ? [place(9)] : 'busy');
      await tick();
      assert.equal(s.now(), shown);
    }
  }
  for (const order of [[0, 1], [1, 0]]) {
    const s = made();
    s.look('First street');
    s.look('Second street');
    for (const at of order) {
      s.asked[at].answer([place(at)]);
      await tick();
    }
    assert.deepEqual(s.now().results, [place(1)], String(order));
    // The answer that was not awaited is not kept either: the same words are asked anew.
    s.look('First street');
    assert.equal(s.asked.length, 3);
  }
});

test('gone forgets the text, the results, the request and the answers kept; nothing is taken after it; back starts anew (E07-REQ-42)', async () => {
  for (const phase of PHASES) {
    const s = await inPhase(phase);
    const moves = s.moves.length;
    s.search.send({ type: 'gone' });
    const ended = s.now();
    assert.deepEqual([ended.phase, ended.text, ended.results, ended.place, ended.reason, ended.said], ['ended', '', [], null, null, ''], phase);
    for (const event of [{ type: 'text', text: 'x' }, { type: 'press' }, { type: 'close' }, { type: 'choose', id: 'place 1' }, { type: 'gone' }]) s.search.send(event);
    s.asked[0]?.answer([place(9)]);
    await tick();
    assert.deepEqual([s.now(), s.moves.length], [ended, moves], phase);
    if (phase === 'asking') assert.equal(s.asked[0].signal.aborted, true);
    s.search.send({ type: 'back' });
    assert.deepEqual([s.now().phase, s.now().text], ['idle', '']);
    const asked = s.asked.length;
    s.look('Hall street');
    assert.equal(s.asked.length, asked + 1, 'asked anew');
    s.search.send({ type: 'back' });
    assert.equal(s.now().phase, 'asking', 'back is nothing to a search that goes on');
  }
});

test('any order of events, with answers late and twice: the map moves only for a press or a choice made, and nothing after the end', async () => {
  const counts = { asked: 0, found: 0, fromMemory: 0, failed: 0, chosen: 0, coordinates: 0, reason: 0, stale: 0, gone: 0, twice: 0 };
  const TEXTS = ['Alpha street', 'Beta street', 'Gamma street', '41.5, -87.5', '86, 10', '41°53′N', 'ab', ''];
  for (let order = 0; order < 900; order += 1) {
    let seed = order * 7919 + 1;
    const below = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
    const s = made();
    let n = 0;
    /** What the run expects to be awaited, and the words that have been answered since the last end. */
    let awaited = null;
    const answered = new Set();
    for (let step = 0; step < 80; step += 1) {
      const before = s.now();
      const [moves, asked] = [s.moves.length, s.asked.length];
      let pressed = false;
      let chosen = null;
      const event = below(100);
      if (event < 24) s.type(TEXTS[below(TEXTS.length)]);
      else if (event < 49) { pressed = true; s.press(); }
      else if (event < 51) s.search.send({ type: 'close' });
      else if (event < 62) {
        const found = before.results[below(before.results.length || 1)];
        chosen = before.phase === 'found' ? found : null;
        s.search.send({ type: 'choose', id: found?.id ?? 'place 0' });
      } else if (event < 97) {
        // Any request that was ever made is answered, also one answered before.
        const request = s.asked[below(2) ? s.asked.length - 1 : below(s.asked.length || 1)];
        if (request) {
          const isAwaited = request === awaited;
          if (request.isAnswered) counts.twice += 1;
          else if (!isAwaited) counts.stale += 1;
          request.isAnswered = true;
          if (below(4)) { n += 1; request.answer([place(n)]); } else request.fail(['busy', 'timeout', 'unusable'][below(3)]);
          await tick();
          if (isAwaited) {
            awaited = null;
            if (s.now().phase === 'found') { counts.found += 1; answered.add(request.text.toLocaleLowerCase()); assert.equal(s.now().results[0].label, `Hall ${n}`); }
            else { counts.failed += 1; assert.equal(s.now().phase, 'idle'); assert.ok(SEARCH_TEXT[s.now().reason]); }
          } else assert.equal(s.now(), before, `a late answer, order ${order} step ${step}`);
        }
      } else if (event < 98) { counts.gone += 1; s.search.send({ type: 'gone' }); answered.clear(); }
      else s.search.send({ type: 'back' });
      const after = s.now();
      const where = `order ${order} step ${step}`;
      if (s.asked.length > asked) {
        counts.asked += 1;
        assert.ok(pressed, `asked without a press, ${where}`);
        assert.match(s.asked.at(-1).text, /street$/, where);
        awaited = s.asked.at(-1);
      } else if (pressed && after.phase === 'found' && before.phase !== 'asking') {
        counts.fromMemory += 1;
        assert.ok(answered.has(after.text.toLocaleLowerCase()), `from memory without an answer since the end, ${where}`);
      }
      if (after.phase !== 'asking') awaited = null;
      if (s.moves.length > moves) {
        assert.equal(s.moves.length, moves + 1, where);
        if (chosen) { counts.chosen += 1; assert.equal(s.moves.at(-1), chosen, where); }
        else { counts.coordinates += 1; assert.ok(pressed && after.text === '41.5, -87.5', `moved, ${where}`); }
      }
      if (before.phase === 'ended' && after.phase !== 'ended') assert.equal(after.phase, 'idle', where);
      if (after.phase === 'ended') assert.deepEqual([after.text, after.results, after.place], ['', [], null], where);
      if (pressed && after.reason && after !== before) counts.reason += 1;
    }
  }
  const least = { asked: 1200, found: 400, fromMemory: 60, failed: 150, chosen: 100, coordinates: 500, reason: 1000, stale: 1000, gone: 600, twice: 1500 };
  for (const [name, count] of Object.entries(least)) assert.ok(counts[name] >= count, `${name}: ${counts[name]}; ${JSON.stringify(counts)}`);
});
