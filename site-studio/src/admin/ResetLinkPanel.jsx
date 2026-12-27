import { useId, useState } from 'react';
import { SECURITY_MESSAGES as TEXT, linkExpiryText } from './usersClient.js';
import { copyText } from '../ui/copyText.js';

// The reset link panel in a user's detail (story 1.11, spec 5; D-2, D-12, D-19), shown in the
// Password section after Issue a reset link, as the invite panel's `InviteResult` shows an
// invitation link: a heading naming the person, the link in a read-only field (label "Reset link")
// that selects itself on focus, Copy link with `navigator.clipboard.writeText` ("Copied", or, when
// copying fails, the invite panel's line and the link selected), and the expiry. The link is shown
// only here, held by the detail in memory: leaving the page drops it, and it is never shown again
// (D-12). The detail moves focus to the field as the panel appears (a layout effect, D-19), through
// `linkRef`.

/**
 * `result` is `{ link, expiresAt, linkId, name }` (the name as the link was issued for); the detail
 * keys the panel by `linkId`, so a new link starts with no copy status. `linkRef` is given the link
 * field, for focus.
 */
export function ResetLinkPanel({ result, linkRef }) {
  const headingId = useId();
  const fieldId = useId();
  // 'idle', 'copied' or 'failed': the status line says "Copied" or how to copy by hand.
  const [copy, setCopy] = useState('idle');

  function copyFailed() {
    setCopy('failed');
    linkRef.current?.focus();
    linkRef.current?.select();
  }

  async function copyLink() {
    // Cleared first, so a refused or successful copy is announced afresh; with no clipboard API the failure is set in the same handler, so it renders once.
    setCopy('idle');
    const pending = copyText(result.link);
    if (pending === false) { copyFailed(); return; }
    if (await pending) setCopy('copied');
    else copyFailed();
  }

  return (
    <div className="reset-link-panel" role="group" aria-labelledby={headingId}>
      <h4 id={headingId}>{TEXT.panelHeading(result.name)}</h4>
      <label htmlFor={fieldId} className="reset-link-label">{TEXT.linkLabel}</label>
      <input
        id={fieldId} ref={linkRef} className="ui-field-control reset-link-field" type="text" readOnly value={result.link}
        spellCheck={false} autoComplete="off" onFocus={(event) => event.target.select()}
      />
      <div className="reset-link-copy">
        <button type="button" className="ui-button ui-button-primary users-button" onClick={copyLink}>{TEXT.copyLink}</button>
        <p role="status" className={copy === 'failed' ? 'reset-link-copy-status failed' : 'reset-link-copy-status'}>
          {copy === 'copied' ? TEXT.copied : copy === 'failed' ? TEXT.copyFailed : ''}
        </p>
      </div>
      <p className="reset-link-expiry">{TEXT.expires(linkExpiryText(result.expiresAt))}</p>
    </div>
  );
}
