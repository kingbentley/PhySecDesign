// The script that makes the list of common passwords (story 12.2), with small made files: it refuses a
// file that is not the pinned one and a list that is too short, saying why and writing nothing; and it
// takes and leaves out entries by its rules. Every entry here is made up.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { LAST_LINE, MINIMUM, PINNED_BLOBS, blobId, makeList, run } from "../scripts/make-common-passwords.mjs";

const folder = mkdtempSync(path.join(tmpdir(), "common-passwords-"));
after(() => rmSync(folder, { recursive: true, force: true }));

function made(name, text) {
  const file = path.join(folder, name);
  writeFileSync(file, text);
  return { file, bytes: readFileSync(file) };
}

const entry = (index) => `made up entry ${index}`;
const many = (from, count) => Array.from({ length: count }, (_, index) => entry(from + index)).join("\n") + "\n";

describe("scripts/make-common-passwords.mjs", () => {
  it("is pinned to the two files' blob ids, stops after line 755,994 and needs 10,000", () => {
    assert.deepEqual(PINNED_BLOBS, ["e5e73232c8f4f53edfe9c0fd699f415da8a336e3", "99665aeb16c221dfb9a258e39dd58fa37116cfdd"]);
    assert.deepEqual([LAST_LINE, MINIMUM], [755_994, 10_000]);
    // Git's id of an empty file.
    assert.equal(blobId(Buffer.alloc(0)), "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391");
  });

  it("stops for a file with another hash, says why and writes nothing", () => {
    const { file } = made("other.txt", many(0, 3));
    const output = path.join(folder, "out-hash.txt");
    assert.throws(() => run([file], { output }), /File 1 is not the pinned file: its blob id is [0-9a-f]{40}/);
    assert.equal(existsSync(output), false);
    // The command itself, on the committed list: a failing exit, the reason, and the list untouched.
    const list = new URL("../server/auth/common-passwords.txt", import.meta.url);
    const before = readFileSync(list);
    const script = fileURLToPath(new URL("../scripts/make-common-passwords.mjs", import.meta.url));
    const result = spawnSync(process.execPath, ["--experimental-strip-types", script, file], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /is not the pinned file/);
    assert.ok(readFileSync(list).equals(before), "the committed list is as it was");
  });

  it("stops for a fallback file with another hash, although the first file is the pinned one, and writes nothing", () => {
    const first = made("pinned-first.txt", many(0, 3));
    const second = made("other-second.txt", many(3, 3));
    const output = path.join(folder, "out-second-hash.txt");
    assert.throws(() => run([first.file, second.file], { output, pins: [blobId(first.bytes), blobId(first.bytes)], minimum: 5 }), /File 2 is not the pinned file/);
    assert.equal(existsSync(output), false);
  });

  it("stops for fewer entries that qualify than it needs, says why and writes nothing", () => {
    const { file, bytes } = made("few.txt", `${many(0, 9)}short\n`);
    const output = path.join(folder, "out-few.txt");
    assert.throws(() => run([file], { output, pins: [blobId(bytes)], minimum: 10 }), /Only 9 entries qualify, fewer than the 10 needed\. Give the fallback file as well\./);
    assert.equal(existsSync(output), false);
    const second = made("few-more.txt", many(0, 9));
    assert.throws(
      () => run([file, second.file], { output, pins: [blobId(bytes), blobId(second.bytes)], minimum: 10 }),
      /Only 9 entries qualify, fewer than the 10 needed\.$/,
    );
    assert.equal(existsSync(output), false);
  });

  it("takes the qualifying entries in the file's order, up to the last line it may read, leaving out each other kind", () => {
    const lines = [
      "Made Up Entry ONE",
      "eleven char",
      "x".repeat(129),
      "made up entry one",
      "someone@example.test",
      "http://made.up.test",
      "www.made-up-test",
      "made-up-site.com123",
      "made-up-site.net",
      "4111 1111 1111 1111",
      "4111111111111112",
      "ｆｕｌｌ ｗｉｄｔｈ entry",
      "made up with a space ",
      "made.metric entry",
      "made up entry two",
      "made up entry three",
      // The shape of a person's name or user name, and what only comes near it.
      "madeup.person",
      "Madeup_Person",
      "élodie.ébauche",
      "madeup.person.again",
      "madeup.person1",
      "madeup-person entry",
      "madeup..persona",
      ".madeupperson",
    ];
    const bytes = Buffer.concat([Buffer.from(lines.join("\r\n") + "\r\n"), Buffer.from([0xff, 0xfe, 0x0a]), Buffer.from("never reached entry\n")]);
    const { entries, files, addedByHand } = makeList([bytes], { pins: [blobId(bytes)], lastLine: 100, minimum: 1 });
    assert.deepEqual(entries, [
      "made up entry one", "4111111111111112", "full width entry", "made up with a space ", "made.metric entry",
      "made up entry two", "made up entry three", "madeup.person.again", "madeup.person1", "madeup-person entry",
      "madeup..persona", ".madeupperson", "never reached entry", "passwordpassword",
    ]);
    assert.equal(addedByHand, true);
    assert.deepEqual(files, [{ read: 26, notUtf8: 1, tooShort: 1, tooLong: 1, alreadyTaken: 1, hasAt: 1, webAddress: 4, cardNumber: 1, nameShape: 3, taken: 13, lastLineTaken: 26 }]);
    // The last line it may read is read; nothing after it is, although it would qualify.
    const stopped = makeList([bytes], { pins: [blobId(bytes)], lastLine: 11, minimum: 1 });
    assert.deepEqual(stopped.entries, ["made up entry one", "4111111111111112", "passwordpassword"]);
    assert.deepEqual([stopped.files[0].read, stopped.files[0].lastLineTaken], [11, 11]);
  });

  it("reads the fallback only when the first file gives fewer than the minimum, and writes one entry a line", () => {
    const first = made("first.txt", `${many(0, 3)}passwordpassword\n`);
    const second = made("second.txt", many(2, 5));
    const pins = [blobId(first.bytes), blobId(second.bytes)];
    const output = path.join(folder, "out.txt");
    const result = run([first.file, second.file], { output, pins, minimum: 7 });
    assert.deepEqual(result.files.map((counts) => [counts.taken, counts.alreadyTaken]), [[4, 0], [3, 1]]);
    assert.equal(result.addedByHand, false);
    assert.equal(readFileSync(output, "utf8"), `${[entry(0), entry(1), entry(2), "passwordpassword", entry(3), entry(4), entry(5)].join("\n")}\n`);
    assert.equal(makeList([first.bytes, second.bytes], { pins, minimum: 4 }).files.length, 1);
  });
});
