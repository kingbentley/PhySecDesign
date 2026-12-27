// Story 1.21, K26: the alert that is hidden while it is empty. Replaces the seven copies in
// SignInPage, SetupPage, InvitationPage, InvitePanel, RecoverPage, ResetPasswordPage and TwoStepSetup.
// Holds nothing: the page decides `empty`, and focusing it stays in each page's own effect.

export function Message({ className = '', empty = false, messageRef, children, ...rest }) {
  return (
    <div ref={messageRef} role="alert" tabIndex={-1}
      className={`ui-alert ui-focus-ring ${className}${empty ? ` ${className}-empty` : ''}`} {...rest}>
      {children}
    </div>
  );
}
