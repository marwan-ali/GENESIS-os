// Inside the isolated worker. One worker, one program.
(() => {
  const post = self.postMessage.bind(self),
    queue = [],
    handlers = {},
    later = self.setTimeout.bind(self);
  let snap,
    timers = 0,
    made = 0,
    prefix = "x";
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
    create(spec = {}) {
      const s = copy(spec);
      // A given name is the easiest thing to call it by later.
      const name = s.name && String(s.name).slice(0, 40);
      s.id ??=
        name && !snap.things[name] && !snap.people[name]
          ? name
          : prefix + "_" + ++made;
      send("create", s);
      snap.things[s.id] = {
        position: [0, 1.5, 0],
        rotation: [0, 0, 0],
        size: [0.4, 0.4, 0.4],
        ...s,
      };
      return s.id;
    },
    change(id, patch) {
      const p = copy(patch);
      send("change", id, p);
      const t = snap.things[id] || snap.people[id];
      if (t) Object.assign(t, p);
    },
    remove(id) {
      send("remove", id);
      delete snap.things[id];
    },
    gravity: (g) => send("gravity", g),
    light: (o) => send("light", copy(o)),
    sound: (hz, s) => send("sound", hz, s),
    say: (t) => send("say", String(t)),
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
    if (data.event)
      return (handlers[data.event] || []).forEach((f) => guard(f, data.data));
    if (data.code === undefined || snap) return;
    snap = data.snap;
    prefix = data.id.replace("program", "made");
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
