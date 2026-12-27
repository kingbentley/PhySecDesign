// A drawing in a shared project, whose placement is saved and whose image is not (story 2.2; E01-REQ-37 to 40).
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCombinedCoverage } from '../src/coverage.js';
import { defaultCoverageArea } from '../src/coverageArea.js';
import { importedAgain, isImportedAgain, keptDrawing } from '../src/drawing.js';
import { createBlankPlan, exportPortableProject, hasPlacement, normalizeProject, withoutMissingDrawings } from '../src/projectModel.js';
import { sharedProjectModel } from '../src/projects/sharedProject.js';
import { drawReportPlan } from '../src/reportPlan.js';
import { ITEM_KINDS, itemsIn, withTakenIn } from '../src/sync/itemKinds.js';
import { planName } from '../shared/itemLimits.ts';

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

test('a difference of exactly one pixel is one of rounding whatever the arithmetic makes of it, and two pixels are not (E01-REQ-39)', () => {
  // 3 by 1, saved as 0.3 by 0.1: 3000 pixels wide gives 1000.0000000000001 high.
  const wide = { ...saved, width: 0.3, height: 0.1 };
  const tall = { ...saved, width: 0.1, height: 0.3 };
  assert.deepEqual(importedAgain(wide, IMAGE, { width: 3000, height: 999 }), { ...wide, url: IMAGE });
  assert.deepEqual(importedAgain(tall, IMAGE, { width: 999, height: 3000 }), { ...tall, url: IMAGE });
  assert.notEqual(importedAgain(wide, IMAGE, { width: 3000, height: 998 }).height, wide.height);
  assert.notEqual(importedAgain(tall, IMAGE, { width: 998, height: 3000 }).height, tall.height);
});

test('other proportions keep the saved position, rotation and width, and take the height of the new image (E01-REQ-39)', () => {
  assert.deepEqual(importedAgain(saved, IMAGE, { width: 3000, height: 2002 }), { ...saved, url: IMAGE, height: 120 * 2002 / 3000 });
  assert.deepEqual(importedAgain(saved, IMAGE, { width: 1000, height: 1000 }), { ...saved, url: IMAGE, height: 120 });
});

test('a text read from a file is one the store takes: no control character, no longer than its limit, and no half of a character', () => {
  const kept = keptDrawing({ ...fresh, filename: 'Two\tparts\u0000.png', sourcePdf: { filename: 'x'.repeat(300), pageNumber: 1, pageCount: 1, pageLabel: 'y'.repeat(150) } });
  assert.equal(kept.filename, 'Two parts .png');
  assert.equal(kept.sourcePdf.filename.length, 240);
  assert.equal(kept.sourcePdf.pageLabel.length, 100);
  const image = keptDrawing({ ...fresh, filename: 'a'.repeat(239) + '\u{1F600}.png' });
  assert.deepEqual([image.filename, image.name], ['a'.repeat(239), 'a'.repeat(239)]);
});

test('the name of a file that was cut is worked out from what is kept of it, as the store works it out', () => {
  // 242 characters: the cut takes part of ".pdf", which then is no ending to leave off.
  const file = 'b'.repeat(238) + '.pdf';
  const sourcePdf = { filename: file, pageNumber: 1, pageCount: 1, pageLabel: '1' };
  const kept = keptDrawing({ ...fresh, filename: `${file} · Page 1`, name: planName(file, sourcePdf), sourcePdf });
  assert.equal(kept.name, planName(kept.filename, kept.sourcePdf));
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

test('a shared project\u2019s file opened with no server has no drawing where it holds none, and the area and report of no drawing', async () => {
  const file = await exportPortableProject({ ...project([PLACEMENT]), revisions: [] });
  const [floor] = withoutMissingDrawings(normalizeProject(JSON.parse(JSON.stringify(file)), { labels: false })).floors;
  assert.deepEqual([hasPlacement(floor.plan), floor.plan.filename, floor.plan.visible, floor.plan.lat], [false, '', false, AT.lat]);
  assert.equal(defaultCoverageArea(floor.plan, []).source, 'Map area');
  // A floor that has its drawing keeps it.
  const kept = { floors: [{ plan: { ...fresh } }] };
  assert.deepEqual(withoutMissingDrawings(kept), kept);
});

test('the store\u2019s own placement keeps the page\u2019s image only while it names that image\u2019s file', () => {
  const [opened] = project([PLACEMENT]).floors;
  const floor = { ...opened, plan: { ...opened.plan, url: IMAGE } };
  const taken = values => {
    const [before] = ITEM_KINDS.placement.read(floor);
    const object = ITEM_KINDS.placement.shown({ ...PLACEMENT, values: { ...PLACEMENT.values, ...values } });
    return withTakenIn({ floors: [floor] }, [{ item: 'placement', floorId: floor.id, object, before }]).floors[0].plan;
  };
  assert.deepEqual([taken({ rotation: 40 }).url, taken({ rotation: 40 }).rotation], [IMAGE, 40]);
  assert.deepEqual([taken({ filename: text('Other.png') }).url, taken({ filename: text('Other.png') }).filename], ['', 'Other.png']);
});

test('the name an import gives a drawing', () => {
  assert.equal(planName('East.wing.png'), 'East.wing');
  assert.equal(planName('Set.pdf', { filename: 'Set.pdf', pageNumber: 2, pageLabel: '2' }), 'Set \u00b7 Page 2');
  assert.equal(planName('Set.pdf', { filename: 'Set.PDF', pageNumber: 2, pageLabel: 'A-101' }), 'Set \u00b7 A-101');
});
