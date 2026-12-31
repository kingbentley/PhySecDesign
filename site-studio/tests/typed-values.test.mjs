import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, mock, test } from "node:test";
import React from "react";
import { createRoot } from "react-dom/client";
import { TYPED_FOR_MS, TypedValues, createTypedValues, useTypedValue } from "../src/sync/typedValues.js";

// A field that holds a typed value (src/sync/typedValues.js), for what a browser does not say to every test: a control
// that leaves the page without a blur, a press that lasts while the field's two seconds end, and a release of another
// button. The component draws nothing, so that React needs only the little of a page that is here.

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.window ??= globalThis;
// React asks whether the focused element is a frame.
window.HTMLIFrameElement ??= class {};

/** A page's element as far as React and the field look at one. */
const container = () => {
  const doc = { nodeType: 9, nodeName: "#document", addEventListener() {}, removeEventListener() {} };
  return { nodeType: 1, nodeName: "DIV", tagName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", ownerDocument: doc, addEventListener() {}, removeEventListener() {} };
};
/** The control that a field waits for, as "Remove device" is. */
function control() {
  const heard = new Set();
  return {
    isConnected: true,
    hasAttribute: (name) => name === "data-keeps-typed",
    addEventListener: (_name, listener) => heard.add(listener),
    removeEventListener: (_name, listener) => heard.delete(listener),
    /** The browser says that it lost the focus. */
    blur: (event) => [...heard].forEach((listener) => listener(event)),
    listeners: () => heard.size,
  };
}
const act = (run) => React.act(async () => run());

/** With `after`, a field drawn later on the same page as that one: of the same item and name. */
async function field({ read = (text) => text, show, after, value: first = "", exact: unrounded } = {}) {
  const sent = after?.sent ?? [];
  const role = after?.role ?? { mayEdit: true };
  let rows = [];
  const typed = after?.typed ?? createTypedValues({ mayEdit: () => role.mayEdit, onRows: (now) => (rows = now) });
  let api;
  let [value, exact] = [first, unrounded];
  function Field() {
    api = useTypedValue({ of: { item: "device", id: "d", floorId: "f" }, name: "Notes", value, exact, show, read, onCommit: (next) => sent.push(next) });
    return null;
  }
  const root = createRoot(container());
  // With `next`, the item's value is that now.
  const draw = (next = value, nextExact = exact) => {
    exact = nextExact;
    value = next;
    return act(() => root.render(React.createElement(TypedValues, { value: typed }, React.createElement(Field))));
  };
  await draw();
  return {
    typed, sent, role, draw, rows: after?.rows ?? (() => rows),
    api: () => api,
    type: (value) => act(() => api.onChange({ target: { value } })),
    leaveTo: (next) => act(() => api.onBlur({ relatedTarget: next })),
    remove: () => act(() => root.unmount()),
  };
}

describe("a field whose text waits for a control that takes the item away", () => {
  test("is committed when the control has left the page, also in a browser that says nothing of that", async () => {
    const page = await field();
    const button = control();
    await page.type("Kept");
    await page.leaveTo(button);
    await page.draw();
    assert.deepEqual(page.sent, [], "it waits while the control is there");
    button.isConnected = false;
    await page.draw();
    assert.deepEqual([page.sent, page.rows(), button.listeners()], [["Kept"], [], 0]);
  });

  test("is committed when the focus goes on from the control, and not twice", async () => {
    const page = await field();
    const button = control();
    await page.type("Kept");
    await page.leaveTo(button);
    await act(() => button.blur());
    await page.draw();
    assert.deepEqual([page.sent, button.listeners()], [["Kept"], 0]);
  });

  test("is kept, not committed, when the control leaves as the person becomes view-only, whether or not the browser says so", async () => {
    for (const connectedAtBlur of [false, true]) {
      const page = await field();
      const button = control();
      await page.type("Kept");
      await page.leaveTo(button);
      // As the page is drawn: the control goes, and what says whether the person may edit follows a moment later.
      await act(() => {
        button.isConnected = connectedAtBlur;
        button.blur();
        button.isConnected = false;
        page.role.mayEdit = false;
      });
      assert.deepEqual(page.sent, [], String(connectedAtBlur));
      await page.remove();
      assert.deepEqual([page.sent, page.rows().map(({ typed }) => typed)], [[], [{ field: "Notes", text: "Kept" }]], String(connectedAtBlur));
    }
  });

  test("stops listening to the control when the field goes away", async () => {
    const page = await field();
    const button = control();
    await page.type("Gone");
    await page.leaveTo(button);
    await page.remove();
    assert.equal(button.listeners(), 0);
  });
});

describe("while a control that takes the item away is pressed", () => {
  beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
  afterEach(() => mock.timers.reset());

  test("the two seconds commit nothing until it is let go, wherever, and then they do", async () => {
    for (const release of ["pointerup", "pointercancel"]) {
      const page = await field();
      const pointer = new EventTarget();
      await page.type("Pressed");
      await act(() => mock.timers.tick(TYPED_FOR_MS - 1));
      page.typed.press(pointer);
      await act(() => mock.timers.tick(60_000));
      assert.deepEqual(page.sent, [], release);
      pointer.dispatchEvent(new Event(release));
      // The click comes first: whatever it takes away is not saved before it.
      assert.deepEqual(page.sent, [], release);
      await act(() => mock.timers.tick(100));
      assert.deepEqual(page.sent, ["Pressed"], release);
      await page.type("Again");
      await act(() => mock.timers.tick(TYPED_FOR_MS));
      assert.deepEqual(page.sent, ["Pressed", "Again"], release);
    }
  });
});

describe("a press whose release is not heard as a pointer's", () => {
  beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
  afterEach(() => mock.timers.reset());

  test("is ended by a release as a mouse, the browser's menu, its own drag or the window losing the focus, and the two seconds go on", async () => {
    for (const end of ["blur", "contextmenu", "mouseup", "dragend"]) {
      const page = await field();
      const pointer = new EventTarget();
      page.typed.press(pointer);
      pointer.dispatchEvent(new Event(end));
      await act(() => mock.timers.tick(100));
      await page.type("Later text");
      await act(() => mock.timers.tick(TYPED_FOR_MS + 100));
      assert.deepEqual(page.sent, ["Later text"], end);
    }
  });

  test("a second press just after a release holds what came due too, until it is let go", async () => {
    const page = await field();
    const pointer = new EventTarget();
    await page.type("Pressed");
    page.typed.press(pointer);
    await act(() => mock.timers.tick(TYPED_FOR_MS));
    pointer.dispatchEvent(new Event("pointerup"));
    await act(() => mock.timers.tick(50));
    page.typed.press(pointer);
    await act(() => mock.timers.tick(60));
    assert.deepEqual(page.sent, []);
    pointer.dispatchEvent(new Event("pointerup"));
    await act(() => mock.timers.tick(100));
    assert.deepEqual(page.sent, ["Pressed"]);
  });
});

describe("a text that was passed on while its field is still in use", () => {
  beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
  afterEach(() => mock.timers.reset());

  test("stays as typed when its own value comes back, and gives way to someone else's, which the next key does not write over (E01-REQ-64)", async () => {
    const page = await field({ read: (text) => text.trim() || undefined });
    await page.draw("Zone 1");
    await page.type("Lobby ");
    await act(() => mock.timers.tick(TYPED_FOR_MS));
    assert.deepEqual(page.sent, ["Lobby"]);
    await page.draw("Lobby");
    assert.equal(page.api().text, "Lobby ");
    await page.draw("Entrance");
    assert.equal(page.api().text, "Entrance");
  });

  test("stays as typed when the item's value shows the same, and while something newer is being typed", async () => {
    const page = await field({ read: (text) => Number(text), show: (number) => Number(number).toFixed(2) });
    await page.draw(1);
    await page.type("41.890001");
    await act(() => mock.timers.tick(TYPED_FOR_MS));
    await page.draw(41.89);
    assert.equal(page.api().text, "41.890001");
    await page.type("41.9");
    await page.draw(12);
    assert.equal(page.api().text, "41.9");
  });
});

describe("a value that the field's own commit brought about", () => {
  beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
  afterEach(() => mock.timers.reset());

  /** A field over a number of the page's own, which shows it rounded to one decimal, as the drawing's width does. */
  async function rounding({ takes = (next) => next } = {}) {
    const sent = [];
    const typed = createTypedValues({ mayEdit: () => true, onRows: () => {} });
    let api, set;
    function Owner() {
      const [number, setNumber] = React.useState(12);
      set = setNumber;
      api = useTypedValue({ of: { item: "placement", id: "f", floorId: "f" }, name: "Width", value: Number(number.toFixed(1)), read: Number, onCommit: (next) => { sent.push(next); setNumber((before) => takes(next, before)); } });
      return null;
    }
    const root = createRoot(container());
    await act(() => root.render(React.createElement(TypedValues, { value: typed }, React.createElement(Owner))));
    return {
      sent, api: () => api, set: (next) => act(() => set(next)), type: (text) => act(() => api.onChange({ target: { value: text } })),
      leave: () => act(() => api.onBlur({})),
    };
  }

  test("leaves the text as typed, whatever rounding made of it, and the next key goes on from there (E01-REQ-64)", async () => {
    const page = await rounding();
    await page.type("45.72");
    await act(() => mock.timers.tick(TYPED_FOR_MS));
    assert.equal(page.api().text, "45.72");
    // Someone else's value afterwards is shown.
    await page.set(30);
    assert.equal(page.api().text, "30");
  });

  test("is what the next text is compared with, not the rounded number: taking the last digit off again is sent", async () => {
    for (const commit of [(page) => act(() => mock.timers.tick(TYPED_FOR_MS)), (page) => page.leave()]) {
      const page = await rounding();
      await page.type("45.72");
      await act(() => mock.timers.tick(TYPED_FOR_MS));
      await page.type("45.7");
      await commit(page);
      assert.deepEqual(page.sent, [45.72, 45.7]);
    }
  });

  test("is not sent again as the field is left with no new key, nor once someone else's value was taken in", async () => {
    const page = await rounding();
    await page.type("45.72");
    await act(() => mock.timers.tick(TYPED_FOR_MS));
    await page.leave();
    assert.deepEqual(page.sent, [45.72]);
    await page.type("45.72");
    await act(() => mock.timers.tick(TYPED_FOR_MS));
    await page.set(30);
    assert.equal(page.api().text, "30");
    await page.leave();
    assert.deepEqual(page.sent, [45.72, 45.72], "nothing is written over theirs");
  });

  test("goes again once someone else's value has taken its place in the field that is still in use", async () => {
    const page = await rounding();
    await page.type("45.72");
    await act(() => mock.timers.tick(TYPED_FOR_MS));
    await page.set(30);
    await page.type("45.72");
    await act(() => mock.timers.tick(TYPED_FOR_MS));
    assert.deepEqual(page.sent, [45.72, 45.72]);
  });

  test("does not count as passed on when the shown text of an exact number is typed again, however often (E01-REQ-02)", async () => {
    const exact = 77.3196;
    const sent = [];
    const typed = createTypedValues({ mayEdit: () => true, onRows: () => {} });
    const show = (number) => number.toFixed(2);
    let api;
    function Camera() {
      // As a camera's field reads it: the shown text stands for the exact number, unless that text was passed on.
      api = useTypedValue({ of: { item: "device", id: "c", floorId: "f" }, name: "Horizontal FOV", value: exact, show, read: (text, isPassedOn) => (!isPassedOn && text === show(exact) ? exact : Number(text)), onCommit: (next) => sent.push(next) });
      return null;
    }
    const root = createRoot(container());
    await act(() => root.render(React.createElement(TypedValues, { value: typed }, React.createElement(Camera))));
    const type = (text) => act(() => api.onChange({ target: { value: text } }));
    await type("77.3");
    await type("77.32");
    await act(() => mock.timers.tick(TYPED_FOR_MS));
    await type("77.3");
    await type("77.32");
    await act(() => api.onBlur({}));
    assert.deepEqual(sent, []);
  });

  test("that changed nothing does not make a later value of someone else's count as the field's own", async () => {
    const page = await rounding({ takes: (_next, before) => before });
    await page.type("45.72");
    await act(() => mock.timers.tick(TYPED_FOR_MS));
    assert.equal(page.api().text, "45.72");
    await page.set(30);
    assert.equal(page.api().text, "30");
  });
});

describe("a text kept from a field that went away as the person became view-only (version 6 story 2.3, E03-REQ-12, 13)", () => {
  /** A field with "Kept" typed in it, gone as the role went. */
  async function keptField(options) {
    const page = await field(options);
    await page.type("Kept");
    page.role.mayEdit = false;
    await page.remove();
    return page;
  }

  test("is marked and stays when the person may edit again, and is committed when they choose it", async () => {
    const page = await keptField();
    assert.deepEqual([page.sent, page.rows().map(({ typed, marked, again }) => [typed, marked, again])], [[], [[{ field: "Notes", text: "Kept" }, true, true]]]);
    page.role.mayEdit = true;
    const again = await field({ after: page });
    assert.deepEqual([page.sent, page.rows().length], [[], 1], "drawing its field again sends nothing");
    await act(() => page.typed.takeUp());
    assert.deepEqual([page.sent, page.rows()], [["Kept"], []]);
    await again.remove();
    assert.deepEqual(page.sent, ["Kept"]);
  });

  test("is committed when chosen with its field not drawn again", async () => {
    const page = await keptField();
    page.role.mayEdit = true;
    await act(() => page.typed.takeUp());
    assert.deepEqual([page.sent, page.rows()], [["Kept"], []]);
  });

  test("goes when the value is typed anew, so that it is not written over what was typed since", async () => {
    const page = await keptField();
    page.role.mayEdit = true;
    const again = await field({ after: page });
    await again.type("New");
    await act(() => again.api().onBlur({}));
    await act(() => page.typed.takeUp());
    assert.deepEqual([page.sent, page.rows()], [["New"], []]);
  });

  test("goes when the field shows another value than the one it was typed over, as the value was set since", async () => {
    const page = await keptField({ value: "Before" });
    page.role.mayEdit = true;
    const again = await field({ after: page, value: "Before" });
    assert.equal(page.rows().length, 1);
    await again.draw("Set by the map");
    assert.deepEqual(page.rows(), []);
    await act(() => page.typed.takeUp());
    assert.deepEqual(page.sent, []);
  });

  test("goes with its item", async () => {
    const page = await keptField();
    await act(() => page.typed.prune(({ id }) => id !== "d"));
    assert.equal(page.rows().length, 1);
    await act(() => page.typed.prune(({ id }) => id === "d"));
    assert.deepEqual(page.rows(), []);
  });
});

describe("a slider", () => {
  test("is let go by the release that is heard, whichever button it names; a release of nothing held does nothing", async () => {
    const page = await field();
    assert.equal(page.api().onPointerUp({ button: 2 }), false);
    await act(() => page.api().onPointerDown({ button: 0 }));
    await page.type("40");
    let letGo;
    // The second button was pressed while the first was held, and is the last to come up.
    await act(() => (letGo = page.api().onPointerUp({ button: 2 })));
    assert.deepEqual([letGo, page.sent], [true, ["40"]]);
  });
});

test("the texts typed for an item are answered as they are now, those in use and those kept (version 6 story 2.3, E03-REQ-16)", async () => {
  const page = await field();
  const of = { item: "device", id: "d" };
  assert.deepEqual(page.typed.texts(of), []);
  await page.type("ab");
  await page.type("abc");
  assert.deepEqual(page.typed.texts(of), [{ field: "Notes", text: "abc" }]);
  assert.deepEqual(page.typed.texts({ item: "device", id: "other" }), []);
  page.role.mayEdit = false;
  await page.remove();
  assert.deepEqual(page.typed.texts(of), [{ field: "Notes", text: "abc" }]);
});

test("a field that shows something the browser gives no text for says so, in use and kept (version 6 story 2.3, E03-REQ-16)", async () => {
  const page = await field();
  const of = { item: "device", id: "d" };
  const element = { value: "", validity: { badInput: true } };
  await act(() => page.api().onChange({ target: element }));
  assert.deepEqual(page.typed.texts(of), [{ field: "Notes", text: "", isUnreadable: true }]);
  // Asked of the field as it is now: the browser tells of no change while the text it gives stays empty.
  element.validity.badInput = false;
  assert.deepEqual(page.typed.texts(of), [{ field: "Notes", text: "" }]);
  element.validity.badInput = true;
  page.role.mayEdit = false;
  await page.remove();
  assert.deepEqual(page.typed.texts(of), [{ field: "Notes", text: "", isUnreadable: true }]);
});

describe("a value that another changes by less than the field shows (E04-REQ-36)", () => {
  const oneDecimal = (value) => String(Math.round(value * 10) / 10);
  const rounded = async (first = 45.7) => field({ read: Number, value: first, exact: first });
  /** As the page does before it draws what a check brought. */
  const tookIn = (page) => page.typed.tookIn([{ item: "device", id: "d" }]);

  test("the text that was sent before is sent again, typed again, also where it is just what the field shows", async () => {
    const page = await rounded(45.72);
    await page.type("45.8");
    await page.leaveTo(null);
    await page.draw(45.8, 45.8);
    await page.type("45.72");
    await page.leaveTo(null);
    await page.draw(45.72, 45.72);
    tookIn(page);
    await page.draw(45.72, 45.721);
    await page.type("45.72");
    await page.leaveTo(null);
    assert.deepEqual(page.sent, [45.8, 45.72, 45.72]);
  });

  test("also while the field still holds what it sent; a field nothing was typed in sends nothing", async () => {
    const page = await rounded();
    await page.type("45.72");
    await act(() => page.api().onKeyDown({ key: "Enter", nativeEvent: {} }));
    await page.draw(45.7, 45.72);
    tookIn(page);
    await page.draw(45.7, 45.721);
    await page.leaveTo(null);
    assert.deepEqual(page.sent, [45.72]);
    await page.type("45.72");
    await page.leaveTo(null);
    assert.deepEqual(page.sent, [45.72, 45.72]);
  });

  test("the shown text typed again is not sent where nothing was taken in, also after the value was changed here", async () => {
    const page = await field({ read: Number, show: oneDecimal, value: 45.7, exact: 45.7 });
    await page.draw(45.7, 45.721);
    await page.type("45.7");
    await page.leaveTo(null);
    tookIn(page);
    await page.draw();
    await page.type("45.7");
    await page.leaveTo(null);
    assert.deepEqual(page.sent, []);
  });

  test("a value the field shows changed: a step away and back again sends nothing over theirs", async () => {
    const page = await field({ read: Number, show: oneDecimal, value: 45.7, exact: 45.7 });
    tookIn(page);
    await page.draw(41.9, 41.912);
    await page.type("42");
    await page.type("41.9");
    await page.leaveTo(null);
    assert.deepEqual(page.sent, []);
  });

  test("is over with the next commit: a value of more places sent here, then the shown text typed again, sends nothing", async () => {
    const page = await field({ read: Number, show: oneDecimal, value: 45.7, exact: 45.7 });
    tookIn(page);
    await page.draw(45.7, 45.721);
    await page.type("45.723");
    await page.leaveTo(null);
    await page.draw(45.7, 45.723);
    await page.type("45.7");
    await page.leaveTo(null);
    assert.deepEqual(page.sent, [45.723]);
  });

  test("a camera's value, shown rounded and held whole: the field is told to read what is typed", async () => {
    const asked = [];
    const read = (text, isPassedOn) => { asked.push(isPassedOn); return !isPassedOn && text === "45.72" ? 45.721 : Number(text); };
    const page = await field({ read, show: (value) => value.toFixed(2), value: 45.72, exact: 45.72 });
    tookIn(page);
    await page.draw(45.721, 45.721);
    await page.type("45.72");
    await page.leaveTo(null);
    assert.deepEqual([asked.at(-1), page.sent], [true, [45.72]]);
  });
});
