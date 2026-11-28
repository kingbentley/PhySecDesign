// First, before any other module runs or anything is read: at /invite the invitation's secret is
// taken from the address into memory and the address loses its fragment (story 1.4, D-1, D-8;
// review finding 3). ES modules run in import order, so this import must stay the first.
import { invitationSecret, isInvitePath } from "./admin/invitationAddress.js";
import React, { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { App } from "./App.jsx";
import { RevisionReviewPage } from "./RevisionReview.jsx";
import { readReviewLink } from "./reviewClient.js";
import { SETUP_PATH, isSetupPath, readSession, readSetupState } from "./admin/setupState.js";
import { openLayer } from "./modalLayer.js";
import { REFUSALS } from "../shared/refusal.ts";
import "./styles.css";
// The session-ended dialog's own styles, here so its opaque backdrop is drawn even when the sign-in
// form's code could not be loaded (story 1.6, spec 7a1).
import "./admin/signin.css";

// The sign-in page's code, loaded once and kept (story 1.6, spec 7a1): preloaded as the app opens,
// so the session-ended dialog can show its forms without a request. A failed load is kept as failed
// until something asks again with `retry` (the dialog's Try again, or the full page, which shows
// its own load failure as before); a page reload is never needed.
let signInModule = null;
let signInLoad = null;
let signInRetries = 0;
const importSignInPage = () => import("./admin/SignInPage.jsx");
/**
 * The address of the sign-in page's chunk, read from the import above as the build wrote it.
 * Chromium and WebKit both keep a failed import as failed for the life of the document, so asking
 * for the same address again fails again; a retry asks for the chunk with a query added, which the
 * browser fetches afresh. Null if the address cannot be found: the retry then asks as before.
 */
function signInChunkAddress() {
  const found = /["'`]([^"'`]*SignInPage[^"'`]*\.jsx?)["'`]/.exec(String(importSignInPage));
  if (!found) return null;
  try {
    const address = new URL(found[1], import.meta.url);
    return address.origin === location.origin ? address.href : null;
  } catch {
    return null;
  }
}
function loadSignIn({ retry = false } = {}) {
  if (signInModule) return Promise.resolve(signInModule);
  if (signInLoad && !(retry && signInLoad.failed)) return signInLoad.promise;
  const address = signInLoad?.failed ? signInChunkAddress() : null;
  const load = { failed: false, promise: null };
  const importing = address ? import(/* @vite-ignore */ `${address}?retry=${++signInRetries}`) : importSignInPage();
  load.promise = importing.then((module) => {
    signInModule = module;
    return module;
  }, (error) => {
    load.failed = true;
    throw error;
  });
  signInLoad = load;
  return load.promise;
}

// The set-up page (S-25), the sign-in page (S-26) and the invitation page (S-27) load only when
// they are needed.
const SetupPage = lazy(() => import("./admin/SetupPage.jsx"));
const SignInPage = lazy(() => loadSignIn({ retry: true }));
const SignInUnknown = lazy(() => loadSignIn({ retry: true }).then((module) => ({ default: module.SignInUnknown })));
const InvitationPage = lazy(() => import("./admin/InvitationPage.jsx"));

const SESSION_ENDED_HEADING = "Your session has ended";
const SESSION_ENDED_TEXT = "Sign in again to carry on. What you were doing is kept on this page.";
const SIGN_IN_FORM_NOT_LOADED = "The sign-in form could not be loaded. Check the connection and try again.";
// Shown by a form whose request was refused as not signed in while this browser is still signed in
// as the same account (story 1.6, E1, finding 16).
const SESSION_RENEWED = "That did not go through because your session was renewed meanwhile. Try again.";
// A refused request's session read retired by a newer change of session is read again, this often
// at most, before it is taken as one that cannot be checked.
const SESSION_LOST_READS = 3;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * The session-ended dialog (story 1.6, spec 7a1; D-10, finding 18): drawn on the document's body
 * over the mounted app, behind an opaque backdrop. It is the top of the dialog stack
 * (`modalLayer.js`): everything else under the body is inert and hidden from assistive technology
 * while it is open, only its key handler acts (Tab and Shift+Tab stay inside; Escape does
 * nothing), and no key pressed in it reaches the app's own handlers. Focus moves to its heading as
 * it opens and goes back where it was when it closes. It shows `SignInPage` with
 * `variant="dialog"`, or, when the read after its sign-in could not be checked, `SignInUnknown`'s
 * text and Try again; when the sign-in form's code could not be loaded, a line and Try again,
 * which loads it again.
 */
function SessionEndedDialog({ installationName, checkFailed, onRecheck, onSignedIn, onSessionEnded, onSessionChanging, onSignedOut, onInFlight, closingSignedIn }) {
  const backdrop = useRef(null);
  const heading = useRef(null);
  const [module, setModule] = useState(signInModule);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const live = useRef(true);
  const layer = useRef(null);

  useLayoutEffect(() => {
    live.current = true;
    const previous = document.activeElement;
    layer.current = openLayer({ element: backdrop.current, isolate: true });
    const element = backdrop.current;
    // Opened as a modal; should that fail, it is shown as an ordinary fixed overlay over the inert
    // page (its style's z-index), so the sign-in form is never hidden.
    const open = () => {
      try { element?.showModal(); } catch { element?.setAttribute("open", ""); }
    };
    open();
    // Only signing in or the dialog's Sign out closes it: should the browser close it anyway (a
    // close request it lets through), it is opened again at once, with focus on its heading.
    const reopen = () => {
      if (!live.current || !element?.isConnected || element.open) return;
      open();
      heading.current?.focus();
    };
    element?.addEventListener("close", reopen);
    heading.current?.focus();
    return () => {
      live.current = false;
      element?.removeEventListener("close", reopen);
      if (element?.open) element.close();
      // My account, if open beneath, reads its data again, only after a same-account sign-in (D-10).
      layer.current?.close({ resume: closingSignedIn?.() === true });
      layer.current = null;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  useEffect(() => {
    if (module) return;
    loadSignIn().then((loaded) => { if (live.current) setModule(loaded); }, () => { if (live.current) setLoadFailed(true); });
  }, [module]);

  useEffect(() => {
    function keydown(event) {
      if (!layer.current?.isTop()) return;
      // A key whose target is outside the dialog (focus fell to the page's body as the dialog's
      // content changed) goes no further either: nothing behind the dialog acts on it.
      if (backdrop.current && !backdrop.current.contains(event.target)) event.stopPropagation();
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (event.key !== "Tab" || !backdrop.current) return;
      const items = [...backdrop.current.querySelectorAll(FOCUSABLE)].filter((element) => element.offsetParent !== null || element === document.activeElement);
      if (items.length === 0) { event.preventDefault(); heading.current?.focus(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const inside = backdrop.current.contains(active);
      const outOfOrder = inside && !items.includes(active);
      const beforeFirst = outOfOrder && Boolean(first.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_PRECEDING);
      const afterLast = outOfOrder && Boolean(last.compareDocumentPosition(active) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (event.shiftKey && (active === first || !inside || beforeFirst)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (active === last || !inside || afterLast)) { event.preventDefault(); first.focus(); }
    }
    // Keys pressed in the dialog stop here, so the app's own shortcuts (Escape, undo) never act on
    // the page behind it.
    const element = backdrop.current;
    const contain = (event) => event.stopPropagation();
    document.addEventListener("keydown", keydown, true);
    element?.addEventListener("keydown", contain);
    return () => {
      document.removeEventListener("keydown", keydown, true);
      element?.removeEventListener("keydown", contain);
    };
  }, []);

  async function retryLoad() {
    if (loading) return;
    setLoading(true);
    try {
      const loaded = await loadSignIn({ retry: true });
      if (live.current) { setLoadFailed(false); setModule(loaded); }
    } catch {
      // Still not loaded: the line and Try again stay.
    } finally {
      if (live.current) setLoading(false);
    }
  }

  let body = null;
  if (module && checkFailed) {
    body = <module.SignInUnknown variant="dialog" onRetry={onRecheck}/>;
  } else if (module) {
    body = (
      <module.default
        variant="dialog" installationName={installationName} onSignedIn={onSignedIn} onSessionEnded={onSessionEnded}
        onSessionChanging={onSessionChanging} onSignedOut={onSignedOut} onInFlight={onInFlight}
      />
    );
  } else if (loadFailed) {
    body = (
      <div className="signin-dialog-body">
        <p className="signin-lead" role="alert">{SIGN_IN_FORM_NOT_LOADED}</p>
        <button type="button" className="signin-button" onClick={retryLoad} aria-disabled={loading ? true : undefined}>Try again</button>
      </div>
    );
  }

  // A native dialog opened with `showModal()` (follow-up to spec 7a1): the browser puts it last in
  // the top layer, so it is drawn above any of the app's own pop-ups (also native modals, opened
  // earlier) and makes everything else inert; when it closes, a pop-up opened earlier is the top
  // modal again, as it was. Escape does nothing (its `cancel` is refused). `closedby="none"` asks a
  // browser that supports it to send the dialog no close request at all (Android's back gesture, an
  // assistive technology's escape), as a precaution: unverified on phones (spec 7a2; the check is
  // story 10.6's). A browser without it ignores the attribute.
  return createPortal(
    <dialog
      ref={backdrop} className="signin-dialog-backdrop" data-testid="session-ended" aria-modal="true" aria-labelledby="session-ended-heading"
      closedby="none" onCancel={(event) => event.preventDefault()}
    >
      <div className="signin-dialog">
        <h2 id="session-ended-heading" ref={heading} tabIndex={-1}>{SESSION_ENDED_HEADING}</h2>
        <p className="signin-lead">{SESSION_ENDED_TEXT}</p>
        {body}
      </div>
    </dialog>,
    document.body,
  );
}

// If a page's code cannot be loaded (a dropped connection, or a deploy replaced the files the page
// was built with), say so instead of leaving the page blank.
class PageLoadBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" style={{ maxWidth: 560, margin: "48px auto", padding: "0 16px", fontSize: 16, lineHeight: 1.5, color: "#17231f" }}>
        <h1 style={{ fontSize: 24, marginBottom: 12 }}>The {this.props.page} page could not be loaded</h1>
        <p style={{ marginBottom: 16 }}>Check the connection, then reload the page.</p>
        <button type="button" onClick={() => location.reload()} style={{ minHeight: 44, padding: "0 20px", border: 0, borderRadius: 8, background: "#007e73", color: "#fff", fontSize: 16, fontWeight: 700 }}>
          Reload
        </button>
      </main>
    );
  }
}

function Lazy({ page, children }) {
  return <PageLoadBoundary page={page}><Suspense fallback={null}>{children}</Suspense></PageLoadBoundary>;
}

const currentHash = () => location.hash;
function observeHash(callback) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

/** The reviewer link in the hash, only when it is well formed (D-14, A-23); otherwise null. */
function wellFormedReviewLink(hash) {
  const access = readReviewLink(hash);
  return access?.id && access?.token ? access : null;
}

// The app once set-up is closed (story 1.3). Signed in, or where there is no server (the Sites
// package), it is the prototype, which renders the review page for any `#review=` hash as before.
// Signed out, only a well-formed reviewer link skips sign-in, also when it arrives by a hash change
// on the sign-in page (D-14); anything else shows the sign-in page. When the session read could not
// be checked, the "Sign-in cannot be checked" page offers Try again (D-7 amended).
//
// Story 1.6, spec 7a1 (D-10): in `ended`, the session this page showed was found signed out after
// the person had done something in it. The app stays mounted, exactly as it was (the same element
// in the same place, so nothing is remounted), and the session-ended dialog is drawn over it.
function Signed({ session, onSignedIn, onSignedOut, onSessionEnded, onSessionChanging, onAccountChanged, onSessionLost, onRetry, ended }) {
  const hash = useSyncExternalStore(observeHash, currentHash);
  if (session.kind === "signedIn" || session.kind === "ended" || session.kind === "none") {
    const access = readReviewLink(hash);
    const withAccount = session.kind !== "none";
    // Keyed on the account's identifier, not its name: two accounts may share a name (CAP-9). So a
    // name saved on My account is applied with the same key and <App> is not remounted (story 1.6).
    const account = withAccount ? { name: session.name, role: session.role } : null;
    const page = access
      ? <RevisionReviewPage key={hash} access={access}/>
      : (
        <App
          key={withAccount ? `account:${session.accountId}` : "none"} account={account}
          onSignedOut={onSignedOut} onAccountChanged={onAccountChanged} onSessionChanging={onSessionChanging}
          onSessionLost={onSessionLost}
        />
      );
    return (
      <>
        {page}
        {session.kind === "ended" && <SessionEndedDialog installationName={session.installationName} {...ended}/>}
      </>
    );
  }
  const access = wellFormedReviewLink(hash);
  if (access) return <RevisionReviewPage key={hash} access={access}/>;
  if (session.kind === "unknown") return <Lazy page="sign-in"><SignInUnknown onRetry={onRetry}/></Lazy>;
  return <Lazy page="sign-in"><SignInPage installationName={session.installationName} onSignedIn={onSignedIn} onSessionEnded={onSessionEnded} onSessionChanging={onSessionChanging}/></Lazy>;
}

// While the installation has no users, every address shows set-up at /setup (story 1.2). Once an
// administrator exists, /setup (or /setup/) says set-up is complete, whatever the session, and every
// other address reads the session (story 1.3). A set-up state read that answers 404, or a reply
// that is not JSON, means there is no server (the Sites package): the prototype opens. Any other
// failure (a network failure, no answer within 5 seconds, a 5xx, a JSON reply with any other
// failure status, or JSON without the declared state) shows "Set-up cannot be checked" with Try again at every address,
// without reading the session. The session is read only once a server has answered, so any reply
// to it that is not the declared one shows "Sign-in cannot be checked" (D-7 amended and amended
// again; fail closed, story 1.3 code review). Once set-up is closed, /invite and /invite/ show the
// invitation page whatever the session, without waiting for the session read (story 1.4).
function Start() {
  // { setup: "open" | "closed" | "none" | "unknown", attempt } then, once set-up is closed away
  // from /setup, the session as `readSession` gives it.
  const [setup, setSetup] = useState(null);
  const [session, setSession] = useState(null);
  const sessionNow = useRef(null);
  const installationName = useRef(null);
  // The visibility check's generation (D-16, below): each check takes the next one, and a read whose
  // generation is no longer the latest is ignored. Kept here, not in the effect, so a sign-out the
  // sign-in page confirms can retire the reads already started (pull request 13, review round 5).
  const sessionCheck = useRef(0);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  // Counts the session states applied, so a read can tell whether a newer one was applied while it
  // ran (`signedInFromPage`).
  const sessionApplied = useRef(0);
  // Story 1.6, spec 7a1 (ruling 3): whether the person has done something deliberate in the app
  // since it last opened (typed in a field, submitted a form, or pressed something, such as opening
  // a dialog). Until then a session found signed out shows the full sign-in page: there is nothing
  // to keep. Only what happens while the app is shown counts, not the sign-in page's own fields or
  // the session-ended dialog; it starts again each time the app opens from the sign-in page.
  const deliberate = useRef(false);
  const applySession = useCallback((next) => {
    if (!live.current) return;
    if (next.installationName !== undefined) installationName.current = next.installationName;
    const before = sessionNow.current?.kind;
    if (next.kind === "signedIn" && before !== "signedIn" && before !== "ended") deliberate.current = false;
    sessionApplied.current += 1;
    sessionNow.current = next;
    setSession(next);
  }, []);

  // The `ended` kind for the account the page showed (spec 7a1), when a read finds the session
  // signed out after something was done in the app; null when the full sign-in page is due (nothing
  // done yet, or at /invite, story 1.4's D-4).
  const endedFrom = useCallback((previous, next) => {
    if (previous?.kind !== "signedIn" || next.kind !== "signedOut" || !deliberate.current || isInvitePath(location.pathname)) return null;
    return {
      kind: "ended", accountId: previous.accountId, name: previous.name, role: previous.role,
      installationName: next.installationName ?? previous.installationName ?? installationName.current,
    };
  }, []);

  // A change of session is under way or has just been applied (a sign-in, a second step or a
  // sign-out sent from the sign-in page, their replies, and the callbacks below): a visibility read
  // started before it is not applied (story 1.6, spec 5, ruling 1; review round 5's T14).
  const sessionChanging = useCallback(() => {
    sessionCheck.current += 1;
  }, []);

  // The sign-in page confirmed a sign-out of a session the browser may hold (`endAbandonedSession`,
  // `endLeftSession`): a visibility read started before it may have found that session and must not
  // open the app with it; reads started afterwards apply as usual. If one already applied it and the
  // app is opening or open, the page reloads so it shows the truth (pull request 13, review round 5).
  // This is the only reload after such a sign-out: after any other change of page (a reviewer link
  // arriving by a hash change, for example) nothing reloads (story 1.6, D-13).
  const sessionEnded = useCallback(() => {
    sessionChanging();
    if (sessionNow.current?.kind === "signedIn") location.reload();
  }, [sessionChanging]);

  // My account saved a change to the account (story 1.6, spec 6: the name): the session is read
  // again and applied, so the account menu shows the new name without a reload or a remount (the
  // same account keeps `<App>`'s key). The read takes the next generation, as every session read
  // does, so it retires a visibility read in flight; it therefore applies what it finds as that read
  // would: signed out shows the sign-in page, another account reloads (not at /invite), and a read
  // that cannot be checked changes nothing.
  const accountChanged = useCallback(async () => {
    const mine = ++sessionCheck.current;
    const next = await readSession();
    if (!live.current || mine !== sessionCheck.current || (next.kind !== "signedIn" && next.kind !== "signedOut")) return;
    const previous = sessionNow.current;
    if ((previous?.kind === "signedIn" || previous?.kind === "ended") && next.kind === "signedIn" && previous.accountId !== next.accountId && !isInvitePath(location.pathname)) {
      location.reload();
      return;
    }
    // In `ended` the session-ended dialog stays until a sign-in; signed in, a session found signed
    // out after something was done moves to `ended`, as the visibility read does (spec 7a1).
    if (previous?.kind === "ended" && next.kind === "signedOut") return;
    applySession(endedFrom(previous, next) ?? next);
  }, [applySession, endedFrom]);

  // E1 (story 1.6, spec 7a2; D-10, finding 16): a request of the open app (a form, or My account's
  // read) was refused as not signed in. The refusal may come from a cookie this browser has since
  // replaced (a sign-in or a token rotation in this or another tab), so nothing is shown before a
  // session read answers. The same account: the page stays, and the form shows the renewed-meanwhile
  // line. Another account: the page reloads as that account (not at /invite, story 1.4's D-4).
  // Signed out: the session-ended dialog over the app (`ended`), or the full sign-in page when
  // nothing was done yet (ruling 3). A read that cannot be checked leaves the page as it is, and the
  // form shows the refusal's own message. In `ended` (or any other kind) a late refusal is ignored:
  // the app is inert under the dialog. Resolves to the line the form shows, or null for none.
  //
  // The read takes the next generation, as every session read does; if a newer change of session
  // retires it (this tab's own token rotation applied meanwhile, say), its answer may come from the
  // rotated-away cookie, so it is read again, a few times at most. Refusals that arrive while one
  // such read runs share it (`sessionLost`, below), so they never retire each other's reads.
  const readAfterRefusal = useCallback(async () => {
    const notSignedIn = REFUSALS.not_signed_in.message;
    for (let attempt = 0; attempt < SESSION_LOST_READS; attempt += 1) {
      if (sessionNow.current?.kind !== "signedIn") return null;
      const mine = ++sessionCheck.current;
      const next = await readSession();
      if (!live.current) return null;
      if (mine !== sessionCheck.current) continue;
      const previous = sessionNow.current;
      if (previous?.kind !== "signedIn") return null;
      if (next.kind === "signedIn") {
        // The app is never shown at /invite (story 1.4's D-4), so another account always reloads.
        if (next.accountId !== previous.accountId) {
          location.reload();
          return null;
        }
        if (next.name !== previous.name || next.role !== previous.role) applySession(next);
        return SESSION_RENEWED;
      }
      if (next.kind === "signedOut") {
        applySession(endedFrom(previous, next) ?? next);
        return null;
      }
      return notSignedIn;
    }
    return notSignedIn;
  }, [applySession, endedFrom]);

  const lostRead = useRef(null);
  const sessionLost = useCallback(() => {
    if (!lostRead.current) lostRead.current = readAfterRefusal().finally(() => { lostRead.current = null; });
    return lostRead.current;
  }, [readAfterRefusal]);

  // What counts as deliberate (`deliberate`, above).
  useEffect(() => {
    function acted(event) {
      if (sessionNow.current?.kind !== "signedIn") return;
      if (event.target instanceof Element && event.target.closest('[data-testid="session-ended"]')) return;
      deliberate.current = true;
    }
    const kinds = ["input", "submit", "click"];
    for (const kind of kinds) document.addEventListener(kind, acted, true);
    return () => { for (const kind of kinds) document.removeEventListener(kind, acted, true); };
  }, []);

  // The sign-in page's code is loaded as soon as the app opens, so the session-ended dialog can show
  // its forms at once; a failure here is shown only if the dialog opens (spec 7a1).
  const preloadSignIn = session?.kind === "signedIn";
  useEffect(() => {
    if (preloadSignIn) loadSignIn().catch(() => {});
  }, [preloadSignIn]);

  // The session-ended dialog's state (spec 7a1): its sign-in or second step in flight, a visibility
  // read waiting for it to settle, and the read after its sign-in that could not be checked.
  const dialogInFlight = useRef(false);
  const deferredCheck = useRef(false);
  const visibleCheck = useRef(null);
  const [endedCheckFailed, setEndedCheckFailed] = useState(false);

  // E6: the dialog's sign-in (password, or second step) completed. A read, which takes the next
  // generation: the same account closes the dialog (`signedIn`, every field as it was; My account
  // reads its data again as the dialog leaves the stack); another account reloads, so its page
  // shows nothing of this one; signed out keeps the dialog; a read that cannot be checked keeps it,
  // showing "Sign-in cannot be checked" with Try again, which runs this again. A visibility read
  // waiting for the sign-in to settle is covered by this read.
  //
  // While this read runs, visibility reads wait too (`endedReading`), so a newer read that fails
  // cannot retire it and leave the dialog on its form; one that waited runs afterwards only if the
  // dialog is still open (otherwise this read was the one read after settling).
  const endedReading = useRef(false);
  const signedInAgain = useCallback(async () => {
    deferredCheck.current = false;
    endedReading.current = true;
    try {
      const mine = ++sessionCheck.current;
      const next = await readSession();
      if (!live.current || mine !== sessionCheck.current) return;
      const previous = sessionNow.current;
      if (previous?.kind !== "ended") return;
      if (next.kind === "signedIn") {
        if (next.accountId !== previous.accountId) { location.reload(); return; }
        setEndedCheckFailed(false);
        deferredCheck.current = false;
        applySession(next);
        return;
      }
      setEndedCheckFailed(next.kind !== "signedOut");
    } finally {
      endedReading.current = false;
      runDeferredCheck();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and a function that reads refs only
  }, [applySession]);

  /** True while visibility reads in `ended` wait: the dialog's sign-in, second step or sign-out, or its own read. */
  function readsWait() {
    return dialogInFlight.current || endedReading.current;
  }

  /** Runs a visibility read that waited, once nothing holds it, in a later task. */
  function runDeferredCheck() {
    if (!deferredCheck.current || readsWait()) return;
    setTimeout(() => {
      if (!deferredCheck.current || readsWait()) return;
      deferredCheck.current = false;
      if (sessionNow.current?.kind === "ended") visibleCheck.current?.();
    }, 0);
  }

  // The dialog's sign-in, second step or sign-out (or a sign-out the sign-in page runs as the person
  // leaves a second step) started or stopped being in flight. A visibility read that came meanwhile
  // runs once it has settled, unless the sign-in succeeded and `signedInAgain`'s read covers it (it
  // starts in the same task as the settling, before this timer).
  const dialogBusy = useCallback((busy) => {
    dialogInFlight.current = busy;
    if (!busy) runDeferredCheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and a function that reads refs only
  }, []);

  // The full sign-in page's sign-in, and its "Sign-in cannot be checked" page's Try again: the
  // session is read and applied, unless something newer was applied while it ran (a visibility read
  // started after it that answered first). A newer read that failed, or is still running, does not
  // hold it back: one that failed applies nothing, which would leave a person who has just signed in
  // on the sign-in page, and one still running applies after it (spec 7a1, settling spec 5's
  // deferred row 10).
  const signedInFromPage = useCallback(async () => {
    sessionChanging();
    const appliedBefore = sessionApplied.current;
    const next = await readSession();
    if (!live.current || sessionApplied.current !== appliedBefore) return;
    applySession(next);
  }, [applySession, sessionChanging]);

  // A deliberate sign-out the server confirmed (the account menu's, or the dialog's): the full
  // sign-in page.
  const signedOut = useCallback(() => {
    sessionChanging();
    applySession({ kind: "signedOut", installationName: installationName.current });
  }, [applySession, sessionChanging]);

  // Leaving `ended` (or entering it) starts the dialog afresh.
  const endedNow = session?.kind === "ended";
  useEffect(() => {
    dialogInFlight.current = false;
    deferredCheck.current = false;
    setEndedCheckFailed(false);
  }, [endedNow]);

  const applySetupState = useCallback(async (state) => {
    if (!live.current) return;
    if (state === "open" && !isSetupPath(location.pathname)) history.replaceState(null, "", SETUP_PATH);
    setSetup((current) => ({ state, attempt: (current?.attempt ?? 0) + 1 }));
    if (state === "closed" && !isSetupPath(location.pathname)) applySession(await readSession());
  }, [applySession]);

  useEffect(() => {
    readSetupState().then(applySetupState);
  }, [applySetupState]);

  // D-16: when the tab becomes visible again, read the session again. Signed out shows the sign-in
  // page; another account reloads the app as that account; signed in from another tab opens the
  // app. A read that fails leaves the page as it is. At /invite and /invite/ another account is
  // applied without a reload, which would lose the secret (already gone from the address) and what
  // was typed; the page's "You are signed in as" notice follows it (pull request 12, round 1).
  //
  // Story 1.6, spec 7a1 (E3; D-10): signed in, a read that finds the session signed out after the
  // person did something in the app moves the page to `ended`: the app stays mounted under the
  // session-ended dialog (never at /invite, story 1.4's D-4). In `ended`, the read waits while the
  // dialog's sign-in or second step is in flight and runs once it settles; the same account signed
  // in again (in another tab) closes the dialog, another account reloads, and signed out or a read
  // that cannot be checked changes nothing.
  const signedState = session?.kind;
  useEffect(() => {
    if (signedState !== "signedIn" && signedState !== "signedOut" && signedState !== "ended") return undefined;
    let current = true;
    // Each check gets a generation; a read that an older check started and that finishes after a
    // newer one began, after the sign-in page confirmed a sign-out (`sessionEnded`), or after a change
    // of session began or was applied (`sessionChanging`), is ignored,
    // so an out-of-date answer never replaces a newer one.
    async function visible() {
      if (document.visibilityState !== "visible") return;
      if (sessionNow.current?.kind === "ended" && readsWait()) {
        deferredCheck.current = true;
        return;
      }
      const mine = ++sessionCheck.current;
      const next = await readSession();
      if (!current || mine !== sessionCheck.current || (next.kind !== "signedIn" && next.kind !== "signedOut")) return;
      const previous = sessionNow.current;
      if (previous?.kind === "ended") {
        if (next.kind !== "signedIn") return;
        if (next.accountId !== previous.accountId) { location.reload(); return; }
        applySession(next);
        return;
      }
      // Accounts are told apart by their identifier, never their name (story 1.4, CAP-9).
      if (previous?.kind === "signedIn" && next.kind === "signedIn" && previous.accountId !== next.accountId
        && !isInvitePath(location.pathname)) {
        location.reload();
        return;
      }
      const ended = endedFrom(previous, next);
      if (ended) {
        applySession(ended);
        return;
      }
      if (previous?.kind === next.kind && previous?.accountId === next.accountId && previous?.name === next.name && previous?.role === next.role) return;
      applySession(next);
    }
    visibleCheck.current = visible;
    document.addEventListener("visibilitychange", visible);
    return () => {
      current = false;
      if (visibleCheck.current === visible) visibleCheck.current = null;
      document.removeEventListener("visibilitychange", visible);
    };
  }, [signedState, applySession]);

  if (setup === null) return null;
  if (setup.state === "open" || setup.state === "unknown" || (setup.state === "closed" && isSetupPath(location.pathname))) {
    return (
      <Lazy page="set-up">
        <SetupPage key={setup.attempt} initialState={setup.state} onStateRead={setup.state === "unknown" ? applySetupState : undefined}/>
      </Lazy>
    );
  }
  if (setup.state === "none") return <Signed session={{ kind: "none" }}/>;
  // The invitation page shows whatever the session, without waiting for its read; it renders
  // whatever the read answers, `unknown` included (story 1.4, D-4; review finding 3).
  if (isInvitePath(location.pathname)) {
    return <Lazy page="invitation"><InvitationPage secret={invitationSecret()} session={session}/></Lazy>;
  }
  if (session === null) return null;
  return (
    <Signed
      session={session}
      // The sign-in reply carries only the name, so the session is read once to learn the account's
      // identifier and role (story 1.4, CAP-9; review finding 29). Signed out shows the sign-in
      // page again; a read that cannot be checked shows "Sign-in cannot be checked". Each of these
      // retires the visibility reads already started (story 1.6, spec 5), and takes its own
      // generation, so a newer read started meanwhile is not overwritten by it (spec 7a1, settling
      // spec 5's deferred row 10).
      onSignedIn={signedInFromPage}
      onSignedOut={signedOut}
      onSessionEnded={sessionEnded}
      onSessionChanging={sessionChanging}
      onAccountChanged={accountChanged}
      onSessionLost={sessionLost}
      onRetry={signedInFromPage}
      ended={{
        checkFailed: endedCheckFailed,
        onRecheck: signedInAgain,
        onSignedIn: signedInAgain,
        // No path in the dialog reloads: a sign-out it confirms only retires the reads in flight
        // (D-10, D-13; E10 in `ended`).
        onSessionEnded: sessionChanging,
        onSessionChanging: sessionChanging,
        onSignedOut: signedOut,
        onInFlight: dialogBusy,
        // The dialog closes because the session is signed in again (as the same account).
        closingSignedIn: () => sessionNow.current?.kind === "signedIn",
      }}
    />
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Start />
  </React.StrictMode>,
);
