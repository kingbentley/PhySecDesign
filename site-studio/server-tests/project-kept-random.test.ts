import { describe, expect, it } from "vitest";
import { NO_ANSWER } from "../src/admin/postJson.js";
import { KEPT_PREFIX, parseKept, purgeKept, removeKept, writeKept } from "../src/account/keptEdits.js";
import { createPageAccount } from "../src/account/pageAccount.js";
import { changeOutcome, createItemQueue } from "../src/projects/projectChanges.js";
import { sharedProjectModel } from "../src/projects/sharedProject.js";
import { ITEM_KINDS, withPutBack, withTakenIn } from "../src/sync/itemKinds.js";
import { createTypedValues } from "../src/sync/typedValues.js";
import { REASONS } from "../src/sync/unsavedReasons.js";
import { editsToKeep } from "../src/sync/unsavedWork.js";
import { BUILDING, asRead, FLOOR, POINTS, PROJECT, SERVER_TIME, nameOf, refused, settled, wallOf, type Barrier, type Body, type Project } from "./save-queue-helpers";

// Another account at random (version 6 story 2.3, story 5; INV-1, INV-2, INV-3, INV-4): two tabs of one person, "A",
// with the queue, the typed values, the storage form and the state machine as the page has them; a browser whose session
// is A's, another person's, "B", or nobody's; sign-outs that the other tab hears of; storage that works, throws, is full
// or keeps nothing; replies that are lost or come late; readings of the session that are answered out of turn; and a
// colleague who changes and deletes. The same seed makes the same run.
//
// What is checked: a page that has read B's session is covered or gone, also when it is then told to show B; every request
// names A; a page covered by B's session is uncovered only by a reading that found A; every edit is on the page, in an
// entry of A's or in the store; no entry is written after a sign-out that no reading sent since has answered; an entry
// holds only what the form names: a version that the person saw, the store's height at it, why the edit is not saved as
// the page's list says it, a deletion not saved only of an item deleted on the page and on it again, and of the sendings
// every one that may have been saved or may still arrive, and no other than one made on that version and not answered.

const RUNS = 1500;
const STEPS = 90;
const [A, B] = ["account-a", "account-b"];
/** A wall's identifier: a UUID, as the page takes a reply for one it cannot read without it. */
const wall = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
type Who = typeof A | typeof B | null;

const randomFrom = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

interface Stored { version: number; height: number; name: string }
interface Edit { item: string; id: string; action: string; deletionNotSaved?: boolean; version: number | null; values?: Record<string, unknown>; sent: (Record<string, unknown> | null)[]; base?: { height: number }; why?: string; typed?: { text: string }[] }
/** The refusals that say a request was not made, whatever was sent before it. */
const NOT_MADE = ["item_exists", "item_not_found", "item_changed"];
/** What the page's list says of an edit that someone else has changed or deleted, by the reason an entry gives for it. */
const OUTDATED_LINES = new Map((["changed", "changedSince", "deleted", "deletedSince", "used"] as const).map((why) => [REASONS[why], why]));
const codeOf = (reply: unknown) => (reply as { body?: { error?: { code?: string } } } | undefined)?.body?.error?.code;

async function run(seed: number, tally: Record<string, number>) {
  const random = randomFrom(seed);
  const pick = <T>(of: readonly T[]) => of[Math.floor(random() * of.length)]!;
  const log: string[] = [];
  const said = (what: string) => `seed ${seed}: ${what}\n${log.slice(-60).join("\n")}`;
  const count = (what: string) => { tally[what] = (tally[what] ?? 0) + 1; };

  // The project's store.
  const store = new Map<string, Stored>();
  /** Every height that each item has had in the store. */
  const history = new Set<string>();
  /** The height of each item at each of its versions. */
  const heights = new Map<string, number>();
  const used = new Set<string>();
  const replies = new Map<string, unknown>();
  let typedNumber = 10;
  const put = (id: string, value: Stored) => { store.set(id, value); used.add(id); history.add(`${id} ${value.height}`); heights.set(`${id}@${value.version}`, value.height); };
  for (const [n, id] of [wall(1), wall(2), wall(3)].entries()) put(id, { version: 1, height: 3 + n, name: `Wall ${n}` });
  /** The walls added on a page. */
  const additions = new Set<string>();
  const saved = (id: string) => { const { version, height, name } = store.get(id)!; const wall = wallOf(id, version, name); return { ...wall, values: { ...wall.values, height } }; };
  const items = () => [...store.keys()].map(saved);
  const contents = () => ({ id: PROJECT, name: "Plant of nobody", serverTime: SERVER_TIME, buildings: [{ id: BUILDING, version: 1, name: nameOf("Building A") }], floors: [{ id: FLOOR, version: 1, name: nameOf("Ground floor"), buildingId: BUILDING }], items: items() });

  /** What the store makes of a request that carried the session of `cookie`. */
  function apply(body: Body, cookie: Who) {
    if (cookie === null) return refused("not_signed_in");
    if (body.accountId !== cookie) return refused("account_changed");
    const before = replies.get(body.operationId);
    if (before) return before;
    const [change] = body.changes;
    const now = store.get(change.id);
    const values = change.values as { height?: number; name?: string } | undefined;
    const answer = { status: 200, body: { buildings: [], floors: [], items: [] as unknown[], deleted: [] as unknown[] } };
    if (change.action === "add") {
      if (used.has(change.id)) return refused("item_exists");
      put(change.id, { version: 1, height: values!.height!, name: values!.name! });
    } else if (!now) return refused("item_not_found");
    else if (now.version !== change.version) return refused("item_changed");
    else if (change.action === "delete") {
      store.delete(change.id);
      answer.body.deleted.push({ item: change.item, id: change.id });
    } else put(change.id, { version: now.version + 1, height: values!.height ?? now.height, name: values!.name ?? now.name });
    if (change.action !== "delete") answer.body.items.push(saved(change.id));
    replies.set(body.operationId, answer);
    return answer;
  }

  // The browser.
  let cookie: Who = A;
  const data = new Map<string, string>();
  let mode = "ok";
  const storage = {
    get length() { return data.size; },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem(key: string, value: string) {
      if (mode === "throws") throw new Error("denied");
      if (mode === "full") { data.set(key, value.slice(0, 20)); throw new Error("full"); }
      if (mode === "keeps nothing") return;
      data.set(key, value);
    },
    removeItem: (key: string) => void data.delete(key),
  };
  /** The entries of A's that have been removed by A's own sign-out. */
  let signOuts = 0;

  function open(who: string) {
    /** What the person last made of each item on this page: a height, a text that is no number, or its deletion. */
    const wanted = new Map<string, number | string>();
    /** The versions of each item that the person has seen. */
    const seen = new Set<string>([...store].map(([id, { version }]) => `${id}@${version}`));
    const requests: { body: Body; sentAs: Who; reply?: unknown; isDone: boolean }[] = [];
    let lost: { body: Body; sentAs: Who }[] = [];
    let readings: { answer: Who; mark: number; turn: number; isQueues?: boolean; settle?: (answer: unknown) => void }[] = [];
    let waits: (() => void)[] = [];
    let turn = 0;
    /** What the last reading that was taken found. */
    let found: Who = A;
    /** Signed out elsewhere, and no reading sent since has found A. */
    let isSignedOut = false;
    let signedOutAt = 0;
    /** What was wrong inside a call of the machine's. */
    const wrong: string[] = [];
    /** How each item not saved stands, as the list was last told. */
    let rows: { id: string; reason?: string }[] = [];
    /** The items deleted on this page. */
    const removed = new Set<string>();
    /** The walls that an addition with no answer has put in the store. */
    const arrivedLate = new Set<string>();
    let isClosed = false;
    const fields = new Map<string, { field: object; text: string }>();

    const queue = createItemQueue({
      contents: contents(),
      accountId: A,
      later: (run: () => void) => void waits.push(run),
      clock: { now: () => Date.parse(SERVER_TIME), guess: () => Date.parse(SERVER_TIME), set: () => {} },
      ask: (body: Body) => new Promise((resolve) => {
        expect(body.accountId, said("a request names another account")).toBe(A);
        const request = { body, sentAs: cookie, isDone: false, reply: undefined as unknown };
        requests.push(request);
        Object.defineProperty(request, "resolve", { value: resolve });
      }),
      look: async (floors: string[]) => asRead(cookie === null ? { kind: "signedOut", message: "Signed out." } : cookie === B ? { kind: "failed", otherAccount: true } : { kind: "found", project: { ...contents(), role: "editor" } }, floors),
      session: () => new Promise((resolve) => { readings.push({ answer: cookie, mark: machine.mark(), turn: 0, isQueues: true, settle: resolve }); }),
      onSignedOut: (reason: string) => new Promise((resolve) => { read(resolve as never, reason); }),
      onStates: (states: typeof rows) => { rows = states; },
      onPutBack: (back: never) => { project = withPutBack(project as never, back) as unknown as Project; void queue.take(project); },
      onTakeIn: (taken: { id: string }[]) => {
        for (const { id } of taken) { const now = store.get(id); if (now) seen.add(`${id}@${now.version}`); wanted.delete(id); }
        project = withTakenIn(project as never, taken as never) as unknown as Project;
        void queue.take(project);
      },
      mayEdit: () => true,
    } as never);
    let project = sharedProjectModel(contents()) as unknown as Project;
    void queue.open();
    void queue.take(project);
    const typed = createTypedValues({ mayEdit: () => true, onRows: () => {} });
    const show = (update: (barriers: Barrier[]) => Barrier[]) => {
      project = { ...project, floors: project.floors.map((floor) => ({ ...floor, barriers: update(floor.barriers) })) };
      void queue.take(project);
    };
    const barriers = () => project.floors[0]!.barriers;
    /** The field's typed text is gone, as when the field is left or its item set another way. */
    const dropField = (id: string) => {
      const held = fields.get(id);
      if (held) typed.drop(held.field);
      fields.delete(id);
    };
    const setHeight = (id: string, height: number) => { wanted.set(id, height); show((all) => all.map((one) => (one.id === id ? { ...one, height } : one))); };

    const machine = createPageAccount({
      gather() {
        queue.close();
        typed.leaveAll();
        return { projectId: PROJECT, edits: editsToKeep(queue, typed) };
      },
      keep(accountId: string, { projectId, edits }: { projectId: string; edits: Edit[] }) {
        // The machine takes anything thrown here for edits that could not be kept, so what is wrong is said by `check`.
        if (accountId !== A) wrong.push("kept under another account");
        if (isSignedOut) wrong.push("edits are written after a sign-out");
        /** Whether a reply said of the sending, sent again or not, that it was saved or was not made. */
        const settledAs = (operationId: string) => requests.filter(({ body, isDone }) => isDone && body.operationId === operationId).map(({ reply }) => ((reply as { status?: number }).status === 200 ? "saved" : NOT_MADE.includes(codeOf(reply)!) ? "not made" : null)).find(Boolean);
        // Every sending that may have been saved, or may still arrive, is kept with the edit.
        for (const { body, reply, isDone } of requests) {
          const [change] = body.changes;
          const sent = change.action === "delete" ? null : change.values!;
          const edit = edits.find(({ id }) => id === change.id);
          const couldArrive = change.action === "add" ? !used.has(change.id) : store.get(change.id)?.version === change.version;
          const isNothing = reply === NO_ANSWER || ["operation_expired", "operation_from_future"].includes(codeOf(reply)!);
          const isUnheard = isNothing && !replies.has(body.operationId) && couldArrive;
          // Made on the version that the edit is kept on; an addition makes the first.
          const isOnIt = edit && (change.action === "add" ? edit.version === null || edit.version === 1 : change.version === edit.version);
          // Saved, and the page does not know it: of an addition it knows that by the version 1 that the edit is kept on,
          // unless it found the item changed or deleted since, and cannot tell which addition it was that arrived.
          const isUnknown = change.action !== "add" || edit?.version === null || ["changedSince", "deletedSince", "used"].includes(edit?.why ?? "");
          const isMadeUnheard = Boolean(isOnIt) && isUnknown && replies.has(body.operationId) && !settledAs(body.operationId);
          if ((!isDone || isMadeUnheard || (isUnheard && edit)) && !edit?.sent.some((one) => JSON.stringify(one) === JSON.stringify(sent))) wrong.push(`a sending of ${change.id} without an answer is not kept`);
        }
        for (const edit of edits) {
          // And nothing else: each is a sending of this page's, made on that version, that was not answered as saved.
          for (const sent of edit.sent) {
            const isOne = requests.some(({ body }) => {
              const [change] = body.changes;
              return change.id === edit.id && JSON.stringify(change.action === "delete" ? null : change.values) === JSON.stringify(sent)
                && (change.action === "add" ? edit.version === null || edit.version === 1 : change.version === edit.version)
                && settledAs(body.operationId) !== "saved";
            });
            if (!isOne) wrong.push(`${edit.id} on version ${edit.version} is kept with a sending that was not made on it: ${JSON.stringify(sent)}`);
            if (sent === null) count("a deletion's sending");
          }
          // Changed by someone else before any deletion of this page's: none can arrive on the version it was made on.
          if (edit.why === "changed" && edit.sent.includes(null)) wrong.push(`${edit.id} is kept with a deletion that can no longer arrive`);
          // A deletion of an addition that is not known to have arrived has no version.
          if ((edit.action === "change" || (edit.action === "delete" && edit.version !== null)) && !seen.has(`${edit.id}@${edit.version}`)) wrong.push(`${edit.id} is kept on version ${edit.version}, which the person never saw`);
          // What the store had at the version; of an item that additions of several values were open for, only one is known.
          if (edit.base && !(edit.version === 1 && additions.has(edit.id)) && edit.base.height !== heights.get(`${edit.id}@${edit.version}`)) wrong.push(`${edit.id} is kept with a height ${edit.base.height} at version ${edit.version}`);
          const line = rows.find(({ id }) => id === edit.id)?.reason;
          const why = line === undefined ? undefined : OUTDATED_LINES.get(line);
          if (why && edit.why !== why) wrong.push(`${edit.id} is listed as ${why} and kept as ${edit.why}`);
          if (why) count("outdated");
          if (edit.deletionNotSaved) {
            count("a deletion not saved");
            if (!removed.has(edit.id) || !barriers().some((one) => one.id === edit.id)) wrong.push(`${edit.id} is kept as a deletion not saved`);
          }
        }
        const isKept = writeKept({ storage, accountId, entry: { v: 1, projectId, keptAt: Date.parse(SERVER_TIME), edits } });
        if (isKept) count("kept"); else count("not kept");
        if (isKept !== (mode === "ok")) wrong.push(`said to be ${isKept ? "" : "not "}kept by storage that ${mode}`);
        return isKept;
      },
      cover: () => { count("covered"); log.push(`${who} covered`); },
      forget: () => {},
      uncover: () => { count("uncovered"); log.push(`${who} goes on`); void queue.open(); void queue.resume(); },
      leave: () => { isClosed = true; queue.close(); log.push(`${who} leaves`); count("left"); },
    });
    machine.shows(A);

    /** The versions that the person's own change made are ones they have seen. */
    function note(answer: unknown) {
      const reply = answer as { status: number; body: { items?: { id: string; version: number }[] } };
      if (reply.status === 200) count("saved");
      if (reply.status === 200) for (const { id, version } of reply.body.items ?? []) seen.add(`${id}@${version}`);
      return reply;
    }

    /** The page reads its session; `then`, for a refusal's reading, is what the queue waits for. */
    function read(then?: (line: unknown) => void, reason?: string) {
      turn += 1;
      readings.push({ answer: cookie, mark: machine.mark(), turn, settle: then && ((answer: unknown) => then(answer === "renewed" ? "renewed" : answer === "unread" ? reason : null)) });
    }

    /** A covered page is told to show another account, which it does not take for its own. */
    function showsAnother() {
      if (!machine.isCovered() || random() >= 0.3) return;
      log.push(`${who} is told to show B`);
      machine.shows(B);
    }

    function answerReading(isFailed: boolean) {
      if (!readings.length) return;
      const reading = readings.splice(Math.floor(random() * readings.length), 1)[0]!;
      if (reading.isQueues) {
        reading.settle!(isFailed ? { kind: "unknown" } : reading.answer === null ? { kind: "signedOut" } : { kind: "signedIn", accountId: reading.answer });
        return;
      }
      const { answer, mark } = reading;
      // Every reading that found an account is told of it as it is answered, one that a newer retired too (main.jsx,
      // `readMarked`).
      if (!isFailed && answer !== null) {
        machine.saw(answer, mark);
        if (answer === A && mark === signedOutAt) isSignedOut = false;
      }
      // One that a newer reading retired changes nothing else.
      if (isFailed || reading.turn !== turn) return reading.settle?.("unread");
      log.push(`${who} reads ${answer}`);
      if (answer === null) return reading.settle?.(null);
      found = answer;
      if (answer === A) {
        machine.shows(A);
        return reading.settle?.("renewed");
      }
      machine.another(answer);
      showsAnother();
      reading.settle?.(null);
    }

    /** Answers the page's next request with `reply`, the store untouched, and lets the page take it. */
    async function answerNext(reply: unknown, id: string) {
      const request = requests.find((one) => one.reply === undefined && one.body.changes[0].id === id);
      if (!request) return undefined;
      request.reply = reply;
      await page.deliver();
      return request;
    }

    /** A request that had no answer reaches the store now. */
    function arriveNow({ body, sentAs }: { body: Body; sentAs: Who }) {
      const [{ action, id }] = body.changes;
      note(apply(body, sentAs));
      if (action === "add" && store.has(id)) arrivedLate.add(id);
    }

    const page = {
      who,
      isClosed: () => isClosed,
      isCovered: () => machine.isCovered(),
      signedOut() {
        signedOutAt += 1;
        isSignedOut = true;
        machine.signedOut();
        read();
      },
      changed: () => read(),
      answerReading,
      hasReadings: () => readings.length > 0,
      /** An item added on this page whose answer is still to come, if the store has it. */
      addedOpen: () => requests.find(({ body, isDone }) => !isDone && body.changes[0].action === "add" && store.has(body.changes[0].id))?.body.changes[0].id,
      edit(of?: string) {
        if (isClosed || machine.isCovered() || !barriers().length) return;
        const id = of !== undefined && barriers().some((one) => one.id === of) ? of : pick(barriers()).id;
        const how = of === undefined ? random() : 0;
        if (how < 0.4) {
          log.push(`${who} sets ${id} to ${typedNumber + 1}`);
          dropField(id);
          setHeight(id, (typedNumber += 1));
        } else if (how < 0.7) {
          // Typed, and the field is not left yet: a number, or half of one.
          let held = fields.get(id);
          const text = random() < 0.7 ? String((typedNumber += 1)) : `${(typedNumber += 1)}.x`;
          if (!held) fields.set(id, (held = { field: {}, text }));
          held.text = text;
          wanted.set(id, Number.isNaN(Number(text)) ? text : Number(text));
          const of = { item: "obstruction", id, floorId: FLOOR };
          const field = held;
          typed.hold(field.field, of, () => ({ field: "Height above floor", text: field.text }), () => {
            if (Number.isNaN(Number(field.text))) return;
            dropField(id);
            setHeight(id, Number(field.text));
          });
          log.push(`${who} types ${text} for ${id}`);
        } else if (how < 0.85) {
          const added = wall((typedNumber += 1));
          additions.add(added);
          log.push(`${who} adds ${added}`);
          wanted.set(added, typedNumber);
          show((all) => [...all, { id: added, name: `Wall ${added}`, kind: "wall", points: POINTS, height: typedNumber, enabled: true }]);
        } else {
          log.push(`${who} deletes ${id}`);
          dropField(id);
          wanted.set(id, "deleted");
          removed.add(id);
          show((all) => all.filter((one) => one.id !== id));
        }
      },
      /** The server answers a request, or loses it or its reply. */
      process(calm = false) {
        const request = requests.find((one) => one.reply === undefined);
        if (!request) return;
        const how = random();
        if (!calm && how < 0.1) request.reply = refused(pick(["updating", "two_step_setup_required"] as const));
        else if (!calm && how < 0.2) { request.reply = NO_ANSWER; lost.push(request); }
        // Too old, which says nothing of whether it was made: the project is read for it.
        else if (!calm && how < 0.3) {
          if (random() < 0.7) note(apply(request.body, request.sentAs));
          request.reply = refused("operation_expired");
          // Too old: nothing of this identifier is taken from here on.
          lost = lost.filter((one) => one.body.operationId !== request.body.operationId);
        } else {
          const reply = note(apply(request.body, request.sentAs));
          request.reply = !calm && how < 0.45 ? NO_ANSWER : reply;
        }
      },
      async deliver() {
        const request = requests.find((one) => one.reply !== undefined && !one.isDone);
        if (!request) return;
        request.isDone = true;
        (request as unknown as { resolve: (reply: unknown) => void }).resolve(request.reply);
        await settled();
        if ((request.reply as { status?: number }).status === 200 && changeOutcome(request.reply as never).kind === "saved") count("read by the page as saved");
      },
      arrive() {
        const request = lost.splice(Math.floor(random() * lost.length), 1)[0];
        if (request) arriveNow(request);
      },
      pass() {
        const now = waits;
        waits = [];
        for (const run of now) run();
      },
      discard() {
        if (!machine.isCovered()) return;
        log.push(`${who} discards`);
        count("discarded");
        machine.discard();
        wanted.clear();
      },
      /**
       * A wall is deleted, its deletion is refused as from the future, and the project read finds it not made: the first may
       * still arrive on its version while another goes. Then a colleague changes the wall, or nothing does.
       */
      async staleDeletion() {
        if (isClosed || machine.isCovered() || !barriers().length || requests.some((one) => !one.isDone)) return;
        const { id } = pick(barriers());
        log.push(`${who} deletes ${id}, and the deletion is from the future`);
        dropField(id);
        wanted.set(id, "deleted");
        removed.add(id);
        show((all) => all.filter((one) => one.id !== id));
        await settled();
        await answerNext(refused("operation_from_future"), id);
        const how = random();
        // Refused before the store looked: nothing is open, and the first may still arrive.
        if (how < 0.4) await answerNext(refused("two_step_setup_required"), id);
        const now = store.get(id);
        if (now && how >= 0.3) { log.push(`a colleague changes ${id}`); put(id, { ...now, version: now.version + 1, height: (typedNumber += 1) }); }
      },
      /**
       * A wall is added and typed on while the answers say nothing, so that additions with two heights have gone for it.
       * One of them arrives, a colleague changes the wall, and the person sets the first height again or leaves the second.
       */
      async twoAdditions() {
        if (isClosed || machine.isCovered() || requests.some((one) => !one.isDone)) return;
        const id = wall((typedNumber += 1));
        const first = typedNumber;
        additions.add(id);
        log.push(`${who} adds ${id}, and types on while nothing is answered`);
        wanted.set(id, first);
        show((all) => [...all, { id, name: `Wall ${id}`, kind: "wall", points: POINTS, height: first, enabled: true }]);
        await settled();
        const earlier = await answerNext(refused("operation_from_future"), id);
        if (!barriers().some((one) => one.id === id)) return;
        setHeight(id, (typedNumber += 1));
        await answerNext(refused("operation_from_future"), id);
        page.pass();
        await settled();
        const later = await answerNext(NO_ANSWER, id);
        const arrived = random() < 0.5 ? earlier : later;
        if (arrived) { log.push(`the addition with ${arrived.body.changes[0].values!.height} arrives`); arriveNow(arrived); }
        const now = store.get(id);
        if (!now) return;
        log.push(`a colleague changes ${id}`);
        put(id, { ...now, version: now.version + 1, height: (typedNumber += 1) });
        if (random() < 0.6 && barriers().some((one) => one.id === id)) setHeight(id, first);
        await settled();
        // Mostly the last one goes again, refused as from the future, and the project is read for it.
        if (random() < 0.7) {
          page.pass();
          await settled();
          await answerNext(refused("operation_from_future"), id);
          page.pass();
          await settled();
        }
      },
      /** The person's own sign-out in this tab, confirmed: its edits are given up. */
      signOutHere() {
        isClosed = true;
        queue.close();
        wanted.clear();
      },
      forgetWanted() { if (isClosed) wanted.clear(); },
      /** Covered or going, the person at the page is not A; and A's edits are somewhere. */
      check() {
        expect(wrong, said(who)).toEqual([]);
        if (!isClosed && found === B) expect(machine.isCovered(), said(`${who}: shown after B's session was read`)).toBe(true);
        const entries = [...data.values()].map((text) => parseKept(text)!.edits as Edit[]).flat();
        const here = isClosed ? [] : (editsToKeep(queue, typed) as Edit[]);
        for (const [id, value] of wanted) {
          const isIn = (edit: Edit) => edit.id === id && (value === "deleted" ? edit.action === "delete" || Boolean(edit.deletionNotSaved)
            : typeof value === "string" ? Boolean(edit.typed?.some(({ text }) => text === value)) : edit.values?.height === value || Boolean(edit.typed?.some(({ text }) => text === String(value))));
          const isStored = value === "deleted" ? !store.has(id) : history.has(`${id} ${value}`);
          // Accepted (accepted-limits.md, story 2.3): a wall deleted while the page knew of no addition of it that had been
          // saved is dropped with no row, so that one which arrives, then or later, is in the store and listed nowhere.
          if (value === "deleted" && arrivedLate.has(id) && !here.some((edit) => edit.id === id) && !entries.some((edit) => edit.id === id)) continue;
          expect(isStored || here.some(isIn) || entries.some(isIn), said(`${who}: ${value} of ${id} is nowhere${isClosed ? ", the page gone" : ""} ${JSON.stringify([here, entries, store.get(id), barriers().find((one) => one.id === id)])}`)).toBe(true);
        }
      },
      isQuiet: () => requests.every((one) => one.isDone) && !readings.length && !waits.length,
    };
    return page;
  }

  const tabs = [open("one"), open("two")];
  const live = () => tabs.filter((tab) => !tab.isClosed());
  const changeSession = (who: Who) => { cookie = who; for (const tab of live()) tab.changed(); };
  const check = async () => {
    await settled();
    for (const [key, text] of data) {
      expect(key.startsWith(`${KEPT_PREFIX}${A}:`), said("an entry under another key")).toBe(true);
      const entry = parseKept(text);
      expect(entry, said(`an entry that is not of the form: ${text}`)).not.toBeNull();
      expect(text, said("a project's or an account's name in an entry")).not.toMatch(/Plant of nobody|account-b|account-a/);
      for (const edit of entry!.edits as Edit[]) {
        for (const values of [edit.values ?? {}, ...edit.sent.filter(Boolean)]) {
          for (const name of Object.keys(values!)) expect(Object.keys(ITEM_KINDS[edit.item as "device"].fields), said(`an entry holds ${name}`)).toContain(name);
        }
      }
    }
    for (const tab of tabs) tab.check();
  };

  /** A colleague changes an addition whose refusal as too old is on its way, and the person types on. */
  const race = (tab: ReturnType<typeof open>) => {
    const id = tab.addedOpen();
    const now = id === undefined ? undefined : store.get(id);
    if (!now) return;
    log.push(`a colleague changes ${id}, and ${tab.who} goes on with it`);
    put(id!, { ...now, version: now.version + 1, height: (typedNumber += 1) });
    tab.edit(id);
  };

  const acts = [
    ["stale", 2], ["additions", 2], ["race", 4], ["edit", 24], ["process", 14], ["deliver", 14], ["arrive", 3], ["answer", 14], ["pass", 5], ["shown", 4],
    ["ends", 2], ["b", 4], ["a", 5], ["signOut", 2], ["storage", 5], ["discard", 1], ["colleague", 4],
  ] as const;
  const total = acts.reduce((sum, [, weight]) => sum + weight, 0);
  for (let step = 0; step < STEPS && live().length; step += 1) {
    let at = random() * total;
    const [act] = acts.find(([, weight]) => (at -= weight) < 0)!;
    const tab = pick(live());
    if (act === "edit") tab.edit();
    else if (act === "race") race(tab);
    else if (act === "stale") await tab.staleDeletion();
    else if (act === "additions") await tab.twoAdditions();
    else if (act === "process") tab.process();
    else if (act === "deliver") await tab.deliver();
    else if (act === "arrive") tab.arrive();
    else if (act === "answer") tab.answerReading(random() < 0.15);
    else if (act === "pass") tab.pass();
    else if (act === "shown") tab.changed();
    else if (act === "ends") { log.push("the session ends"); cookie = null; }
    else if (act === "b") { log.push("B signs in"); changeSession(B); }
    else if (act === "a") { log.push("A signs in"); changeSession(A); }
    else if (act === "signOut" && cookie !== null) {
      // From this tab, which the other hears of. A's own removes what is kept for A (E03-REQ-29).
      log.push(`${cookie} signs out in ${tab.who}`);
      if (cookie === A) {
        if (!tab.isCovered()) tab.signOutHere();
        removeKept({ storage, accountId: A });
        signOuts += 1;
        for (const one of tabs) one.forgetWanted();
      }
      cookie = null;
      for (const one of live()) if (one !== tab) one.signedOut();
    } else if (act === "storage") {
      mode = pick(["ok", "ok", "ok", "throws", "full", "keeps nothing"]);
      log.push(`storage ${mode}`);
    } else if (act === "discard") tab.discard();
    else if (act === "colleague" && store.size) {
      // Now and then the newest, which may be an addition that the page has no answer to.
      const id = random() < 0.5 ? [...store.keys()].at(-1)! : pick([...store.keys()]);
      if (random() < 0.25) { log.push(`a colleague deletes ${id}`); store.delete(id); }
      else { const now = store.get(id)!; log.push(`a colleague sets ${id} to ${typedNumber + 1}`); put(id, { ...now, version: now.version + 1, height: (typedNumber += 1) }); }
    }
    await check();
  }
  // A comes back, and everything answers from here on.
  cookie = A;
  mode = "ok";
  for (const tab of live()) tab.changed();
  for (let turn = 0; turn < 60 && live().some((tab) => !tab.isQuiet()); turn += 1) {
    for (const tab of live()) {
      tab.answerReading(false);
      tab.process(true);
      await tab.deliver();
      tab.pass();
    }
    await check();
  }
  for (const tab of live()) expect(tab.isCovered(), said(`${tab.who}: still covered with A back`)).toBe(false);
  purgeKept({ storage, now: () => Date.parse(SERVER_TIME) });
}

describe("Another account, in random orders", () => {
  it(`keeps every edit for its own account alone, in ${RUNS} runs`, { timeout: 600_000 }, async () => {
    const tally: Record<string, number> = {};
    for (let seed = 1; seed <= RUNS; seed += 1) await run(seed, tally);
    // The run reaches what it is for.
    for (const what of ["kept", "not kept", "covered", "uncovered", "left", "discarded", "outdated", "a deletion's sending", "saved", "read by the page as saved"]) expect(tally[what] ?? 0, what).toBeGreaterThan(RUNS / 30);
  });
});
