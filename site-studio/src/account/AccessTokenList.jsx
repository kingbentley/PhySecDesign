import { CheckCircle, Clock, Prohibit, Warning } from '@phosphor-icons/react';
import { expiryWording } from '../admin/invitationRules.js';
import { EXPIRY_LOWERED, STATE_LABELS, revokedReasonLine, tokenState } from './accessTokenRules.js';
import './access-token-list.css';

// A list of access tokens (story 1.19, builds 10 and 12; D-2, D-3), drawn alike in My account, for the person's own, and
// in a user's detail in Administration: each with what it may do, where, until when, its state and why it ended, and
// Revoke. It only draws what it is given: the page keeps the tokens, the requests, the question, the focus and who may
// do what. It stands outside src/ui/ because it knows about tokens.

// A label and a shape, never colour alone (standing rule 3).
const SHAPES = { active: CheckCircle, expiresSoon: Warning, expired: Clock, revoked: Prohibit };

function TokenChip({ state }) {
  const Shape = SHAPES[state];
  return (
    <span className="ui-chip access-token-chip" data-testid="access-token-state" data-state={state}>
      <Shape size={16} weight="fill" aria-hidden="true"/>{STATE_LABELS[state]}
    </span>
  );
}

/** What a token reaches: all of its owner's projects, or the chosen ones its owner is still a member of. */
function Reach({ token, allProjects }) {
  if (token.reach === 'all') return allProjects;
  if (token.projects.length === 0) return 'None left';
  return token.projects.map((project, index) => <span key={project.id}>{index > 0 && ', '}<bdi>{project.name}</bdi></span>);
}

function TokenRow({ token, allProjects, held, heldBy, onRevoke, buttonRef }) {
  const state = tokenState(token);
  const ended = state === 'expired' || state === 'revoked';
  // Under the date while the token still works, under the chip once it has expired.
  const lowered = token.expiryLowered ? <p className="access-token-line">{EXPIRY_LOWERED}</p> : null;
  const reason = state === 'revoked' ? revokedReasonLine(token.reason) : null;
  return (
    <tr data-ended={ended ? 'true' : undefined}>
      <th scope="row"><bdi>{token.name}</bdi></th>
      <td>{token.kind === 'read' ? 'Read only' : 'Read and draft'}</td>
      <td className="access-token-reach"><Reach token={token} allProjects={allProjects}/></td>
      <td>{expiryWording(token.expiresAt)}{!ended && lowered}</td>
      <td>{expiryWording(token.createdAt)}</td>
      <td>{token.lastUsedAt === null ? 'Never' : expiryWording(token.lastUsedAt)}</td>
      <td>
        <TokenChip state={state}/>
        {state === 'expired' && lowered}
        {reason && <p className="access-token-line">{reason}</p>}
      </td>
      <td>
        {/* By the server's word alone: a device whose clock runs ahead must not take Revoke from a token that works. */}
        {token.state === 'active' && (
          <button type="button" ref={buttonRef} className="ui-button ui-button-secondary ui-button-busy-dim access-token-revoke" onClick={onRevoke} aria-disabled={held ? true : undefined} aria-describedby={heldBy}>
            Revoke<span className="sr-only"> <bdi>{token.name}</bdi></span>
          </button>
        )}
      </td>
    </tr>
  );
}

/**
 * The table, in a region that scrolls sideways on its own. `tokens` are entries as the server lists them; `label`
 * names the region; `allProjects` is the text for a token of every project; `held` marks each Revoke as
 * held back, and `heldBy` the id of a line that says why, if one does; `onRevoke` is given the token of the row pressed; `buttonRef` is given a token's id with its Revoke, or
 * with null as that button goes.
 */
export function AccessTokenList({ tokens, label, allProjects, held, heldBy, onRevoke, buttonRef }) {
  return (
    <div className="ui-focus-ring access-tokens-scroll" role="region" aria-label={label} tabIndex={0}>
      <table className="access-tokens-table">
        <thead>
          <tr>
            {['Name', 'Kind', 'Projects', 'Expires', 'Created', 'Last used', 'State'].map((name) => <th key={name} scope="col">{name}</th>)}
            <th scope="col"><span className="sr-only">Revoke</span></th>
          </tr>
        </thead>
        <tbody>
          {tokens.map((token) => (
            <TokenRow
              key={token.id} token={token} allProjects={allProjects} held={held} heldBy={heldBy} onRevoke={() => onRevoke(token)}
              buttonRef={(button) => buttonRef(token.id, button)}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** When a token was made, under Revoke's question: two tokens may have one name. The date is written as in the list. */
export function CreatedText({ createdAt }) {
  return <>Created {expiryWording(createdAt)}.</>;
}

/** What a revoke did, from the entry its reply gave: one that had expired before it came stays expired. */
export function RevokedText({ entry }) {
  return <>&quot;<bdi>{entry.name}</bdi>&quot; {entry.state === 'expired' ? 'had already expired.' : 'was revoked.'}</>;
}
