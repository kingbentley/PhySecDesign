// The lines about missing pictures (version 6 story 2.7, part 3; E07-REQ-51 to 53), and the view that one map engine
// hands the next (E07-REQ-47). The table is src/mapPictures.js's.
import assert from "node:assert/strict";
import { test } from "node:test";
import { handedView } from "../src/mapChoice.js";
import { MISSING_ENOUGH, PICTURE_TEXT, createMapPictures, initialPictures, lineOfPictures, nextPictures } from "../src/mapPictures.js";

const counts = (source, inSight, come, missing) => ({ type: "counts", source, inSight, come, missing });
const run = (...events) => events.reduce(nextPictures, initialPictures());
const said = (...events) => lineOfPictures(run(...events));
const MOVED = { type: "moved" };
const RESET = { type: "reset" };
const dismiss = (source) => ({ type: "dismiss", source });

test("the words are the epic's", () => {
  assert.deepEqual(PICTURE_TEXT, {
    street: "Some street map pictures could not be loaded. Check your connection, or choose another map.",
    aerial: "Aerial pictures could not be loaded here. They cover the United States only. Choose Street, or Google Maps if it is offered.",
    closer: "The closer aerial pictures could not be loaded. The coarser ones are shown.",
  });
  assert.equal(MISSING_ENOUGH, 4);
});

test("three missing pictures say nothing, four the line; all of fewer than four say it too", () => {
  assert.equal(said(counts("street", 12, 9, 3)), null);
  assert.equal(said(counts("street", 12, 8, 4)), "street");
  assert.equal(said(counts("street", 12, 0, 3)), null, "the rest is still asked for");
  assert.equal(said(counts("aerial", 2, 0, 2)), "aerial");
  assert.equal(said(counts("aerial", 2, 0, 1)), null, "one of two, the other still asked for");
  assert.equal(said(counts("aerial", 1, 0, 1)), "aerial");
  assert.equal(said(counts("aerial", 4, 1, 3)), null);
  assert.equal(said(counts("street", 0, 0, 0)), null);
});

test("the line goes when all in sight have come, and stays while they are asked for again", () => {
  const away = counts("street", 12, 0, 12);
  assert.equal(said(away, MOVED, counts("street", 12, 0, 0)), "street", "asked again");
  assert.equal(said(away, counts("street", 12, 11, 1)), "street", "one is still missing");
  assert.equal(said(away, counts("street", 12, 11, 0)), "street", "one is still asked for");
  assert.equal(said(away, counts("street", 12, 12, 0)), null);
  assert.equal(said(away, counts("street", 0, 0, 0)), null, "none is in sight: below zoom 16 for the closer ones");
  assert.equal(said(away, RESET), null);
});

test("a dismissed line is said again only after the map moved, or after all had come", () => {
  const away = counts("street", 12, 0, 12);
  assert.equal(said(away, dismiss("street")), null);
  assert.equal(said(away, dismiss("street"), away, away), null, "the same failure");
  assert.equal(said(away, dismiss("street"), MOVED, away), "street");
  assert.equal(said(away, dismiss("street"), counts("street", 12, 12, 0), away), "street");
  assert.equal(said(away, dismiss("street"), RESET, away), "street", "another map and back");
  assert.equal(said(away, dismiss("aerial"), away), "street", "another line's dismissal");
  const quiet = run(counts("street", 12, 9, 3), dismiss("street"));
  assert.equal(lineOfPictures(nextPictures(quiet, counts("street", 12, 0, 12))), "street", "nothing was said, so nothing was dismissed");
});

test("one line at a time, and each source keeps its own", () => {
  const aerialAway = counts("aerial", 6, 0, 6);
  const closerAway = counts("closer", 1, 0, 1);
  assert.equal(said(aerialAway, closerAway), "aerial", "nothing coarser is shown");
  assert.equal(said(closerAway), null, "no coarser picture has come yet");
  assert.equal(said(counts("aerial", 6, 6, 0), closerAway), "closer");
  assert.equal(said(counts("aerial", 6, 2, 4), closerAway), "aerial");
  assert.equal(said(counts("aerial", 6, 2, 4), closerAway, dismiss("aerial")), "closer", "the coarser ones that came are shown");
  assert.equal(said(counts("aerial", 6, 6, 0), closerAway, dismiss("closer")), null);
  assert.equal(said(counts("aerial", 6, 6, 0), closerAway, counts("aerial", 6, 6, 0)), "closer", "the aerial ones coming takes nothing of the closer");
  assert.equal(said(counts("aerial", 6, 6, 0), closerAway, counts("closer", 0, 0, 0)), null);
});

test("those who watch hear of a change of the line alone", () => {
  const store = createMapPictures();
  let heard = 0;
  const stop = store.subscribe(() => { heard += 1; });
  store.send(counts("street", 12, 11, 1));
  store.send(MOVED);
  assert.equal(heard, 0);
  store.send(counts("street", 12, 8, 4));
  store.send(counts("street", 12, 7, 5));
  assert.deepEqual([heard, store.view()], [1, "street"]);
  store.send(dismiss("street"));
  assert.deepEqual([heard, store.view()], [2, null]);
  stop();
  store.send(MOVED);
  store.send(counts("street", 12, 0, 12));
  assert.equal(heard, 2);
});

// Any order of any events, checked against a second, plainer telling of the same rules, for each source.
test("random orders of counts, moves, dismissals and other maps", () => {
  let seed = 7;
  const random = (limit) => { seed = (seed * 48271) % 2147483647; return seed % limit; };
  const reached = { said: 0, street: 0, aerial: 0, closer: 0, dismissed: 0, silencedHeld: 0, allCome: 0, closerHidden: 0 };
  const wrong = [];
  for (let order = 0; order < 2000; order += 1) {
    let state = initialPictures();
    const model = { street: {}, aerial: {}, closer: {} };
    const steps = [];
    for (let step = 0; step < 60; step += 1) {
      const source = ["street", "aerial", "closer"][random(3)];
      const inSight = source === "closer" ? random(2) : [0, 2, 6, 12][random(4)];
      const missing = inSight ? random(inSight + 1) : 0;
      const come = random(3) === 0 ? inSight : random(inSight - missing + 1);
      const event = [counts(source, inSight, come, Math.min(missing, inSight - come)), counts(source, inSight, come, Math.min(missing, inSight - come)), MOVED, dismiss(source), RESET][random(random(8) === 0 ? 5 : 4)];
      steps.push(event);
      state = nextPictures(state, event);
      for (const [name, of] of Object.entries(model)) {
        if (event.type === "moved") of.silenced = false;
        else if (event.type === "reset") Object.assign(of, { said: false, silenced: false, come: 0 });
        else if (event.type === "dismiss" && event.source === name && of.said) { Object.assign(of, { said: false, silenced: true }); reached.dismissed += 1; }
        else if (event.type === "counts" && event.source === name) {
          of.come = event.come;
          if (event.come >= event.inSight) { Object.assign(of, { said: false, silenced: false }); reached.allCome += 1; }
          else if (event.missing >= 4 || (event.missing > 0 && event.missing === event.inSight)) {
            if (of.silenced) reached.silencedHeld += 1;
            else of.said = true;
          }
        }
      }
      const expected = model.street.said ? "street" : model.aerial.said ? "aerial" : model.closer.said && model.aerial.come > 0 ? "closer" : null;
      if (model.closer.said && !expected) reached.closerHidden += 1;
      if (expected) { reached.said += 1; reached[expected] += 1; }
      if (lineOfPictures(state) !== expected) { wrong.push({ order, steps: steps.slice(), expected }); break; }
    }
    if (wrong.length) break;
  }
  assert.deepEqual(wrong, []);
  for (const [name, least] of Object.entries({ said: 10000, street: 3000, aerial: 2000, closer: 300, dismissed: 1000, silencedHeld: 300, allCome: 10000, closerHidden: 100 })) {
    assert.ok(reached[name] >= least, `${name}: ${reached[name]}`);
  }
});

test("the view handed over keeps the middle, takes the nearest whole zoom and stays within 3 to 22", () => {
  const middle = { lat: 41.8898, lng: -87.6366 };
  assert.deepEqual(handedView({ ...middle, zoom: 17 }), { ...middle, zoom: 17 });
  assert.equal(handedView({ ...middle, zoom: 18.4 }).zoom, 18);
  assert.equal(handedView({ ...middle, zoom: 17.5 }).zoom, 18);
  assert.equal(handedView({ ...middle, zoom: 2.2 }).zoom, 3);
  assert.equal(handedView({ ...middle, zoom: 0 }).zoom, 3);
  assert.equal(handedView({ ...middle, zoom: 23.4 }).zoom, 22);
  assert.equal(handedView({ lat: -33.9, lng: 190, zoom: 12 }).lng, 190, "a middle past the date line is handed as it is");
});
