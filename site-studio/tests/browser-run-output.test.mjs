import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OUTPUT_LIFE_MS, outputFolder, removeOldOutput } from '../browser-tests/run-output.mjs';

const NOW = 1_800_000_000_000;
const ID = '0123456789abcdef';

test('each local run has an output folder of its own, and CI the one it uploads', () => {
  const [first, second] = [NOW, NOW + 1].map(start => outputFolder('results', { ci: false, start: String(start), runId: ID }));
  assert.notEqual(first, second);
  assert.equal(first, join('results', `run-${NOW}-${ID}`));
  assert.equal(outputFolder('results', { ci: true, start: String(NOW), runId: ID }), 'results');
});

test('only the folders of runs more than a week old are removed', () => {
  const root = mkdtempSync(join(tmpdir(), 'site-survey-output-'));
  try {
    const old = `run-${NOW - OUTPUT_LIFE_MS - 1}-${ID}`;
    const kept = [`run-${NOW - OUTPUT_LIFE_MS}-${ID}`, `run-${NOW}-${ID}`, 'project-page-chromium', `run-1-${ID}`, `${old}-copy`];
    for (const name of [old, ...kept]) {
      mkdirSync(join(root, name));
      writeFileSync(join(root, name, 'trace.zip'), 'x');
    }
    const file = `run-${NOW - OUTPUT_LIFE_MS - 2}-${ID}`;
    writeFileSync(join(root, file), 'a file, not a run');
    removeOldOutput(root, NOW, () => { throw new Error('held open'); });
    assert.ok(readdirSync(root).includes(old), 'a folder held open stays, and nothing is thrown');
    removeOldOutput(root, NOW);
    assert.deepEqual(readdirSync(root).sort(), [...kept, file].sort());
    removeOldOutput(join(root, 'none'), NOW);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
