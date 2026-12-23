import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from '@phosphor-icons/react';
import { Field } from '../ui/Field.jsx';
import { PanelDialog } from '../ui/PanelDialog.jsx';
import { copyText } from '../ui/copyText.js';
import { useFocusOnMount } from '../ui/useFocusOnMount.js';
import { Alert } from './TwoStepSetup.jsx';
import { ACCOUNT_MESSAGES } from './accountClient.js';
import { TOKEN_MESSAGES, checkTokenFields, createAccessToken, daysHint, daysMessage } from './accessTokensClient.js';

// The Create token panel (story 1.19, build 10; D-2, D-16, D-20; criteria 2, 3 and 39), a dialog above My account: the
// form, then the new token, shown once. The token is in this panel's state and in its field alone, and goes with the
// panel: nothing else holds it, so a closed panel, a sign-out and another account leave none. Until it was copied,
// closing asks first. After a sign-in in place as the same account the panel stays as it was.

const QUIET = { message: '', at: 0 };
const KINDS = [
  { value: 'read', label: 'Read only. It can look at your projects and change nothing.' },
  { value: 'draft', label: 'Read and draft. It can also prepare changes in projects where you are an Editor.' },
];
const REACHES = [
  { value: 'all', label: 'All of my projects', hint: 'Includes projects you join later, and leaves out those you leave.' },
  { value: 'chosen', label: 'Chosen projects', hint: 'If you are removed from a project, the token loses it for good.' },
];
// In the order in which they stand, for the first one at fault.
const FIELDS = ['name', 'projects', 'days', 'password'];

function PanelHeader({ id, headingRef, busy, onClose, children }) {
  return (
    <div className="my-account-header">
      <h2 id={id} ref={headingRef} tabIndex={-1} className="ui-focus-target access-token-title">{children}</h2>
      <button type="button" className="ui-button ui-button-quiet my-account-close" onClick={onClose} aria-disabled={busy ? true : undefined}><X size={18} aria-hidden="true"/>Close</button>
    </div>
  );
}

/** The Projects group: all, or the chosen ones of those the person is a member of, in a list that scrolls by itself. */
function ProjectsChoice({ offered, reach, chosen, administrator, error, groupRef, onReach, onChosen }) {
  const id = useId();
  const described = [administrator && `${id}-administrator`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <fieldset ref={groupRef} tabIndex={-1} className="ui-focus-target access-token-group" aria-describedby={described}>
      <legend>Projects</legend>
      {administrator && <p id={`${id}-administrator`} className="ui-field-hint two-step-hint">Tokens reach only projects you are a member of, even though you are an administrator.</p>}
      {REACHES.map(({ value, label, hint }) => (
        <div key={value}>
          <label className="access-token-choice">
            <input className="ui-choice ui-focus-ring" type="radio" name={`${id}-reach`} checked={reach === value} onChange={() => onReach(value)} aria-describedby={`${id}-${value}-hint`}/>
            <span id={`${id}-${value}`}>{label}</span>
          </label>
          <p id={`${id}-${value}-hint`} className="ui-field-hint two-step-hint access-token-choice-hint">{hint}</p>
        </div>
      ))}
      {reach === 'chosen' && offered.length === 0 && <p className="two-step-text">You are not a member of any project yet.</p>}
      {reach === 'chosen' && offered.length > 0 && (
        <div className="access-token-projects" role="group" aria-labelledby={`${id}-chosen`}>
          {offered.map((project) => (
            <label key={project.id} className="access-token-choice">
              <input className="ui-choice ui-focus-ring" type="checkbox" checked={chosen.includes(project.id)} onChange={(event) => onChosen(project.id, event.target.checked)}/>
              <bdi>{project.name}</bdi>
            </label>
          ))}
        </div>
      )}
      {error && <p id={`${id}-error`} className="ui-field-error two-step-field-error">{error}</p>}
    </fieldset>
  );
}

function CreateForm({ headingId, account, administrator, list, sending, setSending, onMade, onReadAgain, onClose, onSessionLost, onWrongAccount }) {
  const baseId = useId();
  const headingRef = useFocusOnMount();
  const refs = { name: useRef(null), projects: useRef(null), days: useRef(null), password: useRef(null) };
  const [values, setValues] = useState(() => ({ name: '', kind: 'read', reach: 'all', chosen: [], days: String(list.defaultDays), password: '' }));
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState(QUIET);
  const inFlight = useRef(false);

  /** Changes one value and takes away the message of `field`, the one it stands by. */
  const change = (key, value, field = key) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };
  const choose = (id, on) => change('chosen', on ? [...values.chosen, id] : values.chosen.filter((other) => other !== id), 'projects');
  const refuse = (found) => {
    setErrors(found);
    refs[FIELDS.find((field) => found[field])].current?.focus();
  };

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    const { errors: found, input } = checkTokenFields(values, list.projects, list.maxDays);
    if (Object.keys(found).length > 0) { refuse(found); return; }
    setErrors({});
    setAlert(QUIET);
    inFlight.current = true;
    setSending(true);
    let result;
    let lost = null;
    try {
      result = await createAccessToken({ accountId: account.accountId, ...input });
      if (result.kind === 'signedOut') lost = await onSessionLost(result.message);
    } finally {
      inFlight.current = false;
      setSending(false);
    }
    if (result.kind === 'created') { onMade(result); return; }
    // Everything typed stays but the password, which is typed again for each try.
    setValues((current) => ({ ...current, password: '' }));
    if (result.kind === 'field') {
      refuse({ [result.field]: result.message ?? {
        name: TOKEN_MESSAGES.nameField, projects: TOKEN_MESSAGES.projectsNone, days: daysMessage(list.maxDays), password: ACCOUNT_MESSAGES.currentPasswordField,
      }[result.field] });
    } else {
      const message = result.kind === 'signedOut' ? lost : result.message;
      if (message) setAlert({ message, at: Date.now() });
    }
    if (result.kind === 'accountChanged') onWrongAccount();
    // No answer: the list says whether there is a token. Nothing is sent again.
    if (result.readAgain || result.kind === 'noAnswer') onReadAgain();
  }

  return (
    <>
      <PanelHeader id={headingId} headingRef={headingRef} busy={sending} onClose={onClose}>Create token</PanelHeader>
      <Alert alert={alert}/>
      {/* The fields are marked required for assistive technology; `noValidate` keeps the panel's own checks and messages. */}
      <form className="two-step-form" noValidate onSubmit={submit}>
        <input type="email" name="username" autoComplete="username" value={account.email} readOnly hidden/>
        <Field
          id={`${baseId}-name`} label="Name" inputRef={refs.name} type="text" autoComplete="off" required value={values.name}
          onChange={(event) => change('name', event.target.value)} error={errors.name}
          hint={'For example "Claude on my laptop". It is shown beside everything the token does.'}
          className="two-step-field" hintClassName="two-step-hint" errorClassName="two-step-field-error"
        />
        <fieldset className="access-token-group" aria-describedby={`${baseId}-kind-note`}>
          <legend>What it may do</legend>
          {KINDS.map(({ value, label }) => (
            <label key={value} className="access-token-choice">
              <input className="ui-choice ui-focus-ring" type="radio" name={`${baseId}-kind`} checked={values.kind === value} onChange={() => change('kind', value)}/>
              <span>{label}</span>
            </label>
          ))}
          <p id={`${baseId}-kind-note`} className="ui-field-hint two-step-hint">Approving, issuing, closing out and recording results always need a person.</p>
        </fieldset>
        <ProjectsChoice
          offered={list.projects} reach={values.reach} chosen={values.chosen} administrator={administrator} error={errors.projects} groupRef={refs.projects}
          onReach={(value) => change('reach', value, 'projects')} onChosen={choose}
        />
        <Field
          id={`${baseId}-days`} label="Expires after this many days" inputRef={refs.days} type="text" inputMode="numeric" autoComplete="off" required value={values.days}
          onChange={(event) => change('days', event.target.value)} error={errors.days} hint={daysHint(values.days, list.maxDays)}
          className="two-step-field" hintClassName="two-step-hint" errorClassName="two-step-field-error"
        />
        <Field
          id={`${baseId}-password`} label="Your current password" inputRef={refs.password} type="password" autoComplete="current-password" required value={values.password}
          onChange={(event) => change('password', event.target.value)} error={errors.password}
          hint="A token keeps working after you sign out, so we check that it is you."
          className="two-step-field" hintClassName="two-step-hint" errorClassName="two-step-field-error"
        />
        <div className="two-step-row">
          <button type="submit" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" aria-disabled={sending ? true : undefined}>{sending ? 'Creating…' : 'Create token'}</button>
          <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={onClose} aria-disabled={sending ? true : undefined}>Cancel</button>
        </div>
      </form>
    </>
  );
}

/**
 * Copies `value`; `onStart` clears the line, so that the next one is announced afresh, and `onResult` is told whether it
 * worked, but for a press that a later one followed. With no clipboard API it is told in the same handler, so the line
 * renders once and a repeated failure is not announced again.
 */
function useCopy(value, onStart, onResult) {
  const press = useRef(0);
  useEffect(() => () => { press.current += 1; }, []);
  return async () => {
    const mine = ++press.current;
    onStart();
    const pending = copyText(value);
    if (pending === false) { onResult(false); return; }
    const copied = await pending;
    if (mine === press.current) onResult(copied);
  };
}

function selectAll(ref) {
  ref.current?.focus();
  ref.current?.select();
}

/**
 * An address to give to the agent, with its own Copy. One that cannot be copied is selected, and the line says to copy it
 * by hand. Drawn with its address as `key`: another address starts afresh, with no line.
 */
function Address({ label, value, testId }) {
  const id = useId();
  const field = useRef(null);
  const [result, setResult] = useState('idle');
  const copy = useCopy(value, () => setResult('idle'), (worked) => {
    setResult(worked ? 'copied' : 'failed');
    if (!worked) selectAll(field);
  });
  return (
    <div className="access-token-copy">
      <Field id={id} label={<span id={`${id}-name`}>{label}</span>} inputRef={field} type="text" readOnly spellCheck={false} autoComplete="off" value={value} className="two-step-field"/>
      <div className="two-step-row">
        <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={copy} aria-describedby={`${id}-name`}>Copy address</button>
        <p role="status" className={result === 'failed' ? 'two-step-copy-status two-step-copy-failed' : 'two-step-copy-status'} data-testid={testId}>
          {result === 'copied' && 'Copied.'}
          {result === 'failed' && 'Could not copy. Select the address and copy it yourself.'}
        </p>
      </div>
    </div>
  );
}

/** Asked in place of Done while the token was not copied; its heading takes focus, also when closing is asked for again. */
function CloseQuestion({ headingRef, onBack, onClose }) {
  const id = useId();
  useLayoutEffect(() => { headingRef.current?.focus(); }, [headingRef]);
  return (
    <div className="two-step-step" role="group" aria-labelledby={id}>
      <h3 id={id} ref={headingRef} tabIndex={-1} className="ui-focus-target two-step-heading">Close without copying the token?</h3>
      <p className="two-step-text">You will not see it again. You would have to revoke it and create another.</p>
      <div className="two-step-row">
        <button type="button" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" onClick={onBack}>Go back</button>
        <button type="button" className="ui-button ui-button-secondary two-step-secondary" onClick={onClose}>Close anyway</button>
      </div>
    </div>
  );
}

/**
 * The new token (criterion 3). It counts as copied when the button's copy was accepted, or when the whole of it was
 * copied by hand; `onCopied` then lets the panel close. Its field stands in no form and has no name, so that no browser
 * keeps it.
 */
function NewToken({ headingId, made, list, asking, onCopied, onAskClose, onBack, onClose }) {
  const id = useId();
  const headingRef = useFocusOnMount();
  const field = useRef(null);
  const done = useRef(null);
  const question = useRef(null);
  const [copy, setCopy] = useState('idle');
  const wasAsking = useRef(false);
  const focusInQuestion = useRef(false);
  const settle = (worked) => {
    // Read now: once the question has gone, focus is on the page's body.
    focusInQuestion.current = Boolean(question.current?.parentElement.contains(document.activeElement));
    setCopy(worked ? 'copied' : 'failed');
    if (worked) onCopied();
    else selectAll(field);
  };
  const copyToken = useCopy(made.token, () => setCopy('idle'), settle);
  // Done stands where the question was: "Go back" gives it focus. A copy leaves focus where it is, unless it was in the
  // question, which goes.
  useLayoutEffect(() => {
    if (wasAsking.current && !asking && (copy !== 'copied' || focusInQuestion.current)) done.current?.focus();
    wasAsking.current = asking;
  }, [asking, copy]);

  function copiedByHand(event) {
    const { selectionStart, selectionEnd, value } = event.currentTarget;
    if (selectionStart === 0 && selectionEnd === value.length) settle(true);
  }

  return (
    <>
      <PanelHeader id={headingId} headingRef={headingRef} onClose={() => { if (asking) question.current?.focus(); else onAskClose(); }}>&quot;<bdi>{made.name}</bdi>&quot; is ready</PanelHeader>
      <div className="access-token-copy">
        <Field
          id={id} label="Access token" inputRef={field} type="text" readOnly spellCheck={false} autoComplete="off" autoCapitalize="none" value={made.token}
          onFocus={(event) => event.currentTarget.select()} onCopy={copiedByHand} describedBy={`${id}-notice`} className="two-step-field access-token-value"
          // After a click WebKit would put the caret in as the mouse button is let go, which undoes that.
          onMouseUp={(event) => event.preventDefault()}
        />
        <p id={`${id}-notice`} className="ui-notice access-token-notice">You will not see this token again. Copy it now and give it only to the agent it is for. Anyone who has it can use it.</p>
        <div className="two-step-row">
          <button type="button" className="ui-button ui-button-primary ui-button-busy-fill two-step-button" onClick={copyToken}>Copy token</button>
          <p role="status" className={copy === 'failed' ? 'two-step-copy-status two-step-copy-failed' : 'two-step-copy-status'} data-testid="access-token-copy-status">
            {copy === 'copied' && 'Copied.'}
            {copy === 'failed' && 'Could not copy. Select the token and copy it yourself.'}
          </p>
        </div>
      </div>
      <Address key={list.apiAddress} label="API address" value={list.apiAddress} testId="api-address-copy-status"/>
      {list.mcpAddress !== null && <Address key={list.mcpAddress} label="MCP endpoint address" value={list.mcpAddress} testId="mcp-address-copy-status"/>}
      {asking ? (
        <CloseQuestion headingRef={question} onBack={onBack} onClose={onClose}/>
      ) : (
        <div className="two-step-row">
          <button type="button" ref={done} className="ui-button ui-button-secondary two-step-secondary" onClick={onAskClose}>Done</button>
        </div>
      )}
    </>
  );
}

/**
 * `list` is the section's list as last read: the projects and the longest lifetime follow it while the form is open.
 * `onCreated` is given the new token's entry, never the token. `onReadAgain` asks the section to read its list, and
 * `onResume` My account to read everything, after a sign-in in place. The rest is as for My account's sections.
 */
export default function CreateTokenPanel({ account, administrator, list, onCreated, onReadAgain, onClose, onResume, onSessionLost, onWrongAccount, onBusy }) {
  const headingId = useId();
  const [sending, setSending] = useState(false);
  const [made, setMade] = useState(null);
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const held = useRef(false);

  /** While Create is in flight, neither this panel nor My account can be closed. */
  const hold = (next) => {
    held.current = next;
    setSending(next);
    onBusy(next);
  };
  const close = () => { if (!held.current) onClose(); };
  const askClose = () => { if (copied) onClose(); else setAsking(true); };
  const escape = () => {
    if (asking) setAsking(false);
    else if (made) askClose();
    else close();
  };

  return createPortal(
    <PanelDialog className="access-token-backdrop" panelClassName="access-token-panel" labelledBy={headingId} onRequestClose={escape} onResume={onResume}>
      {made ? (
        <NewToken
          headingId={headingId} made={made} list={list} asking={asking} onCopied={() => { setCopied(true); setAsking(false); }}
          onAskClose={askClose} onBack={() => setAsking(false)} onClose={onClose}
        />
      ) : (
        <CreateForm
          headingId={headingId} account={account} administrator={administrator} list={list} sending={sending} setSending={hold}
          onMade={({ token, entry }) => { setMade({ token, name: entry.name }); onCreated(entry); }}
          onReadAgain={onReadAgain} onClose={close} onSessionLost={onSessionLost} onWrongAccount={onWrongAccount}
        />
      )}
    </PanelDialog>,
    document.body,
  );
}
