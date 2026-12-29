// The network address a browser test's requests are counted under (story 1.5's follow-up before its
// pull request). Kept out of any *.spec.mjs file, which Playwright would register as tests.
//
// The local runtime (Miniflare) sets `CF-Connecting-IP` to the client's address, 127.0.0.1, on a
// request that has none (node_modules/miniflare/dist/src/workers/core/entry.worker.js, miniflare
// 5.20261116.0-beta under wrangler 4.164.0). So every request without its own header is counted
// under one known address: with the sign-in limit of 20 failures over 15 minutes (shared/signin.ts)
// on the sign-in servers, and the set-up code's limit of 5 (server/installation/setupStore.ts) on
// the set-up server, and the failures of every spec file on a server add up. A test that produces
// failures (a wrong password, a wrong code, a sign-in left at its second step) sends its own
// address instead, so no file depends on how many failures the others leave. The server counts an
// IPv6 address by its /64 prefix (server/api/clientAddress.ts), so the first four groups hold
// everything that makes the address distinct: the spec file, the repeat under `--repeat-each`, and
// the test's line in its file. The project is left out: each project has its own servers
// (playwright.config.mjs). The tests that exercise a per-address limit on purpose keep their own
// fixed addresses (192.0.2.0/24); they, and the email lock in signin.spec.mjs's marker test, are
// not made safe for `--repeat-each`. A file listed below without a failure-producing test today
// (invitation.spec.mjs) keeps its number, so the scheme does not shift when one is added.
import { basename } from "node:path";

const FILES = {
  "invitation.spec.mjs": 1,
  "setup.spec.mjs": 2,
  "signin.spec.mjs": 3,
  "two-step.spec.mjs": 4,
  "account.spec.mjs": 5,
  "session-in-place.spec.mjs": 6,
  "session-use.spec.mjs": 7,
  "account-state.spec.mjs": 8,
  // Story 1.11, spec 4: the reset page and the notice (its refused sign-in: the old password after a use).
  "reset-page.spec.mjs": 9,
  // Story 1.13, spec 4: the recovery page (its read and use are counted attempts on the address).
  "recover.spec.mjs": 10,
  // Story 1.14, spec 4: the Activity page (its failed sign-ins, made from a context of their own).
  "activity.spec.mjs": 11,
  // Story 1.17, spec 7: the Email group; builds 8 and 9 add its "Forgot password" requests, counted per
  // address (10 an hour), so every request of the file is counted under its own address.
  "email.spec.mjs": 12,
  // Story 1.18, spec 6: the Email group's SMTP server, with one "Forgot password" request.
  "email-smtp.spec.mjs": 13,
  // Story 1.19, build 10: access tokens in My account (a wrong password before a token is made).
  "access-tokens.spec.mjs": 14,
  // Story 1.19, build 12: a person's access tokens in Administration.
  "user-tokens.spec.mjs": 15,
  // The second step's four files (story 1.5, spec 8; split by subject 2026-12-26): each leaves second steps unfinished.
  "second-step.spec.mjs": 16,
  "second-step-back.spec.mjs": 17,
  "second-step-leave.spec.mjs": 18,
  "second-step-stale.spec.mjs": 19,
  // Version 6 story 2.3, story 1: leaving with work on the page.
  "leaving.spec.mjs": 20,
  // Version 6 story 2.3, story 2: the connection, with its sign-ins and reads of the session.
  "connection.spec.mjs": 21,
  // Version 6 story 2.3, story 3: copying unsaved edits. It makes no failed sign-in today.
  "copying.spec.mjs": 22,
  // Version 6 story 2.3, story 4: access taken away, with a sign-in under the session-ended dialog.
  "access-lost.spec.mjs": 23,
  // Version 6 story 2.3, story 5: another account over unsaved edits. It makes no failed sign-in today.
  "another-account.spec.mjs": 24,
  // Version 6 story 2.3, story 6: the offer of kept edits. It makes no failed sign-in today.
  "kept-offer.spec.mjs": 25,
};

/** This test's own address: `fd00:<file>:<repeat>:<line>::1`, distinct per file, test and repeat. */
export function addressFor(testInfo) {
  const file = FILES[basename(testInfo.file)];
  if (!file) throw new Error(`No address scheme for ${basename(testInfo.file)}: add it to test-addresses.mjs.`);
  return `fd00:${file.toString(16)}:${testInfo.repeatEachIndex.toString(16)}:${testInfo.line.toString(16)}::1`;
}

/** Makes every request the page sends count under this test's own address. */
export async function useOwnAddress(page, testInfo) {
  await page.setExtraHTTPHeaders({ "CF-Connecting-IP": addressFor(testInfo) });
}
