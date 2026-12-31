// Portable civilization files. Imported files are untrusted: every field is
// checked and unknown ones dropped, so a bad file can never corrupt the app.
import { check, rules, docs, colors } from "./world.js";
export const FORMAT = "genesis-civilization",
  LIMIT = 256e6;
const bad = (path) => {
  throw Error("Invalid file: " + path);
};
const S = (v, p) => (typeof v === "string" && v.length <= 1e6 ? v : bad(p)),
  N = (v, p) => (Number.isFinite(v) && v >= 0 ? v : bad(p)),
  B = (v, p) => (typeof v === "boolean" ? v : bad(p)),
  nul = (f) => (v, p) => (v === null ? null : f(v, p)),
  opt = (f) => Object.assign((v, p) => f(v, p), { optional: true }),
  list =
    (f, max = 1e6) =>
    (v, p) =>
      Array.isArray(v) && v.length <= max
        ? v.map((x, i) => f(x, p + "[" + i + "]"))
        : bad(p),
  plain = (v) => v && typeof v === "object" && !Array.isArray(v),
  map = (f) => (v, p) =>
    plain(v)
      ? Object.fromEntries(
          Object.entries(v)
            .filter(([k]) => k !== "__proto__")
            .map(([k, x]) => [k, f(x, p + "." + k)]),
        )
      : bad(p),
  rec = (shape) => (v, p) => {
    if (!plain(v)) bad(p);
    const out = {};
    for (const [k, f] of Object.entries(shape))
      if (v[k] !== undefined) out[k] = f(v[k], p + "." + k);
      else if (!f.optional) bad(p + "." + k);
    return out;
  };
const scalars = map((v, p) =>
  ["string", "number", "boolean"].includes(typeof v) ? v : bad(p),
);
const id = (v, p) => (/^AG-\d{2,3}$/.test(v) ? v : bad(p));
const work = {
  by: id,
  x: scalars,
  auto: B,
  trace: opt(S),
  source: opt(S),
};
const shape = rec({
  r: (v) => rules(plain(v) ? v : bad("r")),
  t: N,
  seq: N,
  problemNo: N,
  arm: opt((v, p) => (["A", "B"].includes(v) ? v : bad(p))),
  trial: opt(N),
  agents: list(
    rec({
      id,
      name: S,
      hp: N,
      balance: N,
      wake: N,
      next: N,
      notes: list(S),
      memory: list(rec({ id: S, priority: N, text: S })),
      unread: list(S),
      feedback: S,
      problem: nul(N),
      inspected: opt(list(S, 4)),
      pulse: opt(N),
      pulses: opt(N),
      errors: opt(N),
      sleeping: opt(B),
      sendAfter: opt(N),
      page: opt(
        rec({
          title: S,
          text: S,
          color: (v, p) => (v === "" || colors.includes(v) ? v : bad(p)),
          edits: N,
          t: N,
        }),
      ),
    }),
    100,
  ),
  stations: list(
    rec({
      id: (v, p) => (Object.hasOwn(docs, v) ? v : bad(p)),
      hours: N,
      queue: list(rec(work)),
      active: list(
        rec({
          ...work,
          end: N,
          pending: opt(B),
          output: opt(rec({ ms: opt(N), text: opt(S), error: opt(S) })),
        }),
      ),
    }),
    4,
  ),
  events: list(
    rec({
      id: S,
      t: N,
      by: S,
      type: S,
      to: S,
      amount: N,
      detail: S,
      trace: opt(S),
    }),
  ),
  items: list(
    rec({
      id: S,
      t: N,
      kind: S,
      owner: S,
      author: S,
      text: S,
      key: opt(S),
      used: B,
      auto: B,
      source: opt(S),
    }),
  ),
  files: list(
    rec({
      id: S,
      path: S,
      owner: S,
      space: S,
      licenses: map(N),
      versions: list(rec({ by: S, t: N, text: S })),
    }),
  ),
  messages: list(
    rec({ id: S, t: N, by: S, to: S, text: S, file: S, reply: S }),
  ),
  offers: list(
    rec({
      id: S,
      by: id,
      to: S,
      kind: S,
      side: S,
      ref: S,
      price: N,
      hours: N,
      status: S,
      until: opt(N),
      seller: opt(S),
      buyer: opt(S),
    }),
  ),
  spaces: list(
    rec({
      id: S,
      public: B,
      name: opt(S),
      owner: opt(S),
      members: opt(list(S)),
      kind: opt(S),
      description: opt(S),
      rules: opt(S),
      app: opt(S),
    }),
  ),
  jobs: list(rec({ id: S, by: id, period: N, next: N, x: scalars })),
});
function world(v, p) {
  const w = shape(v, p),
    known = new Set(w.agents.map((a) => a.id)),
    here = (x) => known.has(x) || bad(p + " agent " + x);
  check(
    w.agents.length &&
      known.size === w.agents.length &&
      new Set(w.stations.map((s) => s.id)).size === 4 &&
      w.files.every((f) => f.versions.length) &&
      ["global", "board"].every((k) => w.spaces.some((s) => s.id === k)),
    "Invalid file: " + p,
  );
  for (const j of [...w.jobs, ...w.offers]) here(j.by);
  for (const s of w.stations)
    for (const j of [...s.queue, ...s.active]) here(j.by);
  for (const f of w.files) here(f.owner);
  for (const s of w.spaces)
    if (s.owner) check(here(s.owner) && s.members, "Invalid file: space");
  // Both are iterated once per simulated hour.
  w.r.population = w.agents.length;
  return w;
}
const metric = rec({
  arm: S,
  hour: N,
  living: N,
  balance: N,
  messages: N,
  trades: N,
  mined: N,
  automated: N,
  decisions: N,
});
const bill = rec({
  trace: opt(S),
  arm: opt(S),
  by: S,
  t: N,
  model: opt(S),
  reserve: N,
  at: N,
  cost: opt(N),
  input: opt(N),
  output: opt(N),
  cached: opt(N),
  reasoning: opt(N),
});
function trace(v, p) {
  if (!Array.isArray(v) || v.length !== 2) bad(p);
  const [key, data] = v;
  if (!plain(data)) bad(p);
  S(key, p);
  S(data.status, p);
  if (data.request)
    list(rec({ role: S, content: S }))(data.request.messages, p + ".messages");
  for (const k of ["usage", "execution"])
    if (data[k] != null && !plain(data[k])) bad(p);
  return [key, data];
}
export function parse(data) {
  check(data?.format === FORMAT, "Not a GENESIS file");
  check(data.version === 1, "Unsupported file version");
  const state = world(data.state, "state");
  if (data.state.peer) {
    state.peer = world(data.state.peer, "peer");
    state.arm = "A";
    state.peer.arm = "B";
    state.previous = list(list(metric, 2))(
      data.state.previous ?? [],
      "previous",
    );
  }
  return {
    state,
    bills: list(bill)(data.bills ?? [], "bills"),
    traces: list(trace)(data.traces ?? [], "traces"),
  };
}
export async function encode(data) {
  const text = new Blob([JSON.stringify(data)]);
  return new Response(
    text.stream().pipeThrough(new CompressionStream("gzip")),
  ).blob();
}
export async function decode(blob) {
  const head = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  let stream = blob.stream();
  if (head[0] === 31 && head[1] === 139)
    stream = stream.pipeThrough(new DecompressionStream("gzip"));
  const parts = [],
    text = new TextDecoder();
  let size = 0;
  try {
    for (const reader = stream.getReader(); ;) {
      const { done, value } = await reader.read();
      if (done) break;
      // A tiny archive can expand to gigabytes: stop early.
      if ((size += value.length) > LIMIT) {
        await reader.cancel();
        throw Error("File too large");
      }
      parts.push(text.decode(value, { stream: true }));
    }
    return JSON.parse(parts.join("") + text.decode());
  } catch (e) {
    throw e.message === "File too large" ? e : Error("Unreadable file");
  }
}
