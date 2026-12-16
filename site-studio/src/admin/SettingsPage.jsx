import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Info } from '@phosphor-icons/react';
import {
  DURATION_UNITS, invitationDaysField, invitationDaysWords, durationWords, isLoopbackHost,
  isStrictPublicAddress, isValidMapsKey, largestUnit, normaliseMapsKey, normalisePublicAddress, sessionIdleMinutesField, toMinutes,
} from '../../shared/settings.ts';
import { installationNameField } from '../../shared/setup.ts';
import { REFUSALS } from '../../shared/refusal.ts';
import { SETTINGS_MESSAGES as TEXT, notSaved, readSettings, savedKeyText, sendSettingsSave } from './settingsClient.js';
import { linkExpiryText } from './usersClient.js';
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
// Three groups, Installation, Sign-in and Maps, each its own form with its own Save and its own status
// line (`role="status"`), each sending only its own save with its own version (D-2, D-14; never one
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
// The Maps group (D-9, D-10, D-18; CA-37): the lead, the key's state, the key field (`type="password"`,
// `autocomplete="new-password"`) with the notice beside it (an information icon and its label), Save
// key or Replace key, and Remove key with its dialog. The key is held only in this component's
// state: never in pending input or any browser storage. The field is emptied once a save is sent,
// whatever its answer; a key the page refuses before sending stays in the field.

/** A whole number as typed: digits only, spaces around it allowed. */
const WHOLE = /^\d+$/;

/** The page's field of each save field an `invalid_input` names, in the groups' field order. */
const PAGE_FIELD = {
  installationName: 'name', publicAddress: 'address', sessionIdleMinutes: 'periodN', invitationDays: 'invitation',
  requireTwoStep: 'require', standardUsersCreate: 'creation', googleMapsKey: 'key',
};

/** Each field's bounds sentence (wording.md); `require` and `creation` have none. */
const BOUNDS = {
  name: TEXT.installation.nameBounds,
  address: TEXT.installation.addressBounds,
  periodN: TEXT.signIn.periodBounds,
  invitation: TEXT.signIn.invitationBounds,
  key: TEXT.maps.keyBounds,
};

/** Each group's fields, in its order, for focus on the first field out of bounds. */
const FIELD_ORDER = { installation: ['name', 'address'], signIn: ['periodN', 'invitation', 'require', 'creation'], maps: ['key'] };

/** The entered fields of `group` for its values as stored. */
function fieldsFrom(group, stored) {
  if (group === 'installation') return { name: stored.installationName, address: stored.publicAddress };
  if (group === 'signIn') {
    const { n, unit } = largestUnit(stored.sessionIdleMinutes);
    return { periodN: String(n), periodUnit: unit, invitation: String(stored.invitationDays), require: stored.requireTwoStep, creation: stored.standardUsersCreate };
  }
  return { key: '' };
}

/** The values of `group` as the read or a save answers them (the version apart). */
function storedOf(group, reply) {
  const { version: _version, ...stored } = reply;
  return group === 'maps' ? { googleMapsKey: stored.googleMapsKey } : stored;
}

/** A group as shown, from its reply: version, values as stored, the fields, no errors and no status. */
function groupFrom(group, reply) {
  const stored = storedOf(group, reply);
  return { version: reply.version, stored, fields: fieldsFrom(group, stored), errors: {}, status: null, busy: false };
}

/** Whether the fields of `group` hold anything entered: anything other than its values as stored. */
function isEntered(group, shown) {
  const stored = fieldsFrom(group, shown.stored);
  return Object.keys(stored).some((key) => shown.fields[key] !== stored[key]);
}

/**
 * The page's check of `group`'s fields before sending (D-13, D-4, D-9): `{ errors }`, naming each
 * field out of bounds, or `{ values }`, the save's values. The bounds are shared/settings.ts' own.
 */
function check(group, fields, stored) {
  const errors = {};
  if (group === 'installation') {
    const name = installationNameField.safeParse(fields.name);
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
  const key = normaliseMapsKey(fields.key);
  return isValidMapsKey(key) ? { values: { googleMapsKey: key } } : { errors: { key: true } };
}

/** One change's sentence (wording.md), in the words of its values. */
function changeSentence(change) {
  switch (change.setting) {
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
    default:
      return '';
  }
}

/** A save's status (wording.md): "Saved. ‹one sentence per change›", or "Nothing changed.". */
function savedText(changes) {
  if (changes.length === 0) return TEXT.nothingChanged;
  return `Saved. ${changes.map(changeSentence).join(' ')}`;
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
  // { installation, signIn, maps }, each { version, stored, fields, errors, status, busy }; null until read.
  const [groups, setGroupsState] = useState(null);
  const groupsNow = useRef(null);
  const setGroups = useCallback((next) => {
    groupsNow.current = typeof next === 'function' ? next(groupsNow.current) : next;
    setGroupsState(groupsNow.current);
  }, []);
  const patchGroup = useCallback((group, patch) => {
    setGroups((current) => (current ? { ...current, [group]: { ...current[group], ...(typeof patch === 'function' ? patch(current[group]) : patch) } } : current));
  }, [setGroups]);
  const [removing, setRemoving] = useState(false);
  const generation = useRef(0);
  const live = useRef(true);
  const busy = useRef({ installation: false, signIn: false, maps: false });
  // Each group's count of saves answered `saved`: a read that started before one, and answers no newer
  // version than that save's, never replaces the values, version and line that save answered.
  const savedCount = useRef({ installation: 0, signIn: 0, maps: 0 });
  const headingId = useId();
  const heading = useRef(null);
  const retryButton = useRef(null);
  const groupHeadings = { installation: useRef(null), signIn: useRef(null), maps: useRef(null) };
  const fieldRefs = { name: useRef(null), address: useRef(null), periodN: useRef(null), invitation: useRef(null), require: useRef(null), creation: useRef(null), key: useRef(null) };
  const removeButton = useRef(null);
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
   * Reads the settings. With `merge`, a group holding anything entered, or being saved, keeps its
   * fields and version; the others take the read's. A group saved since the read started keeps what
   * its save answered, merge or not, unless the read answers a newer version. Answers the outcome, or
   * null when a newer read replaced it.
   */
  const read = useCallback(async ({ merge = false } = {}) => {
    const mine = ++generation.current;
    const savedAtStart = { ...savedCount.current };
    const outcome = await readSettings();
    if (!live.current || mine !== generation.current) return null;
    if (outcome.kind === 'settings') {
      const { settings } = outcome;
      setGroups((current) => {
        const next = {};
        for (const group of ['installation', 'signIn', 'maps']) {
          const shown = current?.[group];
          const savedSince = savedCount.current[group] !== savedAtStart[group] && shown?.version >= settings[group].version;
          if (shown && (savedSince || (merge && (shown.busy || isEntered(group, shown))))) {
            next[group] = shown;
          } else {
            // A save's line kept through an ended session (`kept`, below) stays over the values read
            // after the sign-in, once: a later read replaces it as it replaces any other line.
            const fresh = groupFrom(group, settings[group]);
            next[group] = merge && shown?.status?.kept ? { ...fresh, status: { message: shown.status.message } } : fresh;
          }
        }
        return next;
      });
      setLoad({ state: 'loaded' });
      return outcome;
    }
    if (outcome.kind === 'adminOnly') {
      // The standard user's text in place of the section, and the session read (story 1.10's D-18).
      setLoad({ state: 'adminOnly' });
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
    if (merge && groupsNow.current) return outcome;
    setLoad({ state: 'failed', message });
    return outcome;
  }, [sessionLost, setGroups]);

  // The first read, as the section mounts.
  useEffect(() => {
    read();
  }, [read]);

  // A dialog over the page closed as the same account: the settings are read again, entered values kept.
  const shownRefresh = useRef(refresh);
  useEffect(() => {
    if (shownRefresh.current === refresh) return;
    shownRefresh.current = refresh;
    read({ merge: true });
  }, [refresh, read]);

  // Promoted again after a read answered `administrator_only`: the settings are read again, once.
  const isAdministrator = account.role === 'administrator';
  const shownRole = useRef(isAdministrator);
  useEffect(() => {
    const rose = isAdministrator && !shownRole.current;
    shownRole.current = isAdministrator;
    if (rose && load.state === 'adminOnly') read();
  }, [isAdministrator, load.state, read]);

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
    else if (target.retry) element = retryButton.current ?? heading.current;
    else if (target.heading) element = heading.current;
    // Cleared whether or not the element exists, so a request never fires on a later, unrelated render.
    focusAfter.current = null;
    element?.focus();
  });

  async function retry() {
    setLoad({ state: 'loading' });
    const outcome = await read();
    if (!live.current) return;
    if (!outcome || outcome.kind === 'settings' || outcome.kind === 'adminOnly') requestFocus({ heading: true });
    else requestFocus({ retry: true });
  }

  function edit(group, field, value) {
    patchGroup(group, (shown) => {
      const errors = { ...shown.errors };
      // The unit belongs to the period: changing it clears the period's bounds sentence.
      delete errors[field === 'periodUnit' ? 'periodN' : field];
      return { fields: { ...shown.fields, [field]: value }, errors };
    });
  }

  /** Shows a save's outcome on `group`. `sent` is the fields as they were when it was sent. */
  async function settle(group, result, sent) {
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
            version: result.group.version, stored,
            fields: untouched ? fieldsFrom(group, stored) : shown.fields,
            status: { message: savedText(result.changes) },
          };
        });
        return;
      case 'stale':
        patchGroup(group, { status: { message: TEXT.stale, reload: true } });
        return;
      case 'noAnswer':
        patchGroup(group, { status: { message: TEXT.noAnswer, reload: true } });
        return;
      case 'invalid': {
        const field = PAGE_FIELD[result.field];
        if (BOUNDS[field]) {
          patchGroup(group, (shown) => ({ errors: { ...shown.errors, [field]: true }, status: null }));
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

  /** Sends `group`'s save, once, after the page's own check (D-13). */
  async function save(group) {
    const shown = groupsNow.current?.[group];
    if (!shown || busy.current[group]) return;
    const checked = check(group, shown.fields, shown.stored);
    if (checked.errors) {
      patchGroup(group, { errors: checked.errors, status: null });
      requestFocus({ field: FIELD_ORDER[group].find((field) => checked.errors[field]) });
      return;
    }
    busy.current[group] = true;
    const sent = group === 'maps' ? { key: '' } : shown.fields;
    // The key field is emptied as the save is sent, whatever its answer (D-14).
    patchGroup(group, { busy: true, errors: {}, status: null, ...(group === 'maps' ? { fields: { key: '' } } : {}) });
    let result;
    try {
      result = await sendSettingsSave(group, { accountId: account.accountId, version: shown.version, ...checked.values });
    } finally {
      busy.current[group] = false;
      if (live.current) patchGroup(group, { busy: false });
    }
    await settle(group, result, sent);
  }

  /** Removes the saved key, after the dialog's confirmation (D-9). */
  async function removeKey() {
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
    if (busy.current[group]) return;
    busy.current[group] = true;
    patchGroup(group, { busy: true });
    const savedAtStart = savedCount.current[group];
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
      requestFocus({ group });
      return;
    }
    if (outcome.kind === 'adminOnly') {
      setLoad({ state: 'adminOnly' });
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
        <button ref={retryButton} type="button" className="ui-button ui-button-secondary users-button secondary" onClick={retry}>{TEXT.tryAgain}</button>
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
        <MapsGroup
          shown={groups.maps} headingRef={groupHeadings.maps} fieldRefs={fieldRefs} removeRef={removeButton}
          onEdit={(field, value) => edit('maps', field, value)} onSave={() => save('maps')} onReload={() => reload('maps')}
          onRemove={() => { if (!busy.current.maps) setRemoving(true); }}
        />
      </>
    );
  }

  return (
    <section className="administration-section settings" aria-labelledby={headingId}>
      <h2 id={headingId} ref={heading} tabIndex={-1} className="ui-focus-target">{TEXT.heading}</h2>
      {load.state !== 'adminOnly' && <p className="settings-lead">{TEXT.lead}</p>}
      {body}
      {removing && <RemoveKeyDialog onConfirm={removeKey} onKeep={closeRemove}/>}
    </section>
  );
}

/** A field's line under it: its bounds sentence while it is out of bounds. */
function FieldError({ id, field, shown }) {
  if (!shown.errors[field]) return null;
  return <p id={id} className="ui-field-error settings-error">{BOUNDS[field]}</p>;
}

/** The ids a field is described by: its hint, its note or notice, and its bounds sentence when shown. */
const describedBy = (...ids) => ids.filter(Boolean).join(' ') || undefined;

/** A group's Save, status line and Reload. */
function GroupFooter({ shown, saveLabel, onReload, extra = null }) {
  return (
    <>
      <div className="settings-actions">
        <button type="submit" className="ui-button ui-button-primary ui-button-busy-dim users-button" aria-disabled={shown.busy || undefined}>{shown.busy ? TEXT.saving : saveLabel}</button>
        {extra}
      </div>
      <div className="settings-status-area">
        <div className="settings-status" role="status">{shown.status && <p className="ui-notice">{shown.status.message}</p>}</div>
        {shown.status?.reload && (
          <button type="button" className="ui-button ui-button-secondary ui-button-busy-dim users-button secondary" onClick={onReload} aria-disabled={shown.busy || undefined}>{TEXT.reload}</button>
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
          aria-invalid={shown.errors.name || undefined} aria-describedby={describedBy(ids.nameHint, shown.errors.name && ids.nameError)}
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
          aria-describedby={describedBy(ids.addressHint, note && ids.addressNote, shown.errors.address && ids.addressError)}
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
            aria-invalid={shown.errors.periodN || undefined} aria-describedby={describedBy(ids.periodHint, shown.errors.periodN && ids.periodError)}
            onChange={(event) => onEdit('periodN', event.target.value)}
          />
          {/* The unit's own name, read after the period's label (finding B10; Kevin, 2026-12-11). */}
          <span id={ids.periodUnitName} className="settings-hidden">{T.periodUnitName}</span>
          <select
            className="ui-field-control" aria-labelledby={`${ids.periodLabel} ${ids.periodUnitName}`} value={shown.fields.periodUnit}
            aria-describedby={describedBy(ids.periodHint, shown.errors.periodN && ids.periodError)}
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
            aria-describedby={describedBy(ids.invitationUnit, ids.invitationHint, shown.errors.invitation && ids.invitationError)}
            onChange={(event) => onEdit('invitation', event.target.value)}
          />
          <span id={ids.invitationUnit} className="settings-unit">{T.invitationUnit}</span>
        </div>
        <FieldError id={ids.invitationError} field="invitation" shown={shown}/>
      </div>
      <div className="ui-field settings-field settings-check">
        <div className="settings-inline">
          <input
            ref={fieldRefs.require} id={ids.require} className="ui-choice ui-focus-ring" type="checkbox" checked={shown.fields.require} aria-describedby={ids.requireHint}
            onChange={(event) => onEdit('require', event.target.checked)}
          />
          <label htmlFor={ids.require}>{T.requireTwoStepLabel}</label>
        </div>
        <p id={ids.requireHint} className="ui-field-hint settings-hint">{T.requireTwoStepHint}</p>
      </div>
      <div className="ui-field settings-field settings-check">
        <div className="settings-inline">
          <input
            ref={fieldRefs.creation} id={ids.creation} className="ui-choice ui-focus-ring" type="checkbox" checked={shown.fields.creation} aria-describedby={ids.creationHint}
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

function MapsGroup({ shown, headingRef, fieldRefs, removeRef, onEdit, onSave, onReload, onRemove }) {
  const ids = { heading: useId(), lead: useId(), state: useId(), key: useId(), keyHint: useId(), notice: useId(), keyError: useId() };
  const T = TEXT.maps;
  const saved = shown.stored.googleMapsKey;
  const remove = saved
    ? <button ref={removeRef} type="button" className="ui-button ui-button-secondary ui-button-busy-dim users-button secondary" onClick={onRemove} aria-disabled={shown.busy || undefined}>{T.removeKey}</button>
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
            ref={fieldRefs.key} id={ids.key} className="ui-field-control" type="password" autoComplete="new-password" spellCheck={false} autoCapitalize="off" autoCorrect="off"
            value={shown.fields.key} aria-invalid={shown.errors.key || undefined}
            aria-describedby={describedBy(ids.keyHint, ids.notice, shown.errors.key && ids.keyError)}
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
 * The removal's confirmation (D-9): a native modal dialog over the page, its heading naming it; Keep
 * it, or Escape, closes it and nothing is sent; Remove key sends the removal. Focus goes to Keep it as
 * it opens.
 */
function RemoveKeyDialog({ onConfirm, onKeep }) {
  const element = useRef(null);
  const keep = useRef(null);
  const headingId = useId();
  const textId = useId();
  const T = TEXT.maps;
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
      ref={element} className="settings-dialog" aria-modal="true" aria-labelledby={headingId} aria-describedby={textId}
      onCancel={(event) => { event.preventDefault(); onKeep(); }}
    >
      <h3 id={headingId}>{T.removeHeading}</h3>
      <p id={textId}>{T.removeText}</p>
      <div className="settings-dialog-actions">
        <button type="button" className="ui-button ui-button-primary users-button" onClick={onConfirm}>{T.removeConfirm}</button>
        <button ref={keep} type="button" className="ui-button ui-button-secondary users-button secondary" onClick={onKeep}>{T.removeKeep}</button>
      </div>
    </dialog>
  );
}
