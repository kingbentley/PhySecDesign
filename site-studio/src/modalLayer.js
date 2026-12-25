// The stack of open dialogs (story 1.6, spec 7a1; D-10, finding 18). My account, the invite panel
// and the session-ended dialog each open a layer; only the top layer's key handler acts, so the
// session-ended dialog, opened over My account, takes Tab and Escape while it is open, and My
// account's Tab trap and Escape work again once it closes.
//
// A layer opened with `isolate` (the session-ended dialog) puts `inert` and `aria-hidden="true"` on
// every other child of `document.body` (the app's root and every portal, My account and the invite
// panel included, and any added while it is open), and puts back what each had when it closes.

// A dialog may also give the layer a place for the page's own short messages (`status`, an empty live region in it): while
// the dialog is open, a screen reader hears nothing of the page behind it.

/** @typedef {{ id: number, element: Element | null, isolate: boolean, status: Element | null, onResume?: () => void }} Layer */

/** @type {Layer[]} */
const stack = [];
let nextId = 1;
/** @type {Map<Element, { inert: string | null, hidden: string | null }>} */
const isolated = new Map();
/** @type {MutationObserver | null} */
let observer = null;

const SKIPPED = new Set(['SCRIPT', 'STYLE', 'LINK', 'TEMPLATE']);

/** The child of `document.body` that holds `element` (itself, when it is one). */
function bodyChild(element) {
  let node = element;
  while (node && node.parentElement && node.parentElement !== document.body) node = node.parentElement;
  return node && node.parentElement === document.body ? node : null;
}

function isolateChild(child, keep) {
  if (child === keep || isolated.has(child) || SKIPPED.has(child.tagName)) return;
  isolated.set(child, { inert: child.getAttribute('inert'), hidden: child.getAttribute('aria-hidden') });
  child.setAttribute('inert', '');
  child.setAttribute('aria-hidden', 'true');
}

function restoreAll() {
  observer?.disconnect();
  observer = null;
  for (const [child, before] of isolated) {
    if (before.inert === null) child.removeAttribute('inert'); else child.setAttribute('inert', before.inert);
    if (before.hidden === null) child.removeAttribute('aria-hidden'); else child.setAttribute('aria-hidden', before.hidden);
  }
  isolated.clear();
}

/** Applies the isolation of the topmost isolating layer, or none. */
function applyIsolation() {
  restoreAll();
  const top = [...stack].reverse().find((layer) => layer.isolate && layer.element);
  if (!top) return;
  const keep = bodyChild(top.element);
  for (const child of [...document.body.children]) isolateChild(child, keep);
  observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) if (node instanceof Element && node.parentElement === document.body) isolateChild(node, keep);
    }
  });
  observer.observe(document.body, { childList: true });
}

/**
 * Opens a layer on top of the stack. `element` is the dialog (or its backdrop); with `isolate`,
 * everything else under `document.body` is made inert and hidden until the layer closes. `onResume`
 * is called when a layer opened above this one closes with `{ resume: true }` and this one is the
 * top again (My account then reads its data again after a sign-in in place).
 *
 * A layer that does not isolate, opened while an isolating one is open (My account's or the invite
 * panel's code finishing loading after the session-ended dialog opened), goes beneath it: the
 * isolating dialog stays on top, and the new one, drawn behind it, is made inert with the rest.
 */
export function openLayer({ element = null, isolate = false, status = null, onResume } = {}) {
  /** @type {Layer} */
  const layer = { id: nextId++, element, isolate, status, onResume };
  let isolating = -1;
  for (let index = stack.length - 1; index >= 0; index -= 1) if (stack[index].isolate) { isolating = index; break; }
  if (!isolate && isolating !== -1) stack.splice(isolating, 0, layer);
  else stack.push(layer);
  if (isolate) applyIsolation();
  return {
    /** True while no layer is open above this one. */
    isTop: () => stack.length > 0 && stack[stack.length - 1].id === layer.id,
    /** Removes the layer; with `resume`, the layer that is then on top is told (`onResume`). */
    close: ({ resume = false } = {}) => {
      const index = stack.findIndex((candidate) => candidate.id === layer.id);
      if (index === -1) return;
      stack.splice(index, 1);
      if (layer.isolate) applyIsolation();
      if (resume && index === stack.length) stack[stack.length - 1]?.onResume?.();
    },
  };
}

/** Where the page says a short message now: the live region of the dialog on top, or null when it has none or none is open. */
export const statusPlace = () => stack[stack.length - 1]?.status ?? null;
