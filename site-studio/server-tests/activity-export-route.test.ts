import { runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { ActivityAppend } from "../server/installation/activityLog";
import type { Installation } from "../server/installation/Installation";
import { exportActivity } from "../src/admin/activityExport.js";
import { readActivity } from "../src/admin/activityClient.js";
import { gateAdministrator, get, type GateBrowser } from "./signin-helpers";

// The CSV export through the real read route (story 1.14, spec 5; D-11, D-16; criterion 16, with
// criterion 10's filters): the page's own `exportActivity` and `readActivity`, with a fetcher that
// sends each read through the router as the signed-in administrator, find an entry dated five years
// back, written in the object through `activityLog.ts`'s `append` (D-16, as spec 1's route test), in
// the file with its UTC time, under no filter and under a `from` five years and a day back. Every name
// is made up for the test.

const DAY = 24 * 60 * 60 * 1000;

/** Five calendar years before `at`. */
function fiveYearsBefore(at: number): number {
  const date = new Date(at);
  date.setUTCFullYear(date.getUTCFullYear() - 5);
  return date.getTime();
}

function rename(who: GateBrowser, to: string): ActivityAppend {
  return { kind: "name_changed", actor: { kind: "account", id: who.accountId, name: who.name, email: who.email, via: null }, detail: { from: who.name, to } };
}

/** Appends `entry` at `at` in the object, in one step, as a caller's step would. */
function appendAt(who: GateBrowser, entry: ActivityAppend, at: number): Promise<number> {
  return runInDurableObject(who.installed.stub, (instance: Installation, state) => state.storage.transactionSync(() => instance.activityLog.append(entry, at)));
}

/** The page's read, each request sent through the router with the administrator's cookies; records each read's URL. */
function readerAs(who: GateBrowser, urls: string[]) {
  const fetcher = (url: RequestInfo | URL) => {
    urls.push(String(url));
    return get(who.installed.env, String(url), { cookies: who.cookies });
  };
  return (filters: Record<string, string>, before: string | null, options: { limit: number; signal?: AbortSignal }) =>
    readActivity(filters, before, { ...options, fetcher });
}

describe("the CSV export through the read route (criterion 16)", { timeout: 120_000 }, () => {
  it("Old entry through the route: an entry five years old is in the file with its UTC time, with no filter and with from five years and a day back", async () => {
    const admin = await gateAdministrator("activity:export-old");
    const now = Date.now();
    const old = fiveYearsBefore(now);
    await appendAt(admin, rename(admin, "Long ago"), old);
    const oldTime = new Date(old).toISOString().replace(/\.\d{3}Z$/, "Z");

    for (const filters of [{}, { from: new Date(old - DAY).toISOString() }]) {
      const urls: string[] = [];
      const result = await exportActivity(filters, readerAs(admin, urls), () => {});
      expect(result.kind, JSON.stringify(filters)).toBe("done");
      if (result.kind !== "done") return;
      const rows = result.file.slice(1).split("\r\n");
      expect(rows, JSON.stringify(filters)).toContain(`${oldTime},${oldTime},${admin.name},,Name changed,From ${admin.name} to Long ago.,,,,,1,`);
      // Every read carried the filters and the export's page size (criterion 10).
      expect(urls.length).toBeGreaterThan(0);
      for (const url of urls) {
        const query = new URL(url, "https://example.invalid").searchParams;
        expect(query.get("limit")).toBe("500");
        expect(query.get("from")).toBe("from" in filters ? filters.from : null);
      }
    }
  });

  it("Paging through the route (supporting criterion 17, review round 1): 1,001 entries read in three reads of 500 with the route's own cursor, each entry once", async () => {
    const admin = await gateAdministrator("activity:export-pages");
    const base = Date.now() - 60 * 60 * 1000;
    await runInDurableObject(admin.installed.stub, (instance: Installation, state) =>
      state.storage.transactionSync(() => {
        for (let n = 0; n < 1001; n += 1) instance.activityLog.append(rename(admin, `Paged ${n}`), base + n * 1000);
      }),
    );
    const urls: string[] = [];
    const progress: number[] = [];
    // From the first appended entry on, and before the set-up sign-ins (on the real clock).
    const filters = { from: new Date(base).toISOString(), to: new Date(base + 1001 * 1000).toISOString() };
    const result = await exportActivity(filters, readerAs(admin, urls), (count: number) => progress.push(count));
    expect(result.kind).toBe("done");
    if (result.kind !== "done") return;
    expect(result.count).toBe(1001);
    expect(progress).toEqual([500, 1000, 1001]);
    const befores = urls.map((url) => new URL(url, "https://example.invalid").searchParams.get("before"));
    expect(befores[0]).toBeNull();
    expect(befores.slice(1).every((before) => before !== null)).toBe(true);
    expect(new Set(befores).size).toBe(3);
    const rows = result.file.slice(1).split("\r\n").slice(1, -1);
    expect(rows).toHaveLength(1001);
    const named = rows.map((row) => /to Paged (\d+)\.,/.exec(row)?.[1]);
    // Newest first, each entry once and in its place, across both page boundaries: "1000" down to "0"
    // (pull request 26, review round 1: two rows swapped at a boundary fail this).
    expect(named).toEqual(Array.from({ length: 1001 }, (_, index) => String(1000 - index)));
  });
});
