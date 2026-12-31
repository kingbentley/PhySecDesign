// What the start prints (story 2.21). Short, plain lines that say what to do. None holds a secret value, but
// for the set-up code's own lines.
import { BEFORE_UNKNOWN } from "./settings.mjs";

export const MAKE_KEY_COMMAND = "openssl rand -base64 32 | tr '+/' '-_' | tr -d '='";

const NOT_STARTED = "The server did not start.";

export const LINES = Object.freeze({
  setting: (setting, problem) => `${NOT_STARTED} ${setting}: ${problem}.`,
  badKey: `${NOT_STARTED} DEPLOYMENT_KEY is not a deployment key. It must be 43 letters, digits, - or _. Its value is not shown. To make a key: ${MAKE_KEY_COMMAND}`,
  noKey: `No DEPLOYMENT_KEY is set, so two-step verification and email are not available. To make a key: ${MAKE_KEY_COMMAND}\nSet it as DEPLOYMENT_KEY before set-up, keep a copy away from this server, and never change it.`,
  otherKey: "DEPLOYMENT_KEY is not the key that these records were saved with. Two-step codes cannot be checked and no email can be sent. Set the original key and start again.",
  bundle: {
    unread: `${NOT_STARTED} The Worker bundle in the image cannot be read. Build the image again.`,
    acceptance: `${NOT_STARTED} The Worker bundle in the image holds a route for acceptance tests. Build the image without SITE_STUDIO_ACTIVITY_SEED.`,
  },
  inUse: `${NOT_STARTED} Another container is using these records. Stop it first. Only one server can use a records volume.`,
  socketInUse: `${NOT_STARTED} Another container is using the socket folder. Give each installation its own socket volume.`,
  records: {
    record_unreadable: () => `${NOT_STARTED} installation.json on the records volume cannot be read as a host name. Nothing was changed. Restore the file, or write {"host":"your host name"} in it.`,
    other_installation: (host, remembered) =>
      `${NOT_STARTED} These records belong to ${remembered}, and SITE_HOST is ${host}. Nothing was changed. If this is another installation, give it its own records volume. If the host name really changed, set SITE_HOST_BEFORE=${remembered}.`,
    records_without_name: () =>
      `${NOT_STARTED} The records volume holds data but no installation.json, so whose records these are is not known. Nothing was changed. If they are this installation's, set SITE_HOST_BEFORE=${BEFORE_UNKNOWN}.`,
  },
  newInstallation: (host) => `New installation for ${host}. Its records are empty.`,
  renamed: (from, host) => `The records of ${from} now belong to ${host}.`,
  adopted: (host) => `The records without a host name now belong to ${host}.`,
  volume: (what, code) => `${NOT_STARTED} The ${what} cannot be used (${code}). Check that it is mounted, that user 65532 can read and write it, and that the disk is not full.`,
  closed: "An administrator exists, so there is no set-up code.",
  code: (code, host, time) =>
    [`Set-up code: ${code}`, `Printed at ${time}. Open https://${host} and enter this code to create the first administrator.`, "Each start prints a new code. Only the last one printed works."].join("\n"),
  no_answer: `${NOT_STARTED} The server did not say within 60 seconds whether set-up is open, so there is no set-up code. See the lines above.`,
  ended_before_answer: `${NOT_STARTED} The server ended before it said whether set-up is open, so there is no set-up code. See the lines above.`,
  ended_by_itself: "The server ended by itself. The container ends too.",
  would_not_stop: "The server did not stop in time and was ended by force.",
  unexpected: (code) => `The server stops: an unexpected error (${code}).`,
});
