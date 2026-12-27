// Story 1.21, K26: the card page frame (brand line above a card). Replaces the local `Frame` of
// InvitationPage, RecoverPage, ResetPasswordPage and SetupPage. Sign-in's side-panel shell differs
// and stays. Holds nothing: the page passes its three classes and the card's content.
import { BrandMark } from '../BrandMark.jsx';

export function CardPage({ pageClassName, brandClassName, cardClassName, children }) {
  return (
    <div className={pageClassName}>
      <header className={brandClassName}><BrandMark size={40}/><span>Site Survey Design</span></header>
      <main className={`ui-panel ${cardClassName}`}>{children}</main>
    </div>
  );
}
