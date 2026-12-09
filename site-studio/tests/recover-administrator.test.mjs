// The administrator recovery command (story 1.13, spec 1; D-1, D-2, D-3, D-15), with Wrangler
// replaced by a stand-in `spawn`. Codes are made at run time from fixed or real random bytes and
// are never written to a file.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
  childEnvironment,
  DEPLOYMENT_KEY_ENV,
  SETUP_CODE_ALPHABET,
  wranglerSpawn,
} from "../scripts/deploy-cloudflare.mjs";
import {
  ADMIN_RECOVERY_LIFE_MS,
  ADMIN_RECOVERY_SECRET,
  createRecoverActions,
  generateRecoveryCode,
  isLightlyValidEmail,
  normaliseEmail,
  parseRecoverArgs,
  RECOVER_LINES,
  recoveryCodeHash,
  runRecover,
} from "../scripts/recover-administrator.mjs";
import {
  isLightlyValidEmail as sharedIsLightlyValidEmail,
  normaliseEmail as sharedNormaliseEmail,
  normaliseSetupCode,
} from "../shared/setup.ts";

const ROOT = "/repo";
const T = Date.UTC(2026, 11, 7, 14, 5, 30);
const CODE_PATTERN = new RegExp(`^[${SETUP_CODE_ALPHABET}]{4}(-[${SETUP_CODE_ALPHABET}]{4}){5}$`);
/** The expiry's local time, built from the Date's local getters, independently of formatTime. */
const LOCAL_EXPIRY = (() => {
  const d = new Date(T + 3_600_000);
  const p = (v) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
})();
const LISTED = JSON.stringify([{ name: "DEPLOYMENT_KEY", type: "secret_text" }, { name: "SETUP_CODE", type: "secret_text" }]);

/**
 * A stand-in `spawn` that records each child's command, arguments, options and standard input.
 * A listing writes `listOutput` to standard output; each child ends with `closeCode(args)`
 * (default 0), where `args` are Wrangler's own arguments.
 */
function fakeSpawn({ listOutput = LISTED, closeCode = () => 0 } = {}) {
  const children = [];
  const spawnImpl = (command, args, options) => {
    const record = { command, args, options, input: undefined };
    children.push(record);
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stdin = new EventEmitter();
    child.stdin.end = (value) => { record.input = value; };
    setImmediate(() => {
      if (args[1] === "secret" && args[2] === "list") child.stdout.emit("data", Buffer.from(listOutput));
      child.emit("close", closeCode(args.slice(1)));
    });
    return child;
  };
  return { children, spawn: spawnImpl };
}

/** One run of the command against the stand-in, with every printed line in one ordered log. */
async function run(argv, { fake = fakeSpawn(), env = { PATH: "/bin" }, random, now = () => T } = {}) {
  const lines = [];
  const actions = createRecoverActions(ROOT, { env, spawnImpl: fake.spawn });
  const exitCode = await runRecover({
    argv,
    ...actions,
    print: (line) => lines.push({ stream: "out", line }),
    printError: (line) => lines.push({ stream: "err", line }),
    ...(random ? { random } : {}),
    now,
  });
  return { exitCode, lines, text: lines.map((entry) => entry.line), children: fake.children, env };
}

/** Fixed random bytes: 0, 1, 2, … so the code is the alphabet's first 24 symbols. */
const counting = (n) => Buffer.from(Array.from({ length: n }, (_, index) => index));

const ARGS = ["--email", "  Admin@Example.COM ", "--name", "site-studio-test"];

function printedCode(text) {
  const line = text.find((entry) => entry.startsWith("Administrator recovery code for "));
  return line?.slice(line.lastIndexOf(" ") + 1);
}

describe("issuing a code", () => {
  it("puts only the four keys on Wrangler's standard input, then prints the lines in order", async () => {
    const result = await run([...ARGS, "--url", "https://survey.example.com"], { random: counting });
    assert.equal(result.exitCode, 0);
    const [list, put] = result.children;
    assert.equal(result.children.length, 2);
    assert.deepEqual(list.args.slice(1), ["secret", "list", "--name", "site-studio-test", "--format", "json"]);
    assert.deepEqual(put.args.slice(1), ["secret", "put", ADMIN_RECOVERY_SECRET, "--name", "site-studio-test"]);
    const value = JSON.parse(put.input);
    assert.deepEqual(Object.keys(value), ["v", "email", "codeHash", "expiresAt"]);
    assert.equal(value.v, 1);
    assert.equal(value.email, "admin@example.com");
    assert.equal(value.expiresAt, T + 3_600_000);
    assert.match(value.codeHash, /^[0-9a-f]{64}$/);
    assert.equal(put.input, JSON.stringify({ v: 1, email: "admin@example.com", codeHash: value.codeHash, expiresAt: T + 3_600_000 }));

    const code = printedCode(result.text);
    assert.equal(code, "ABCD-EFGH-JKLM-NPQR-STUV-WXYZ");
    const expected = createHash("sha256").update(normaliseSetupCode(code)).digest("hex");
    assert.equal(value.codeHash, expected, "the hash is of the printed code, normalised");
    assert.ok(!put.input.includes(normaliseSetupCode(code)), "the code itself is not in the secret");

    assert.deepEqual(result.text, [
      RECOVER_LINES.oneAtATime,
      RECOVER_LINES.making("admin@example.com", "site-studio-test"),
      "",
      `Administrator recovery code for admin@example.com: ${code}`,
      "",
      `It works once, until ${LOCAL_EXPIRY} (2026-12-07 15:05 UTC).`,
      "Open https://survey.example.com/recover and enter it there.",
      RECOVER_LINES.wait,
      RECOVER_LINES.once,
    ]);
    assert.ok(result.lines.every((entry) => entry.stream === "out"));
  });

  it("takes the issue instant just before the put and sets the expiry an hour later (criterion 12)", async () => {
    const reads = [];
    const fake = fakeSpawn();
    const result = await run(ARGS, {
      fake,
      now: () => {
        reads.push(fake.children.length);
        return T;
      },
    });
    assert.equal(result.exitCode, 0);
    assert.deepEqual(reads, [1], "the clock is read once, after the listing and before the put");
    assert.equal(JSON.parse(result.children[1].input).expiresAt, T + ADMIN_RECOVERY_LIFE_MS);
    assert.equal(ADMIN_RECOVERY_LIFE_MS, 3_600_000);
    const expiry = result.text.find((line) => line.startsWith("It works once"));
    assert.equal(expiry, `It works once, until ${LOCAL_EXPIRY} (2026-12-07 15:05 UTC).`);
  });

  it("without --url points to the installation's address in general", async () => {
    const result = await run(ARGS);
    assert.equal(result.exitCode, 0);
    assert.ok(result.text.includes("Open your installation's address followed by /recover and enter it there."));
    assert.ok(!result.text.some((line) => line.includes("https://")));
  });

  it("names the Worker in the list, the put and the Making line", async () => {
    const result = await run(["--email", "a@b.example", "--name", "w"]);
    assert.equal(result.exitCode, 0);
    assert.deepEqual(result.children.map((child) => child.args.slice(1)), [
      ["secret", "list", "--name", "w", "--format", "json"],
      ["secret", "put", "ADMIN_RECOVERY", "--name", "w"],
    ]);
    assert.equal(result.text[1], "Making an administrator recovery code for a@b.example on the Worker w.");
  });
});

describe("the code's form (criterion 13, D-2)", () => {
  it("is 24 symbols of the alphabet, one per random byte (byte & 31), in six groups of four", async () => {
    const asked = [];
    const bytes = Buffer.from(Array.from({ length: 24 }, (_, index) => (index * 37 + 200) % 256));
    const code = generateRecoveryCode((n) => {
      asked.push(n);
      return bytes;
    });
    assert.deepEqual(asked, [24]);
    assert.equal(code, [...bytes].map((byte) => SETUP_CODE_ALPHABET[byte & 31]).join(""));
    const result = await run(ARGS, { random: () => bytes });
    assert.match(printedCode(result.text), CODE_PATTERN);
    assert.equal(normaliseSetupCode(printedCode(result.text)), code);
  });

  it("hashes the normalised form, so lower case, spaces and dashes give the same hash", () => {
    const code = generateRecoveryCode();
    assert.equal(code.length, 24);
    const hash = createHash("sha256").update(code).digest("hex");
    // Compared as booleans so that a failure never prints the run-time code or its hash.
    assert.ok(recoveryCodeHash(code) === hash, "the hash is of the code");
    assert.ok(recoveryCodeHash(code.toLowerCase().replace(/(.{4})/g, "$1 - ")) === hash, "case, spaces and dashes do not change the hash");
  });
});

describe("the hash's normalisation is normaliseSetupCode's", () => {
  it("gives the SHA-256 of normaliseSetupCode(x) for every spelling", () => {
    for (const input of [
      "abcd-efgh-jkmn",
      "ABCD EFGH JKMN",
      "ABCD\tEFGH\nJKMN",
      "ABCD\u2010EFGH\u2011JKMN\u2012PQRS\u2013TUVW\u2014XYZ2\u20153456",
      "ABCD\u2212EFGH",
      "ABCD\u00a0EFGH",
      " abcd - efgh ",
    ]) {
      const expected = createHash("sha256").update(normaliseSetupCode(input), "utf8").digest("hex");
      assert.ok(recoveryCodeHash(input) === expected, JSON.stringify(input));
    }
  });
});

describe("a failed put", () => {
  it("prints no code, prints the put-failed line and exits 1", async () => {
    const fake = fakeSpawn({ closeCode: (args) => (args[1] === "put" ? 1 : 0) });
    const result = await run(ARGS, { fake, random: counting });
    assert.equal(result.exitCode, 1);
    assert.equal(result.children.length, 2);
    assert.deepEqual(result.text, [
      RECOVER_LINES.oneAtATime,
      RECOVER_LINES.making("admin@example.com", "site-studio-test"),
      RECOVER_LINES.putFailed,
    ]);
    assert.ok(!result.text.some((line) => line.includes("ABCD")), "no code is printed");
  });

  it("prints no code when Wrangler cannot be started for the put", async () => {
    const fake = fakeSpawn();
    const spawnImpl = (command, args, options) => {
      if (args[2] !== "put") return fake.spawn(command, args, options);
      const child = new EventEmitter();
      child.stdout = new EventEmitter();
      child.stdin = new EventEmitter();
      child.stdin.end = () => {};
      setImmediate(() => child.emit("error", new Error("spawn ENOENT")));
      return child;
    };
    const result = await run(ARGS, { fake: { children: fake.children, spawn: spawnImpl }, random: counting });
    assert.equal(result.exitCode, 1);
    assert.equal(result.text.at(-1), RECOVER_LINES.putFailed);
    assert.equal(printedCode(result.text), undefined);
  });
});

describe("the options", () => {
  const usageOnly = (result) => {
    assert.equal(result.exitCode, 1);
    assert.equal(result.children.length, 0, "Wrangler is not called");
    assert.deepEqual(result.text, [RECOVER_LINES.oneAtATime, RECOVER_LINES.usage]);
  };

  for (const [label, argv] of [
    ["no --email", ["--name", "w"]],
    ["an invalid email", ["--email", "not-an-address", "--name", "w"]],
    ["an email with a space inside", ["--email", "a b@example.com", "--name", "w"]],
    ["an email ending in a dot", ["--email", "a@example.com.", "--name", "w"]],
    ["no --name", ["--email", "a@example.com"]],
    ["an empty --name", ["--email", "a@example.com", "--name", ""]],
    ["a blank --name", ["--email", "a@example.com", "--name", "   "]],
    ["a --name with spaces around it", ["--email", "a@example.com", "--name", " w "]],
    ["a --name starting with -", ["--email", "a@example.com", "--name=-h"]],
    ["an empty --name=", ["--email", "a@example.com", "--name="]],
    ["a repeated --email", ["--email", "a@example.com", "--email", "b@example.com", "--name", "w"]],
    ["a repeated --email in both forms", ["--email=a@example.com", "--email", "a@example.com", "--name", "w"]],
    ["--email with no value before --name", ["--email", "--name", "w"]],
    ["--name with no value at the end", ["--email", "a@example.com", "--name"]],
    ["an unknown --foo", ["--email", "a@example.com", "--name", "w", "--foo", "x"]],
    ["a bare word", ["--email", "a@example.com", "--name", "w", "extra"]],
    ["an http --url", ["--email", "a@example.com", "--name", "w", "--url", "http://x.example"]],
    ["a --url that is not an address", ["--email", "a@example.com", "--name", "w", "--url", "x.example"]],
    ["a repeated --url", ["--email", "a@example.com", "--name", "w", "--url", "https://x.example", "--url=https://y.example"]],
    ["nothing at all", []],
  ]) {
    it(`refuses ${label} with the usage line, calling no Wrangler`, async () => {
      usageOnly(await run(argv));
    });
  }

  it("accepts --x=v and --x v", () => {
    assert.deepEqual(parseRecoverArgs(["--email=A@Example.com", "--name", "w"]), { email: "a@example.com", name: "w", url: undefined });
    assert.deepEqual(parseRecoverArgs(["--name=w", "--email", "a@example.com", "--url=https://x.example/"]), { email: "a@example.com", name: "w", url: "https://x.example" });
    assert.deepEqual(parseRecoverArgs(["--email", "a@example.com", "--name", "w", "--url", "https://x.example"]), { email: "a@example.com", name: "w", url: "https://x.example" });
  });

  it("runs with the --x=v form end to end", async () => {
    const result = await run(["--email=a@example.com", "--name=w", "--url=https://x.example"]);
    assert.equal(result.exitCode, 0);
    assert.ok(result.text.includes("Open https://x.example/recover and enter it there."));
  });
});

describe("the listing fails (whole-story review #9)", () => {
  const listingFailed = "The secrets of the Worker site-studio-test could not be listed, so no code was made. Nothing was changed. Check that Wrangler is signed in to the account that holds this Worker, and the --name you gave.";
  for (const [label, fakeOptions] of [
    ["Wrangler exits with an error", { closeCode: (args) => (args[1] === "list" ? 1 : 0) }],
    ["Wrangler prints no list", { listOutput: "[WARNING] You are not logged in.\n" }],
  ]) {
    it(`prints its own line, not the not-an-installation line, when ${label}`, async () => {
      const result = await run(ARGS, { fake: fakeSpawn(fakeOptions), random: () => assert.fail("no code is generated") });
      assert.equal(result.exitCode, 1);
      assert.equal(result.children.length, 1, "only the listing ran");
      assert.deepEqual(result.lines, [{ stream: "out", line: RECOVER_LINES.oneAtATime }, { stream: "err", line: RECOVER_LINES.listingFailed("site-studio-test") }]);
      assert.equal(result.text[1], listingFailed);
    });
  }

  it("with a listSecrets that throws: the listing line, no code generated, the clock unread, nothing put", async () => {
    const lines = [];
    let put = 0;
    const exitCode = await runRecover({
      argv: ARGS,
      listSecrets: async () => {
        throw new Error("Not logged in.");
      },
      putSecret: async () => {
        put += 1;
      },
      print: (line) => lines.push(line),
      printError: (line) => lines.push(line),
      random: () => assert.fail("no code is generated"),
      now: () => assert.fail("the clock is not read"),
    });
    assert.equal(exitCode, 1);
    assert.equal(put, 0);
    assert.deepEqual(lines, [RECOVER_LINES.oneAtATime, listingFailed]);
    assert.notEqual(listingFailed, RECOVER_LINES.notInstallation("site-studio-test"));
  });
});

describe("not an installation", () => {
  for (const [label, fakeOptions] of [
    ["the Worker has no deployment key", { listOutput: JSON.stringify([{ name: "SETUP_CODE", type: "secret_text" }]) }],
    ["the Worker has no secrets", { listOutput: "[]" }],
  ]) {
    it(`stops with no code generated or put when ${label}`, async () => {
      let generated = 0;
      let clockRead = 0;
      const result = await run(ARGS, {
        fake: fakeSpawn(fakeOptions),
        random: (n) => {
          generated += 1;
          return randomBytes(n);
        },
        now: () => {
          clockRead += 1;
          return T;
        },
      });
      assert.equal(result.exitCode, 1);
      assert.equal(generated, 0, "no code is generated");
      assert.equal(clockRead, 0);
      assert.equal(result.children.length, 1, "only the listing ran");
      assert.deepEqual(result.text, [RECOVER_LINES.oneAtATime, RECOVER_LINES.notInstallation("site-studio-test")]);
      assert.equal(result.text[1], "The Worker site-studio-test could not be checked, or has no deployment key, so it is not a Site Survey Design installation. Nothing was changed. Check the --name you gave.");
    });
  }
});

describe("secrets kept out (criterion 2, D-1)", () => {
  it("passes the code in no argument or environment of Wrangler, and the child's environment is childEnvironment(env)", async () => {
    const env = { PATH: "/bin", [DEPLOYMENT_KEY_ENV]: "a-deployment-key-placeholder", site_survey_deployment_key: "lower" };
    const result = await run(ARGS, { env });
    const code = normaliseSetupCode(printedCode(result.text));
    for (const child of result.children) {
      const expected = wranglerSpawn(ROOT, child.args.slice(1));
      assert.equal(child.command, expected.command);
      assert.deepEqual(child.args, expected.args);
      assert.equal(child.options.shell, false);
      assert.deepEqual(child.options.env, childEnvironment(env));
      assert.ok(!(DEPLOYMENT_KEY_ENV in child.options.env));
      const seen = JSON.stringify([child.args, child.options.env]);
      assert.ok(!seen.includes(code), "the code is in no argument or environment variable");
      assert.ok(!seen.includes(printedCode(result.text)));
    }
    assert.equal(result.children[0].input, undefined, "the listing gets no input");
    assert.equal(result.children[0].options.stdio[0], "inherit", "the listing reads no piped input");
    assert.equal(result.children[0].options.stdio[1], "pipe", "the listing's output is captured");
    assert.equal(result.children[1].options.stdio[0], "pipe", "the put's value goes on standard input");
    assert.ok(!result.children[1].input.includes(code));
  });
});

describe("twice", () => {
  it("gives two different codes and hashes, and the later run a later expiry", async () => {
    let clock = T;
    const now = () => clock;
    const first = await run(ARGS, { now });
    clock += 5_000;
    const second = await run(ARGS, { now });
    const a = JSON.parse(first.children[1].input);
    const b = JSON.parse(second.children[1].input);
    // Compared as booleans so that a failure never prints the run-time codes or hashes.
    assert.ok(printedCode(first.text) !== printedCode(second.text), "two different codes");
    assert.ok(a.codeHash !== b.codeHash, "two different hashes");
    assert.ok(b.expiresAt > a.expiresAt);
  });
});

describe("the email rules copy", () => {
  const TABLE = [
    "admin@example.com",
    "  Admin@Example.COM  ",
    "ADMIN@INTRANET",
    "a@b",
    "a@b.",
    "a@.b",
    "@example.com",
    "a@",
    "a@@b.example",
    "a b@example.com",
    "a@b c.example",
    "a\u0007@example.com",
    "\tadmin@example.com\n",
    "élodie@exemple.fr",
    "ÉLODIE@EXEMPLE.FR",
    "😀@example.com",
    "",
    "   ",
    "plainaddress",
    `${"a".repeat(240)}@example.com`,
    `${"a".repeat(242)}@example.com`,
    `${"😀".repeat(242)}@example.com`,
    "a@b.example.",
    "first.last+tag@sub.example.co.uk",
  ];

  it("normalises and checks every input exactly as shared/setup.ts does", () => {
    for (const input of TABLE) {
      const normalised = normaliseEmail(input);
      assert.equal(normalised, sharedNormaliseEmail(input), JSON.stringify(input));
      assert.equal(isLightlyValidEmail(normalised), sharedIsLightlyValidEmail(normalised), JSON.stringify(input));
      assert.equal(isLightlyValidEmail(input), sharedIsLightlyValidEmail(input), JSON.stringify(input));
    }
  });
});

describe("the generator stays in scripts/", () => {
  it("no file under server/, shared/ or src/ imports the recovery command", () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    const offenders = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(m?[jt]sx?)$/.test(entry.name) && readFileSync(full, "utf8").includes("recover-administrator")) offenders.push(full);
      }
    };
    for (const dir of ["server", "shared", "src"]) walk(path.join(root, dir));
    assert.deepEqual(offenders, []);
  });
});

describe("running the script directly", () => {
  it("with no arguments exits 1 with the header on stdout and the usage line on stderr, reaching no Wrangler", () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    const result = spawnSync(process.execPath, ["scripts/recover-administrator.mjs"], { cwd: root, encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.equal(result.stdout.replace(/\r?\n$/, ""), RECOVER_LINES.oneAtATime);
    assert.equal(result.stderr.replace(/\r?\n$/, ""), RECOVER_LINES.usage);
  });
});

describe("the command's README section (D-15)", () => {
  it("is present, gives the command line and uses placeholders only", () => {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    const readme = readFileSync(path.join(root, "README.md"), "utf8");
    const start = readme.indexOf("## When the only administrator is locked out");
    assert.notEqual(start, -1);
    const next = readme.indexOf("\n## ", start + 1);
    const section = readme.slice(start, next === -1 ? undefined : next);
    assert.match(section, /^    npm run recover:cloudflare -- --email ‹address› --name ‹worker›$/m);
    assert.match(section, /wrangler secret delete ADMIN_RECOVERY --name ‹worker›/);
    assert.match(section, /administrator recovery code/);
    assert.doesNotMatch(section, new RegExp(`[${SETUP_CODE_ALPHABET}]{4}(-[${SETUP_CODE_ALPHABET}]{4}){5}`), "no code");
    assert.doesNotMatch(section, /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i, "no real email address");
  });
});
