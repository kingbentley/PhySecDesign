import { useId } from 'react';
import { CheckCircle, EnvelopeSimple, Prohibit } from '@phosphor-icons/react';
import { userPath } from './administrationAddress.js';
import { USERS_MESSAGES as TEXT, invitedText, lastSignInText, projectsText, roleText, twoStepText } from './usersClient.js';

// The Users table (story 1.10, spec 4; S-30; D-2 to D-5, D-20; criterion 2): account rows in the
// order the read answers them, then one Invited row per live invitation. Each value is in
// `wording.md`'s words; the role is a text chip (UX 17.5) and the state a chip with a label and a
// shape, never colour alone (standing rule 3). An account's name links to its detail address
// (`UserDetail.jsx`, spec 6, which reuses the two chips); an Invited row opens nothing (D-20). Beyond the cap the line under the table
// says which list was cut (D-4). On a phone the table scrolls sideways inside its own focusable
// region, so the page never does.

// A Map, not an object, so `kind` can only find these three (pull request 21, round 1, finding 12).
const STATE_ICONS = new Map([['active', CheckCircle], ['deactivated', Prohibit], ['invited', EnvelopeSimple]]);

/** A state chip: `kind` is 'active', 'deactivated' or 'invited'; the label says it, the icon gives it a shape. */
export function StateChip({ kind, children }) {
  const Icon = STATE_ICONS.get(kind);
  return (
    <span className={`users-chip users-state users-state-${kind}`}>
      <Icon size={16} weight={kind === 'active' ? 'fill' : 'bold'} aria-hidden="true"/>{children}
    </span>
  );
}

export function RoleChip({ role }) {
  return <span className="users-chip users-role">{roleText(role)}</span>;
}

/**
 * `users` is the page's view of the read: `{ state: 'loading' }`, `{ state: 'failed', message }` or
 * `{ state: 'loaded', accounts, invitations, accountsTruncated, invitationsTruncated }`. `onRetry`
 * reads again; `retryRef` is given the failure's Try again, for focus.
 */
export function UsersTable({ users, onRetry, retryRef }) {
  const captionId = useId();
  if (users.state === 'loading') return <div className="users-loading" aria-busy="true"/>;
  if (users.state === 'failed') {
    return (
      <div className="users-failure" role="alert">
        <p>{users.message}</p>
        <button ref={retryRef} type="button" className="users-button secondary" onClick={onRetry}>{TEXT.tryAgain}</button>
      </div>
    );
  }
  return (
    <>
      <div className="users-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
        <table className="users-table">
          <caption id={captionId}>{TEXT.caption}</caption>
          <thead>
            <tr>{TEXT.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr>
          </thead>
          <tbody>
            {users.accounts.map((account) => (
              <tr key={`account:${account.id}`}>
                <th scope="row"><a href={userPath(account.id)}>{account.name}</a></th>
                <td>{account.email}</td>
                <td><RoleChip role={account.role}/></td>
                <td>
                  {account.active
                    ? <StateChip kind="active">{TEXT.active}</StateChip>
                    : <StateChip kind="deactivated">{TEXT.deactivated}</StateChip>}
                </td>
                <td>{twoStepText(account.twoStep)}</td>
                <td>{projectsText(account.role, account.projectCount)}</td>
                <td>{lastSignInText(account.lastSignedInAt)}</td>
              </tr>
            ))}
            {users.invitations.map((invitation) => (
              <tr key={`invitation:${invitation.email}`} className="users-invited">
                <th scope="row">{invitation.name}</th>
                <td>{invitation.email}</td>
                <td><RoleChip role={invitation.role}/></td>
                <td><StateChip kind="invited">{invitedText(invitation.expiresAt)}</StateChip></td>
                <td>{twoStepText(false)}</td>
                <td>{projectsText(invitation.role, invitation.projectCount)}</td>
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
