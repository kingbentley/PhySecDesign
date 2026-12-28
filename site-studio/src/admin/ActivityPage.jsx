import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Robot, Shield, Warning } from '@phosphor-icons/react';
import { ACTIVITY_GROUPS, ACTIVITY_MARK_LABELS, describeEntry, marksOf } from '../../shared/activity.ts';
import { activityTimeText, appliedFilters } from './activityRules.js';
import {
  ACTIVITY_MESSAGES as TEXT, exportedText, exportFailedText, exportingText, personChoice, readActivity,
} from './activityClient.js';
import { exportActivity, exportFileName } from './activityExport.js';
import { readUsers } from './usersClient.js';
import { focusStayed } from './focusStayed.js';
import { useRoleLost } from './RoleLost.jsx';
import { REFUSALS } from '../../shared/refusal.ts';
import './activity.css';

// Administration's Activity (S-36; story 1.14, spec 4; CAP-4; D-7 to D-10, D-19; criteria 1 and 9,
// supporting 8, 10 and 13). Shown by AdministrationPage at /administration/activity, in place of
// Users, only for a page opened by an administrator (story 1.10's D-17 latch): a standard user's page
// never mounts it, so it sends nothing for them.
//
// The words of an entry are never written here: each row's Who, What and Detail come from
// `describeEntry`, and its marks from `marksOf` and `ACTIVITY_MARK_LABELS`, in shared/activity.ts
// (D-10); the Kind choices are its `ACTIVITY_GROUPS`. Times are D-19's, in the viewer's time zone
// (activityRules.js), the same function formatting the times inside a Detail. An entry made by an agent
// (story 1.19, D-19) has a robot icon beside its Who, whose words name the agent already.
//
// The filters (D-9) apply on Apply filters: Person (the Users read's accounts, read here through
// `readUsers`; if that read fails or is refused, only Everyone, with its line, and the table still
// loads), Kind (D-7's groups), Agent actions only (story 1.19, D-19: the server answers agents'
// entries alone, and the page filters nothing itself), From and To (date fields: From the start of
// its day, To the start of the day after, by calendar arithmetic in the viewer's time zone,
// activityRules.js). "To" before "From" is stopped on the page, with its line, and nothing is read;
// so is a date field holding a value the page cannot read as a day (a five-digit year), or only part
// of a date (the field then answers an empty value and `validity.badInput`), with the refused-filter
// line on that field (pull request 26, review round 1), so it is never read, or exported, as no date.
// Clear filters empties the form, the date fields themselves included (a half-typed one too; review
// round 2), and reads again. Apply and Clear reset the rows and the cursor.
//
// The reads (D-8, D-9): 100 entries, then Show older entries reads the next 100 with the cursor. Every
// read takes the next sequence number, and an answer that is not the latest is dropped, so a stale
// answer never replaces or extends the table. A read answered `administrator_only` brings the session
// read, and the standard user's text shows unless something is entered in the filters; a lost session goes to story 1.6's dialog; `invalid_input`
// shows its line; anything else is the failure line with Try again. The section reads again when a
// dialog over the page closes as the same account (`refresh`). The role given back (`returned`,
// SCRUM-274) reads only what is not shown: a loaded table stays, with its older rows. A people list
// that has not loaded is read again on either.
//
// Focus after a read the person started (Apply, Clear, Try again, Show older entries) moves in a
// layout effect, as the element appears, never behind an open dialog: to the status line when it
// holds a line (no entries, no match, the failure, a refused filter), otherwise to the table's
// region, which its caption names; after older entries, to Show older entries while more remain,
// else to the table; after older entries fail, to their Try again. On a phone the table scrolls
// sideways in its own region, as the Users table does.
//
// Export CSV (spec 5; D-11; criteria 10, 15 and 16): beside the filters, it exports with a copy of
// the filters applied when it is pressed (never the form being edited, and a later Apply does not
// reach it), through activityExport.js's `exportActivity` and this page's own read at 500 entries a
// request. While it runs it is disabled, its status counts the entries read, and Cancel shows; Cancel,
// and leaving the section, abort the running request through the signal `fetch` is given, and an abort
// reads as cancelled, never as failed. Only a finished export is saved, through an object URL and a
// temporary link, as `activity-log-‹YYYY-MM-DD›.csv`; a failure or a cancel saves nothing. Focus moves
// to Cancel as the export starts, and back to Export CSV when it ends with focus on Cancel; while Export
// CSV is unavailable, to the first refused date field instead, else as after a read (pull request 26,
// review round 3). While a
// refused date has no value in the filters applied (nothing applied, or only the other field; for "To"
// before "From", either field), Export CSV is unavailable, described by the refusal's line, since its
// export would ignore that date; an export of filters applied earlier and still shown stays available
// (pull request 26, review round 2). An export
// whose failed read waits on the session read changes nothing once a newer export has started; an
// export answered `administrator_only` drops every pending table read as it replaces the section, so
// none puts rows back (pull request 26, review round 1).

const EMPTY_FORM = { person: '', group: '', agents: false, from: '', to: '' };

const MARK_ICONS = { failed: Warning, administrative: Shield };

/** Saves `text` as `name` through an object URL and a temporary link, revoked once the download has started. */
function saveFile(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Whether anything is entered in the filters. */
const isEnteredForm = (form) => Object.keys(EMPTY_FORM).some((key) => form[key] !== EMPTY_FORM[key]);

/** Whether any filter is applied (the empty table's line differs, wording.md). */
const isFiltered = (filters) => Object.keys(filters).length > 0;

/**
 * `account` is `{ name, role, accountId }` as the session shows it; `refresh` a count the page raises
 * when a dialog over it closes as the same account, also one that closed while the role was lost;
 * `returned` one it raises when the role is given back; `standardOnly` the standard user's text and link.
 */
export function ActivityPage({ account, refresh = 0, returned = 0, standardOnly, onSessionLost, onAccountChanged }) {
  // { state: 'loading' } | { state: 'failed', message } | { state: 'invalid' } | { state: 'adminOnly' }
  // | { state: 'loaded', entries, next, filtered }
  const [table, setTable] = useState({ state: 'loading' });
  // Show older entries: 'idle' | 'loading' | 'failed'.
  const [more, setMore] = useState('idle');
  // { state: 'loading' } | { state: 'failed' } | { state: 'loaded', accounts, accountsTruncated }
  const [people, setPeople] = useState({ state: 'loading' });
  const [form, setForm] = useState(EMPTY_FORM);
  // While the role is lost (SCRUM-274) no read that would be refused is started. What is entered in
  // the filters, which the standard user's text would take away, keeps the section on such an answer.
  const held = useRoleLost();
  const enteredNow = useRef(false);
  enteredNow.current = isEnteredForm(form);
  // The form's refusal, { text, fields, blocksExport }: its line, the date fields it is about, and
  // whether an export would ignore one of them (no value for it in the filters applied).
  const [formError, setFormError] = useState(null);
  // The date fields themselves: a field holding part of a date answers '' with `validity.badInput`.
  const dateInputs = { from: useRef(null), to: useRef(null) };
  // The export: { state: 'idle' } | { state: 'running', count } | { state: 'done', count }
  // | { state: 'cancelled' } | { state: 'failed', message }.
  const [exported, setExported] = useState({ state: 'idle' });
  // The running export's controller: Cancel and leaving the section abort it.
  const exportRun = useRef(null);
  // The number of the latest export started: an earlier one's late session check changes nothing.
  const exportCount = useRef(0);
  const exportButton = useRef(null);
  const cancelButton = useRef(null);
  // The filters the shown rows were read with; Show older entries reads with them.
  const applied = useRef({});
  const generation = useRef(0);
  const peopleGeneration = useRef(0);
  // True from the start of a read in place until a read's answer resets the rows.
  const inPlaceOwed = useRef(false);
  // While a read in place is out, Show older entries is held: it would drop that read.
  const [inPlaceOut, setInPlaceOut] = useState(false);
  const tableRetry = useRef(null);
  const live = useRef(true);
  // Both of the page's counts, for a refusal to tell whether it started before the latest of them.
  const readsDue = useRef('');
  readsDue.current = `${refresh}.${returned}`;
  const headingId = useId();
  const fieldIds = {
    person: useId(), group: useId(), agents: useId(), from: useId(), to: useId(), hint: useId(), error: useId(), people: useId(), capped: useId(),
  };
  const statusLine = useRef(null);
  const tableRegion = useRef(null);
  const olderButton = useRef(null);
  const olderRetry = useRef(null);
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

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      // Leaving the section aborts a running export: its request is aborted and nothing is saved.
      exportRun.current?.abort();
    };
  }, []);

  /**
   * Reads the log with `filters` from the cursor `before` (null for the newest). Without `before`
   * the rows and the cursor are reset first; with it, the answer is added below the rows shown.
   * `inPlace` leaves the rows shown until the answer. Answers the outcome, or null when a newer read
   * replaced this one.
   */
  const read = useCallback(async (filters, before = null, inPlace = false) => {
    const mine = ++generation.current;
    const older = before !== null;
    const startedAt = readsDue.current;
    if (older) setMore('loading');
    else {
      inPlaceOwed.current = inPlace;
      setInPlaceOut(inPlace);
      if (!inPlace) setTable({ state: 'loading' });
      // A failed older page's Try again gives way to Show older entries, which takes its focus.
      else if (olderRetry.current && document.activeElement === olderRetry.current) requestFocus('older');
      setMore('idle');
    }
    const outcome = await readActivity(filters, before);
    if (!live.current || mine !== generation.current) return null;
    if (!older) setInPlaceOut(false);
    if (outcome.kind === 'entries') {
      if (older) {
        setTable((current) => (current.state === 'loaded' ? { ...current, entries: [...current.entries, ...outcome.entries], next: outcome.next } : current));
      } else {
        setTable({ state: 'loaded', entries: outcome.entries, next: outcome.next, filtered: isFiltered(filters) });
        inPlaceOwed.current = false;
      }
      setMore('idle');
      return outcome;
    }
    if (outcome.kind === 'adminOnly') {
      // The standard user's text in place of the section, and the session read (story 1.10's D-18).
      // A refusal from before the role was given back is not the last word: older rows then only
      // failed to load.
      if (startedAt !== readsDue.current) {
        setMore(older ? 'failed' : 'idle');
        accountChangedNow.current?.();
        return { kind: 'stale' };
      }
      if (!enteredNow.current) setTable({ state: 'adminOnly' });
      else if (older) setMore('idle');
      else setTable({ state: 'failed', message: REFUSALS.administrator_only.message });
      accountChangedNow.current?.();
      return outcome;
    }
    if (outcome.kind === 'accountChanged') accountChangedNow.current?.();
    let message = TEXT.loadFailed;
    if (outcome.kind === 'signedOut') {
      // Story 1.6's E1: the session is read; signed out moves the page to the session-ended dialog,
      // which raises `refresh` after a same-account sign-in. A read that cannot be checked shows the
      // refusal's own message.
      const lost = await (sessionLostNow.current?.(outcome.message) ?? Promise.resolve(null));
      if (!live.current || mine !== generation.current) return null;
      if (lost) message = lost;
    }
    if (older && outcome.kind !== 'signedOut') {
      // The rows already shown stay; only the older ones failed.
      setMore('failed');
      return outcome;
    }
    setMore('idle');
    setTable(outcome.kind === 'invalidInput' ? { state: 'invalid' } : { state: 'failed', message });
    return outcome;
  }, [requestFocus]);

  // The first read, as the section mounts, and the Person list's read beside it.
  useEffect(() => {
    read(applied.current);
  }, [read]);

  const readPeople = useCallback(async () => {
    const mine = ++peopleGeneration.current;
    const outcome = await readUsers();
    if (!live.current || mine !== peopleGeneration.current) return;
    if (outcome.kind === 'users') setPeople({ state: 'loaded', accounts: outcome.accounts, accountsTruncated: outcome.accountsTruncated });
    else setPeople({ state: 'failed' });
  }, []);

  useEffect(() => {
    readPeople();
  }, [readPeople]);

  // A dialog over the page closed as the same account, or the role was given back: the log is read
  // again with the applied filters, and a read sent before is replaced, whatever it answers. A loaded
  // table is left alone when only the role came back, and read in place when a dialog closed too.
  const shown = useRef({ refresh, returned });
  const loadedNow = useRef(false);
  loadedNow.current = table.state === 'loaded';
  const peopleLoaded = useRef(false);
  peopleLoaded.current = people.state === 'loaded';
  useEffect(() => {
    const closed = shown.current.refresh !== refresh;
    const back = shown.current.returned !== returned;
    if (!closed && !back) return;
    shown.current = { refresh, returned };
    if (!peopleLoaded.current) readPeople();
    const keep = back && loadedNow.current;
    // A read in place not yet answered is made again: its refusal would be from before this return.
    if (keep && !closed && !inPlaceOwed.current) return;
    // The focused Try again goes as the log is read: as a press of it (SCRUM-308).
    if (tableRetry.current && document.activeElement === tableRetry.current) retry();
    else read(applied.current, null, keep);
  }, [refresh, returned, read, readPeople]);

  // The standard user's text replaces the section, Export CSV with it: a running export stops, as on
  // leaving the section.
  useEffect(() => {
    if (table.state === 'adminOnly') exportRun.current?.abort();
  }, [table.state]);

  // Focus after a read the person started: a layout effect, as the element appears, never behind an
  // open dialog.
  useLayoutEffect(() => {
    const target = focusAfter.current;
    if (!target) return;
    if (document.querySelector('[aria-modal="true"]')) {
      focusAfter.current = null;
      return;
    }
    let element = null;
    if (target === 'exportCancel') element = cancelButton.current;
    else if (target === 'export') {
      // Export CSV is disabled while a refused date blocks it, and a disabled button takes no focus:
      // focus goes to the first refused date field (a blocking refusal always names one), else as
      // after a read (pull request 26, review round 3).
      element = exportButton.current;
      if (element?.disabled) {
        const refusedField = formError?.fields[0];
        element = refusedField ? dateInputs[refusedField].current : null;
        if (!element) element = statusLine.current?.textContent ? statusLine.current : tableRegion.current ?? statusLine.current;
      }
    }
    else if (target === 'olderRetry') element = olderRetry.current;
    else if (target === 'older') element = olderButton.current ?? tableRegion.current;
    else element = statusLine.current?.textContent ? statusLine.current : tableRegion.current ?? statusLine.current;
    // Nothing to focus (the section was replaced, as by the standard user's text): the request is
    // dropped, so it never fires on a later, unrelated render.
    focusAfter.current = null;
    if (!element) return;
    element.focus();
  });

  /** Reads from the newest entry with `filters` and moves focus to what the read shows, where `mayMove` still allows. */
  async function readFresh(filters, mayMove = () => true) {
    applied.current = filters;
    const reading = read(filters);
    // `read` has taken its sequence number before its first wait.
    const mine = generation.current;
    let outcome = null;
    try {
      outcome = await reading;
    } catch {
      // Not expected: `readActivity` answers every failure as an outcome, so only the session read
      // could throw. The table shows the failure line rather than loading for ever (Codacy, pull
      // request 26, review round 1).
      if (live.current && mine === generation.current) {
        setTable({ state: 'failed', message: TEXT.loadFailed });
        if (mayMove()) requestFocus('status');
      }
    }
    if (live.current && outcome && mayMove()) requestFocus('status');
  }

  function apply(event) {
    event.preventDefault();
    if (held.lost) return;
    const result = appliedFilters(form);
    const unread = ['from', 'to'].filter((field) => dateInputs[field].current?.validity?.badInput
      || (!result.ok && result.reason === 'badDate' && result.fields.includes(field)));
    // `fields` are marked on the page; `dates` are those an export would ignore unless applied.
    const refuse = (text, fields, dates = fields) => setFormError({ text, fields, blocksExport: dates.some((field) => applied.current[field] === undefined) });
    if (unread.length > 0) {
      refuse(TEXT.badFilter, unread);
      return;
    }
    if (!result.ok) {
      // To before From concerns both dates: an export would ignore whichever is not applied.
      refuse(TEXT.toBeforeFrom, ['to'], ['from', 'to']);
      return;
    }
    setFormError(null);
    readFresh(result.filters);
  }

  function clear() {
    if (held.lost) return;
    // A field holding part of a date already reads '', so the empty form would not reach it: it is
    // emptied here (review round 2). This relies on EMPTY_FORM's dates being '', the value React then
    // holds for both fields.
    for (const input of [dateInputs.from.current, dateInputs.to.current]) {
      if (input) input.value = '';
    }
    setForm(EMPTY_FORM);
    setFormError(null);
    readFresh({});
  }

  function retry() {
    if (held.lost) return;
    // The pressed button goes: the status line, which says the log is loading, holds focus (SCRUM-308).
    const holder = statusLine.current;
    holder?.focus();
    // Focus moved elsewhere meanwhile is left.
    readFresh(applied.current, () => focusStayed(holder));
  }

  async function showOlder() {
    if (held.lost || inPlaceOut || more === 'loading' || table.state !== 'loaded' || !table.next) return;
    const outcome = await read(applied.current, table.next);
    // Focus moved elsewhere meanwhile is left.
    if (!live.current || !outcome || !focusStayed(olderButton.current)) return;
    requestFocus(outcome.kind === 'entries' ? 'older' : outcome.kind === 'signedOut' || outcome.kind === 'adminOnly' ? 'status' : 'olderRetry');
  }

  /** Exports the log with a copy of the applied filters, and saves the file only when every read answered. */
  async function startExport() {
    if (held.lost || exportRun.current || formError?.blocksExport) return;
    const controller = new AbortController();
    exportRun.current = controller;
    const mine = ++exportCount.current;
    const startedAt = readsDue.current;
    const filters = { ...applied.current };
    setExported({ state: 'running', count: 0 });
    requestFocus('exportCancel');
    const progress = (count) => {
      if (live.current && !controller.signal.aborted) setExported({ state: 'running', count });
    };
    const result = await exportActivity(filters, readActivity, progress, controller.signal);
    if (exportRun.current === controller) exportRun.current = null;
    if (!live.current) return;
    // Focus was on Cancel, which goes: it moves back to Export CSV. Anywhere else, it stays.
    const focusBack = document.activeElement === cancelButton.current || document.activeElement === document.body;
    if (result.kind === 'done') {
      saveFile(result.file, exportFileName());
      setExported({ state: 'done', count: result.count });
    } else if (result.kind === 'cancelled') {
      setExported({ state: 'cancelled' });
    } else {
      const { outcome } = result;
      // The status leaves `running` at once, so Cancel goes while the session is read.
      setExported({ state: 'failed', message: exportFailedText(outcome) });
      if (outcome.kind === 'signedOut') {
        // As the table's read (story 1.6's E1): the session is read, and a lost one opens its dialog;
        // a read that cannot be checked gives its own line.
        const lost = await (sessionLostNow.current?.(outcome.message) ?? Promise.resolve(null));
        // A newer export started meanwhile owns the status, Cancel and focus (pull request 26, review round 1).
        if (!live.current || mine !== exportCount.current) return;
        if (lost) setExported({ state: 'failed', message: exportFailedText(outcome, lost) });
      }
      // As the table's read (story 1.10's D-18): administrator_only puts the standard user's text in
      // place of the section, and both it and a changed account bring the session read.
      // A table read still pending is dropped first, so its rows never come back over the text (pull
      // request 26, review round 1).
      // A refusal from before a read made again since (the role given back) is not the last word.
      if (outcome.kind === 'adminOnly' && !enteredNow.current && startedAt === readsDue.current) {
        generation.current += 1;
        setTable({ state: 'adminOnly' });
      }
      if (outcome.kind === 'adminOnly' || outcome.kind === 'accountChanged') accountChangedNow.current?.();
    }
    if (focusBack) requestFocus('export');
  }

  function cancelExport() {
    exportRun.current?.abort();
  }

  const setField = (field) => (event) => {
    if (held.lost) return;
    const { value } = event.target;
    setForm((current) => ({ ...current, [field]: value }));
  };

  const setAgents = (event) => {
    if (held.lost) return;
    const { checked } = event.target;
    setForm((current) => ({ ...current, agents: checked }));
  };

  if (table.state === 'adminOnly') {
    return (
      <section className="administration-section activity" aria-labelledby={headingId}>
        <h2 id={headingId} className="ui-focus-target">{TEXT.heading}</h2>
        <div role="status">{standardOnly}</div>
      </section>
    );
  }

  let statusText = '';
  if (table.state === 'loading') statusText = TEXT.loading;
  else if (table.state === 'failed') statusText = table.message;
  else if (table.state === 'invalid') statusText = TEXT.badFilter;
  else if (table.state === 'loaded' && table.entries.length === 0) statusText = table.filtered ? TEXT.noMatch : TEXT.nothingYet;

  const peopleFailed = people.state === 'failed';
  const peopleCapped = people.state === 'loaded' && people.accountsTruncated;
  const personHelp = [peopleFailed ? fieldIds.people : null, peopleCapped ? fieldIds.capped : null].filter(Boolean).join(' ') || undefined;
  const refused = (field) => Boolean(formError?.fields.includes(field));
  const dateHelp = (field) => [fieldIds.hint, refused(field) ? fieldIds.error : null].filter(Boolean).join(' ');

  return (
    <section className="administration-section activity" aria-labelledby={headingId}>
      <h2 id={headingId} className="ui-focus-target">{TEXT.heading}</h2>
      <p className="activity-lead">{TEXT.lead}</p>
      <form className="activity-filters" onSubmit={apply} noValidate>
        <fieldset>
          <legend>{TEXT.filtersLabel}</legend>
          <div className="activity-fields">
            <div className="ui-field activity-field">
              <label htmlFor={fieldIds.person}>{TEXT.personLabel}</label>
              <select id={fieldIds.person} className="ui-field-control" value={form.person} onChange={setField('person')} {...held.choice(personHelp)}>
                <option value="">{TEXT.everyone}</option>
                {people.state === 'loaded' && people.accounts.map((person) => (
                  <option key={person.id} value={person.id}>{personChoice(person)}</option>
                ))}
              </select>
              {peopleFailed && <p id={fieldIds.people} className="ui-field-hint activity-note">{TEXT.peopleFailed}</p>}
              {peopleCapped && <p id={fieldIds.capped} className="ui-field-hint activity-note">{TEXT.peopleCapped}</p>}
            </div>
            <div className="ui-field activity-field">
              <label htmlFor={fieldIds.group}>{TEXT.kindLabel}</label>
              <select id={fieldIds.group} className="ui-field-control" value={form.group} onChange={setField('group')} {...held.choice()}>
                <option value="">{TEXT.allKinds}</option>
                {ACTIVITY_GROUPS.map((group) => <option key={group.id} value={group.id}>{group.label}</option>)}
              </select>
            </div>
            <div className="ui-field activity-field activity-check">
              <div className="activity-inline">
                <input id={fieldIds.agents} className="ui-choice ui-focus-ring" type="checkbox" checked={form.agents} onChange={setAgents} {...held.choice()}/>
                <label htmlFor={fieldIds.agents}>{TEXT.agentsLabel}</label>
              </div>
            </div>
            <div className="ui-field activity-field">
              <label htmlFor={fieldIds.from}>{TEXT.fromLabel}</label>
              <input
                ref={dateInputs.from} id={fieldIds.from} className="ui-field-control" type="date" value={form.from} onChange={setField('from')}
                {...held.field(dateHelp('from'))} aria-invalid={refused('from') ? 'true' : undefined}
              />
            </div>
            <div className="ui-field activity-field">
              <label htmlFor={fieldIds.to}>{TEXT.toLabel}</label>
              <input
                ref={dateInputs.to} id={fieldIds.to} className="ui-field-control" type="date" value={form.to} onChange={setField('to')}
                {...held.field(dateHelp('to'))} aria-invalid={refused('to') ? 'true' : undefined}
              />
            </div>
          </div>
          <p id={fieldIds.hint} className="ui-field-hint activity-hint">{TEXT.datesHint}</p>
          {formError && <p id={fieldIds.error} className="ui-field-error activity-error" role="alert">{formError.text}</p>}
          <div className="activity-buttons">
            <button type="submit" className="ui-button ui-button-primary users-button" {...held.button()}>{TEXT.apply}</button>
            <button type="button" className="ui-button ui-button-secondary users-button secondary" {...held.button()} onClick={clear}>{TEXT.clear}</button>
          </div>
        </fieldset>
      </form>
      <ExportControl
        exported={exported} onExport={startExport} onCancel={cancelExport} exportRef={exportButton} cancelRef={cancelButton}
        blockedBy={formError?.blocksExport ? fieldIds.error : null}
      />
      <div className="activity-status-area">
        <div ref={statusLine} className="ui-focus-target activity-status" role="status" tabIndex={-1}>
          {statusText && <p className="ui-notice">{statusText}</p>}
        </div>
        {table.state === 'failed' && (
          <button ref={tableRetry} type="button" className="ui-button ui-button-secondary users-button secondary" {...held.button()} onClick={retry}>{TEXT.tryAgain}</button>
        )}
      </div>
      {table.state === 'loaded' && table.entries.length > 0 && (
        <>
          <ActivityTable entries={table.entries} regionRef={tableRegion}/>
          <div className="activity-more">
            {more === 'failed' ? (
              <>
                <p role="alert" className="ui-field-error activity-error">{TEXT.olderFailed}</p>
                <button ref={olderRetry} type="button" className="ui-button ui-button-secondary ui-button-busy-dim users-button secondary" {...held.button()} onClick={showOlder}>{TEXT.tryAgain}</button>
              </>
            ) : table.next && (
              <button
                ref={olderButton} type="button" className="ui-button ui-button-secondary ui-button-busy-dim users-button secondary" onClick={showOlder}
                {...held.button({ held: more === 'loading' || inPlaceOut })}
              >
                {more === 'loading' ? TEXT.loadingOlder : TEXT.showOlder}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

/** Export CSV, its Cancel while it runs, and its status line (wording.md, Export). */
function ExportControl({ exported, onExport, onCancel, exportRef, cancelRef, blockedBy }) {
  const held = useRoleLost();
  const running = exported.state === 'running';
  let status = '';
  if (running) status = exportingText(exported.count);
  else if (exported.state === 'done') status = exportedText(exported.count);
  else if (exported.state === 'cancelled') status = TEXT.exportCancelled;
  else if (exported.state === 'failed') status = exported.message;
  return (
    <div className="activity-export">
      <div className="activity-buttons">
        <button
          ref={exportRef} type="button" className="ui-button ui-button-secondary users-button secondary" onClick={onExport}
          disabled={!held.lost && (running || Boolean(blockedBy))} {...held.button({ describedBy: blockedBy ?? undefined })}
        >
          {TEXT.exportButton}
        </button>
        {running && <button ref={cancelRef} type="button" className="ui-button ui-button-secondary users-button secondary" onClick={onCancel}>{TEXT.exportCancel}</button>}
      </div>
      <div className={`activity-export-status${exported.state === 'failed' ? ' activity-export-failed' : ''}`} role="status">
        {status && <p>{status}</p>}
      </div>
    </div>
  );
}

/** The table (D-9): caption, then Time, Who, What (with its marks) and Detail, newest first. */
function ActivityTable({ entries, regionRef }) {
  const captionId = useId();
  return (
    <div ref={regionRef} className="ui-focus-ring users-scroll activity-scroll" role="region" aria-labelledby={captionId} tabIndex={0}>
      <table className="users-table activity-table">
        <caption id={captionId}>{TEXT.caption}</caption>
        <thead>
          <tr>{TEXT.columns.map((column) => <th key={column} scope="col">{column}</th>)}</tr>
        </thead>
        <tbody>
          {entries.map((entry) => <ActivityRow key={entry.id} entry={entry}/>)}
        </tbody>
      </table>
    </div>
  );
}

function ActivityRow({ entry }) {
  const { who, what, detail } = describeEntry(entry, activityTimeText);
  const marks = marksOf(entry);
  return (
    <tr>
      <td className="activity-time"><time dateTime={entry.at}>{activityTimeText(entry.at)}</time></td>
      <td className="activity-who">
        {entry.actor.via && <Robot size={16} weight="bold" aria-hidden="true"/>}
        {who}
      </td>
      <td className="activity-what-cell">
        <span className="activity-what">{what}</span>
        {marks.map((mark) => {
          const Icon = MARK_ICONS[mark];
          return (
            <span key={mark} className={`ui-chip activity-mark activity-mark-${mark}`}>
              <Icon size={16} weight="bold" aria-hidden="true"/>
              {ACTIVITY_MARK_LABELS[mark]}
            </span>
          );
        })}
      </td>
      <td className="activity-detail">{detail}</td>
    </tr>
  );
}
