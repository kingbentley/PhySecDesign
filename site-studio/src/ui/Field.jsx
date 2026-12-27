// Story 1.21, K26: one labelled field with its hint and error lines. Replaces the local `Field` of
// SignInPage, SetupPage and InvitationPage, TwoStepSetup's `FieldError` and MyAccount's use of it in the password fields (`SecretField`), and the
// inline copies of the same shape (NewPasswordForm, InvitePanel, RecoverPage). Holds nothing: its
// ids are made from the `id` the page passes, and the page owns the value, error and hint text.
// Story 12.2: a page that passes `announceError`, true or false, gets the error line through
// `AnnouncedLine`, below.

export function Field({
  id, label, error, hint, describedBy, inputRef, className = '', hintClassName = '', errorClassName = '',
  hintAfterError = false, announceError, ...rest
}) {
  const described = [error ? `${id}-error` : null, hint ? `${id}-hint` : null, describedBy].filter(Boolean).join(' ') || undefined;
  const hintLine = hint && <p id={`${id}-hint`} className={`ui-field-hint ${hintClassName}`}>{hint}</p>;
  const line = error && <p id={`${id}-error`} className={`ui-field-error ${errorClassName}`}>{error}</p>;
  const errorLine = announceError === undefined ? line : <AnnouncedLine announce={announceError}>{line}</AnnouncedLine>;
  return (
    <div className={`ui-field ${className}`}>
      <label htmlFor={id}>{label}</label>
      <input id={id} ref={inputRef} className="ui-field-control"
        aria-invalid={error ? true : undefined} aria-describedby={described} {...rest}/>
      {hintAfterError ? <>{errorLine}{hintLine}</> : <>{hintLine}{errorLine}</>}
    </div>
  );
}

/**
 * A field's line with a live region around its place, on the page from the start: while `announce` is true the line is
 * drawn inside the region, so a screen reader is told of it each time it is drawn, also with the focus already in the
 * field (story 12.2). For a field that draws its own lines; `Field` uses it for its error line.
 */
export function AnnouncedLine({ announce, children }) {
  return (
    <>
      <div className="ui-live-line" aria-live="polite">{announce && children}</div>
      {!announce && children}
    </>
  );
}
