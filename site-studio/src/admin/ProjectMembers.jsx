import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { projectPath } from '../projects/projectAddress.js';
import { readProject } from '../projects/projectsClient.js';
import { PROJECTS_PATH, userPath } from './administrationAddress.js';
import { readUsers } from './usersClient.js';
import { RoleChip, StateChip } from './UsersTable.jsx';
import { focusStayed } from './focusStayed.js';
import { useRoleLost } from './RoleLost.jsx';
import {
  MEMBERS_MESSAGES as TEXT, addedDate, memberRoleText, offeredPeople, otherRole, readMembers, sendMemberChange,
} from './membersClient.js';
import { TWO_STEP_SETUP_REQUIRED_EVENT } from '../twoStepRequired.js';
import { REFUSALS } from '../../shared/refusal.ts';

// A project's members (S-31; story 1.12, spec 3a; CAP-3, CAP-6; D-1, D-5 to D-7, D-9, D-11 to D-13,
// D-18; criterion 3). Shown by AdministrationPage at /administration/projects/<id>, in place of the
// Projects table, only for a page opened by an administrator (story 1.10's D-17 latch), keyed by the
// project's id.
//
// Reads (D-5, D-6, D-1): on mount, side by side, the project (story 1.7's `project` read, which an
// administrator passes as Editor), its members (story 1.8's `projectMembers`) and the people (story
// 1.10's Users read). Each shows its loading line while out and its failure line with Try again.
// `project_not_found` shows "Project not found", unless the members read answered
// `administrator_only` (a demoted non-member also gets `project_not_found` from the project read).
// Any read answered `administrator_only` brings the session read, and shows the standard user's text
// in place of the page unless a choice is made in the add form, which the page then keeps (SCRUM-274).
// The add form is held until the members read has answered, so members
// can be left out of the person list (D-6). A read that fails while a request is refused for two-step
// set-up shows no failure if set-up is due, or the session ended or changed: a failed part goes back
// to its loading line, and one already read keeps what it had, until `refresh`. The members after a
// role change or removal show their loading line instead (SCRUM-328).
//
// Changes (D-7, D-11, D-12): Add, and one Make Editor / Make Viewer button per row, each sent once
// through `membersClient.js` and never again, a role change with the version the row was read at.
// After every change that answers with success the members and the people are read again, and that
// read is what the table shows (D-11): the reply gives only the status line's name and role. A stale
// refusal ("Not saved: ‹message›") offers Read again, which reads both again, clears the line and
// gives focus to the Members heading; the choice in the add form is kept until a read shows the
// chosen person is no longer offered. `administrator_only` is "Not saved: access changed." with the
// session read, and the page stays (story 1.10's D-17).
//
// Remove (spec 3b; D-8, D-9; criterion 4): each row's Remove opens a confirmation step under the
// table, which says the person's earlier entries stay, before anything is sent; focus goes to its
// heading, and Cancel returns focus to that row's Remove by script (WebKit does not focus a pressed
// button). The step sends the version the row had when it opened. It closes on every reply to its
// Remove, and when a read changes that row's version or removes the row, focus going to the status
// line. It adds the oneself line while the session's role is administrator, the other administrator
// line for an active administrator the people read holds, or, while the people are not read, that
// another active member may be one (SCRUM-328, which also says beside the table, once the people
// read has failed, that administrators are not marked).
//
// Held controls (spec 3b; D-7): while a change is out, and while the read after it runs, every row's
// Make and Remove, the step's Remove and the add form's Add are held (`aria-disabled`); a press sends
// nothing.
//
// No answer (spec 3b; D-12): the no-answer line, then the members and people read again; if that read
// shows the change landed (the person a member with the role sent, or no longer a member after a
// removal), the success status replaces the line and an add clears the form; otherwise the choice is
// kept. If that read does not answer, or a newer read replaced it (whole-story review, finding 5),
// the second no-answer line shows with Read again.
//
// A dialog over the page that closes as the same account, or the role given back, raises `refresh`
// (AdministrationPage, D-1): the project, the members and the people are read again.
//
// One status line (`role="status"`, class `project-members-status`), always rendered; it takes focus
// after a reply, except a field check ("Choose a person."), which focuses Person. Focus moves in a
// layout effect, as the element appears, and never behind an open dialog (`aria-modal`). A status set
// while a dialog is open, or as set-up turns due (its dialog then opens over it), is put in again
// once no dialog is open, to be announced (SCRUM-328).

const dialogOpen = () => Boolean(document.querySelector('[aria-modal="true"]'));

/** How long after the last dialog closes a status is put in again, the page being reachable by then. */
const ANNOUNCE_DELAY_MS = 100;

/** A read held for set-up: a failure gives way to the loading line; what was read stays. */
const heldPart = (part) => (part.state === 'failed' ? { state: 'loading' } : part);

/**
 * `projectId` is the project's identifier from the address; `account` is `{ name, role, accountId }`
 * as the session shows it; `standardOnly` the standard user's text and link, shown in place of the
 * page after a read answered `administrator_only`; `isSetupDue` answers whether the set-up-only
 * dialog is due or open; `setupUndrawn` is true once that dialog could not be loaded.
 */
export function ProjectMembers({ projectId, account, standardOnly, refresh = 0, isSetupDue = () => false, setupUndrawn = false, onSessionLost, onAccountChanged }) {
  // { state: 'loading' } | { state: 'failed', message } | { state: 'notFound', message } | { state: 'loaded', name }
  const [project, setProject] = useState({ state: 'loading' });
  // { state: 'loading' } | { state: 'failed', message } | { state: 'notFound', message } | { state: 'loaded', members }
  const [members, setMembers] = useState({ state: 'loading' });
  // { state: 'loading' } | { state: 'failed', message } | { state: 'loaded', accounts, accountsTruncated }
  const [people, setPeople] = useState({ state: 'loading' });
  const [adminOnly, setAdminOnly] = useState(false);
  // As `adminOnly`, but at once: a refusal can be answered before the effect that reads again has run.
  const adminOnlyNow = useRef(false);
  // How many members and people reads are out, to tell a part that waits for nothing (SCRUM-274).
  const [membersOut, setMembersOut] = useState(0);
  const [peopleOut, setPeopleOut] = useState(0);
  // Whether the people read last failed; a read out again leaves it (SCRUM-328).
  const [peopleFailed, setPeopleFailed] = useState(false);
  // A change answered `project_not_found`: the project is gone (D-12); its message.
  const [gone, setGone] = useState(null);
  // { message, readAgain, underSetup, at } | null
  const [status, setStatus] = useState(null);
  const [chosen, setChosen] = useState('');
  const [role, setRole] = useState('viewer');
  const [personError, setPersonError] = useState(false);
  // What is out: 'add', 'read', or the account id of the row whose change was sent; null when nothing.
  const [sending, setSending] = useState(null);
  const inFlight = useRef(false);
  // The open Remove step: `{ accountId, version, name }` as the row was when it opened; null when none.
  // `removingNow` mirrors it, so a read can compare against it as it answers.
  const [removing, setRemoving] = useState(null);
  const removingNow = useRef(null);
  // Set when a read closed the step because its row changed or went (D-8), so Read again sends focus
  // to the status line rather than the Members heading.
  const stepClosedByRead = useRef(false);
  // The project's name as last read, for the step's question while the project read is out again;
  // empty until one has answered, when the question says "this project" (whole-story review, finding 2).
  const projectName = useRef('');

  const live = useRef(true);
  const projectGeneration = useRef(0);
  const membersGeneration = useRef(0);
  // True from a read started with `changed` until a read shows a list: the one shown may be out of date.
  const listOutOfDate = useRef(false);
  const peopleGeneration = useRef(0);
  const headingId = useId();
  const membersHeadingId = useId();
  const addHeadingId = useId();
  const personId = useId();
  const personErrorId = useId();
  const roleName = useId();
  const heading = useRef(null);
  const projectLoading = useRef(null);
  const membersHeading = useRef(null);
  const addHeading = useRef(null);
  const statusLine = useRef(null);
  const personField = useRef(null);
  const projectRetry = useRef(null);
  const membersRetry = useRef(null);
  const peopleRetry = useRef(null);
  const standardArea = useRef(null);
  const stepHeading = useRef(null);
  // Each row's Remove button, by account id, so Cancel can return focus there by script.
  const removeButtons = useRef(new Map());
  // Where focus goes once the next view is drawn; setting it draws again, so it is never missed.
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
  const sessionLost = useCallback((message) => sessionLostNow.current?.(message) ?? Promise.resolve(null), []);
  // While the role is lost (SCRUM-274) nothing is sent, and no read that would be refused is started.
  const held = useRoleLost();
  const lostNow = useRef(held.lost);
  lostNow.current = held.lost;
  // A choice made in the add form and not sent: an `administrator_only` read then leaves the page as
  // it is, so that the choice stays. A role alone counts only over lists that are shown.
  const choiceMadeNow = useRef(false);
  choiceMadeNow.current = chosen !== '' || (role !== 'viewer' && members.state === 'loaded' && people.state === 'loaded');

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  // Requests refused for two-step set-up since the page mounted: a read that fails while this rises
  // may have been refused so (`readProject` answers a plain failure). Before the reads' effect.
  const setupRefusals = useRef(0);
  useEffect(() => {
    const count = () => { setupRefusals.current += 1; };
    window.addEventListener(TWO_STEP_SETUP_REQUIRED_EVENT, count);
    return () => window.removeEventListener(TWO_STEP_SETUP_REQUIRED_EVENT, count);
  }, []);

  /** Closes the Remove step, if one is open. */
  const closeStep = useCallback(() => {
    removingNow.current = null;
    setRemoving(null);
  }, []);

  /**
   * A read answered `administrator_only` (D-1): the session is read, and the standard user's text
   * takes the page's place, unless a choice has been made (SCRUM-274). Answers whether it did: a
   * page kept reads again when the role is given back.
   */
  const demoted = useCallback(() => {
    accountChangedNow.current?.();
    if (choiceMadeNow.current) return false;
    adminOnlyNow.current = true;
    setAdminOnly(true);
    setStatus(null);
    closeStep();
    return true;
  }, [closeStep]);

  /**
   * The failure line's text for a read that did not answer as asked: for a lost session, the session
   * read's message (story 1.9's D-10), else `fallback`. Null when there is nothing to show: a newer
   * read replaced it meanwhile; or a request was refused for set-up since `before` (`setupRefusals`
   * as the read began) and set-up is due, or the session ended or changed. The part is then set
   * through `setPart`.
   */
  const failureText = useCallback(async (outcome, fallback, isCurrent, before, setPart) => {
    if (outcome.kind === 'accountChanged') accountChangedNow.current?.();
    if (outcome.kind !== 'signedOut') {
      if (setupRefusals.current === before) return fallback;
      if (!isSetupDue()) {
        // Joins the session read the refusal started. Null: the session ended or changed.
        const session = await sessionLost();
        if (!live.current || !isCurrent()) return null;
        if (session !== null && !isSetupDue()) return fallback;
      }
      setPart(heldPart);
      return null;
    }
    const lost = await sessionLost(outcome.message);
    if (!live.current || !isCurrent()) return null;
    return lost || fallback;
  }, [sessionLost, isSetupDue]);

  /** Reads the project's name; answers the outcome's kind, or null when a newer read replaced it or set-up holds it. */
  const readProjectPart = useCallback(async () => {
    const mine = ++projectGeneration.current;
    const before = setupRefusals.current;
    const isCurrent = () => mine === projectGeneration.current;
    const outcome = await readProject(projectId);
    if (!live.current || !isCurrent()) return null;
    if (outcome.kind === 'found') {
      projectName.current = outcome.project.name;
      setProject({ state: 'loaded', name: outcome.project.name });
    }
    else if (outcome.kind === 'notFound') setProject({ state: 'notFound', message: outcome.message });
    else {
      const message = await failureText(outcome, TEXT.projectFailed, isCurrent, before, setProject);
      if (message === null) return null;
      setProject({ state: 'failed', message });
    }
    return outcome.kind;
  }, [projectId, failureText]);

  /**
   * Reads the members; answers the outcome's kind, or null when a newer read replaced it or set-up
   * holds it, or 'kept' for `administrator_only` on a page that is kept.
   * `onMembers` is given the list this read answered, so a caller checks that list and not one a
   * later read has shown since (pull request 24, review round 1). `changed`: the list shown may be out
   * of date, so until a read shows a list, a held read (this one or a newer one) leaves the loading line,
   * not that list (SCRUM-328).
   */
  const readMembersPart = useCallback(async ({ onMembers, changed = false } = {}) => {
    if (changed) listOutOfDate.current = true;
    if (lostNow.current) {
      if (!changed) return null;
      // It would be refused (SCRUM-274): the rows from before the change give way to the refusal's line,
      // and a read sent before is replaced.
      membersGeneration.current += 1;
      closeStep();
      setMembers({ state: 'failed', message: REFUSALS.administrator_only.message });
      return 'kept';
    }
    const mine = ++membersGeneration.current;
    const before = setupRefusals.current;
    const isCurrent = () => mine === membersGeneration.current;
    setMembersOut((count) => count + 1);
    const outcome = await readMembers(projectId).finally(() => setMembersOut((count) => count - 1));
    if (!live.current || !isCurrent()) return null;
    if (outcome.kind === 'members') {
      onMembers?.(outcome.members);
      listOutOfDate.current = false;
      setMembers({ state: 'loaded', members: outcome.members });
      // A read that changes the open step's row (another version) or removes it closes the step,
      // focus going to the status line (D-8).
      const step = removingNow.current;
      if (step && !outcome.members.some((member) => member.accountId === step.accountId && member.version === step.version)) {
        closeStep();
        stepClosedByRead.current = true;
        requestFocus('status');
      }
      return outcome.kind;
    }
    // Any other answer that is shown hides the table, so the step closes with it (no focus request of
    // its own).
    if (outcome.kind === 'adminOnly') {
      if (demoted()) return outcome.kind;
      // A list shown stays, unless it may be out of date; a part with none says why.
      const outOfDate = listOutOfDate.current;
      closeStep();
      setMembers((part) => (part.state === 'loaded' && !outOfDate ? part : { state: 'failed', message: REFUSALS.administrator_only.message }));
      return 'kept';
    }
    if (outcome.kind === 'projectGone') {
      closeStep();
      setMembers({ state: 'notFound', message: outcome.message });
    } else {
      const hold = listOutOfDate.current ? () => setMembers({ state: 'loading' }) : setMembers;
      const message = await failureText(outcome, TEXT.membersFailed, isCurrent, before, hold);
      if (message === null) return null;
      closeStep();
      setMembers({ state: 'failed', message });
    }
    return outcome.kind;
  }, [projectId, demoted, failureText, closeStep, requestFocus]);

  /** Reads the people the add form offers (D-6); answers as `readMembersPart`. */
  const readPeoplePart = useCallback(async () => {
    if (lostNow.current) return null;
    const mine = ++peopleGeneration.current;
    const before = setupRefusals.current;
    const isCurrent = () => mine === peopleGeneration.current;
    setPeopleOut((count) => count + 1);
    const outcome = await readUsers().finally(() => setPeopleOut((count) => count - 1));
    if (!live.current || !isCurrent()) return null;
    if (outcome.kind === 'users') {
      setPeopleFailed(false);
      setPeople({ state: 'loaded', accounts: outcome.accounts, accountsTruncated: outcome.accountsTruncated });
    }
    else if (outcome.kind === 'adminOnly') {
      if (demoted()) return outcome.kind;
      setPeopleFailed(true);
      setPeople((part) => (part.state === 'loaded' ? part : { state: 'failed', message: REFUSALS.administrator_only.message }));
      return 'kept';
    } else {
      const message = await failureText(outcome, TEXT.peopleFailed, isCurrent, before, setPeople);
      if (message === null) return null;
      setPeopleFailed(true);
      setPeople({ state: 'failed', message });
    }
    return outcome.kind;
  }, [demoted, failureText]);

  /** Reads the members and the people again, in place (D-11); answers both kinds. `options` as `readMembersPart`'s. */
  const readLists = useCallback((options) => Promise.all([readMembersPart(options), readPeoplePart()]), [readMembersPart, readPeoplePart]);

  // The first reads, side by side, as the page mounts (D-5).
  useEffect(() => {
    readProjectPart();
    readMembersPart();
    readPeoplePart();
  }, [readProjectPart, readMembersPart, readPeoplePart]);

  const isAdministrator = account.role === 'administrator';

  // A dialog over the page closed as the same account, or the role was given back (D-1): the
  // project, the members and the people are read again, in place; from the standard user's text,
  // afresh. A read sent before is replaced, whatever it answers.
  const shownRefresh = useRef(refresh);
  useEffect(() => {
    if (shownRefresh.current === refresh) return;
    shownRefresh.current = refresh;
    if (adminOnlyNow.current) {
      adminOnlyNow.current = false;
      setAdminOnly(false);
      setProject({ state: 'loading' });
      setMembers({ state: 'loading' });
      setPeople({ state: 'loading' });
    }
    // A part's focused Try again goes with what answers: as a press of it (SCRUM-308).
    const focused = document.activeElement;
    for (const [button, read, again] of [
      [projectRetry, readProjectPart, retryProject], [membersRetry, readMembersPart, retryMembers], [peopleRetry, readPeoplePart, retryPeople],
    ]) {
      if (button.current && button.current === focused) again();
      else read();
    }
  }, [refresh, readProjectPart, readMembersPart, readPeoplePart]);

  // The people the add form offers, once both lists have answered (D-6).
  const offered = members.state === 'loaded' && people.state === 'loaded' ? offeredPeople(people.accounts, members.members) : null;
  // After any read, a chosen person no longer offered resets the choice; the role is kept (D-6).
  // While a list is out (none offered yet) the choice stays.
  const choiceGone = Boolean(offered && chosen && !offered.some((entry) => entry.id === chosen));
  useEffect(() => {
    if (choiceGone) setChosen('');
  }, [choiceGone]);

  // The set-up dialog cannot be drawn, so no line waits for it.
  useEffect(() => {
    if (setupUndrawn) setStatus((shown) => (shown?.underSetup ? { ...shown, underSetup: false } : shown));
  }, [setupUndrawn]);

  // A status under a dialog cannot be heard: once none is open, it is put in again, which moves no
  // focus. `underSetup` waits for the set-up dialog to open first. One replaced or cleared meanwhile
  // ends this wait (SCRUM-328).
  useEffect(() => {
    if (!status) return undefined;
    let covered = dialogOpen();
    if (!covered && !status.underSetup) return undefined;
    let timer;
    const observer = new MutationObserver(() => {
      if (dialogOpen()) {
        covered = true;
        return;
      }
      if (!covered) return;
      observer.disconnect();
      timer = setTimeout(() => setStatus((shown) => shown && { ...shown, underSetup: false, at: Date.now() }), ANNOUNCE_DELAY_MS);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [status]);

  // Focus after a reply: a layout effect, as the element appears, never behind an open dialog (the
  // request is dropped then, and the dialog sets focus when it closes). A target that is not drawn
  // (the page was replaced by the standard user's text) gives focus to what replaced it.
  useLayoutEffect(() => {
    const target = focusAfter.current;
    if (!target) return;
    focusAfter.current = null;
    if (dialogOpen()) return;
    const elements = {
      status: statusLine, heading, projectLoading, members: membersHeading, add: addHeading, person: personField,
      projectRetry, membersRetry, peopleRetry, step: stepHeading,
    };
    const element = elements[target]?.current ?? standardArea.current ?? heading.current;
    element?.focus();
  });

  /**
   * Whether the members read `list` shows the change landed (D-12): the person a member with the role
   * sent, or no longer a member after a removal. It cannot tell this change from another
   * administrator's identical one (review E13).
   */
  function landed(change, list, { memberId, role: newRole }) {
    const member = list.find((entry) => entry.accountId === memberId);
    if (change === 'remove') return !member;
    return Boolean(member) && member.role === newRole;
  }

  /** Sends one change; its outcome on the status line, then, after a success, the lists read again (D-11, D-12). */
  async function sendChange(change, { memberId, role: newRole, version, name }) {
    if (held.lost || inFlight.current) return;
    inFlight.current = true;
    const before = setupRefusals.current;
    setSending(change === 'add' ? 'add' : memberId);
    setStatus(null);
    setPersonError(false);
    try {
      let lost = null;
      const result = await sendMemberChange(change, { accountId: account.accountId, projectId, memberId, role: newRole, version });
      if (result.kind === 'signedOut') lost = (await sessionLost(result.message)) ?? null;
      if (result.kind === 'adminOnly' || result.kind === 'accountChanged') accountChangedNow.current?.();
      if (!live.current) return;
      // The Remove step closes on every reply to its Remove (D-8); focus goes to the status line.
      if (change === 'remove') closeStep();
      const show = (message, readAgain = false) => {
        // A request refused for set-up: its dialog, opening after this line, would cover it.
        const underSetup = setupRefusals.current !== before;
        const at = Date.now();
        setStatus({ message, readAgain, underSetup, at });
        requestFocus('status');
        if (!underSetup || isSetupDue()) return;
        sessionLost().then(() => {
          if (live.current && !isSetupDue()) setStatus((shown) => (shown?.at === at ? { ...shown, underSetup: false } : shown));
        });
      };
      // The success status; after an add the form is cleared (D-12). A removal's reply names no one,
      // so its status takes the name the row had.
      const succeeded = (member) => {
        if (change === 'add') show(TEXT.status.added(member.name, member.role));
        else if (change === 'role') show(TEXT.status.role(member.name, member.role));
        else show(TEXT.status.removed(name));
        if (change === 'add') {
          setChosen('');
          setRole('viewer');
        }
      };
      switch (result.kind) {
        case 'changed':
        case 'removed':
          succeeded(result.member);
          setSending('read');
          // The table shows what the read answers, not the reply (D-11); held like the change, so a
          // press meanwhile cannot send a version the read is about to replace.
          await readLists({ changed: change !== 'add' });
          // Set-up fell due meanwhile: its dialog is over the line, which is then put in again.
          if (live.current && setupRefusals.current !== before && isSetupDue()) setStatus((shown) => shown && { ...shown, underSetup: true });
          return;
        case 'stale':
          show(result.message, true);
          return;
        case 'projectGone':
          setGone(result.message);
          requestFocus('heading');
          return;
        case 'signedOut':
          if (lost) show(lost);
          return;
        case 'noAnswer': {
          // The change may have landed: the members are read again, and that read decides (D-12).
          show(result.message);
          setSending('read');
          // The landed check reads the list this read answered (pull request 24, review round 1).
          let observed = null;
          const [membersKind] = await readLists({ changed: change !== 'add', onMembers: (list) => { observed = list; } });
          if (!live.current) return;
          // A newer read (a dialog's `refresh`) replaced it, or set-up holds it: the landed check is not
          // run, so the second line shows, with Read again (whole-story review, finding 5).
          if (membersKind === null) {
            show(TEXT.noAnswerUnread, true);
            return;
          }
          if (membersKind === 'members') {
            const list = observed ?? [];
            // Landed: the success status replaces the line. Otherwise the line stays, the choice kept.
            if (landed(change, list, { memberId, role: newRole })) succeeded(list.find((entry) => entry.accountId === memberId));
            return;
          }
          // The read did not answer: the second line, with Read again. (A read answered
          // `administrator_only` or `project_not_found` has replaced the page already.)
          if (membersKind !== 'adminOnly' && membersKind !== 'projectGone') show(TEXT.noAnswerUnread, true);
          return;
        }
        default:
          // adminOnly ("Not saved: access changed.", the page stays), accountChanged and refused.
          show(result.message);
      }
    } finally {
      inFlight.current = false;
      if (live.current) setSending(null);
    }
  }

  function add(event) {
    event.preventDefault();
    if (held.lost || inFlight.current) return;
    if (!chosen) {
      // A field check (D-12): nothing is sent; focus goes to Person.
      setStatus(null);
      setPersonError(true);
      requestFocus('person');
      return;
    }
    sendChange('add', { memberId: chosen, role });
  }

  function changeRole(member) {
    sendChange('role', { memberId: member.accountId, role: otherRole(member.role), version: member.version });
  }

  /** A row's Remove (D-8): opens the step with the row as it is now; nothing is sent. */
  function openRemove(member) {
    if (held.lost || inFlight.current) return;
    const step = { accountId: member.accountId, version: member.version, name: member.name };
    removingNow.current = step;
    setRemoving(step);
    requestFocus('step');
  }

  /** The step's Cancel: nothing is sent; focus goes back to that row's Remove, by script. */
  function cancelRemove() {
    const button = removing ? removeButtons.current.get(removing.accountId) : null;
    closeStep();
    (button ?? membersHeading.current)?.focus();
  }

  /** The step's Remove: sends the removal with the version the row had when the step opened. */
  function confirmRemove() {
    if (!removing) return;
    sendChange('remove', { memberId: removing.accountId, version: removing.version, name: removing.name });
  }

  /** A stale refusal's Read again (D-12): the members and the people, then the line clears and focus goes to Members. */
  async function readAgain() {
    if (held.lost || inFlight.current) return;
    inFlight.current = true;
    setSending('read');
    stepClosedByRead.current = false;
    let membersKind = null;
    try {
      [membersKind] = await readLists();
    } finally {
      inFlight.current = false;
      if (live.current) setSending(null);
    }
    // Not read (held for set-up, replaced by a newer read, or refused on a page kept): the line and
    // its button stay.
    if (!live.current || membersKind === null || membersKind === 'kept') return;
    setStatus(null);
    const answered = membersKind === 'members' || membersKind === 'projectGone' || membersKind === 'adminOnly';
    // A read that closed the Remove step sends focus to the status line instead (D-8).
    if (stepClosedByRead.current) requestFocus('status');
    else requestFocus(answered ? 'members' : 'membersRetry');
    stepClosedByRead.current = false;
  }

  /**
   * A part's Try again: that read again, focus on its heading, or on the failure's own Try again. The
   * pressed button goes, so `holder` has focus meanwhile (SCRUM-308): the part's heading, or the
   * project's loading line, as its heading is empty then. Focus moved elsewhere meanwhile is left.
   */
  async function retry(setPart, readPart, headingTarget, retryTarget, holder) {
    if (held.lost) return;
    setPart({ state: 'loading' });
    requestFocus(holder.target);
    const kind = await readPart();
    if (!live.current || kind === null) return;
    if (!focusStayed(holder.ref.current)) return;
    const answered = kind === 'found' || kind === 'notFound' || kind === 'members' || kind === 'projectGone' || kind === 'users' || kind === 'adminOnly';
    requestFocus(answered ? headingTarget : retryTarget);
  }

  function retryProject() {
    return retry(setProject, readProjectPart, 'heading', 'projectRetry', { target: 'projectLoading', ref: projectLoading });
  }

  function retryMembers() {
    return retry(setMembers, readMembersPart, 'members', 'membersRetry', { target: 'members', ref: membersHeading });
  }

  function retryPeople() {
    return retry(setPeople, readPeoplePart, 'add', 'peopleRetry', { target: 'add', ref: addHeading });
  }

  const statusArea = (
    <div className="project-members-status-area">
      <div ref={statusLine} className="ui-focus-target project-members-status" role="status" tabIndex={-1}>
        {status && <p key={status.at} className="ui-notice">{status.message}</p>}
      </div>
      {status?.readAgain && (
        <button type="button" className="ui-button ui-button-secondary ui-button-busy-dim users-button secondary" {...held.button({ held: Boolean(sending) })} onClick={readAgain}>{TEXT.readAgain}</button>
      )}
    </div>
  );

  // With the role lost, a part that waits for no read says why in place of its loading line. Where
  // neither list was read and nothing is chosen, the standard user's text takes the page's place; the
  // role given back reads it (SCRUM-274).
  const membersParked = held.lost && members.state === 'loading' && membersOut === 0;
  const peopleParked = held.lost && people.state === 'loading' && peopleOut === 0;
  const unread = membersParked && people.state !== 'loaded' && chosen === '' && role === 'viewer';

  if (adminOnly || unread) {
    return (
      <div className="administration-section project-members">
        <div ref={standardArea} role="status" tabIndex={-1} className="ui-focus-target project-members-standard">{standardOnly}</div>
        {statusArea}
      </div>
    );
  }

  // Project not found (D-5, D-12): the project read or the members read answered `project_not_found`,
  // or a change did. The project read's answer waits for the members read, which may answer
  // `administrator_only` instead (D-1); once that read has answered otherwise, or failed, the
  // project read's answer shows (whole-story review, finding 6).
  const notFoundMessage = gone
    ?? (members.state === 'notFound' ? members.message : null)
    ?? (project.state === 'notFound' && members.state !== 'loading' ? project.message : null);
  if (notFoundMessage !== null) {
    return (
      <section className="administration-section project-members" aria-labelledby={headingId}>
        <h2 id={headingId} ref={heading} tabIndex={-1} className="ui-focus-target">{TEXT.notFoundHeading}</h2>
        <p className="project-members-missing">{notFoundMessage}</p>
        <p className="projects-admin-back"><a href={PROJECTS_PATH} className="ui-focus-ring">{TEXT.backToProjects}</a></p>
        {statusArea}
      </section>
    );
  }

  const busy = sending !== null;
  const peopleById = new Map(people.state === 'loaded' ? people.accounts.map((entry) => [entry.id, entry]) : []);
  const isAdministratorAccount = (accountId) => peopleById.get(accountId)?.role === 'administrator';
  const registerRemove = (accountId, element) => {
    if (element) removeButtons.current.set(accountId, element);
    else removeButtons.current.delete(accountId);
  };

  // The Remove step's added line (D-8, D-9): oneself while the session's role is administrator; an
  // active administrator the people read holds; while the people are not read, that another active
  // member may be one (SCRUM-328); otherwise none.
  let stepExtra = null;
  if (removing) {
    const entry = peopleById.get(removing.accountId);
    if (removing.accountId === account.accountId && isAdministrator) stepExtra = TEXT.removeSelf;
    else if (entry?.role === 'administrator' && entry.active) stepExtra = TEXT.removeOtherAdministrator;
    // Not for a deactivated member, who cannot open the project (SCRUM-328).
    else if (people.state !== 'loaded' && removing.accountId !== account.accountId && members.state === 'loaded' && members.members.some((member) => member.accountId === removing.accountId && member.active)) stepExtra = TEXT.removeMayBeAdministrator;
  }

  let membersBody;
  if (members.state === 'loaded') {
    membersBody = members.members.length === 0
      ? <p className="projects-admin-quiet">{TEXT.empty}</p>
      : (
        <>
          {peopleFailed && people.state !== 'loaded' && <p className="projects-admin-quiet">{TEXT.administratorsUnmarked}</p>}
          <MembersTable
            members={members.members} isAdministratorAccount={isAdministratorAccount} busy={busy}
            onChangeRole={changeRole} onRemove={openRemove} registerRemove={registerRemove}
          />
          {removing && (
            <RemoveStep
              question={projectName.current
                ? TEXT.removeQuestion(removing.name, projectName.current)
                : TEXT.removeQuestionThisProject(removing.name)}
              extra={stepExtra} headingRef={stepHeading} busy={busy} onConfirm={confirmRemove} onCancel={cancelRemove}
            />
          )}
        </>
      );
  } else if (members.state === 'failed') {
    membersBody = (
      <div className="users-failure" role="alert">
        <p>{members.message}</p>
        <button ref={membersRetry} type="button" className="ui-button ui-button-secondary ui-button-busy-dim users-button secondary" {...held.button()} onClick={retryMembers}>{TEXT.tryAgain}</button>
      </div>
    );
  } else {
    membersBody = <p className="projects-admin-quiet">{membersParked ? REFUSALS.administrator_only.message : TEXT.loadingMembers}</p>;
  }

  let addBody = null;
  if (people.state === 'loading') {
    addBody = <p className="projects-admin-quiet">{peopleParked ? REFUSALS.administrator_only.message : TEXT.loadingPeople}</p>;
  } else if (people.state === 'failed') {
    addBody = (
      <div className="users-failure" role="alert">
        <p>{people.message}</p>
        <button ref={peopleRetry} type="button" className="ui-button ui-button-secondary ui-button-busy-dim users-button secondary" {...held.button()} onClick={retryPeople}>{TEXT.tryAgain}</button>
      </div>
    );
  } else if (offered && offered.length === 0) {
    // No one left: the cap line instead when the Users read was cut (D-6).
    addBody = <p className="projects-admin-quiet">{people.accountsTruncated ? TEXT.peopleCapped : TEXT.noneLeft}</p>;
  } else if (offered) {
    addBody = (
      <form className="project-members-form" onSubmit={add} noValidate>
        <div className="ui-field project-members-field">
          <label htmlFor={personId}>{TEXT.personLabel}</label>
          <select
            id={personId} ref={personField} className="ui-field-control" value={chosen}
            aria-invalid={personError ? 'true' : undefined} {...held.choice(personError ? personErrorId : undefined)}
            onChange={(event) => {
              if (held.lost) return;
              setChosen(event.target.value);
              if (event.target.value) setPersonError(false);
            }}
          >
            <option value="">{TEXT.choosePerson}</option>
            {offered.map((entry) => (
              <option key={entry.id} value={entry.id}>{TEXT.personOption(entry.name, entry.email, entry.role === 'administrator')}</option>
            ))}
          </select>
          {personError && <p id={personErrorId} className="ui-field-error project-members-error">{TEXT.noPerson}</p>}
        </div>
        <fieldset className="project-members-roles">
          <legend>{TEXT.roleLegend}</legend>
          {['editor', 'viewer'].map((value) => (
            <label key={value}>
              <input type="radio" className="ui-choice" name={roleName} value={value} checked={role === value} {...held.choice()} onChange={() => { if (!held.lost) setRole(value); }}/>
              {memberRoleText(value)}
            </label>
          ))}
        </fieldset>
        <div>
          <button type="submit" className="ui-button ui-button-primary ui-button-busy-dim users-button" {...held.button({ held: busy })}>{sending === 'add' ? TEXT.adding : TEXT.add}</button>
        </div>
        {people.accountsTruncated && <p className="users-capped">{TEXT.peopleCapped}</p>}
      </form>
    );
  }
  // Otherwise the members read has not answered: the add form is held (D-6).

  return (
    <section className="administration-section project-members" aria-labelledby={headingId}>
      <p className="projects-admin-back"><a href={PROJECTS_PATH} className="ui-focus-ring">{TEXT.backToProjects}</a></p>
      <h2 id={headingId} ref={heading} tabIndex={-1} className="ui-focus-target">{project.state === 'loaded' ? project.name : ''}</h2>
      {project.state === 'loading' && <p ref={projectLoading} tabIndex={-1} className="ui-focus-target projects-admin-quiet">{TEXT.loadingProject}</p>}
      {project.state === 'failed' && (
        <div className="users-failure" role="alert">
          <p>{project.message}</p>
          <button ref={projectRetry} type="button" className="ui-button ui-button-secondary ui-button-busy-dim users-button secondary" {...held.button()} onClick={retryProject}>{TEXT.tryAgain}</button>
        </div>
      )}
      <p className="project-members-open"><a href={projectPath(projectId)} className="ui-focus-ring">{TEXT.openProject}</a></p>
      <p className="project-members-note">{TEXT.administratorsLine}</p>
      {statusArea}
      <section className="project-members-part" aria-labelledby={membersHeadingId}>
        <h3 id={membersHeadingId} ref={membersHeading} tabIndex={-1} className="ui-focus-target">{TEXT.membersHeading}</h3>
        {membersBody}
      </section>
      <section className="project-members-part" aria-labelledby={addHeadingId}>
        <h3 id={addHeadingId} ref={addHeading} tabIndex={-1} className="ui-focus-target">{TEXT.addHeading}</h3>
        {addBody}
      </section>
    </section>
  );
}

/**
 * The members table (D-5, D-9, D-13): Name (a link to the person's detail, D-18, with the
 * Administrator chip for an administrator the people read holds), Email, Role (text), State (the
 * Active or Deactivated chip), Added, and the row's Make and Remove buttons, whose accessible names
 * begin with their labels and name the person by name and email (D-7, D-8).
 */
function MembersTable({ members, isAdministratorAccount, busy, onChangeRole, onRemove, registerRemove }) {
  const held = useRoleLost();
  const captionId = useId();
  return (
    <div className="ui-focus-ring users-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table className="users-table project-members-table">
        <caption id={captionId}>{TEXT.caption}</caption>
        <thead>
          <tr>
            {TEXT.columns.map((column) => <th key={column} scope="col">{column}</th>)}
            <th scope="col"><span className="sr-only">{TEXT.actions}</span></th>
          </tr>
        </thead>
        <tbody>
          {members.map((member) => {
            const label = member.role === 'editor' ? TEXT.makeViewer : TEXT.makeEditor;
            return (
              <tr key={member.accountId}>
                <th scope="row">
                  <span className="project-members-name">
                    <a href={userPath(member.accountId)} className="ui-focus-ring">{member.name}</a>
                    {isAdministratorAccount(member.accountId) && <RoleChip role="administrator"/>}
                  </span>
                </th>
                <td>{member.email}</td>
                <td>{memberRoleText(member.role)}</td>
                <td>
                  {member.active
                    ? <StateChip kind="active">{TEXT.active}</StateChip>
                    : <StateChip kind="deactivated">{TEXT.deactivated}</StateChip>}
                </td>
                <td>{addedDate(member.addedAt)}</td>
                <td>
                  <span className="project-members-actions">
                    <button
                      type="button" className="ui-button ui-button-secondary ui-button-busy-dim users-button secondary project-members-action"
                      aria-label={TEXT.rowLabel(label, member.name, member.email)} {...held.button({ held: busy })}
                      onClick={() => onChangeRole(member)}
                    >
                      {label}
                    </button>
                    <button
                      ref={(element) => registerRemove(member.accountId, element)}
                      type="button" className="ui-button ui-button-secondary ui-button-busy-dim users-button secondary project-members-action"
                      aria-label={TEXT.rowLabel(TEXT.remove, member.name, member.email)} {...held.button({ held: busy })}
                      onClick={() => onRemove(member)}
                    >
                      {TEXT.remove}
                    </button>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The Remove step (D-8; criterion 4; story 1.10's D-15 pattern), under the members table: a group
 * named by its question, which is its heading; the explanation that earlier entries stay; the added
 * line for oneself, another administrator or one who may be (D-9, SCRUM-328); Remove (held while a
 * change is out) and Cancel.
 */
function RemoveStep({ question, extra, headingRef, busy, onConfirm, onCancel }) {
  const held = useRoleLost();
  const headingId = useId();
  return (
    <div role="group" aria-labelledby={headingId} className="user-detail-step project-members-step">
      <h4 id={headingId} ref={headingRef} tabIndex={-1} className="ui-focus-target">{question}</h4>
      <p>{TEXT.removeDetail}</p>
      {extra && <p className="project-members-step-extra">{extra}</p>}
      <div className="user-detail-step-actions">
        <button type="button" className="ui-button ui-button-primary ui-button-busy-dim users-button" {...held.button({ held: busy })} onClick={onConfirm}>{TEXT.remove}</button>
        <button type="button" className="ui-button ui-button-secondary ui-button-busy-dim users-button secondary" onClick={onCancel}>{TEXT.cancel}</button>
      </div>
    </div>
  );
}
