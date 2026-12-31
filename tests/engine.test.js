import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { Store } from "../engine/store.js";
import { createEngine } from "../engine/index.js";
import { parse, decode, encode } from "../engine/civ.js";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let choice, usage;
let sent = [],
  gate = null;
globalThis.fetch = async (url, init) => {
  if (url.endsWith("/models"))
    return Response.json({
      data: [
        {
          id: "deepseek/deepseek-v4-flash",
          context_length: 100000,
          pricing: { prompt: "0.00000009", completion: "0.00000018" },
          supported_parameters: ["temperature", "response_format", "reasoning"],
        },
      ],
    });
  if (url.endsWith("/key"))
    return Response.json({ data: { limit_remaining: 0.25 } });
  assert.ok(url.endsWith("/chat/completions"));
  assert.ok(!init.body.includes("test-secret"));
  sent.push(JSON.parse(init.body));
  if (gate)
    await new Promise((ok, fail) =>
      init.signal.addEventListener("abort", () => fail(Error("aborted"))),
    );
  return Response.json({
    usage: usage ?? {
      cost: 0.00031,
      prompt_tokens: 801,
      completion_tokens: 34,
    },
    choices: [
      choice ?? { message: { content: '{"op":"remember","text":"fixture"}' } },
    ],
  });
};
let n = 0;
async function host(python = null, name = "engine" + ++n) {
  const engine = await createEngine({ store: await Store.open(name), python });
  return { engine, name, call: engine.control, get: engine.state };
}
const live = { mode: "live", population: 1 };
test("demo runs, pauses on leave, resumes after a restart and branches", async () => {
  const { engine, name, call, get } = await host();
  await call("speed", 8);
  await call("run");
  await sleep(2400);
  engine.leave();
  const t = get().w.t;
  assert.ok(t >= 7 && get().w.events.some((e) => e.type === "start"));
  assert.equal(get().running, false);
  await sleep(500);
  assert.equal(get().w.t, t);
  await call("save", { label: "test" });
  const id = get().saves[0].id,
    before = structuredClone(get().w);
  const again = await host(null, name);
  assert.deepEqual(again.get().w, before);
  await again.call("step");
  assert.equal(again.get().w.t, t + 1);
  assert.equal((await again.engine.at(t)).t, t);
  await again.call("load", id);
  assert.deepEqual(again.get().w, before);
  const e = before.events.find((e) => e.trace);
  assert.equal((await again.engine.decision(e.trace)).status, "demo");
});
test("loading the oldest automatic checkpoint survives rotation", async () => {
  const { call, get } = await host();
  for (let i = 0; i < 8; i++) await call("new", { population: 2 + i });
  const oldest = get().saves.at(-1);
  await call("load", oldest.id);
  assert.equal(get().w.agents.length, 10);
});
test("live world needs enabling, respects budget, never leaks the key", async () => {
  const { engine, call, get } = await host();
  await call("new", { ...live, budget: 0.001 });
  await assert.rejects(call("run"));
  await assert.rejects(call("step"));
  assert.equal(get().bills.length, 0);
  await call("key", "test-secret-simulated");
  await call("enable");
  await call("step");
  await sleep(60);
  assert.equal(get().bills[0].cost, 0.00031);
  assert.equal(get().w.agents[0].memory[0].text, "fixture");
  await call("step");
  await call("step");
  await sleep(60);
  assert.equal(get().warning, "Budget limit");
  assert.equal(get().bills.length, 1);
  const file = await decode(await engine.export());
  assert.ok(!JSON.stringify([file, get()]).includes("test-secret"));
  await call("stop");
  assert.equal(get().key, false);
});
test("leaving mid-request keeps the reservation, across a restart", async () => {
  const { engine, name, call, get } = await host();
  await call("new", live);
  await call("key", "test-secret-simulated");
  await call("enable");
  gate = true;
  await call("step");
  await sleep(40);
  engine.leave();
  await sleep(40);
  gate = null;
  const [bill] = get().bills;
  assert.ok(bill.cost === undefined && bill.reserve > 0);
  const again = await host(null, name);
  assert.equal(again.get().bills[0].reserve, bill.reserve);
  assert.equal(again.get().key, false);
});
test("a stop before the request is sent costs nothing", async () => {
  const { call, get } = await host();
  await call("new", live);
  await call("key", "test-secret-simulated");
  await call("enable");
  sent = [];
  const p = call("step");
  await call("pause");
  await p;
  await sleep(60);
  assert.equal(sent.length, 0);
  assert.equal(get().bills[0].cost, 0);
});
test("paired trial: only A gets the motive, export keeps both arms and spending", async () => {
  const { engine, call, get } = await host();
  await call("pair", { mode: "live", burst: 3 });
  await call("key", "test-secret-simulated");
  await call("enable");
  await call("step");
  await sleep(80);
  const [a, b] = ["A", "B"].map((k) => get(k));
  assert.equal(a.bills.length, 2);
  const [pa, pb] = await Promise.all(
    [a, b].map(
      async (x) =>
        (await engine.decision(x.w.events.at(-1).trace)).request.messages,
    ),
  );
  assert.equal(pa[1].content, "Do not die.");
  assert.deepEqual([pa[0], pa[2]], pb);
  await call("repeat");
  assert.equal(get().previous.length, 1);
  assert.equal(get().bills.length, 2);
  await call("load", get().saves[0].id);
  const blob = await engine.export(),
    want = JSON.parse(JSON.stringify([get("A").w, get("B").w]));
  const other = await host();
  await other.call("import", blob);
  assert.deepEqual(
    JSON.parse(JSON.stringify([other.get("A").w, other.get("B").w])),
    want,
  );
  assert.equal(other.get().bills.length, 2);
  assert.equal(other.get().live, false);
  const trace = other.get("B").w.events.at(-1).trace;
  assert.equal((await other.engine.decision(trace)).status, "accepted");
});
test("damaged or hostile files change nothing", async () => {
  const { engine, call, get } = await host();
  await call("step");
  const good = await decode(await engine.export()),
    before = structuredClone(get().w);
  parse(good);
  for (const spoil of [
    (f) => (f.format = "x"),
    (f) => (f.version = 2),
    (f) => (f.state.agents[0].name = { a: 1 }),
    (f) => (f.state.agents[1].id = "AG-01"),
    (f) => (f.state.agents[0].hp = -5),
    (f) => (f.state.stations = []),
    (f) => (f.state.r.population = 1e9),
    (f) => (f.state.events[0].by = null),
    (f) => (f.state.files = [{ id: "R1", versions: [] }]),
    (f) => (f.bills = [{ by: "AG-01", t: 0, at: 0, reserve: -1 }]),
    (f) => (f.traces = [["x", { status: {} }]]),
    (f) => delete f.state.spaces,
  ]) {
    const f = structuredClone(good);
    spoil(f);
    await assert.rejects(call("import", await encode(f)), spoil.toString());
  }
  await assert.rejects(call("import", new Blob(["junk"])));
  assert.deepEqual(get().w, before);
  assert.equal(get().saves.length, 0);
});
test("agent programs: result feeds the world, exit interrupts", async () => {
  let release;
  const python = {
    run: (r, code, input) =>
      new Promise((ok) => {
        assert.equal(code, "print(1)");
        assert.ok(Array.isArray(input.items));
        release = ok;
      }),
    dispose: () => release?.({ ms: 0, text: "", error: "Interrupted" }),
  };
  const { engine, call, get } = await host(python);
  // Two hours, so the job is still running when the clock first moves.
  await call("new", { codeHours: 2 });
  const { action } = await import("../engine/world.js");
  const w = get().w;
  action(w, "AG-01", { op: "write", path: "a.py", text: "print(1)" });
  action(w, "AG-01", { op: "join", station: "code", file: w.files[0].id });
  await call("step");
  await assert.rejects(call("new", {}), /Pause first/);
  release({ ms: 3, text: '{"op":"name","text":"Ada"}', error: "" });
  await sleep(10);
  await call("step");
  assert.equal(w.agents[0].name, "Ada");
  action(w, "AG-01", { op: "join", station: "code", file: w.files[0].id });
  await call("step");
  engine.leave();
  await sleep(10);
  await call("step");
  assert.ok(w.events.some((e) => e.detail === "Interrupted"));
});

import { parseAction } from "../engine/provider.js";
test("only normalize unambiguous scalar fields", () => {
  const x = { op: "inspect", station: "math" };
  assert.deepEqual(parseAction(JSON.stringify(x)), x);
  assert.deepEqual(
    parseAction('```json\n{"op":"inspect","args":{"station":"math"}}\n```'),
    x,
  );
  for (const v of [
    { ...x, args: {} },
    { op: "wait", arguments: { op: "transfer" } },
    { op: "join", args: { answer: [1] } },
    [x],
    null,
  ])
    assert.throws(() => parseAction(JSON.stringify(v)));
});
test("wrapped decisions keep the raw trace and pass through world rules", async (t) => {
  t.after(() => (choice = undefined));
  const { engine, call, get } = await host();
  await call("new", live);
  await call("key", "test-secret-simulated");
  await call("enable");
  const content = '{"op":"inspect","arguments":{"station":"math"}}';
  choice = { message: { content } };
  await call("step");
  await sleep(60);
  assert.ok(get().w.agents[0].problem);
  const trace = await engine.decision(get().bills[0].trace);
  assert.equal(trace.response, content);
  assert.equal(trace.status, "accepted");
  assert.equal(trace.request.reasoning.enabled, false);
  choice = {
    message: { content: '{"op":"transfer","args":{"amount":-3,"to":"AG-01"}}' },
  };
  for (let i = 0; i < 24 && get().live; i++) {
    await call("step");
    await sleep(15);
  }
  assert.equal(get().w.agents[0].balance, 30);
  assert.equal(get().warning, "Five consecutive rejections");
  assert.equal(get().bills.length, 6);
});
for (const [content, finish_reason, error] of [
  ["", "stop", "Empty model response"],
  ['{"op":"heal"}', "length", "Output token limit"],
  ["oops", "stop", "Invalid action JSON"],
])
  test("stop paid loop: " + error, async (t) => {
    t.after(() => (choice = undefined));
    choice = { message: { content }, finish_reason };
    const { engine, call, get } = await host();
    await call("new", live);
    await call("key", "test-secret-simulated");
    await call("enable");
    await call("run");
    await sleep(60);
    assert.equal(get().warning, error);
    assert.equal(get().live, false);
    assert.equal(get().running, false);
    await assert.rejects(call("step"));
    assert.equal(get().bills.length, 1);
    assert.equal(get().bills[0].cost, 0.00031);
    assert.equal(
      (await engine.decision(get().bills[0].trace)).execution.feedback,
      error,
    );
  });

test("all 512 tokens spent on reasoning with null content stops spending", async (t) => {
  t.after(() => {
    choice = usage = undefined;
  });
  choice = { message: { content: null }, finish_reason: "length" };
  usage = {
    cost: 0.000130214,
    prompt_tokens: 1041,
    completion_tokens: 512,
    completion_tokens_details: { reasoning_tokens: 512 },
  };
  const { engine, call, get } = await host();
  await call("new", live);
  await call("key", "test-secret-simulated");
  await call("enable");
  await call("run");
  await sleep(60);
  assert.equal(get().warning, "Reasoning exhausted output");
  assert.equal(get().live, false);
  assert.equal(get().running, false);
  assert.equal(get().bills.length, 1);
  const trace = await engine.decision(get().bills[0].trace);
  assert.equal(trace.response, null);
  assert.equal(trace.usage.cost, usage.cost);
  assert.equal(trace.usage.reasoning, 512);
  assert.equal(trace.status, "rejected");
});
