import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ADVICE, computeCameraCoverage, computeCombinedCoverage, withoutAdvice } from '../src/coverage.js';

// A person who may only view a project reads what a coverage warning says is wrong, without what it advises to change
// (story 2.1, story 4).

const camera = { id: 'C-01', name: 'Entrance', lat: 0, lng: 0, bearing: 0, lens: 3.2, sensorWidth: 6.4, aspectRatio: 1, height: 3, targetHeight: 0, tilt: 45, range: 50 };
const at = (x, y) => ({ lat: y / 111195, lng: x / 111195 });
const box = (x, y, half) => [at(x - half, y - half), at(x + half, y - half), at(x + half, y + half), at(x - half, y + half)];
const obstacle = (extra = {}) => ({ id: 'O-1', name: 'Kiosk', kind: 'obstacle', enabled: true, height: 5, points: box(0, 0, 2), ...extra });

test('each warning that can be made keeps what is wrong and loses the advice', () => {
  const many = Array.from({ length: 40 }, (_, index) => obstacle({ id: `O-${index}`, height: 1, points: Array.from({ length: 12 }, (__, step) => at(10 + index / 10 + Math.cos(step * Math.PI / 6), 10 + Math.sin(step * Math.PI / 6))) }));
  const cases = [
    [computeCameraCoverage(camera, [obstacle()]), 'The camera lens is inside Kiosk.'],
    [computeCameraCoverage(camera, [obstacle({ height: -1 })]), 'Some barriers have invalid geometry or height and were excluded.'],
    [computeCameraCoverage({ ...camera, tilt: 0, lens: 50, range: 10 }, []), 'The camera does not intersect the target plane within the analysis range.'],
    [computeCombinedCoverage([camera], [obstacle()], { area: box(0, 10, 15) }), 'Entrance: The camera lens is inside Kiosk.'],
    [computeCombinedCoverage(Array.from({ length: 300 }, (_, index) => ({ ...camera, id: `C-${index}` })), many, { area: box(0, 10, 15) }), 'This area has too many camera and obstacle combinations.'],
  ];
  for (const [result, plain] of cases) {
    const warning = result.warnings.find(text => withoutAdvice(text) === plain);
    assert.ok(warning, `${plain} among ${JSON.stringify(result.warnings)}`);
    assert.ok(warning.length > plain.length, `an Editor is told what to do: ${warning}`);
  }
});

test('advice in the name of an obstacle or a camera stays: only what the warning ends with is taken off', () => {
  const name = 'Kiosk.' + ADVICE.lens;
  const own = computeCameraCoverage(camera, [obstacle({ name })]).warnings.map(withoutAdvice);
  assert.ok(own.includes(`The camera lens is inside ${name}.`), JSON.stringify(own));
  const combined = computeCombinedCoverage([{ ...camera, name }], [obstacle()], { area: box(0, 10, 15) }).warnings.map(withoutAdvice);
  assert.ok(combined.includes(`${name}: The camera lens is inside Kiosk.`), JSON.stringify(combined));
});

test('every sentence after the first of a message in coverage.js is either in ADVICE or a listed statement', () => {
  const statements = ['Coverage accounts for its top and sides.', 'Small gaps or thin obstacles may be missed.', 'Small gaps and narrow overlaps may be missed.'];
  const source = readFileSync(new URL('../src/coverage.js', import.meta.url), 'utf8').replace(/const ADVICE = \{[\s\S]*?\n\};/, '');
  const literals = [...source.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)].map(([, text]) => text);
  const later = literals.flatMap(text => [...text.matchAll(/(?<=[.] )[A-Z][^.]*[.]/g)].map(([sentence]) => sentence));
  assert.deepEqual(later.filter(sentence => !statements.includes(sentence)), [], 'advice goes into ADVICE; a statement is listed here');
  assert.deepEqual(statements.filter(sentence => !later.includes(sentence)), [], 'the statements were found');
  // And each of ADVICE is used, and taken off.
  for (const [key, advice] of Object.entries(ADVICE)) {
    assert.ok(source.includes(`ADVICE.${key}`), key);
    assert.match(advice, /^ [A-Z].*[.]$/);
    assert.equal(withoutAdvice('Something is wrong.' + advice), 'Something is wrong.');
  }
});
