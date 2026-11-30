// Shared by the browser tests since story 1.7 (spec 3; D-11, review findings A1 and A5). Kept out of
// any *.spec.mjs file, which Playwright would register as tests.
//
// Each project's second sign-in server (`signInServers(project)[1]`) is where the projects tests
// make real projects, and where signin.spec.mjs's test of two installations on one host signs in.
// Whichever file runs first sets it up, so it is set up only here, with one administrator. The first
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
