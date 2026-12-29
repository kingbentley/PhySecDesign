// The change log of a shared project, read from the test server's own store (every-control.spec.mjs, access-lost.spec.mjs).
// Kept out of any *.spec.mjs file.
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { expect } from "@playwright/test";

const LOCAL = join(dirname(fileURLToPath(import.meta.url)), ".local");

/**
 * The change log of the project `id`, read from the test server's own store: each entry's changes, in their order; with
 * `whole`, each entry with everything it holds, who made it among it.
 */
export function logOf(id, { whole = false } = {}) {
  let file;
  // The server holds the file and may be writing to it as it is read: a reading waits for the lock.
  const open = (path) => {
    const database = new DatabaseSync(path, { readOnly: true });
    database.exec("PRAGMA busy_timeout = 10000");
    return database;
  };
  return () => {
    if (!file) {
      for (const entry of readdirSync(LOCAL, { recursive: true })) {
        if (!entry.includes("ProjectRoom") || !entry.endsWith(".sqlite") || entry.endsWith("metadata.sqlite")) continue;
        const database = open(join(LOCAL, entry));
        try {
          if (database.prepare("SELECT 1 FROM project WHERE project_id = ?").get(id)) file = join(LOCAL, entry);
        } finally {
          database.close();
        }
      }
      expect(file, "the project's own store").toBeTruthy();
    }
    const database = open(file);
    try {
      return whole ? database.prepare("SELECT * FROM change_log ORDER BY id").all()
        : database.prepare("SELECT changes FROM change_log ORDER BY id").all().map(({ changes }) => JSON.parse(changes));
    } finally {
      database.close();
    }
  };
}
