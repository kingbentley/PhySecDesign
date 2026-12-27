// Story 1.21, K26: focus the element the returned ref is put on, once, before the first paint.
// Replaces the three identical definitions (SetupPage, InvitationPage, ResetPasswordPage) and the
// inline `useLayoutEffect(() => { x.current?.focus(); }, [])` copies.
import { useLayoutEffect, useRef } from 'react';

export function useFocusOnMount() {
  const ref = useRef(null);
  useLayoutEffect(() => { ref.current?.focus(); }, []);
  return ref;
}
