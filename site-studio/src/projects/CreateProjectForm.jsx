import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { PROJECT_NAME_MAX, WORK_SCOPE_NAME_MAX, projectNameField, workScopeNameField } from '../../shared/projects.ts';
import { PROJECTS_MESSAGES as TEXT, createProject } from './projectsClient.js';
import { roleHeld } from '../admin/roleHeld.js';
import { useFocusOnMount } from '../ui/useFocusOnMount.js';
// The form's styles, so a load straight into Administration, which does not load the projects list,
// draws it styled (story 1.12, D-4; review A5).
import './projects.css';

// Story 1.7's Create project form (spec 3; D-9; story 1.9's D-10 outcomes), moved here unchanged
// from ProjectsPage.jsx by story 1.12, spec 2 (D-4), so the projects list and Administration's
// Projects table use one form: the same field, rules, outcomes and texts in both places (its alert
// shows a refusal's own message, not "Not saved:"; `administrator_only` and `account_changed` bring
// the session read). What each page does around it (focus after Cancel, the read after a create)
// stays the page's.
//
// Story 2.1: the form also asks for the project's first work scope, "Initial design" filled in. A
// fault of either name is shown by its own field, and focus goes to the first field with one.

/** A name's check with its shared rule (CA-21, CB-01, D-13): the message, or ''. */
function fault(rule, value, max, tooLong, empty) {
  if (rule.safeParse(value).success) return '';
  return [...value.trim().normalize('NFC')].length > max ? tooLong : empty;
}

const nameFault = (value) => fault(projectNameField, value, PROJECT_NAME_MAX, TEXT.nameTooLong, TEXT.nameEmpty);
const scopeFault = (value) => fault(workScopeNameField, value, WORK_SCOPE_NAME_MAX, TEXT.scopeTooLong, TEXT.scopeEmpty);

/** A line that is announced each time it is set, even with the same text (the key remounts it). */
function Line({ line, role, className }) {
  return (
    <div className={className} role={role}>
      {line && <p key={line.at} className={role === 'alert' ? 'ui-alert' : 'ui-notice'}>{line.message}</p>}
    </div>
  );
}

/** One of the form's text fields: its label, hint, error and input, in the order story 1.7 drew them. */
function NameField({ inputRef, label, hint, error, value, onChange, held }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  return (
    <div className="ui-field projects-field">
      <label htmlFor={id}>{label}</label>
      <p id={hintId} className="ui-field-hint projects-hint">{hint}</p>
      {error && <p id={errorId} className="ui-field-error projects-field-error">{error}</p>}
      <input
        id={id} ref={inputRef} className="ui-field-control" type="text" autoComplete="off" value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        {...held.field([error ? errorId : null, hintId].filter(Boolean).join(' '))}
      />
    </div>
  );
}

const NO_ERRORS = { name: '', scopeName: '' };
const NOT_HELD = roleHeld(null);

/**
 * The Create project form (D-9): opened in place at the top of the list, never a dialog. `onCreated`
 * gets the project the reply names; `onUnsettled` is told when the create got no answer (the list
 * is read again); `onLateSuccess` when a create that got no answer later succeeded. Used unchanged
 * by the projects list and by Administration's Projects table (story 1.12, D-4).
 *
 * Story 1.15 (spec 4; D-7): `role` is the account's role as the page shows it (the projects list
 * passes it; Administration does not). A create sent while it showed a standard user and refused
 * `administrator_only` means the installation no longer lets standard users create: the session read
 * runs first (it resolves to the session it applied), and when it still answers this standard user
 * the form shows "Not created: only an administrator …" and `onCreationClosed` is told (the page
 * reads the list again, so `canCreate` is current). Otherwise, and for a demoted administrator, the
 * refusal's own message is shown as story 1.9's D-10 says.
 *
 * `held` is `roleHeld`'s answer where the page can lose the role that may create (Administration, SCRUM-274): while it is
 * lost the fields are read-only, the send is marked unavailable and described, and nothing is sent. `onTyped(isTyped)` is
 * told whether the form holds anything typed, a name or another first work scope than the one filled in, and false as the
 * form goes.
 */
export function CreateProjectForm({ accountId, role, onCancel, onCreated, onUnsettled, onLateSuccess, onSessionLost, onAccountChanged, onCreationClosed, held = NOT_HELD, onTyped }) {
  const nameInput = useFocusOnMount();
  const scopeInput = useRef(null);
  const [name, setName] = useState('');
  const [scopeName, setScopeName] = useState(TEXT.scopeDefault);
  const [errors, setErrors] = useState(NO_ERRORS);
  const [alert, setAlert] = useState(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  const isTyped = name !== '' || scopeName !== TEXT.scopeDefault;
  useLayoutEffect(() => {
    onTyped?.(isTyped);
    return () => onTyped?.(false);
  }, [isTyped, onTyped]);

  /** Shows each field's fault and moves focus to the first field with one. */
  function showErrors(faults) {
    setErrors(faults);
    (faults.name ? nameInput : scopeInput).current?.focus();
  }

  async function submit(event) {
    event.preventDefault();
    if (held.lost || inFlight.current) return;
    const faults = { name: nameFault(name), scopeName: scopeFault(scopeName) };
    setAlert(null);
    if (faults.name || faults.scopeName) { showErrors(faults); return; }
    setErrors(NO_ERRORS);
    inFlight.current = true;
    setSending(true);
    // Story 1.15 (D-7): whether the page showed a standard user as the create was sent.
    const sentAsStandard = role === 'standard';
    let result;
    let lost = null;
    // The session the read after a standard user's `administrator_only` applied, when signed in.
    let readAfterRefusal;
    try {
      result = await createProject({ accountId, name, scopeName }, { onLateSuccess });
      // Nothing is shown until the session read answers (story 1.6's E1).
      if (result.kind === 'signedOut') lost = await onSessionLost(result.message);
      // Still sending until the success is handled (the list read again, then the form closed), so a
      // second press cannot create the project twice (review round 1).
      if (result.kind === 'created' && live.current) await onCreated(result.project);
      // Story 1.15 (D-7): the session read runs first, still sending, and decides the line.
      if (result.kind === 'adminOnly' && sentAsStandard) readAfterRefusal = (await onAccountChanged?.()) ?? null;
    } finally {
      inFlight.current = false;
      if (live.current) setSending(false);
    }
    // The session read after `account_changed` (E11) or a demoted administrator's create (story 1.9's
    // D-10, review finding E11) is the page's: it runs even when the form has closed meanwhile, so the
    // page learns the new account or role at once (pull request 20, review round 1, finding 1).
    if (result.kind === 'accountChanged' || (result.kind === 'adminOnly' && !sentAsStandard)) onAccountChanged?.();
    if (result.kind === 'adminOnly' && sentAsStandard) {
      const stillStandard = readAfterRefusal?.kind === 'signedIn' && readAfterRefusal.accountId === accountId && readAfterRefusal.role === 'standard';
      if (stillStandard) {
        if (live.current) setAlert({ message: TEXT.creationOff, at: Date.now() });
        // The page reads the list again, even when the form has closed meanwhile.
        onCreationClosed?.();
        return;
      }
    }
    if (!live.current || result.kind === 'created') return;
    if (result.kind === 'field') {
      showErrors({ ...NO_ERRORS, [result.field]: result.message });
      return;
    }
    if (result.kind === 'signedOut') {
      if (lost) setAlert({ message: lost, at: Date.now() });
      return;
    }
    setAlert({ message: result.message, at: Date.now() });
    if (result.kind === 'noAnswer') onUnsettled();
  }

  return (
    <form className="projects-form" noValidate onSubmit={submit} aria-label={TEXT.create}>
      <Line line={alert} role="alert" className="projects-form-alert"/>
      <NameField
        held={held} inputRef={nameInput} label={TEXT.nameLabel} hint={TEXT.nameHint} error={errors.name} value={name}
        onChange={(value) => { setName(value); setErrors((shown) => ({ ...shown, name: '' })); }}
      />
      <NameField
        held={held} inputRef={scopeInput} label={TEXT.scopeLabel} hint={TEXT.scopeHint} error={errors.scopeName} value={scopeName}
        onChange={(value) => { setScopeName(value); setErrors((shown) => ({ ...shown, scopeName: '' })); }}
      />
      <div className="projects-form-actions">
        <button type="submit" className="ui-button ui-button-primary projects-button" disabled={sending} {...held.button()}>{sending ? TEXT.sending : TEXT.send}</button>
        <button type="button" className="ui-button ui-button-secondary projects-button secondary" disabled={sending} onClick={onCancel}>{TEXT.cancel}</button>
      </div>
    </form>
  );
}
