// The Activity page's CSV export (story 1.14, spec 5; D-11, D-16, D-19; criteria 10, 15 and 16,
// supporting 17): the formula guard, then RFC 4180 quoting, cell by cell; the file (a byte-order
// mark, wording.md's header row, CRLF line ends, times in ISO 8601 UTC with seconds); the paging
// through the read, 500 entries a request, cursor after cursor until `next` is null, with the
// filters taken when the export starts; a refusal or an abort stopping it with nothing to save; and
// the read itself passing the export's limit and its signal to `fetch`. Every test is named after its
// row of the spec's I/O matrix. Every name and email is made up for the test.
import assert from "node:assert/strict";
import { register } from "node:module";
import { describe, test } from "node:test";

// shared/activity.ts imports shared/accounts without an extension, as the bundler and workerd resolve
// it, so a relative import that is not found is resolved to the same path with `.ts` (the hook
// activity-describe.test.mjs uses).
const hook = `export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || specifier.endsWith(".ts")) throw error;
    return nextResolve(specifier + ".ts", context);
  }
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);
const { ACTIVITY_READ_MAX, NETWORK_ADDRESS_NOT_KNOWN, activityEntry } = await import("../shared/activity.ts");
const { ACTIVITY_CSV_HEADER, ACTIVITY_EXPORT_PAGE_SIZE, csvCell, csvFile, csvRow, exportActivity, exportFileName } = await import("../src/admin/activityExport.js");
const { ACTIVITY_URL, exportFailedText, exportedText, exportingText, readActivity } = await import("../src/admin/activityClient.js");

const BOM = "\uFEFF";
const CRLF = "\r\n";
const HEADER = "Time (UTC),Last time (UTC),Who,Via,What,Detail,Account,Account's email,Project,Network address,Count,Marks";

/** A failure entry from a network address not known, naming two accounts, raised twice after its first. */
const failure = {
  id: 2,
  at: "2026-12-09T14:03:22.123Z",
  lastAt: "2026-12-09T14:03:50.000Z",
  kind: "signin_failed",
  actor: { kind: "network", id: null, name: null, email: null, via: null },
  subject: null,
  project: null,
  networkAddress: "unknown",
  count: 3,
  detail: { reasons: { wrong_password: 2, unknown_address: 1 }, otherAccounts: 0 },
  accounts: [
    { id: "acct-ann", name: "Ann Able", email: "ann@harbourside.example", count: 1 },
    { id: "acct-bob", name: "=Bob", email: "bob@harbourside.example", count: 1 },
  ],
};
const failureRow = "2026-12-09T14:03:22Z,2026-12-09T14:03:50Z,Network address not known,,Failed sign-in,"
  + "\"3 failed: wrong password ×2, unknown address ×1. Accounts tried: Ann Able (ann@harbourside.example) ×1, =Bob (bob@harbourside.example) ×1. 3 attempts, the last at 2026-12-09T14:03:50Z.\","
  + "Ann Able; '=Bob,ann@harbourside.example; bob@harbourside.example,,Network address not known,3,Failed";

/** A reset link issued through Administration by an agent of an account whose name begins with `@`, with a project. */
const resetLink = {
  id: 1,
  at: "2026-12-09T14:00:00.000Z",
  lastAt: "2026-12-09T14:00:00.000Z",
  kind: "reset_link_issued",
  actor: { kind: "account", id: "acct-dana", name: "@Dana Admin", email: "dana@harbourside.example", via: { tokenId: "token-1", tokenName: "survey bot" } },
  subject: { id: "acct-sam", name: "Sam \"Ace\" Smith", email: "sam@harbourside.example" },
  project: { id: "proj-1", name: "Harbour, North" },
  networkAddress: null,
  count: 1,
  detail: { expiresAt: "2026-12-16T14:00:00.000Z", viaAdministration: true },
  accounts: [],
};
const resetLinkRow = "2026-12-09T14:00:00Z,2026-12-09T14:00:00Z,'@Dana Admin via agent survey bot,survey bot,Reset link issued,"
  + "\"Account: Sam \"\"Ace\"\" Smith (sam@harbourside.example). Expires 2026-12-16T14:00:00Z.\","
  + "\"Sam \"\"Ace\"\" Smith\",sam@harbourside.example,\"Harbour, North\",,1,Administrative change";

/** `name_changed` entries one second apart, newest first, numbered from `from` to `to`. */
function entries(from, to) {
  const base = Date.parse("2026-12-09T14:03:22.000Z");
  return Array.from({ length: to - from + 1 }, (_, index) => {
    const id = from + index;
    const at = new Date(base - id * 1000).toISOString();
    return {
      id, at, lastAt: at, kind: "name_changed",
      actor: { kind: "account", id: "acct-mock", name: "Mocked Actor", email: "mocked@harbourside.example", via: null },
      subject: null, project: null, networkAddress: null, count: 1, detail: { from: `Old ${id}`, to: `New ${id}` }, accounts: [],
    };
  });
}

/**
 * A reader answering `pages` in turn, as `readActivity` answers (`{ kind: 'entries', entries, next }`),
 * recording each call's filters, cursor and options.
 */
function pagedReader(pages) {
  const calls = [];
  const read = async (filters, before, options) => {
    calls.push({ filters: { ...filters }, before, options });
    const page = pages[calls.length - 1];
    if (!page) throw new Error(`no page ${calls.length}`);
    return typeof page === "function" ? page(options) : page;
  };
  return { read, calls };
}

const lines = (file) => file.slice(BOM.length).split(CRLF);

describe("Guard (criterion 15): a cell beginning =, +, -, @, a tab or a carriage return gets an apostrophe", () => {
  test("the first six are prefixed with ', and a = later in the cell changes nothing", () => {
    assert.equal(csvCell("=SUM(A1:A2)"), "'=SUM(A1:A2)");
    assert.equal(csvCell("+1"), "'+1");
    assert.equal(csvCell("-1"), "'-1");
    assert.equal(csvCell("@here"), "'@here");
    assert.equal(csvCell("\tcmd"), "'\tcmd");
    // A carriage return is a line break too: guarded, then quoted.
    assert.equal(csvCell("\rcmd"), "\"'\rcmd\"");
    assert.equal(csvCell("a=b"), "a=b");
    assert.equal(csvCell("Ann Able"), "Ann Able");
  });

  test("an empty cell, a missing value and a number are written as text", () => {
    assert.equal(csvCell(""), "");
    assert.equal(csvCell(null), "");
    assert.equal(csvCell(undefined), "");
    assert.equal(csvCell(3), "3");
  });
});

describe("Quoting (RFC 4180): a comma, a quote or a line break makes a quoted cell, its quotes doubled", () => {
  test("each is quoted", () => {
    assert.equal(csvCell("a,b"), "\"a,b\"");
    assert.equal(csvCell("say \"hi\""), "\"say \"\"hi\"\"\"");
    assert.equal(csvCell("one\ntwo"), "\"one\ntwo\"");
    assert.equal(csvCell("one\r\ntwo"), "\"one\r\ntwo\"");
  });

  test("a row joins its cells with commas and ends with CRLF", () => {
    assert.equal(csvRow(["a", "b,c", "=d"]), "a,\"b,c\",'=d\r\n");
  });
});

describe("Guard then quote: the apostrophe goes inside the quotes", () => {
  test("=1,2 is \"'=1,2\"", () => {
    assert.equal(csvCell("=1,2"), "\"'=1,2\"");
    assert.equal(csvCell("-\"x\""), "\"'-\"\"x\"\"\"");
  });
});

/**
 * A small reader that splits on `delimiter`: a quote opens a quoted field only at a field's start, `""`
 * is a quote inside one, and a line break ends a record outside quotes. Answers the records' cells.
 */
function parseDelimited(text, delimiter) {
  const records = [[""]];
  let quoted = false;
  let atStart = true;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    const cells = records[records.length - 1];
    if (quoted) {
      if (c !== "\"") cells[cells.length - 1] += c;
      else if (text[i + 1] === "\"") cells[cells.length - 1] += text[(i += 1)];
      else quoted = false;
    } else if (c === "\"" && atStart) {
      quoted = true;
      atStart = false;
    } else if (c === delimiter) {
      cells.push("");
      atStart = true;
    } else if (c === "\r" || c === "\n") {
      if (c === "\r" && text[i + 1] === "\n") i += 1;
      records.push([""]);
      atStart = true;
    } else {
      cells[cells.length - 1] += c;
      atStart = false;
    }
  }
  return records;
}

/** The cells a spreadsheet splitting on `;` would take for formulas: after white space and quotes, `=`, `+`, `-` or `@`. */
const formulaCells = (text) => parseDelimited(text, ";").flat().filter((cell) => /^[\s"]*[=+\-@]/.test(cell));

/** The values a name or a note could hold to start a cell of its own in a reader that splits on `;`. */
const HOSTILE = [
  "=1+1", "x;=1+1", "x; =1+1", "x;\t-2", "x;\"=1+1", "x;\"\"+1", "x; \" \" @a", ";=a", "x\n=1", "x\r=1", "x\r\n@a", "x\n \"-1", "a,b;=c", ";;+1",
  "x;", "x;\"", "x\"", "\"", ";\"", "\"=x", "a;\u00a0=x", "semi ; colon", "Ann Able",
];

describe("A reader that splits on \";\" (SCRUM-345): no cell it gives begins as a formula", () => {
  test("hostile names, two joined accounts among them, over a whole file", () => {
    for (const first of HOSTILE) {
      for (const second of HOSTILE) {
        const entry = {
          ...failure,
          actor: { kind: "account", id: "a", name: first, email: "a@harbourside.example", via: { tokenId: "t", tokenName: second } },
          project: { id: "p", name: first },
          accounts: [{ id: "a", name: first, email: "a@harbourside.example", count: 1 }, { id: "b", name: second, email: "b@harbourside.example", count: 1 }],
        };
        const file = csvFile([entry, entry]).slice(BOM.length);
        assert.deepEqual(formulaCells(file), [], JSON.stringify([first, second]));
      }
    }
  });

  test("random values in every column but the time: no formula cell, and a comma reader gets each value back apart from the guard's apostrophes", () => {
    const ALPHABET = [";", "\"", ",", "\n", "\r", "\t", " ", "=", "+", "-", "@", "a", ";", "\""];
    // A fixed sequence, so a failure is the same every run.
    let seed = 7;
    const random = (n) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    const value = () => Array.from({ length: random(8) }, () => ALPHABET[random(ALPHABET.length)]).join("");
    for (let round = 0; round < 5000; round += 1) {
      const rows = [0, 1].map(() => ["2026-12-09T14:03:22Z", value(), value(), value()]);
      const text = rows.map(csvRow).join("");
      assert.deepEqual(formulaCells(text), [], JSON.stringify(rows));
      const read = parseDelimited(text, ",").slice(0, rows.length);
      assert.deepEqual(read.map((cells) => cells.map((cell) => cell.replaceAll("'", ""))), rows, JSON.stringify(rows));
    }
  });

  test("the apostrophe goes before the formula character, inside the quotes", () => {
    assert.equal(csvCell("x;=1"), "x;'=1");
    assert.equal(csvCell("Ann Able; =Bob"), "Ann Able; '=Bob");
    assert.equal(csvCell("x;\"=1"), "\"x;\"\"'=1\"");
    assert.equal(csvCell("x\n=1"), "\"x\n'=1\"");
    assert.equal(csvCell("a;b=c"), "a;b=c");
    assert.equal(csvCell("2026-12-09T14:03:22Z"), "2026-12-09T14:03:22Z");
    assert.equal(csvCell("Jo; - Smith"), "Jo; '- Smith");
  });
});

describe("File: a byte-order mark, wording.md's header row, a row an entry, CRLF line ends", () => {
  test("the entries are real read answers", () => {
    for (const entry of [failure, resetLink]) assert.equal(activityEntry.safeParse(entry).success, true, entry.kind);
  });

  test("two entries make the mark, the header and two rows, each line ended by CRLF and no bare line feed", () => {
    const file = csvFile([failure, resetLink]);
    assert.equal(file.startsWith(BOM), true, "the file begins with the byte-order mark");
    assert.equal(file.indexOf(BOM, 1), -1, "one byte-order mark");
    assert.equal(ACTIVITY_CSV_HEADER.join(","), HEADER);
    assert.equal(file, `${BOM}${HEADER}${CRLF}${failureRow}${CRLF}${resetLinkRow}${CRLF}`);
    assert.equal(/[^\r]\n/.test(file), false, "every line feed follows a carriage return");
  });

  test("each column carries its value: times in UTC with seconds, the named accounts joined by \"; \", the network address, the count and the marks", () => {
    const [, row] = lines(csvFile([failure]));
    assert.equal(row, failureRow);
    const [, second] = lines(csvFile([resetLink]));
    assert.equal(second, resetLinkRow);
  });

  test("a second step not completed (SCRUM-345) reads in the file as on the page", () => {
    const abandoned = { ...failure, networkAddress: "192.0.2.7", count: 1, lastAt: failure.at, detail: { reasons: { second_step_not_completed: 1 }, otherAccounts: 0 }, accounts: [failure.accounts[0]] };
    assert.equal(activityEntry.safeParse(abandoned).success, true);
    const [, row] = lines(csvFile([abandoned]));
    assert.equal(row.includes("1 failed: second step not completed after a correct password ×1. Accounts tried: Ann Able (ann@harbourside.example) ×1."), true, row);
  });

  test("a network address is written as it is; an entry with none leaves the cell empty; an unknown entry has its own words", () => {
    const signedIn = { ...entries(1, 1)[0], kind: "signed_in", networkAddress: "192.0.2.7", detail: { method: "password" } };
    const unknown = { ...entries(2, 2)[0], kind: "unknown", detail: null };
    const [, a, b] = lines(csvFile([signedIn, unknown]));
    assert.equal(a.split(",")[9], "192.0.2.7");
    assert.equal(b, "2026-12-09T14:03:20Z,2026-12-09T14:03:20Z,Mocked Actor,,Unknown entry,Recorded by a later version of the software.,,,,,1,");
  });

  test("A token's name with =, a quote, a comma and right-to-left text (story 1.19, D-19): Who has the words, Via the name, both safe in the file", () => {
    const via = (tokenName) => csvFile([{ ...resetLink, actor: { ...resetLink.actor, name: "Dana", via: { tokenId: "token-1", tokenName } } }]);
    assert.equal(lines(via("=SUM(A1:A2)"))[1].startsWith("2026-12-09T14:00:00Z,2026-12-09T14:00:00Z,Dana via agent =SUM(A1:A2),'=SUM(A1:A2),"), true);
    const name = '=1, "\u05E9\u05DC\u05D5\u05DD"';
    const doubled = name.replaceAll('"', '""');
    assert.equal(lines(via(name))[1].startsWith(`2026-12-09T14:00:00Z,2026-12-09T14:00:00Z,"Dana via agent ${doubled}","'${doubled}",`), true);
    // A person's own action leaves Via empty.
    assert.equal(lines(csvFile(entries(1, 1)))[1].split(",").slice(2, 4).join("|"), "Mocked Actor|");
  });

  test("the whole-story review's new sentences reach the Detail cell from shared/activity.ts (#4, #5), and the export's shared values are shared/activity.ts's (#14)", () => {
    const many = { ...failure, networkAddress: "192.0.2.7", detail: { ...failure.detail, otherAccounts: 4 } };
    const one = { ...failure, networkAddress: "192.0.2.7", detail: { ...failure.detail, otherAccounts: 1 } };
    const recovered = {
      ...resetLink,
      kind: "admin_recovery_used",
      actor: { kind: "code_holder", id: null, name: null, email: null, via: null },
      networkAddress: "192.0.2.7",
      detail: { twoStepReset: false, resetLinkCancelled: true },
    };
    for (const entry of [many, one, recovered]) assert.equal(activityEntry.safeParse(entry).success, true, entry.kind);
    const [, a, b, c] = lines(csvFile([many, one, recovered]));
    assert.match(a, /×1; and 4 more failures on other accounts\. 3 attempts/);
    assert.match(b, /×1; and 1 more failure on another account\. 3 attempts/);
    assert.ok(c.includes(",Administrator access recovered,\"Account: Sam \"\"Ace\"\" Smith (sam@harbourside.example). Password set. Every session ended. Their unused reset link was cancelled. From 192.0.2.7.\","), c);
    assert.equal(ACTIVITY_EXPORT_PAGE_SIZE, ACTIVITY_READ_MAX);
    // The Network address cell (the export's own use of the words) and the Who cell (describeEntry's).
    const [, unknownAddress] = lines(csvFile([failure]));
    assert.ok(unknownAddress.startsWith(`2026-12-09T14:03:22Z,2026-12-09T14:03:50Z,${NETWORK_ADDRESS_NOT_KNOWN},`), unknownAddress);
    assert.ok(unknownAddress.endsWith(`,${NETWORK_ADDRESS_NOT_KNOWN},3,Failed`), unknownAddress);
  });

  test("no entries make the mark and the header alone", () => {
    assert.equal(csvFile([]), `${BOM}${HEADER}${CRLF}`);
  });
});

describe("Old entry (criterion 16): an entry dated five years back is exported with its UTC time", () => {
  test("its Time cell is its ISO 8601 UTC instant with seconds", () => {
    const old = new Date(Date.UTC(2021, 11, 9, 8, 7, 6, 500)).toISOString();
    const [entry] = entries(1, 1);
    const [, row] = lines(csvFile([{ ...entry, at: old, lastAt: old }]));
    assert.equal(row.startsWith("2021-12-09T08:07:06Z,2021-12-09T08:07:06Z,"), true, row);
  });
});

describe("Paging (supporting criterion 17): 500 entries a request, cursor after cursor, until next is null", () => {
  test("a reader answering 500, 500 and 37 entries gives 1,037 rows, three reads with the cursor, and progress 500, 1000, 1037", async () => {
    const first = entries(1, 500);
    const second = entries(501, 1000);
    const third = entries(1001, 1037);
    const { read, calls } = pagedReader([
      { kind: "entries", entries: first, next: "c1" },
      { kind: "entries", entries: second, next: "c2" },
      { kind: "entries", entries: third, next: null },
    ]);
    const progress = [];
    const result = await exportActivity({}, read, (count) => progress.push(count));
    assert.equal(result.kind, "done");
    assert.equal(result.count, 1037);
    assert.deepEqual(calls.map((call) => call.before), [null, "c1", "c2"]);
    assert.deepEqual(calls.map((call) => call.options.limit), [500, 500, 500]);
    assert.equal(ACTIVITY_EXPORT_PAGE_SIZE, 500);
    assert.deepEqual(progress, [500, 1000, 1037]);
    const fileLines = lines(result.file);
    assert.equal(fileLines.length, 1 + 1037 + 1, "the header, 1,037 rows and the empty text after the last CRLF");
    assert.equal(fileLines[0], HEADER);
    assert.equal(fileLines[1037].includes("From Old 1037 to New 1037."), true);
    assert.equal(fileLines.at(-1), "");
    assert.equal(result.file, csvFile([...first, ...second, ...third]));
  });

  test("a next that does not move on stops the export as failed, never reading forever", async () => {
    const { read, calls } = pagedReader([
      { kind: "entries", entries: entries(1, 2), next: "same" },
      { kind: "entries", entries: entries(3, 4), next: "same" },
      { kind: "entries", entries: [], next: "other" },
    ]);
    const result = await exportActivity({}, read, () => {});
    assert.equal(result.kind, "failed");
    assert.equal(calls.length, 2);
    const empty = pagedReader([{ kind: "entries", entries: [], next: "c1" }]);
    assert.equal((await exportActivity({}, empty.read, () => {})).kind, "failed");
    assert.equal(empty.calls.length, 1);
  });
});

describe("Filters (criterion 10): every read carries the filters applied when the export starts", () => {
  test("applied person and kind are on every read", async () => {
    const applied = { person: "acct-ann", group: "sign_in_failures" };
    const { read, calls } = pagedReader([
      { kind: "entries", entries: entries(1, 500), next: "c1" },
      { kind: "entries", entries: entries(501, 502), next: null },
    ]);
    await exportActivity(applied, read, () => {});
    assert.deepEqual(calls.map((call) => call.filters), [applied, applied]);
  });

  test("Agent actions only is on every read, the second page's too (story 1.19, D-19)", async () => {
    const sent = [];
    const fetcher = async (url) => {
      const query = new URL(url, "https://example.invalid").searchParams;
      sent.push([query.get("agents"), query.get("before")]);
      const id = sent.length;
      return Response.json({ entries: entries(id, id), next: id === 1 ? "1765289002000.1" : null });
    };
    const result = await exportActivity({ agents: true }, (filters, before, options) => readActivity(filters, before, { ...options, fetcher }), () => {});
    assert.equal(result.kind, "done");
    assert.deepEqual(sent, [["true", null], ["true", "1765289002000.1"]]);
  });
});

describe("Snapshot: filters changed during an export do not reach its later reads", () => {
  test("the object the page applies again is not the one the export reads with", async () => {
    const applied = { person: "acct-ann" };
    let changeFilters;
    const { read, calls } = pagedReader([
      () => { changeFilters(); return { kind: "entries", entries: entries(1, 500), next: "c1" }; },
      { kind: "entries", entries: entries(501, 502), next: null },
    ]);
    changeFilters = () => { applied.person = "acct-bob"; applied.group = "accounts"; };
    const result = await exportActivity(applied, read, () => {});
    assert.equal(result.kind, "done");
    assert.deepEqual(calls.map((call) => call.filters), [{ person: "acct-ann" }, { person: "acct-ann" }]);
  });
});

describe("Failure: a refused read stops the export with nothing to save, and its message", () => {
  test("the second read refused: two reads, no file, the read's outcome", async () => {
    const refused = { kind: "refused", message: "Only an administrator can do this." };
    const { read, calls } = pagedReader([
      { kind: "entries", entries: entries(1, 500), next: "c1" },
      refused,
      { kind: "entries", entries: entries(501, 502), next: null },
    ]);
    const progress = [];
    const result = await exportActivity({}, read, (count) => progress.push(count));
    assert.deepEqual(result, { kind: "failed", outcome: refused });
    assert.equal(calls.length, 2);
    assert.deepEqual(progress, [500]);
    assert.equal("file" in result, false, "nothing to save");
  });

  test("the status lines are wording.md's: the read's message, or the no-answer sentence", () => {
    assert.equal(exportFailedText({ kind: "refused", message: "Only an administrator can do this." }), "The export stopped: Only an administrator can do this. Nothing was saved.");
    assert.equal(exportFailedText({ kind: "signedOut", message: "Sign in to continue." }), "The export stopped: Sign in to continue. Nothing was saved.");
    const noAnswer = "The export stopped: Activity could not be loaded. Check the connection and try again. Nothing was saved.";
    assert.equal(exportFailedText({ kind: "noAnswer" }), noAnswer);
    assert.equal(exportFailedText({ kind: "failed" }), noAnswer);
    assert.equal(exportFailedText({ kind: "invalidInput" }), "The export stopped: The filters could not be used. Clear them and try again. Nothing was saved.");
    assert.equal(exportFailedText({ kind: "adminOnly" }), "The export stopped: Only an administrator can do this. Nothing was saved.");
    // A lost session's own line, when the session read gives one, takes the refusal's place.
    assert.equal(exportFailedText({ kind: "signedOut", message: "Sign in to continue." }, "Your session could not be checked."), "The export stopped: Your session could not be checked. Nothing was saved.");
    assert.equal(exportFailedText({ kind: "accountChanged" }), noAnswer);
    assert.equal(exportingText(1037), "Exporting… 1,037 entries");
    assert.equal(exportedText(1037), "Exported 1,037 entries.");
    // The singulars (wording.md's amendment of 2026-12-10, whole-story review #3).
    assert.equal(exportingText(1), "Exporting… 1 entry");
    assert.equal(exportedText(1), "Exported 1 entry.");
    assert.equal(exportingText(0), "Exporting… 0 entries");
    assert.equal(exportedText(0), "Exported 0 entries.");
  });
});

describe("Cancel: an abort after one read stops the export as cancelled", () => {
  test("aborted after the first read: no second read, cancelled, no file", async () => {
    const controller = new AbortController();
    const { read, calls } = pagedReader([
      () => { controller.abort(); return { kind: "entries", entries: entries(1, 500), next: "c1" }; },
      { kind: "entries", entries: entries(501, 502), next: null },
    ]);
    const result = await exportActivity({}, read, () => {}, controller.signal);
    assert.deepEqual(result, { kind: "cancelled" });
    assert.equal(calls.length, 1);
  });

  test("an export whose signal has already fired reads nothing", async () => {
    const controller = new AbortController();
    controller.abort();
    const { read, calls } = pagedReader([{ kind: "entries", entries: [], next: null }]);
    assert.deepEqual(await exportActivity({}, read, () => {}, controller.signal), { kind: "cancelled" });
    assert.equal(calls.length, 0);
  });
});

describe("Abort: Cancel during a read aborts the request, and reads as cancelled, never failed", () => {
  test("the signal reaches the read; the read answers no answer on the abort; the export is cancelled", async () => {
    const controller = new AbortController();
    const { read, calls } = pagedReader([
      (options) => new Promise((resolve) => options.signal.addEventListener("abort", () => resolve({ kind: "noAnswer" }))),
    ]);
    const running = exportActivity({}, read, () => {}, controller.signal);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls[0].options.signal, controller.signal);
    controller.abort();
    assert.deepEqual(await running, { kind: "cancelled" });
  });

  test("readActivity passes the export's limit and aborts fetch when its signal fires, answering at once", async () => {
    const controller = new AbortController();
    let seen;
    const fetcher = (url, init) => {
      seen = { url, signal: init.signal };
      return new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
    };
    const reading = readActivity({ person: "acct-ann" }, "c1", { fetcher, limit: 500, signal: controller.signal, loadRules: async () => ({ activityReadReply: { safeParse: () => ({ success: false }) } }) });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(seen.url, `${ACTIVITY_URL}?person=acct-ann&before=c1&limit=500`);
    assert.equal(seen.signal.aborted, false);
    controller.abort();
    assert.equal(seen.signal.aborted, true, "the request is aborted");
    assert.deepEqual(await reading, { kind: "noAnswer" });
  });

  test("readActivity with a signal that has already fired sends nothing it waits on", async () => {
    const controller = new AbortController();
    controller.abort();
    let aborted;
    const fetcher = (_url, init) => { aborted = init.signal.aborted; return Promise.reject(new DOMException("aborted", "AbortError")); };
    assert.deepEqual(await readActivity({}, null, { fetcher, signal: controller.signal, loadRules: async () => ({}) }), { kind: "noAnswer" });
    assert.equal(aborted, true);
  });
});

describe("File name: activity-log-‹YYYY-MM-DD›.csv in the viewer's date", () => {
  test("the viewer's calendar date, zero-padded", () => {
    assert.equal(exportFileName(new Date(2026, 11, 9, 23, 59)), "activity-log-2026-12-09.csv");
    assert.equal(exportFileName(new Date(2027, 0, 1, 0, 0)), "activity-log-2027-01-01.csv");
  });
});
