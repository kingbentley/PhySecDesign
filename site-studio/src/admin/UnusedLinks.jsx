import { useId } from 'react';
import { UNUSED_LINKS_MESSAGES as TEXT, cancelLabel, linkExpiryText, unusedLinks } from './usersClient.js';

// Unused links (story 1.11, spec 6; S-30; D-10 to D-12, D-20; criteria 13 and 16): a section under
// the people table listing every live invitation and reset link the Users read answered, both kinds
// merged and sorted by expiry on the page (`unusedLinks`). Each row says which kind of link it is,
// whom it is for (name and email), who issued it and when it expires, and has a Cancel button whose
// accessible name says which link and whose (D-10). No link is shown again (D-12: only its hash is
// kept). Cancel acts at once (D-20); the page (`AdministrationPage.jsx`) sends it by the link's id
// and shows the outcome on this section's status line, which takes focus as the row goes. Each
// list's truncation line shows under the section when its flag is set. On a phone the table scrolls
// sideways inside its own focusable region, as the people table does.

/**
 * `users` is the page's loaded view of the Users read (`invitations`, `resetLinks`,
 * `invitationsTruncated`, `resetLinksTruncated`); `status` the status line's text ('' for none);
 * `statusRef` is given the status line, for focus; `sending` the link id being cancelled, or null;
 * `onCancel(row)` cancels one row.
 */
export function UnusedLinks({ users, status, statusRef, sending, onCancel }) {
  const headingId = useId();
  const captionId = useId();
  const rows = unusedLinks(users.invitations ?? [], users.resetLinks ?? []);
  return (
    <section className="users-links" aria-labelledby={headingId}>
      <h3 id={headingId}>{TEXT.heading}</h3>
      {/* Always present, so a message put in it is announced; focused after a Cancel (the row is gone). */}
      <p ref={statusRef} role="status" tabIndex={-1} className="users-links-status">{status}</p>
      {rows.length === 0 ? (
        <p className="users-links-none">{TEXT.none}</p>
      ) : (
        <div className="users-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
          <table className="users-table users-links-table">
            <caption id={captionId}>{TEXT.caption}</caption>
            <thead>
              <tr>
                {TEXT.columns.map((column) => <th key={column} scope="col">{column}</th>)}
                <th scope="col"><span className="sr-only">{TEXT.actions}</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.kind}:${row.linkId}`}>
                  <th scope="row">{TEXT.kinds[row.kind]}</th>
                  <td>{TEXT.forText(row.name, row.email)}</td>
                  <td>{row.issuedBy}</td>
                  <td>{linkExpiryText(row.expiresAt)}</td>
                  <td>
                    <button
                      type="button" className="users-button secondary users-links-cancel" aria-label={cancelLabel(row)}
                      disabled={sending !== null} onClick={() => onCancel(row)}
                    >
                      {TEXT.cancel}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {users.resetLinksTruncated && <p className="users-capped">{TEXT.resetLinksCapped}</p>}
      {users.invitationsTruncated && <p className="users-capped">{TEXT.invitationsCapped}</p>}
    </section>
  );
}
