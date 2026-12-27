// The code of a page, or of a part of one, loaded when it is first needed (main.jsx's pages, and the workspace's PDF
// window, version 6 story 2.3): one more try when it cannot be loaded, its stylesheets asked for again.

// How each page's chunk address is found in the text of its import, by the chunk's name: a fixed
// pattern per page, not one built at run time (pull request 18, review round 1).
const CHUNK_PATTERNS = {
  SignInPage: /["'`]([^"'`]*SignInPage[^"'`]*\.jsx?)["'`]/,
  ProjectsPage: /["'`]([^"'`]*ProjectsPage[^"'`]*\.jsx?)["'`]/,
  ProjectPage: /["'`]([^"'`]*ProjectPage[^"'`]*\.jsx?)["'`]/,
  AdministrationPage: /["'`]([^"'`]*AdministrationPage[^"'`]*\.jsx?)["'`]/,
  TwoStepRequiredDialog: /["'`]([^"'`]*TwoStepRequiredDialog[^"'`]*\.jsx?)["'`]/,
  RecoverPage: /["'`]([^"'`]*RecoverPage[^"'`]*\.jsx?)["'`]/,
  PdfPagePicker: /["'`]([^"'`]*PdfPagePicker[^"'`]*\.jsx?)["'`]/,
};
/** The address of the chunk named `name` (a key of CHUNK_PATTERNS) that `importer` loads, as the build wrote it; null if it cannot be found. */
export function chunkAddress(importer, name) {
  const found = CHUNK_PATTERNS[name]?.exec(String(importer));
  if (!found) return null;
  try {
    const address = new URL(found[1], import.meta.url);
    return address.origin === location.origin ? address.href : null;
  } catch {
    return null;
  }
}
// Every stylesheet link that has failed to load, seen as it fails: an error event does not bubble,
// so it is caught on its way down to the link. `retryPage` asks for each again, so a stylesheet of a
// chunk the page shares with another (`CreateProjectForm-*.css`, story 1.12's spec 2) is retried too
// (story 1.12, whole-story review, finding 1).
const failedStylesheets = new Set();
// Each further request for a chunk asks at an address not asked before: a failed one stays failed for the document.
let pageRetries = 0;
document.addEventListener("error", (event) => {
  const link = event.target;
  if (link instanceof HTMLLinkElement && link.rel === "stylesheet") failedStylesheets.add(link);
}, true);

/**
 * A page's code (`importer`, whose chunk is named `name`), with its one retry (`retryPage`). The
 * stylesheets that had failed before this load are noted, so those that fail during it (a chunk the
 * page shares with another, such as `CreateProjectForm-*.css`) count as the page's own on the retry
 * (pull request 24, review round 1).
 */
export function loadPage(importer, name) {
  const failedBefore = new Set(failedStylesheets);
  return importer().catch(() => retryPage(importer, name, failedBefore));
}

/**
 * The one retry of a page's code (`importer`, whose chunk is named `name`). The build's preload asks
 * for each stylesheet once per document, so the page's stylesheets, and every other stylesheet that
 * failed to load, are asked for again here, each with a query added (a failed one is then loaded, a
 * loaded one fetched again harmlessly), and the code is asked for again: when only a stylesheet
 * failed, the code is already loaded. A failed import of the code itself is kept as failed for the
 * life of the document, so if asking again fails, the code is asked for with a query added, which
 * the browser fetches afresh, as `loadSignIn` does. `failedBefore` holds the stylesheets that had
 * failed before the page's own load began.
 */
async function retryPage(importer, name, failedBefore) {
  const own = [...document.querySelectorAll(`link[rel="stylesheet"][href*="${name}"]`)];
  const failed = [...failedStylesheets].filter((link) => link.isConnected && !own.includes(link));
  // The page's own stylesheets, and every one that failed during the page's own load (one it needs
  // from a shared chunk, which the build's preload will not ask for again), must load again for the
  // retry to go on (pull request 24, review round 1). One that had failed earlier, for another page,
  // does not stop it (review of the fix round, finding 1).
  const required = [...own, ...failed.filter((link) => !failedBefore.has(link))];
  const earlier = failed.filter((link) => failedBefore.has(link));
  await Promise.all([...required.map(reloadStylesheet), Promise.allSettled(earlier.map(reloadStylesheet))]);
  try {
    return await importer();
  } catch (error) {
    const address = chunkAddress(importer, name);
    if (!address) throw error;
    return import(/* @vite-ignore */ `${address}?retry=${++pageRetries}`);
  }
}

/** Replaces a stylesheet link with one asking for it afresh; resolves once it has loaded, rejects if it fails again. */
function reloadStylesheet(link) {
  return new Promise((resolve, reject) => {
    const address = new URL(link.href);
    address.searchParams.set("retry", "1");
    const fresh = document.createElement("link");
    fresh.rel = "stylesheet";
    fresh.href = address.href;
    fresh.addEventListener("load", () => {
      failedStylesheets.delete(link);
      link.remove();
      resolve();
    }, { once: true });
    fresh.addEventListener("error", () => {
      failedStylesheets.delete(fresh);
      fresh.remove();
      reject(new Error("A page's stylesheet could not be loaded."));
    }, { once: true });
    link.after(fresh);
  });
}
