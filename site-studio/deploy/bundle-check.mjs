// No server but a throwaway Cloudflare test Worker may run a bundle that holds the acceptance seed route
// (story 1.14): the deploy command checks it after its build, the self-hosted image as it is built and at
// each start.

/** The seed route's paths all start here (shared/activitySeed.ts). */
export const ACCEPTANCE_PATH_PREFIX = "/api/v1/acceptance/";

/** What is wrong with a Worker bundle: `"unread"`, `"acceptance"` or null. `read` answers its text or throws. */
export async function bundleProblem(read) {
  let text;
  try {
    text = await read();
  } catch {
    return "unread";
  }
  if (typeof text !== "string" || text === "") return "unread";
  return text.includes(ACCEPTANCE_PATH_PREFIX) ? "acceptance" : null;
}
