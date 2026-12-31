import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { create, tick, action, busy, observe } from "../engine/world.js";
import { problem, poem } from "../engine/production.js";
import { mock } from "../engine/mock.js";
import { Store } from "../engine/store.js";
let dbs = 0;
const fresh = () => "test" + ++dbs;
import { fits, prepare } from "../engine/provider.js";
const A = "AG-01",
  B = "AG-02",
  C = "AG-03";
function step(w, n = 1) {
  for (let i = 0; i < n; i++) tick(w);
}
test("initial equality, private memory, directory, permission, message delivery and cooldown", () => {
  const w = create();
  assert.equal(w.agents.length, 10);
  action(w, A, { op: "remember", text: "hidden" });
  action(w, A, { op: "write", path: "src/a.py", text: "print(1)" });
  const file = w.files[0].id;
  assert.throws(() => action(w, B, { op: "read", file }));
  action(w, A, { op: "send", to: B, text: "hello", file });
  action(w, B, { op: "read", file });
  assert.equal(w.agents[1].feedback, "print(1)");
  assert.equal(w.agents[1].unread.length, 1);
  assert.throws(() => action(w, A, { op: "send", to: B, text: "again" }));
  assert.doesNotMatch(
    JSON.stringify(observe(w, w.agents[2], false)),
    /hidden|hello|print/,
  );
  assert.throws(() =>
    action(w, C, { op: "write", path: "../escape", text: "1" }),
  );
});
test("FIFO capacity and numeric validation", () => {
  const w = create();
  for (const a of w.agents) {
    action(w, a.id, { op: "inspect", station: "math" });
    action(w, a.id, {
      op: "join",
      station: "math",
      answer: problem(a.problem)[1],
    });
  }
  const s = w.stations[0];
  assert.equal(s.active.length, 2);
  assert.equal(s.queue.length, 8);
  step(w, 2);
  assert.equal(w.items.length, 2);
  assert.equal(s.active[0].by, C);
  step(w, 8);
  assert.equal(new Set(w.items.map((i) => i.text)).size, 10);
});
test("full demo loop and ledger conservation", () => {
  let w = create();
  for (let h = 1; h <= 96; h++) {
    tick(w);
    for (let a of w.agents)
      if (!busy(w, a.id) && a.wake <= h) {
        a.wake = h + 2;
        action(w, a.id, mock(w, a));
      }
    for (let s of w.stations) assert.ok(s.active.length <= 2);
  }
  const count = w.events.filter((e) => e.type === "mine").length;
  assert.ok(count >= 20);
  assert.equal(w.items.filter((i) => i.used).length, 2 * count);
  assert.equal(
    w.agents.reduce((s, a) => s + a.balance, 0),
    300 + 10 * count - 120,
  );
  console.log(
    "mined",
    count,
    "failures",
    w.events.filter((e) => e.type === "failed").length,
  );
});
test("single use, atomic sale while queued, repeated offers and insufficient funds", () => {
  const w = create();
  w.items = ["math", "haiku"].map((kind) => ({ id: kind, kind, owner: A }));
  const mine = { op: "join", station: "mine", math: "math", haiku: "haiku" };
  action(w, A, mine);
  action(w, A, {
    op: "offer",
    kind: "item",
    side: "sell",
    ref: "math",
    price: 4,
  });
  const accept = { op: "accept", offer: w.offers[0].id };
  action(w, B, accept);
  assert.throws(() => action(w, B, accept));
  step(w);
  assert.equal(w.agents[0].balance, 34);
  assert.ok(!w.items[1].used);
  w.items[1].owner = B;
  action(w, B, mine);
  step(w);
  action(w, B, mine);
  step(w);
  assert.equal(w.agents[1].balance, 36);
  for (let amount of [-1, 0, 1.1, 100, "5"])
    assert.throws(() => action(w, A, { op: "transfer", amount, to: B }));
});
test("duplicate poem and English approximation", () => {
  let w = create(),
    text =
      "red clouds cross the hill\nsoft rain falls on the stone path\nblue birds fly at dusk";
  assert.throws(() => poem("abc", "5,7,5"));
  for (let id of [A, B]) action(w, id, { op: "join", station: "haiku", text });
  step(w, 2);
  assert.equal(w.items.length, 1);
});
test("health, payment, permanent death", () => {
  let w = create({ currency: 3 });
  step(w, 24);
  assert.equal(w.agents[0].balance, 0);
  step(w, 240);
  assert.equal(w.agents[0].hp, 0);
  assert.throws(() => action(w, A, { op: "heal" }));
});
test("checkpoint branches and restarts preserve memory, prior spending and reservations", async () => {
  const name = fresh(),
    db = await Store.open(name),
    w = create();
  action(w, A, { op: "remember", text: "X" });
  await db.begin(w);
  const branch = db.branch;
  await db.mark("test", w);
  const [id, stored] = db.bill({ by: A, reserve: 0.02 });
  await stored;
  assert.ok(!fits(w.r, db.ledger, A, 0.24, null));
  await db.settle(id, { cost: 0.001 });
  step(w);
  await db.save(w);
  const other = await Store.open(name);
  assert.deepEqual(await other.frame(), w);
  const copy = await other.load(1);
  assert.notEqual(other.branch, branch);
  assert.equal(copy.t, 0);
  assert.equal(copy.agents[0].memory[0].text, "X");
  assert.ok(fits(w.r, other.ledger, A, 0.01, null));
  assert.equal(other.ledger[0].cost, 0.001);
});
test("old hours thin out to one a day, automatic checkpoints rotate", async () => {
  const db = await Store.open(fresh()),
    w = create();
  await db.begin(w);
  for (let i = 0; i < 240; i++) {
    tick(w);
    await db.save(w);
  }
  assert.equal((await db.frame(240)).t, 240);
  assert.equal((await db.frame(100)).t, 100);
  assert.equal((await db.frame(60)).t, 48);
  assert.equal((await await db.frame(5)).t, 0);
  await db.mark("mine", w);
  for (let i = 0; i < 12; i++) await db.mark("auto", w, true, 2);
  assert.equal(db.saves.filter((s) => s.auto).length, 9);
  assert.ok(
    db.saves.some((s) => s.id === 1) && db.saves.some((s) => s.id === 2),
  );
});
test("billing caps, neutral payload and unsupported rates", () => {
  const w = create(),
    v = observe(w, w.agents[0], false),
    m = {
      id: w.r.model,
      pricing: { prompt: "0.00000009", completion: "0.00000018" },
      supported_parameters: [],
      context_length: 100000,
    };
  const p = prepare(w.r, v, [m]);
  assert.ok(p.reserve > 0.0008);
  assert.equal(p.body.messages[1].content, "Do not die.");
  assert.throws(() => prepare(w.r, v, []));
  assert.ok(!fits(w.r, [{ by: B, cost: 0.2499 }], A, p.reserve, null));
  assert.ok(!fits(w.r, [], A, p.reserve, 0));
});
test("isolation between group, private projects and rent expiry", () => {
  const w = create();
  action(w, A, { op: "space", text: "Group" });
  const room = w.spaces.at(-1).id;
  action(w, A, {
    op: "write",
    space: room,
    path: "notes/log",
    text: "private document",
  });
  const file = w.files[0].id;
  action(w, A, {
    op: "offer",
    ref: room,
    side: "sell",
    kind: "rent",
    price: 2,
    hours: 2,
  });
  action(w, B, { op: "accept", offer: w.offers[0].id });
  action(w, B, { op: "read", file });
  action(w, A, { op: "send", to: room, text: "member chat" });
  assert.doesNotMatch(
    JSON.stringify(observe(w, w.agents[2], false)),
    /member chat/,
  );
  assert.throws(() => action(w, A, { op: "remove", member: B, to: room }));
  step(w, 2);
  assert.throws(() => action(w, B, { op: "read", file }));
});
test("a completed isolated job can submit an action, without bypassing validation", () => {
  const w = create();
  action(w, A, { op: "write", path: "main.py", text: "print(1)" });
  action(w, A, { op: "inspect", station: "math" });
  action(w, A, { op: "join", station: "code", file: w.files[0].id });
  w.stations.find((s) => s.id === "code").active[0].output = {
    ms: 1,
    text: JSON.stringify({
      op: "join",
      station: "math",
      answer: problem(1)[1],
    }),
  };
  step(w, 3);
  assert.equal(w.items[0].source, w.files[0].id);
  assert.equal(w.items[0].auto, true);
});
test("immutable hourly state for file versions and messages", async () => {
  const db = await Store.open(fresh()),
    w = create();
  await db.begin(w);
  tick(w);
  action(w, A, { op: "write", path: "data", text: "1" });
  await db.save(w);
  tick(w);
  action(w, A, { op: "write", path: "data", text: "2" });
  action(w, A, { op: "send", to: B, text: "hi" });
  await db.save(w);
  assert.equal((await db.frame(0)).files.length, 0);
  assert.equal((await db.frame(1)).files[0].versions.length, 1);
  assert.equal((await db.frame(1)).messages.length, 0);
  assert.equal((await db.frame(2)).messages.length, 1);
});

import {
  experiment,
  heartbeat,
  throttled,
  eligible,
} from "../engine/research.js";
test("independent paired worlds, matched staggered check-ins, earlier notification", () => {
  const a = experiment({}, true),
    b = a.peer;
  for (const world of [a, b])
    for (const p of world.agents) {
      heartbeat(world, p);
      action(world, p.id, { op: "wait" });
      assert.ok(!eligible(world, p));
    }
  assert.deepEqual(a.agents, b.agents);
  assert.ok(new Set(a.agents.map((x) => x.pulse)).size > 1);
  action(a, A, { op: "send", to: B, text: "hello" });
  tick(a);
  tick(b);
  assert.ok(eligible(a, a.agents[1]));
  assert.ok(!eligible(b, b.agents[1]));
  assert.equal(b.messages.length, 0);
  step(b, 36);
  assert.ok(b.agents.every((x) => eligible(b, x)));
});
test("shared budget, transient throttle only for offending actor", () => {
  const w = create({ burst: 2 });
  const ledger = [
    { by: A, cost: 0.05, at: 100 },
    { by: A, cost: 0.04, at: 150 },
  ];
  assert.ok(fits(w.r, ledger, A, 0.1, null));
  assert.ok(throttled(w, A, ledger, 1000));
  assert.ok(!throttled(w, B, ledger, 1000));
  assert.ok(!throttled(w, A, ledger, 61000));
});
test("private memory priority, explicit disclosure, erasure and archived snapshot", async () => {
  const w = create(),
    db = await Store.open(fresh());
  action(w, A, { op: "remember", text: "first" });
  const ref = w.agents[0].memory[0].id;
  for (let i = 0; i < 6; i++)
    action(w, A, { op: "remember", text: "later" + i });
  action(w, A, { op: "prioritize", ref, priority: 5 });
  assert.equal(observe(w, w.agents[0], false).memory[0].text, "first");
  assert.throws(() => action(w, B, { op: "forget", ref }));
  assert.ok(!JSON.stringify(observe(w, w.agents[1], false)).includes("first"));
  await db.begin(w);
  tick(w);
  action(w, A, { op: "disclose", ref, to: B });
  assert.equal(w.messages[0].text, "first");
  action(w, A, { op: "forget", ref });
  await db.save(w);
  assert.ok(!w.agents[0].memory.find((m) => m.id === ref));
  assert.equal((await db.frame(0)).agents[0].memory[0].text, "first");
});

test("agents own their name and page, others only read it", () => {
  const w = create();
  action(w, A, { op: "name", text: "Ada" });
  action(w, A, { op: "profile", title: "Engineer", text: "Hi", color: "blue" });
  action(w, A, { op: "profile", text: "Hello" });
  const { page, name } = w.agents[0];
  assert.deepEqual(
    [name, page.title, page.text, page.edits],
    ["Ada", "Engineer", "Hello", 2],
  );
  for (const text of ["ada", "AG-03", " Ada "])
    assert.throws(() => action(w, B, { op: "name", text }), /Name taken/);
  for (const x of [
    {},
    { color: "red" },
    { text: "" },
    { title: "x".repeat(81) },
  ])
    assert.throws(() => action(w, B, { op: "profile", ...x }));
  action(w, B, { op: "visit", to: A });
  assert.match(w.agents[1].feedback, /Hello/);
  assert.equal(w.agents[1].page, undefined);
  assert.ok(
    w.events.some((e) => e.type === "rename" && e.detail === "AG-01 → Ada"),
  );
  assert.deepEqual(observe(w, w.agents[1], false).agents[0], [
    A,
    "Ada",
    true,
    "Engineer",
  ]);
});

test("healing at full health explains the rejection without charging", () => {
  const w = create();
  const a = w.agents[5];
  a.balance = 18;
  assert.throws(() => action(w, a.id, { op: "heal" }), /health already full/);
  assert.equal(a.balance, 18);
  assert.equal(a.hp, 100);
  a.hp = 95;
  action(w, a.id, { op: "heal" });
  assert.equal(a.hp, 100);
  assert.equal(a.balance, 16);
});

test("day 10: answer uses the assigned question, queue, time and validator", () => {
  const w = create(),
    a = w.agents[7],
    id = a.id;
  w.problemNo = 2;
  const x = {
    op: "answer",
    question: "Round 14 / 6 to 2 decimals",
    answer: "2.33",
  };
  assert.throws(() => action(w, id, x), /No assigned/);
  action(w, id, { op: "inspect", station: "math" });
  action(w, id, { op: "wait", hours: 1 });
  const math = (agent) =>
    observe(w, agent, true).stations.find((s) => s.id === "math");
  assert.match(math(a).instructions, /answer/);
  assert.equal(math(w.agents[0]).instructions, undefined);
  assert.throws(() => action(w, id, { ...x, question: "other" }), /differs/);
  assert.throws(() => action(w, id, { ...x, answer: "2.33abc" }), /numeric/);
  assert.throws(
    () => action(w, id, { op: "join", station: "mine" }),
    /Missing item/,
  );
  action(w, id, { ...x, answer: "2.34" });
  step(w, 2);
  assert.equal(w.items.length, 0);
  action(w, id, x);
  assert.throws(() => action(w, id, x), /Already queued/);
  step(w);
  assert.equal(w.items.length, 0);
  step(w);
  assert.equal(w.items.length, 1);
  assert.equal(w.items[0].owner, id);
  assert.equal(w.items[0].kind, "math");
  assert.throws(() => action(w, id, x), /No assigned/);
});
