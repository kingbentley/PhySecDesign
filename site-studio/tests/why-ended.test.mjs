import assert from 'node:assert/strict';
import test from 'node:test';
import { WHY, whyStep } from '../src/projects/whyEnded.js';

// Why the session ended, as its dialog knows it (the table at the head of whyEnded.js).

const answered = (outcome) => ({ type: 'answered', outcome });
const DEACTIVATED = answered({ kind: 'signedOut', deactivated: true, accountId: 'own' });
const NOBODY = answered({ kind: 'signedOut' });
const FAILED = answered({ kind: 'failed', noAnswer: true });
const OTHERS = answered({ kind: 'failed', otherAccount: true });

test('asked, and answered by the reading', () => {
  assert.equal(whyStep(WHY.UNKNOWN, { type: 'asked' }), WHY.ASKING);
  assert.equal(whyStep(WHY.NOT, { type: 'asked' }), WHY.ASKING);
  assert.equal(whyStep(WHY.ASKING, DEACTIVATED), WHY.DEACTIVATED);
  assert.equal(whyStep(WHY.ASKING, NOBODY), WHY.NOT);
  for (const event of [FAILED, OTHERS, answered({ kind: 'found' }), answered(undefined)]) assert.equal(whyStep(WHY.ASKING, event), WHY.UNKNOWN);
});

test('once deactivated it stays, whatever comes, until the dialog closes', () => {
  for (const event of [{ type: 'asked' }, NOBODY, FAILED, OTHERS]) assert.equal(whyStep(WHY.DEACTIVATED, event), WHY.DEACTIVATED);
  for (const state of Object.values(WHY)) assert.equal(whyStep(state, { type: 'closed' }), WHY.UNKNOWN);
});
