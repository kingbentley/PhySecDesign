import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Info } from '@phosphor-icons/react';
import {
  DURATION_UNITS, invitationDaysField, invitationDaysWords, durationWords, isLoopbackHost,
  isStrictPublicAddress, largestUnit, mapsKeyField, normalisePublicAddress, sessionIdleMinutesField, settingValueWords, toMinutes,
  sentInstallationNameField,
} from '../../shared/settings.ts';
import { installationNameField, normaliseName } from '../../shared/setup.ts';
import { nameMessage } from '../../shared/showableName.ts';
import {
  EMAIL_SERVICE_CHOICES, EMAIL_SERVICE_NAMES, HTTP_EMAIL_SERVICES, SMTP_ENCRYPTIONS, emailSenderField, emailServiceKeyField, normaliseSmtpHost,
  smtpHostField, smtpPasswordField, smtpPasswordIsUser, smtpPortField, smtpUserField,
} from '../../shared/email.ts';
import { accessTokenMaxDaysField } from '../../shared/accessTokens.ts';
import { REFUSALS } from '../../shared/refusal.ts';
import { Field } from '../ui/Field.jsx';
import { copyText } from '../ui/copyText.js';
import {
  SETTINGS_MESSAGES as TEXT, agentAccessChangeSentence, agentAccessCountSentences, emailChangeSentence, emailFailureLine, emailHostNotes, emailStateLine,
  emailTestLine, notSaved, notSent, readSettings,
  savedKeyText, savedPasswordText, sendEmailTest, sendSettingsSave,
} from './settingsClient.js';
import { linkExpiryText } from './usersClient.js';
import { focusStayed } from './focusStayed.js';
import { useRoleLost } from './RoleLost.jsx';
import './settings.css';

// Administration's Settings (S-33; story 1.15, spec 6; CAP-5; D-4, D-9, D-10, D-12 to D-14, D-18;
// criteria 1, 2, 3, 12 and 17, supporting 5, 9, 10, 11 and 16). Shown by AdministrationPage at
// /administration/settings, in place of Users, only for a page opened by an administrator (story
// 1.10's D-17 latch): a standard user's page never mounts it, so it sends nothing for them.
//
// The read (D-2): every group's values and version, and the Google Maps key's state only (its last 4
// characters, who saved it and when; D-10). Loading, a failure with Try again, a read answered
// `administrator_only` (the standard user's text, then the session read), a lost session (story
// 1.6's dialog) and `account_changed` (the session read) as the Activity and Projects sections
// handle them. When a dialog over the page closes as the same account (`refresh`), the settings are
// read again and replace only the groups holding nothing entered, so entered values are kept; a group
// saved while any read was on its way keeps what its save answered, unless the read answers a newer
// version. A save lost to an ended session reads "Not saved: " and the refusal's message, and that
// line stays through the read after the same account signs back in.
//
// Five groups, Installation, Sign-in, Email (story 1.17), Maps and Agent access (story 1.19), each its own form with its
// own Save and its own status line (`role="status"`), each sending only its own save with its own version (D-2, D-14; never one
// Save for the page). Each form checks shared/settings.ts' bounds before sending (D-13; the one copy
// of the bounds): a field out of bounds shows its sentence (`aria-describedby`, `aria-invalid`),
// focus moves to the first such field and nothing is sent; a server `invalid_input` on a field shows
// the same sentence, and focus moves to that field. A save's status names each change in the group's
// field order ("Saved. …"), or says nothing changed.
//
// A stale save (`settings_changed`, D-12) reads "Not saved: …" with Reload; a save with no answer, or
// an unknown refusal, "Not known whether this was saved…" with Reload. Reload reads the settings and
// replaces only that group's fields and version, focus then going to the group's heading; the other
// groups keep their fields and versions. Entered values are kept until then. A failed Reload shows
// the read's failure line under the group.
//
// A save that changed the installation's name reads the session again (`onAccountChanged`), so the
// name this page shows on its sign-in page after a sign-out, and in the session-ended dialog, is the
// new one (criterion 3).
//
// The address (D-4): the page applies the strict rule (`https:`, or `http:` on a loopback host) only
// when the normalised value differs from the address it read, as the save does; a stored `http:`
// address on another host shows wording.md's note under the field.
//
// The Maps group (D-9, D-10, D-18; CA-37): the lead, the key's state, the key field (a secret's input)
// with the notice beside it (an information icon and its label), Save key or Replace key, and Remove key with its dialog. The key is held only in this component's
// state: never in pending input or any browser storage. The field is emptied once a save is sent,
// whatever its answer; a key the page refuses before sending stays in the field.
//
// The Email group (story 1.17, spec 7; D-11, D-14, D-16, D-17; criterion 1), between Sign-in and Maps,
// built as the Maps group is: the lead, the group's state (off, not in use yet, or working) and its last
// failure, the service (Off, Resend, Postmark or an SMTP server), and, for an HTTP service, the sender, the saved key's
// state, the key field with the notice beside it. The key field is the map key's: a secret's input
// (`MASKS_TEXT`), held only in this component's state, never in pending input or any
// browser storage, emptied once a save is sent, whatever its answer; a key refused before sending stays.
// The page's checks are shared/email.ts' own; a key is needed on the first save and for another service
// than the saved one. Either deployment key refusal reads the group's own line. "Send a test message"
// is shown only while the group is saved as on: with unsaved changes it is held, its reason beside it;
// it is held while the group's save is on its way, and Save while a test is. After a test the group's
// state is the one its reply holds (read again when the reply holds none: after a stop, or a key
// refusal), never worked out from "accepted"; the fields, the values as stored and the version stay as
// they were, so a group changed by someone else meanwhile still makes the next save stale. The service's
// words are drawn as text. Choosing another service empties the typed key, so one service's key is never
// saved as another's, nor kept unseen once Off is chosen (D-13). Saving Off while email is on asks first, in
// the dialog that asks before the map key's removal (D-34).
//
// An SMTP server (story 1.18, spec 6; D-4, D-7, D-8, D-14, D-15): its name with the note for the kind of host the
// installation runs on (`host` of the newest read used), the encryption, the port, the user name, the password
// and the sender. The password is held, sent and emptied as the key is, and nothing of a saved one is shown but
// who saved it and when. It may be left empty only while the server, the port and the user name are the saved
// ones; the server checks the same. Every line speaks of one service: the state, the last failure and the
// test's answer of the saved one, a refused save of the one saved to, the fields of the one chosen. A stored
// service this version does not know has a state of its own; no choice is selected, and Save is held, until
// one is made.
//
// The Agent access group (story 1.19, build 11; D-17, D-20; criterion 1), last: whether people may make access tokens
// (a pair of radio buttons), the longest lifetime of a token in days, and the addresses to give to an agent. Off while
// it is on, and a lower lifetime, each ask first; both together ask once, the turning-off question with the second text
// under it. The page's own check of the days comes before any question. A lower lifetime is asked about whether agent
// access is on or off, since the server shortens the tokens there are either way. The saved line ends with the save's
// counts of them. The addresses are what the newest answer of the server says, never entered: read-only, each with its
// own Copy and status, the MCP endpoint's only where the server answers one. They are made from the public address, so
// an Installation save that changed it takes them away and reads the settings again for the two alone. No person's
// token is shown here.

// A secret's input (story 1.18, spec 7; D-18): the map key, the email service's key and the mail server's password
// share it. A browser may offer to keep a password field's value, or fill a saved sign-in into it, which beside
// a user name would replace the administrator's own sign-in; so where the browser can mask a text field
// (`-webkit-text-security`, the one test settings.css's `@supports` makes too), the field is a text field of the
// class `settings-secret`, with no autocomplete; elsewhere it stays a password field. Either way spelling help,
// capitals and corrections are off. Decided once, as the page loads. The accepted cost (D-18): a screen reader may
// speak what is typed into such a field, and a browser's other protections of a password field, such as refusing
// to copy it, do not apply.
const MASKS_TEXT = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('-webkit-text-security', 'disc');
const SECRET_TYPE = MASKS_TEXT ? 'text' : 'password';
const SECRET_AUTOCOMPLETE = MASKS_TEXT ? 'off' : 'new-password';

/** A whole number as typed: digits only, spaces around it allowed. */
const WHOLE = /^\d+$/;

/** The page's field of each save field an `invalid_input` names, in the groups' field order. */
const PAGE_FIELD = {
  installationName: 'name', publicAddress: 'address', sessionIdleMinutes: 'periodN', invitationDays: 'invitation',
  requireTwoStep: 'require', standardUsersCreate: 'creation', googleMapsKey: 'key',
  service: 'service', host: 'host', encryption: 'encryption', port: 'port', user: 'user', password: 'password', sender: 'sender', key: 'serviceKey',
  enabled: 'enabled', maxDays: 'maxDays',
};

/** Each field's bounds sentence (wording.md); `require`, `creation`, `service`, `encryption` and `enabled` have none. */
const BOUNDS = {
  name: TEXT.installation.nameBounds,
  address: TEXT.installation.addressBounds,
  periodN: TEXT.signIn.periodBounds,
  invitation: TEXT.signIn.invitationBounds,
  key: TEXT.maps.keyBounds,
  sender: TEXT.email.senderBounds,
  serviceKey: TEXT.email.keyBounds,
  host: TEXT.email.smtp.hostBounds,
  port: TEXT.email.smtp.portBounds,
  user: TEXT.email.smtp.userBounds,
  password: TEXT.email.smtp.passwordBounds,
  maxDays: TEXT.agentAccess.maxDaysBounds,
};

/** The other sentences of the Email group's two secrets, by the word an error holds in place of `true`. */
const SECRET_ERRORS = {
  serviceKey: { needed: TEXT.email.keyNeeded },
  password: { needed: TEXT.email.smtp.passwordNeeded, isUser: TEXT.email.smtp.passwordIsUser },
};

/** A mail server's own fields; an HTTP service's are the sender and the key. */
const SMTP_FIELDS = ['host', 'encryption', 'port', 'user', 'password'];
/** The fields shown for `service`, the list itself apart. */
function emailFieldsOf(service) {
  if (service === 'off' || service === 'unknown') return [];
  return service === 'smtp' ? [...SMTP_FIELDS, 'sender'] : ['sender', 'serviceKey'];
}

/** Each form of encryption's usual port (D-4). */
const USUAL_PORTS = { tls: '465', starttls: '587' };

/** Each group's fields, in its order, for focus on the first field out of bounds. */
const FIELD_ORDER = {
  installation: ['name', 'address'], signIn: ['periodN', 'invitation', 'require', 'creation'], email: ['service', ...SMTP_FIELDS, 'sender', 'serviceKey'], maps: ['key'],
  agentAccess: ['enabled', 'maxDays'],
};

/** The groups, in the page's order (UX S-33, S-39). */
const GROUPS = ['installation', 'signIn', 'email', 'maps', 'agentAccess'];

/** The entered fields of `group` for its values as stored. */
function fieldsFrom(group, stored) {
  if (group === 'installation') return { name: stored.installationName, address: stored.publicAddress };
  if (group === 'signIn') {
    const { n, unit } = largestUnit(stored.sessionIdleMinutes);
    return { periodN: String(n), periodUnit: unit, invitation: String(stored.invitationDays), require: stored.requireTwoStep, creation: stored.standardUsersCreate };
  }
  if (group === 'email') {
    const { smtp } = stored;
    return {
      service: stored.service, sender: stored.sender ?? '', serviceKey: '',
      host: smtp?.host ?? '', encryption: smtp?.encryption ?? 'tls', port: smtp ? String(smtp.port) : USUAL_PORTS.tls, user: smtp?.user ?? '', password: '',
    };
  }
  if (group === 'agentAccess') return { enabled: stored.enabled, maxDays: String(stored.maxDays) };
  return { key: '' };
}

/** The values of `group` as the read or a save answers them (the version apart; the agent addresses too, which are shown for themselves). */
function storedOf(group, reply) {
  const { version: _version, ...stored } = reply;
  if (group === 'agentAccess') return { enabled: stored.enabled, maxDays: stored.maxDays };
  return group === 'maps' ? { googleMapsKey: stored.googleMapsKey } : stored;
}

/**
 * A group as shown, from its reply: version, values as stored, the fields, no errors and no status.
 * `state` is what the Email group's state lines show: the values as stored, until a test answers a newer state.
 */
function groupFrom(group, reply) {
  const stored = storedOf(group, reply);
  return { version: reply.version, stored, state: stored, fields: fieldsFrom(group, stored), errors: {}, status: null, busy: false, testing: false };
}

/** Whether the fields of `group` hold anything entered: anything other than its values as stored. Of the Email group only those shown count. */
function isEntered(group, shown) {
  const stored = fieldsFrom(group, shown.stored);
  const fields = group === 'email' ? ['service', ...emailFieldsOf(shown.fields.service)] : Object.keys(stored);
  return fields.some((key) => shown.fields[key] !== stored[key]);
}

/** Whether any group holds anything entered and not saved. */
const holdsEntries = (groups) => Boolean(groups) && GROUPS.some((group) => isEntered(group, groups[group]));

/**
 * The page's check of `group`'s fields before sending (D-13, D-4, D-9): `{ errors }`, naming each
 * field out of bounds, or `{ values }`, the save's values. The bounds are shared/settings.ts' own.
 */
function check(group, fields, stored) {
  const errors = {};
  if (group === 'installation') {
    // Set-up's rule only for a name other than the one read (SCRUM-287), as the save applies it.
    const nameRule = normaliseName(fields.name) === stored.installationName ? sentInstallationNameField : installationNameField;
    const name = nameRule.safeParse(fields.name);
    if (!name.success) errors.name = true;
    const address = normalisePublicAddress(fields.address);
    // The strict rule only for an address other than the one read (D-4), as the save applies it.
    if (address === null || (address !== stored.publicAddress && !isStrictPublicAddress(address))) errors.address = true;
    return Object.keys(errors).length > 0 ? { errors } : { values: { installationName: name.data, publicAddress: address } };
  }
  if (group === 'signIn') {
    const period = fields.periodN.trim();
    const minutes = WHOLE.test(period) ? toMinutes(Number(period), fields.periodUnit) : null;
    if (minutes === null || !sessionIdleMinutesField.safeParse(minutes).success) errors.periodN = true;
    const days = fields.invitation.trim();
    if (!WHOLE.test(days) || !invitationDaysField.safeParse(Number(days)).success) errors.invitation = true;
    return Object.keys(errors).length > 0
      ? { errors }
      : { values: { sessionIdleMinutes: minutes, invitationDays: Number(days), requireTwoStep: fields.require, standardUsersCreate: fields.creation } };
  }
  if (group === 'email') return checkEmail(fields, stored);
  if (group === 'agentAccess') {
    const days = fields.maxDays.trim();
    return WHOLE.test(days) && accessTokenMaxDaysField.safeParse(Number(days)).success
      ? { values: { enabled: fields.enabled, maxDays: Number(days) } }
      : { errors: { maxDays: true } };
  }
  const key = mapsKeyField.safeParse(fields.key);
  return key.success ? { values: { googleMapsKey: key.data } } : { errors: { key: true } };
}

/**
 * The Email group's check (story 1.17; shared/email.ts' rules): Off alone; or a service, a sender that is
 * an email address, and a key of 20 to 200 visible characters, which may be left empty only while the
 * saved key is this service's (D-13: a key is never kept for another service). A key error is `true` out
 * of bounds, or `'needed'`.
 */
function checkEmail(fields, stored) {
  if (fields.service === 'off') return { values: { service: 'off' } };
  if (fields.service === 'smtp') return checkMailServer(fields, stored);
  const errors = {};
  const sender = emailSenderField.safeParse(fields.sender);
  if (!sender.success) errors.sender = true;
  let key;
  if (fields.serviceKey.trim() === '') {
    if (stored.key === null || fields.service !== stored.service) errors.serviceKey = 'needed';
  } else {
    const parsed = emailServiceKeyField.safeParse(fields.serviceKey);
    if (parsed.success) key = parsed.data;
    else errors.serviceKey = true;
  }
  if (Object.keys(errors).length > 0) return { errors };
  return { values: { service: fields.service, sender: sender.data, ...(key === undefined ? {} : { key }) } };
}

/** The port as typed, a whole number from 1 to 65535 with spaces around it allowed, or null. */
function portFrom(text) {
  const port = text.trim();
  return WHOLE.test(port) ? (smtpPortField.safeParse(Number(port)).data ?? null) : null;
}

/** Whether the saved password stays for the mail server as entered: only for the same host, port and user name (story 1.18, D-8). */
function keepsPassword(fields, stored) {
  const { service, smtp, password } = stored;
  if (service !== 'smtp' || fields.service !== 'smtp' || smtp === null || password === null) return false;
  return normaliseSmtpHost(fields.host) === smtp.host && portFrom(fields.port) === smtp.port && fields.user.trim() === smtp.user;
}

/**
 * A mail server's check (story 1.18; shared/email.ts' rules). A password error is `true` out of bounds,
 * `'needed'` where none is entered and the saved one does not stay, or `'isUser'` for the user name itself.
 */
function checkMailServer(fields, stored) {
  const errors = {};
  const host = smtpHostField.safeParse(fields.host);
  if (!host.success) errors.host = true;
  const port = portFrom(fields.port);
  if (port === null) errors.port = true;
  const user = smtpUserField.safeParse(fields.user);
  if (!user.success) errors.user = true;
  let password;
  if (fields.password.trim() === '') {
    if (!keepsPassword(fields, stored)) errors.password = 'needed';
  } else if (smtpPasswordIsUser(fields.password, fields.user)) {
    errors.password = 'isUser';
  } else {
    const parsed = smtpPasswordField.safeParse(fields.password);
    if (parsed.success) password = parsed.data;
    else errors.password = true;
  }
  const sender = emailSenderField.safeParse(fields.sender);
  if (!sender.success) errors.sender = true;
  if (Object.keys(errors).length > 0) return { errors };
  return {
    values: {
      service: 'smtp', host: host.data, port, encryption: fields.encryption, user: user.data, sender: sender.data, ...(password === undefined ? {} : { password }),
    },
  };
}

/** The error to show should the server refuse the secret of an Email save's `values`: a word about it, never the secret. */
function secretErrorOf({ service, key, password, user }) {
  if (service !== 'smtp') return key === undefined ? 'needed' : true;
  if (password === undefined) return 'needed';
  return smtpPasswordIsUser(password, user) ? 'isUser' : true;
}

/** Whether saving the Email group as shown would turn email off (D-34). From a service this version does not know it is off already (story 1.18, D-14). */
const turnsOff = (shown) => shown?.fields.service === 'off' && !['off', 'unknown'].includes(shown.stored.service);

/**
 * The question to ask before saving the Agent access group as shown (story 1.19, D-17), whose days are in bounds:
 * `{ off, lower, from, to }`, whether it turns agent access off, whether it lowers the longest lifetime, and the days as
 * saved and as entered; null when it does neither.
 */
function agentAccessQuestion({ stored, fields }) {
  const to = Number(fields.maxDays.trim());
  const question = { off: stored.enabled && !fields.enabled, lower: to < stored.maxDays, from: stored.maxDays, to };
  return question.off || question.lower ? question : null;
}

/** Whether two answers of `agentAccessQuestion` ask the same. */
const isSameQuestion = (one, other) => JSON.stringify(one) === JSON.stringify(other);

/** The days of a token's longest lifetime in words, "1 day" or "30 days". */
const lifetimeWords = (days) => settingValueWords('agent_access_max_days', days);

/** One change's sentence (wording.md), in the words of its values. */
function changeSentence(change) {
  switch (change.setting) {
    case 'email_service':
    case 'email_sender':
    case 'email_service_key':
    case 'email_smtp_server':
    case 'email_smtp_encryption':
    case 'email_smtp_user':
    case 'email_smtp_password':
      return emailChangeSentence(change, EMAIL_SERVICE_NAMES, settingValueWords);
    case 'installation_name':
      return `Installation name changed from ${change.from} to ${change.to}.`;
    case 'public_address':
      return `Public address changed from ${change.from} to ${change.to}.`;
    case 'session_idle_minutes':
      return `Session period changed from ${durationWords(change.from)} to ${durationWords(change.to)}.`;
    case 'invitation_days':
      return `Invitation life changed from ${invitationDaysWords(change.from)} to ${invitationDaysWords(change.to)}.`;
    case 'standard_users_create':
      return change.to ? 'Standard users may now create projects.' : 'Standard users may no longer create projects.';
    case 'require_two_step':
      return change.to ? TEXT.signIn.requireTwoStepOn : TEXT.signIn.requireTwoStepOff;
    case 'google_maps_key':
      return `Google Maps key ${change.change}.`;
    case 'agent_access':
    case 'agent_access_max_days':
      return agentAccessChangeSentence(change, settingValueWords);
    default:
      return '';
  }
}

/** A save's status (wording.md): "Saved. ‹one sentence per change›", then an Agent access save's counts, or "Nothing changed.". */
function savedText(result) {
  if (result.changes.length === 0) return TEXT.nothingChanged;
  return `Saved. ${[...result.changes.map(changeSentence), ...agentAccessCountSentences(result)].join(' ')}`;
}

/** Whether a stored address is `http:` on a host that is not a loopback one (D-4's note). */
function isPlainHttp(address) {
  try {
    const url = new URL(address);
    return url.protocol === 'http:' && !isLoopbackHost(url.hostname);
  } catch {
    return false;
  }
}

/**
 * `account` is `{ name, role, accountId }` as the session shows it; `refresh` a count the page raises
 * when a dialog over it closes as the same account; `standardOnly` the standard user's text and link.
 */
export function SettingsPage({ account, refresh = 0, standardOnly, onSessionLost, onAccountChanged }) {
  // { state: 'loading' } | { state: 'failed', message } | { state: 'adminOnly' } | { state: 'loaded' }
  const [load, setLoad] = useState({ state: 'loading' });
  // Each group of GROUPS as { version, stored, fields, errors, status, busy }; null until read.
  const [groups, setGroupsState] = useState(null);
  const groupsNow = useRef(null);
  // While the role is lost (SCRUM-274) nothing is sent, and no read that would be refused is started.
  const held = useRoleLost();
  const lostNow = useRef(held.lost);
  lostNow.current = held.lost;
  const setGroups = useCallback((next) => {
    groupsNow.current = typeof next === 'function' ? next(groupsNow.current) : next;
    setGroupsState(groupsNow.current);
  }, []);
  const patchGroup = useCallback((group, patch) => {
    setGroups((current) => (current ? { ...current, [group]: { ...current[group], ...(typeof patch === 'function' ? patch(current[group]) : patch) } } : current));
  }, [setGroups]);
  // The kind of host the installation runs on, of the newest read used; null until then, and when not known (story 1.18, D-15).
  const [hostKind, setHostKind] = useState(null);
  // The addresses to give to an agent, `{ apiAddress, mcpAddress }`, of the newest answer used (story 1.19, D-20); null until read, and
  // from a save here that changed the public address until an answer holds the new ones.
  const [addresses, setAddresses] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [turningOff, setTurningOff] = useState(false);
  // The question open before an Agent access save (`agentAccessQuestion`), or null.
  const [asking, setAsking] = useState(null);
  const generation = useRef(0);
  const live = useRef(true);
  const busy = useRef({ installation: false, signIn: false, email: false, maps: false, agentAccess: false });
  // The Email group's test message on its way (story 1.17): Save is held meanwhile, and a second test.
  const testing = useRef(false);
  // Each group's count of saves answered `saved`: a read that started before one, and answers no newer
  // version than that save's, never replaces the values, version and line that save answered.
  const savedCount = useRef({ installation: 0, signIn: 0, email: 0, maps: 0, agentAccess: 0 });
  // How many saves here changed the public address, which the agent addresses are made from (story 1.19).
  const addressChanges = useRef(0);
  // The count of test messages whose answer says what became of the Email group: a read that started
  // before one holds the state from before that test, and never replaces the state shown since.
  const testedCount = useRef(0);
  // The count of every test answer, those too that say nothing of the group (the limit, no answer, a stale
  // version, a lost session): a read that started before one never removes the line it left.
  const testAnswerCount = useRef(0);
  const headingId = useId();
  const heading = useRef(null);
  const retryButton = useRef(null);
  const groupHeadings = { installation: useRef(null), signIn: useRef(null), email: useRef(null), maps: useRef(null), agentAccess: useRef(null) };
  const fieldRefs = {
    name: useRef(null), address: useRef(null), periodN: useRef(null), invitation: useRef(null), require: useRef(null), creation: useRef(null), key: useRef(null),
    service: useRef(null), sender: useRef(null), serviceKey: useRef(null),
    host: useRef(null), encryption: useRef(null), port: useRef(null), user: useRef(null), password: useRef(null),
    enabled: useRef(null), maxDays: useRef(null),
  };
  const removeButton = useRef(null);
  const emailSaveButton = useRef(null);
  const agentAccessSaveButton = useRef(null);
  // Where focus goes once the next view is drawn; setting it draws again, so it is never missed.
  const focusAfter = useRef(null);
  const [, setFocusRequest] = useState(0);
  const requestFocus = useCallback((target) => {
    focusAfter.current = target;
    setFocusRequest((count) => count + 1);
  }, []);
  const sessionLostNow = useRef(onSessionLost);
  sessionLostNow.current = onSessionLost;
  const accountChangedNow = useRef(onAccountChanged);
  accountChangedNow.current = onAccountChanged;
  const sessionLost = useCallback((message) => sessionLostNow.current?.(message) ?? Promise.resolve(null), []);

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  /**
   * Shows the agent addresses an answer holds (story 1.19). `changesAtStart` is `addressChanges` when its request was
   * sent: a public address changed since makes the answer's addresses the older ones, and they are left unused; the
   * save that changed it reads them itself (`readAddresses`).
   */
  const showAddresses = useCallback(({ apiAddress, mcpAddress }, changesAtStart) => {
    if (addressChanges.current === changesAtStart) setAddresses({ apiAddress, mcpAddress });
  }, []);

  /**
   * Reads the settings. With `merge`, a group holding anything entered, or being saved, keeps its
   * fields and version; the others take the read's. A group saved since the read started, and the Email
   * group tested since, keeps what that answered, merge or not, unless the read answers a newer version.
   * A test since whose answer said nothing of the group leaves the read's state the newest: the group
   * takes that state and keeps the rest, the test's line among it. Kept for what is entered, it keeps its
   * state too.
   * Answers the outcome, or null when a newer read replaced it.
   */
  const read = useCallback(async ({ merge = false } = {}) => {
    const mine = ++generation.current;
    const savedAtStart = { ...savedCount.current };
    const addressChangesAtStart = addressChanges.current;
    const testedAtStart = testedCount.current;
    const testAnswersAtStart = testAnswerCount.current;
    const outcome = await readSettings();
    if (!live.current || mine !== generation.current) return null;
    if (outcome.kind === 'settings') {
      const { settings } = outcome;
      setGroups((current) => {
        const next = {};
        for (const group of GROUPS) {
          const shown = current?.[group];
          const answered = savedCount.current[group] !== savedAtStart[group] || (group === 'email' && testedCount.current !== testedAtStart);
          const answeredSince = answered && shown?.version >= settings[group].version;
          if (shown && (answeredSince || (merge && (shown.busy || shown.testing || isEntered(group, shown))))) {
            next[group] = shown;
          } else if (group === 'email' && testAnswerCount.current !== testAnswersAtStart && shown?.version >= settings.email.version) {
            // A version older than the one shown (a Reload answered since) has an older state too.
            next.email = shown.version === settings.email.version ? { ...shown, state: storedOf('email', settings.email) } : shown;
          } else {
            // A save's line kept through an ended session (`kept`, below) stays over the values read
            // after the sign-in, once: a later read replaces it as it replaces any other line.
            const fresh = groupFrom(group, settings[group]);
            next[group] = merge && shown?.status?.kept ? { ...fresh, status: { message: shown.status.message } } : fresh;
          }
        }
        return next;
      });
      setHostKind(settings.host);
      showAddresses(settings.agentAccess, addressChangesAtStart);
      setLoad({ state: 'loaded' });
      return outcome;
    }
    if (outcome.kind === 'adminOnly') {
      // The standard user's text in place of the section, and the session read (story 1.10's D-18).
      // With something entered in a group, the section stays as it is and the session read brings
      // the notice (SCRUM-274).
      if (!holdsEntries(groupsNow.current)) setLoad({ state: 'adminOnly' });
      accountChangedNow.current?.();
      return outcome;
    }
    if (outcome.kind === 'accountChanged') accountChangedNow.current?.();
    let message = TEXT.loadFailed;
    if (outcome.kind === 'signedOut') {
      // Story 1.6's E1: the session is read; signed out moves the page to the session-ended dialog,
      // which raises `refresh` after a same-account sign-in.
      const lost = await sessionLost(outcome.message);
      if (!live.current || mine !== generation.current) return null;
      if (lost) message = lost;
    }
    // A read over groups already shown (after a dialog closed) leaves them as they are.
    // The standard user's text, from a refusal answered just before this read, gives way to the failure.
    if (merge && groupsNow.current) {
      setLoad((shown) => (shown.state === 'adminOnly' ? { state: 'failed', message } : shown));
      return outcome;
    }
    setLoad({ state: 'failed', message });
    return outcome;
  }, [sessionLost, setGroups, showAddresses]);

  // The first read, as the section mounts.
  useEffect(() => {
    read();
  }, [read]);

  // A dialog over the page closed as the same account, or the role was given back: the settings are
  // read again, entered values kept. In place of the standard user's text they are read afresh.
  const shownRefresh = useRef(refresh);
  const refreshNow = useRef(refresh);
  refreshNow.current = refresh;
  useEffect(() => {
    if (shownRefresh.current === refresh) return;
    shownRefresh.current = refresh;
    // The focused Try again goes with what answers: as a press of it (SCRUM-308).
    if (retryButton.current && document.activeElement === retryButton.current) retry();
    else read({ merge: load.state !== 'adminOnly' });
  }, [refresh, load.state, read]);

  // Focus after a reply: a layout effect, as the element appears, never behind an open dialog.
  useLayoutEffect(() => {
    const target = focusAfter.current;
    if (!target) return;
    if (document.querySelector('[aria-modal="true"]')) {
      focusAfter.current = null;
      return;
    }
    let element = null;
    if (target.field) element = fieldRefs[target.field].current;
    else if (target.group) element = groupHeadings[target.group].current;
    else if (target.remove) element = removeButton.current ?? groupHeadings.maps.current;
    else if (target.emailSave) element = emailSaveButton.current;
    else if (target.agentAccessSave) element = agentAccessSaveButton.current;
    else if (target.retry) element = retryButton.current ?? heading.current;
    else if (target.heading) element = heading.current;
    // Cleared whether or not the element exists, so a request never fires on a later, unrelated render.
    focusAfter.current = null;
    element?.focus();
  });

  async function retry() {
    if (held.lost) return;
    // The pressed button goes: the heading holds focus while the settings are read (SCRUM-308).
    const holder = heading.current;
    holder?.focus();
    setLoad({ state: 'loading' });
    const outcome = await read();
    // Focus moved elsewhere meanwhile is left.
    if (!live.current || !focusStayed(holder)) return;
    if (!outcome || outcome.kind === 'settings' || outcome.kind === 'adminOnly') requestFocus({ heading: true });
    else requestFocus({ retry: true });
  }

  function edit(group, field, value) {
    if (held.lost) return;
    patchGroup(group, (shown) => {
      const errors = { ...shown.errors };
      // The unit belongs to the period: changing it clears the period's bounds sentence.
      delete errors[field === 'periodUnit' ? 'periodN' : field];
      const fields = { ...shown.fields, [field]: value };
      // A key or password typed for one service is never another's (D-13): it goes with its service, and so
      // does what was entered for a mail server, so that nothing hidden stays entered (story 1.18).
      if (group === 'email' && field === 'service' && value !== shown.fields.service) {
        const stored = fieldsFrom(group, shown.stored);
        for (const gone of [...SMTP_FIELDS, 'serviceKey']) {
          fields[gone] = stored[gone];
          delete errors[gone];
        }
        if (!emailFieldsOf(value).includes('sender')) delete errors.sender;
      }
      // The other form's usual port, or none, becomes this one's (story 1.18, D-4).
      if (group === 'email' && field === 'encryption' && ['', USUAL_PORTS[shown.fields.encryption]].includes(fields.port.trim())) {
        fields.port = USUAL_PORTS[value];
        delete errors.port;
      }
      // Whether a password is needed, or is the user name, is about these fields too; not about the encryption,
      // but for the port it may have changed.
      const asksAgain = ['host', 'port', 'user'].includes(field) || (field === 'encryption' && fields.port !== shown.fields.port);
      if (group === 'email' && asksAgain && typeof errors.password === 'string') delete errors.password;
      return { fields, errors };
    });
  }

  /**
   * Shows a save's outcome on `group`. `sent` is the fields as they were when it was sent; `secretError` the
   * error to show for a refused key or password of the Email group (`secretErrorOf`).
   */
  async function settle(group, result, sent, { secretError = true } = {}) {
    let lost = null;
    if (result.kind === 'signedOut') lost = await sessionLost(result.message);
    if (result.kind === 'adminOnly' || result.kind === 'accountChanged') accountChangedNow.current?.();
    if (!live.current) return;
    // A changed name: the session is read again, so this page's sign-in page and session-ended dialog
    // show the new name (criterion 3; limit 3 is for other pages left open).
    if (result.kind === 'saved' && result.changes.some((change) => change.setting === 'installation_name')) accountChangedNow.current?.();
    switch (result.kind) {
      case 'saved':
        savedCount.current[group] += 1;
        patchGroup(group, (shown) => {
          const stored = storedOf(group, result.group);
          // Fields edited while the save was on its way keep the edit; the others show the values as stored.
          const untouched = Object.keys(sent).every((key) => shown.fields[key] === sent[key]);
          return {
            version: result.group.version, stored, state: stored,
            fields: untouched ? fieldsFrom(group, stored) : shown.fields,
            status: { message: savedText(result) },
          };
        });
        if (result.changes.some((change) => change.setting === 'public_address')) {
          addressChanges.current += 1;
          setAddresses(null);
          await readAddresses();
        }
        return;
      case 'stale':
        patchGroup(group, { status: { message: TEXT.stale, reload: true } });
        return;
      case 'noAnswer':
        patchGroup(group, { status: { message: TEXT.noAnswer, reload: true } });
        return;
      case 'invalid': {
        const field = PAGE_FIELD[result.field];
        // A field of a service not chosen has no line to show it under.
        const shownNow = group !== 'email' || emailFieldsOf(groupsNow.current.email.fields.service).includes(field);
        if (BOUNDS[field] && shownNow) {
          const error = SECRET_ERRORS[field] ? secretError : true;
          patchGroup(group, (shown) => ({ errors: { ...shown.errors, [field]: error }, status: null }));
          requestFocus({ field });
        } else {
          patchGroup(group, { status: { message: notSaved(REFUSALS.invalid_input.message) } });
        }
        return;
      }
      case 'signedOut':
        // The session-ended dialog took the refusal: "Not saved: " and the refusal's own message, kept
        // by the read after the same account signs back in (Kevin, 2026-12-11; Settings only).
        patchGroup(group, { status: lost ? { message: lost } : { message: notSaved(result.message), kept: true } });
        return;
      default:
        patchGroup(group, { status: { message: result.message } });
    }
  }

  /**
   * Reads the settings again for the agent addresses alone (story 1.19), after an Installation save that changed the
   * public address they are made from: the Agent access group's entries, version and line stay. The older addresses are
   * gone already; should this read fail, none is shown until the next answer that holds them.
   */
  async function readAddresses() {
    if (lostNow.current) return;
    const changesAtStart = addressChanges.current;
    const outcome = await readSettings();
    if (live.current && outcome.kind === 'settings') showAddresses(outcome.settings.agentAccess, changesAtStart);
  }

  /**
   * Sends `group`'s save, once, after the page's own check (D-13); one that turns email off only once `confirmed`
   * (D-34), and so an Agent access save that asks first (story 1.19, D-17), whose check comes before its question.
   */
  async function save(group, { confirmed = false } = {}) {
    const shown = groupsNow.current?.[group];
    // The Email group's Save is held while its test message is on its way.
    // It is held too until a choice replaces a service this version does not know (story 1.18, D-14).
    if (held.lost || !shown || busy.current[group] || (group === 'email' && (testing.current || shown.fields.service === 'unknown'))) return;
    if (group === 'email' && !confirmed && turnsOff(shown)) {
      setTurningOff(true);
      return;
    }
    // `checked` holds a typed key or password: it is dropped as soon as the request has taken it, and nothing that
    // runs after the request (no closure either) refers to it.
    let checked = check(group, shown.fields, shown.stored);
    if (checked.errors) {
      const { errors } = checked;
      patchGroup(group, { errors, status: null });
      requestFocus({ field: FIELD_ORDER[group].find((field) => errors[field]) });
      return;
    }
    const question = group === 'agentAccess' && !confirmed ? agentAccessQuestion(shown) : null;
    if (question) {
      setAsking(question);
      return;
    }
    const secretError = group === 'email' ? secretErrorOf(checked.values) : true;
    busy.current[group] = true;
    // A secret's field (the map key, the email service's key or the mail server's password) is emptied as the
    // save is sent, whatever its answer (D-14; story 1.17): the secret then lives only in the request being sent.
    let sent = shown.fields;
    if (group === 'maps') sent = { key: '' };
    if (group === 'email') sent = { ...shown.fields, serviceKey: '', password: '' };
    patchGroup(group, { busy: true, errors: {}, status: null, ...(group === 'maps' || group === 'email' ? { fields: sent } : {}) });
    const addressChangesAtStart = addressChanges.current;
    let result;
    try {
      const request = sendSettingsSave(group, { accountId: account.accountId, version: shown.version, ...checked.values });
      checked = null;
      result = await request;
    } finally {
      checked = null;
      busy.current[group] = false;
      if (live.current) patchGroup(group, { busy: false });
    }
    if (group === 'agentAccess' && result.kind === 'saved' && live.current) showAddresses(result.group, addressChangesAtStart);
    await settle(group, result, sent, { secretError });
  }

  /** Closes the question before an Agent access save, with focus back on Save; `confirmed` also sends the save, if it would ask the same. */
  function closeAsking(confirmed) {
    const asked = asking;
    setAsking(null);
    requestFocus({ agentAccessSave: true });
    const shown = groupsNow.current?.agentAccess;
    if (confirmed && shown && isSameQuestion(agentAccessQuestion(shown), asked)) save('agentAccess', { confirmed: true });
  }

  /** Closes the question before turning email off, with focus back on Save; `confirmed` also sends the save. */
  function closeTurnOff(confirmed) {
    setTurningOff(false);
    requestFocus({ emailSave: true });
    if (confirmed && turnsOff(groupsNow.current?.email)) save('email', { confirmed: true });
  }

  /** The Email group's state lines from `reply` (the group as the server answered it); the fields, values and version stay. */
  function showEmailState(reply) {
    patchGroup('email', { state: storedOf('email', reply) });
  }

  /**
   * Reads the settings again for the Email group's state alone, after a test whose reply holds no group.
   * A read that answers an older version than the group shown by then (a save or Reload answered first), or
   * that started before a later test was answered, is left unused.
   */
  async function readEmailState() {
    if (lostNow.current) return;
    const testedAtStart = testedCount.current;
    const outcome = await readSettings();
    if (!live.current || outcome.kind !== 'settings' || testedCount.current !== testedAtStart) return;
    const shownVersion = groupsNow.current?.email?.version ?? 0;
    if (outcome.settings.email.version < shownVersion) return;
    setHostKind(outcome.settings.host);
    showEmailState(outcome.settings.email);
  }

  /**
   * Sends the test message (story 1.17), once, for the group as saved: only while it is saved as on, with
   * nothing entered, and no save or test on its way. The line is the outcome's; the state is the reply's.
   */
  async function sendTest() {
    const shown = groupsNow.current?.email;
    if (held.lost || !shown || busy.current.email || testing.current || ['off', 'unknown'].includes(shown.stored.service) || isEntered('email', shown)) return;
    const { service } = shown.stored;
    testing.current = true;
    patchGroup('email', { testing: true, status: null });
    let result;
    try {
      result = await sendEmailTest({ accountId: account.accountId, version: shown.version }, { service });
    } finally {
      testing.current = false;
      if (live.current) patchGroup('email', { testing: false });
    }
    // Every answer leaves a line, which a read still on its way must not remove.
    testAnswerCount.current += 1;
    // Only an answer that brings the group's state, here or in the read that follows it: after any other, the
    // state of a read still on its way is no older than what is shown (but for a Reload since), and is taken. Should the read that
    // follows fail, the state shown stays until the next read; the line still says what became of this test.
    if (result.kind === 'tested' || result.kind === 'keyRefused') testedCount.current += 1;
    let lost = null;
    if (result.kind === 'signedOut') lost = await sessionLost(result.message);
    if (result.kind === 'adminOnly' || result.kind === 'accountChanged') accountChangedNow.current?.();
    if (!live.current) return;
    switch (result.kind) {
      case 'tested':
        patchGroup('email', { status: { message: emailTestLine(result, { service, hostKind }) } });
        // After a stop the reply holds the outcome alone: the group is read again (build 2's note).
        if (result.email) showEmailState(result.email);
        else await readEmailState();
        return;
      case 'keyRefused':
        // The refusal recorded the last failure, and its reply holds no group: read it again.
        patchGroup('email', { status: { message: result.message } });
        await readEmailState();
        return;
      case 'stale':
        patchGroup('email', { status: { message: TEXT.email.testStale, reload: true } });
        return;
      case 'noAnswer':
        patchGroup('email', { status: { message: TEXT.email.testNoAnswer } });
        return;
      case 'signedOut':
        patchGroup('email', { status: lost ? { message: lost } : { message: notSent(result.message), kept: true } });
        return;
      default:
        patchGroup('email', { status: { message: result.message } });
    }
  }

  /** Removes the saved key, after the dialog's confirmation (D-9). */
  async function removeKey() {
    if (held.lost) return;
    setRemoving(false);
    const shown = groupsNow.current?.maps;
    if (!shown || busy.current.maps) return;
    busy.current.maps = true;
    // The key field as it is when the removal is sent: a key entered while it is on its way stays.
    const sent = { key: shown.fields.key };
    patchGroup('maps', { busy: true, errors: {}, status: null });
    let result;
    try {
      result = await sendSettingsSave('maps', { accountId: account.accountId, version: shown.version, googleMapsKey: null });
    } finally {
      busy.current.maps = false;
      if (live.current) patchGroup('maps', { busy: false });
    }
    await settle('maps', result, sent);
    if (live.current && result.kind !== 'invalid') requestFocus({ remove: true });
  }

  function closeRemove() {
    setRemoving(false);
    requestFocus({ remove: true });
  }

  /** Reads the settings again for `group` alone (D-12): its fields and version are replaced; the others keep theirs. */
  async function reload(group) {
    if (held.lost || busy.current[group] || (group === 'email' && testing.current)) return;
    busy.current[group] = true;
    patchGroup(group, { busy: true });
    const savedAtStart = savedCount.current[group];
    const addressChangesAtStart = addressChanges.current;
    const startedRefresh = refreshNow.current;
    let outcome;
    try {
      outcome = await readSettings();
    } finally {
      busy.current[group] = false;
      if (live.current) patchGroup(group, { busy: false });
    }
    if (!live.current) return;
    if (outcome.kind === 'settings') {
      // A save answered while the read was on its way keeps its values, version and line, unless the read
      // answers a newer version. A defence only: while the read is on its way the group is busy, so
      // neither save nor removeKey sends, and the count cannot change unless that rule does.
      const savedSince = savedCount.current[group] !== savedAtStart && groupsNow.current?.[group]?.version >= outcome.settings[group].version;
      if (!savedSince) patchGroup(group, groupFrom(group, outcome.settings[group]));
      setHostKind(outcome.settings.host);
      showAddresses(outcome.settings.agentAccess, addressChangesAtStart);
      requestFocus({ group });
      return;
    }
    if (outcome.kind === 'adminOnly') {
      // A refusal from before a read made again since (the role given back) is not the last word.
      if (startedRefresh === refreshNow.current && !holdsEntries(groupsNow.current)) setLoad({ state: 'adminOnly' });
      accountChangedNow.current?.();
      return;
    }
    if (outcome.kind === 'accountChanged') accountChangedNow.current?.();
    let message = TEXT.loadFailed;
    if (outcome.kind === 'signedOut') {
      const lost = await sessionLost(outcome.message);
      if (!live.current) return;
      if (lost) message = lost;
    }
    patchGroup(group, { status: { message, reload: true } });
  }

  let body = null;
  if (load.state === 'adminOnly') {
    body = <div role="status">{standardOnly}</div>;
  } else if (load.state === 'loading') {
    body = <p className="settings-quiet">{TEXT.loading}</p>;
  } else if (load.state === 'failed') {
    body = (
      <div className="users-failure" role="alert">
        <p>{load.message}</p>
        <button ref={retryButton} type="button" className="ui-button ui-button-secondary users-button secondary" {...held.button()} onClick={retry}>{TEXT.tryAgain}</button>
      </div>
    );
  } else if (groups) {
    body = (
      <>
        <InstallationGroup
          shown={groups.installation} headingRef={groupHeadings.installation} fieldRefs={fieldRefs}
          onEdit={(field, value) => edit('installation', field, value)} onSave={() => save('installation')} onReload={() => reload('installation')}
        />
        <SignInGroup
          shown={groups.signIn} headingRef={groupHeadings.signIn} fieldRefs={fieldRefs}
          onEdit={(field, value) => edit('signIn', field, value)} onSave={() => save('signIn')} onReload={() => reload('signIn')}
        />
        <EmailGroup
          shown={groups.email} headingRef={groupHeadings.email} fieldRefs={fieldRefs}
          onEdit={(field, value) => edit('email', field, value)} onSave={() => save('email')} onReload={() => reload('email')} onTest={sendTest} saveRef={emailSaveButton} hostKind={hostKind}
        />
        <MapsGroup
          shown={groups.maps} headingRef={groupHeadings.maps} fieldRefs={fieldRefs} removeRef={removeButton}
          onEdit={(field, value) => edit('maps', field, value)} onSave={() => save('maps')} onReload={() => reload('maps')}
          onRemove={() => { if (!held.lost && !busy.current.maps) setRemoving(true); }}
        />
        <AgentAccessGroup
          shown={groups.agentAccess} addresses={addresses} headingRef={groupHeadings.agentAccess} fieldRefs={fieldRefs} saveRef={agentAccessSaveButton}
          onEdit={(field, value) => edit('agentAccess', field, value)} onSave={() => save('agentAccess')} onReload={() => reload('agentAccess')}
        />
      </>
    );
  }

  return (
    <section className="administration-section settings" aria-labelledby={headingId}>
      <h2 id={headingId} ref={heading} tabIndex={-1} className="ui-focus-target">{TEXT.heading}</h2>
      {load.state !== 'adminOnly' && <p className="settings-lead">{TEXT.lead}</p>}
      {body}
      {removing && (
        <ConfirmDialog
          heading={TEXT.maps.removeHeading} text={TEXT.maps.removeText} confirmLabel={TEXT.maps.removeConfirm} keepLabel={TEXT.maps.removeKeep}
          onConfirm={removeKey} onKeep={closeRemove}
        />
      )}
      {turningOff && (
        <ConfirmDialog
          heading={TEXT.email.offHeading} text={groups?.email.stored.service === 'smtp' ? TEXT.email.smtp.offText : TEXT.email.offText} confirmLabel={TEXT.email.offConfirm} keepLabel={TEXT.email.offKeep}
          onConfirm={() => closeTurnOff(true)} onKeep={() => closeTurnOff(false)}
        />
      )}
      {asking && (
        <ConfirmDialog
          heading={asking.off ? TEXT.agentAccess.offHeading : TEXT.agentAccess.lowerHeading(lifetimeWords(asking.to))}
          text={asking.off ? TEXT.agentAccess.offText : TEXT.agentAccess.lowerText} secondText={asking.off && asking.lower ? TEXT.agentAccess.lowerText : null}
          confirmLabel={asking.off ? TEXT.agentAccess.offConfirm : TEXT.agentAccess.lowerConfirm}
          keepLabel={asking.off ? TEXT.agentAccess.offKeep : TEXT.agentAccess.lowerKeep(lifetimeWords(asking.from))}
          onConfirm={() => closeAsking(true)} onKeep={() => closeAsking(false)}
        />
      )}
    </section>
  );
}

/** A field's line under it: its bounds sentence while it is out of bounds, or, for a secret of the Email group, what else is wrong with it. */
function FieldError({ id, field, shown }) {
  if (!shown.errors[field]) return null;
  return <p id={id} className="ui-field-error settings-error">{SECRET_ERRORS[field]?.[shown.errors[field]] ?? (field === 'name' ? nameMessage(shown.fields.name, BOUNDS.name) : BOUNDS[field])}</p>;
}

/** The ids a field is described by: its hint, its note or notice, and its bounds sentence when shown. */
const describedBy = (...ids) => ids.filter(Boolean).join(' ') || undefined;

/**
 * A group's Save, status line and Reload. `held` holds Save beside its own busy state (the Email group's test, or
 * no service chosen yet), and `heldBy` is the id of the line that says why, when one does.
 */
function GroupFooter({ shown, saveLabel, onReload, extra = null, held = false, heldBy, saveRef = null }) {
  const role = useRoleLost();
  return (
    <>
      <div className="settings-actions">
        <button ref={saveRef} type="submit" className="ui-button ui-button-primary ui-button-busy-dim users-button" {...role.button({ held: shown.busy || held, describedBy: heldBy })}>{shown.busy ? TEXT.saving : saveLabel}</button>
        {extra}
      </div>
      <div className="settings-status-area">
        <div className="settings-status" role="status">{shown.status && <p className="ui-notice">{shown.status.message}</p>}</div>
        {shown.status?.reload && (
          <button type="button" className="ui-button ui-button-secondary ui-button-busy-dim users-button secondary" onClick={onReload} {...role.button({ held: shown.busy })}>{TEXT.reload}</button>
        )}
      </div>
    </>
  );
}

function submitted(onSave) {
  return (event) => {
    event.preventDefault();
    onSave();
  };
}

function InstallationGroup({ shown, headingRef, fieldRefs, onEdit, onSave, onReload }) {
  const held = useRoleLost();
  const ids = { heading: useId(), name: useId(), nameHint: useId(), nameError: useId(), address: useId(), addressHint: useId(), addressNote: useId(), addressError: useId() };
  const note = isPlainHttp(shown.stored.publicAddress);
  const T = TEXT.installation;
  return (
    <form className="settings-group" aria-labelledby={ids.heading} noValidate onSubmit={submitted(onSave)}>
      <h3 id={ids.heading} ref={headingRef} tabIndex={-1} className="ui-focus-target">{TEXT.groups.installation}</h3>
      <div className="ui-field settings-field">
        <label htmlFor={ids.name}>{T.nameLabel}</label>
        <p id={ids.nameHint} className="ui-field-hint settings-hint">{T.nameHint}</p>
        <input
          ref={fieldRefs.name} id={ids.name} className="ui-field-control" type="text" value={shown.fields.name} autoComplete="off"
          aria-invalid={shown.errors.name || undefined} {...held.field(describedBy(ids.nameHint, shown.errors.name && ids.nameError))}
          onChange={(event) => onEdit('name', event.target.value)}
        />
        <FieldError id={ids.nameError} field="name" shown={shown}/>
      </div>
      <div className="ui-field settings-field">
        <label htmlFor={ids.address}>{T.addressLabel}</label>
        <p id={ids.addressHint} className="ui-field-hint settings-hint">{T.addressHint}</p>
        <input
          ref={fieldRefs.address} id={ids.address} className="ui-field-control" type="url" inputMode="url" value={shown.fields.address} autoComplete="off" spellCheck={false}
          aria-invalid={shown.errors.address || undefined}
          {...held.field(describedBy(ids.addressHint, note && ids.addressNote, shown.errors.address && ids.addressError))}
          onChange={(event) => onEdit('address', event.target.value)}
        />
        {note && <p id={ids.addressNote} className="settings-note">{T.addressHttpNote}</p>}
        <FieldError id={ids.addressError} field="address" shown={shown}/>
      </div>
      <GroupFooter shown={shown} saveLabel={TEXT.save} onReload={onReload}/>
    </form>
  );
}

function SignInGroup({ shown, headingRef, fieldRefs, onEdit, onSave, onReload }) {
  const held = useRoleLost();
  const ids = {
    heading: useId(), period: useId(), periodLabel: useId(), periodUnitName: useId(), periodHint: useId(), periodError: useId(),
    invitation: useId(), invitationHint: useId(), invitationUnit: useId(), invitationError: useId(), require: useId(), requireHint: useId(), creation: useId(), creationHint: useId(),
  };
  const T = TEXT.signIn;
  return (
    <form className="settings-group" aria-labelledby={ids.heading} noValidate onSubmit={submitted(onSave)}>
      <h3 id={ids.heading} ref={headingRef} tabIndex={-1} className="ui-focus-target">{TEXT.groups.signIn}</h3>
      <div className="ui-field settings-field">
        <label id={ids.periodLabel} htmlFor={ids.period}>{T.periodLabel}</label>
        <p id={ids.periodHint} className="ui-field-hint settings-hint">{T.periodHint}</p>
        <div className="settings-inline">
          <input
            ref={fieldRefs.periodN} id={ids.period} type="text" inputMode="numeric" className="ui-field-control settings-number" value={shown.fields.periodN} autoComplete="off"
            aria-invalid={shown.errors.periodN || undefined} {...held.field(describedBy(ids.periodHint, shown.errors.periodN && ids.periodError))}
            onChange={(event) => onEdit('periodN', event.target.value)}
          />
          {/* The unit's own name, read after the period's label (finding B10; Kevin, 2026-12-11). */}
          <span id={ids.periodUnitName} className="settings-hidden">{T.periodUnitName}</span>
          <select
            className="ui-field-control" aria-labelledby={`${ids.periodLabel} ${ids.periodUnitName}`} value={shown.fields.periodUnit}
            {...held.choice(describedBy(ids.periodHint, shown.errors.periodN && ids.periodError))}
            onChange={(event) => onEdit('periodUnit', event.target.value)}
          >
            {DURATION_UNITS.map((unit) => <option key={unit} value={unit}>{T.units[unit]}</option>)}
          </select>
        </div>
        <FieldError id={ids.periodError} field="periodN" shown={shown}/>
      </div>
      <div className="ui-field settings-field">
        <label htmlFor={ids.invitation}>{T.invitationLabel}</label>
        <p id={ids.invitationHint} className="ui-field-hint settings-hint">{T.invitationHint}</p>
        <div className="settings-inline">
          <input
            ref={fieldRefs.invitation} id={ids.invitation} type="text" inputMode="numeric" className="ui-field-control settings-number" value={shown.fields.invitation} autoComplete="off"
            aria-invalid={shown.errors.invitation || undefined}
            {...held.field(describedBy(ids.invitationUnit, ids.invitationHint, shown.errors.invitation && ids.invitationError))}
            onChange={(event) => onEdit('invitation', event.target.value)}
          />
          <span id={ids.invitationUnit} className="settings-unit">{T.invitationUnit}</span>
        </div>
        <FieldError id={ids.invitationError} field="invitation" shown={shown}/>
      </div>
      <div className="ui-field settings-field settings-check">
        <div className="settings-inline">
          <input
            ref={fieldRefs.require} id={ids.require} className="ui-choice ui-focus-ring" type="checkbox" checked={shown.fields.require} {...held.choice(ids.requireHint)}
            onChange={(event) => onEdit('require', event.target.checked)}
          />
          <label htmlFor={ids.require}>{T.requireTwoStepLabel}</label>
        </div>
        <p id={ids.requireHint} className="ui-field-hint settings-hint">{T.requireTwoStepHint}</p>
      </div>
      <div className="ui-field settings-field settings-check">
        <div className="settings-inline">
          <input
            ref={fieldRefs.creation} id={ids.creation} className="ui-choice ui-focus-ring" type="checkbox" checked={shown.fields.creation} {...held.choice(ids.creationHint)}
            onChange={(event) => onEdit('creation', event.target.checked)}
          />
          <label htmlFor={ids.creation}>{T.creationLabel}</label>
        </div>
        <p id={ids.creationHint} className="ui-field-hint settings-hint">{T.creationHint}</p>
      </div>
      <GroupFooter shown={shown} saveLabel={TEXT.save} onReload={onReload}/>
    </form>
  );
}

/**
 * The Email group (story 1.17, spec 7; story 1.18, spec 6; UX S-33). Its state lines and its notice reuse the
 * Maps group's classes, the notice its markup without the bold lead (D-17). `hostKind` is the kind of host the
 * installation runs on, or null.
 */
function EmailGroup({ shown, headingRef, fieldRefs, onEdit, onSave, onReload, onTest, saveRef, hostKind }) {
  const ids = { heading: useId(), lead: useId(), state: useId(), service: useId(), held: useId() };
  const T = TEXT.email;
  const held = useRoleLost();
  const { stored, state, fields } = shown;
  const failure = emailFailureLine(state.lastFailure, linkExpiryText, state.service);
  // A stored service this version does not know: no choice is selected until one is made (story 1.18, D-14).
  const unchosen = fields.service === 'unknown';
  // The test, only while the group is saved as on; held with unsaved changes (its reason beside it), while
  // the group's save is on its way, and while a test is.
  const offered = stored.service !== 'off' && stored.service !== 'unknown';
  const entered = isEntered('email', shown);
  const test = offered ? (
    <>
      <button
        type="button" className="ui-button ui-button-secondary ui-button-busy-dim users-button secondary" onClick={onTest}
        {...held.button({ held: entered || shown.busy || shown.testing, describedBy: entered ? ids.held : undefined })}
      >
        {shown.testing ? T.testing : T.test}
      </button>
      {entered && <p id={ids.held} className="ui-field-hint settings-hint">{T.testHeld}</p>}
    </>
  ) : null;
  const parts = { shown, fieldRefs, onEdit };
  return (
    <form className="settings-group" aria-labelledby={ids.heading} aria-describedby={ids.lead} noValidate onSubmit={submitted(onSave)}>
      <h3 id={ids.heading} ref={headingRef} tabIndex={-1} className="ui-focus-target">{TEXT.groups.email}</h3>
      <p id={ids.lead} className="settings-group-lead">{T.lead}</p>
      <p id={ids.state} className="settings-key-state">{emailStateLine(state, linkExpiryText)}</p>
      {failure && <p className="settings-key-state">{failure}</p>}
      <div className="ui-field settings-field">
        <label htmlFor={ids.service}>{T.serviceLabel}</label>
        <select
          ref={fieldRefs.service} id={ids.service} className="ui-field-control" value={fields.service} {...held.choice(unchosen ? ids.state : undefined)}
          onChange={(event) => onEdit('service', event.target.value)}
        >
          {unchosen && <option value="unknown" disabled/>}
          {EMAIL_SERVICE_CHOICES.map((choice) => <option key={choice} value={choice}>{EMAIL_SERVICE_NAMES[choice]}</option>)}
        </select>
      </div>
      {fields.service === 'smtp' && <MailServerFields {...parts} hostKind={hostKind}/>}
      {HTTP_EMAIL_SERVICES.includes(fields.service) && <HttpServiceFields {...parts}/>}
      <GroupFooter shown={shown} saveLabel={TEXT.save} onReload={onReload} extra={test} held={shown.testing || unchosen} heldBy={unchosen ? ids.state : undefined} saveRef={saveRef}/>
    </form>
  );
}

/** The address messages come from, with the hint for the chosen service. */
function SenderField({ shown, fieldRefs, onEdit, hint }) {
  const ids = { field: useId(), hint: useId(), error: useId() };
  const held = useRoleLost();
  return (
    <div className="ui-field settings-field">
      <label htmlFor={ids.field}>{TEXT.email.senderLabel}</label>
      <p id={ids.hint} className="ui-field-hint settings-hint">{hint}</p>
      <input
        ref={fieldRefs.sender} id={ids.field} className="ui-field-control" type="text" inputMode="email" value={shown.fields.sender}
        autoComplete="off" spellCheck={false} autoCapitalize="off" autoCorrect="off"
        aria-invalid={shown.errors.sender || undefined} {...held.field(describedBy(ids.hint, shown.errors.sender && ids.error))}
        onChange={(event) => onEdit('sender', event.target.value)}
      />
      <FieldError id={ids.error} field="sender" shown={shown}/>
    </div>
  );
}

/** A secret of the Email group (`field`), never shown once saved, with D-17's notice beside it; `keepHint` only while the saved one may be kept. */
function SecretField({ field, shown, fieldRefs, onEdit, label, hint, keepHint, notice }) {
  const ids = { field: useId(), hint: useId(), keepHint: useId(), notice: useId(), error: useId() };
  const held = useRoleLost();
  return (
    <div className="settings-key">
      <div className="ui-field settings-field">
        <label htmlFor={ids.field}>{label}</label>
        <p id={ids.hint} className="ui-field-hint settings-hint">{hint}</p>
        {keepHint && <p id={ids.keepHint} className="ui-field-hint settings-hint">{keepHint}</p>}
        <input
          ref={fieldRefs[field]} id={ids.field} className={MASKS_TEXT ? 'ui-field-control settings-secret' : 'ui-field-control'} type={SECRET_TYPE} autoComplete={SECRET_AUTOCOMPLETE}
          spellCheck={false} autoCapitalize="off" autoCorrect="off"
          value={shown.fields[field]} aria-invalid={Boolean(shown.errors[field]) || undefined}
          {...held.field(describedBy(ids.hint, keepHint && ids.keepHint, ids.notice, shown.errors[field] && ids.error))}
          onChange={(event) => onEdit(field, event.target.value)}
        />
        <FieldError id={ids.error} field={field} shown={shown}/>
      </div>
      {/* The Maps group's markup: an information icon, no bold lead. */}
      <p id={ids.notice} className="settings-notice">
        <Info size={20} weight="fill" aria-hidden="true"/>
        <span>{notice}</span>
      </p>
    </div>
  );
}

/** An HTTP service's fields: the sender, the saved key's state and the key. */
function HttpServiceFields({ shown, fieldRefs, onEdit }) {
  const T = TEXT.email;
  const { key: saved, service } = shown.stored;
  // The saved key stays only for its own service (D-13), so its state and the hint are for that one alone.
  const keeps = saved !== null && shown.fields.service === service;
  return (
    <>
      <SenderField shown={shown} fieldRefs={fieldRefs} onEdit={onEdit} hint={T.senderHint}/>
      {keeps && <p className="settings-key-state">{savedKeyText(saved.last4, saved.savedByName, linkExpiryText(saved.savedAt))}</p>}
      <SecretField field="serviceKey" shown={shown} fieldRefs={fieldRefs} onEdit={onEdit} label={T.keyLabel} hint={T.keyHint} keepHint={keeps && T.keyKeepHint} notice={T.notice}/>
    </>
  );
}

/** A mail server's fields (story 1.18; D-4, D-7, D-8, D-15), in the order of wording.md. */
function MailServerFields({ shown, fieldRefs, onEdit, hostKind }) {
  const ids = {
    host: useId(), hostHint: useId(), hostNotes: useId(), hostError: useId(), encryption: useId(), port: useId(), portError: useId(), user: useId(), userError: useId(),
  };
  const T = TEXT.email.smtp;
  const held = useRoleLost();
  const { stored, fields, errors } = shown;
  const saved = stored.service === 'smtp' ? stored.password : null;
  return (
    <>
      <div className="ui-field settings-field">
        <label htmlFor={ids.host}>{T.hostLabel}</label>
        <p id={ids.hostHint} className="ui-field-hint settings-hint">{T.hostHint}</p>
        <input
          ref={fieldRefs.host} id={ids.host} className="ui-field-control" type="text" inputMode="url" value={fields.host}
          autoComplete="off" spellCheck={false} autoCapitalize="off" autoCorrect="off"
          aria-invalid={errors.host || undefined} {...held.field(describedBy(ids.hostHint, ids.hostNotes, errors.host && ids.hostError))}
          onChange={(event) => onEdit('host', event.target.value)}
        />
        <FieldError id={ids.hostError} field="host" shown={shown}/>
        <div id={ids.hostNotes} className="settings-host-notes">
          {emailHostNotes(hostKind).map((note) => <p key={note} className="ui-field-hint settings-hint">{note}</p>)}
        </div>
      </div>
      <div className="ui-field settings-field">
        <label htmlFor={ids.encryption}>{T.encryptionLabel}</label>
        <select ref={fieldRefs.encryption} id={ids.encryption} className="ui-field-control" value={fields.encryption} {...held.choice()} onChange={(event) => onEdit('encryption', event.target.value)}>
          {SMTP_ENCRYPTIONS.map((form) => <option key={form} value={form}>{T.encryptionChoices[form]}</option>)}
        </select>
      </div>
      <div className="ui-field settings-field">
        <label htmlFor={ids.port}>{T.portLabel}</label>
        <input
          ref={fieldRefs.port} id={ids.port} type="text" inputMode="numeric" className="ui-field-control settings-number" value={fields.port} autoComplete="off"
          aria-invalid={errors.port || undefined} {...held.field(describedBy(errors.port && ids.portError))}
          onChange={(event) => onEdit('port', event.target.value)}
        />
        <FieldError id={ids.portError} field="port" shown={shown}/>
      </div>
      {/* It has no hint to give it its width, as the other text fields have. */}
      <div className="ui-field settings-field settings-field-wide">
        <label htmlFor={ids.user}>{T.userLabel}</label>
        <input
          ref={fieldRefs.user} id={ids.user} className="ui-field-control" type="text" value={fields.user}
          autoComplete="off" spellCheck={false} autoCapitalize="off" autoCorrect="off"
          aria-invalid={errors.user || undefined} {...held.field(describedBy(errors.user && ids.userError))}
          onChange={(event) => onEdit('user', event.target.value)}
        />
        <FieldError id={ids.userError} field="user" shown={shown}/>
      </div>
      {saved && <p className="settings-key-state">{savedPasswordText(saved.savedByName, linkExpiryText(saved.savedAt))}</p>}
      <SecretField
        field="password" shown={shown} fieldRefs={fieldRefs} onEdit={onEdit} label={T.passwordLabel} hint={T.passwordHint}
        keepHint={keepsPassword(fields, stored) && T.passwordKeepHint} notice={T.notice}
      />
      <SenderField shown={shown} fieldRefs={fieldRefs} onEdit={onEdit} hint={T.senderHint}/>
    </>
  );
}

function MapsGroup({ shown, headingRef, fieldRefs, removeRef, onEdit, onSave, onReload, onRemove }) {
  const ids = { heading: useId(), lead: useId(), state: useId(), key: useId(), keyHint: useId(), notice: useId(), keyError: useId() };
  const T = TEXT.maps;
  const held = useRoleLost();
  const saved = shown.stored.googleMapsKey;
  const remove = saved
    ? <button ref={removeRef} type="button" className="ui-button ui-button-secondary ui-button-busy-dim users-button secondary" onClick={onRemove} {...held.button({ held: shown.busy })}>{T.removeKey}</button>
    : null;
  return (
    <form className="settings-group" aria-labelledby={ids.heading} aria-describedby={ids.lead} noValidate onSubmit={submitted(onSave)}>
      <h3 id={ids.heading} ref={headingRef} tabIndex={-1} className="ui-focus-target">{TEXT.groups.maps}</h3>
      <p id={ids.lead} className="settings-group-lead">{T.lead}</p>
      <p id={ids.state} className="settings-key-state">
        {saved ? savedKeyText(saved.last4, saved.savedByName, linkExpiryText(saved.savedAt)) : T.none}
      </p>
      <div className="settings-key">
        <div className="ui-field settings-field">
          <label htmlFor={ids.key}>{T.keyLabel}</label>
          <p id={ids.keyHint} className="ui-field-hint settings-hint">{T.keyHint}</p>
          <input
            ref={fieldRefs.key} id={ids.key} className={MASKS_TEXT ? 'ui-field-control settings-secret' : 'ui-field-control'} type={SECRET_TYPE} autoComplete={SECRET_AUTOCOMPLETE}
            spellCheck={false} autoCapitalize="off" autoCorrect="off"
            value={shown.fields.key} aria-invalid={shown.errors.key || undefined}
            {...held.field(describedBy(ids.keyHint, ids.notice, shown.errors.key && ids.keyError))}
            onChange={(event) => onEdit('key', event.target.value)}
          />
          <FieldError id={ids.keyError} field="key" shown={shown}/>
        </div>
        {/* CA-37's notice beside the key: status language, an information icon and its label (D-18). */}
        <p id={ids.notice} className="settings-notice">
          <Info size={20} weight="fill" aria-hidden="true"/>
          <span><strong>{T.noticeLabel}</strong>: {T.noticeText}</span>
        </p>
      </div>
      <GroupFooter shown={shown} saveLabel={saved ? T.replaceKey : T.saveKey} onReload={onReload} extra={remove}/>
    </form>
  );
}

/**
 * An address to give to an agent (story 1.19, D-20): read only, selecting itself on focus, with its own Copy, named by
 * `label` too, and status. Drawn with its address as `key`: another address starts afresh, with no line.
 */
function AgentAddress({ label, address }) {
  const T = TEXT.agentAccess;
  const id = useId();
  const field = useRef(null);
  // What became of the last Copy: 'idle', 'copied' or 'failed'.
  const [state, setState] = useState('idle');
  const press = useRef(0);

  function copyFailed() {
    setState('failed');
    field.current?.focus();
    field.current?.select();
  }

  async function copyAddress() {
    const mine = ++press.current;
    // Cleared first, so the next line is announced afresh; with no clipboard API the failure is set in the same handler, so it renders once.
    setState('idle');
    const pending = copyText(address);
    if (pending === false) { copyFailed(); return; }
    const copied = await pending;
    // A result older than the last press, or one that comes after this address went, is dropped.
    if (!field.current || mine !== press.current) return;
    if (copied) setState('copied');
    else copyFailed();
  }

  return (
    <div className="settings-address">
      <Field
        id={id} label={label} className="settings-field" inputRef={field} type="text" readOnly value={address}
        spellCheck={false} autoComplete="off" onFocus={(event) => event.target.select()}
        // After a click WebKit would put the caret in as the mouse button is let go, which undoes that.
        onMouseUp={(event) => event.preventDefault()}
        // Nothing is entered here, so Enter does not submit the group's form.
        onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
      />
      <div className="settings-inline">
        <button type="button" className="ui-button ui-button-secondary users-button secondary" aria-label={`${T.copyAddress}: ${label}`} onClick={copyAddress}>{T.copyAddress}</button>
        <p role="status" className={state === 'failed' ? 'settings-copy-status failed' : 'settings-copy-status'}>
          {state === 'copied' ? T.copied : state === 'failed' ? T.copyFailed : ''}
        </p>
      </div>
    </div>
  );
}

/** The Agent access group (story 1.19, build 11; UX S-39). `addresses` are the newest answer's, `{ apiAddress, mcpAddress }`. */
function AgentAccessGroup({ shown, addresses, headingRef, fieldRefs, saveRef, onEdit, onSave, onReload }) {
  const ids = { heading: useId(), choice: useId(), enabledHint: useId(), maxDays: useId(), maxDaysHint: useId(), maxDaysError: useId() };
  const T = TEXT.agentAccess;
  const held = useRoleLost();
  return (
    <form className="settings-group" aria-labelledby={ids.heading} noValidate onSubmit={submitted(onSave)}>
      <h3 id={ids.heading} ref={headingRef} tabIndex={-1} className="ui-focus-target">{TEXT.groups.agentAccess}</h3>
      <fieldset className="settings-choices" aria-describedby={ids.enabledHint}>
        <legend>{T.enabledLabel}</legend>
        <div className="settings-inline">
          {[[true, T.on], [false, T.off]].map(([value, label]) => (
            <label key={label} className="settings-choice">
              <input
                ref={value ? fieldRefs.enabled : undefined} className="ui-choice ui-focus-ring" type="radio" name={ids.choice}
                checked={shown.fields.enabled === value} {...held.choice()} onChange={() => onEdit('enabled', value)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
        <p id={ids.enabledHint} className="ui-field-hint settings-hint">{T.enabledHint}</p>
      </fieldset>
      <div className="ui-field settings-field">
        <label htmlFor={ids.maxDays}>{T.maxDaysLabel}</label>
        <p id={ids.maxDaysHint} className="ui-field-hint settings-hint">{T.maxDaysHint}</p>
        {/* Marked required for assistive technology; the form's `noValidate` keeps the page's own check and message. */}
        <input
          ref={fieldRefs.maxDays} id={ids.maxDays} type="text" inputMode="numeric" className="ui-field-control settings-number" value={shown.fields.maxDays} autoComplete="off" required
          aria-invalid={shown.errors.maxDays || undefined} {...held.field(describedBy(ids.maxDaysHint, shown.errors.maxDays && ids.maxDaysError))}
          onChange={(event) => onEdit('maxDays', event.target.value)}
        />
        <FieldError id={ids.maxDaysError} field="maxDays" shown={shown}/>
      </div>
      {addresses && <AgentAddress key={addresses.apiAddress} label={T.apiAddress} address={addresses.apiAddress}/>}
      {addresses?.mcpAddress && <AgentAddress key={addresses.mcpAddress} label={T.mcpAddress} address={addresses.mcpAddress}/>}
      <GroupFooter shown={shown} saveLabel={TEXT.save} onReload={onReload} saveRef={saveRef}/>
    </form>
  );
}

/**
 * The question before the map key is removed (D-9), email is turned off (story 1.17, D-34), or agent access is turned
 * off or its longest lifetime lowered (story 1.19, D-17; `secondText` a second paragraph, for both at once): a native
 * modal dialog over the page, its heading naming it; the `keepLabel` button, or Escape, closes it and nothing is sent;
 * the other button sends the change. Focus goes to the `keepLabel` button as it opens.
 */
function ConfirmDialog({ heading, text, secondText = null, confirmLabel, keepLabel, onConfirm, onKeep }) {
  const element = useRef(null);
  const keep = useRef(null);
  const headingId = useId();
  const textId = useId();
  const secondTextId = useId();
  const held = useRoleLost();
  useLayoutEffect(() => {
    const dialog = element.current;
    try { dialog?.showModal(); } catch { dialog?.setAttribute('open', ''); }
    keep.current?.focus();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);
  return (
    <dialog
      ref={element} className="settings-dialog" aria-modal="true" aria-labelledby={headingId} aria-describedby={describedBy(textId, secondText && secondTextId)}
      onCancel={(event) => { event.preventDefault(); onKeep(); }}
    >
      <h3 id={headingId}>{heading}</h3>
      <p id={textId}>{text}</p>
      {secondText && <p id={secondTextId}>{secondText}</p>}
      <div className="settings-dialog-actions">
        <button type="button" className="ui-button ui-button-primary users-button" {...held.button()} onClick={() => { if (!held.lost) onConfirm(); }}>{confirmLabel}</button>
        <button ref={keep} type="button" className="ui-button ui-button-secondary users-button secondary" onClick={onKeep}>{keepLabel}</button>
      </div>
    </dialog>
  );
}
