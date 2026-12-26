// A drawing in a shared project, whose placement is saved and whose image is not (story 2.2; E01-REQ-37 to 40).
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCombinedCoverage } from '../src/coverage.js';
import { defaultCoverageArea } from '../src/coverageArea.js';
import { importedAgain, isImportedAgain, keptDrawing } from '../src/drawing.js';
import { createBlankPlan, exportPortableProject, hasPlacement } from '../src/projectModel.js';
import { sharedProjectModel } from '../src/projects/sharedProject.js';
import { drawReportPlan } from '../src/reportPlan.js';
import { ITEM_KINDS, itemsIn } from '../src/sync/itemKinds.js';

const AT = { lat: 41.8898, lng: -87.6366 };
const saved = { ...createBlankPlan(AT), url: '', name: 'East wing', filename: 'Ground.png', width: 120, height: 80, rotation: 15, opacity: 0.4, visible: false, locked: true };
const IMAGE = 'data:image/png;base64,AAAA';
/** The same file as it is read anew: at the map's centre, at the size a new drawing gets. */
const fresh = { ...createBlankPlan({ lat: 40, lng: -80 }), url: IMAGE, name: 'Ground', filename: 'Ground.png', width: 140, height: 93.333, opacity: 0.75, visible: true };
const sheet = (pageNumber, filename = `Set.pdf · Page ${pageNumber}`) => ({ filename, sourcePdf: { filename: 'Set.pdf', pageNumber, pageCount: 3, pageLabel: `A-10${pageNumber}` } });

test('the same file, and page of a PDF, is one imported again; another file or page, or a floor that has its image, is not', () => {
  assert.equal(isImportedAgain(saved, fresh), true);
  assert.equal(isImportedAgain({ ...saved, ...sheet(2) }, { ...fresh, ...sheet(2) }), true);
  assert.equal(isImportedAgain({ ...saved, ...sheet(2) }, { ...fresh, ...sheet(3) }), false);
  // A file whose name is that of another's page is told apart from the page itself.
  assert.equal(isImportedAgain({ ...saved, ...sheet(2) }, { ...fresh, filename: 'Set.pdf · Page 2' }), false);
  assert.equal(isImportedAgain(saved, { ...fresh, filename: 'Other.png' }), false);
  assert.equal(isImportedAgain({ ...saved, url: IMAGE }, fresh), false);
  assert.equal(isImportedAgain(createBlankPlan(AT), { ...fresh, filename: '' }), false);
});

test('imported again it takes the whole saved placement; a difference of rounding alone changes no value (E01-REQ-39)', () => {
  // 120 by 80 is 3 by 2: one pixel of rounding on the shorter side, either way round.
  for (const size of [{ width: 3000, height: 2000 }, { width: 3000, height: 2001 }, { width: 3000, height: 1999 }]) {
    assert.deepEqual(importedAgain(saved, IMAGE, size), { ...saved, url: IMAGE }, JSON.stringify(size));
  }
  const tall = { ...saved, width: 2, height: 100 };
  assert.deepEqual(importedAgain(tall, IMAGE, { width: 61, height: 3000 }), { ...tall, url: IMAGE });
});

test('other proportions keep the saved position, rotation and width, and take the height of the new image (E01-REQ-39)', () => {
  assert.deepEqual(importedAgain(saved, IMAGE, { width: 3000, height: 2002 }), { ...saved, url: IMAGE, height: 120 * 2002 / 3000 });
  assert.deepEqual(importedAgain(saved, IMAGE, { width: 1000, height: 1000 }), { ...saved, url: IMAGE, height: 120 });
});

test('a text read from a file is one the store takes: no control character, no longer than its limit, and no half of a character', () => {
  const long = 'a'.repeat(239) + '\u{1F600}';
  const kept = keptDrawing({ ...fresh, name: long, filename: 'Two\tparts\u0000.png', sourcePdf: { filename: 'x'.repeat(300), pageNumber: 1, pageCount: 1, pageLabel: 'y'.repeat(150) } });
  assert.equal(kept.name, 'a'.repeat(239));
  assert.equal(kept.filename, 'Two parts .png');
  assert.equal(kept.sourcePdf.filename.length, 240);
  assert.equal(kept.sourcePdf.pageLabel.length, 100);
});

test('no value of a placement holds the image, or anything of a PDF but its name, page and sizes (E01-REQ-37)', () => {
  const plan = { ...fresh, ...sheet(1), sourcePdf: { ...sheet(1).sourcePdf, widthPoints: 1224, password: 'secret', url: IMAGE } };
  const values = ITEM_KINDS.placement.values(ITEM_KINDS.placement.read({ id: 'floor', plan })[0]);
  assert.deepEqual(Object.keys(values).sort(), ['filename', 'height', 'lat', 'lng', 'locked', 'name', 'opacity', 'rotation', 'sourcePdf', 'visible', 'width']);
  assert.deepEqual(Object.keys(values.sourcePdf).sort(), ['filename', 'pageCount', 'pageLabel', 'pageNumber', 'widthPoints']);
});

const text = value => ({ value, source: 'member', ref: 'account-1' });
const project = items => sharedProjectModel({
  id: 'project-1', name: 'Plant', buildings: [{ id: 'building-1', version: 1, name: text('A') }],
  floors: [{ id: 'floor-1', version: 1, name: text('Ground'), buildingId: 'building-1' }], items,
});
const { url, ...values } = saved;
const PLACEMENT = { item: 'placement', id: 'floor-1', floorId: 'floor-1', version: 1, values: { ...values, name: text(saved.name), filename: text(saved.filename), sourcePdf: null } };

test('a saved placement opens as the floor’s plan with no image, and a floor with none has no item', () => {
  const [floor] = project([PLACEMENT]).floors;
  assert.deepEqual(floor.plan, saved);
  assert.equal(hasPlacement(floor.plan), true);
  assert.deepEqual(itemsIn(project([PLACEMENT])).map(({ item, id }) => [item, id]), [['placement', 'floor-1']]);
  assert.deepEqual(itemsIn(project([])), []);
});

test('the default analysis area, its name and the percentages are the same with and without the image (E01-REQ-40)', () => {
  const camera = { id: 'c', type: 'camera', ...AT, bearing: 90, fov: 72, range: 28, height: 3.2, lens: 4, sensorWidth: 6.4, aspectRatio: 16 / 9, tilt: 25, targetHeight: 0, imageWidth: 2688 };
  const analysed = plan => {
    const area = defaultCoverageArea(plan, [camera]);
    return { area, stats: computeCombinedCoverage([camera], [], { area: area.points, targetHeight: 0, cellSize: 0.75, maxCells: 10000 }).stats };
  };
  const without = analysed(saved);
  assert.equal(without.area.source, 'Site plan extent');
  assert.deepEqual(without, analysed({ ...saved, url: IMAGE }));
  assert.ok(without.stats.coveredPercent > 0 && without.stats.coveredPercent < 100);
});

test('an exported file of a shared project keeps a placement, hidden or shown, without an image', async () => {
  for (const visible of [true, false]) {
    const file = await exportPortableProject({ ...project([{ ...PLACEMENT, values: { ...PLACEMENT.values, visible } }]), revisions: [] });
    assert.deepEqual([file.floors[0].plan.url, file.floors[0].plan.filename, file.floors[0].plan.visible], ['', 'Ground.png', visible]);
  }
});

test('the report names a drawing that it cannot show and says that it is not saved, the whole line however long the name (E01-REQ-38)', () => {
  const written = plan => {
    const lines = [];
    const gradient = { addColorStop() {} };
    // A context that draws nothing and keeps the text: four points for each character.
    const context = new Proxy({ fillText: text => lines.push(String(text)), measureText: text => ({ width: String(text).length * 4 }), createLinearGradient: () => gradient }, {
      get: (target, name) => (name in target ? target[name] : () => {}),
      set: () => true,
    });
    const [floor] = project([]).floors;
    drawReportPlan({ context, x: 36, width: 720, top: 80, bottom: 560 }, { ...floor, plan }, null, 'none');
    return lines.filter(line => /drawing|placed/i.test(line));
  };
  const line = ' is placed on this floor, but drawings are not saved yet.';
  assert.deepEqual(written(saved), ['Ground.png' + line]);
  const [long] = written({ ...saved, filename: 'x'.repeat(240) });
  assert.ok(long.startsWith('xxx') && long.endsWith('…' + line), long);
  assert.deepEqual(written(createBlankPlan(AT)), ['Schematic floor view · no drawing supplied']);
});
