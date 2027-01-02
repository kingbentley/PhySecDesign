// The one request for the installation's saved Google Maps key (version 6 story 2.7; E07-REQ-11, 15, 16). The key is
// held in memory alone: nothing here writes it to a log, a store of the browser or an address.
//
// Static imports only of modules with none, so `tests/` loads it under `node --test`.
import { noteAnswered } from './sync/connection.js';
import { noteTwoStepSetupRequired } from './twoStepRequired.js';

export const MAPS_KEY_URL = '/api/v1/maps/google-key';
/** How long the answer may take, body and all, before it counts as none (E07-REQ-15). */
export const MAPS_KEY_LIMIT_MS = 10000;

const UNKNOWN = Object.freeze({ kind: 'unknown' });
/** The refusals that say something of the session, by what they say (E07-REQ-16). */
const SESSION_CODES = { not_signed_in: 'signedOut', access_changed: 'deactivated', two_step_setup_required: 'setupOwed' };

const loadRules = () => import('../shared/settings.ts');

/** What a reply of `status` and `body` answers: `{ kind: 'ready', key }`, 'none', 'unreadable', 'session' or 'unknown'. */
export function keyAnswer(status, body, schema) {
  if (status === 200) {
    const parsed = schema.safeParse(body);
    if (!parsed.success) return UNKNOWN;
    return parsed.data.state === 'ready' ? { kind: 'ready', key: parsed.data.key } : { kind: parsed.data.state };
  }
  const error = body?.error;
  if (!Object.hasOwn(SESSION_CODES, error?.code ?? '')) return UNKNOWN;
  return { kind: 'session', why: SESSION_CODES[error.code], message: error.message, ...(typeof error.accountId === 'string' ? { accountId: error.accountId } : {}) };
}

/** One GET of the key, abandoned with `signal` and after `timeoutMs`; resolves as `keyAnswer` does, never rejects. */
export async function askGoogleKey({ signal, fetcher = fetch, timeoutMs = MAPS_KEY_LIMIT_MS, rules = loadRules } = {}) {
  const controller = new AbortController();
  let end;
  const deadline = new Promise((resolve) => { end = resolve; });
  const stop = () => { controller.abort(); end(UNKNOWN); };
  const timer = setTimeout(stop, timeoutMs);
  if (signal?.aborted) stop();
  else signal?.addEventListener('abort', stop, { once: true });
  const attempt = (async () => {
    const schema = (await rules()).mapsGoogleKeyReply;
    if (controller.signal.aborted) return UNKNOWN;
    const response = await fetcher(MAPS_KEY_URL, { headers: { accept: 'application/json' }, credentials: 'same-origin', cache: 'no-store', signal: controller.signal });
    noteAnswered();
    const body = await response.json().catch(() => null);
    if (controller.signal.aborted) return UNKNOWN;
    noteTwoStepSetupRequired(body);
    return keyAnswer(response.status, body, schema);
  })().catch(() => UNKNOWN);
  try {
    return await Promise.race([attempt, deadline]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
}
