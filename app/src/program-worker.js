// Inside the isolated worker. One worker, one program. Net and split are
// written above this by the page.
(() => {
  const post = self.postMessage.bind(self),
    later = self.setTimeout.bind(self),
    asked = new Map(),
    handlers = {};
  let snap,
    done = false,
    timers = 0,
    n = 0;
  const copy = (v) =>
    v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const ask = (op, ...args) =>
    new Promise((ok, no) => {
      timers++;
      asked.set(++n, { ok, no });
      post({ ask: op, args, n });
    });
  const tell = (op, ...args) => post({ do: [op, ...copy(args)] });
  const guard = (f, ...a) => {
    try {
      f(...a)?.catch?.((e) => post({ error: String(e) }));
    } catch (e) {
      post({ error: String(e) });
    }
  };
  const breathe = () => new Promise((ok) => later(ok, 0));
  // What people reach for out of habit, answered with what there is.
  const missing = (what) => () => {
    throw Error(
      `there is no ${what} here. lab and office are already at hand: await lab.data("names"), await lab.load("a.net"), lab.score(net, data.check), await office.read("file")`,
    );
  };
  const lab = {
    async data(name) {
      const { text, own } = await ask("data", String(name));
      // The firm's own data keeps a tenth back for the examiner. Another
      // tenth is for whoever wants to check their work before that.
      const s = own ? { ...split(text), hidden: [] } : split(text),
        all = own ? text.split("\n").filter(Boolean) : s.lines;
      return {
        name: String(name),
        vocab: s.vocab,
        lines: all.filter((_, i) => i % 9 !== 4),
        check: all.filter((_, i) => i % 9 === 4),
      };
    },
    model({ data, ...o }) {
      if (!data?.vocab) throw Error("lab.model needs { data }");
      const net = new Net({ ...o, vocab: data.vocab });
      console.log(`a model of ${net.params.toLocaleString("en")} parameters`);
      return net;
    },
    async train(net, data, o = {}) {
      const {
        minutes = 2,
        rate = 0.0015,
        batch = 32,
        decay = 0,
        stopWhenWorse = false,
        save,
        each,
      } = o;
      if (!(net instanceof Net) || !data?.lines?.length || !data.check?.length)
        throw Error(
          "lab.train needs (net, data), made by lab.model and lab.data",
        );
      const key = "training" + ++n;
      if (each) handlers[key] = [each];
      const { plain, last, early } = await ask("train", {
        plain: net.plain(),
        lines: data.lines,
        check: data.check,
        name: data.name,
        key,
        o: {
          minutes: Math.max(0.02, Math.min(20, +minutes || 2)),
          rate: +rate || 0.0015,
          batch: +batch || 32,
          decay: +decay || 0,
          stopWhenWorse: !!stopWhenWorse,
          save: save ? String(save) : null,
        },
      });
      const now = Net.from(plain);
      net.w = now.w;
      net.steps = now.steps;
      if (early)
        console.log(
          "stopped early: unseen lines were getting worse. The best state was kept",
        );
      console.log(
        `trained ${net.steps} steps. surprise: seen ${last.train}, unseen ${last.check}. score on unseen lines ${last.score}`,
      );
      return last;
    },
    test: (net, lines) => +net.judge(lines).toFixed(3),
    score: (net, lines) => +(100 * Math.exp(-net.judge(lines))).toFixed(1),
    save: (name, net, data) =>
      ask("save", String(name), net.plain(), data?.name),
    load: async (name) => Net.from(await ask("load", String(name))),
    Net,
  };
  const office = {
    light: (level, color) => tell("light", level, color),
    sound: (hz, s) => tell("sound", hz, s),
    say: (t) => tell("say", String(t)),
    things: () => copy(snap.things),
    people: () => copy(snap.people),
    get time() {
      return snap.time;
    },
    read: (name) => ask("read", String(name)),
    write: (name, text) => ask("write", String(name), String(text)),
    message: (t) => tell("message", String(t)),
    on(name, f) {
      (handlers[name] ||= []).push(f);
      timers++;
    },
    every(ms, f) {
      timers++;
      return self.setInterval(() => guard(f), Math.max(100, +ms || 0));
    },
    after(ms, f) {
      timers++;
      return later(() => {
        timers--;
        guard(f);
        rest();
      }, +ms || 0);
    },
  };
  const rest = () => later(() => done && !timers && post({ idle: true }), 30);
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
    if (data.snap && data.code === undefined) {
      snap = data.snap;
      return post({ pong: 1 });
    }
    if (data.n) {
      const w = asked.get(data.n);
      asked.delete(data.n);
      timers--;
      if (data.fail) w.no(Error(data.fail));
      else w.ok(data.ok);
      return rest();
    }
    if (data.event)
      return (handlers[data.event] || []).forEach((f) => guard(f, data.data));
    if (data.code === undefined || snap) return;
    snap = data.snap;
    const AsyncFunction = (async () => {}).constructor;
    let run;
    try {
      run = new AsyncFunction(
        "lab",
        "office",
        "console",
        "setTimeout",
        "setInterval",
        "require",
        "module",
        '"use strict";\n' + data.code,
      );
    } catch (e) {
      return post({ error: String(e), fatal: true });
    }
    run(
      lab,
      office,
      console,
      (f, ms, ...a) => office.after(ms, () => f(...a)),
      (f, ms) => office.every(ms, f),
      missing("require"),
      {},
    ).then(
      () => {
        done = true;
        post(timers ? { started: true } : { idle: true });
      },
      (e) => post({ error: String(e), fatal: true }),
    );
  };
})();
