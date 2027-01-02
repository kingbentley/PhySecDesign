// Why the list of unsaved items says the project's store refused a value, for every kind of item (story 2.2, E01-REQ-21):
// each sentence of src/sync/itemKinds.js, by the field that the refusal names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEM_KINDS } from '../src/sync/itemKinds.js';
import { REASONS, refusalReason } from '../src/sync/unsavedReasons.js';

const long = length => 'a'.repeat(length + 1);
const square = [{ lat: 0, lng: 0 }, { lat: 0, lng: 1 }, { lat: 1, lng: 1 }, { lat: 1, lng: 0 }];
const bowtie = [square[0], square[2], square[1], square[3]];
const notAccepted = called => `the server did not accept ${called}.`;
const tooLong = max => `use ${max} characters or fewer.`;
const range = (called, min, max) => `${called} must be from ${min} to ${max}.`;
const NOT_ON_FLOOR = 'it names a device that is not on this floor.';
const CROSSES = 'this outline crosses itself.';

/** A value that nothing is wrong with by the page's own rules: the sentence then names the value alone. */
const unexplained = (called, value) => [value, notAccepted(called)];
/** A number out of its range, below and above, and one within. */
const numbers = (called, min, max) => [[min - 1, range(called, min, max)], [max + 1, range(called, min, max)], [min, notAccepted(called)]];
const texts = (called, max) => [[long(max), tooLong(max)], ['a'.repeat(max), notAccepted(called)]];

/** For each kind, the most of it, and for each value's field `[value, sentence, other values]`. */
const KINDS = {
  placement: {
    full: 'this floor already has 1 drawing placements',
    fields: {
      lat: numbers('the latitude', -85, 85),
      lng: numbers('the longitude', -180, 180),
      width: numbers('the width', 0.1, 100000),
      height: numbers('the height', 0.1, 100000),
      rotation: numbers('the rotation', -360, 360),
      opacity: [unexplained('the opacity', 2)],
      visible: [unexplained('whether it is shown', 1)],
      locked: [unexplained('whether it is locked', 1)],
      name: texts('the plan name', 240),
      filename: texts('the file name', 240),
      sourcePdf: [unexplained('the PDF page', null)],
    },
  },
  device: {
    full: 'this floor already has 5000 devices',
    fields: {
      type: [unexplained('its type', 'camera')],
      name: texts('the name', 240),
      lat: [unexplained('the position', 99)],
      lng: [unexplained('the position', 200)],
      bearing: numbers('the bearing', 0, 360),
      height: [[31, range('the mounting height', 0.5, 30), { type: 'camera' }], [31, notAccepted('the mounting height'), { type: 'reader' }]],
      fov: [[161, range('the field of view', 1, 160), { type: 'camera' }]],
      range: numbers('the analysis distance', 0.1, 10000),
      lens: numbers('the lens', 0.1, 1000),
      catalogId: texts('the catalog entry', 96),
      model: texts('the model', 160),
      mounting: texts('the mounting', 160),
      requirement: texts('the design intent', 2000),
      notes: texts('the installation notes', 4000),
      status: [unexplained('the installation status', 'x')],
      sensorWidth: [unexplained('the sensor width', 6.4)],
      aspectRatio: [unexplained('the aspect ratio', 1)],
      tilt: [unexplained('the tilt', 10)],
      targetHeight: [unexplained('the target height', 0)],
      imageWidth: [unexplained('the stream resolution', 1920)],
      networked: [unexplained('whether it needs a switch port', true)],
      poeWatts: numbers('the PoE allocation', 0, 100),
      bitrateMbps: numbers('the stream bitrate', 0, 200),
      recordingPercent: numbers('the recording time', 0, 100),
      copperPorts: numbers('the copper ports', 0, 128),
      poePorts: numbers('the PoE ports', 0, 128),
      poeBudgetWatts: numbers('the total PoE budget', 0, 5000),
      poePerPortWatts: numbers('the max PoE per port', 0, 100),
    },
  },
  obstruction: {
    full: 'this floor already has 100 walls and obstructions',
    fields: {
      name: texts('the name', 100),
      height: numbers('the height', 0.1, 50),
      points: [[bowtie, CROSSES, { type: 'obstacle' }], [bowtie, notAccepted('the outline'), { type: 'wall' }], [square, notAccepted('the outline'), { type: 'obstacle' }]],
      blocksViews: [unexplained('whether it blocks views', true)],
      type: [unexplained('its type', 'wall')],
    },
  },
  route: {
    full: 'this floor already has 5000 cable routes',
    fields: {
      name: texts('the name', 100),
      fromDeviceId: [['a', NOT_ON_FLOOR]],
      toDeviceId: [['b', NOT_ON_FLOOR, { fromDeviceId: 'a' }], ['a', 'it joins a device to itself.', { fromDeviceId: 'a' }]],
      via: [[Array(501).fill(square[0]), 'use 500 waypoints or fewer.'], [Array(500).fill(square[0]), notAccepted('the path')]],
      cableType: [unexplained('the cable type', 'x')],
      slackPercent: numbers('the slack', 0, 100),
    },
  },
  zone: {
    full: 'this floor already has 100 security zones',
    fields: {
      name: texts('the name', 80),
      type: [unexplained('the zone type', 'x')],
      targetLevel: [unexplained('the DORI target', 'x')],
      targetPercent: numbers('the required coverage', 0.1, 100),
      points: [[bowtie, CROSSES], [square, notAccepted('the outline')]],
    },
  },
  note: {
    full: 'this floor already has 100 survey notes',
    fields: {
      title: texts('the title', 100),
      notes: texts('the installation notes', 5000),
      measurements: [unexplained('the measurements', [])],
      anchor: [[{ kind: 'device', deviceId: 'a' }, NOT_ON_FLOOR], [{ kind: 'point' }, notAccepted('the place of the note')]],
    },
  },
  analysis: {
    full: 'this floor already has 1 analysis settings',
    fields: {
      area: [[{ points: bowtie }, CROSSES], [{ points: square }, notAccepted('the analysis area')]],
      targetHeight: numbers('the target height', 0, 10),
    },
  },
  capacity: {
    full: 'this project already has 1 capacity settings',
    fields: { retentionDays: numbers('the retention', 1, 3650) },
  },
};

test('every kind of item, and every value of each, is in the table', () => {
  // The names of buildings and floors have lines of their own (below).
  assert.deepEqual(Object.keys(KINDS).sort(), Object.keys(ITEM_KINDS).filter(kind => !ITEM_KINDS[kind].isName).sort());
  for (const [item, { fields }] of Object.entries(KINDS)) assert.deepEqual(Object.keys(fields).sort(), Object.keys(ITEM_KINDS[item].fields).sort(), item);
});

for (const [item, { full, fields }] of Object.entries(KINDS)) {
  test(`what is said of a refused ${item}`, () => {
    for (const [field, cases] of Object.entries(fields)) {
      for (const [value, sentence, others = {}] of cases) {
        const reason = refusalReason({ code: 'invalid_input', field: `changes.0.values.${field}` }, { item, values: { ...others, [field]: value } });
        assert.equal(reason, `not saved: ${sentence}`, `${field} ${JSON.stringify(value)?.slice(0, 40)}`);
      }
    }
    assert.equal(refusalReason({ code: 'item_limit' }, { item, values: {} }), `not saved: ${full}, the most it can hold.`);
    for (const field of [undefined, 'changes.0.id', 'changes.0.values.unknown']) {
      assert.equal(refusalReason({ code: 'invalid_input', field }, { item, values: {} }), REASONS.refused, String(field));
    }
  });
}

test('what is said of a refused name of a building or a floor (version 6 story 2.3, E03-REQ-44)', () => {
  const line = (item, code) => refusalReason({ code }, { item, values: {} });
  const full = 'not saved: a project holds at most 100 buildings and 250 floors.';
  assert.deepEqual(['item_name_taken', 'item_limit'].map(code => line('floor', code)),
    ['not saved: another floor in this building already uses this name.', full]);
  // A floor whose building was deleted, and an item whose floor was (version 6 story 2.6, E06-REQ-40).
  assert.equal(refusalReason({ code: 'item_not_found', field: 'changes.0.buildingId' }, { item: 'floor', values: {} }), 'not saved: its building was deleted.');
  for (const item of ['obstruction', 'device', 'note', 'analysis', 'placement']) {
    assert.equal(refusalReason({ code: 'item_not_found', field: 'changes.0.floorId' }, { item, values: {} }), 'not saved: its floor was deleted.', item);
  }
  assert.equal(refusalReason({ code: 'item_not_found', field: 'changes.0.id' }, { item: 'obstruction', values: {} }), REASONS.refused);
  assert.deepEqual(['item_name_taken', 'item_limit', 'invalid_input'].map(code => line('building', code)),
    ['not saved: another building already uses this name.', full, REASONS.refused]);
});
