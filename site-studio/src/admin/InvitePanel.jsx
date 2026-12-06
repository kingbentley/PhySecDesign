import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from '@phosphor-icons/react';
import { openLayer } from '../modalLayer.js';
import { readProjects } from '../projects/projectsClient.js';
import { TWO_STEP_DIALOG_OPENED_EVENT } from '../twoStepRequired.js';
import { INVITATION_MESSAGES as TEXT, INVITATION_PROJECT_ROLES, INVITE_FIELDS, submitInvite } from './invitationClient.js';
import { INVITE_FIELD_MESSAGES, checkInviteFields, expirySentence } from './invitationRules.js';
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

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), [tabindex]:not([tabindex="-1"])';

/**
 * The projects section (D-6): the projects read's list (an administrator's: every project), each with
 * Not added (the default), Editor and Viewer. `projects` is `{ state: 'loading' }`, `{ state:
 * 'failed' }` or `{ state: 'loaded', list }`; `choices` maps a project's id to `editor` or `viewer`;
 * `line` is a refusal's line (D-18), which the section shows and is described by. While it is shown,
 * each chosen project's choice (Editor or Viewer), a radio group (a role that supports
 * `aria-invalid`, which the section's plain group does not), is marked invalid and described by it
 * too; a project left at Not added was not part of what was refused (pull request 21, round 1,
 * finding 4).
 */
function ProjectsSection({ projects, choices, onChoose, line, sectionRef }) {
  const hintId = useId();
  const lineId = useId();
  const groupName = useId();
  return (
    <fieldset
      ref={sectionRef} tabIndex={-1} className="invite-projects"
      aria-describedby={line ? `${hintId} ${lineId}` : hintId}
    >
      <legend>{TEXT.projectsHeading}</legend>
      <p id={hintId} className="invite-hint">{TEXT.projectsHint}</p>
      {line && <p id={lineId} className="invite-field-error">{line}</p>}
      {projects.state === 'failed' && <p role="status" className="invite-projects-note">{TEXT.projectsNotLoaded}</p>}
      {projects.state === 'loaded' && projects.list.length === 0 && <p className="invite-projects-note">{TEXT.noProjects}</p>}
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
                        type="radio" name={`${groupName}-${project.id}`} value={value}
                        checked={(choices[project.id] ?? 'none') === value} onChange={() => onChoose(project.id, value)}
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
    </fieldset>
  );
}

function InviteForm({ accountId, onInvited, onCreated, onSessionLost, onAccountChanged, loadProjects }) {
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
  // Layout effects, so focus has moved before the person can start typing (story 1.5 spec 7): the
  // panel appears once its code has loaded, and the alert once a reply has come.
  useLayoutEffect(() => { refs.current.email?.focus(); }, []);
  useLayoutEffect(() => { if (general.message) generalRef.current?.focus(); }, [general]);
  useLayoutEffect(() => { if (projectsLine.message) projectsRef.current?.focus(); }, [projectsLine]);

  // Reads the projects; the list shown stays until the answer, so a read again keeps the choices on
  // screen. Any answer but a list, on the first read, is the failure line: inviting without projects
  // stays possible.
  const readProjectList = useCallback(async () => {
    const mine = ++projectsRead.current;
    let outcome;
    try {
      outcome = await loadProjects();
    } catch {
      outcome = { kind: 'failed' };
    }
    if (!live.current || mine !== projectsRead.current) return;
    // A read again that fails (after a chosen project was gone) keeps the list already shown, so the
    // choices made there stay on screen and are sent (D-18: every refusal keeps what was entered).
    setProjects((current) => {
      if (outcome?.kind === 'list') return { state: 'loaded', list: outcome.projects };
      return current.state === 'loaded' ? current : { state: 'failed' };
    });
  }, [loadProjects]);
  useEffect(() => { readProjectList(); }, [readProjectList]);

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
    if (inFlight.current) return;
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
    // A new invitation: the page reads Users again, whether or not the panel is still open (D-8).
    if (result.kind === 'invited') onCreated?.();
    // Otherwise a reply arriving after the panel closed is ignored (story 1.9's D-10, review finding
    // E13). An invitation the server made is then live without its link being shown (the ruled limit
    // of E13).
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
      readProjectList();
      return;
    }
    if (result.kind === 'projects') {
      setProjectsLine({ message: result.message });
      return;
    }
    setGeneral({ message: result.message });
  }

  const describedBy = (field) => (errors[field] ? `invite-${field}-error` : undefined);
  const fieldError = (field) => errors[field] && <p id={`invite-${field}-error`} className="invite-field-error">{errors[field]}</p>;

  return (
    <form className="invite-form" noValidate onSubmit={submit}>
      <div className="invite-field">
        <label htmlFor="invite-email">Email</label>
        <input
          id="invite-email" type="email" autoComplete="off" spellCheck={false} autoCapitalize="none"
          ref={(element) => { refs.current.email = element; }}
          value={values.email} onChange={change('email')}
          aria-invalid={errors.email ? true : undefined} aria-describedby={describedBy('email')}
        />
        {fieldError('email')}
      </div>
      <div className="invite-field">
        <label htmlFor="invite-name">Name</label>
        <input
          id="invite-name" type="text" autoComplete="off"
          ref={(element) => { refs.current.name = element; }}
          value={values.name} onChange={change('name')}
          aria-invalid={errors.name ? true : undefined} aria-describedby={describedBy('name')}
        />
        {fieldError('name')}
      </div>
      <fieldset className="invite-role" aria-describedby={describedBy('role')}>
        <legend>Role</legend>
        {[['standard', 'Standard user'], ['administrator', 'Administrator']].map(([value, label], index) => (
          <label key={value} className="invite-radio">
            <input
              type="radio" name="invite-role" value={value}
              ref={index === 0 ? (element) => { refs.current.role = element; } : undefined}
              checked={values.role === value} onChange={change('role')}
            />
            <span>{label}</span>
          </label>
        ))}
        {fieldError('role')}
      </fieldset>
      <ProjectsSection projects={projects} choices={choices} onChoose={choose} line={projectsLine.message} sectionRef={projectsRef}/>
      <div ref={generalRef} tabIndex={-1} role="alert" className={general.message ? 'invite-alert' : 'invite-alert invite-alert-empty'}>
        {general.message}
      </div>
      <button type="submit" className="invite-button" aria-disabled={sending ? true : undefined}>
        {sending ? 'Creating invitation…' : 'Create invitation'}
      </button>
    </form>
  );
}

function InviteResult({ result, onAnother }) {
  const linkRef = useRef(null);
  const headingRef = useRef(null);
  // 'idle', 'copied' or 'failed': the status line says "Copied" or how to copy by hand.
  const [copy, setCopy] = useState('idle');
  // A layout effect: the result appears after the invite's reply (story 1.5 spec 7).
  useLayoutEffect(() => { headingRef.current?.focus(); }, []);

  async function copyLink() {
    // Cleared first, so each attempt's outcome is announced afresh.
    setCopy('idle');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('No clipboard');
      await navigator.clipboard.writeText(result.link);
      setCopy('copied');
    } catch {
      setCopy('failed');
      linkRef.current?.focus();
      linkRef.current?.select();
    }
  }

  return (
    <div className="invite-result">
      <h3 ref={headingRef} tabIndex={-1} className="invite-result-heading">
        <label htmlFor="invite-link">{`Invitation link for ${result.name}`}</label>
      </h3>
      <input
        id="invite-link" ref={linkRef} className="invite-link" type="text" readOnly value={result.link}
        spellCheck={false} onFocus={(event) => event.target.select()}
      />
      <div className="invite-copy-row">
        <button type="button" className="invite-button" onClick={copyLink}>Copy link</button>
        <p role="status" className={copy === 'failed' ? 'invite-copy-status invite-copy-failed' : 'invite-copy-status'} data-testid="invite-copy-status">
          {copy === 'copied' ? 'Copied' : copy === 'failed' ? COPY_FAILED : ''}
        </p>
      </div>
      <p className="invite-expiry" data-testid="invite-expiry">{expirySentence(result.expiresAt)}</p>
      <button type="button" className="invite-secondary" onClick={onAnother}>Invite another person</button>
    </div>
  );
}

/**
 * The panel. `onClose` closes it and returns focus to Users' "Invite a person"; `onSessionLost`
 * takes an invite refused as not signed in: it reads the session first and resolves to the line the
 * form shows, or null (story 1.6, spec 7a2, E1). `onAccountChanged` reads the session after an
 * invite refused `administrator_only` or `account_changed`, whether or not the panel is still open.
 * `onInviteCreated` is told of each invitation made (Users is read again, D-8). `accountId` is the
 * account the page shows, sent with each invite (story 1.10, D-6). `administrator` is the role as the
 * session now shows it: when it drops, a panel showing a just-made link closes, as the demotion
 * cancelled that invitation (story 1.9's D-8 as extended; D-17 (a)), while a panel with unsaved
 * fields stays. `loadProjects` reads the projects (`readProjects` unless given).
 */
export default function InvitePanel({ accountId, administrator = true, onClose, onSessionLost, onAccountChanged, onInviteCreated, loadProjects = readProjects }) {
  const headingId = useId();
  const dialog = useRef(null);
  // The link lives only in this state: closing the panel unmounts it and discards the link (D-9).
  const [result, setResult] = useState(null);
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

  // A layout effect, so Escape and the Tab trap work from the moment the panel can be seen (it
  // appears once its code has loaded; a passive effect could run after a first key press).
  // The dialog stack (story 1.6, spec 7a1, D-10): the key handler below acts only while the panel
  // is the top dialog, so the session-ended dialog opened over it takes Tab and Escape.
  const layer = useRef(null);
  useLayoutEffect(() => {
    layer.current = openLayer({ element: dialog.current });
    return () => {
      layer.current?.close();
      layer.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    function keydown(event) {
      if (layer.current && !layer.current.isTop()) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialog.current) return;
      const items = [...dialog.current.querySelectorAll(FOCUSABLE)].filter((element) => element.offsetParent !== null || element === document.activeElement);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const inside = dialog.current.contains(document.activeElement);
      if (event.shiftKey && (document.activeElement === first || !inside)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !inside)) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener('keydown', keydown, true);
    return () => document.removeEventListener('keydown', keydown, true);
  }, [onClose]);

  // Drawn on the document's body, outside the app header, so no header style reaches it.
  return createPortal(
    // The backdrop does not close the panel: a stray press must not discard the one-time link (D-9).
    <div className="invite-backdrop">
      <div ref={dialog} className="invite-panel" role="dialog" aria-modal="true" aria-labelledby={headingId}>
        <div className="invite-header">
          <h2 id={headingId}>Invite a person</h2>
          <button type="button" className="invite-close" onClick={onClose}><X size={18} aria-hidden="true"/>Close</button>
        </div>
        {result
          ? <InviteResult result={result} onAnother={() => { setResult(null); setForm((count) => count + 1); }}/>
          : (
            <InviteForm
              key={form} accountId={accountId} onInvited={setResult} onCreated={onInviteCreated}
              onSessionLost={onSessionLost} onAccountChanged={onAccountChanged} loadProjects={loadProjects}
            />
          )}
      </div>
    </div>,
    document.body,
  );
}
