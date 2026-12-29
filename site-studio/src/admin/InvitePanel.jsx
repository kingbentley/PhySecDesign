import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from '@phosphor-icons/react';
import { PanelDialog } from '../ui/PanelDialog.jsx';
import { readProjects } from '../projects/projectsClient.js';
import { TWO_STEP_DIALOG_OPENED_EVENT } from '../twoStepRequired.js';
import {
  INVITATION_MESSAGES as TEXT, INVITATION_PROJECT_ROLES, INVITE_FIELDS, invitationSecretOf, readEmailWorking, sendInvitationEmail, submitInvite,
} from './invitationClient.js';
import { INVITE_FIELD_MESSAGES, checkInviteFields, expirySentence } from './invitationRules.js';
import { Field } from '../ui/Field.jsx';
import { Message } from '../ui/Message.jsx';
import { copyText } from '../ui/copyText.js';
import { useFocusOnMount } from '../ui/useFocusOnMount.js';
import './invitation.css';

// The invite panel (S-30, story 1.4, CAP-1, D-9, D-11). Since story 1.10 (spec 5, D-8) it is opened
// from Users' "Invite a person" and loaded only then. A labelled dialog: focus moves into it, Tab
// stays inside, and Escape or Close returns focus to that button (`onClose`). The link is shown
// once; closing the panel discards it (D-9). Story 1.10: each invite names the account the page
// shows (`accountId`, the page binding, D-6), so the server refuses it if another account has signed
// in since; the projects section (D-6) offers each project of the projects read with Not added,
// Editor or Viewer, and the chosen ones are sent as `projects`. Every refusal keeps what was entered
// and sends nothing again (D-18).

const EMPTY = { email: '', name: '', role: 'standard' };
const COPY_FAILED = 'Select the link and copy it.';

/**
 * The projects section (D-6): the projects read's list (an administrator's: every
 * project, or the first 2,000 by name and any already chosen, with a line saying so, story 2.1), each with Not added (the default), Editor and Viewer. `projects` is `{ state: 'loading' }`, `{ state:
 * 'failed' }` or `{ state: 'loaded', list, truncated, partial }` (`failed` too: a read again over a
 * partial list failed, its rows kept); `choices` maps a project's id to `editor` or `viewer`;
 * `line` is a refusal's line (D-18), which the section shows and is described by. While it is shown,
 * each chosen project's choice (Editor or Viewer), a radio group (a role that supports
 * `aria-invalid`, which the section's plain group does not), is marked invalid and described by it
 * too; a project left at Not added was not part of what was refused (pull request 21, round 1,
 * finding 4).
 */
function ProjectsSection({ projects, choices, onChoose, line, sectionRef, held }) {
  const hintId = useId();
  const lineId = useId();
  const groupName = useId();
  return (
    <fieldset
      ref={sectionRef} tabIndex={-1} className="ui-focus-target invite-projects"
      aria-describedby={line ? `${hintId} ${lineId}` : hintId}
    >
      <legend>{TEXT.projectsHeading}</legend>
      <p id={hintId} className="ui-field-hint invite-hint">{TEXT.projectsHint}</p>
      {line && <p id={lineId} className="ui-field-error invite-field-error">{line}</p>}
      {(projects.state === 'failed' || projects.failed) && (
        <p role="status" className="ui-field-hint invite-projects-note">{projects.failed ? TEXT.projectsPartial : TEXT.projectsNotLoaded}</p>
      )}
      {projects.state === 'loaded' && projects.list.length === 0 && <p className="ui-field-hint invite-projects-note">{TEXT.noProjects}</p>}
      {projects.state === 'loaded' && projects.list.length > 0 && (
        <ul className="invite-project-list">
          {projects.list.map((project) => (
            <li key={project.id}>
              <fieldset
                className="invite-project" role="radiogroup" aria-labelledby={`${groupName}-${project.id}-name`}
                aria-invalid={line && choices[project.id] ? true : undefined}
                aria-describedby={line && choices[project.id] ? lineId : undefined}
              >
                <legend id={`${groupName}-${project.id}-name`}>{project.name}</legend>
                <div className="invite-project-roles">
                  {INVITATION_PROJECT_ROLES.map(([value, label]) => (
                    <label key={value} className="invite-radio">
                      <input
                        className="ui-choice ui-focus-ring" type="radio" name={`${groupName}-${project.id}`} value={value}
                        checked={(choices[project.id] ?? 'none') === value} {...held.choice()} onChange={() => { if (!held.lost) onChoose(project.id, value); }}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </li>
          ))}
        </ul>
      )}
      {projects.state === 'loaded' && projects.truncated && <p className="ui-field-hint invite-projects-note">{TEXT.projectsCapped}</p>}
    </fieldset>
  );
}

/**
 * `answered` with the chosen projects of the list shown that it leaves out, each before the row it
 * stood before, so that no row moves and focus stays where it is.
 */
function withChosen(answered, shown, choices) {
  const list = [...answered];
  let next = list.length;
  for (const project of [...shown].reverse()) {
    const at = list.findIndex((each) => each.id === project.id);
    if (at !== -1) next = at;
    else if (choices[project.id]) list.splice(next, 0, project);
  }
  return list;
}

function InviteForm({ accountId, onInvited, onCreated, onSessionLost, onAccountChanged, loadProjects, late, held }) {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [general, setGeneral] = useState({ message: '' });
  const [sending, setSending] = useState(false);
  // The projects read and the choices made in it (D-6), and a refusal's line for the section (D-18).
  const [projects, setProjects] = useState({ state: 'loading' });
  const [choices, setChoices] = useState({});
  const [projectsLine, setProjectsLine] = useState({ message: '' });
  const projectsRef = useRef(null);
  const projectsRead = useRef(0);
  const inFlight = useRef(false);
  const refs = useRef({});
  const generalRef = useRef(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  const sessionLostNow = useRef(onSessionLost);
  sessionLostNow.current = onSessionLost;
  // Layout effects, so focus has moved before the person can start typing (story 1.5 spec 7): the
  // panel appears once its code has loaded, and the alert once a reply has come.
  useLayoutEffect(() => { refs.current.email?.focus(); }, []);
  useLayoutEffect(() => { if (general.message) generalRef.current?.focus(); }, [general]);
  useLayoutEffect(() => { if (projectsLine.message) projectsRef.current?.focus(); }, [projectsLine]);

  const lostNow = useRef(held.lost);
  // How often the role has been lost, so that an answer knows of a loss that has ended since.
  const losses = useRef(0);
  if (held.lost && !lostNow.current) losses.current += 1;
  lostNow.current = held.lost;
  // Whether focus was in the list as an answer came, for a row that goes with it.
  const focusInList = useRef(false);
  const choicesNow = useRef(choices);
  choicesNow.current = choices;
  // Reads the projects; the list shown stays until the answer, and a read that fails takes no row
  // away, so a read again keeps the choices on screen (D-18). Any answer but a list, on the first
  // read, is the failure line: inviting without projects stays possible. A list is partial when it was
  // asked for, answered or shown while the role was lost, a standard user's own then (SCRUM-274).
  // `gone`: the read after a chosen project was gone.
  const readProjectList = useCallback(async ({ gone = false } = {}) => {
    const mine = ++projectsRead.current;
    const askedLost = lostNow.current;
    const lossesAtStart = losses.current;
    let outcome;
    try {
      outcome = await loadProjects();
    } catch {
      outcome = { kind: 'failed' };
    }
    // Refused as not signed in: the session is read, as after a refused invite (SCRUM-308).
    if (outcome?.kind === 'signedOut') sessionLostNow.current?.(outcome.message);
    if (!live.current || mine !== projectsRead.current) return;
    const own = askedLost || lostNow.current || losses.current !== lossesAtStart;
    const section = projectsRef.current;
    // Noted for a list alone: only that can take a focused row away.
    if (outcome?.kind === 'list') focusInList.current = document.activeElement !== section && Boolean(section?.contains(document.activeElement));
    setProjects((current) => {
      const shown = current.state === 'loaded' ? current : null;
      if (outcome?.kind === 'list') {
        // A list that may not be the whole one does not show that a chosen project is gone: it stays.
        // Not a cut one read because one was gone: that one would be refused for ever.
        const list = shown && (own || (outcome.projectsTruncated && !gone)) ? withChosen(outcome.projects, shown.list, choicesNow.current) : outcome.projects;
        return { state: 'loaded', list, truncated: outcome.projectsTruncated, partial: own };
      }
      if (!shown) return { state: 'failed' };
      if (!shown.partial) return shown;
      // Over a partial list a line says so; an empty one is not left to say that there are no projects.
      return shown.list.length > 0 ? { ...shown, failed: true } : { state: 'failed' };
    });
  }, [loadProjects]);
  useEffect(() => { readProjectList(); }, [readProjectList]);
  // A focused row that went leaves focus on the body: the section takes it. Focus elsewhere stays.
  useLayoutEffect(() => {
    if (focusInList.current && document.activeElement === document.body) projectsRef.current?.focus();
    focusInList.current = false;
  }, [projects]);
  // The role lost: the list shown may have been a standard user's own already. Given back: it is read
  // again, the choices kept (SCRUM-274).
  const wasLost = useRef(held.lost);
  useEffect(() => {
    if (held.lost) setProjects((current) => (current.state === 'loaded' ? { ...current, partial: true } : current));
    else if (wasLost.current) readProjectList();
    wasLost.current = held.lost;
  }, [held.lost, readProjectList]);

  function choose(projectId, role) {
    setChoices((current) => {
      const next = { ...current };
      if (role === 'none') delete next[projectId];
      else next[projectId] = role;
      return next;
    });
    setProjectsLine((current) => (current.message ? { message: '' } : current));
  }

  const change = (field) => (event) => {
    if (held.lost) return;
    const value = event.target.value;
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  async function submit(event) {
    event.preventDefault();
    if (held.lost || inFlight.current) return;
    setGeneral({ message: '' });
    setProjectsLine({ message: '' });
    const { errors: found, input } = checkInviteFields(values);
    setErrors(found);
    const first = INVITE_FIELDS.find((field) => found[field]);
    if (first) { refs.current[first]?.focus(); return; }
    // The chosen projects of the list as shown, in its order (D-6); none when it was not read.
    const chosen = projects.state === 'loaded'
      ? projects.list.filter((project) => choices[project.id]).map((project) => ({ projectId: project.id, role: choices[project.id] }))
      : [];
    inFlight.current = true;
    setSending(true);
    // When it was sent: invitations of one email can end in another order (SCRUM-306).
    const sentAt = late.stamp();
    let result;
    let lost = null;
    try {
      result = await submitInvite({ accountId, ...input, projects: chosen });
      // Not signed in: nothing is shown until the session read answers (E1); the form stays busy.
      // The read is the page's, so it runs even when the panel has closed meanwhile.
      if (result.kind === 'signedOut') lost = (await onSessionLost?.(result.message)) ?? null;
    } finally {
      inFlight.current = false;
      if (live.current) setSending(false);
    }
    // A demoted administrator's invite (story 1.9's D-10, review finding E11; story 1.10's D-17), or
    // one refused `account_changed` (D-18): the session is read, so the page learns the new role or
    // account at once; the panel stays with what was entered. The read is the page's, so it runs even
    // when the panel has closed meanwhile (pull request 20, review round 1, finding 1).
    if (result.kind === 'adminOnly' || result.kind === 'accountChanged') onAccountChanged?.();
    // A new invitation ends what one it outlives, for that email, has to say (SCRUM-306).
    if (result.kind === 'invited') late.noteInvited({ accountId, email: input.email, sentAt, expiresAt: result.expiresAt });
    // The panel closed before the reply came: the administrator is told of an invitation that was made,
    // and can then have its link, or of one that may have been made (SCRUM-306). Before `onCreated`, so
    // that the read it starts is judged against the entry.
    if (!live.current && (result.kind === 'invited' || result.kind === 'noAnswer')) {
      late.add({ accountId, name: input.name.trim(), email: input.email, link: result.link, expiresAt: result.expiresAt, sentAt });
    }
    // A new invitation, or one that may have been made (story 12.1): the page reads Users again, whether or not the
    // panel is still open (D-8).
    if (result.kind === 'invited' || result.kind === 'noAnswer') onCreated?.();
    // Otherwise a reply arriving after the panel closed is ignored (story 1.9's D-10, review finding E13).
    if (!live.current) return;
    if (result.kind === 'invited') return onInvited({ name: input.name.trim(), link: result.link, expiresAt: result.expiresAt });
    if (result.kind === 'signedOut') {
      if (lost && live.current) setGeneral({ message: lost });
      return;
    }
    if (result.kind === 'field') {
      setErrors({ [result.field]: result.message ?? INVITE_FIELD_MESSAGES[result.field] });
      refs.current[result.field]?.focus();
      return;
    }
    // A chosen project is gone (D-18): the section's line, focus there, and the list read again; the
    // other choices stay.
    if (result.kind === 'projectGone') {
      setProjectsLine({ message: result.message });
      readProjectList({ gone: true });
      return;
    }
    if (result.kind === 'projects') {
      setProjectsLine({ message: result.message });
      return;
    }
    setGeneral({ message: result.message });
  }

  const describedBy = (field) => (errors[field] ? `invite-${field}-error` : undefined);
  const fieldError = (field) => errors[field] && <p id={`invite-${field}-error`} className="ui-field-error invite-field-error">{errors[field]}</p>;

  return (
    <form className="invite-form" noValidate onSubmit={submit}>
      <Field
        id="invite-email" label="Email" type="email" autoComplete="off" spellCheck={false} autoCapitalize="none"
        inputRef={(element) => { refs.current.email = element; }}
        value={values.email} onChange={change('email')} readOnly={held.field().readOnly} describedBy={held.field()['aria-describedby']} data-role-held={held.field()['data-role-held']}
        error={errors.email} className="invite-field" errorClassName="invite-field-error"
      />
      <Field
        id="invite-name" label="Name" type="text" autoComplete="off"
        inputRef={(element) => { refs.current.name = element; }}
        value={values.name} onChange={change('name')} readOnly={held.field().readOnly} describedBy={held.field()['aria-describedby']} data-role-held={held.field()['data-role-held']}
        error={errors.name} className="invite-field" errorClassName="invite-field-error"
      />
      <fieldset className="invite-role" aria-describedby={describedBy('role')}>
        <legend>Role</legend>
        {[['standard', 'Standard user'], ['administrator', 'Administrator']].map(([value, label], index) => (
          <label key={value} className="invite-radio">
            <input
              className="ui-choice ui-focus-ring" type="radio" name="invite-role" value={value}
              ref={index === 0 ? (element) => { refs.current.role = element; } : undefined}
              checked={values.role === value} onChange={change('role')} {...held.choice()}
            />
            <span>{label}</span>
          </label>
        ))}
        {fieldError('role')}
      </fieldset>
      <ProjectsSection projects={projects} choices={choices} onChoose={choose} line={projectsLine.message} sectionRef={projectsRef} held={held}/>
      <Message messageRef={generalRef} className="invite-alert" empty={!general.message}>
        {general.message}
      </Message>
      <button type="submit" className="ui-button ui-button-primary ui-button-busy-fill invite-button" {...held.button({ held: sending })}>
        {sending ? 'Creating invitation…' : 'Create invitation'}
      </button>
    </form>
  );
}

/**
 * The link shown (D-9). Story 1.17, spec 9 (D-10, D-11; criteria 4, 15, 20): "Email it" beside Copy link,
 * only while the settings read, made when the link is shown, says email is working (a failed read means no
 * button). Sending holds only that button; the link stays on screen, selectable and copyable, before,
 * during and after. Its status line is its own, apart from Copy's. A reply that comes after the panel
 * closed, or after "Invite another person" (either unmounts this part), is ignored; a lost session, a
 * demotion and `account_changed` behave as the invite does, their session reads running even then.
 * Deferred row 1375, for this panel: a copy result older than the last press is dropped.
 */
function InviteResult({ result, accountId, onAnother, onSessionLost, onAccountChanged, loadEmailWorking, sendEmail }) {
  const linkRef = useRef(null);
  const headingRef = useFocusOnMount();
  // 'idle', 'copied' or 'failed': the status line says "Copied" or how to copy by hand.
  const [copy, setCopy] = useState('idle');
  const copyPress = useRef(0);
  // "Email it": shown once the settings read says email is working; its press in flight; its own line
  // (`ok` for the accepted one); "Email it again" once one was accepted.
  const [emailWorking, setEmailWorking] = useState(false);
  const [emailSending, setEmailSending] = useState(false);
  const [emailLine, setEmailLine] = useState({ message: '', ok: false });
  const [emailAccepted, setEmailAccepted] = useState(false);
  const emailInFlight = useRef(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  useEffect(() => {
    let current = true;
    loadEmailWorking().then((working) => { if (current) setEmailWorking(working === true); }, () => {});
    return () => { current = false; };
  }, [loadEmailWorking]);

  function copyFailed() {
    setCopy('failed');
    linkRef.current?.focus();
    linkRef.current?.select();
  }

  async function copyLink() {
    const press = ++copyPress.current;
    // Cleared first, so a refused or successful copy is announced afresh; with no clipboard API the failure is set in the same handler, so it renders once.
    setCopy('idle');
    const pending = copyText(result.link);
    if (pending === false) { copyFailed(); return; }
    const copied = await pending;
    // A result older than the last press, or one that comes after the panel closed, is dropped.
    if (!live.current || press !== copyPress.current) return;
    if (copied) setCopy('copied');
    else copyFailed();
  }

  async function emailLink() {
    if (emailInFlight.current) return;
    emailInFlight.current = true;
    setEmailSending(true);
    // Cleared first, so the next line is announced afresh.
    setEmailLine({ message: '', ok: false });
    let outcome;
    let lost = null;
    try {
      outcome = await sendEmail({ accountId, secret: invitationSecretOf(result.link) });
      // Not signed in: nothing is shown until the session read answers (as the invite, E1). The read is
      // the page's, so it runs even when the panel has closed meanwhile.
      if (outcome.kind === 'signedOut') lost = (await onSessionLost?.(outcome.message)) ?? null;
    } finally {
      emailInFlight.current = false;
      if (live.current) setEmailSending(false);
    }
    // A demotion or another account: the session is read, whether or not the panel is still open (as the invite).
    if (outcome.kind === 'adminOnly' || outcome.kind === 'accountChanged') onAccountChanged?.();
    if (!live.current) return;
    if (outcome.kind === 'signedOut') {
      if (lost) setEmailLine({ message: lost, ok: false });
      return;
    }
    if (outcome.kind === 'sent') setEmailAccepted(true);
    setEmailLine({ message: outcome.message, ok: outcome.kind === 'sent' });
  }

  let emailLabel = TEXT.emailIt;
  if (emailSending) emailLabel = TEXT.emailSending;
  else if (emailAccepted) emailLabel = TEXT.emailAgain;

  return (
    <div className="invite-result">
      <h3 ref={headingRef} tabIndex={-1} className="ui-focus-target invite-result-heading">
        <label htmlFor="invite-link">{`Invitation link for ${result.name}`}</label>
      </h3>
      <input
        id="invite-link" ref={linkRef} className="ui-field-control invite-link" type="text" readOnly value={result.link}
        spellCheck={false} onFocus={(event) => event.target.select()}
      />
      <div className="invite-copy-row">
        <button type="button" className="ui-button ui-button-primary ui-button-busy-fill invite-button" onClick={copyLink}>Copy link</button>
        {emailWorking && (
          <button
            type="button" className="ui-button ui-button-secondary ui-button-busy-dim invite-secondary"
            aria-disabled={emailSending ? true : undefined} onClick={emailLink}
          >
            {emailLabel}
          </button>
        )}
        <p role="status" className={copy === 'failed' ? 'invite-copy-status invite-copy-failed' : 'invite-copy-status'} data-testid="invite-copy-status">
          {copy === 'copied' ? 'Copied' : copy === 'failed' ? COPY_FAILED : ''}
        </p>
      </div>
      {emailWorking && (
        <p role="status" className={emailLine.ok ? 'invite-email-status' : 'invite-email-status invite-email-failed'} data-testid="invite-email-status">
          {emailLine.message}
        </p>
      )}
      <p className="invite-expiry" data-testid="invite-expiry">{expirySentence(result.expiresAt)}</p>
      <button type="button" className="ui-button ui-button-secondary invite-secondary" onClick={onAnother}>Invite another person</button>
    </div>
  );
}

/**
 * The panel. `onClose` closes it and returns focus to Users' "Invite a person"; `onSessionLost`
 * takes an invite refused as not signed in: it reads the session first and resolves to the line the
 * form shows, or null (story 1.6, spec 7a2, E1); a projects read refused so calls it too (SCRUM-308). `onAccountChanged` reads the session after an
 * invite refused `administrator_only` or `account_changed`, whether or not the panel is still open.
 * `onInviteCreated` is told of each invitation made, or that may have been (Users is read again, D-8). `accountId` is the
 * account the page shows, sent with each invite (story 1.10, D-6). `administrator` is the role as the
 * session now shows it: when it drops, a panel showing a just-made link closes, as the demotion
 * cancelled that invitation (story 1.9's D-8 as extended; D-17 (a)), while a panel with unsaved
 * fields stays. `loadProjects` reads the projects (`readProjects` unless given). Story 1.17, spec 9:
 * `initialResult` is a link to show at once, `{ name, link, expiresAt }`: one whose reply came after an
 * earlier panel closed (SCRUM-306).
 * `loadEmailWorking` tells whether email is working when a link is shown (`readEmailWorking` unless
 * given), and `sendEmail` sends "Email it" (`sendInvitationEmail` unless given); `onSessionLost` and
 * `onAccountChanged` serve its replies as they serve the invite's.
 * `late` is the page's `{ stamp, noteInvited, add }` of `lateInvitations.js` (SCRUM-306), not imported here.
 * `held` is the page's `roleHeld` and `heldNotice` its notice for the role lost with the panel open (SCRUM-274),
 * handed in for the same reason.
 */
export default function InvitePanel({
  accountId, administrator = true, onClose, onSessionLost, onAccountChanged, onInviteCreated, loadProjects = readProjects,
  loadEmailWorking = readEmailWorking, sendEmail = sendInvitationEmail, initialResult = null, late, held, heldNotice,
}) {
  const headingId = useId();
  // The link lives only in this state: closing the panel unmounts it and discards the link (D-9).
  const [result, setResult] = useState(initialResult);
  const [form, setForm] = useState(0);

  // The role dropped with a link shown (D-17 (a)): closed before the browser paints that render.
  useLayoutEffect(() => {
    if (result && !administrator) onClose();
  }, [result, administrator, onClose]);

  // Story 1.11 (D-17): the set-up-only dialog opened over the page; the panel closes at once, as My
  // account does, so that dialog is the only one open (whole-story review, finding 3). What was
  // entered, and a link shown, go with it, as on Close.
  const onCloseNow = useRef(onClose);
  onCloseNow.current = onClose;
  useEffect(() => {
    const closeNow = () => onCloseNow.current();
    window.addEventListener(TWO_STEP_DIALOG_OPENED_EVENT, closeNow);
    return () => window.removeEventListener(TWO_STEP_DIALOG_OPENED_EVENT, closeNow);
  }, []);

  // Drawn on the document's body, outside the app header, so no header style reaches it.
  return createPortal(
    // The backdrop does not close the panel: a stray press must not discard the one-time link (D-9).
    // The shell (src/ui/PanelDialog.jsx) holds the dialog stack layer, Escape and the Tab trap; the
    // page decides what Escape does and keeps its own focus moves.
    <PanelDialog className="invite-backdrop" panelClassName="invite-panel" labelledBy={headingId} onRequestClose={onClose}>
      <div className="invite-header">
        <h2 id={headingId}>Invite a person</h2>
        <button type="button" className="ui-button ui-button-quiet invite-close" onClick={onClose}><X size={18} aria-hidden="true"/>Close</button>
      </div>
      {heldNotice}
      {result
        ? (
          <InviteResult
            result={result} accountId={accountId} onAnother={() => { setResult(null); setForm((count) => count + 1); }}
            onSessionLost={onSessionLost} onAccountChanged={onAccountChanged} loadEmailWorking={loadEmailWorking} sendEmail={sendEmail}
          />
        )
        : (
          <InviteForm
            key={form} accountId={accountId} onInvited={setResult} onCreated={onInviteCreated}
            onSessionLost={onSessionLost} onAccountChanged={onAccountChanged} loadProjects={loadProjects} late={late} held={held}
          />
        )}
    </PanelDialog>,
    document.body,
  );
}
