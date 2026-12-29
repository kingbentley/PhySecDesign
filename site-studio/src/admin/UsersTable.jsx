import { useId } from 'react';
import { CheckCircle, Circle, EnvelopeSimple, Prohibit, Warning } from '@phosphor-icons/react';
import { userPath } from './administrationAddress.js';
import { isPlainClick } from './openInPage.js';
import { useRoleLost } from './RoleLost.jsx';
import { USERS_MESSAGES as TEXT, invitedText, lastSignInText, projectsText, roleText, twoStepLabel, twoStepState } from './usersClient.js';

// The Users table (story 1.10, spec 4; S-30; D-2 to D-5, D-20; criterion 2): account rows in the
// order the read answers them, then one Invited row per live invitation. Each value is in
// `wording.md`'s words; the role is a text chip (UX 17.5) and the state a chip with a label and a
// shape, never colour alone (standing rule 3). An account's name links to its detail address
// (`UserDetail.jsx`, spec 6, which reuses the two chips), opened in the page by a plain click
// while no unsaved name is held (SCRUM-308); an Invited row opens nothing (D-20). Beyond the cap the line under the table
// says which list was cut (D-4). On a phone the table scrolls sideways inside its own focusable
// region, so the page never does.

// A Map, not an object, so `kind` can only find these three (pull request 21, round 1, finding 12).
const STATE_ICONS = new Map([['active', CheckCircle], ['deactivated', Prohibit], ['invited', EnvelopeSimple]]);

/** A state chip: `kind` is 'active', 'deactivated' or 'invited'; the label says it, the icon gives it a shape. */
export function StateChip({ kind, children }) {
  const Icon = STATE_ICONS.get(kind);
  return (
    <span className={`ui-chip users-chip users-state users-state-${kind}`}>
      <Icon size={16} weight={kind === 'active' ? 'fill' : 'bold'} aria-hidden="true"/>{children}
    </span>
  );
}

// Story 1.11 (spec 5, D-19; criterion 12): the two-step cell is a status chip, its label always shown
// and its shape an icon: a filled check for On, an empty circle for Off, a warning triangle for
// Required but not set up. `data-shape` names the shape for the browser tests.
const TWO_STEP_ICONS = new Map([
  ['on', { Icon: CheckCircle, weight: 'fill', shape: 'check' }],
  ['off', { Icon: Circle, weight: 'bold', shape: 'circle' }],
  ['required', { Icon: Warning, weight: 'fill', shape: 'warning' }],
]);

/**
 * The two-step chip: `state` is 'on', 'off' or 'required' (`twoStepState`). The user's detail reuses
 * it; where nothing beside it names it (the detail's header), `prefix` is read to assistive
 * technology before the label and not shown.
 */
export function TwoStepChip({ state, prefix = null }) {
  const { Icon, weight, shape } = TWO_STEP_ICONS.get(state) ?? TWO_STEP_ICONS.get('off');
  const kind = TWO_STEP_ICONS.has(state) ? state : 'off';
  return (
    <span className={`ui-chip users-chip users-twostep users-twostep-${kind}`}>
      <Icon size={16} weight={weight} aria-hidden="true" data-shape={shape}/>{prefix && <span className="sr-only">{prefix}</span>}{twoStepLabel(kind)}
    </span>
  );
}

export function RoleChip({ role }) {
  return <span className="ui-chip users-chip users-role">{roleText(role)}</span>;
}

/**
 * `users` is the page's view of the read: `{ state: 'loading' }`, `{ state: 'failed', message }` or
 * `{ state: 'loaded', accounts, invitations, accountsTruncated, invitationsTruncated }`. `onRetry`
 * reads again; `retryRef` is given the failure's Try again, for focus; `onOpen` takes a person's
 * address for a plain click on their name, and is null while the click is left to the browser.
 */
export function UsersTable({ users, onRetry, retryRef, onOpen }) {
  const captionId = useId();
  const role = useRoleLost();
  if (users.state === 'loading') return <div className="users-loading"><p className="projects-admin-quiet">{TEXT.loading}</p></div>;
  if (users.state === 'failed') {
    return (
      <div className="users-failure" role="alert">
        <p>{users.message}</p>
        <button ref={retryRef} type="button" className="ui-button ui-button-secondary users-button secondary" {...role.button()} onClick={onRetry}>{TEXT.tryAgain}</button>
      </div>
    );
  }
  return (
    <>
      <div className="ui-focus-ring users-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
        <table className="users-table">
          <caption id={captionId}>{TEXT.caption}</caption>
          <thead>
            <tr>{TEXT.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr>
          </thead>
          <tbody>
            {users.accounts.map((account) => (
              <tr key={`account:${account.id}`}>
                <th scope="row">
                  <a
                    href={userPath(account.id)} className="ui-focus-ring"
                    onClick={(event) => {
                      if (!onOpen || !isPlainClick(event)) return;
                      event.preventDefault();
                      onOpen(userPath(account.id));
                    }}
                  >{account.name}</a>
                </th>
                <td>{account.email}</td>
                <td><RoleChip role={account.role}/></td>
                <td>
                  {account.active
                    ? <StateChip kind="active">{TEXT.active}</StateChip>
                    : <StateChip kind="deactivated">{TEXT.deactivated}</StateChip>}
                </td>
                <td><TwoStepChip state={twoStepState(account)}/></td>
                <td>{projectsText(account.role, account.projectCount)}</td>
                <td>{account.activeTokens}</td>
                <td>{lastSignInText(account.lastSignedInAt)}</td>
              </tr>
            ))}
            {users.invitations.map((invitation) => (
              <tr key={`invitation:${invitation.email}`} className="users-invited">
                <th scope="row">{invitation.name}</th>
                <td>{invitation.email}</td>
                <td><RoleChip role={invitation.role}/></td>
                <td><StateChip kind="invited">{invitedText(invitation.expiresAt)}</StateChip></td>
                <td><TwoStepChip state={twoStepState(invitation)}/></td>
                <td>{projectsText(invitation.role, invitation.projectCount)}</td>
                {/* No account yet, so no count: a dash, read as "None" (story 1.19, build 12). */}
                <td><span aria-hidden="true">—</span><span className="sr-only">{TEXT.noTokens}</span></td>
                <td>{lastSignInText(null)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {users.accountsTruncated && <p className="users-capped">{TEXT.accountsCapped}</p>}
      {users.invitationsTruncated && <p className="users-capped">{TEXT.invitationsCapped}</p>}
    </>
  );
}
