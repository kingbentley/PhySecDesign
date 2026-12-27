import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:net";
import test from "node:test";
import { setImmediate as turn } from "node:timers/promises";
import setup, { PORT_VARIABLE, standInPort } from "../server-tests/email-stand-in.mjs";

// The server tests' stand-in email service (story 1.17, D-18) as it starts: no port the server would not
// accept as a stand-in's (it would then send to the real service), and nothing left listening when it fails.

/** Runs `work` with the port variable set to `value`, then puts it back. */
async function withPort(value, work) {
  const before = process.env[PORT_VARIABLE];
  if (value === undefined) delete process.env[PORT_VARIABLE];
  else process.env[PORT_VARIABLE] = value;
  try {
    return await work();
  } finally {
    if (before === undefined) delete process.env[PORT_VARIABLE];
    else process.env[PORT_VARIABLE] = before;
  }
}

const listeners = () => process.getActiveResourcesInfo().filter((name) => name === "TCPServerWrap").length;

test("a port is plain digits, 1 to 65535", async () => {
  for (const [value, port] of [["1", 1], ["8788", 8788], ["65535", 65535]]) assert.equal(await withPort(value, standInPort), port);
});

test("any other preset value stops set-up, and nothing is left listening", async () => {
  const before = listeners();
  for (const value of [undefined, "", "0", "08788", "8788.0", " 8788", "8788 ", "8788\n", "+8788", "-1", "1e3", "0x2254", "65536", "123456", "port"]) {
    await withPort(value, async () => {
      assert.throws(standInPort, /must be a port/, JSON.stringify(value));
      await assert.rejects(setup(), /must be a port/, JSON.stringify(value));
    });
  }
  assert.equal(listeners(), before);
});

test("a port already taken fails set-up and closes the second stand-in too", async () => {
  const taken = createServer().listen(0, "127.0.0.1");
  await once(taken, "listening");
  try {
    const before = listeners();
    await withPort(String(taken.address().port), () => assert.rejects(setup(), { code: "EADDRINUSE" }));
    // A closed listener is taken off the list in a later turn; an open one never is.
    for (let turns = 0; turns < 10 && listeners() > before; turns += 1) await turn();
    assert.equal(listeners(), before);
  } finally {
    taken.close();
    await once(taken, "close");
  }
});
