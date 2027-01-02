// Slow, silent, broken and exhausted models, against a stand-in for OpenRouter.
import assert from "node:assert";
import { Crew } from "../app/src/provider.js";
const wait = (ms, s) =>
  new Promise((ok, no) => {
    const t = setTimeout(ok, ms);
    s.addEventListener("abort", () => (clearTimeout(t), no(s.reason)));
  });
const calls = [];
let how = {};
globalThis.fetch = async (u, { body, signal }) => {
  const b = JSON.parse(body),
    k = b.model + (b.provider ? "" : /free$/.test(b.model) ? "" : "!");
  calls.push(k);
  const h = how[k] || { after: 50 };
  if (h.fail)
    return new Response(
      JSON.stringify({ error: { code: h.fail, message: h.say || "no" } }),
      { status: h.fail, headers: { "content-type": "application/json" } },
    );
  const e = new TextEncoder(),
    out = (o) => e.encode(`data: ${JSON.stringify(o)}\n\n`);
  return new Response(
    new ReadableStream({
      async start(c) {
        try {
          c.enqueue(e.encode(": OPENROUTER PROCESSING\n\n"));
          await wait(h.after, signal);
          c.enqueue(out({ choices: [{ delta: { content: "من " } }] }));
          // Writing takes long, and is not silence.
          await wait(h.writes || 10, signal);
          const all = out({
            choices: [
              {
                delta: {
                  content: k,
                  tool_calls: [
                    {
                      index: 0,
                      id: "x",
                      function: { name: "say", arguments: '{"te' },
                    },
                  ],
                },
              },
            ],
          });
          c.enqueue(all.slice(0, 31));
          c.enqueue(all.slice(31));
          c.enqueue(
            out({
              choices: [
                {
                  delta: {
                    tool_calls: [
                      { index: 0, function: { arguments: 'xt":"مرحبا"}' } },
                    ],
                  },
                },
              ],
            }),
          );
          c.enqueue(out({ choices: [], usage: { cost: 0.001 } }));
          c.enqueue(e.encode("data: [DONE]\n\n"));
          c.close();
        } catch (x) {
          c.error(x);
        }
      },
    }),
    { headers: { "content-type": "text/event-stream" } },
  );
};
let cost = 0;
const make = () =>
  new Crew({
    key: "k",
    main: "d",
    free: ["a:free", "b:free"],
    light: "l",
    boss: "d",
    onCost: (c) => (cost += c),
  });
const ask = (crew, tier, signal = new AbortController().signal) => {
  const t = Date.now();
  return crew
    .next({
      messages: [],
      tools: [],
      signal,
      mind: { person: { id: "p", tier } },
    })
    .then((m) => ({ m, s: (Date.now() - t) / 1000 }));
};
const all = [];
all.push(async () => {
  const r = await ask(make());
  assert.equal(r.m.content, "من d");
  assert.deepEqual(JSON.parse(r.m.tool_calls[0].function.arguments), {
    text: "مرحبا",
  });
  assert.equal(cost, 0.001);
});
all.push(async () => {
  how = { d: { after: 60000 } };
  const r = await ask(make());
  assert(
    r.m.content.endsWith("d!") && r.s < 9,
    "a silent one is overtaken " + r.s,
  );
});
all.push(async () => {
  how = { d: { after: 100, writes: 9500 } };
  calls.length = 0;
  const r = await ask(make());
  assert(
    r.m.content.endsWith(" d") && calls.length === 1,
    "one that is writing is left to write",
  );
});
all.push(async () => {
  how = { "a:free": { fail: 429, say: "free-models-per-day" } };
  calls.length = 0;
  const c = make(),
    r = await ask(c, "free");
  assert(r.m.content.endsWith("l") && r.s < 1);
  await ask(c, "free");
  assert.equal(calls.filter((x) => /free/.test(x)).length, 1);
});
all.push(async () => {
  how = Object.fromEntries(["d", "d!", "l"].map((k) => [k, { fail: 500 }]));
  await assert.rejects(ask(make()), (e) => e.status === 500);
  how = { d: { fail: 401 } };
  await assert.rejects(ask(make()), (e) => e.status === 401);
  how = { d: { after: 5000 } };
  const s = new AbortController();
  setTimeout(() => s.abort(), 100);
  await assert.rejects(
    ask(make(), "main", s.signal),
    (e) => e.name === "AbortError",
  );
});
for (const f of all) await f();
console.log("ok crew");
process.exit();
