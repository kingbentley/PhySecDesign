// First, before any other module runs or anything is read: at /invite the invitation's secret is
// taken from the address into memory and the address loses its fragment (story 1.4, D-1, D-8;
// review finding 3). ES modules run in import order, so this import must stay the first.
import { invitationSecret, isInvitePath } from "./admin/invitationAddress.js";
import React, { Suspense, lazy, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.jsx";
import { RevisionReviewPage } from "./RevisionReview.jsx";
import { readReviewLink } from "./reviewClient.js";
import { SETUP_PATH, isSetupPath, readSession, readSetupState } from "./admin/setupState.js";
import "./styles.css";

// The set-up page (S-25), the sign-in page (S-26) and the invitation page (S-27) load only when
// they are needed.
const SetupPage = lazy(() => import("./admin/SetupPage.jsx"));
const SignInPage = lazy(() => import("./admin/SignInPage.jsx"));
const SignInUnknown = lazy(() => import("./admin/SignInPage.jsx").then((module) => ({ default: module.SignInUnknown })));
const InvitationPage = lazy(() => import("./admin/InvitationPage.jsx"));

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
function Signed({ session, onSignedIn, onSignedOut, onSessionEnded, onSessionChanging, onAccountChanged, onRetry }) {
  const hash = useSyncExternalStore(observeHash, currentHash);
  if (session.kind === "signedIn" || session.kind === "none") {
    const access = readReviewLink(hash);
    if (access) return <RevisionReviewPage key={hash} access={access}/>;
    // Keyed on the account's identifier, not its name: two accounts may share a name (CAP-9). So a
    // name saved on My account is applied with the same key and <App> is not remounted (story 1.6).
    const account = session.kind === "signedIn" ? { name: session.name, role: session.role } : null;
    return (
      <App
        key={session.kind === "signedIn" ? `account:${session.accountId}` : "none"} account={account}
        onSignedOut={onSignedOut} onAccountChanged={onAccountChanged} onSessionChanging={onSessionChanging}
      />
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

  const applySession = useCallback((next) => {
    if (!live.current) return;
    if (next.installationName !== undefined) installationName.current = next.installationName;
    sessionNow.current = next;
    setSession(next);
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
    if (previous?.kind === "signedIn" && next.kind === "signedIn" && previous.accountId !== next.accountId && !isInvitePath(location.pathname)) {
      location.reload();
      return;
    }
    applySession(next);
  }, [applySession]);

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
  const signedState = session?.kind;
  useEffect(() => {
    if (signedState !== "signedIn" && signedState !== "signedOut") return undefined;
    let current = true;
    // Each check gets a generation; a read that an older check started and that finishes after a
    // newer one began, after the sign-in page confirmed a sign-out (`sessionEnded`), or after a change
    // of session began or was applied (`sessionChanging`), is ignored,
    // so an out-of-date answer never replaces a newer one.
    async function visible() {
      if (document.visibilityState !== "visible") return;
      const mine = ++sessionCheck.current;
      const next = await readSession();
      if (!current || mine !== sessionCheck.current || (next.kind !== "signedIn" && next.kind !== "signedOut")) return;
      const previous = sessionNow.current;
      // Accounts are told apart by their identifier, never their name (story 1.4, CAP-9).
      if (previous?.kind === "signedIn" && next.kind === "signedIn" && previous.accountId !== next.accountId
        && !isInvitePath(location.pathname)) {
        location.reload();
        return;
      }
      if (previous?.kind === next.kind && previous?.accountId === next.accountId && previous?.name === next.name && previous?.role === next.role) return;
      applySession(next);
    }
    document.addEventListener("visibilitychange", visible);
    return () => {
      current = false;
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
      // retires the visibility reads already started (story 1.6, spec 5).
      onSignedIn={async () => { sessionChanging(); applySession(await readSession()); }}
      onSignedOut={() => { sessionChanging(); applySession({ kind: "signedOut", installationName: installationName.current }); }}
      onSessionEnded={sessionEnded}
      onSessionChanging={sessionChanging}
      onAccountChanged={accountChanged}
      onRetry={async () => { sessionChanging(); applySession(await readSession()); }}
    />
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Start />
  </React.StrictMode>,
);
