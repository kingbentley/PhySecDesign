import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { ACTIVITY_DETAILS, describeEntry, type ActivityEntry } from "../shared/activity";
import { REFUSALS } from "../shared/refusal";
import { ROUTES } from "../shared/routes";
import { toBase64Url } from "../server/auth/session";
import type { Env } from "../server/env";
import type { Installation } from "../server/installation/Installation";
import { gateAdministrator, ORIGIN, post, type GateBrowser } from "./signin-helpers";

// Every settings change is in the activity log (story 1.15, spec 5; D-11; criterion 11): one flow
// through every group's save, in turn, then checks every `setting_changed` and
// `setting_secret_changed` entry the flow wrote: one entry per changed setting with its earlier and
// new value, a secret's entry saying only saved, replaced or removed, each worded through
// `describeEntry` as `wording.md` gives it, marked Administrative change; and a save that changes
// nothing or is refused writes none. Every name, address and key is made up at run time; no key is
// printed (a key is compared only as a boolean).

const NAME = "Acme Security";
const ADDRESS = "https://survey.example.test";

function madeKey(): string {
  return `${toBase64Url(crypto.getRandomValues(new Uint8Array(30))).slice(0, 36)}~${toBase64Url(crypto.getRandomValues(new Uint8Array(3))).slice(0, 2)}`;
}

async function saved(
  who: GateBrowser,
  path: string,
  body: Record<string, unknown>,
  status = 200,
  expectedCode?: string,
  env: Env = who.installed.env,
): Promise<void> {
  // Every refusal names the code it expects (whole-story review P4), so no other refusal passes.
  if (status !== 200 && expectedCode === undefined) throw new Error(`a refusal of ${path} names no expected code`);
  const response = await post(env, path, { accountId: who.accountId, ...body }, { cookies: who.cookies });
  const code = response.status === 200 ? null : ((await response.json()) as { error: { code: string } }).error.code;
  expect([path, response.status, code]).toEqual([path, status, status === 200 ? null : expectedCode]);
}

function settingsEntries(who: GateBrowser): Promise<ActivityEntry[]> {
  return runInDurableObject(who.installed.stub, (instance: Installation) =>
    instance.activityLog
      .read({ group: "settings" }, null, 500)
      .entries.slice()
      .reverse(),
  );
}

describe("every settings entry (criterion 11; D-11)", () => {
  it("Every entry: each group's save in turn writes one entry per changed setting with from and to, a secret's only saved, replaced or removed; no-op and refused saves write none", { timeout: 120_000 }, async () => {
    const admin = await gateAdministrator("settings-activity:flow");
    const installation = ROUTES.settingsInstallation.path;
    const signIn = ROUTES.settingsSignIn.path;
    const maps = ROUTES.settingsMaps.path;
    const [first, second] = [madeKey(), madeKey()];

    // Installation: a rename and a new address (two entries); then the same values (none); then a stale save (none).
    await saved(admin, installation, { version: 1, installationName: "Acme Surveys", publicAddress: ADDRESS });
    await saved(admin, installation, { version: 2, installationName: "Acme Surveys", publicAddress: ADDRESS });
    await saved(admin, installation, { version: 1, installationName: NAME, publicAddress: ORIGIN }, 409, "settings_changed");
    // A refused address (none).
    await saved(admin, installation, { version: 2, installationName: NAME, publicAddress: "http://survey.example.test" }, 400, "invalid_input");

    // Sign-in: every value (three entries); then the period alone (one); then the same values (none); then out of bounds (none).
    await saved(admin, signIn, { version: 1, sessionIdleMinutes: 480, invitationDays: 1, standardUsersCreate: true });
    await saved(admin, signIn, { version: 2, sessionIdleMinutes: 90, invitationDays: 1, standardUsersCreate: true });
    await saved(admin, signIn, { version: 3, sessionIdleMinutes: 90, invitationDays: 1, standardUsersCreate: true });
    await saved(admin, signIn, { version: 3, sessionIdleMinutes: 14, invitationDays: 1, standardUsersCreate: true }, 400, "invalid_input");
    // Creation turned off again (one).
    await saved(admin, signIn, { version: 3, sessionIdleMinutes: 90, invitationDays: 1, standardUsersCreate: false });

    // Maps: a removal with none saved (none); a save, a replacement, a removal and another save (one each); a stale save (none).
    await saved(admin, maps, { version: 1, googleMapsKey: null });
    // A key too short (none); a key with the Worker holding no deployment key and none pinned yet (none).
    await saved(admin, maps, { version: 1, googleMapsKey: madeKey().slice(-19) }, REFUSALS.invalid_input.status, "invalid_input");
    const noKey = { ...admin.installed.env } as unknown as Env;
    delete (noKey as { DEPLOYMENT_KEY?: unknown }).DEPLOYMENT_KEY;
    await saved(admin, maps, { version: 1, googleMapsKey: madeKey() }, REFUSALS.deployment_key_missing.status, "deployment_key_missing", noKey);
    await saved(admin, maps, { version: 1, googleMapsKey: first });
    await saved(admin, maps, { version: 2, googleMapsKey: second });
    await saved(admin, maps, { version: 3, googleMapsKey: null });
    await saved(admin, maps, { version: 4, googleMapsKey: first });
    await saved(admin, maps, { version: 1, googleMapsKey: second }, 409, "settings_changed");

    const entries = await settingsEntries(admin);
    const words = entries.map((entry) => describeEntry(entry, (iso) => iso));
    expect(entries.map((entry) => [entry.kind, entry.detail])).toEqual([
      ["setting_changed", { setting: "installation_name", from: NAME, to: "Acme Surveys", viaAdministration: true }],
      ["setting_changed", { setting: "public_address", from: ORIGIN, to: ADDRESS, viaAdministration: true }],
      ["setting_changed", { setting: "session_idle_minutes", from: 1440, to: 480, viaAdministration: true }],
      ["setting_changed", { setting: "invitation_days", from: 7, to: 1, viaAdministration: true }],
      ["setting_changed", { setting: "standard_users_create", from: false, to: true, viaAdministration: true }],
      ["setting_changed", { setting: "session_idle_minutes", from: 480, to: 90, viaAdministration: true }],
      ["setting_changed", { setting: "standard_users_create", from: true, to: false, viaAdministration: true }],
      ["setting_secret_changed", { setting: "google_maps_key", change: "saved", viaAdministration: true }],
      ["setting_secret_changed", { setting: "google_maps_key", change: "replaced", viaAdministration: true }],
      ["setting_secret_changed", { setting: "google_maps_key", change: "removed", viaAdministration: true }],
      ["setting_secret_changed", { setting: "google_maps_key", change: "saved", viaAdministration: true }],
    ]);
    expect(words.map((word) => [word.what, word.detail])).toEqual([
      ["Setting changed", `Installation name: from ${NAME} to Acme Surveys.`],
      ["Setting changed", `Public address: from ${ORIGIN} to ${ADDRESS}.`],
      ["Setting changed", "Session period: from 1 day to 8 hours."],
      ["Setting changed", "Invitation life: from 7 days to 1 day."],
      ["Setting changed", "Project creation by standard users: from Not allowed to Allowed."],
      ["Setting changed", "Session period: from 8 hours to 90 minutes."],
      ["Setting changed", "Project creation by standard users: from Allowed to Not allowed."],
      ["Secret setting changed", "Google Maps key saved."],
      ["Secret setting changed", "Google Maps key replaced."],
      ["Secret setting changed", "Google Maps key removed."],
      ["Secret setting changed", "Google Maps key saved."],
    ]);
    for (const entry of entries) {
      // Each by the administrator, through Administration, its detail within its kind's strict schema.
      expect(entry.actor).toEqual({ kind: "account", id: admin.accountId, name: admin.name, email: admin.email, via: null });
      expect(ACTIVITY_DETAILS[entry.kind as "setting_changed" | "setting_secret_changed"].safeParse(entry.detail).success).toBe(true);
    }
    // Nothing of either key, not even its last 4 characters, is in any entry.
    const text = JSON.stringify(entries);
    expect([first, second].some((key) => text.includes(key) || text.includes(key.slice(-4))), "an entry holds a key or its last 4 characters").toBe(false);
  });
});
