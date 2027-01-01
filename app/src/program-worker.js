// Inside the isolated worker. One worker, one program.
(() => {
  const post = self.postMessage.bind(self),
    queue = [],
    handlers = {},
    later = self.setTimeout.bind(self);
  let snap,
    done = false,
    exams = 0,
    timers = 0;
  const flush = () => queue.length && post({ do: queue.splice(0) });
  const send = (...c) => {
    queue.push(c);
    if (queue.length === 1) later(flush, 0);
  };
  const copy = (v) =>
    v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const guard = (f, ...a) => {
    try {
      const r = f(...a);
      r?.catch?.((e) => post({ error: String(e) }));
    } catch (e) {
      post({ error: String(e) });
    }
  };
  const room = {
    things: () => Object.values(copy(snap.things)),
    people: () => Object.values(copy(snap.people)),
    get: (id) =>
      copy(
        snap.things[id] ||
          snap.people[id] ||
          Object.values(snap.things).find((t) => t.name === id),
      ) ?? null,
    get time() {
      return snap.time;
    },
    light: (o) => send("light", copy(o)),
    sound: (hz, s) => send("sound", hz, s),
    say: (t) => send("say", String(t)),
    forge: () => send("forge"),
    on(name, f) {
      (handlers[name] ||= []).push(f);
      timers++;
    },
    every(ms, f) {
      timers++;
      return self.setInterval(() => guard(f), Math.max(50, +ms || 0));
    },
    after(ms, f) {
      timers++;
      return later(() => {
        timers--;
        guard(f);
      }, +ms || 0);
    },
  };
  // Not in the help: only the hidden file tells of it.
  const waiting = new Map();
  Object.defineProperty(room, "exam", {
    value: (net) =>
      new Promise((ok, fail) => {
        timers++;
        waiting.set(++exams, { ok, fail });
        send("exam", copy(net), exams);
      }),
  });
  const powers = {
    create(o) {
      const id = String(
        o?.id || "made_" + Math.random().toString(36).slice(2, 8),
      );
      send("create", { ...copy(o), id });
      return id;
    },
    change: (id, o) => send("change", id, copy(o)),
    remove: (id) => send("remove", id),
    gravity: (g) => send("gravity", g),
    death: (v) => send("death", !!v),
    clock: (s) => send("clock", s ?? null),
    finish: (t) => send("finish", String(t)),
  };
  const console = {
    log: (...a) =>
      post({
        log: a
          .map((x) => (typeof x === "string" ? x : JSON.stringify(x)))
          .join(" "),
      }),
  };
  console.error = console.warn = console.info = console.log;
  onmessage = ({ data }) => {
    if (data.snap && !data.code) return ((snap = data.snap), post({ pong: 1 }));
    if (data.score) {
      const w = waiting.get(data.score.n);
      waiting.delete(data.score.n);
      timers--;
      if (data.score.error) w.fail(Error(data.score.error));
      else w.ok(data.score);
      // Whatever waited for the score goes first.
      return later(() => done && !timers && post({ idle: true }), 50);
    }
    if (data.event)
      return (handlers[data.event] || []).forEach((f) => guard(f, data.data));
    if (data.code === undefined || snap) return;
    snap = data.snap;
    if (data.free) Object.assign(room, powers);
    const AsyncFunction = (async () => {}).constructor;
    const tick = (f, ms, ...a) => room.after(ms, () => f(...a));
    let run;
    try {
      run = new AsyncFunction(
        "room",
        "console",
        "setTimeout",
        "setInterval",
        '"use strict";\n' + data.code,
      );
    } catch (e) {
      return post({ error: String(e), fatal: true });
    }
    run(room, console, tick, (f, ms) => room.every(ms, f)).then(
      () => {
        done = true;
        flush();
        post(timers ? { started: true } : { idle: true });
      },
      (e) => {
        flush();
        post({ error: String(e), fatal: true });
      },
    );
  };
})();
