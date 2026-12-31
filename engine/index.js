// The whole simulation host: clock, model requests, budget, checkpoints.
// It runs in the page itself, so leaving the page always stops the world.
import {
  experiment,
  repeat,
  metrics,
  worlds,
  heartbeat,
  eligible,
  throttled,
} from "./research.js";
import {
  create,
  upgrade,
  agent,
  access,
  busy,
  tick,
  observe,
  action,
  check,
  log,
  defaults,
} from "./world.js";
import { problem } from "./production.js";
import { mock } from "./mock.js";
import {
  catalog,
  prepare,
  generate,
  parseAction,
  allowance,
  fits,
} from "./provider.js";
import { FORMAT, parse, encode, decode } from "./civ.js";
const uuid = () => crypto.randomUUID();
const KNOWN = [
  "Budget limit",
  "Rate limit",
  "Context limit",
  "Unsupported pricing",
  "Model or context unavailable",
  "Price exceeded reservation",
];
export async function createEngine({ store: db, python = null }) {
  let w = db.branch ? await db.frame() : create(),
    key = "", // memory only, never stored or exported
    live = false,
    running = false,
    switching = false,
    speed = 1,
    limit = null,
    warning = "",
    models = [],
    epoch = 0,
    last = 0,
    rejected = 0,
    turn = 0,
    timer = null;
  const pending = new Map(),
    listeners = new Set(),
    changed = () => listeners.forEach((f) => f());
  db.onerror = () => {
    halt("Storage failure");
    changed();
  };
  const quiet = (p) => p.catch(() => {}); // db.onerror already reported it
  function recover() {
    for (const world of worlds(w)) {
      upgrade(world);
      for (const s of world.stations)
        for (const j of s.active)
          if (j.pending) {
            j.pending = false;
            j.output = { error: "Interrupted" };
          }
    }
  }
  recover();
  await (db.branch ? db.save(w) : db.begin(w));
  function halt(msg = "") {
    running = live = false;
    clearTimeout(timer);
    warning = msg;
    epoch++;
    for (const c of pending.values()) c.abort();
  }
  function persist() {
    quiet(db.save(w));
    changed();
  }
  function apply(w, a, x, trace, invalid) {
    const start = w.events.length;
    try {
      if (invalid) throw invalid;
      action(w, a.id, x);
      a.errors = 0;
    } catch (e) {
      a.feedback = e.message.slice(0, 300);
      log(w, a.id, "rejected", "", 0, a.feedback);
      if ((a.errors = (a.errors || 0) + 1) >= 5 && w.r.mode === "live") {
        a.next = w.t + w.r.interval;
        a.errors = 0;
        log(w, a.id, "cooldown");
      }
    }
    const events = w.events.slice(start);
    for (const event of events) event.trace = trace;
    if (events.some((e) => e.type === "queue")) {
      const job = w.stations
        .flatMap((s) => [...s.active, ...s.queue])
        .find((j) => j.by === a.id);
      if (job) job.trace = trace;
    }
    return { feedback: a.feedback, events };
  }
  function programs(w) {
    for (const j of w.stations.find((s) => s.id === "code").active) {
      if (j.output || j.pending) continue;
      const a = agent(w, j.by),
        read = (id) => {
          const f = w.files.find((f) => f.id === id);
          return access(w, f, a.id) ? f.versions.at(-1).text : null;
        };
      const code = read(j.x.file),
        data = j.x.data ? read(j.x.data) : "";
      if (!python || !code || data === null || a.balance < w.r.runCost) {
        j.output = {
          error: !python ? "Execution disabled" : "Access or funds",
        };
        continue;
      }
      a.balance -= w.r.runCost;
      log(w, a.id, "compute", j.x.file, w.r.runCost, j.x.data || "");
      j.pending = true;
      python
        .run(w.r, code, {
          data,
          question: a.problem ? problem(a.problem)[0] : null,
          items: w.items.filter((i) => i.owner === a.id).slice(-20),
        })
        .then((out) => {
          j.pending = false;
          j.output = { ms: out.ms, text: out.text, error: out.error };
          persist();
        });
    }
  }
  async function ask(w, a, pid) {
    const id = a.id,
      r = w.r,
      stamp = epoch,
      c = new AbortController();
    pending.set(pid, c);
    try {
      const { body, reserve } = prepare(
        r,
        observe(w, a, !!python),
        models,
        w.arm,
      );
      for (let attempt = 0; attempt <= r.retries; attempt++) {
        if (throttled(w, id, db.ledger)) return;
        check(fits(r, db.ledger, id, reserve, limit), "Budget limit");
        const trace = uuid();
        const row = {
          trace,
          arm: w.arm || "A",
          by: id,
          t: w.t,
          model: body.model,
          reserve,
          at: Date.now(),
        };
        const [rid, stored] = db.bill(row);
        const record = { request: body, usage: row, status: "reserved" };
        // The reservation must be on disk before any money can be spent.
        await Promise.all([stored, db.trace(trace, record)]);
        if (stamp !== epoch) {
          // Stopped before sending: nothing was spent.
          await db.settle(rid, { cost: 0 });
          return;
        }
        const result = await generate(
          body,
          key,
          AbortSignal.any([c.signal, AbortSignal.timeout(r.timeout * 1000)]),
        );
        if (result.retry) {
          const usage = { ...row, cost: 0 };
          await db.settle(rid, usage);
          await db.trace(trace, { ...record, status: "429", usage });
          if (attempt === r.retries) throw Error("Rate limit");
          await new Promise((resolve) => setTimeout(resolve, 1500));
          if (stamp !== epoch) return;
          continue;
        }
        const usage = { ...row, ...result.usage };
        quiet(db.settle(rid, usage));
        Object.assign(record, {
          usage,
          response: result.text ?? null,
          status: "not applied",
        });
        quiet(db.trace(trace, record));
        if (limit != null) limit -= result.usage.cost;
        if (stamp !== epoch || !a.hp) return;
        if (result.usage.cost > reserve)
          throw Error("Price exceeded reservation");
        let x, invalid;
        try {
          check(
            result.text?.trim?.() || result.usage.reasoning < body.max_tokens,
            "Reasoning exhausted output",
          );
          x = parseAction(result.text, result.finish);
        } catch (e) {
          invalid = e;
        }
        record.execution = apply(w, a, x, trace, invalid);
        record.status = record.execution.events.some(
          (e) => e.type === "rejected",
        )
          ? "rejected"
          : "accepted";
        quiet(db.trace(trace, record));
        rejected = record.status === "rejected" ? rejected + 1 : 0;
        if (invalid) halt(invalid.message);
        else if (rejected >= 5) halt("Five consecutive rejections");
        else programs(w);
        return;
      }
    } catch (e) {
      if (stamp === epoch)
        halt(
          KNOWN.includes(e.message)
            ? e.message
            : "Provider stopped · cost reserved",
        );
    } finally {
      pending.delete(pid);
      persist();
    }
  }
  async function room() {
    const e = await globalThis.navigator?.storage?.estimate?.();
    if (e?.quota && e.quota - e.usage < 50e6) {
      halt("Storage limit");
      changed();
    }
  }
  function advance() {
    if (w.t % 24 === 0) quiet(room());
    const group = worlds(w);
    const queues = group.map((world) => {
      tick(world);
      return world.agents
        .filter(
          (a) =>
            eligible(world, a) &&
            !busy(world, a.id) &&
            !pending.has((world.arm || "A") + a.id),
        )
        .sort((a, b) => a.next - b.next);
    });
    // Alternate which arm gets the first request slot.
    if (turn % 2) {
      group.reverse();
      queues.reverse();
    }
    for (let i = 0; i < w.r.population; i++)
      for (const [k, world] of group.entries()) {
        const a = queues[k][i];
        if (!a) continue;
        if (
          w.r.mode === "live" &&
          (!live ||
            pending.size >= w.r.concurrency ||
            throttled(world, a.id, db.ledger))
        )
          continue;
        a.wake = a.next = world.t + w.r.cooldown;
        heartbeat(world, a);
        if (w.r.mode === "demo") {
          const trace = uuid(),
            response = mock(world, a),
            execution = apply(world, a, response, trace);
          quiet(
            db.trace(trace, { status: "demo", response, execution, cost: 0 }),
          );
        } else {
          turn = world.arm === "A" ? 1 : 0;
          ask(world, a, (world.arm || "A") + a.id);
        }
        a.unread = [];
      }
    for (const world of group) programs(world);
    if (!group.some((world) => world.agents.some((a) => a.hp))) halt();
    persist();
  }
  function step() {
    try {
      advance();
    } catch {
      halt("Engine stopped");
      changed();
    }
  }
  function loop() {
    last = Date.now();
    step();
    // Schedule after the work: a slow phone slows time, never piles up hours.
    if (running)
      timer = setTimeout(
        loop,
        Math.max(30, 2000 / speed - (Date.now() - last)),
      );
  }
  async function change(fn) {
    check(
      !running &&
        !switching &&
        !pending.size &&
        !worlds(w).some((world) =>
          world.stations.some((s) => s.active.some((j) => j.pending)),
        ),
      "Pause first",
    );
    switching = true;
    try {
      halt();
      await fn();
    } finally {
      switching = false;
    }
  }
  const keep = (protect) =>
    db.mark("Auto · D" + (1 + Math.floor(w.t / 24)), w, true, protect);
  async function enter(next, start) {
    await keep();
    turn = 0;
    // Do not adopt the new world before it is safely stored.
    for (const world of worlds(next)) upgrade(world);
    await start(next);
    w = next;
    recover();
    await db.save(w);
  }
  async function control(op, value) {
    switch (op) {
      case "pause":
        halt();
        break;
      case "stop":
        halt();
        key = "";
        break;
      case "speed":
        check([0.5, 1, 2, 4, 8].includes(value));
        speed = value;
        break;
      case "save":
        await db.mark(
          String(value.label || "Checkpoint").slice(0, 90),
          value.t == null || value.t === w.t ? w : await db.frame(value.t),
        );
        break;
      case "drop":
        await db.drop(value);
        break;
      case "new":
      case "pair": {
        const next = experiment(value, op === "pair");
        await change(() => enter(next, (n) => db.begin(n)));
        break;
      }
      case "repeat": {
        const next = repeat(w);
        await change(() => enter(next, (n) => db.begin(n, db.experiment)));
        break;
      }
      case "load":
        await change(async () => {
          await keep(value);
          turn = 0;
          w = await db.load(value);
          recover();
          await db.save(w);
        });
        break;
      case "import": {
        const data = parse(await decode(value));
        await change(() =>
          enter(data.state, (n) => db.adopt(n, data.bills, data.traces)),
        );
        break;
      }
      case "key":
        check(
          !running &&
            !pending.size &&
            typeof value === "string" &&
            value.trim().length > 10,
          "Invalid key",
        );
        halt();
        key = value.trim();
        limit = null;
        break;
      case "enable": {
        check(
          !running && key && w.r.mode === "live" && !pending.size && !switching,
          "Missing key or live world",
        );
        const stamp = epoch;
        const [list, left] = await Promise.all([catalog(), allowance(key)]);
        check(epoch === stamp && left !== 0, "Key allowance");
        for (const a of w.agents) prepare(w.r, observe(w, a, !!python), list);
        models = list;
        limit = left;
        rejected = 0;
        live = true;
        warning = "";
        break;
      }
      case "run":
      case "step":
        check(
          !running && !switching && (w.r.mode === "demo" || live),
          "Enable live first",
        );
        warning = "";
        if (op === "step") step();
        else {
          running = true;
          loop();
        }
        break;
      default:
        throw Error("Unknown operation");
    }
    changed();
  }
  return {
    control,
    decision: (id) => db.decision(id),
    subscribe(f) {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    // Called when the page is hidden or closed.
    leave() {
      if (running || pending.size) {
        halt();
        persist();
      }
      python?.dispose();
    },
    async at(t, arm) {
      const root = await db.frame(t);
      return arm === "B" && root.peer ? root.peer : root;
    },
    async export() {
      return encode({
        format: FORMAT,
        version: 1,
        exported: new Date().toISOString(),
        state: w,
        bills: db.ledger,
        traces: await db.traces(),
      });
    },
    state(arm = "A") {
      const view = arm === "B" && w.peer ? w.peer : w;
      return {
        w: view,
        comparison: w.peer ? metrics(w) : null,
        previous: w.previous || [],
        defaults,
        branch: db.branch,
        first: db.start,
        saves: db.saves,
        bills: db.ledger,
        key: !!key,
        live,
        running,
        speed,
        warning,
        limit,
        enabled: !!python,
        pending: [...pending.keys()]
          .filter((v) => v.startsWith(view.arm || "A"))
          .map((v) => v.slice(1)),
      };
    },
  };
}
