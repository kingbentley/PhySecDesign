// Administration's Settings talk with the server (story 1.15, spec 6; D-2, D-12 to D-14; wording.md):
// the administrator's read of the settings (`GET /api/v1/settings`, spec 1's `settings`, no input)
// and the three group saves (`POST /api/v1/settings/installation`, `/sign-in`, `/maps`, specs 2, 3
// and 5, with the app's header), their replies mapped to what the page shows by pure functions as
// `activityClient.js` and `usersClient.js` map theirs, and the page's wording, word for word. No
// message repeats an entered value (AD-22), and nothing here ever holds a saved key: a Maps save
// sends one and its reply answers only the key's last 4 characters.
//
// The reply schemas are spec 1's, in shared/settings.ts, loaded only when a request is sent (as the
// other admin clients load theirs), so `tests/` can load this module under `node --test`.
import { REFUSALS } from '../../shared/refusal.ts';
import { noteTwoStepSetupRequired } from '../twoStepRequired.js';
import { NO_ANSWER as POST_NO_ANSWER, appHeaders, postJson } from './postJson.js';

export const SETTINGS_URL = '/api/v1/settings';

/** Each group's save (shared/routes.ts: settingsInstallation, settingsSignIn, settingsMaps). */
export const SAVE_URLS = {
  installation: '/api/v1/settings/installation',
  signIn: '/api/v1/settings/sign-in',
  maps: '/api/v1/settings/maps',
};

/** How long the read may take before it counts as no answer, as the Users read's. */
export const SETTINGS_TIMEOUT_MS = 10000;

/** How long a save may take before it counts as no answer, as a user's detail's changes. */
export const SAVE_TIMEOUT_MS = 15000;

const NOT_SAVED = 'Not saved: ';

/** A refused save's line: "Not saved: " and the reason (standing rule 11). */
export const notSaved = (reason) => `${NOT_SAVED}${reason}`;

/** The page's wording (story 1.15's `wording.md`, Left-hand list and The page), word for word. */
export const SETTINGS_MESSAGES = {
  settingsItem: 'Settings',
  heading: 'Settings',
  lead: 'Each group saves on its own. Changes are recorded in Activity.',
  loading: 'Loading settings…',
  loadFailed: 'Settings could not be loaded. Check the connection and try again.',
  tryAgain: 'Try again',
  groups: { installation: 'Installation', signIn: 'Sign-in', maps: 'Maps' },
  save: 'Save',
  saving: 'Saving…',
  nothingChanged: 'Nothing changed.',
  stale: `${NOT_SAVED}these settings were changed by someone else since you opened them.`,
  noAnswer: 'Not known whether this was saved: there was no answer. Reload to check before saving again.',
  reload: 'Reload',
  installation: {
    nameLabel: 'Installation name',
    nameHint: 'Shown on the sign-in page and in links people receive.',
    nameBounds: 'Enter a name of 1 to 80 characters.',
    addressLabel: 'Public address',
    addressHint: 'Invitation and reset links start with this address. Links already copied keep the address they were made with.',
    addressBounds: 'Enter an address such as https://survey.example.com, with no path. It must start with https://, except for localhost.',
    addressHttpNote: 'This address starts with http://, so links sent from it are not encrypted. Change it to the https:// address people use.',
  },
  signIn: {
    periodLabel: 'Sign out after this long without use',
    periodHint: 'From 15 minutes to 30 days. Applies to everyone at their next request.',
    units: { minutes: 'minutes', hours: 'hours', days: 'days' },
    // Not shown: the unit select's name after the period's label (finding B10; Kevin, 2026-12-11; not in wording.md).
    periodUnitName: 'Unit',
    periodBounds: 'Enter a period from 15 minutes to 30 days, in whole minutes, hours or days.',
    invitationLabel: 'Invitations last',
    invitationHint: 'From 1 to 30 days. Applies to invitations issued after you save.',
    invitationUnit: 'days',
    invitationBounds: 'Enter a whole number of days from 1 to 30.',
    // Story 1.16 (D-12, D-20; wording.md).
    requireTwoStepLabel: 'Require two-step verification',
    requireTwoStepHint: 'Everyone without two-step verification must set it up at their next request before doing anything else. Turn on your own in My account first.',
    requireTwoStepOn: 'Two-step verification is now required for everyone.',
    requireTwoStepOff: 'Two-step verification is no longer required for everyone.',
    creationLabel: 'Standard users may create projects',
    creationHint: 'A standard user who creates a project becomes its Editor. Only administrators add members. Turning this off leaves existing projects and members as they are.',
  },
  maps: {
    lead: "OpenStreetMap and USGS imagery need no key. A Google Maps key lets members use Google's street and satellite maps.",
    noticeLabel: 'Visible to signed-in users',
    noticeText: "this key is sent to the browsers of signed-in users so they can load Google maps, so anyone signed in can read it. Restrict it in Google Cloud to this installation's public address.",
    none: 'No Google Maps key is saved.',
    keyLabel: 'Google Maps key',
    keyHint: 'Paste a Maps JavaScript API key. It is stored encrypted and never shown again in full.',
    keyBounds: 'Enter a key of 20 to 200 characters with no spaces.',
    saveKey: 'Save key',
    replaceKey: 'Replace key',
    removeKey: 'Remove key',
    removeHeading: 'Remove the Google Maps key?',
    removeText: 'Members will no longer be offered Google maps once keys are delivered to browsers. You can save a key again later.',
    removeConfirm: 'Remove key',
    removeKeep: 'Keep it',
  },
};

/** The saved key's state (wording.md): "Saved key ending in ‹last4›, saved by ‹name› on ‹date and time›." */
export function savedKeyText(last4, savedByName, dateTime) {
  return `Saved key ending in ${last4}, saved by ${savedByName} on ${dateTime}.`;
}

/** Each group's fields as the saves name them in an `invalid_input` refusal (D-13). */
export const GROUP_FIELDS = {
  installation: ['installationName', 'publicAddress'],
  signIn: ['sessionIdleMinutes', 'invitationDays', 'requireTwoStep', 'standardUsersCreate'],
  maps: ['googleMapsKey'],
};

/** The key of each group in the read's reply and in its save's reply. */
export const GROUP_REPLY_KEYS = { installation: 'installation', signIn: 'signIn', maps: 'maps' };

/** The rules this client checks replies against, loaded when a request is sent. */
const loadSettingsRules = () => import('../../shared/settings.ts');

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const errorOf = (body) => (isObject(body?.error) ? body.error : {});
const isKnownCode = (code) => typeof code === 'string' && Object.prototype.hasOwnProperty.call(REFUSALS, code);
/** A known refusal's message: the reply's own, else the code's. */
const refusalMessage = (error) => (typeof error.message === 'string' && error.message.length > 0 ? error.message : REFUSALS[error.code].message);

/**
 * Maps the read's reply, checked against `schema` (`settingsReadReply`), as the other admin clients
 * map theirs (story 1.10's D-18): `{ kind: 'settings', settings }`; `{ kind: 'signedOut', message }`
 * (`not_signed_in`, or `access_changed`, which the gate answers every request of a session ended by
 * deactivation); `{ kind: 'adminOnly' }` (`administrator_only`: the standard user's text, then the
 * session read); `{ kind: 'accountChanged' }` (the session read); `{ kind: 'failed' }` for any other
 * refusal, a reply that is not the declared one, a 5xx or a reply with no known code.
 */
export function readOutcome(status, body, schema) {
  if (status >= 200 && status < 300) {
    const parsed = schema.safeParse(body);
    return parsed.success ? { kind: 'settings', settings: parsed.data } : { kind: 'failed' };
  }
  const error = errorOf(body);
  if (status >= 500 || !isKnownCode(error.code)) return { kind: 'failed' };
  if (error.code === 'not_signed_in' || error.code === 'access_changed') return { kind: 'signedOut', message: refusalMessage(error) };
  if (error.code === 'administrator_only') return { kind: 'adminOnly' };
  if (error.code === 'account_changed') return { kind: 'accountChanged' };
  return { kind: 'failed' };
}

/**
 * Maps a save's reply for `group` (`installation`, `signIn` or `maps`), checked against `schema`
 * (that group's reply schema), as D-12 to D-14 rule. Every refusal keeps what was entered:
 * - `{ kind: 'saved', group, changes }`: the group as stored, with its new version, and what changed;
 * - `{ kind: 'stale' }`: `settings_changed`, "Not saved: …" with Reload (D-12);
 * - `{ kind: 'invalid', field }`: `invalid_input` naming one of the group's fields, whose bounds
 *   sentence the page shows (D-13);
 * - `{ kind: 'signedOut', message }`: `not_signed_in`, `access_changed` (story 1.6's dialog);
 * - `{ kind: 'adminOnly', message }` and `{ kind: 'accountChanged', message }`: "Not saved: " and the
 *   refusal's message, then the session read;
 * - `{ kind: 'refused', message }`: "Not saved: " and any other known refusal's message
 *   (`deployment_key_missing`, `deployment_key_mismatch`, `updating`, an `invalid_input` on no field
 *   of the group);
 * - `{ kind: 'noAnswer' }`: a refusal with no known code, `internal_error` (the router answers it
 *   when a committed save's reply fails its schema, as `projectsClient.js` reads it; Kevin,
 *   2026-12-11), or a success that is not the declared reply: it is not known whether the save was
 *   made (D-12, wording.md).
 */
export function saveOutcome(group, status, body, schema) {
  if (status >= 200 && status < 300) {
    const parsed = schema.safeParse(body);
    if (!parsed.success) return { kind: 'noAnswer' };
    return { kind: 'saved', group: parsed.data[GROUP_REPLY_KEYS[group]], changes: parsed.data.changes };
  }
  const error = errorOf(body);
  const { code } = error;
  if (!isKnownCode(code) || code === 'internal_error') return { kind: 'noAnswer' };
  switch (code) {
    case 'settings_changed':
      return { kind: 'stale' };
    case 'invalid_input':
      return GROUP_FIELDS[group].includes(error.field)
        ? { kind: 'invalid', field: error.field }
        : { kind: 'refused', message: notSaved(REFUSALS.invalid_input.message) };
    case 'not_signed_in':
    case 'access_changed':
      return { kind: 'signedOut', message: refusalMessage(error) };
    case 'administrator_only':
      return { kind: 'adminOnly', message: notSaved(REFUSALS.administrator_only.message) };
    case 'account_changed':
      return { kind: 'accountChanged', message: notSaved(REFUSALS.account_changed.message) };
    default:
      return { kind: 'refused', message: notSaved(refusalMessage(error)) };
  }
}

const NO_ANSWER = Symbol('no answer');

/** Reads a reply's body as JSON: null when it is not JSON; `NO_ANSWER` when it could not be read to its end. */
async function readJson(response) {
  let text;
  try {
    text = await response.text();
  } catch {
    return NO_ANSWER;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * One GET of the settings under one deadline, without the app's header (a read needs none), in the
 * shape of `activityClient.js`'s `getJson` (copied, as the other admin clients copy it). Resolves as
 * `readOutcome` does, or `{ kind: 'noAnswer' }` when it could not be sent, its body was cut off, its
 * rules could not be loaded, or the deadline passed (the request is then abandoned).
 */
export async function readSettings({ fetcher = fetch, timeoutMs = SETTINGS_TIMEOUT_MS, loadRules = loadSettingsRules } = {}) {
  const controller = new AbortController();
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => {
      controller.abort();
      resolve(NO_ANSWER);
    }, timeoutMs);
  });
  const attempt = (async () => {
    const [rules, response] = await Promise.all([
      loadRules(),
      fetcher(SETTINGS_URL, { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store', signal: controller.signal }),
    ]);
    const body = await readJson(response);
    if (body === NO_ANSWER) return NO_ANSWER;
    // Story 1.11, spec 7 (D-17): a session that must set up two-step verification first.
    noteTwoStepSetupRequired(body);
    return readOutcome(response.status, body, rules.settingsReadReply);
  })().catch(() => NO_ANSWER);
  try {
    const outcome = await Promise.race([attempt, deadline]);
    return outcome === NO_ANSWER ? { kind: 'noAnswer' } : outcome;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

/** Each group's reply schema in shared/settings.ts. */
const REPLY_SCHEMAS = { installation: 'settingsInstallationReply', signIn: 'settingsSignInReply', maps: 'settingsMapsReply' };

/**
 * Sends one group's save (`group` a key of SAVE_URLS) with `input` (the page's account, the group's
 * version as read, and its values) as JSON with the app's header, under `postJson`'s one deadline;
 * never sent again. Resolves as `saveOutcome` does, or `{ kind: 'noAnswer' }` when there was no
 * answer, the body was cut off, or the reply's rules could not be loaded (the save may have landed).
 * The request body is made here and kept nowhere.
 */
export async function sendSettingsSave(group, input, {
  fetcher = fetch, timeoutMs = SAVE_TIMEOUT_MS, loadHeaders = appHeaders, loadRules = loadSettingsRules,
} = {}) {
  const rules = loadRules().catch(() => null);
  const reply = await postJson(fetcher, SAVE_URLS[group], JSON.stringify(input), { timeoutMs, loadHeaders });
  if (reply === POST_NO_ANSWER || reply.bodyUnreadable) return { kind: 'noAnswer' };
  const loaded = await rules;
  if (!loaded) return { kind: 'noAnswer' };
  return saveOutcome(group, reply.status, reply.body, loaded[REPLY_SCHEMAS[group]]);
}
