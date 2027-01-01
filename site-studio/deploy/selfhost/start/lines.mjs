// What the start prints (story 2.21). Short, plain lines that say what to do. None holds a secret value, but
// for the set-up code's own lines.
import { BEFORE_UNKNOWN } from "./settings.mjs";

const AUTHORITY = "authorities/mail-authority.pem";
const AUTHORITY_FAULTS = {
  link_outside: () => "is a link to a file outside the folder authorities/, which the server cannot follow. Copy the file itself there",
  not_a_file: () => "is not a file",
  too_large: () => "is larger than 1 MiB, so it is not what it should be",
  not_readable: () => `cannot be read by user 65532, which the server runs as. Let it read the file and open the folder: chmod 644 ${AUTHORITY} && chmod 755 authorities`,
  unreadable: (code) => `cannot be read (${code})`,
  closed_folder: () => `cannot be looked for: the folder authorities/ is closed to user 65532, which the server runs as. Open it: chmod 755 authorities`,
  holds_key: () => "holds a private key. Put your authority's certificate there, without any key",
  no_certificate: () => "holds no certificate in PEM form (-----BEGIN CERTIFICATE-----)",
  bad_certificate: () => "holds a certificate that cannot be read",
};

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
  mailAuthority: ({ fault, code }) => `${NOT_STARTED} ${AUTHORITY} ${AUTHORITY_FAULTS[fault](code)}.`,
  mailAuthorityAlone: `${NOT_STARTED} ${AUTHORITY} is there and PRIVATE_MAIL_SERVER is not set. Set it to your mail server's address, or remove the file.`,
  mailConfiguration: `${NOT_STARTED} The configuration in the image does not hold what PRIVATE_MAIL_SERVER turns on. Build the image again.`,
  mailServer: (address, certificates) =>
    `PRIVATE_MAIL_SERVER is set: this installation may also connect to ${address.split("/")[0]}, on any port${certificates ? `, and trusts ${AUTHORITY} as well` : ""}.`,
  inUse: `${NOT_STARTED} Another container is using these records. Stop it first. Only one server can use a records volume.`,
  noVolume: (folder) =>
    `${NOT_STARTED} No volume is mounted at ${folder}, so the records would go with the container. Give one, with docker run: --volume site-survey-records:${folder}`,
  folderMounted: (folder) =>
    `${NOT_STARTED} ${folder} is mounted by itself, so another server could be using the same records. Mount the whole records volume at its parent folder and nothing inside it.`,
  temporary: (code) =>
    `${NOT_STARTED} /tmp cannot be written (${code}). A container with a read-only file system needs a memory folder there, with docker run: --tmpfs /tmp`,
  lockFile: (what) => `${NOT_STARTED} The file lock on the ${what} is not a plain file. Remove it and start again.`,
  socketInUse: `${NOT_STARTED} Another container is using the socket folder. Give each installation its own socket volume.`,
  records: {
    no_records_here: (host, before) =>
      `${NOT_STARTED} No records ${before === BEFORE_UNKNOWN ? "" : `of ${before} `}are here; nothing was changed. Stop these containers with: docker compose down. For a change of the host name, then set COMPOSE_PROJECT_NAME in .env to the earlier project's name (docker volume ls shows it before _records). For a new installation, remove SITE_HOST_BEFORE from .env.`,
    record_unreadable: () => `${NOT_STARTED} installation.json on the records volume cannot be read as a host name. Nothing was changed. Restore the file, or write {"host":"your host name"} in it, with "setUp":true when set-up was completed here: {"host":"your host name","setUp":true}.`,
    other_installation: (host, remembered) =>
      `${NOT_STARTED} These records belong to ${remembered}, and SITE_HOST is ${host}. Nothing was changed. If this is another installation, give it its own records volume (with Docker Compose, remove a COMPOSE_PROJECT_NAME copied into its .env; where the two host names differ only in where their dots stand, give it a COMPOSE_PROJECT_NAME of its own, or another host name; then run docker compose up -d in the first installation's folder, and after that here). If the host name really changed, set SITE_HOST_BEFORE=${remembered}.`,
    records_without_name: () =>
      `${NOT_STARTED} The records volume holds data but no installation.json, so whose records these are is not known. Nothing was changed. If they are this installation's, set SITE_HOST_BEFORE=${BEFORE_UNKNOWN}.`,
    records_outside_folder: () =>
      `${NOT_STARTED} The records volume holds data but no installation.json, and nothing in its folder do/, where the records belong. Nothing was changed. If this data is this installation's records, move it into do/ while no server runs; otherwise give this installation a new volume.`,
  },
  newInstallation: (host) => `New installation for ${host}. Its records are empty.`,
  renamed: (from, host) => `The records of ${from} now belong to ${host}. Now remove SITE_HOST_BEFORE.`,
  adopted: (host) => `The records without a host name now belong to ${host}. Now remove SITE_HOST_BEFORE.`,
  beforeNotNeeded: "SITE_HOST_BEFORE is set and not needed. Remove it: left set, it would let records be taken over later without a question.",
  emptyRecords: (host) => `The records of ${host} are empty.`,
  records_missing:
    "The server did not start. Set-up was completed on this installation, and now the records say that there is no administrator: records are missing from the volume. No set-up code was made and nothing was given out. Before anything else, copy the volume as it is: opening damaged records can change them. Then restore the volume with all its files, the -wal ones too, copied while the server is stopped, or begin with a new volume.",
  note_failed: (code) =>
    `Set-up is complete, but that could not be written to installation.json on the records volume (${code}). The server goes on and tries again.`,
  volume: (what, code) => `${NOT_STARTED} The ${what} cannot be used (${code}). Check that it is mounted, that user 65532 can read and write it, and that the disk is not full.`,
  closed: "An administrator exists, so there is no set-up code.",
  code: (code, address, time) =>
    [`Set-up code: ${code}`, `Printed at ${time}. Open https://${address} and enter this code to create the first administrator.`, "Each start prints a new code. Only the last one printed works."].join("\n"),
  no_answer: `${NOT_STARTED} The server did not say within 60 seconds whether set-up is open, so there is no set-up code. See the lines above.`,
  ended_before_answer: `${NOT_STARTED} The server ended before it said whether set-up is open, so there is no set-up code. See the lines above.`,
  ended_by_itself: "The server ended by itself. The container ends too.",
  would_not_stop: "The server did not stop in time and was ended by force.",
  unexpected: (code) => `The server stops: an unexpected error (${code}).`,
});
