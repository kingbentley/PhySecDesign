// Story 1.21, K26: set the document title and a body class while a page is shown, and put the
// earlier ones back on leaving. Replaces the four `useDocumentTitle` hooks and the inline effects of
// SetupPage, ProjectsPage, AdministrationPage and ProjectPage. The title it replaced is held in the
// effect's closure (mechanics only); `enabled: false` changes nothing (the session-ended dialog).
import { useEffect } from 'react';

export function usePageTitle(title, bodyClass, { enabled = true } = {}) {
  useEffect(() => {
    if (!enabled) return undefined;
    if (bodyClass) document.body.classList.add(bodyClass);
    const previous = document.title;
    document.title = title;
    return () => { if (bodyClass) document.body.classList.remove(bodyClass); document.title = previous; };
  }, [title, bodyClass, enabled]);
}
