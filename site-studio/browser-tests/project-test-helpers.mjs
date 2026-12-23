// Shared by the browser tests since story 1.7 (spec 3; D-11, review findings A1 and A5). Kept out of
// any *.spec.mjs file, which Playwright would register as tests.
//
// Each project's second sign-in server (`signInServers(project)[1]`) is where the projects tests
// make real projects, and where signin.spec.mjs's test of two installations on one host signs in.
// Whichever file runs first sets it up, so it is set up only here, with one administrator. No route
// removes a project, so how many SECOND sees (an administrator sees every project) depends on which
// files ran before: a sign-in there that is a landing (story 1.7, D-5) opens the project when there is
// exactly one, so a test that needs the projects list loads /projects after signing in, which is never
// a landing. The first
// sign-in server never holds a project: its administrators land on the empty projects list, and a
// test that needs the prototype there opens a fixed project address whose reads are answered by
// `page.route`. Every password here is made up for the test; none is printed.

const APP = { "x-site-survey-design": "1" };

/** The second sign-in server's administrator (signin.spec.mjs's, moved here), with an 80-character name. */
export const SECOND = {
  installationName: "Second Installation",
  name: "Alexandra Bartholomew-Fitzgerald Montgomery-Wellington of the Harbourside Estate",
  email: "second.admin@harbourside.example",
  password: "another long and correct passphrase",
};

/** Completes set-up of the second sign-in server through the API with SECOND, unless it is already complete. */
export async function setUpSecondServer(request, server) {
  const state = await request.get(`${server.origin}/api/v1/setup/state`);
  if ((await state.json()).state === "closed") return;
  const reply = await request.post(`${server.origin}/api/v1/setup`, {
    headers: { origin: server.origin, ...APP },
    data: { code: server.code, installationName: SECOND.installationName, name: SECOND.name, email: SECOND.email, password: SECOND.password },
  });
  if (reply.status() !== 200) throw new Error(`Set-up of the second server through the API answered ${reply.status()}.`);
}

/**
 * A project that exists on no server: its address opens the prototype on the first sign-in server,
 * with the project's record read answered by `answerPrototypeProject` (D-11).
 */
export const PROTOTYPE_PROJECT = { id: "00000000-0000-4000-8000-0000000000a1", name: "Prototype test project" };
export const PROTOTYPE_PATH = `/projects/${PROTOTYPE_PROJECT.id}`;

/**
 * Answers the project's record read (`GET /api/v1/project`) with `project` (`{ id, name }`,
 * PROTOTYPE_PROJECT unless given), so its address opens the prototype.
 */
export async function answerPrototypeProject(page, project = PROTOTYPE_PROJECT) {
  await page.route((url) => new URL(url).pathname === "/api/v1/project", (route) => route.fulfill({
    status: 200, contentType: "application/json", body: JSON.stringify({ id: project.id, name: project.name }),
  }));
}

// Story 1.7, spec 4: the project page and the browser's project data (D-4, D-8, D-10, D-11).

const PROJECTS_PATH = "/api/v1/projects";
const SESSION_PATH = "/api/v1/session";
/** The project data's IndexedDB database (src/projectStorage.js) and the review owner keys' prefix (src/reviewClient.js). */
export const PROJECT_DATABASE = "physec-site-studio";
export const REVIEW_OWNER_PREFIX = "physec-review-owner:";
/** The demo project's name, which a browser holding no draft shows (src/projectModel.js). */
export const DEMO_PROJECT_NAME = "Westbrook Campus";

/** Signs a request context (or a browser context, through its `request`) in through the API. */
export async function signInThroughApi(context, origin, who) {
  const reply = await context.request.post(`${origin}/api/v1/session/sign-in`, { headers: { origin, ...APP }, data: { email: who.email, password: who.password } });
  if (reply.status() !== 200) throw new Error(`A sign-in through the API answered ${reply.status()}.`);
}

/** Makes projects named `names` on `origin` as SECOND through the API, from a separate request context; answers `{ id, name }` each. */
export async function secondServerProjects(playwright, origin, names) {
  const api = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    await signInThroughApi({ request: api }, origin, SECOND);
    const { accountId } = await (await api.get(`${origin}${SESSION_PATH}`, { headers: APP })).json();
    const made = [];
    for (const name of names) {
      const reply = await api.post(`${origin}${PROJECTS_PATH}`, { headers: { origin, ...APP }, data: { accountId, name, scopeName: "Initial design" } });
      if (reply.status() !== 200) throw new Error(`A create through the API answered ${reply.status()}.`);
      made.push((await reply.json()).project);
    }
    return made;
  } finally {
    await api.dispose();
  }
}

/**
 * Makes an administrator on `origin` through an invitation from SECOND, from separate request
 * contexts, so the test's browser holds no session for it. Answers `{ email, name, password }`.
 */
export async function secondServerAdministrator(playwright, origin, { email, name, password }) {
  const admin = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  let link;
  try {
    await signInThroughApi({ request: admin }, origin, SECOND);
    // The invite is bound to the page's account (story 1.10, D-6): the session read names it.
    const { accountId } = await (await admin.get(`${origin}/api/v1/session`, { headers: APP })).json();
    const invite = await admin.post(`${origin}/api/v1/invitations`, { headers: { origin, ...APP }, data: { accountId, email, name, role: "administrator" } });
    if (invite.status() !== 200) throw new Error(`Inviting through the API answered ${invite.status()}.`);
    ({ link } = await invite.json());
  } finally {
    await admin.dispose();
  }
  const person = await playwright.request.newContext({ ignoreHTTPSErrors: true });
  try {
    const accept = await person.post(`${origin}/api/v1/invitations/accept`, {
      headers: { origin, ...APP },
      data: { secret: new URL(link).hash.slice(1), name, password },
    });
    if (accept.status() !== 200) throw new Error(`Accepting through the API answered ${accept.status()}.`);
  } finally {
    await person.dispose();
  }
  return { email, name, password };
}

/**
 * Reads, in the page, the browser's project data: `{ owner, draftName, reviewKeys }`, where `owner`
 * is the account id recorded in IndexedDB (null if none, or no database), `draftName` the stored
 * draft's project name (null if none) and `reviewKeys` the review owner keys in localStorage. The
 * database is opened at its current version only if it exists, and closed at once, so the read
 * never creates it or holds a connection that could block the app's upgrade.
 */
export function readProjectData(page) {
  return page.evaluate(async ({ database, prefix }) => {
    const reviewKeys = Object.keys(localStorage).filter((key) => key.startsWith(prefix)).sort();
    const names = (await indexedDB.databases()).map((entry) => entry.name);
    if (!names.includes(database)) return { owner: null, draftName: null, reviewKeys };
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(database);
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("drafts")) { db.close(); resolve({ owner: null, draftName: null, reviewKeys }); return; }
        const tx = db.transaction("drafts", "readonly");
        const store = tx.objectStore("drafts");
        const owner = store.get("owner");
        const draft = store.get("current");
        tx.oncomplete = () => { db.close(); resolve({ owner: owner.result ?? null, draftName: draft.result?.name ?? null, reviewKeys }); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      };
    });
  }, { database: PROJECT_DATABASE, prefix: REVIEW_OWNER_PREFIX });
}

/** Renames the prototype's draft (an edit the app autosaves to IndexedDB), as signin.spec.mjs's restore test does. */
export async function renameDraft(page, name) {
  const rename = page.getByRole("button", { name: "Rename project" });
  const manage = page.getByRole("button", { name: "Manage" });
  // On a phone the project panel is opened from "Project & layers", which closes it again when it is
  // already open; after an earlier rename it is open and already managing (Done shows, not Manage).
  const panel = page.getByRole("button", { name: "Project & layers" });
  if (!(await rename.isVisible()) && !(await manage.isVisible()) && await panel.isVisible()) await panel.click();
  await manage.or(rename).first().waitFor();
  if (!(await rename.isVisible())) await manage.click();
  await rename.click();
  await page.getByLabel("Project name").fill(name);
  await page.getByLabel("Project name").press("Enter");
}
