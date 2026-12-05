import assert from "node:assert/strict";
import { test } from "node:test";

const SECRET = "aB_0-".repeat(8) + "xyz";

// Import a fresh instance to model loading a new document, with just the browser APIs it uses.
async function loadAddress(t, { pathname, hash, search = "" }) {
  const state = { entry: "keep this history state" };
  const location = { pathname, hash, search, reload: t.mock.fn() };
  const history = { state, replaceState: t.mock.fn((_state, _title, url) => {
    const next = new URL(url, "https://survey.example");
    location.hash = next.hash;
    location.pathname = next.pathname;
    location.search = next.search;
  }) };
  const window = new EventTarget();
  for (const [key, value] of Object.entries({ location, history, window })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }
  const address = await import(`../src/admin/invitationAddress.js?${encodeURIComponent(t.name)}`);
  return { ...address, location, history, window };
}

test("loading an invitation captures its fragment and keeps the current history state", async (t) => {
  const { invitationSecret, location, history, window } = await loadAddress(t, { pathname: "/invite/", hash: "#" + SECRET });
  assert.equal(invitationSecret(), SECRET);
  assert.equal(location.hash, "");
  assert.deepEqual(history.replaceState.mock.calls.map(({ arguments: args }) => args), [[history.state, "", "/invite/"]]);

  location.hash = "#" + "b".repeat(43);
  window.dispatchEvent(new Event("hashchange"));
  assert.equal(location.reload.mock.callCount(), 1);
});

test("loading the invitation page without a fragment has no secret or reload loop", async (t) => {
  const { invitationSecret, location, window } = await loadAddress(t, { pathname: "/invite", hash: "" });
  assert.equal(invitationSecret(), null);
  window.dispatchEvent(new Event("hashchange"));
  assert.equal(location.reload.mock.callCount(), 0);
});

test("an invite-like path leaves a fragment for the page that owns it", async (t) => {
  const { invitationSecret, location, history, window } = await loadAddress(t, { pathname: "/invite/preview", hash: "#preview" });
  assert.equal(invitationSecret(), null);
  assert.equal(location.hash, "#preview");
  assert.equal(history.replaceState.mock.callCount(), 0);
  window.dispatchEvent(new Event("hashchange"));
  assert.equal(location.reload.mock.callCount(), 0);
});

// Story 1.11, spec 4 (D-7; review E22): the reset page's address is handled as the invitation's,
// and both drop any query string as well as the fragment.
for (const pathname of ["/reset", "/reset/"]) {
  test(`loading a reset link at ${pathname} with a query captures its fragment and clears the address before rendering`, async (t) => {
    const { resetSecret, invitationSecret, isResetPath, location, history, window } = await loadAddress(t, { pathname, search: "?x=1", hash: "#" + SECRET });
    assert.equal(isResetPath(pathname), true);
    assert.equal(resetSecret(), SECRET);
    assert.equal(invitationSecret(), null);
    assert.equal(location.hash, "");
    assert.equal(location.search, "");
    assert.deepEqual(history.replaceState.mock.calls.map(({ arguments: args }) => args), [[history.state, "", pathname]]);

    location.hash = "#" + "b".repeat(43);
    window.dispatchEvent(new Event("hashchange"));
    assert.equal(location.reload.mock.callCount(), 1);
  });
}

test("loading the reset page without a fragment has no secret, a cleared query and no reload loop", async (t) => {
  const { resetSecret, location, window } = await loadAddress(t, { pathname: "/reset", search: "?x=1", hash: "" });
  assert.equal(resetSecret(), null);
  assert.equal(location.search, "");
  window.dispatchEvent(new Event("hashchange"));
  assert.equal(location.reload.mock.callCount(), 0);
});

test("an invitation link with a query loses the query too, and its secret is not a reset secret", async (t) => {
  const { invitationSecret, resetSecret, location, history, window } = await loadAddress(t, { pathname: "/invite", search: "?x=1", hash: "#" + SECRET });
  assert.equal(invitationSecret(), SECRET);
  assert.equal(resetSecret(), null);
  assert.equal(location.search, "");
  assert.equal(location.hash, "");
  assert.deepEqual(history.replaceState.mock.calls.map(({ arguments: args }) => args), [[history.state, "", "/invite"]]);
  location.hash = "#" + "c".repeat(43);
  window.dispatchEvent(new Event("hashchange"));
  assert.equal(location.reload.mock.callCount(), 1);
});

test("a reset-like path leaves its address alone", async (t) => {
  const { resetSecret, isResetPath, location, history } = await loadAddress(t, { pathname: "/reset/other", search: "?x=1", hash: "#keep" });
  assert.equal(isResetPath("/reset/other"), false);
  assert.equal(resetSecret(), null);
  assert.equal(location.hash, "#keep");
  assert.equal(location.search, "?x=1");
  assert.equal(history.replaceState.mock.callCount(), 0);
});
