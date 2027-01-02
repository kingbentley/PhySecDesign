// First, before any other module runs or anything is read: at /invite the invitation's secret, and
// at /reset a reset link's (story 1.11, D-7), is taken from the address into memory and the address
// loses its fragment and query (story 1.4, D-1, D-8; review finding 3). ES modules run in import
// order, so this import must stay the first.
import { invitationSecret, isInvitePath, isLinkPath, isRecoverPath, isResetPath, resetSecret } from "./admin/invitationAddress.js";
// The theme tokens (story 1.20, K25): first among the stylesheets; every page's styles use them.
import "./theme/tokens.css";
// The shared ui- classes (story 1.21, K26): right after the tokens, before every screen's styles.
import "./theme/components.css";
import React, { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.jsx";
import { Opening } from "./Opening.jsx";
import { SIGNED_IN_AGAIN_EVENT } from "./AccountMenu.jsx";
import { RevisionReviewPage } from "./RevisionReview.jsx";
import { readReviewLink } from "./reviewClient.js";
import { confirmedRead } from "./sessionRead.js";
import { SETUP_PATH, forgetSessionRead, isSetupPath, joinSessionRead, readSession, readSetupState, sessionReadUnderWay } from "./admin/setupState.js";
import { ModalDialog } from "./ui/ModalDialog.jsx";
import { createUsePing, firstShowPingDue } from "./sessionUse.js";
import { needsConfirmingRead, postSessionChange, subscribeSessionChanges } from "./sessionChannel.js";
import { createConfirmHold } from "./confirmHold.js";
import { createHeldWork, holdsWork } from "./sync/unsavedWork.js";
import { keptCount, purgeKept, removeKept, writeKept } from "./account/keptEdits.js";
import { createKeptWatch } from "./account/keptOffer.js";
import { createSessionFor } from "./account/sessionFor.js";
import { KeptOffers } from "./account/keptContext.js";
import { SIGN_OUT_ANSWERED_EVENT, SIGN_OUT_SENT_EVENT, createPageAccount } from "./account/pageAccount.js";
import { noteNoAnswer, onBack, watchUnanswered } from "./sync/connection.js";
import { createWait, waitAfter } from "./sync/waits.js";
import { AccessListHost } from "./sync/accessListHost.js";
import { chunkAddress, loadPage } from "./pageCode.js";
import {
  pageStorage,
  parseEntry,
  pendingExpired,
  pendingKey,
  purgePending,
  readPendingName,
  removePending,
  removePendingIfEquals,
  removedEntryHolds,
  writePendingName,
} from "./account/pendingInput.js";
import { tabStorage, takeSignInHandover, writeSignInHandover } from "./signInHandover.js";
import { REFUSALS } from "../shared/refusal.ts";
import { currentPath, isLandingPath, isProjectPath, observeAddress } from "./projects/projectAddress.js";
import { isAdministrationPath } from "./admin/administrationAddress.js";
import { claimProjectData } from "./projectStorage.js";
import { TWO_STEP_SETTLED_EVENT, TWO_STEP_SETUP_REQUIRED_EVENT } from "./twoStepRequired.js";
import "./styles.css";
// The session-ended dialog's own styles, here so its opaque backdrop is drawn even when the sign-in
// form's code could not be loaded (story 1.6, spec 7a1).
import "./admin/signin.css";
import "./admin/resetNotice.css";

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
  return chunkAddress(importSignInPage, "SignInPage");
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
// The reset page (story 1.11, spec 4; D-7), beside the invitation page.
const ResetPasswordPage = lazy(() => import("./admin/ResetPasswordPage.jsx"));
// The recovery page (story 1.13, spec 4; D-9), beside the reset page, with the pages' one retry.
const importRecoverPage = () => import("./admin/RecoverPage.jsx");
const RecoverPage = lazy(() => loadPage(importRecoverPage, "RecoverPage"));
// The projects list (story 1.7, spec 3) loads when a signed-in address other than a project's shows it,
// and the project page (spec 4) at a project's address. A load that fails is tried once more
// (orchestrator ruling of 2026-11-30, Claude, accepted on Kevin's instruction, which gives the project
// page the same retry), as the sign-in page's is (`loadSignIn`); a second failure shows the page's
// load failure.
const importProjectsPage = () => import("./projects/ProjectsPage.jsx");
const ProjectsPage = lazy(() => loadPage(importProjectsPage, "ProjectsPage"));
const importProjectPage = () => import("./projects/ProjectPage.jsx");
const ProjectPage = lazy(() => loadPage(importProjectPage, "ProjectPage"));
// Administration (story 1.10, spec 4) loads at an address under /administration, with the same retry.
const importAdministrationPage = () => import("./admin/AdministrationPage.jsx");
const AdministrationPage = lazy(() => loadPage(importAdministrationPage, "AdministrationPage"));
// Story 1.11, spec 7 (D-14, D-17): the set-up-only dialog and the two-step offer after a sign-in load
// only when one is due, so the prototype's bundle does not carry the set-up's code.
// A failed load is tried once more, as the pages' are (`retryPage`).
const importTwoStepDialogs = () => import("./account/TwoStepRequiredDialog.jsx");
const loadTwoStepDialogs = () => loadPage(importTwoStepDialogs, "TwoStepRequiredDialog");
const TwoStepRequiredDialog = lazy(loadTwoStepDialogs);
const TwoStepOfferDialog = lazy(() => loadTwoStepDialogs().then((module) => ({ default: module.TwoStepOfferDialog })));

const SESSION_ENDED_HEADING = "Your session has ended";
const SESSION_ENDED_TEXT = "Sign in again to carry on. What you were doing is kept on this page.";
// For a deactivated account, which cannot (version 6 story 2.3, E03-REQ-18).
const DEACTIVATED_TEXT = "Your account has been deactivated, so you cannot sign in again.";
// In the place of that line, where another account is signed in and this browser keeps none of the page's edits (version 6
// story 2.3, E03-REQ-23): it says that there are edits, and nothing of them.
const EDITS_NOT_KEPT = "This page still holds edits of the account that was signed in here before. They are not kept in this browser.";
const DISCARD_EDITS = "Discard them and go on";
const SIGN_IN_FORM_NOT_LOADED = "The sign-in form could not be loaded. Check the connection and try again.";
// Shown by a form whose request was refused as not signed in while this browser is still signed in
// as the same account (story 1.6, E1, finding 16).
const SESSION_RENEWED = "That did not go through because your session was renewed meanwhile. Try again.";
// What `readAfterRefusal` answers when its session read could not be checked: `sessionLost` puts the
// refusal's own message in its place for each caller (story 1.9's D-10, review finding E14).
const SESSION_UNCHECKED = Symbol("session unchecked");
// A refused request's session read retired by a newer change of session is read again, this often
// at most, before it is taken as one that cannot be checked.
const SESSION_LOST_READS = 3;
// What started a session read (story 1.6, spec 7b): a visibility change, or another tab's message.
// Reads coalesced into one take the strongest: a `signed-out` message's read shows the full sign-in
// page when the session is gone (E5); a `session-changed` message's read acts as a visibility read
// but posts nothing when it moves the page into `ended` (E4); a visibility read posts that move (E3).
const SOURCE_STRENGTH = { visibility: 0, "session-changed": 1, "signed-out": 2 };
function strongerSource(a, b) {
  if (!a) return b ?? null;
  if (!b) return a;
  return SOURCE_STRENGTH[b] > SOURCE_STRENGTH[a] ? b : a;
}

/**
 * The session-ended dialog (story 1.6, spec 7a1; D-10, finding 18): drawn on the document's body
 * over the mounted app, behind an opaque backdrop. The shell (`src/ui/ModalDialog.jsx`) holds the
 * dialog stack layer (`modalLayer.js`), the native modal, its reopening if the browser closes it,
 * and the keys: everything else under the body is inert and hidden from assistive technology while
 * it is open, Tab and Shift+Tab stay inside, Escape does nothing, and no key pressed in it reaches
 * the app's own handlers. This component keeps the sign-in module loading and retry, the body it
 * shows (`SignInPage` with `variant="dialog"`; `SignInUnknown`'s text and Try again when the read
 * after its sign-in could not be checked; a line and Try again when the sign-in form's code could
 * not be loaded), `resumeOnClose` (My account beneath reads again only after a same-account
 * sign-in) and putting focus back on the element that had it before the dialog opened, when it
 * closes.
 */
function SessionEndedDialog({ listRef, isDeactivated = false, onMaybeSignedIn, unkept = 0, onDiscard, notice = null, installationName, passwordResetByEmail, checkFailed, onRecheck, onSignedIn, onSessionEnded, onSessionChanging, onSignedOut, onInFlight, closingSignedIn, pendingSignOut }) {
  const heading = useRef(null);
  const [module, setModule] = useState(signInModule);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const live = useRef(true);

  // The sign-in module loading below is the page's; the dialog's layer, opening, reopening and keys
  // are the shell's (src/ui/ModalDialog.jsx). `live` tells the loads whether the dialog is still open.
  useLayoutEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  useEffect(() => {
    if (module) return;
    loadSignIn().then((loaded) => { if (live.current) setModule(loaded); }, () => { if (live.current) setLoadFailed(true); });
  }, [module]);

  // Covered for want of keeping (E03-REQ-23): the line is new, and the form that may have been typed in starts again.
  useEffect(() => {
    if (unkept) heading.current?.focus();
  }, [unkept]);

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
        key={unkept} hasNoSignOut={unkept > 0} variant="dialog" installationName={installationName} passwordResetByEmail={passwordResetByEmail} onSignedIn={onSignedIn} onSessionEnded={onSessionEnded}
        onSessionChanging={onSessionChanging} onSignedOut={onSignedOut} onInFlight={onInFlight} pendingSignOut={pendingSignOut} onMaybeSignedIn={onMaybeSignedIn}
      />
    );
  } else if (loadFailed) {
    body = (
      <div className="signin-dialog-body">
        <p className="signin-lead" role="alert">{SIGN_IN_FORM_NOT_LOADED}</p>
        <button type="button" className="ui-button ui-button-primary ui-button-busy-fill signin-button" onClick={retryLoad} aria-disabled={loading ? true : undefined}>Try again</button>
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
  // On closing, My account beneath reads its data again only after a same-account sign-in (D-10:
  // `resumeOnClose`), and focus goes back where it was when the dialog opened, if that element is
  // still there (`onClosed`); both are the page's to say, the shell only calls them.
  return (
    <ModalDialog
      className="signin-dialog-backdrop" cardClassName="signin-dialog" testId="session-ended" labelledBy="session-ended-heading"
      headingRef={heading} resumeOnClose={closingSignedIn}
      onClosed={({ previous }) => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); }}
    >
      <h2 id="session-ended-heading" ref={heading} tabIndex={-1} className="ui-focus-target">{SESSION_ENDED_HEADING}</h2>
      <p className="signin-lead" aria-live="polite">{unkept ? EDITS_NOT_KEPT : isDeactivated ? DEACTIVATED_TEXT : SESSION_ENDED_TEXT}</p>
      {/* Not on a covered page: it is of the first account, and another may be reading (INV-1). */}
      {notice && !unkept && <p className="ui-notice signin-status">{notice}</p>}
      {/* The workspace's own place in the dialog: the unsaved edits of a deactivated person (version 6 story 2.3). */}
      <div ref={listRef} className="access-list-host"/>
      {body}
      {unkept > 0 && <button type="button" className="ui-button ui-button-danger signin-discard" onClick={onDiscard}>{DISCARD_EDITS}</button>}
    </ModalDialog>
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
  return <PageLoadBoundary page={page}><Suspense fallback={<Opening/>}>{children}</Suspense></PageLoadBoundary>;
}

// Story 1.11, spec 7: a dialog drawn over the page whose code could not be loaded shows nothing, and
// the page stays as it is (each refused request still says why on its own line). No text is invented
// for it; a reload loads it again. `onFailed`, if given, is told once: the offer is then dropped, so
// the reset notice is not held back by an offer that cannot be drawn; the set-up dialog's failure is
// recorded, so no page holds its reads for a dialog that will not come (SCRUM-328).
class QuietBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailed?.();
  }
  render() {
    return this.state.failed ? null : <Suspense fallback={null}>{this.props.children}</Suspense>;
  }
}

/**
 * Whether two signed-in session reads differ in what the page shows: the name, the role, or (story
 * 1.11, spec 7) whether the account must set up two-step verification first.
 */
function sessionShownDiffers(previous, next) {
  return previous?.name !== next?.name || previous?.role !== next?.role
    || (previous?.twoStepSetupRequired === true) !== (next?.twoStepSetupRequired === true)
    || previous?.passwordResetByEmail !== next?.passwordResetByEmail;
}

// What leaving the page would lose, as the workspace last said (version 6 story 2.3; sync/unsavedWork.js).
const heldWork = createHeldWork(window);

const currentHash = () => location.hash;
// A reviewer link opened by its hash would replace the page with no warning from the browser (E03-REQ-01). While the page
// holds work, its own address is put back and the link is loaded by script at another path, so the browser asks, and a
// person who stays has the page as it was.
function observeHash(callback) {
  function changed(event) {
    if (heldWork.holds() && location.hash.startsWith("#review=")) {
      const link = location.hash;
      history.replaceState(history.state, "", event.oldURL);
      location.assign(`/${link}`);
      return;
    }
    callback();
  }
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
}

/**
 * A signed-in session marked as a landing (story 1.7, D-5): the projects list's first read then
 * decides where the page goes. Any other session as it is.
 */
function withLanding(session, landing) {
  return landing && session.kind === "signedIn" ? { ...session, landing: true } : session;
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
//
// Story 1.6, spec 7b: `onDeliberateOpening` (the use ping on My account and the invite panel) and
// `onSessionRotated` (this tab's own token rotation, told to the other tabs) go to the app.
//
// Story 1.6, spec 8 (D-14): `pending` holds the pending input's parts for the app: `input` (My
// account's unsaved name, held here), `offer` (the notice, or null), `myAccountRequest` (Review
// opens My account) and `signOut` (the warning's check and the removal before a sign-out).
//
// Story 1.7, spec 3 (D-5, D-6): signed in (or in `ended`), the page is chosen by the address, after a
// reviewer link: a project's address (anything under /projects/) shows the project page, and every
// other address the projects list, with the same props, which replaces the address with /projects
// (or, on a landing with exactly one project, with that project's, and the project page shows). Where
// there is no server (`none`) the prototype shows at every address, as before.
//
// Story 1.7, spec 4 (D-4, D-8): the project page mounts the prototype only once the project's record
// is read and the browser's project data is claimed for the account the session shows now. `claim` is
// the last claim `Start` ran, `{ accountId, status }`; a claim for another account counts as pending.
//
// Story 1.10, spec 4 (D-1): signed in (or in `ended`), any address under /administration shows the
// Administration page, keyed by the address, so a move to another Administration address (a
// replacement of an odd one included) mounts it afresh and it decides again whether it was opened by
// an administrator (D-17). Signed out, such an address shows the sign-in page, then this page.
//
// Story 1.11 (whole-story review, finding 1): `confined` is whether the session must set up two-step
// verification first, or the set-up-only dialog still shows its recovery codes. That dialog is drawn
// over the page, except while the offer's own set-up is held (story 1.16, D-15), when the offer stays
// and the dialog is not drawn. Each page reads again when it goes from true to false, as when `ended`
// does, since its reads were refused `two_step_setup_required` while it was true.
function Signed({ keptOffers, onKeeper, session, claim, onRetryClaim, onLandingUsed, onSignedIn, onSignedOut, onSessionEnded, onSessionChanging, onAccountChanged, onSessionLost, onWork, onRetry, onDeliberateOpening, onSessionRotated, runSetupConfirm, ended, pending, confined = false, isSetupDue, setupUndrawn }) {
  const hash = useSyncExternalStore(observeHash, currentHash);
  const path = useSyncExternalStore(observeAddress, currentPath);
  const [accessListHost, setAccessListHost] = useState(null);
  const [isDeactivated, setDeactivated] = useState(false);
  if (session.kind === "signedIn" || session.kind === "ended" || session.kind === "none") {
    const access = readReviewLink(hash);
    const withAccount = session.kind !== "none";
    // Keyed on the account's identifier, not its name: two accounts may share a name (CAP-9). So a
    // name saved on My account is applied with the same key and <App> is not remounted (story 1.6).
    // The identifier goes to My account too, which shows only this account (pull request 14, review round 1).
    const account = withAccount ? { name: session.name, role: session.role, accountId: session.accountId } : null;
    const menu = {
      onSignedOut, onAccountChanged, onSessionChanging, onSessionLost, onDeliberateOpening, onSessionRotated, runSetupConfirm,
      pendingInput: pending?.input, myAccountRequest: pending?.myAccountRequest ?? 0, pendingSignOut: pending?.signOut,
    };
    let page;
    if (access) page = <RevisionReviewPage key={hash} access={access}/>;
    else if (withAccount && isProjectPath(path)) {
      // Keyed by the address too: a project page replaced by its canonical address starts afresh.
      page = (
        <Lazy page="project">
          <ProjectPage
            key={`account:${session.accountId}:${path}`} path={path} account={account}
            claim={claim?.accountId === session.accountId ? claim.status : "pending"} onRetryClaim={() => onRetryClaim(session.accountId)}
            ended={session.kind === "ended"} confined={confined}
            pendingInput={pending?.input} pendingOffer={pending?.offer ?? null} myAccountRequest={pending?.myAccountRequest ?? 0}
            pendingSignOut={pending?.signOut}
            onSignedOut={onSignedOut} onAccountChanged={onAccountChanged} onSessionChanging={onSessionChanging} onSessionLost={onSessionLost}
            onDeliberateOpening={onDeliberateOpening} onSessionRotated={onSessionRotated} runSetupConfirm={runSetupConfirm} onWork={onWork} onKeeper={onKeeper}
          />
        </Lazy>
      );
    } else if (withAccount && isAdministrationPath(path)) {
      page = (
        <Lazy page="administration">
          <AdministrationPage
            key={`account:${session.accountId}:${path}`} path={path} account={account} ended={session.kind === "ended"} confined={confined}
            isSetupDue={isSetupDue} setupUndrawn={setupUndrawn}
            pendingOffer={pending?.offer ?? null} {...menu}
          />
        </Lazy>
      );
    } else if (withAccount) {
      page = (
        <Lazy page="projects">
          <ProjectsPage
            key={`account:${session.accountId}`} account={account} landing={session.landing === true} onLandingUsed={onLandingUsed}
            ended={session.kind === "ended"} confined={confined}
            pendingOffer={pending?.offer ?? null} {...menu}
          />
        </Lazy>
      );
    } else {
      // No server (`none`): no account, no claim, the prototype as before.
      page = <App key="none" account={null}/>;
    }
    return (
      <>
        <KeptOffers.Provider value={keptOffers}>
          <AccessListHost.Provider value={{ host: ended?.hasNoList ? null : accessListHost, isBarred: session.kind === "ended" && Boolean(ended?.hasNoList), isCovered: session.kind === "ended" && ended?.unkept > 0, sayDeactivated: setDeactivated }}>{page}</AccessListHost.Provider>
        </KeptOffers.Provider>
        {session.kind === "ended" && <SessionEndedDialog listRef={setAccessListHost} isDeactivated={isDeactivated} installationName={session.installationName} passwordResetByEmail={session.passwordResetByEmail} {...ended} pendingSignOut={pending?.signOut}/>}
      </>
    );
  }
  const access = wellFormedReviewLink(hash);
  if (access) return <RevisionReviewPage key={hash} access={access}/>;
  if (session.kind === "unknown") return <Lazy page="sign-in"><SignInUnknown onRetry={onRetry}/></Lazy>;
  return <Lazy page="sign-in"><SignInPage installationName={session.installationName} passwordResetByEmail={session.passwordResetByEmail} onSignedIn={onSignedIn} onSessionEnded={onSessionEnded} onSessionChanging={onSessionChanging}/></Lazy>;
}

/** The notice's date: day, month name and year, `en-GB`, in the viewer's time zone (wording.md). */
function noticeDate(at) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(at));
}

/**
 * The notice after the first sign-in after an administrator's reset (story 1.11, spec 4; D-6,
 * criterion 6): who reset the password and when, with Dismiss. A status region that is always there,
 * mounted empty and filled after (a handed-over notice is held already), so the text is announced when it
 * arrives, and that takes no focus. `notice` is `{ by, at }` or null.
 * Dismiss moves focus to the account menu's button, which stays, as the pending-input notice does.
 * `line`, when given, is shown in its place, the notice waiting behind it: two-step verification that may be on
 * (story 12.1, `setupNotice`).
 */
function ResetNotice({ notice, line, onDismiss }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  function dismiss() {
    onDismiss();
    document.querySelector(".account-trigger")?.focus();
  }
  return (
    <div role="status" className="reset-notice-region">
      {mounted && (line || notice) && (
        <div className="reset-notice" data-testid={line ? "may-be-on-notice" : "reset-notice"}>
          <p className="reset-notice-text">
            {line ?? `Your password was reset by ${notice.by} on ${noticeDate(notice.at)}. If you did not ask for this, tell an administrator.`}
          </p>
          <button type="button" className="ui-button ui-button-secondary ui-button-compact reset-notice-dismiss" onClick={dismiss}>Dismiss</button>
        </div>
      )}
    </div>
  );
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
  // Story 1.11, spec 4 (D-6): the password-reset notice the last sign-in's reply carried, `{ by, at }`
  // or null. In memory only, so a reload or a move that loads a new document shows none (a person
  // opened in Administration's page, SCRUM-308, keeps it), but for the reload into the account that
  // signed in (`reloadAs`, SCRUM-321); Dismiss and leaving signed in (`applySession`) drop it, and
  // every sign-in here replaces it.
  // Shown only while signed in, and (spec 7, D-6) only once neither the two-step offer nor the
  // set-up-only dialog is due: it waits in memory meanwhile and shows on the page reached after.
  const [resetNotice, setResetNotice] = useState(handedOver?.passwordReset ?? null);
  // Story 1.11, spec 7 (D-14): the two-step offer the last sign-in's reply carried. null (none),
  // 'wanted' (offered, the session read not yet applied), 'reading' (the two-step state being read),
  // or `{ email }` (shown). Kept as the notice is; dropped when the session leaves signed in,
  // and never shown while the session must set up two-step verification first (the dialog instead),
  // except while the offer's own set-up is held (story 1.16, D-15): the offer stays then, and the
  // dialog is not drawn.
  const [twoStepOffer, setTwoStepOffer] = useState(handedOver?.offerTwoStep ? "wanted" : null);
  const twoStepOfferRead = useRef(0);
  // Whom the notice and the offer belong to, and what a reload hands over (SCRUM-321):
  // `{ accountId, passwordReset?, offerTwoStep }` or null, `accountId` from the sign-in's reply. A
  // session of any other account drops them. The account is in state too: a sign-in can answer after the page
  // already shows another account, so both are drawn, and the offer's state read, only for their own.
  const signInInfo = useRef(handedOver);
  const [infoAccount, setInfoAccount] = useState(handedOver?.accountId ?? null);
  // Story 1.11 (pull request 23, review round 1): the set-up-only dialog's own set-up holds its
  // recovery codes (the account's identifier, from the code's sending until "I have saved my codes"),
  // or null. Held, the dialog stays over the page while a session read says set-up is no longer
  // required, so the codes stay on screen.
  const [setupHeld, setSetupHeld] = useState(null);
  // Story 1.16, spec 4 (D-15; deferred row 1050): the offer's own set-up holds its recovery codes the
  // same way, apart from `setupHeld` (that one draws the set-up-only dialog, which would unmount the
  // offer): the account's identifier, from "Set up two-step verification" to the codes' closing
  // button, or null. Held, the set-up-only dialog is not drawn and the offer stays.
  const [offerSetupHeld, setOfferSetupHeld] = useState(null);
  // Story 12.1 (E01-REQ-13): the line of a set-up in one of the two-step dialogs that may have been done, as
  // `{ accountId, line, at }` (whose set-up, and the page's time when it was said), or null; shown to that account only. What
  // is read after it closes that dialog, or finds the session ended (its new cookie went with the reply), so the page
  // says it: in the session-ended dialog, then in the notice's place until Dismiss or until it no longer holds
  // (`TWO_STEP_SETTLED_EVENT`). Gone with the account.
  const [setupNotice, setSetupNotice] = useState(null);
  // Story 1.16, spec 4 (rulings 2 and 3 of 2026-12-16): the set-up's confirm in flight. One that
  // completes owed set-up gives the session a new cookie, so a session read that crossed it is never
  // applied (`crossed`), and the reads that follow a refusal wait for it (`readConfirmed`).
  const confirmHold = useRef(null);
  if (confirmHold.current === null) confirmHold.current = createConfirmHold();
  // The strongest source of a session read discarded because it crossed a confirm still in flight; it
  // runs once, after the confirm settles (`runSetupConfirm`).
  const discardedCheck = useRef(null);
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

  // Story 1.6, spec 8 (D-14; CA-20, CA-48): My account's unsaved name, held here, above My account,
  // so closing it (or storage that throws) loses nothing on the page: `{ accountId, value,
  // changedAt }` or null, mirrored to storage under its account's key on each change. Only for the
  // account the page shows (`signedIn` or `ended`); every other kind holds none. A tab never takes
  // another tab's typing into it: storage is read only to offer an entry when the app opens (the
  // notice, `offer`) and, through the `storage` event, to drop this value when its entry was removed.
  const [pending, setPending] = useState(null);
  const pendingNow = useRef(null);
  // Those who show what a sign-out would lose (`signOutPending`), told of the unsaved name once what changed it has run.
  const nameListeners = useRef(new Set());
  const holdPending = useCallback((next) => {
    pendingNow.current = next;
    if (live.current) setPending(next);
    queueMicrotask(() => { for (const listener of nameListeners.current) listener(); });
  }, []);
  // The notice offering an entry again: `{ accountId, value, changedAt }` or null.
  const [offer, setOffer] = useState(null);
  const offerNow = useRef(null);
  const holdOffer = useCallback((next) => {
    offerNow.current = next;
    if (live.current) setOffer(next);
  }, []);
  // Each Review asks the account menu to open My account.
  const [myAccountRequest, setMyAccountRequest] = useState(0);
  // Whether My account's Profile is mounted (it then shows this tab's value).
  const profileShown = useRef(false);
  const dropPending = useCallback(() => {
    holdPending(null);
    holdOffer(null);
  }, [holdPending, holdOffer]);

  /**
   * The app opened, or a sign-in completed, as `accountId` (whose saved name is `savedName`): an
   * entry of that account, its age checked again, is offered by the notice. When this tab holds a
   * value of its own for the account (a sign-in in place), the notice offers that value, never
   * another tab's, and none while My account shows it. An entry that only repeats the saved name is
   * nothing unsaved: it goes, and nothing is offered.
   */
  const offerPending = useCallback((accountId, savedName) => {
    const storage = pageStorage();
    const entry = readPendingName({ storage, accountId, now: Date.now() });
    const mine = pendingNow.current?.accountId === accountId ? pendingNow.current : null;
    if (!entry || (mine && profileShown.current)) {
      holdOffer(null);
      return;
    }
    if (!mine && entry.value === savedName) {
      removePendingIfEquals({ storage, accountId, value: entry.value });
      holdOffer(null);
      return;
    }
    const offered = mine ?? entry;
    holdOffer({ accountId, value: offered.value, changedAt: offered.changedAt, own: Boolean(mine) });
  }, [holdOffer]);

  // Version 6 story 2.3, story 6: what is kept in the browser, for the notices, the panel, the projects list and where the
  // front page goes (account/keptOffer.js). Whether an account is still the one signed in is asked of `sessionFor`
  // (account/sessionFor.js), which has the page do what it does where it is not.
  const sessionFor = useRef(null);
  const keptWatch = useRef(null);
  if (keptWatch.current === null) {
    keptWatch.current = createKeptWatch({
      storage: pageStorage(),
      confirm: async (accountId) => (await sessionFor.current.run(accountId)) === "own",
    });
  }

  // The purge (D-14, ruling for finding 19) whenever the page becomes visible, before the session
  // read the visibility change starts (this listener is added first); at the load it runs before
  // the page is drawn (below, beside `createRoot`). This tab's own value goes too once 7 days old.
  useEffect(() => {
    function shown() {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      // The purge reads the clock after each entry it reads (pull request 14, review round 1).
      purgePending({ storage: pageStorage(), now: () => Date.now() });
      // Version 6 story 2.3 (E03-REQ-28): and the edits kept for any account.
      purgeKept({ storage: pageStorage(), now: () => Date.now() });
      // What is offered of them is read again: some may have gone, here or by their age. An entry written meanwhile waits
      // for the session's reading that showing the page starts.
      keptWatch.current.changed();
      if (pendingNow.current && pendingExpired(pendingNow.current.changedAt, now)) holdPending(null);
      if (offerNow.current && pendingExpired(offerNow.current.changedAt, now)) holdOffer(null);
    }
    document.addEventListener("visibilitychange", shown);
    return () => document.removeEventListener("visibilitychange", shown);
  }, [holdPending, holdOffer]);

  // Another tab removed this account's entry (a deliberate sign-out or the purge): this tab's value
  // is dropped when the entry held it; a value of its own that another tab's later typing had
  // overwritten in storage is kept (it is dropped on the `signed-out` message, E5). This tab's value
  // never takes anything from the event. A notice offering the stored entry follows it: another
  // tab's newer typing replaces what it offers, and a removed entry takes it away.
  useEffect(() => {
    function changed(event) {
      // Kept edits written or removed by another tab (version 6 story 2.3, story 6), all of storage cleared among them. No
      // reading is started for one under the session-ended dialog: it would retire the dialog's own. What is still unseen
      // as the page comes back is asked about then (`applySession`).
      keptWatch.current.heard(event, sessionNow.current?.kind === "signedIn" ? sessionNow.current.accountId : null);
      if (typeof event.key !== "string") return;
      const offered = offerNow.current;
      if (offered && event.key === pendingKey(offered.accountId)) {
        const name = event.newValue === null ? null : parseEntry(event.newValue)?.name ?? null;
        if (!name) holdOffer(null);
        else if (!offered.own) holdOffer({ ...offered, value: name.value, changedAt: name.changedAt });
      }
      if (event.newValue !== null) return;
      const mine = pendingNow.current;
      // The removed entry must be this tab's draft itself, its `changedAt` too: the same text written
      // again after the removal is a newer draft (pull request 14, review round 1).
      if (mine && event.key === pendingKey(mine.accountId) && removedEntryHolds(event.oldValue, mine)) holdPending(null);
    }
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [holdPending, holdOffer]);

  // Story 1.7, spec 4 (D-4): the browser's project data claimed for the account the page shows, held
  // as `{ accountId, status }` (status 'pending', 'done', 'blocked' or 'failed'), or null before any
  // claim. A claim runs each time a session read answers signed in as an account other than the last
  // one claimed, or the same account when its last claim failed or the page left the signed-in state
  // since: at a signed-in load, after a sign-in on the full page (an in-place sign-in included), when
  // the page leaves the session-ended state signed in (the dialog's sign-in, or a read finding the
  // session signed in again; pull request 18, review round 1) and on the project page's Try again. A read that fails or answers signed out claims nothing and clears
  // nothing; so does a sign-out (it only forgets the last claim, `forgetClaim`). Claims run one after another, so an earlier account's claim can never complete after a
  // later one's: `claimProjectData` runs them in the order asked for. The Sites package (`none`)
  // never claims.
  const [claim, setClaim] = useState(null);
  const claimNow = useRef(null);
  const runClaim = useCallback((accountId) => {
    const mine = { accountId, status: "pending" };
    claimNow.current = mine;
    setClaim(mine);
    const settle = (status) => {
      if (!live.current || claimNow.current !== mine) return;
      const next = { accountId, status };
      claimNow.current = next;
      setClaim(next);
    };
    claimProjectData({ accountId }).then(() => settle("done"), (error) => settle(error?.reason === "blocked" ? "blocked" : "failed"));
  }, []);
  const forgetClaim = useCallback(() => {
    if (claimNow.current === null) return;
    claimNow.current = null;
    setClaim(null);
  }, []);
  // `again`: claim even when the last claim for this account is pending or done.
  const claimFor = useCallback((accountId, { again = false } = {}) => {
    const last = claimNow.current;
    if (!again && last?.accountId === accountId && (last.status === "pending" || last.status === "done")) return;
    runClaim(accountId);
  }, [runClaim]);

  // Counts the session states applied, so a read can tell whether a newer one was applied while it
  // ran (`signedInFromPage`).
  const sessionApplied = useRef(0);
  // Counts the conclusive answers (signed in or signed out) of the visibility and message reads,
  // applied or not: a newer read that found the session signed out on the sign-in page changes
  // nothing on screen, yet makes an older sign-in-page read stale (`signedInFromPage`; pull request
  // 14, review round 1). A read that cannot be checked, or is still running, does not count.
  const sessionObserved = useRef(0);
  // Story 1.6, spec 7a1 (ruling 3): whether the person has done something deliberate in the app
  // since it last opened (typed in a field, submitted a form, or pressed something, such as opening
  // a dialog). Until then a session found signed out shows the full sign-in page: there is nothing
  // to keep. Only what happens while the app is shown counts, not the sign-in page's own fields or
  // the session-ended dialog; it starts again each time the app opens from the sign-in page. The
  // workspace sets it too, when something on it is not saved or not finished (`workChanged`, below).
  const deliberate = useRef(false);
  // The set-up-only dialog's code could not be loaded, and whether that dialog is drawn (SCRUM-328).
  const setupUndrawnNow = useRef(false);
  const [setupUndrawn, setSetupUndrawn] = useState(false);
  const setupShownNow = useRef(false);
  // Version 6 story 2.3 (E03-REQ-20 to 24): what the page does when its session is another account's. Every way by which
  // it goes for one ends here (`reloadAs`), so the unsaved edits are kept in one place. `unkept` counts the times the page
  // was covered for want of keeping them, and is 0 while it is not.
  const [unkept, setUnkept] = useState(0);
  const unkeptTimes = useRef(0);
  const pageAccount = useRef(null);
  if (pageAccount.current === null) {
    pageAccount.current = createPageAccount({
      gather: () => heldWork.source()?.gather() ?? null,
      keep: (accountId, { projectId, edits }) => writeKept({ storage: pageStorage(), accountId, entry: { v: 1, projectId, keptAt: Date.now(), edits } }),
      // Under the session-ended dialog, which shows none of the page and offers the account's sign-in.
      cover: () => {
        const previous = sessionNow.current;
        if (previous?.kind === "signedIn") applySession(endedAs(previous, {}));
        // The queue says nothing more of what it holds, so the page holds work until it goes on or is discarded.
        heldWork.keepAll(true);
        coveredAfresh();
      },
      uncover: () => {
        heldWork.keepAll(false);
        setUnkept(0);
        heldWork.source()?.release();
      },
      forget: () => {
        heldWork.keepAll(false);
        setUnkept(0);
      },
      leave: (otherId, { isKept }) => leaveFor(otherId, isKept),
    });
  }
  /** The covered page's dialog starts again: its sign-in form empty, the focus on its heading. */
  function coveredAfresh() {
    setEndedCheckFailed(false);
    setUnkept(unkeptTimes.current += 1);
  }
  // The page's readings of its session (account/sessionFor.js): each is told to `pageAccount` with when it was sent, and
  // says what of the kept edits its account may see, which is what was there then (version 6 story 2.3, story 6). The head
  // of that module names the readings that others send, and what that means for them.
  const rereadNow = useRef(null);
  if (sessionFor.current === null) {
    sessionFor.current = createSessionFor({
      send: () => readSession(),
      underWay: sessionReadUnderWay,
      reread: () => rereadNow.current(),
      shows: (accountId) => sessionNow.current?.kind === "signedIn" && sessionNow.current.accountId === accountId,
      take: () => ({ account: pageAccount.current.mark(), vouch: keptWatch.current.mark() }),
      // One sent elsewhere and joined: it may undo no sign-out made since it was joined, and vouches for no entry.
      takeAtJoin: () => ({ account: pageAccount.current.mark() }),
      found: (next, marks) => {
        if (next.kind !== "signedIn") return;
        pageAccount.current.saw(next.accountId, marks.account);
        marks.vouch?.(next.accountId);
      },
    });
  }
  const readMarked = useCallback((read) => sessionFor.current.read(read), []);
  // Whether the list of a deactivated person's edits is to be withheld for what another tab said (INV-1).
  const isSessionInDoubt = useSyncExternalStore(sessionFor.current.subscribe, () => sessionFor.current.isInDoubt(sessionNow.current?.accountId));
  const applySession = useCallback((next) => {
    if (!live.current) return;
    // A covered page goes on once its own account is back.
    if (next.kind === "signedIn") pageAccount.current.shows(next.accountId);
    else if (next.kind === "signedOut" || next.kind === "unknown") pageAccount.current.left();
    if (next.installationName !== undefined) installationName.current = next.installationName;
    const before = sessionNow.current?.kind;
    if (next.kind === "signedIn" && before !== "signedIn" && before !== "ended") deliberate.current = false;
    // Story 1.11 (D-6): the reset notice belongs to the session it came with. Leaving signed in in
    // any way (a sign-out here or elsewhere, a session found ended) drops it, and so does any session
    // found signed out (pull request 23, review round 1), so a session picked up later from another
    // tab never shows it again; a sign-in here sets it afresh. Spec 7 (D-14): so is the two-step offer.
    // One held for another account than the page shows (a sign-in that answered late) is not this
    // session's, so it stays unless the session is found signed out (SCRUM-321).
    const ownLeft = before === "signedIn" && next.kind !== "signedIn" && signInInfo.current?.accountId === sessionNow.current.accountId;
    if (next.kind === "signedOut" || ownLeft) dropSignInInfo();
    else if (next.kind === "signedIn") keepSignInInfoFor(next.accountId);
    // The held recovery codes go with the signed-in page they were shown on.
    if (next.kind !== "signedIn") { setSetupHeld(null); setOfferSetupHeld(null); }
    if (next.kind !== "signedIn" || next.twoStepSetupRequired !== true) { setupUndrawnNow.current = false; setSetupUndrawn(false); }
    if (next.kind !== "signedIn" && next.kind !== "ended") setSetupNotice(null);
    // Spec 7b: a page loaded hidden that leaves the app before its first show has no page-open ping
    // left to send; a later visibility change must not send one.
    if (next.kind !== "signedIn" && next.kind !== "ended" && pageOpen.current) pageOpen.current.loadedHidden = false;
    sessionApplied.current += 1;
    if (before === "ended" && next.kind === "signedIn") {
      pageAccount.current.signedInAgain();
      window.dispatchEvent(new Event(SIGNED_IN_AGAIN_EVENT));
    }
    // Story 1.7, spec 4 (D-4): signed in, the project data is claimed before anything reads it; the
    // claim's pending state is set with the session, in the same render. Leaving `ended` signed in
    // claims again even as the same account: while the session-ended dialog was up, another tab may
    // have claimed the data for another account, and this page's writes would all be refused
    // (pull request 18, review round 1). Going into `ended` keeps the last claim and clears nothing,
    // so the page under the dialog stays as it is; the project page keeps its prototype mounted
    // while this claim runs.
    if (next.kind === "signedIn") claimFor(next.accountId, { again: before === "ended" });
    // Leaving the signed-in page (a sign-out, a session found signed out, or one that cannot be
    // checked) forgets the last claim without clearing anything, so the next sign-in claims again,
    // even as the same account: another tab may have claimed for another account meanwhile (review
    // round 1, B1). A claim still running settles unseen; the next one queues behind it.
    else if (next.kind === "signedOut" || next.kind === "unknown") forgetClaim();
    sessionNow.current = next;
    setSession(next);
    // Version 6 story 2.3: an entry written under the session-ended dialog after its reading was sent waits for another.
    if (before === "ended" && next.kind === "signedIn") keptWatch.current.recheck(next.accountId);
    // Spec 8: pending input belongs to the account the page shows; every other kind holds none. The
    // app opening as an account (a load, a sign-in, or the dialog closing) offers its entry.
    const shows = next.kind === "signedIn" || next.kind === "ended";
    if (!shows || pendingNow.current?.accountId !== next.accountId) holdPending(null);
    if (!shows || offerNow.current?.accountId !== next.accountId) holdOffer(null);
    if (next.kind === "signedIn" && before !== "signedIn") offerPending(next.accountId, next.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dropSignInInfo and keepSignInInfoFor read refs and set state only
  }, [claimFor, forgetClaim, holdPending, holdOffer, offerPending]);

  // The `ended` kind for the account `previous` showed, with what the read `next` says of the installation (nothing, when
  // it could not be checked: what `previous` had then).
  const endedAs = useCallback((previous, next) => ({
    kind: "ended", accountId: previous.accountId, name: previous.name, role: previous.role,
    installationName: next.installationName ?? previous.installationName ?? installationName.current,
    // Story 1.17, spec 8 (D-11): the signed-out read's boolean for "Forgot password" in the dialog.
    passwordResetByEmail: next.passwordResetByEmail ?? previous.passwordResetByEmail,
  }), []);

  // The `ended` kind for the account the page showed (spec 7a1), when a read finds the session
  // signed out after something was done in the app; null when the full sign-in page is due (nothing
  // done yet, or at /invite or /reset, story 1.4's D-4, story 1.11's D-7).
  const endedFrom = useCallback((previous, next) => {
    if (previous?.kind !== "signedIn" || next.kind !== "signedOut" || !deliberate.current || isLinkPath(location.pathname)) return null;
    return endedAs(previous, next);
  }, [endedAs]);

  // Story 1.6, spec 7b (ruling 1): the `session-changed` messages from other tabs, counted, and the
  // page's time when the last one came, for the confirming read.
  const changedMessages = useRef(0);
  const lastChangedAt = useRef(null);
  // The `signed-out` messages from other tabs, counted (`signedInAgain`; review round 1).
  const signedOutMessages = useRef(0);
  /** A sign-in here completed: its notice and offer, for the account its reply names (none, none kept). */
  function holdSignInInfo(info) {
    const held = typeof info?.accountId === "string"
      ? { accountId: info.accountId, passwordReset: info.passwordReset, offerTwoStep: info.offerTwoStep === true }
      : null;
    setResetNotice(held?.passwordReset ?? null);
    setTwoStepOffer(held?.offerTwoStep ? "wanted" : null);
    signInInfo.current = held;
    setInfoAccount(held?.accountId ?? null);
  }

  /** The notice and the offer go (pull request 23, review round 1). */
  function dropSignInInfo() {
    setResetNotice(null);
    setTwoStepOffer(null);
    signInInfo.current = null;
    setInfoAccount(null);
  }

  /** A session read answered signed in as `accountId`: another account's notice and offer are dropped. */
  function keepSignInInfoFor(accountId) {
    if (signInInfo.current && signInInfo.current.accountId !== accountId) dropSignInInfo();
  }

  /**
   * The session is now `accountId`'s, another than the page's: the page goes, its unsaved edits kept first, or stays
   * covered when they cannot be (account/pageAccount.js). Every way to another account's page is this one.
   */
  function reloadAs(accountId) {
    pageAccount.current.another(accountId);
  }

  /** The page reloads as `accountId`, taking that account's notice and offer with it. */
  function leaveFor(accountId, isKept) {
    // What was kept is this account's alone, so no more of it is shown while the next page comes: what this page has just
    // written, and what it offers of what was kept before (version 6 story 2.3, story 6).
    const shownId = sessionNow.current?.accountId;
    if (isKept || (shownId && keptWatch.current.all(shownId).length > 0)) document.documentElement.style.visibility = "hidden";
    const held = signInInfo.current;
    if (held?.accountId === accountId) writeSignInHandover({ storage: tabStorage(), ...held, now: Date.now() });
    // The browser must not ask here: a person who stayed would keep one account's page under another's session.
    heldWork.letGo();
    location.reload();
  }

  /** A session read under the generation rule (`confirmedRead`, sessionRead.js). `first` may join a read under way. */
  const readConfirmed = useCallback((first = readSession) => confirmedRead({
    first: () => readMarked(first), again: () => readMarked(readSession), hold: confirmHold.current, generation: sessionCheck,
    messages: () => ({ count: changedMessages.current, lastAt: lastChangedAt.current }),
    isLive: () => live.current, isSignedIn: () => sessionNow.current?.kind === "signedIn",
  }), []);

  // This tab's own first move into `ended` (a read it started itself, not one a message started):
  // the other tabs are told, so each runs one read (D-11).
  const enterEnded = useCallback((ended) => {
    applySession(ended);
    postSessionChange("session-changed");
  }, [applySession]);

  // A change of session is under way or has just been applied (a sign-in, a second step, the leaving of
  // one or a sign-out sent from the sign-in page, their replies, and the callbacks below): a visibility read
  // started before it is not applied (story 1.6, spec 5, ruling 1; review round 5's T14).
  const sessionChanging = useCallback(() => {
    sessionCheck.current += 1;
    forgetSessionRead();
  }, []);

  // The sign-in page ended a session a left sign-in had made (`endAbandonedSession`,
  // `endLeftSession`): a visibility read started before it may have found that session and must not
  // open the app with it; reads started afterwards apply as usual. If one already applied it and the
  // app is opening or open, the page reloads so it shows the truth (pull request 13, review round 5),
  // or, holding work, reads the session and stays (version 6 story 2.3).
  // This is the only reload after such an ending: after any other change of page (a reviewer link
  // arriving by a hash change, for example) nothing reloads (story 1.6, D-13).
  const sessionEnded = useCallback(() => {
    sessionChanging();
    if (sessionNow.current?.kind !== "signedIn") return;
    // Version 6 story 2.3 (E03-REQ-05): a page that holds work is not loaded again. What ended was the left sign-in's
    // session, which need not be this page's: the session is read, and one found ended opens the dialog.
    if (heldWork.holds()) checkSessionNow.current?.("session-changed");
    else location.reload();
  }, [sessionChanging]);

  // My account saved a change to the account (story 1.6, spec 6: the name): the session is read
  // again and applied, so the account menu shows the new name without a reload or a remount (the
  // same account keeps `<App>`'s key). The read takes the next generation, as every session read
  // does, so it retires a visibility read in flight; it therefore applies what it finds as that read
  // would: signed out shows the sign-in page, another account reloads (not at /invite or /reset), and a read
  // that cannot be checked changes nothing. Resolves to the session it applied when that is a signed-in
  // one, else null (story 1.15, spec 4: the projects list's create tells a standard user still signed
  // in from a demoted administrator by it); callers that do not need it ignore it.
  const applyAccountRead = useCallback((next) => {
    if (!next || (next.kind !== "signedIn" && next.kind !== "signedOut")) return null;
    const previous = sessionNow.current;
    if ((previous?.kind === "signedIn" || previous?.kind === "ended") && next.kind === "signedIn" && previous.accountId !== next.accountId && !isLinkPath(location.pathname)) {
      reloadAs(next.accountId);
      return null;
    }
    // In `ended` the session-ended dialog stays until a sign-in; signed in, a session found signed
    // out after something was done moves to `ended`, as the visibility read does (spec 7a1).
    if (previous?.kind === "ended" && next.kind === "signedOut") return null;
    const ended = endedFrom(previous, next);
    if (ended) {
      enterEnded(ended);
      return null;
    }
    applySession(next);
    return next.kind === "signedIn" ? next : null;
  }, [applySession, endedFrom, enterEnded]);
  const accountChanged = useCallback(async () => applyAccountRead(await readConfirmed()), [applyAccountRead, readConfirmed]);
  // The same, for `sessionFor`, which is told what was read and not only what was applied of it.
  rereadNow.current = async () => {
    const next = await readConfirmed();
    applyAccountRead(next);
    return next;
  };

  // Version 6 story 2.3 (E03-REQ-10): a reading that could not be checked is made again after a while, until the dialog
  // that is due is open or the session is in order. The wait for it, how often it was made, and whether the last got no
  // answer.
  const lostWait = useRef(null);
  if (lostWait.current === null) lostWait.current = createWait();
  const lostTries = useRef(0);
  const sessionUnheard = useRef(false);
  const lostSettled = useCallback(() => {
    lostWait.current.drop();
    lostTries.current = 0;
    sessionUnheard.current = false;
  }, []);
  const sessionLostAgain = useRef(null);

  // E1 (story 1.6, spec 7a2; D-10, finding 16): a request of the open app (a form, or My account's
  // read) was refused as not signed in. The refusal may come from a cookie this browser has since
  // replaced (a sign-in or a token rotation in this or another tab), so nothing is shown before a
  // session read answers. The same account: the page stays, and the form shows the renewed-meanwhile
  // line. Another account: the page reloads as that account (not at /invite or /reset, story 1.4's D-4).
  // Signed out: the session-ended dialog over the app (`ended`), or the full sign-in page when
  // nothing was done yet (ruling 3). A read that cannot be checked leaves the page as it is, and the
  // form shows the refusal's own message (`SESSION_UNCHECKED`, which `sessionLost` replaces with it:
  // `access_changed`'s for a session ended by deactivation, story 1.9's D-10). In `ended` (or any
  // other kind) a late refusal is ignored: the app is inert under the dialog. Resolves to the line the
  // form shows, `SESSION_UNCHECKED`, or null for none.
  //
  // The read takes the next generation, as every session read does; if a newer change of session
  // retires it (this tab's own token rotation applied meanwhile, say), its answer may come from the
  // rotated-away cookie, so it is read again, a few times at most. Refusals that arrive while one
  // such read runs share it (`sessionLost`, below), so they never retire each other's reads.
  const readAfterRefusal = useCallback(async (isAgain = false) => {
    for (let attempt = 0; attempt < SESSION_LOST_READS; attempt += 1) {
      if (sessionNow.current?.kind !== "signedIn") return null;
      // A reading made again joins one that is under way (E03-REQ-09). One made after it was retired is sent anew.
      const next = await readConfirmed(isAgain && attempt === 0 ? joinSessionRead : readSession);
      if (!live.current) return null;
      if (next === null) continue;
      const previous = sessionNow.current;
      if (previous?.kind !== "signedIn") return null;
      if (next.kind === "signedIn") {
        // The app is never shown at /invite or /reset (story 1.4's D-4), so another account always reloads.
        if (next.accountId !== previous.accountId) {
          reloadAs(next.accountId);
          return null;
        }
        // Story 1.11, spec 7 (D-17): a refusal `two_step_setup_required` comes here too, and the read
        // applies the requirement, which opens the set-up-only dialog.
        if (sessionShownDiffers(previous, next)) applySession(next);
        return SESSION_RENEWED;
      }
      if (next.kind === "signedOut") {
        // Another tab's deliberate sign-out has a read of its own coming: waiting for this one
        // (`afterRefusalRead`, the round's Edge Case Hunter, 2026-11-29) or already running, started
        // before it (`checkRun`'s source or pending source; review round 4). Then the full sign-in
        // page, as that read will show, with no dialog and nothing posted (E5); but a page that holds work stays under
        // the dialog (E03-REQ-05).
        const run = checkRun.current;
        if (afterRefusalRead.current === "signed-out" || run?.source === "signed-out" || run?.pending === "signed-out") {
          applySession(heldWork.holds() ? endedAs(previous, next) : next);
          return null;
        }
        const ended = endedFrom(previous, next);
        if (ended) enterEnded(ended);
        else applySession(next);
        return null;
      }
      // Made again until it is read, so it is one of the requests the page repeats (E03-REQ-06).
      sessionUnheard.current = next.noAnswer === true;
      if (sessionUnheard.current) noteNoAnswer();
      return SESSION_UNCHECKED;
    }
    return SESSION_UNCHECKED;
  }, [applySession, endedAs, endedFrom, enterEnded, readConfirmed]);

  const lostRead = useRef(null);
  // The strongest message source whose read waits for the refusal's read to settle (`checkSession`).
  const afterRefusalRead = useRef(null);
  // The visibility or message read running (`checkSession`), with its source and pending source.
  const checkRun = useRef(null);
  // `message` is the refusal's own (the client's `signedOut` outcome carries it); refusals sharing one
  // read each get their own when it cannot be checked, and `not_signed_in`'s when none is given.
  const sessionLost = useCallback((message, { isAgain = false } = {}) => {
    if (!lostRead.current) {
      lostRead.current = readAfterRefusal(isAgain).then((line) => {
        if (line !== SESSION_UNCHECKED) lostSettled();
        else if (!lostWait.current.isWaiting()) sessionLostAgain.current(waitAfter(lostTries.current++));
        return line;
      }).finally(() => { lostRead.current = null; });
    }
    const own = typeof message === "string" && message.length > 0 ? message : REFUSALS.not_signed_in.message;
    return lostRead.current.then((line) => (line === SESSION_UNCHECKED ? own : line));
  }, [readAfterRefusal, lostSettled]);

  sessionLostAgain.current = (ms) => lostWait.current.after(ms, () => {
    const now = sessionNow.current;
    // A dialog for set-up that is open is not the end of it: the session may have ended under it since.
    if (now?.kind !== "signedIn") lostSettled();
    // A visibility or message read under way reads the session already (E03-REQ-09): this waits on.
    else if (checkRun.current) sessionLostAgain.current(waitAfter(lostTries.current++));
    else sessionLost(undefined, { isAgain: true });
  });

  // E03-REQ-08: what waits is made at once when the network is back. Shown again, the page reads its session at once
  // anyway (below), so the wait only begins again.
  useEffect(() => {
    const unwatch = watchUnanswered(() => sessionUnheard.current);
    const leave = onBack((source) => {
      lostTries.current = 0;
      // The reading of what another tab said, under the dialog, is made at once too.
      if (source === "online") {
        // As the other waits, this one begins again at its shortest.
        endedRereads.current = 0;
        endedReread.current?.now();
      }
      if (!lostWait.current.isWaiting()) return;
      if (source === "online") lostWait.current.now();
      else sessionLostAgain.current(waitAfter(lostTries.current++));
    });
    return () => { unwatch(); leave(); lostWait.current.drop(); };
  }, []);

  // The use ping (story 1.6, spec 7b; D-1, criterion 11): one per page, reading the page's clock.
  // Only the three callers below send it: the page opening, a sign-in in place, and a deliberate
  // opening; never a timer, a visibility change (but a hidden load's first show), a message or a
  // read.
  const usePing = useRef(null);
  if (usePing.current === null) usePing.current = createUsePing();
  // Whether the load's session read has decided the page-open ping, whether the page was loaded
  // hidden (the ping then waits for the first show), and whether the page-open ping went out.
  const pageOpen = useRef({ decided: false, loadedHidden: false, sent: false });

  // E2: the page-open ping was refused on a load, before any deliberate action. A read: signed out
  // shows the full sign-in page, never the dialog; the same account stays; another account reloads;
  // a read that cannot be checked changes nothing. Should the person have done something while the
  // ping was out, ruling 3 decides as everywhere else: the dialog, which keeps it.
  // Resolves to the read it applied or looked at (story 1.11, spec 7: the set-up-only dialog tells a
  // read that still requires set-up from one that could not decide), or null.
  const refusedOnLoad = useCallback(async () => {
    const next = await readConfirmed();
    const previous = sessionNow.current;
    if (!next || previous?.kind !== "signedIn") return null;
    if (next.kind === "signedIn") {
      if (next.accountId !== previous.accountId) { reloadAs(next.accountId); return null; }
      if (sessionShownDiffers(previous, next)) applySession(next);
      return next;
    }
    if (next.kind !== "signedOut") return null;
    const ended = endedFrom(previous, next);
    if (ended) enterEnded(ended);
    else applySession(next);
    return next;
  }, [applySession, endedFrom, enterEnded, readConfirmed]);

  /** The page-open ping, once per page load; always sent. */
  const pageOpened = useCallback(async () => {
    if (pageOpen.current.sent) return;
    pageOpen.current.sent = true;
    const outcome = await usePing.current.pageOpened();
    if (outcome === "signedOut" && live.current) refusedOnLoad();
  }, [refusedOnLoad]);

  /**
   * The load's session read answered: signed in and visible sends the page-open ping now; signed in
   * and hidden waits for the first show. Not at /invite or /reset, where the app is never shown.
   */
  const decidePageOpen = useCallback((next) => {
    if (pageOpen.current.decided) return;
    pageOpen.current.decided = true;
    if (next.kind !== "signedIn" || isLinkPath(location.pathname)) return;
    if (document.visibilityState === "visible") pageOpened();
    else pageOpen.current.loadedHidden = true;
  }, [pageOpened]);

  // A deliberate in-app opening (My account, the invite panel): a ping unless one went out less than
  // 60 seconds before, only while the page is visible and signed in. A refusal is E1.
  const deliberateOpening = useCallback(async () => {
    if (sessionNow.current?.kind !== "signedIn" || document.visibilityState !== "visible") return;
    const outcome = await usePing.current.deliberateOpening();
    if (outcome === "signedOut" && live.current) sessionLost();
  }, [sessionLost]);

  // The sign-in in place (E6, the same account): always sent. A refusal is E1.
  const signedInInPlace = useCallback(async () => {
    const outcome = await usePing.current.signedInInPlace();
    if (outcome === "signedOut" && live.current) sessionLost();
  }, [sessionLost]);

  // This tab's own token rotation (a password change, "Sign out everywhere else") succeeded: the
  // other tabs are told, so a read of theirs on the old cookie is confirmed (ruling 1).
  const sessionRotated = useCallback(() => {
    postSessionChange("session-changed");
  }, []);

  // Spec 8: the account whose pending input the page may hold, or null.
  const shownAccountId = () => {
    const kind = sessionNow.current?.kind;
    return kind === "signedIn" || kind === "ended" ? sessionNow.current.accountId : null;
  };

  // My account's Name field changed: this tab's value, mirrored at once. Typed back to the saved
  // name, nothing is pending, and the entry goes if it still holds this tab's value.
  const pendingChanged = useCallback((value, saved) => {
    const accountId = shownAccountId();
    if (accountId === null) return;
    const storage = pageStorage();
    holdOffer(null);
    const before = pendingNow.current;
    if (value === saved) {
      holdPending(null);
      if (before?.accountId === accountId) removePendingIfEquals({ storage, accountId, value: before.value });
      return;
    }
    const changedAt = Date.now();
    holdPending({ accountId, value, changedAt });
    writePendingName({ storage, accountId, value, changedAt });
  }, [holdPending, holdOffer]);

  // A name was saved: the value goes if it is still what was sent, and the entry only while it still
  // holds it (compare and delete, ruling 4), so another tab's later typing stays.
  const pendingSaved = useCallback((sent) => {
    const mine = pendingNow.current;
    if (!mine || mine.accountId !== shownAccountId() || mine.value !== sent) return;
    holdPending(null);
    removePendingIfEquals({ storage: pageStorage(), accountId: mine.accountId, value: sent });
  }, [holdPending]);

  // "Discard change": the value goes, and the entry while it still holds it.
  const pendingDiscarded = useCallback(() => {
    const mine = pendingNow.current;
    holdPending(null);
    holdOffer(null);
    if (mine) removePendingIfEquals({ storage: pageStorage(), accountId: mine.accountId, value: mine.value });
  }, [holdPending, holdOffer]);

  const pendingShown = useCallback((shown) => {
    profileShown.current = shown;
  }, []);

  // The notice's Review: My account opens with the value offered (this tab's own, when it holds
  // one, which is then what the notice offered). The entry's time is kept, so its 7 days are not
  // restarted.
  const reviewOffer = useCallback(() => {
    const offered = offerNow.current;
    if (!offered || offered.accountId !== shownAccountId()) return;
    holdOffer(null);
    if (pendingNow.current?.accountId !== offered.accountId) {
      holdPending({ accountId: offered.accountId, value: offered.value, changedAt: offered.changedAt });
    }
    setMyAccountRequest((count) => count + 1);
  }, [holdPending, holdOffer]);

  // The notice's Discard: the offered entry goes (while it still holds what was offered), and so
  // does this tab's value, so My account shows the saved name.
  const discardOffer = useCallback(() => {
    const offered = offerNow.current;
    if (!offered) return;
    const mine = pendingNow.current;
    holdOffer(null);
    holdPending(null);
    const storage = pageStorage();
    removePendingIfEquals({ storage, accountId: offered.accountId, value: offered.value });
    if (mine && mine.accountId === offered.accountId && mine.value !== offered.value) {
      removePendingIfEquals({ storage, accountId: mine.accountId, value: mine.value });
    }
  }, [holdPending, holdOffer]);

  // A deliberate sign-out (E7, E8): the warning is due when the account has an entry in storage;
  // confirmed, the entry and this tab's value go (the field shows the saved name) before the request
  // is sent, and nothing writes them back, whatever the sign-out's answer (ruling 5).
  const signOutPending = useRef(null);
  /** Whether the sign-out about to be sent was confirmed with work on the page. */
  const isSignOutChosen = useRef(false);
  if (signOutPending.current === null) {
    const hasName = () => {
      const accountId = shownAccountId();
      return accountId !== null && readPendingName({ storage: pageStorage(), accountId, now: Date.now() }) !== null;
    };
    const kept = () => {
      const accountId = shownAccountId();
      return accountId === null ? 0 : keptCount({ storage: pageStorage(), accountId, now: Date.now() });
    };
    signOutPending.current = {
      // Version 6 story 2.3 (E03-REQ-04, 29): the warning names My account's unsaved name, what the workspace holds and the
      // edits kept in this browser.
      has: () => hasName() || heldWork.holds() || kept() > 0,
      hasName,
      kept,
      work: heldWork.now,
      // Each change of the workspace's answer, and of the name, here or in another tab.
      subscribe: (listener) => {
        const leave = heldWork.subscribe(listener);
        // The kept edits, as the offer on this page may discard them.
        const leaveKept = keptWatch.current.subscribe(listener);
        nameListeners.current.add(listener);
        window.addEventListener("storage", listener);
        return () => {
          leave();
          leaveKept();
          nameListeners.current.delete(listener);
          window.removeEventListener("storage", listener);
        };
      },
      // No request was made of the sign-out that `remove` was for.
      notSent: () => { isSignOutChosen.current = false; },
      // The name goes before the request (ruling 5); the workspace's edits stay until the server has confirmed it.
      remove: () => {
        isSignOutChosen.current = heldWork.holds();
        // Confirmed with work on the page, which the person was told it forgets: nothing of it is written after this, also when
        // the server's answer never comes. A reading sent later that finds them signed in undoes that.
        if (heldWork.holds()) {
          pageAccount.current.signedOut();
          forgetSessionRead();
        }
        const accountId = shownAccountId();
        if (accountId !== null) removePending({ storage: pageStorage(), accountId });
        // E03-REQ-29: this account's kept edits, and no other's.
        if (accountId !== null) removeKept({ storage: pageStorage(), accountId });
        keptWatch.current.changed();
        holdPending(null);
        holdOffer(null);
      },
    };
  }

  // Every sign-out, as it is sent and as it ends (account/pageAccount.js). One confirmed with work on the page is held
  // until then: no reading answered meanwhile undoes it.
  useEffect(() => {
    const tokens = new WeakMap();
    function sent(event) {
      tokens.set(event.detail, pageAccount.current.signOutSent(isSignOutChosen.current));
      if (isSignOutChosen.current) forgetSessionRead();
      isSignOutChosen.current = false;
    }
    function answered({ detail: { request, isConfirmed } }) {
      pageAccount.current.signOutAnswered(tokens.get(request), isConfirmed);
      if (!isConfirmed) forgetSessionRead();
    }
    window.addEventListener(SIGN_OUT_SENT_EVENT, sent);
    window.addEventListener(SIGN_OUT_ANSWERED_EVENT, answered);
    return () => {
      window.removeEventListener(SIGN_OUT_SENT_EVENT, sent);
      window.removeEventListener(SIGN_OUT_ANSWERED_EVENT, answered);
    };
  }, []);

  // The workspace's own word for it (story 2.2): an edit that is committed or not saved, however it was made. A finger
  // dragging something on the map gives none of the events below. Version 6 story 2.3: it says what leaving would lose,
  // each time that changes, nothing included (`heldWork`).
  const workChanged = useCallback((lost) => {
    heldWork.report(lost);
    if (holdsWork(lost) && sessionNow.current?.kind === "signedIn") deliberate.current = true;
  }, []);

  // What counts as deliberate (`deliberate`, above).
  useEffect(() => {
    function acted(event) {
      if (sessionNow.current?.kind !== "signedIn") return;
      if (event.target instanceof Element && event.target.closest('[data-testid="session-ended"]')) return;
      // Story 1.11, spec 7 (D-14): nor the two-step offer, which belongs to the sign-in it follows.
      if (event.target instanceof Element && event.target.closest('[data-testid="two-step-offer"]')) return;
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
  //
  // Story 1.6, spec 7b: message-started reads wait as visibility reads do. While held they are
  // coalesced into one: `deferredCheck` is the strongest source that waited (a `signed-out` message,
  // then a `session-changed` message, then a visibility change), and it runs only if the dialog is
  // still open. Only the dialog holds reads: on the full sign-in
  // page nothing is kept, and the generation rule stops a stale read being applied, so reads there
  // run at once, as spec 5's round-5 path and spec 7a1's row-10 settlement rely on (orchestrator
  // ruling of 2026-11-28, closing spec 7a1's deferred row 11 as not built).
  const dialogInFlight = useRef(false);
  const deferredCheck = useRef(null);
  const checkSessionNow = useRef(null);
  const [endedCheckFailed, setEndedCheckFailed] = useState(false);
  // Version 6 story 2.3 (E03-REQ-18, INV-1): whether the dialog's sign-in has completed, and whether another tab has said
  // that the session changed and no reading has yet said how (`isSessionInDoubt`, above). Either takes the unsaved edits
  // out of the dialog. A reading that failed then is made again after a while.
  const [isListSignedIn, setListSignedIn] = useState(false);
  const endedReread = useRef(null);
  if (endedReread.current === null) endedReread.current = createWait();
  const endedRereads = useRef(0);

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
  //
  // Spec 7b: the same account sends the sign-in-in-place ping, always. A `signed-out` message that
  // waited is not covered by this read (it shows the full sign-in page when the dialog stays). When
  // the dialog closes as the same account, a `signed-out` message that came while this read ran (so
  // after it was sent: a message before it is covered by it, spec 7b) is not dropped: its own read
  // starts right after the session is applied and the ping sent, so another tab's deliberate
  // sign-out still applies (pull request 14, review round 1).
  const signedInAgain = useCallback(async () => {
    if (deferredCheck.current !== "signed-out") deferredCheck.current = null;
    endedReading.current = true;
    const signedOutBefore = signedOutMessages.current;
    try {
      const mine = ++sessionCheck.current;
      const next = await readMarked(readSession);
      if (!live.current || mine !== sessionCheck.current) return;
      const previous = sessionNow.current;
      if (previous?.kind !== "ended") return;
      if (next.kind === "signedIn") {
        if (next.accountId !== previous.accountId) {
          const wasCovered = pageAccount.current.isCovered();
          reloadAs(next.accountId);
          // Signed in on a page that was covered already, and stays so: the form is not left as it was typed.
          if (wasCovered) coveredAfresh();
          return;
        }
        setEndedCheckFailed(false);
        const signedOutWaited = signedOutMessages.current !== signedOutBefore;
        deferredCheck.current = null;
        applySession(next);
        signedInInPlace();
        if (signedOutWaited) checkSessionNow.current?.("signed-out");
        return;
      }
      // A conclusive signed-out answer drops the dialog's sign-in's notice and offer (pull request 23,
      // review round 1).
      if (next.kind === "signedOut") {
        dropSignInInfo();
        // Nobody is signed in, whatever the sign-in here or another tab's change made before; not where a change told
        // of while this read ran is still to be read, which may be another's sign-in (INV-1).
        // A reading put off because the page was shown again tells of no change.
        if (!deferredCheck.current || deferredCheck.current === "visibility") {
          setListSignedIn(false);
        }
      }
      setEndedCheckFailed(next.kind !== "signedOut");
    } finally {
      endedReading.current = false;
      runDeferredCheck();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and a function that reads refs only
  }, [applySession, signedInInPlace]);

  /** True while visibility and message-started reads in `ended` wait: the dialog's sign-in, second step or sign-out, or its own read. */
  function readsWait() {
    return dialogInFlight.current || endedReading.current;
  }

  /** Holds a read of `source` until `readsWait()` is over; the strongest source that waited is kept. */
  function deferCheck(source) {
    deferredCheck.current = strongerSource(deferredCheck.current, source);
  }

  /** Runs the one read that waited, once nothing holds it, in a later task, if the dialog is still open. */
  function runDeferredCheck() {
    if (!deferredCheck.current || readsWait()) return;
    setTimeout(() => {
      if (!deferredCheck.current || readsWait()) return;
      const source = deferredCheck.current;
      deferredCheck.current = null;
      if (sessionNow.current?.kind === "ended") checkSessionNow.current?.(source);
    }, 0);
  }

  // The dialog's sign-in, second step or sign-out (or the leaving the sign-in page sends as the person
  // leaves a second step) started or stopped being in flight. A visibility read that came meanwhile
  // runs once it has settled, unless the sign-in succeeded and `signedInAgain`'s read covers it (it
  // starts in the same task as the settling, before this timer).
  const dialogBusy = useCallback((busy) => {
    dialogInFlight.current = busy;
    if (!busy) runDeferredCheck();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and a function that reads refs only
  }, []);

  // The session-ended dialog's sign-in page ended a left sign-in's session. If the dialog has closed
  // meanwhile, that may be the session it closed on, so the session is read again (SCRUM-293), as for
  // a message: never dropped, and a move back into `ended` is not posted to the other tabs.
  const sessionEndedFromDialog = useCallback(() => {
    sessionChanging();
    if (sessionNow.current?.kind === "signedIn") checkSessionNow.current?.("session-changed");
  }, [sessionChanging]);

  // The full sign-in page's sign-in, and its "Sign-in cannot be checked" page's Try again: the
  // session is read and applied, unless something newer was applied while it ran (a visibility read
  // started after it that answered first). A newer read that failed, or is still running, does not
  // hold it back: one that failed applies nothing, which would leave a person who has just signed in
  // on the sign-in page, and one still running applies after it (spec 7a1, settling spec 5's
  // deferred row 10). A newer read that concluded (signed in or signed out) while it ran makes it
  // stale even when that answer changed nothing on screen: another tab's sign-out meanwhile must not
  // be undone by this older answer (`sessionObserved`; pull request 14, review round 1).
  //
  // Story 1.7 (D-5): `landing` marks the session as a landing, so the projects list's first read may
  // send the page straight to the one project: after the full page's sign-in at any address that is
  // not a project's, and after its Try again only at / (a re-read, not a sign-in).
  const readFromPage = useCallback(async (landing) => {
    sessionChanging();
    const appliedBefore = sessionApplied.current;
    const observedBefore = sessionObserved.current;
    const next = await readMarked(readSession);
    if (!live.current || sessionApplied.current !== appliedBefore || sessionObserved.current !== observedBefore) return;
    applySession(withLanding(next, landing));
  }, [applySession, sessionChanging]);
  const signedInFromPage = useCallback((info) => {
    holdSignInInfo(info);
    return readFromPage(!isProjectPath(location.pathname));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- holdSignInInfo reads refs and sets state only
  }, [readFromPage]);
  // The session-ended dialog's sign-in in place (review E2): its notice and (spec 7) its offer are
  // kept like the page's, then the session is read as for the dialog's Try again. Another account's
  // sign-in reloads the page, which is handed them (`reloadAs`).
  const signedInAgainFromDialog = useCallback((info) => {
    // Version 6 story 2.3 (INV-1): from here on the session may be anyone's, so the unsaved edits are offered no more.
    setListSignedIn(true);
    holdSignInInfo(info);
    return signedInAgain();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- holdSignInInfo reads refs and sets state only
  }, [signedInAgain]);
  // Version 6 story 2.3 (INV-1): a sign-in or second step in the dialog that was not answered, or not so that it says it
  // made no session. The unsaved edits are offered no more until a reading says that nobody is signed in.
  /** Whether the dialog that is over the page has offered unsaved edits, which may be away just now. */
  const hasHadList = useRef(false);
  const maybeSignedIn = useCallback(({ isBegun = false } = {}) => {
    if (sessionNow.current?.kind !== "ended") return;
    // Only where there is a list to protect: a dialog without one is left to its own course (story 1.6, SCRUM-293).
    if (document.querySelector(".access-list-host")?.hasChildNodes()) hasHadList.current = true;
    if (!hasHadList.current) return;
    sessionFor.current.changeSaid();
    // With the reply still arriving, its own end says what comes next.
    if (!isBegun) checkSessionNow.current?.("session-changed");
  }, []);
  const dismissResetNotice = useCallback(() => setResetNotice(null), []);
  const dismissSetupNotice = useCallback(() => setSetupNotice(null), []);
  // `accountId`'s line goes, unless it was said after `since`, when what settles it began. Without a line, or with no
  // account at the page (the invitation page's own set-up), nothing changes.
  const settleSetupNotice = useCallback((accountId, since = Infinity) => {
    setSetupNotice((shown) => (shown !== null && shown.accountId === accountId && shown.at <= since ? null : shown));
  }, []);
  useEffect(() => {
    const settled = (event) => settleSetupNotice(sessionNow.current?.accountId, event.detail.since);
    window.addEventListener(TWO_STEP_SETTLED_EVENT, settled);
    return () => window.removeEventListener(TWO_STEP_SETTLED_EVENT, settled);
  }, [settleSetupNotice]);
  // The projects list's first read has used the landing mark: it is dropped from the session, so the
  // list mounted again later in this page (after a reviewer link and Back) is not a landing.
  const landingUsed = useCallback(() => {
    const now = sessionNow.current;
    if (!live.current || now?.landing !== true) return;
    const { landing, ...rest } = now;
    sessionNow.current = rest;
    setSession(rest);
  }, []);
  const retriedFromPage = useCallback(() => readFromPage(isLandingPath(location.pathname)), [readFromPage]);

  // A deliberate sign-out the server confirmed (the account menu's, or the dialog's): the full
  // sign-in page, and the other tabs are told (spec 7b).
  const signedOut = useCallback(() => {
    // Not taken as signed out where someone has signed in since it was sent, in place or anew, and there is work (INV-2): the
    // session is read. A page covered for another account leaves, as the person agreed to the loss.
    const what = pageAccount.current.signOutConfirmed(heldWork.holds());
    sessionChanging();
    if (what === "read") {
      postSessionChange("session-changed");
      checkSessionNow.current?.("session-changed");
      return;
    }
    if (what === "apply") applySession({ kind: "signedOut", installationName: installationName.current });
    postSessionChange("signed-out");
  }, [applySession, sessionChanging]);

  // Story 1.11, spec 7 (D-16, D-17): signed in as an account that must set up two-step verification
  // first. The set-up-only dialog is then drawn over the page (never at /invite or /reset, where no
  // page of the app is shown; in `ended` the session-ended dialog takes precedence).
  const confined = session?.kind === "signedIn" && session.twoStepSetupRequired === true && !isLinkPath(location.pathname);
  const signedInNow = session?.kind === "signedIn";
  // The last sign-in's notice and offer are this page's to show only when the page shows its account.
  const ownSignInInfo = signedInNow && infoAccount === session.accountId;
  const dueOffer = ownSignInInfo ? twoStepOffer : null;
  // The dialog is drawn while confined, and while its own set-up holds the recovery codes it shows
  // (`setupHeld`): a session read on focus or visibility then answers that set-up is no longer
  // required, yet the codes stay until "I have saved my codes" (pull request 23, review round 1).
  // The page beneath, its reads and the reset notice wait for it as they wait while confined.
  //
  // Story 1.16, spec 4 (D-15; row 1050): while the offer's own set-up is held (`offerSetupHeld`) and
  // the offer is open, the set-up-only dialog is not drawn, so the offer's recovery codes stay until
  // their closing button, however a session read answers. `confined` itself stays true meanwhile, and
  // so does the page beneath's (`pageConfined`), so it still reads again once the person is released.
  const offerHolding = signedInNow && offerSetupHeld !== null && offerSetupHeld === session.accountId
    && dueOffer !== null && typeof dueOffer === "object" && !isLinkPath(location.pathname);
  const setupShown = !offerHolding && (confined || (signedInNow && setupHeld !== null && setupHeld === session.accountId && !isLinkPath(location.pathname)));
  const pageConfined = confined || setupShown;
  setupShownNow.current = setupShown;
  // Whether the set-up-only dialog is due or open, as of the latest session read applied, drawn or
  // not; never when that dialog cannot be drawn (SCRUM-328).
  const isSetupDue = useCallback(() => {
    const now = sessionNow.current;
    if (setupUndrawnNow.current) return false;
    return setupShownNow.current || (now?.kind === "signedIn" && now.twoStepSetupRequired === true && !isLinkPath(location.pathname));
  }, []);
  const setupNotDrawn = useCallback(() => { setupUndrawnNow.current = true; setSetupUndrawn(true); }, []);
  const holdSetup = useCallback((held) => {
    const now = sessionNow.current;
    setSetupHeld(held && now?.kind === "signedIn" ? now.accountId : null);
  }, []);
  const holdOfferSetup = useCallback((held) => {
    const now = sessionNow.current;
    setOfferSetupHeld(held && now?.kind === "signedIn" ? now.accountId : null);
  }, []);

  // Story 1.16, spec 4 (rulings 1 to 3 of 2026-12-16): every set-up's confirm (the dialog's, My
  // account's, the offer's) runs through here. A confirm that completes owed set-up gives the session
  // a new cookie (D-19), so: reads in flight are retired as it is sent and as it settles (as the
  // dialog's `onBusy` did), the reads that follow a refusal wait for it (`readConfirmed`), a read
  // that crossed it is never applied (`checkSession`), and the other tabs of this browser are told
  // once the codes arrive. The page cannot tell whether set-up was owed (the cookie is HttpOnly and
  // the reply says nothing), so it posts for every confirm that answered with codes: for one that
  // was not owed the other tabs read the session once more. A read discarded meanwhile runs once,
  // after the confirm has settled, in a later task so a refusal's own read, started by the confirm's
  // reply, comes first. Only the request itself is inside the hold, so `onSessionLost`, which waits
  // for a read, never waits for the hold it would be waiting on.
  const runSetupConfirm = useCallback(async (request) => {
    const sentAs = sessionNow.current?.accountId;
    sessionChanging();
    let result;
    let unanswered = false;
    try {
      result = await confirmHold.current.run(async () => {
        try {
          return await request();
        } finally {
          // Inside the hold, so a read that waited for it starts after this and is not retired by it.
          sessionChanging();
        }
      });
    } catch (error) {
      unanswered = true;
      throw error;
    } finally {
      // A confirm with no answer (lost, timed out, a success without the codes, `internal_error`, a 5xx
      // with no known refusal code, or thrown) may have rotated the cookie, and nothing else would read
      // the session: count it as a discarded
      // visibility check, so the one read below runs. An answered refusal starts none.
      if (unanswered || result?.noAnswer === true) discardedCheck.current = strongerSource(discardedCheck.current, "visibility");
      const source = discardedCheck.current;
      discardedCheck.current = null;
      if (source && !confirmHold.current.inFlight()) {
        setTimeout(() => {
          if (!live.current) return;
          if (source === "visibility" && lostRead.current) return;
          checkSessionNow.current?.(source);
        }, 0);
      } else if (source) {
        discardedCheck.current = source;
      }
    }
    if (result?.kind === "codes") {
      settleSetupNotice(sentAs);
      postSessionChange("session-changed");
    }
    return result;
  }, [sessionChanging, settleSetupNotice]);
  // The confirm of the set-up-only dialog or of the offer had no known outcome (kind `noAnswer`; `setupNotice`): the session
  // and the two-step state are read, and the line the dialog shows is resolved, or null when it closes. Found off, the
  // line does not hold; not read, it stays, here and for when the dialog closes later. `accountId` is the account the
  // code was sent for: the reply may come after it signed out, with someone else at the page, whom it says nothing about.
  const setupMayBeOn = useCallback(async (accountId, line) => {
    const isNow = (...kinds) => kinds.includes(sessionNow.current?.kind) && sessionNow.current.accountId === accountId;
    if (!isNow("signedIn", "ended")) return null;
    // A code was sent, also in the offer, whose clicks do not count (`acted`): a session found ended now asks for the
    // sign-in in its dialog, which says the line, not on the full page, which does not.
    deliberate.current = true;
    setSetupNotice({ accountId, line, at: performance.now() });
    await sessionLost(line);
    if (!isNow("signedIn")) return null;
    const read = await import("./account/twoStepClient.js").then(({ readTwoStepState }) => readTwoStepState()).catch(() => null);
    if (!isNow("signedIn")) return null;
    if (read?.kind !== "state") return line;
    if (!read.state.enabled) {
      settleSetupNotice(accountId);
      return REFUSALS.may_have_been_saved.message;
    }
    setOfferSetupHeld(null);
    setTwoStepOffer(null);
    return sessionNow.current.twoStepSetupRequired === true ? line : null;
  }, [sessionLost, settleSetupNotice]);
  const offerWanted = dueOffer === "wanted";

  // A request refused `two_step_setup_required` (`twoStepRequired.js`): one session read, shared by
  // every refusal that comes while it runs (`sessionLost`), which applies the requirement. The refused
  // request is not sent again. Ignored while the dialog is already open, and away from the signed-in
  // page.
  useEffect(() => {
    function setupRequired() {
      const now = sessionNow.current;
      if (now?.kind !== "signedIn" || now.twoStepSetupRequired === true || isLinkPath(location.pathname)) return;
      sessionLost();
    }
    window.addEventListener(TWO_STEP_SETUP_REQUIRED_EVENT, setupRequired);
    return () => window.removeEventListener(TWO_STEP_SETUP_REQUIRED_EVENT, setupRequired);
  }, [sessionLost]);

  // While the dialog is open, the window regaining focus reads the session as a visibility change
  // does (set up in another window, or the requirement removed meanwhile, D-17).
  useEffect(() => {
    if (!confined) return undefined;
    const focused = () => checkSessionNow.current?.("visibility");
    window.addEventListener("focus", focused);
    return () => window.removeEventListener("focus", focused);
  }, [confined]);

  // The dialog's own read (after the recovery codes are saved, and on `two_step_already_on`): a fresh
  // read under the generation rule, applied as the page-open ping's refusal is (`refusedOnLoad`), so
  // a read started before set-up finished is never the one that decides.
  const setupCheck = refusedOnLoad;

  // The offer (D-14): once the session read after the sign-in is applied, the set-up-only dialog wins
  // when set-up is required; otherwise the two-step state is read, and the offer shows, as after an
  // invitation, only when two-step verification can be set up and is off. A read that fails offers
  // nothing. Only the latest read applies, and only while the offer is still being read.
  useEffect(() => {
    if (!offerWanted || !signedInNow || confined) return;
    setTwoStepOffer("reading");
    const mine = ++twoStepOfferRead.current;
    const since = performance.now();
    const settle = (next) => {
      if (!live.current || mine !== twoStepOfferRead.current) return;
      setTwoStepOffer((current) => (current === "reading" ? next : current));
    };
    import("./account/twoStepClient.js")
      .then(({ readTwoStepState }) => readTwoStepState())
      .then((result) => {
        // Story 1.16: the requirement turned on after the sign-in's session read answers `required:
        // true` here: no offer (and no "Skip for now"); the session read opens the set-up-only dialog.
        const required = result.kind === "state" && result.state.required === true;
        if (live.current && mine === twoStepOfferRead.current && result.kind === "state" && !result.state.enabled) settleSetupNotice(sessionNow.current?.accountId, since);
        settle(!required && result.kind === "state" && result.state.availability === "available" && !result.state.enabled ? { email: result.state.email } : null);
        if (required && live.current && mine === twoStepOfferRead.current) setupCheck();
      }, () => settle(null));
  }, [offerWanted, signedInNow, confined, settleSetupNotice]);
  // Confined, the set-up-only dialog wins and the offer goes for good, whatever its state (being read
  // or shown), so it never comes back once set-up is done (review round 1).
  // Not while the offer's own set-up is held (D-15; row 1050): the requirement may be turned on
  // during it, and the recovery codes it makes must stay on screen until their closing button.
  useEffect(() => {
    if (confined && dueOffer !== null && !offerHolding) setTwoStepOffer(null);
  }, [confined, dueOffer, offerHolding]);
  const offerShown = signedInNow && !setupShown && dueOffer !== null && typeof dueOffer === "object";
  // Skip for now, or the two-step dialogs' code that could not be loaded: the offer and any hold go. A set-up whose own code
  // cannot be loaded leaves the offer as it is (TwoStepOffer.jsx).
  const continueFromOffer = useCallback(() => { setOfferSetupHeld(null); setTwoStepOffer(null); }, []);
  // The offer's recovery codes' closing button (D-15): the session is read, as the set-up-only
  // dialog's is, and the hold and the offer go once that read answers. Confined and with no answer,
  // the codes stay and the button reads again.
  const doneFromOffer = useCallback(async () => {
    const confinedNow = () => {
      const now = sessionNow.current;
      return now?.kind === "signedIn" && now.twoStepSetupRequired === true && !isLinkPath(location.pathname);
    };
    let read = null;
    // A read of its own retired by a newer one (focus, visibility or a message) answers null: read
    // once more before giving up, so the button does not seem to do nothing.
    for (let attempt = 0; attempt < 2 && read === null; attempt += 1) {
      try { read = await setupCheck(); } catch { read = null; }
      if (read === null && !confinedNow()) break;
    }
    if (read === null && confinedNow()) return;
    setOfferSetupHeld(null);
    setTwoStepOffer(null);
  }, [setupCheck]);
  // A dialog of spec 7 closing because its work is done: the page is shown again, so focus goes to
  // its main heading (D-17, review E9).
  const closingToPage = useCallback(() => sessionNow.current?.kind === "signedIn" && sessionNow.current.twoStepSetupRequired !== true, []);

  // Leaving `ended` (or entering it) starts the dialog afresh. A reading to be made again, set as the dialog was entered,
  // stays.
  const endedNow = session?.kind === "ended";
  useEffect(() => {
    dialogInFlight.current = false;
    deferredCheck.current = null;
    setEndedCheckFailed(false);
    setListSignedIn(false);
    hasHadList.current = false;
    if (!endedNow) endedReread.current.drop();
    endedRereads.current = 0;
  }, [endedNow]);

  const applySetupState = useCallback(async (state) => {
    if (!live.current) return;
    if (state === "open" && !isSetupPath(location.pathname)) history.replaceState(null, "", SETUP_PATH);
    setSetup((current) => ({ state, attempt: (current?.attempt ?? 0) + 1 }));
    if (state === "closed" && !isSetupPath(location.pathname)) {
      const next = await readMarked(readSession);
      // Story 1.7 (D-5): a signed-in load of / (or /index.html) is a landing.
      applySession(withLanding(next, isLandingPath(location.pathname)));
      // Spec 7b: the load's read decides the page-open ping.
      if (live.current) decidePageOpen(next);
    }
  }, [applySession, decidePageOpen]);

  useEffect(() => {
    readSetupState().then(applySetupState);
  }, [applySetupState]);

  // D-16: when the tab becomes visible again, read the session again. Signed out shows the sign-in
  // page; another account reloads the app as that account; signed in from another tab opens the
  // app. A read that fails leaves the page as it is. At /invite and /reset (with or without a
  // trailing slash) another account is applied without a reload, which would lose the secret
  // (already gone from the address) and what was typed; at /invite the page's "You are signed in as"
  // notice follows it (pull request 12, round 1). The reset page takes no session and shows no such
  // notice (D-7: shown whatever the session).
  //
  // Story 1.6, spec 7a1 (E3; D-10): signed in, a read that finds the session signed out after the
  // person did something in the app moves the page to `ended`: the app stays mounted under the
  // session-ended dialog (never at /invite or /reset, story 1.4's D-4). In `ended`, the read waits while the
  // dialog's sign-in or second step is in flight and runs once it settles; the same account signed
  // in again (in another tab) closes the dialog, another account reloads, and signed out or a read
  // that cannot be checked changes nothing.
  //
  // Story 1.6, spec 7b (E4, E5; D-11): a message from another tab runs the same read, in any kind but
  // set-up (a visibility read does not run in `unknown`, as before). A `session-changed` message's
  // read acts as the visibility read, except that a move into `ended` posts nothing; a `signed-out`
  // message's read shows the full sign-in page when the session is gone, closes the dialog for the
  // same account, reloads for another, and shows "Sign-in cannot be checked" when it cannot be
  // checked; a page that holds work is kept under the dialog in place of either (version 6 story 2.3). A visibility read's own move into `ended` tells the other tabs. A page loaded hidden
  // sends its page-open ping after its first show's read answers signed in. Messages that come
  // while such a read runs do not start another: once it answers, it is read once more (the
  // confirming read when it answered signed out, ruling 1): however many came, they share that one
  // read, which starts after every one of them.
  // In `ended`, a read waits while the dialog's sign-in, second step or sign-out is in flight and
  // runs once it settles (`deferCheck`); on the full sign-in page it runs at once, under the
  // generation rule (orchestrator ruling of 2026-11-28).
  //
  // Signed in, while a refusal's read runs (E1, `sessionLost`), a message's read does not start: it
  // runs once that read has settled, however it ended, and every message that comes meanwhile
  // shares it. That includes a message's read the refusal's read retired. Started at once, the two
  // would retire each other's reads, each reading again, until the refusal gave up with its own
  // message while the session was live (decisions.md, dated note of 2026-11-29: "Claude, accepted
  // on Kevin's instruction"). The message's read still runs, so nothing it applies is lost. A
  // visibility read is not held back; one retired is not read again, as before, unless it crossed a
  // set-up's confirm (story 1.16, ruling 3): then it is read again.
  const checkSession = useCallback(async (source) => {
    const kind = sessionNow.current?.kind;
    if (kind !== "signedIn" && kind !== "signedOut" && kind !== "ended" && kind !== "unknown") return;
    if (kind === "unknown" && source === "visibility") return;
    if (kind === "ended" && readsWait()) {
      deferCheck(source);
      return;
    }
    const refusalRead = lostRead.current;
    if (refusalRead && kind === "signedIn" && source !== "visibility") {
      const waiting = afterRefusalRead.current;
      afterRefusalRead.current = strongerSource(waiting, source);
      if (!waiting) {
        const runWaiting = () => {
          const next = afterRefusalRead.current;
          afterRefusalRead.current = null;
          if (next && live.current) checkSessionNow.current?.(next);
        };
        refusalRead.then(runWaiting, runWaiting);
      }
      return;
    }
    const running = checkRun.current;
    if (running && source !== "visibility") {
      running.pending = strongerSource(running.pending, source);
      return;
    }
    // A newer visibility read takes over the one running, and what came while it ran.
    const run = { source: strongerSource(running?.source, source), pending: running?.pending ?? null };
    checkRun.current = run;
    const firstShow = source === "visibility" && kind === "signedIn" && firstShowPingDue({
      loadedHidden: pageOpen.current.loadedHidden, pageOpenSent: pageOpen.current.sent, visibilityState: document.visibilityState,
    });
    // `loadedHidden` is not cleared here: the page-open ping, once sent, rules out any other (a show
    // whose read is retired, taken over or cannot be checked leaves it for the next show).
    let leftOver = null;
    try {
      let confirmed = false;
      for (;;) {
        const seen = changedMessages.current;
        const startedAt = Date.now();
        // Each read gets a generation; a read that finishes after a newer one began, after the
        // sign-in page confirmed a sign-out (`sessionEnded`), or after a change of session began or
        // was applied (`sessionChanging`), is ignored, so an out-of-date answer never replaces a
        // newer one. So is one that finishes after the page changed kind.
        const sent = confirmHold.current.mark();
        const mine = ++sessionCheck.current;
        const next = await readMarked(readSession);
        if (!live.current || checkRun.current !== run) return;
        // Story 1.16, spec 4 (ruling 3): an answer to a read that crossed a set-up's confirm may come
        // from the cookie the confirm replaced, so it is never applied. While the confirm is still in
        // flight the read waits for it (`runSetupConfirm` runs it once it settles). Otherwise the
        // confirm has moved the generation, so the read is retired below and read again through
        // `leftOver`, a visibility read included.
        const crossedConfirm = confirmHold.current.crossed(sent);
        if (crossedConfirm && confirmHold.current.inFlight()) {
          discardedCheck.current = strongerSource(discardedCheck.current, strongerSource(run.source, run.pending));
          return;
        }
        if (mine !== sessionCheck.current || sessionNow.current?.kind !== kind) {
          // A message's read retired by a newer change is read again (it is never dropped); a
          // visibility read retired so is not, as before, unless it crossed a confirm.
          leftOver = strongerSource(run.source === "visibility" && !crossedConfirm ? null : run.source, run.pending);
          // A visibility read is not run again while a refusal's read runs: that read covers it.
          if (leftOver === "visibility" && lostRead.current) leftOver = null;
          return;
        }
        if (!confirmed && kind === "signedIn" && needsConfirmingRead({
          answer: next.kind, messagesBefore: seen, messagesNow: changedMessages.current, lastMessageAt: lastChangedAt.current, now: startedAt,
        })) {
          confirmed = true;
          run.source = strongerSource(run.source, run.pending);
          run.pending = null;
          continue;
        }
        if (run.pending) {
          run.source = strongerSource(run.source, run.pending);
          run.pending = null;
          continue;
        }
        if (next.kind === "signedIn" || next.kind === "signedOut") {
          sessionObserved.current += 1;
          lostSettled();
        }
        if (kind === "ended") {
          if (next.kind === "signedOut") {
            // Nobody is signed in, whatever a sign-in here made before.
            setListSignedIn(false);
            endedReread.current.drop();
            endedRereads.current = 0;
          } else if (next.kind !== "signedIn" && run.source !== "visibility") {
            endedReread.current.after(waitAfter(endedRereads.current++), () => checkSessionNow.current?.("session-changed"));
          }
        }
        applyChecked(run.source, kind, next, firstShow);
        return;
      }
    } finally {
      if (checkRun.current === run) checkRun.current = null;
      if (leftOver) checkSessionNow.current?.(leftOver);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs and functions that read refs only
  }, [applySession, endedFrom, enterEnded, pageOpened]);
  checkSessionNow.current = checkSession;

  /** Applies a read `checkSession` made in `kind`, started by `source`. */
  function applyChecked(source, kind, next, firstShow) {
    const previous = sessionNow.current;
    const sameAccount = next.kind === "signedIn" && previous?.accountId === next.accountId;
    const unchanged = previous?.kind === next.kind && previous?.accountId === next.accountId && !sessionShownDiffers(previous, next);
    // A conclusive signed-out answer drops the last sign-in's notice and offer, whether or not it
    // changes what is shown (pull request 23, review round 1).
    if (next.kind === "signedOut") dropSignInInfo();
    if (source === "signed-out" && (kind === "signedIn" || kind === "ended")) {
      if (next.kind === "signedIn" && !sameAccount && !isLinkPath(location.pathname)) { reloadAs(next.accountId); return; }
      // Version 6 story 2.3 (E03-REQ-05): signed out elsewhere, or not to be checked after it, a page that holds work
      // stays as it is under the session-ended dialog. Nothing is posted: the other tab did this.
      if (next.kind !== "signedIn" && heldWork.holds()) {
        if (previous?.kind === "signedIn") applySession(endedAs(previous, next));
        // Not to be checked: read again, as the list is withheld until a reading says.
        if (next.kind !== "signedOut") endedReread.current.after(waitAfter(endedRereads.current++), () => checkSessionNow.current?.("session-changed"));
        return;
      }
      if (!unchanged) applySession(next);
      if (firstShow && next.kind === "signedIn") pageOpened();
      return;
    }
    if (next.kind !== "signedIn" && next.kind !== "signedOut") return;
    if (kind === "ended") {
      if (next.kind !== "signedIn") return;
      if (!sameAccount) { reloadAs(next.accountId); return; }
      applySession(next);
      return;
    }
    if (kind === "signedOut" || kind === "unknown") {
      if (!unchanged) applySession(next);
      return;
    }
    // Accounts are told apart by their identifier, never their name (story 1.4, CAP-9).
    if (next.kind === "signedIn" && !sameAccount && !isLinkPath(location.pathname)) {
      reloadAs(next.accountId);
      return;
    }
    const ended = endedFrom(previous, next);
    if (ended) {
      if (source === "visibility") enterEnded(ended);
      else applySession(ended);
      return;
    }
    if (!unchanged) applySession(next);
    if (firstShow && next.kind === "signedIn") pageOpened();
  }

  const signedState = session?.kind;
  useEffect(() => {
    if (signedState !== "signedIn" && signedState !== "signedOut" && signedState !== "ended") return undefined;
    function visible() {
      if (document.visibilityState === "visible") checkSessionNow.current?.("visibility");
    }
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [signedState]);

  // One subscription to the module's one channel (spec 7b); a message this tab posted never comes
  // back to it.
  useEffect(() => subscribeSessionChanges((kind) => {
    // Nothing is done for an account on a reading sent before this (account/sessionFor.js).
    sessionFor.current.changeSaid();
    // E5 (spec 8): another tab's confirmed deliberate sign-out drops this tab's pending input at
    // once, before the read and whatever it finds; it is never written back.
    if (kind === "signed-out") {
      signedOutMessages.current += 1;
      // Version 6 story 2.3 (E03-REQ-23): the page's account may have chosen to sign out, so nothing of its edits is written
      // until a reading sent after this finds it signed in. One under way is not joined.
      pageAccount.current.signedOut();
      forgetSessionRead();
      dropPending();
    }
    if (kind === "session-changed") {
      changedMessages.current += 1;
      lastChangedAt.current = Date.now();
      // A read sent before this says nothing of after it, and is not joined.
      forgetSessionRead();
    }
    checkSessionNow.current?.(kind);
  }), [dropPending]);

  // One element for both waits, so its delay and line carry from the first read to the second.
  if (setup === null) return <Opening/>;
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
    return <Lazy page="invitation"><InvitationPage secret={invitationSecret()} session={session} runSetupConfirm={runSetupConfirm}/></Lazy>;
  }
  // The reset page likewise shows before, and whatever, the session read (story 1.11, D-7).
  if (isResetPath(location.pathname)) {
    return <Lazy page="reset"><ResetPasswordPage secret={resetSecret()}/></Lazy>;
  }
  // The recovery page likewise shows before, and whatever, the session read (story 1.13, D-9).
  if (isRecoverPath(location.pathname)) {
    return <Lazy page="recovery"><RecoverPage/></Lazy>;
  }
  if (session === null) return <Opening/>;
  const setupLine = setupNotice !== null && setupNotice.accountId === session.accountId ? setupNotice.line : null;
  return (
    <>
    <Signed
      session={session}
      confined={pageConfined}
      isSetupDue={isSetupDue}
      setupUndrawn={setupUndrawn}
      claim={claim}
      onRetryClaim={claimFor}
      onLandingUsed={landingUsed}
      // The sign-in reply carries no role, so the session is read once for the role and the rest of the
      // session (story 1.4, CAP-9; review finding 29). Signed out shows the sign-in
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
      onWork={workChanged}
      onRetry={retriedFromPage}
      onKeeper={heldWork.provide}
      // Version 6 story 2.3, story 6: shown to the account of the page alone, while the page shows it signed in (INV-1):
      // not under the session-ended dialog, nor where the session must set up two-step verification first.
      keptOffers={session.kind === "signedIn" || session.kind === "ended" ? {
        watch: keptWatch.current, accountId: session.accountId, forAccount: (options) => sessionFor.current.run(session.accountId, options),
        isShown: session.kind === "signedIn" && !pageConfined && session.twoStepSetupRequired !== true,
      } : null}
      // Spec 7b: the app's deliberate openings send the use ping; its own token rotations are told
      // to the other tabs.
      onDeliberateOpening={deliberateOpening}
      onSessionRotated={sessionRotated}
      runSetupConfirm={runSetupConfirm}
      ended={{
        notice: setupLine,
        checkFailed: endedCheckFailed,
        hasNoList: isListSignedIn || isSessionInDoubt || endedCheckFailed || unkept > 0,
        unkept,
        onDiscard: () => pageAccount.current.discard(),
        onRecheck: signedInAgain,
        onSignedIn: signedInAgainFromDialog,
        onMaybeSignedIn: maybeSignedIn,
        // No path in the dialog reloads, except as another account (D-10, D-13; E10 in `ended`).
        onSessionEnded: sessionEndedFromDialog,
        onSessionChanging: sessionChanging,
        onSignedOut: signedOut,
        onInFlight: dialogBusy,
        // The dialog closes because the session is signed in again (as the same account).
        closingSignedIn: () => sessionNow.current?.kind === "signedIn",
      }}
      pending={{
        input: {
          value: pending && pending.accountId === session.accountId ? pending.value : null,
          changed: pendingChanged, saved: pendingSaved, discarded: pendingDiscarded, shown: pendingShown,
        },
        offer: offer && offer.accountId === session.accountId ? { onReview: reviewOffer, onDiscard: discardOffer } : null,
        myAccountRequest,
        signOut: signOutPending.current,
      }}
    />
    {/* Story 1.11, spec 7 (D-17): over the page, keyed by the account, so another account starts afresh. */}
    {setupShown && (
      <QuietBoundary onFailed={setupNotDrawn}>
        <TwoStepRequiredDialog
          key={session.accountId} accountId={session.accountId} onWrongAccount={accountChanged} onCheck={setupCheck} onHold={holdSetup} onMayBeOn={(line) => setupMayBeOn(session.accountId, line)} onSessionLost={sessionLost} onSessionChanging={sessionChanging}
          runSetupConfirm={runSetupConfirm}
          onSignedOut={signedOut} pendingSignOut={signOutPending.current} closingDone={closingToPage}
        />
      </QuietBoundary>
    )}
    {/* Spec 7 (D-14): story 1.5's offer, over the page the sign-in reached, before it is used. */}
    {offerShown && (
      <QuietBoundary onFailed={continueFromOffer}>
        <TwoStepOfferDialog
          accountId={session.accountId} onWrongAccount={accountChanged} state={twoStepOffer} onContinue={continueFromOffer} onDone={doneFromOffer} onHold={holdOfferSetup} onMayBeOn={(line) => setupMayBeOn(session.accountId, line)}
          onSessionLost={sessionLost} runSetupConfirm={runSetupConfirm} closingDone={closingToPage}
        />
      </QuietBoundary>
    )}
    {/* After the page, so its Dismiss comes after the page's own controls in focus order. Spec 7
        (D-6): only once neither the offer nor the set-up-only dialog is due. */}
    <ResetNotice
      notice={ownSignInInfo && !setupShown && dueOffer === null ? resetNotice : null}
      line={session.kind === "signedIn" && !setupShown && dueOffer === null ? setupLine : null}
      onDismiss={setupLine ? dismissSetupNotice : dismissResetNotice}
    />
    </>
  );
}

// Story 1.6, spec 8 (D-14): pending-input entries 7 days old or more, malformed or dated in the
// future are removed at every page load, whatever the session, before anything is read or drawn.
purgePending({ storage: pageStorage(), now: () => Date.now() });
// Version 6 story 2.3 (E03-REQ-28): so are the kept edits of any account.
purgeKept({ storage: pageStorage(), now: () => Date.now() });
// SCRUM-321: the notice and offer handed across a reload leave storage at every page load too.
const handedOver = takeSignInHandover({ storage: tabStorage(), now: Date.now() });

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Start />
  </React.StrictMode>,
);
