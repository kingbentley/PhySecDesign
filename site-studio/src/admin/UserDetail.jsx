import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { USERS_PATH, projectAdminPath } from './administrationAddress.js';
import { REFUSALS } from '../../shared/refusal.ts';
import {
  DETAIL_MESSAGES as TEXT, SECURITY_MESSAGES as SEC, USERS_MESSAGES, emailUnchanged, linkExpiryText, mergeEntry, notSaved, readDetail,
  sendAccountChange, sendSecurityChange, twoStepState, waitingText,
} from './usersClient.js';
import { RoleChip, StateChip, TwoStepChip } from './UsersTable.jsx';
import { ResetLinkPanel } from './ResetLinkPanel.jsx';
import { checkInviteFields } from './invitationRules.js';
import { AccessTokenList, CreatedText, RevokedText } from '../account/AccessTokenList.jsx';
import { focusStayed } from './focusStayed.js';
import { useRoleLost } from './RoleLost.jsx';

// A user's detail (S-30; story 1.10, spec 6; CAP-4, CAP-6; D-1, D-5, D-10, D-15, D-17 to D-20), at
// /administration/users/<id>, drawn by AdministrationPage in place of the table. It reads the person
// with `accountDetail` (so an account beyond the table's cap opens too) and shows the name as its
// heading, "Back to Users", the chips, the memberships (D-5), and the controls by state (D-20): Name
// (Save name), Installation role (Change role) and Account (Deactivate, or Reactivate when
// deactivated); spec 7 adds Email (Change email, both states) and Sessions (Sign out everywhere, an
// active account only).
//
// A role change, Deactivate, an email change and Sign out everywhere ask first in an inline step
// (D-15): focus moves to the step's heading as it appears (a layout effect, deferred row A7), and
// Cancel returns focus to its control by script (WebKit does not focus a pressed button). On one's
// own account the step adds its sentence. Rename and Reactivate act at once. An email equal to the
// stored one (trimmed, lower case) opens no step and sends nothing (D-18). Each change sends the
// version read (sign out everywhere none, D-16); a success updates the person from the bare entry
// (`mergeEntry` keeps the read's other fields), shows its status line and moves focus there by
// script; one on the signed-in account brings the session read (the menu's name and role). After an
// email change or a sign out everywhere the person and the Users read are read again; on one's own
// account they are not, as that session has ended too (the reply has cleared its cookie, SCRUM-307):
// the session read finds it ended and brings the session-ended dialog.
//
// The last administrator (D-19): when the person is an active administrator and the Users read's
// `activeAdministrators` (the page's read, passed in) is 1, Change role and Deactivate are
// aria-disabled, still focusable, with the reason beside each (aria-describedby); the server's
// `last_administrator` stays the guard. While that read is out, or once it has failed (SCRUM-308), the
// count is not known: an active administrator's two controls are aria-disabled with a line saying so,
// after a failure with Try again, which reads Users again and leaves focus on the control.
//
// Before anything is sent (SCRUM-308), an empty or unusable name or email is said on the section's
// line, the field marked invalid and focused, by the invite panel's own check and wording.
//
// Loading and arrival (SCRUM-308): while the person is read the page says so. Opened from the Users
// table in the page (`arrived`), focus goes to that line and then to the person's heading, or to the
// failure's Try again or Back to Users, unless it was moved elsewhere meanwhile.
//
// Outcomes (D-17, D-18): every refusal keeps what was typed and is never sent again; its line ("Not
// saved: …") is shown in the control's section; an email refusal also marks the Email field invalid
// until it is edited (D-18). `administrator_only` and `account_changed` bring the session read;
// `user_changed` offers Read again, which reads the person and keeps what was typed; a lost session
// goes to story 1.9's D-10 (the page's session read). After no answer the person is read again at
// once, and no change is sent until a read has answered (the change may have landed): a press before
// then reads instead of sending, and once that read answers the section says so (wording.md), so
// the press never ends silently; a step's Confirm keeps the step open meanwhile (whole-story review,
// finding 1). A refused name marks the Name field invalid as a refused email marks Email (finding 9).
// A read in place refreshes a field the person has not edited, a step that no longer fits the person
// read closes, and a success leaves a field edited meanwhile as it is (pull request 21, round 1).
//
// Story 1.11, spec 5 (D-2, D-3, D-10 to D-13, D-15, D-19, D-20, D-28): the header adds the two-step
// chip, and two sections sit between Sessions and Account. Password: Issue a reset link (with its
// hint) acts at once and shows the link panel (`ResetLinkPanel.jsx`), with focus on the link (a waiting
// link without its panel is said to have an address that cannot be shown again, and after a lost reply
// whose link a read finds under one's own name, that its address was never received; SCRUM-322); the
// link is held only in this component, so leaving the page drops it (D-12); while the person read
// knows a live link, "A reset link is waiting, expires ‹date›." with Cancel, which acts at once; a
// deactivated person shows only the reactivate line; on one's own account the My account line takes
// Issue's place (D-28). Two-step verification: the chip, "Required by an administrator." while
// the account's own flag is set and "Required for everyone in Settings." while the setting is on
// (story 1.16, D-10; both when both), Reset two-step verification (two-step on; on one's own account the My account line
// instead) and Require two-step verification (confirmed in a step; on one's own account offered only
// with two-step on, D-15) or Remove the requirement (at once). Each sends as the other changes do,
// with story 1.10's outcomes; after a success the status line takes focus (Issue: the link field)
// and the person and Users are read again, held like a change; `link_gone` on Cancel reads them again
// too (review E23). The single status line under the header is "the section's status line".
//
// Story 1.12, spec 4 (D-10, Kevin's; D-18; deferred entries 932 (row I5) and 1003 (row I7)): an administrator's detail
// says "All projects, as an administrator." and names their memberships; the demotion step adds what
// they keep, from this detail's read; each membership's project name links to its members page; and
// the focus effect moves nothing while a dialog is open.
//
// Story 1.19, build 12 (D-3, D-21; criterion 21): Access tokens, between Sessions and Password, or directly before
// Account for a deactivated person: the person's tokens as the read lists them, drawn by the part My account shares,
// each active one with Revoke, which asks in a step and is sent as the two-step changes are. Its reply's entry is shown
// at once; `access_token_not_found` is handled as `link_gone`; the line after no answer has Read again beside it. The
// step closes once a read shows its token gone or ended. There is no way here to make a token for someone else. After
// Deactivate the person is read again, as their tokens were revoked with it. On one's own detail the empty list, the
// list's name and Revoke's text speak to the person themselves (build 12b).
//
// Deferred row R14: when a read installs a person whose role or active state differs from the Users
// read's entry for them (`usersEntry`), Users is read again, unless it was already asked for that
// version, and until the two agree the last administrator's check is not applied, so an older count
// never disables the controls.

const NO_LINES = { name: null, email: null, role: null, sessions: null, tokens: null, password: null, twoStep: null, account: null };

/** The section each confirmation step belongs to, where its lines are shown. */
const STEP_SECTIONS = { role: 'role', deactivate: 'account', email: 'email', signOut: 'sessions', twoStepReset: 'twoStep', require: 'twoStep', tokenRevoke: 'tokens' };

/** Where focus goes once a section's line goes after a read: its field (Name, Email), its own heading (Access tokens) or the person's. */
function readAgainFocus(section) {
  if (section === 'name') return 'nameField';
  if (section === 'email') return 'emailField';
  if (section === 'tokens') return { control: 'tokens' };
  return 'heading';
}

/** Whether `person` has the token `tokenId`, still active by the server's word. */
const hasActiveToken = (person, tokenId) => person.accessTokens.some((token) => token.id === tokenId && token.state === 'active');

/**
 * For a change that raises no version (Issue, Cancel, two-step Reset, D-3; Revoke), a check of whether a
 * person read shows the state the change asked for: a waiting link other than the one `person` had
 * (Issue), no waiting link with the cancelled id (Cancel), two-step off (Reset), the token no longer
 * active (Revoke). Null for the other changes, whose version tells (whole-story review, finding 15).
 * Story 1.17 (D-28): only a link an administrator issued shows an Issue was done; an emailed link
 * (`issuedBy` null), which the person can ask for meanwhile, never does.
 */
function landedCheck(change, person, extra) {
  if (change === 'resetLink') {
    const before = person.resetLink?.linkId ?? null;
    return (read) => Boolean(read.resetLink) && typeof read.resetLink.issuedBy === 'string' && read.resetLink.linkId !== before;
  }
  if (change === 'resetLinkCancel') return (read) => read.resetLink?.linkId !== extra.linkId;
  if (change === 'twoStepReset') return (read) => !read.twoStep;
  if (change === 'tokenRevoke') return (read) => !hasActiveToken(read, extra.tokenId);
  return null;
}

/**
 * A section's line (`{ message, readAgain, field, notice, noAnswer }`), beside its control; Read again after
 * `user_changed`, after a Revoke without an answer, and kept when that reading fails; `notice` for a
 * line that refuses nothing (the unchanged email), which is a status, not an alert. `noAnswer`: no reply
 * told whether the change was made; a read that finds it made clears the line, or, for an Issue whose
 * link is under this administrator's name, puts in its place the line that the link's address never came,
 * with `madeLink` that link's id: it goes once a read finds another link or none. `id` lets a field a
 * line names be described by it.
 * `notices` keeps the status in the page, empty and out of the layout, so that a notice put in it is announced.
 */
function Line({ line, lineRef, id, onReadAgain, notices = false }) {
  const role = useRoleLost();
  const notice = line?.notice ? line : null;
  return (
    <>
      {notices && (
        <div className={notice ? 'user-detail-line notice' : 'sr-only'}>
          <p role="status" ref={notice ? lineRef : undefined} tabIndex={-1} className="ui-focus-target">{notice?.message}</p>
        </div>
      )}
      {line && !notice && (
        <div className="user-detail-line">
          <p role="alert" ref={lineRef} id={id} tabIndex={-1} className="ui-focus-target">{line.message}</p>
          {line.readAgain && <button type="button" className="ui-button ui-button-secondary users-button secondary" {...role.button()} onClick={onReadAgain}>{TEXT.readAgain}</button>}
        </div>
      )}
    </>
  );
}

/** An inline confirmation step (D-15), a group named by its question, which is its heading; `text.created`, if given, stands before the detail and describes the heading; `text.cancel` words its second button, "Cancel" unless given. */
function Step({ text, self, headingRef, onConfirm, onCancel }) {
  const role = useRoleLost();
  const headingId = useId();
  const createdId = useId();
  return (
    <div role="group" aria-labelledby={headingId} className="user-detail-step">
      <h4 id={headingId} ref={headingRef} tabIndex={-1} aria-describedby={text.created ? createdId : undefined} className="ui-focus-target">{text.question}</h4>
      {text.created && <p id={createdId}>{text.created}</p>}
      <p>{text.detail}</p>
      {text.kept && <p className="user-detail-kept">{text.kept}</p>}
      {self && <p className="user-detail-self">{self}</p>}
      <div className="user-detail-step-actions">
        <button type="button" className="ui-button ui-button-primary users-button" {...role.button()} onClick={onConfirm}>{text.confirm}</button>
        <button type="button" className="ui-button ui-button-secondary users-button secondary" onClick={onCancel}>{text.cancel ?? TEXT.cancel}</button>
      </div>
    </div>
  );
}

/**
 * Each membership as "‹project› — ‹role›" (story 1.10's item), the project's name a link to its
 * members page (story 1.12, D-18); the text is unchanged.
 */
function MembershipList({ projects }) {
  return (
    <ul>
      {projects.map((project) => (
        <li key={project.id}>
          <a href={projectAdminPath(project.id)}>{project.name}</a>{` — ${TEXT.memberRoles[project.role] ?? project.role}`}
        </li>
      ))}
    </ul>
  );
}

/**
 * The memberships (story 1.10's D-5; story 1.12's D-10, Kevin's): for an administrator "Projects: All
 * projects, as an administrator." and then "Member of:" with each membership, or "Member of: no
 * project."; for a standard user None, or each project with its role.
 */
function Memberships({ person }) {
  if (person.role === 'administrator') {
    return (
      <div className="user-detail-projects">
        <p>{TEXT.projects} {TEXT.allProjectsAdministrator}</p>
        {person.projects.length === 0
          ? <p>{TEXT.memberOfNone}</p>
          : (
            <>
              <p>{TEXT.memberOf}</p>
              <MembershipList projects={person.projects}/>
            </>
          )}
      </div>
    );
  }
  if (person.projects.length === 0) return <p className="user-detail-projects">{TEXT.projects} {USERS_MESSAGES.noProjects}</p>;
  return (
    <div className="user-detail-projects">
      <p>{TEXT.projects}</p>
      <MembershipList projects={person.projects}/>
    </div>
  );
}

/**
 * `userId` is the address's id; `account` the session's `{ accountId, name, role }`;
 * `activeAdministrators` the Users read's count, or null while the page has none; `onCountMayChange`
 * reads Users again after a change of role or state; `refresh` rises when the session-ended dialog
 * closes as the same account, or the set-up-only dialog closes (story 1.11), to read the person
 * again; `standardOnly` is the standard user's text; `usersEntry` is the Users read's entry for this
 * person, or null (not read, or beyond its cap); `countState` is 'loading' or 'failed' while the page
 * has no count for that reason, else null, and `onCountAgain` reads Users again; `arrived` is whether
 * the page was reached without a load.
 */
export function UserDetail({ userId, account, activeAdministrators, usersEntry = null, countState = null, onCountAgain, arrived = false, onCountMayChange, onSessionLost, onAccountChanged, refresh = 0, standardOnly }) {
  // { state: 'loading' } | { state: 'failed', message } | { state: 'notFound', message } | { state: 'adminOnly' } | { state: 'loaded' }
  const [view, setView] = useState({ state: 'loading' });
  const [person, setPerson] = useState(null);
  const [nameValue, setNameValue] = useState('');
  const [emailValue, setEmailValue] = useState('');
  const [status, setStatus] = useState('');
  const [lines, setLines] = useState(NO_LINES);
  const [confirm, setConfirm] = useState(null); // null | 'role' | 'deactivate' | 'email' | 'signOut' | 'twoStepReset' | 'require' | 'tokenRevoke'
  // The token Revoke's step asks about, `{ id, name, createdAt }` as listed when it was pressed; the ref for a read to compare with.
  const [askedToken, setAskedToken] = useState(null);
  const askedTokenNow = useRef(null);
  const [sending, setSending] = useState(false);
  // The reset link just issued, `{ link, expiresAt, linkId, name }`, held only here (D-12).
  const [linkResult, setLinkResult] = useState(null);
  // The person as last installed and the open step (with the role it was opened on), kept as refs
  // so a read can compare against them as it answers (pull request 21, round 1, findings 1 and 2).
  const personNow = useRef(null);
  const stepNow = useRef(null);
  const stepRole = useRef(null);
  const inFlight = useRef(false);
  // After no answer, true until a read of the person has answered (D-18).
  const mustRead = useRef(false);
  // Deferred row R12 (story 1.11, spec 5; read as the orchestrator ruled, Claude, accepted on Kevin's
  // instruction, 2026-12-05): the no-answer line shown, `{ section, version, landed }` with the
  // version the change was sent with. A read that answers with another version shows the change
  // landed, so the line, no longer true, is cleared; with the same version it stays. Issue, Cancel,
  // two-step Reset and Revoke raise no version (D-3): for them `landed(person)` alone decides, whether the
  // read shows the state the change asked for (whole-story review, finding 15); another version is then
  // someone else's change (story 1.19, build 12).
  const noAnswerLine = useRef(null);
  const live = useRef(true);
  const generation = useRef(0);

  const headingRef = useRef(null);
  const statusRef = useRef(null);
  const stepHeadingRef = useRef(null);
  const nameFieldRef = useRef(null);
  const emailFieldRef = useRef(null);
  const emailButton = useRef(null);
  const roleButton = useRef(null);
  const signOutButton = useRef(null);
  const accountButton = useRef(null);
  const retryButton = useRef(null);
  const loadingLine = useRef(null);
  const backLink = useRef(null);
  const standardArea = useRef(null);
  const resetButton = useRef(null);
  const requireButton = useRef(null);
  const linkFieldRef = useRef(null);
  const tokensHeadingRef = useRef(null);
  const revokeButtons = useRef(new Map());
  const lineRefs = {
    name: useRef(null), email: useRef(null), role: useRef(null), sessions: useRef(null), tokens: useRef(null), password: useRef(null), twoStep: useRef(null), account: useRef(null),
  };
  const headingId = useId();
  const nameHeadingId = useId();
  const emailHeadingId = useId();
  const emailLineId = useId();
  const nameLineId = useId();
  const roleHeadingId = useId();
  const sessionsHeadingId = useId();
  const tokensHeadingId = useId();
  const accountHeadingId = useId();
  const roleReasonId = useId();
  const accountReasonId = useId();
  const passwordHeadingId = useId();
  const twoStepHeadingId = useId();
  const issueHintId = useId();
  const waitingId = useId();

  // Where focus goes once the next view is drawn (deferred row A7: a layout effect, as it appears).
  const focusAfter = useRef(null);
  const [, setFocusRequest] = useState(0);
  const requestFocus = useCallback((target) => {
    focusAfter.current = target;
    setFocusRequest((count) => count + 1);
  }, []);

  const sessionLostNow = useRef(onSessionLost);
  sessionLostNow.current = onSessionLost;
  const accountChangedNow = useRef(onAccountChanged);
  accountChangedNow.current = onAccountChanged;
  // While the role is lost (SCRUM-274) nothing is sent, and no read that would be refused is started.
  const role = useRoleLost();
  const lostNow = useRef(role.lost);
  lostNow.current = role.lost;
  // The signed-in name, for a read to compare with: a ref, so that a new name does not read the person afresh.
  const ownName = useRef(account.name);
  ownName.current = account.name;
  const countMayChangeNow = useRef(onCountMayChange);
  countMayChangeNow.current = onCountMayChange;
  const usersEntryNow = useRef(usersEntry);
  usersEntryNow.current = usersEntry;
  // The person (id and version) a Users read was last asked for, by R14 or after a change made here: R14
  // does not ask for that version again.
  const usersAskedFor = useRef(null);

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  /** Opens step `kind` (or closes the step, null), noting the role a role step was opened on. */
  const setStep = useCallback((kind) => {
    stepNow.current = kind;
    stepRole.current = kind === 'role' ? personNow.current?.role ?? null : null;
    setConfirm(kind);
  }, []);

  /**
   * Installs a person read. The first read (and Try again) fills both fields; a read in place
   * refreshes a field that still holds the value stored before it and keeps one holding an unsaved
   * edit, so an untouched field cannot send back an older value (pull request 21, round 1, finding
   * 1); a field typed back to exactly the stored value counts as untouched. A step that no longer
   * fits the person closes: Deactivate or Sign out everywhere for a person now deactivated, a role
   * step whose role changed since it opened, Revoke for a token gone or ended; focus inside
   * it goes to the section's control (Access tokens' heading), unless the caller places focus itself (`stepFocus` false: Confirm's read, which focuses its line)
   * (finding 2).
   */
  const install = useCallback((next, inPlace, stepFocus = true) => {
    const before = personNow.current;
    personNow.current = next;
    setPerson(next);
    if (inPlace && before) {
      setNameValue((value) => (value === before.name ? next.name : value));
      setEmailValue((value) => (value === before.email ? next.email : value));
    } else {
      setNameValue(next.name);
      setEmailValue(next.email);
    }
    // Deferred row R14: a person whose role or active state differs from the Users read's entry has
    // the Users read run again (once per version, and not for one a change made here asked for), so the
    // last administrator's check uses a count that knows of them.
    const entry = usersEntryNow.current;
    const asked = `${next.id}:${next.version}`;
    if (entry && entry.id === next.id && (entry.role !== next.role || entry.active !== next.active) && usersAskedFor.current !== asked) {
      usersAskedFor.current = asked;
      countMayChangeNow.current?.();
    }
    // The link panel goes once a read no longer finds its link waiting (used, cancelled, replaced,
    // or dropped by a deactivation), so it never offers a link that no longer works.
    setLinkResult((shown) => (shown && next.resetLink?.linkId !== shown.linkId ? null : shown));
    // So does the line that a link waits under one's name, its address never received (SCRUM-322).
    setLines((current) => (current.password?.madeLink && next.resetLink?.linkId !== current.password.madeLink ? { ...current, password: null } : current));
    const open = stepNow.current;
    const fits = open === null
      || (open === 'role' && next.role === stepRole.current)
      || ((open === 'deactivate' || open === 'signOut') && next.active)
      || open === 'email'
      // A two-step reset needs two-step on; a Require step closes once the person is required.
      || (open === 'twoStepReset' && next.twoStep)
      || (open === 'tokenRevoke' && hasActiveToken(next, askedTokenNow.current?.id))
      || (open === 'require' && !next.twoStepRequired && (next.id !== account.accountId || next.twoStep));
    if (fits) return;
    const focusWasInStep = Boolean(stepHeadingRef.current?.parentElement?.contains(document.activeElement));
    setStep(null);
    if (focusWasInStep && stepFocus) {
      let control = 'account';
      if (open === 'role') control = 'role';
      else if (open === 'twoStepReset' || open === 'require') control = 'twoStep';
      else if (open === 'tokenRevoke') control = 'tokens';
      requestFocus({ control });
    }
  }, [requestFocus, setStep, account.accountId]);

  /**
   * Reads the person. The first read (and Try again) replaces the view with its outcome; a read again
   * (`inPlace`: Read again, after no answer, after the session-ended dialog) keeps the detail and what
   * was typed, and shows a failure as the section's line (`keepLine`: a line already shown, the
   * no-answer one, is kept instead). A read made out of date by a newer read or a saved change shows
   * nothing, but still passes on a sign-out or a refusal of access. Answers the person read, or null.
   */
  const read = useCallback(async ({ inPlace = false, section = null, keepLine = false, stepFocus = true } = {}) => {
    if (inPlace && lostNow.current) return null;
    const mine = ++generation.current;
    const outcome = await readDetail(userId);
    if (!live.current) return null;
    // A read made out of date by a newer read or a saved change (pull request 21, round 2, finding
    // 1) installs nothing and shows nothing, but still passes on a sign-out or a refusal of access:
    // those are about this browser's session, not the person, and a newer read may never come
    // (round 3). A newer read or change that meets the same refusal passes it on as well, which is
    // harmless: refusals share one session read, and the session-ended dialog is raised once.
    const current = () => live.current && mine === generation.current;
    if (outcome.kind === 'detail') {
      if (!current()) return null;
      mustRead.current = false;
      install(outcome.person, inPlace, stepFocus);
      const pending = noAnswerLine.current;
      if (pending && (pending.landed ? pending.landed(outcome.person) : pending.version !== outcome.person.version)) {
        noAnswerLine.current = null;
        // Focus on the line, or on its Read again, moves as Read again moves it.
        const focused = Boolean(lineRefs[pending.section].current?.parentElement.contains(document.activeElement));
        // An Issue shown done (SCRUM-322): the line stays, saying that the link was made and that its
        // address never came; `install` takes it away with its link.
        // Only for a link under this administrator's name: another's says nothing of the press.
        const made = pending.issued && outcome.person.resetLink.issuedBy === ownName.current
          ? { message: SEC.madeNotReceived, madeLink: outcome.person.resetLink.linkId } : null;
        setLines((lines) => (lines[pending.section]?.noAnswer ? { ...lines, [pending.section]: made } : lines));
        if (focused && !made) requestFocus(readAgainFocus(pending.section));
      }
      if (!inPlace) setView({ state: 'loaded' });
      return outcome.person;
    }
    if (outcome.kind === 'adminOnly') accountChangedNow.current?.();
    if (outcome.kind === 'accountChanged') accountChangedNow.current?.();
    let lost = null;
    if (outcome.kind === 'signedOut') {
      lost = await (sessionLostNow.current?.(outcome.message) ?? Promise.resolve(null));
    }
    if (!current()) return null;
    if (inPlace) {
      // A read made for a change: a refusal is worded as that change's (D-17, D-18); the person
      // not found is account_not_found's own message, as the detail says it (wording.md).
      let message = TEXT.loadFailed;
      if (outcome.kind === 'adminOnly') message = TEXT.accessChanged;
      else if (outcome.kind === 'accountChanged') message = notSaved(REFUSALS.account_changed.message);
      else if (outcome.kind === 'notFound') message = outcome.message;
      else if (outcome.kind === 'signedOut') message = lost;
      // A read that failed to load can be tried again: the line keeps the Read again it had. In place of the no-answer
      // line, any line keeps its mark too, so that a later read that finds the change landed clears it.
      const again = message === TEXT.loadFailed;
      if (message && section && !keepLine) {
        setLines((current) => ({ ...current, [section]: { message, readAgain: again && current[section]?.readAgain, noAnswer: current[section]?.noAnswer } }));
      }
      return null;
    }
    if (outcome.kind === 'notFound') setView({ state: 'notFound', message: outcome.message });
    else if (outcome.kind === 'adminOnly') setView({ state: 'adminOnly' });
    else setView({ state: 'failed', message: lost ?? TEXT.loadFailed });
    return null;
  }, [userId, install, requestFocus]);

  useEffect(() => { read(); }, [read]);

  // The session-ended dialog closed over the page as the same account: the person is read again; a
  // read that fails then says so beside the name, the first control.
  const seenRefresh = useRef(refresh);
  useEffect(() => {
    if (refresh === seenRefresh.current) return;
    seenRefresh.current = refresh;
    // A focused Try again goes with what answers (SCRUM-308): the page's is taken as pressed, and the
    // administrator count's gives focus to its control, as its press does.
    const counted = document.activeElement?.dataset.countControl;
    if (counted) requestFocus({ control: counted });
    if (retryButton.current && document.activeElement === retryButton.current) retry();
    else if (view.state === 'loaded') read({ inPlace: true, section: 'name' });
    else read();
  }, [refresh, view.state, read, requestFocus]);

  useLayoutEffect(() => {
    const target = focusAfter.current;
    if (!target) return;
    // Never behind an open dialog (My account, the session-ended dialog, a dialog over the page): the
    // request is dropped, and the dialog sets focus when it closes, as AdministrationPage's effect
    // does (story 1.12, spec 4; deferred entry 1003 (row I7)).
    if (document.querySelector('[aria-modal="true"]')) {
      focusAfter.current = null;
      return;
    }
    let element = null;
    if (target === 'heading') element = headingRef.current;
    else if (target === 'loading') element = loadingLine.current;
    else if (target === 'back') element = backLink.current;
    else if (target === 'standard') element = standardArea.current;
    else if (target === 'retry') element = retryButton.current;
    else if (target === 'status') element = statusRef.current;
    else if (target === 'step') element = stepHeadingRef.current;
    else if (target === 'nameField') element = nameFieldRef.current;
    else if (target === 'emailField') element = emailFieldRef.current;
    else if (target === 'linkField') element = linkFieldRef.current;
    else if (target.line) element = lineRefs[target.line].current;
    // Read again failed: its button, by script since WebKit does not focus a pressed button, or a refusal's line.
    else if (target.again) element = lineRefs[target.again].current?.parentElement.querySelector('button') ?? lineRefs[target.again].current;
    else if (target.control === 'tokens') element = tokensHeadingRef.current;
    else if (target.control === 'twoStep') element = requireButton.current ?? resetButton.current;
    else if (target.control) element = (target.control === 'role' ? roleButton : accountButton).current;
    // A request whose element this view does not have (a control its section no longer draws) is
    // dropped, so it cannot fire on a later view.
    focusAfter.current = null;
    element?.focus();
    // A field already focused (Issue again, in WebKit) gets no focus event: the new link is selected here.
    if (target === 'linkField') linkFieldRef.current?.select();
  });

  // Opened in the page, or read again by Try again (SCRUM-308): focus on the loading line, then on
  // what replaces it. The line's going leaves focus on the body; focus moved elsewhere meanwhile is left.
  const arriving = useRef(arrived);
  useLayoutEffect(() => {
    if (arrived) requestFocus('loading');
  }, [arrived, requestFocus]);
  useLayoutEffect(() => {
    if (view.state === 'loading' || !arriving.current) return;
    arriving.current = false;
    if (!focusStayed()) return;
    let target = 'back';
    if (view.state === 'loaded') target = 'heading';
    else if (view.state === 'failed') target = 'retry';
    else if (view.state === 'adminOnly') target = 'standard';
    requestFocus(target);
  }, [view.state, requestFocus]);

  async function retry() {
    if (role.lost) return;
    // The pressed button goes: the loading line holds focus while the person is read (SCRUM-308), and
    // what answers takes it as after an arrival.
    arriving.current = true;
    setView({ state: 'loading' });
    requestFocus('loading');
    await read();
  }

  const isSelf = person !== null && person.id === account.accountId;
  const emailUnchangedText = isSelf ? TEXT.ownEmailUnchanged : TEXT.emailUnchanged;
  // Deferred row R14: while the Users read's entry disagrees with the person on role or state, its
  // count is not applied (it is being read again; the server's last_administrator stays the guard).
  const usersAgree = person === null || usersEntry === null || usersEntry.id !== person.id
    || (usersEntry.role === person.role && usersEntry.active === person.active);
  const lastAdministrator = person !== null && person.active && person.role === 'administrator' && activeAdministrators === 1 && usersAgree;
  // Whether an active administrator is the only one is not known without the count (SCRUM-308).
  const uncounted = person !== null && person.active && person.role === 'administrator' ? countState : null;
  const administratorHeld = lastAdministrator || uncounted !== null;

  function showLine(section, line, { focus = false } = {}) {
    setLines((current) => ({ ...current, [section]: line }));
    if (focus) requestFocus({ line: section });
  }

  /**
   * After no answer, a press reads the person instead of sending (D-18). Read, the section says so
   * (the press sent nothing) and the next press sends; a failed read shows the read's own line.
   * Answers the person read, or null.
   */
  async function readFirst(section, { stepFocus = true } = {}) {
    inFlight.current = true;
    setSending(true);
    let found = null;
    try {
      found = await read({ inPlace: true, section, stepFocus });
    } finally {
      inFlight.current = false;
      if (live.current) setSending(false);
    }
    if (found && live.current) {
      // The read-first line replaces any no-answer line (R12).
      noAnswerLine.current = null;
      setLines((current) => ({ ...current, [section]: { message: TEXT.readFirst } }));
    }
    return found;
  }

  /** Changes the tokens of the person shown, also as a read compares them. */
  function setTokens(change) {
    personNow.current = { ...personNow.current, accessTokens: change(personNow.current.accessTokens) };
    setPerson(personNow.current);
  }

  /**
   * Sends one change for `section`, never twice at once and never again after a refusal. `focusLine`
   * moves focus to a refusal's line (a step's buttons have gone); otherwise focus stays where it was.
   */
  async function send(change, section, extra = {}, { focusLine = false } = {}) {
    if (role.lost || inFlight.current || !person) return;
    setStatus('');
    if (mustRead.current) {
      await readFirst(section);
      return;
    }
    setLines(NO_LINES);
    noAnswerLine.current = null;
    inFlight.current = true;
    setSending(true);
    let result;
    let lost = null;
    try {
      result = await sendAccountChange(change, { accountId: account.accountId, userId: person.id, version: person.version, ...extra });
      if (result.kind === 'signedOut') lost = (await sessionLostNow.current?.(result.message)) ?? null;
    } finally {
      inFlight.current = false;
      if (live.current) setSending(false);
    }
    if (result.kind === 'adminOnly' || result.kind === 'accountChanged') accountChangedNow.current?.();
    // An email change, a sign out everywhere or a deactivation on one's own account has ended this
    // browser's session too: the status is shown, but neither the person nor Users is read again
    // (either read would be refused); the session read brings the session-ended dialog (whole-story
    // review, finding 3, for the deactivation). After one of the three on another
    // person, the person is read again: a deactivation revoked their access tokens (story 1.19, build 12).
    const endsOwnSession = change === 'email' || change === 'signOut' || change === 'deactivate';
    const selfChanged = result.kind === 'changed' && result.entry.id === account.accountId;
    if (result.kind === 'changed') {
      if (selfChanged) accountChangedNow.current?.();
      if (change !== 'rename' && !(selfChanged && endsOwnSession)) {
        // This Users read already knows the version the reply gives, so R14 does not ask for it again, as it
        // did when the person read after a deactivation answered first (story 1.19, pull request 39 round 2).
        usersAskedFor.current = `${result.entry.id}:${result.entry.version}`;
        onCountMayChange?.();
      }
    }
    if (!live.current) return;
    switch (result.kind) {
      case 'changed':
        // A read started before this reply (the one after the session-ended dialog, which does not
        // hold the form) holds the person as before the change: it is out of date, so it installs
        // and shows nothing and cannot put the older name and version back (pull request 21, round
        // 2, finding 1); a sign-out or refusal of access it meets is still passed on (round 3). No
        // caller waits on it.
        generation.current += 1;
        personNow.current = mergeEntry(personNow.current, result.entry);
        setPerson(personNow.current);
        // A field edited while the change was on its way keeps the edit; one still holding what was
        // sent takes the server's normalised value (pull request 21, round 1, finding 3).
        if (change === 'rename') setNameValue((value) => (value === extra.name ? result.entry.name : value));
        if (change === 'email') setEmailValue((value) => (value === extra.email ? result.entry.email : value));
        // A deactivation cancels the person's reset links (story 1.11, D-22), and so does a promotion
        // (D-22 extended, 2026-12-06): the panel goes, and the waiting link with it, which the bare
        // entry merged above would otherwise keep, also after a Reactivate (whole-story review,
        // finding 2). An email change that changed the address cancels them too (D-21), so the
        // panel and the waiting link go at once, even if the read below fails (pull request 23,
        // review round 1).
        if (
          change === 'deactivate'
          || (change === 'role' && result.entry.role === 'administrator' && person.role !== 'administrator')
          || (change === 'email' && result.entry.email !== person.email)
        ) {
          setLinkResult(null);
          personNow.current = { ...personNow.current, resetLink: null };
          setPerson(personNow.current);
        }
        // A deactivation revoked the person's active tokens too: shown so at once, for the same reason.
        if (change === 'deactivate') {
          setTokens((tokens) => tokens.map((token) => (token.state === 'active' ? { ...token, state: 'revoked', reason: 'deactivated' } : token)));
        }
        if (change === 'email' && selfChanged) setStatus(TEXT.status.ownEmail);
        else if (change === 'email') setStatus(result.entry.active ? TEXT.status.email : TEXT.status.emailDeactivated);
        else setStatus(TEXT.status[change]);
        requestFocus('status');
        // The person is read again after an email change, a sign out everywhere (D-18) or a deactivation,
        // keeping what is typed; a failure of that read is not shown (the change itself was made).
        // Held like a change, so a press meanwhile cannot have its reply overwritten by this read.
        if (endsOwnSession && !selfChanged) await readHeld();
        return;
      case 'stale':
        showLine(section, { message: result.message, readAgain: true }, { focus: focusLine });
        return;
      case 'signedOut':
        if (lost) showLine(section, { message: lost }, { focus: focusLine });
        return;
      case 'noAnswer':
        // The change may have landed: the person is read again before anything else is sent, the
        // no-answer line kept whatever that read answers; and, as after a success, the Users count
        // and (for one's own account) the session are read again.
        mustRead.current = true;
        noAnswerLine.current = { section, version: person.version };
        showLine(section, { message: result.message, noAnswer: true }, { focus: focusLine });
        if (person.id === account.accountId) accountChangedNow.current?.();
        // On one's own account an email change, a sign out everywhere or a deactivation that landed
        // has ended this session: only the session read; the next press reads the person first.
        if (endsOwnSession && person.id === account.accountId) return;
        if (change !== 'rename') onCountMayChange?.();
        inFlight.current = true;
        setSending(true);
        try {
          await read({ inPlace: true, section, keepLine: true });
        } finally {
          inFlight.current = false;
          if (live.current) setSending(false);
        }
        return;
      default:
        // `field: 'email'` marks the Email field invalid, `field: 'name'` the Name field, each
        // described by the line while it holds the text refused (D-18; whole-story review, ruling 9).
        showLine(section, { message: result.message, field: result.field, refused: result.field === 'name' ? extra.name : extra.email }, { focus: focusLine });
    }
  }

  async function readAgain(section) {
    if (role.lost || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    let found = false;
    try {
      found = await read({ inPlace: true, section });
    } finally {
      inFlight.current = false;
      if (live.current) setSending(false);
    }
    if (found && live.current) {
      setLines((current) => ({ ...current, [section]: null }));
      requestFocus(readAgainFocus(section));
    } else if (live.current) requestFocus({ again: section });
  }

  /** Reads the person again in place, held like a change so a press meanwhile waits for it. */
  async function readHeld() {
    inFlight.current = true;
    setSending(true);
    try {
      await read({ inPlace: true });
    } finally {
      inFlight.current = false;
      if (live.current) setSending(false);
    }
  }

  /**
   * Sends one link or two-step change (spec 5), or Revoke (story 1.19), for `section` ('password',
   * 'twoStep' or 'tokens'), as `send` sends the others: never twice at once, never again after a refusal, and after no answer only once
   * a read of the person has answered. A success shows its status (focus there, or on the link field
   * after Issue), and the Users read and the person are read again, held; `link_gone` and
   * `access_token_not_found` show their line and read both again (review E23).
   */
  async function sendSecurity(change, section, extra = {}, { focusLine = false } = {}) {
    if (role.lost || inFlight.current || !person) return;
    setStatus('');
    if (mustRead.current) {
      await readFirst(section);
      return;
    }
    setLines(NO_LINES);
    noAnswerLine.current = null;
    inFlight.current = true;
    setSending(true);
    let result;
    let lost = null;
    try {
      result = await sendSecurityChange(change, { accountId: account.accountId, userId: person.id, version: person.version, ...extra });
      if (result.kind === 'signedOut') lost = (await sessionLostNow.current?.(result.message)) ?? null;
    } finally {
      inFlight.current = false;
      if (live.current) setSending(false);
    }
    if (result.kind === 'adminOnly' || result.kind === 'accountChanged') accountChangedNow.current?.();
    if (result.kind === 'issued' || result.kind === 'cancelled' || result.kind === 'changed' || result.kind === 'tokenRevoked' || result.kind === 'gone') onCountMayChange?.();
    if (!live.current) return;
    switch (result.kind) {
      case 'issued':
        // A read started before this reply is out of date: it installs nothing (as `send`).
        generation.current += 1;
        setLinkResult({ link: result.link, expiresAt: result.expiresAt, linkId: result.linkId, name: person.name });
        // The waiting line follows the new link even if the read below fails.
        personNow.current = { ...personNow.current, resetLink: { linkId: result.linkId, expiresAt: result.expiresAt } };
        setPerson(personNow.current);
        setStatus(result.replaced ? SEC.status.issuedReplaced : SEC.status.issued);
        requestFocus('linkField');
        await readHeld();
        return;
      case 'cancelled':
        generation.current += 1;
        // The panel goes with the link it shows, and the waiting line with the link cancelled, even
        // if the read below fails; the read still finds a newer link (pull request 23, review round 1).
        setLinkResult((shown) => (shown && shown.linkId === extra.linkId ? null : shown));
        if (personNow.current?.resetLink?.linkId === extra.linkId) {
          personNow.current = { ...personNow.current, resetLink: null };
          setPerson(personNow.current);
        }
        setStatus(SEC.status.cancelled);
        requestFocus('status');
        await readHeld();
        return;
      case 'changed':
        generation.current += 1;
        install(result.entry, true, false);
        if (change === 'twoStepReset') setStatus(SEC.status.twoStepReset);
        else setStatus(extra.required ? SEC.status.required : SEC.status.removed);
        requestFocus('status');
        await readHeld();
        return;
      case 'tokenRevoked':
        generation.current += 1;
        // The token as the reply gives it, shown even if the read below fails.
        setTokens((tokens) => tokens.map((token) => (token.id === result.entry.id ? result.entry : token)));
        setStatus(<RevokedText entry={result.entry}/>);
        requestFocus('status');
        await readHeld();
        return;
      case 'gone':
        if (extra.tokenId) setTokens((tokens) => tokens.filter((token) => token.id !== extra.tokenId));
        setLinkResult((shown) => (shown && shown.linkId === extra.linkId ? null : shown));
        // The link no longer works: its waiting line goes too, even if the read below fails (pull
        // request 23, review round 1, as for a cancel).
        if (extra.linkId && personNow.current?.resetLink?.linkId === extra.linkId) {
          personNow.current = { ...personNow.current, resetLink: null };
          setPerson(personNow.current);
        }
        showLine(section, { message: result.message }, { focus: focusLine });
        await readHeld();
        return;
      case 'stale':
        showLine(section, { message: result.message, readAgain: true }, { focus: focusLine });
        return;
      case 'signedOut':
        if (lost) showLine(section, { message: lost }, { focus: focusLine });
        return;
      case 'noAnswer':
        // The change may have landed: as `send`, the person is read again before anything else is
        // sent, and Users is read again.
        mustRead.current = true;
        // For an Issue, a read that finds the link changes the line rather than clearing it (SCRUM-322).
        noAnswerLine.current = { section, version: person.version, landed: landedCheck(change, person, extra), issued: change === 'resetLink' };
        showLine(section, { message: result.message, noAnswer: true, readAgain: change === 'tokenRevoke' }, { focus: focusLine });
        onCountMayChange?.();
        inFlight.current = true;
        setSending(true);
        try {
          await read({ inPlace: true, section, keepLine: true });
        } finally {
          inFlight.current = false;
          if (live.current) setSending(false);
        }
        return;
      default:
        showLine(section, { message: result.message }, { focus: focusLine });
    }
  }

  function askRevoke({ id, name, createdAt }) {
    if (role.lost || sending) return;
    askedTokenNow.current = { id, name, createdAt };
    setAskedToken(askedTokenNow.current);
    openStep('tokenRevoke');
  }

  function issueLink() {
    sendSecurity('resetLink', 'password');
  }

  function cancelLink() {
    if (!person?.resetLink) return;
    // Cancel's button goes with the waiting line, so a refusal's line takes focus.
    sendSecurity('resetLinkCancel', 'password', { linkId: person.resetLink.linkId }, { focusLine: true });
  }

  function removeRequirement() {
    if (sending) return;
    sendSecurity('twoStepRequire', 'twoStep', { required: false });
  }

  function rename(event) {
    event.preventDefault();
    if (role.lost || inFlight.current) return;
    // An unusable name, one with a hidden character (SCRUM-287) included, is said before anything is sent.
    const wrong = checkInviteFields({ email: person.email, name: nameValue, role: person.role }).errors.name;
    if (wrong) {
      setStatus('');
      showLine('name', { message: wrong, field: 'name', refused: nameValue });
      requestFocus('nameField');
      return;
    }
    send('rename', 'name', { name: nameValue });
  }

  function openStep(kind) {
    if (role.lost || sending || ((kind === 'role' || kind === 'deactivate') && administratorHeld)) return;
    setStatus('');
    setStep(kind);
    requestFocus('step');
  }

  /** Reads Users again from beside a control, which keeps focus as the line changes (SCRUM-308). */
  function countAgain(control) {
    if (role.lost) return;
    onCountAgain?.();
    requestFocus({ control });
  }

  /** Says on the Email line what is wrong with the typed email, if anything, with focus on the field. */
  function refuseEmail() {
    const wrong = checkInviteFields({ email: emailValue, name: person.name, role: person.role }).errors.email;
    if (!wrong) return false;
    setStatus('');
    showLine('email', { message: wrong, field: 'email', refused: emailValue });
    requestFocus('emailField');
    return true;
  }

  /** Change email: an email equal to the stored one opens no step and sends nothing (D-18). */
  function openEmailStep(event) {
    event.preventDefault();
    if (role.lost || sending) return;
    if (emailUnchanged(emailValue, person.email)) {
      setStatus('');
      setStep(null);
      showLine('email', { message: emailUnchangedText, notice: true });
      return;
    }
    if (refuseEmail()) {
      setStep(null);
      return;
    }
    showLine('email', null);
    // Enter in the field while the step is open leaves focus where it is.
    if (confirm !== 'email') openStep('email');
  }

  function cancelStep(control) {
    setStep(null);
    // By script: WebKit does not focus a pressed button, so focus would otherwise be lost.
    control.current?.focus();
  }

  async function confirmStep() {
    // Another change is still on its way: the step stays open, to be confirmed after it.
    if (role.lost || inFlight.current) return;
    const kind = confirm;
    if (mustRead.current) {
      // After no answer: the person is read first, the step kept open on what is read, and the
      // section says so; nothing is sent (D-18; whole-story review, ruling 1). A step the read
      // closed as no longer fitting the person (`install`: Deactivate or Sign out everywhere for a
      // person deactivated meanwhile, a role step whose role changed, as the change it was opened for
      // landed and it would now ask for the reverse) leaves focus on the line.
      setStatus('');
      const section = STEP_SECTIONS[kind];
      const found = await readFirst(section, { stepFocus: false });
      if (live.current && found && stepNow.current !== kind) {
        // An inactive person has no Sessions section: that line is shown under Account instead.
        const shown = kind === 'signOut' ? 'account' : section;
        if (shown !== section) setLines((current) => ({ ...current, [section]: null, [shown]: { message: TEXT.readFirst } }));
        requestFocus({ line: shown });
      }
      return;
    }
    setStep(null);
    if (kind === 'role') await send('role', 'role', { role: person.role === 'administrator' ? 'standard' : 'administrator' }, { focusLine: true });
    else if (kind === 'deactivate') await send('deactivate', 'account', {}, { focusLine: true });
    else if (kind === 'email') {
      // The field may have been edited back while the step was open: nothing is sent then either.
      if (emailUnchanged(emailValue, person.email)) showLine('email', { message: emailUnchangedText, notice: true }, { focus: true });
      // It may have been emptied or spoilt meanwhile (SCRUM-308).
      else if (!refuseEmail()) await send('email', 'email', { email: emailValue }, { focusLine: true });
    } else if (kind === 'signOut') await send('signOut', 'sessions', {}, { focusLine: true });
    else if (kind === 'tokenRevoke') await sendSecurity('tokenRevoke', 'tokens', { tokenId: askedToken.id }, { focusLine: true });
    else if (kind === 'twoStepReset') await sendSecurity('twoStepReset', 'twoStep', {}, { focusLine: true });
    else if (kind === 'require') await sendSecurity('twoStepRequire', 'twoStep', { required: true }, { focusLine: true });
  }

  const back = <p className="user-detail-back"><a ref={backLink} href={USERS_PATH} className="ui-focus-ring">{TEXT.backToUsers}</a></p>;

  if (view.state === 'loading') {
    // Keyed, so the line is removed, not reused for what replaces it: focus then falls to the body.
    return (
      <div className="user-detail">
        <div key="loading" className="users-loading"><p ref={loadingLine} tabIndex={-1} className="ui-focus-target projects-admin-quiet">{TEXT.loading}</p></div>
      </div>
    );
  }
  if (view.state === 'adminOnly') return <div ref={standardArea} tabIndex={-1} className="ui-focus-target user-detail" role="status">{standardOnly}</div>;
  if (view.state === 'notFound') {
    return (
      <div className="user-detail">
        {back}
        <p className="user-detail-missing">{view.message}</p>
      </div>
    );
  }
  if (view.state === 'failed') {
    return (
      <div className="user-detail">
        {back}
        <div className="users-failure" role="alert">
          <p>{view.message}</p>
          <button ref={retryButton} type="button" className="ui-button ui-button-secondary users-button secondary" {...role.button()} onClick={retry}>{TEXT.tryAgain}</button>
        </div>
      </div>
    );
  }

  const roleTarget = person.role === 'administrator' ? 'standard' : 'administrator';
  // Marked invalid only while the field still holds the email refused.
  const emailRefused = lines.email?.field === 'email' && lines.email.refused === emailValue;
  const nameRefused = lines.name?.field === 'name' && lines.name.refused === nameValue;
  const tokensSection = (
    <section className="user-detail-section" aria-labelledby={tokensHeadingId}>
      <h3 id={tokensHeadingId} ref={tokensHeadingRef} tabIndex={-1} className="ui-focus-target">{SEC.sections.tokens}</h3>
      {person.accessTokens.length === 0 && <p className="user-detail-note">{isSelf ? SEC.tokens.ownNone : SEC.tokens.none}</p>}
      {person.accessTokens.length > 0 && !person.agentAccessEnabled && <p className="user-detail-note">{SEC.tokens.off}</p>}
      {person.accessTokens.length > 0 && (
        <AccessTokenList
          tokens={person.accessTokens} label={isSelf ? SEC.tokens.ownList : SEC.tokens.list} allProjects={isSelf ? SEC.tokens.ownAllProjects : SEC.tokens.allProjects} held={sending || role.lost} heldBy={role.button()['aria-describedby']} onRevoke={askRevoke}
          buttonRef={(id, button) => { if (button) revokeButtons.current.set(id, button); else revokeButtons.current.delete(id); }}
        />
      )}
      {confirm === 'tokenRevoke' && (
        <Step
          text={{
            question: <>Revoke &quot;<bdi>{askedToken.name}</bdi>&quot;?</>, created: <CreatedText createdAt={askedToken.createdAt}/>,
            detail: isSelf ? SEC.tokens.ownRevokeDetail : SEC.tokens.revokeDetail, confirm: SEC.tokens.revoke, cancel: SEC.tokens.keep,
          }}
          headingRef={stepHeadingRef} onConfirm={confirmStep}
          onCancel={() => cancelStep({ current: revokeButtons.current.get(askedToken.id) ?? tokensHeadingRef.current })}
        />
      )}
      <Line line={lines.tokens} lineRef={lineRefs.tokens} onReadAgain={() => readAgain('tokens')}/>
    </section>
  );
  // Why `control`'s button is disabled, if it is.
  const reason = (id, control) => {
    if (lastAdministrator) return <p id={id} className="user-detail-reason">{TEXT.lastAdministrator}</p>;
    if (!uncounted) return null;
    return (
      <>
        <p id={id} className="user-detail-reason">{uncounted === 'failed' ? TEXT.administratorUnchecked : TEXT.checkingAdministrator}</p>
        {uncounted === 'failed' && (
          <button type="button" className="ui-button ui-button-secondary users-button secondary" {...role.button()} data-count-control={control} onClick={() => countAgain(control)}>{USERS_MESSAGES.tryAgain}</button>
        )}
      </>
    );
  };

  return (
    <div className="user-detail" role="region" aria-labelledby={headingId} aria-busy={sending || undefined}>
      {back}
      <h2 id={headingId} ref={headingRef} tabIndex={-1} className="ui-focus-target">{person.name}</h2>
      <div className="user-detail-summary">
        <span className="user-detail-email">{person.email}</span>
        <RoleChip role={person.role}/>
        {person.active
          ? <StateChip kind="active">{USERS_MESSAGES.active}</StateChip>
          : <StateChip kind="deactivated">{USERS_MESSAGES.deactivated}</StateChip>}
        {/* Read as "Two-step verification: On": the header has no heading or column to name it
            (Claude, accepted on Kevin's instruction, 2026-12-05). */}
        <TwoStepChip state={twoStepState(person)} prefix={`${SEC.sections.twoStep}: `}/>
      </div>
      <Memberships person={person}/>
      <p ref={statusRef} role="status" tabIndex={-1} className="ui-focus-target user-detail-status">{status}</p>

      <section className="user-detail-section" aria-labelledby={nameHeadingId}>
        <h3 id={nameHeadingId}>{TEXT.sections.name}</h3>
        <form className="user-detail-row" onSubmit={rename} noValidate>
          <input
            ref={nameFieldRef} className="ui-field-control" type="text" value={nameValue} onChange={(event) => setNameValue(event.target.value)}
            aria-labelledby={nameHeadingId} autoComplete="off"
            aria-invalid={nameRefused || undefined} {...role.field(nameRefused ? nameLineId : undefined)}
          />
          <button type="submit" className="ui-button ui-button-primary users-button" {...role.button()}>{TEXT.saveName}</button>
        </form>
        <Line line={lines.name} lineRef={lineRefs.name} id={nameLineId} onReadAgain={() => readAgain('name')}/>
      </section>

      <section className="user-detail-section" aria-labelledby={emailHeadingId}>
        <h3 id={emailHeadingId}>{TEXT.sections.email}</h3>
        <form className="user-detail-row" onSubmit={openEmailStep} noValidate>
          <input
            ref={emailFieldRef} className="ui-field-control" type="email" value={emailValue} onChange={(event) => setEmailValue(event.target.value)}
            aria-labelledby={emailHeadingId} autoComplete="off" spellCheck={false}
            aria-invalid={emailRefused || undefined} {...role.field(emailRefused ? emailLineId : undefined)}
          />
          <button ref={emailButton} type="submit" className="ui-button ui-button-primary users-button" {...role.button()}>{TEXT.changeEmail}</button>
        </form>
        {confirm === 'email' && (
          <Step
            text={TEXT.confirmEmail(person.name, person.active, isSelf)} self={isSelf ? TEXT.selfSignedOut : null}
            headingRef={stepHeadingRef} onConfirm={confirmStep} onCancel={() => cancelStep(emailButton)}
          />
        )}
        <Line line={lines.email} lineRef={lineRefs.email} id={emailLineId} onReadAgain={() => readAgain('email')} notices/>
      </section>

      <section className="user-detail-section" aria-labelledby={roleHeadingId}>
        <h3 id={roleHeadingId}>{TEXT.sections.role}</h3>
        <button
          ref={roleButton} type="button" className="ui-button ui-button-secondary users-button secondary" onClick={() => openStep('role')}
          {...role.button({ held: administratorHeld, describedBy: administratorHeld ? roleReasonId : undefined })}
        >{TEXT.changeRole}</button>
        {reason(roleReasonId, 'role')}
        {confirm === 'role' && (
          <Step
            text={TEXT.confirmRole(person.name, roleTarget, person.projects, isSelf)} self={isSelf && roleTarget === 'standard' ? TEXT.selfDemotion : null}
            headingRef={stepHeadingRef} onConfirm={confirmStep} onCancel={() => cancelStep(roleButton)}
          />
        )}
        <Line line={lines.role} lineRef={lineRefs.role} onReadAgain={() => readAgain('role')}/>
      </section>

      {person.active && (
        <section className="user-detail-section" aria-labelledby={sessionsHeadingId}>
          <h3 id={sessionsHeadingId}>{TEXT.sections.sessions}</h3>
          <button ref={signOutButton} type="button" className="ui-button ui-button-secondary users-button secondary" {...role.button()} onClick={() => openStep('signOut')}>{TEXT.signOutEverywhere}</button>
          {confirm === 'signOut' && (
            <Step
              text={TEXT.confirmSignOut(person.name, isSelf)} self={isSelf ? TEXT.selfSignedOut : null}
              headingRef={stepHeadingRef} onConfirm={confirmStep} onCancel={() => cancelStep(signOutButton)}
            />
          )}
          <Line line={lines.sessions} lineRef={lineRefs.sessions} onReadAgain={() => readAgain('sessions')}/>
        </section>
      )}

      {person.active && tokensSection}

      <section className="user-detail-section" aria-labelledby={passwordHeadingId}>
        <h3 id={passwordHeadingId}>{SEC.sections.password}</h3>
        {!person.active && <p className="user-detail-note">{SEC.reactivateFirst}</p>}
        {person.active && isSelf && <p className="user-detail-note">{SEC.ownAccount}</p>}
        {person.active && !isSelf && (
          <div className="user-detail-issue">
            <button type="button" className="ui-button ui-button-secondary users-button secondary" onClick={issueLink} {...role.button({ describedBy: issueHintId })}>{SEC.issue}</button>
            <p id={issueHintId} className="ui-field-hint user-detail-hint">{SEC.issueHint}</p>
          </div>
        )}
        {person.active && linkResult && <ResetLinkPanel key={linkResult.linkId} result={linkResult} linkRef={linkFieldRef}/>}
        {person.active && person.resetLink && (
          <div className="user-detail-row">
            {/* Without its panel, the line says that the address cannot be shown again (SCRUM-322). */}
            <p id={waitingId} className="user-detail-waiting">
              {waitingText(linkExpiryText(person.resetLink.expiresAt), {
                shown: linkResult?.linkId === person.resetLink.linkId, self: isSelf, emailed: person.resetLink.issuedBy === null,
                advise: !lines.password?.madeLink,
              })}
            </p>
            {/* Described by the waiting line, so it is told from a step's Cancel (whole-story review, finding 18). */}
            <button type="button" className="ui-button ui-button-secondary users-button secondary" onClick={cancelLink} {...role.button({ describedBy: waitingId })}>{SEC.cancelLink}</button>
          </div>
        )}
        <Line line={lines.password} lineRef={lineRefs.password} onReadAgain={() => readAgain('password')}/>
      </section>

      <section className="user-detail-section" aria-labelledby={twoStepHeadingId}>
        <h3 id={twoStepHeadingId}>{SEC.sections.twoStep}</h3>
        <TwoStepChip state={twoStepState(person)}/>
        {person.requireTwoStepForEveryone && <p className="user-detail-note">{SEC.requiredForEveryone}</p>}
        {person.twoStepRequired && <p className="user-detail-note">{SEC.required}</p>}
        {person.twoStep && isSelf && <p className="user-detail-note">{SEC.ownAccount}</p>}
        <div className="user-detail-actions">
          {person.twoStep && !isSelf && (
            <button ref={resetButton} type="button" className="ui-button ui-button-secondary users-button secondary" {...role.button()} onClick={() => openStep('twoStepReset')}>{SEC.resetTwoStep}</button>
          )}
          {person.twoStepRequired && (
            <button ref={requireButton} type="button" className="ui-button ui-button-secondary users-button secondary" {...role.button()} onClick={removeRequirement}>{SEC.removeRequirement}</button>
          )}
          {/* On one's own account Require is offered only with two-step on (D-15). */}
          {!person.twoStepRequired && (!isSelf || person.twoStep) && (
            <button ref={requireButton} type="button" className="ui-button ui-button-secondary users-button secondary" {...role.button()} onClick={() => openStep('require')}>{SEC.requireTwoStep}</button>
          )}
        </div>
        {confirm === 'twoStepReset' && (
          <Step
            text={SEC.confirmTwoStepReset(person.name, person.twoStepRequiredEffective)}
            headingRef={stepHeadingRef} onConfirm={confirmStep} onCancel={() => cancelStep(resetButton)}
          />
        )}
        {confirm === 'require' && (
          <Step text={SEC.confirmRequire(person.name, isSelf)} headingRef={stepHeadingRef} onConfirm={confirmStep} onCancel={() => cancelStep(requireButton)}/>
        )}
        <Line line={lines.twoStep} lineRef={lineRefs.twoStep} onReadAgain={() => readAgain('twoStep')}/>
      </section>

      {!person.active && tokensSection}

      <section className="user-detail-section" aria-labelledby={accountHeadingId}>
        <h3 id={accountHeadingId}>{TEXT.sections.account}</h3>
        {person.active
          ? (
            <button
              ref={accountButton} type="button" className="ui-button ui-button-secondary users-button secondary" onClick={() => openStep('deactivate')}
              {...role.button({ held: administratorHeld, describedBy: administratorHeld ? accountReasonId : undefined })}
            >{TEXT.deactivate}</button>
          )
          : <button ref={accountButton} type="button" className="ui-button ui-button-secondary users-button secondary" {...role.button()} onClick={() => send('reactivate', 'account')}>{TEXT.reactivate}</button>}
        {person.active && reason(accountReasonId, 'account')}
        {confirm === 'deactivate' && (
          <Step
            text={TEXT.confirmDeactivate(person.name, isSelf)} self={isSelf ? TEXT.selfDeactivate : null}
            headingRef={stepHeadingRef} onConfirm={confirmStep} onCancel={() => cancelStep(accountButton)}
          />
        )}
        <Line line={lines.account} lineRef={lineRefs.account} onReadAgain={() => readAgain('account')}/>
      </section>
    </div>
  );
}

