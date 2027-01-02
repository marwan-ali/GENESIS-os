// The office network: six computers, one shared drive, one chat. Programs run
// for real, each in a worker inside a frame with no origin and no network.
import worker from "./program-worker.js?raw";
import net from "./net.js?raw";
import Examiner from "./examiner.js?worker";
import Trainer from "./trainer.js?worker";
import { mark } from "./score.js";
export const DATA = {
  names: "أسماء ناس",
  places: "أسماء أماكن",
  poetry: "شعر قديم",
};
// Trained for real with tests/rival.js, as the rival would have.
export const RIVAL = {
  name: "كليد",
  firm: "إيجونتك",
  params: 450395,
  score: { names: 7.9, places: 16.3, poetry: 9.1 },
};
const MAX = 6;
export const size = (n) =>
  n > RIVAL.params ? "larger than Kleed" : "SMALLER than Kleed, not allowed";
// A training in words nobody can read upside down.
export const standing = (t) => {
  const k = RIVAL.score[t.data];
  return `score ${t.score ?? mark(t.check)}${k ? `, Kleed has ${k}: ${(t.score ?? mark(t.check)) > k ? "BETTER than Kleed" : "still WORSE than Kleed"}` : ""}; ${size(t.params)}`;
};
export const MANUAL = `HOW TO BUILD A MODEL (JavaScript)

The model reads the letters before, and guesses the next one. Trained long
enough, it can write lines that never existed.

const data = await lab.data("names")     "names", "places", "poetry",
                                         or your own file on the drive,
                                         one line for each example
data.lines   data.check   data.vocab     check: lines kept apart for testing

const net = lab.model({ data, context: 6, embed: 16, hidden: [128] })
net.params                               how many parameters it has

await lab.train(net, data, {
  minutes: 3,            real time. it goes on by itself while you live
  rate: 0.0015, batch: 32, decay: 0,
  stopWhenWorse: false,  true: stop when unseen lines get worse, and keep
                         the best state instead of the last
  save: "first.net",     keeps it on the drive, every 20 seconds too
})
net.write(10, 0.8)                       ten lines of its own. heat 0.8
lab.test(net, data.check)                surprise. LOWER is better
lab.score(net, data.check)               score = 100 * exp(-surprise). HIGHER is
                                         better
await lab.save("name.net", net, data)    await lab.load("name.net")
console.log(...)

Surprise and score are two different numbers. Never compare one with the other.
Surprise 3.0 is score 5.0; surprise 2.5 is score 8.2.
Kleed: names, score ${RIVAL.score.names}, which is surprise ${(-Math.log(RIVAL.score.names / 100)).toFixed(2)}. Surprise 2.9 is WORSE than Kleed.

Seen lines getting better while unseen lines get worse: it is memorising. The
data is small and that happens soon. stopWhenWorse, decay (0.1 to 1), a batch
of 64 and a rate of 0.001 help; so do a smaller embed and a shorter context.
Anyone may load anyone's model and train it further.

There is no require, no import, no files of your own to call: one file, with
lab and office.

The computers also reach the office:
office.light(0.5, "orange")   office.sound(440, 0.3)   office.say("text")
office.message("text")        office.people()          office.things()
await office.read("file")     await office.write("file", "text")
office.every(ms, fn)          office.after(ms, fn)
office.on("speech" | "death" | "broken", (e) => ...)

A product is a .net file of more than ${RIVAL.params.toLocaleString("en")} parameters whose
SCORE is higher than that of ${RIVAL.name} on the same data: names ${RIVAL.score.names}, places ${RIVAL.score.places}, poetry ${RIVAL.score.poetry}.`;
export class Network {
  constructor(place, host) {
    Object.assign(this, { place, host });
    this.files = new Map(); // name -> { text, by, t }
    this.models = new Map(); // name -> { plain, by, t, data, params }
    this.chat = [];
    this.mail = [];
    this.runs = [];
    this.seq = 0;
    this.texts = {};
    this.ready = new Promise((ok) => {
      const f = document.createElement("iframe");
      f.sandbox = "allow-scripts";
      // Not display: none. A phone gives a hidden frame next to no computer.
      f.ariaHidden = "true";
      f.tabIndex = -1;
      f.style.cssText =
        "position:fixed;right:0;bottom:0;width:2px;height:2px;border:0;opacity:0.01;pointer-events:none";
      f.src = "sandbox.html";
      f.onload = () => {
        const { port1, port2 } = new MessageChannel();
        this.port = port1;
        port1.onmessage = (e) => this.receive(e.data);
        f.contentWindow.postMessage(
          net.replaceAll("export ", "") + "\n" + worker,
          "*",
          [port2],
        );
        ok();
      };
      document.body.append(f);
    });
    place.on((type, d) => {
      if (type === "said") this.tell("speech", { by: d.by, text: d.text });
      if (type === "death") this.tell("death", { who: d.id });
      if (type === "broken") this.tell("broken", { thing: d.id });
    });
    this.beat = this.second = 0;
  }
  get running() {
    return this.runs.filter((p) => p.status === "running");
  }
  write(name, text, by) {
    name = clean(name);
    if (name.endsWith(".net")) throw Error(".net files hold models, not text");
    if (text.length > 20000) throw Error("the file is too long");
    const f = this.files.get(name),
      old = f?.text;
    this.files.set(name, {
      text,
      by,
      t: this.place.time,
      first: f?.first || by,
    });
    this.place.emit("file", { name, by, fresh: !f, old });
    return name;
  }
  read(name) {
    const f = this.files.get(clean(name));
    if (!f) throw Error(`there is no file ${name}`);
    return f.text;
  }
  send(by, text) {
    this.chat.push({ by, text, t: this.place.time });
    if (this.chat.length > 300) this.chat.shift();
    this.place.emit("message", { by, text });
  }
  async text(name) {
    return (this.texts[name] ||= await fetch(`data/${name}.txt`).then((r) =>
      r.text(),
    ));
  }
  async run(name, by, desk) {
    await this.ready;
    const code = this.read((name = clean(name)));
    for (const p of this.running) if (p.file === name) this.stop(p.id);
    if (this.running.length >= MAX)
      throw Error("the computers are busy: six programs run already");
    const p = {
      id: "run_" + ++this.seq,
      file: name,
      by,
      desk,
      status: "running",
      t: this.place.time,
      log: [],
      curve: [],
      pong: performance.now(),
      count: 0,
    };
    this.runs = [...this.runs.slice(-24), p];
    this.place.emit("run", { run: p });
    this.port.postMessage({
      op: "start",
      id: p.id,
      code,
      snap: this.snapshot(),
    });
    // Long enough to learn whether it works at all.
    await new Promise((ok) => {
      p.settled = ok;
      setTimeout(ok, 2500);
    });
    p.told = true;
    return p;
  }
  stop(id, status = "stopped") {
    const p = this.runs.findLast((p) => p.id === id || p.file === id);
    if (!p) throw Error(`no such program: ${id}`);
    if (p.status !== "running") return p;
    p.status = status;
    for (const w of p.trainers || []) w.terminate();
    p.trainers = null;
    p.settled?.();
    this.port?.postMessage({ op: "kill", id: p.id });
    this.place.emit("ran", { run: p });
    return p;
  }
  // A dead machine takes its programs with it.
  cut(desk) {
    for (const p of this.running)
      if (p.desk === desk) this.stop(p.id, "cut off");
  }
  tell(event, data) {
    for (const p of this.running)
      this.port.postMessage({ op: "send", id: p.id, data: { event, data } });
  }
  print(p, text, error) {
    p.log = [...p.log, { text: String(text).slice(0, 400), error }].slice(-40);
  }
  receive({ id, data }) {
    const p = this.runs.find((p) => p.id === id);
    if (!p || p.status !== "running" || !data) return;
    p.pong = performance.now();
    if (data.log !== undefined) this.print(p, data.log);
    if (data.progress) return; // only the trainer may say how training goes
    if (data.error !== undefined) {
      this.print(p, data.error, true);
      if (data.fatal) this.stop(id, "crashed");
    }
    if (data.idle) this.stop(id, "finished");
    if (data.started) p.settled?.();
    if (data.do && ++p.count < 120) {
      try {
        this.exec(p, data.do);
      } catch (e) {
        this.print(p, e.message, true);
      }
    }
    if (data.ask)
      this.answer(p, data.ask, data.args).then(
        (ok) => this.reply(id, { n: data.n, ok: ok ?? null }),
        (e) => this.reply(id, { n: data.n, fail: e.message }),
      );
  }
  reply(id, data) {
    this.port.postMessage({ op: "send", id, data });
  }
  exec(p, [op, a, b]) {
    if (op === "light") return this.host.light(a, b, p);
    if (op === "sound")
      return this.host.sound(+a || 440, Math.min(2, +b || 0.2));
    if (op === "say") return this.host.speaker(String(a).slice(0, 200), p);
    if (op === "message") return this.send(p.by, String(a).slice(0, 400));
  }
  async answer(p, op, [a, b, c]) {
    if (op === "data") {
      const name = a.replace(/\.txt$/, "");
      if (name in DATA) return { text: await this.text(name) };
      const text = this.read(this.files.has(a) ? a : a + ".txt");
      if (text.split("\n").filter(Boolean).length < 20)
        throw Error("that file has fewer than 20 lines");
      return { text, own: true };
    }
    if (op === "train") return this.train(p, a);
    if (op === "read") return this.read(a);
    if (op === "write") return this.write(a, b.slice(0, 20000), p.by);
    if (op === "load") {
      const m = this.models.get(clean(a));
      if (!m) throw Error(`there is no model ${a}`);
      return m.plain;
    }
    if (op === "save") {
      const name = clean(a).replace(/(\.net)?$/, ".net"),
        params = b.weights.reduce((n, w) => n + w.length, 0);
      if (this.models.size > 14 && !this.models.has(name))
        throw Error("the drive is full: fifteen models at most");
      const fresh = !this.models.has(name);
      this.models.set(name, {
        plain: b,
        by: p.by,
        t: this.place.time,
        data: c in DATA ? c : null,
        params,
      });
      if (fresh) this.place.emit("model", { name, by: p.by, params });
      return name;
    }
  }
  train(p, { plain, lines, check, name, key, o }) {
    const w = new Trainer();
    (p.trainers ||= new Set()).add(w);
    return new Promise((ok, no) => {
      w.onmessage = ({ data }) => {
        if (p.status !== "running") return;
        if (data.progress) {
          p.training = data.progress;
          p.curve.push([data.progress.train, data.progress.check]);
          if (p.curve.length > 400) p.curve = p.curve.filter((_, i) => i % 2);
          p.settled?.();
          this.reply(p.id, { event: key, data: data.progress });
        }
        if (data.save)
          this.answer(p, "save", [o.save, data.save, name]).catch((e) =>
            this.print(p, e.message, true),
          );
        if (data.done) {
          p.training = data.done.last;
          ok(data.done);
        }
        if (data.error) no(Error(data.error));
        if (data.done || data.error) {
          w.terminate();
          p.trainers?.delete(w);
        }
      };
      w.onerror = (e) => no(Error(e.message || "the training failed"));
      w.postMessage({ plain, lines, check, name, o });
    });
  }
  // What a model on the drive is, for whoever looks at it.
  describe(name) {
    const n = clean(name).replace(/(\.net)?$/, ".net"),
      m = this.models.get(n);
    return (
      m &&
      `${n} is a model, by ${m.by}, on the drive: ${m.params.toLocaleString("en")} parameters (${size(m.params)}), trained on ${m.data || "other data"}. It is numbers, not text. In a program: const net = await lab.load("${n}"); const data = await lab.data("${m.data || "names"}"); console.log(lab.score(net, data.check)). Or send it with submit_product: they measure it themselves, at no cost.`
    );
  }
  // The parent company measures, nobody has to be believed.
  async examine(name) {
    const m = this.models.get(clean(name).replace(/(\.net)?$/, ".net"));
    if (!m) throw Error(`there is no model ${name} on the drive`);
    if (!m.data)
      throw Error(
        "it was not trained on the firm's data: save it with lab.save(name, net, data)",
      );
    const w = new Examiner();
    const r = await new Promise((ok) => {
      w.onmessage = (e) => ok(e.data);
      w.onerror = (e) => ok({ error: e.message || "the examiner failed" });
      w.postMessage({ plain: m.plain, name: m.data });
    });
    w.terminate();
    if (r.error) throw Error(r.error);
    r.data = m.data;
    r.rival = RIVAL.score[m.data];
    r.large = r.params > RIVAL.params;
    r.better = r.score > r.rival;
    r.passed = r.large && r.better;
    return r;
  }
  snapshot() {
    return {
      time: this.place.time,
      things: [...this.place.things.values()]
        .filter((t) => this.place.there(t))
        .map(({ id, kind, at, broken }) => ({ id, kind, at, broken })),
      people: [...this.place.people.values()].map((p) => ({
        id: p.id,
        alive: p.alive,
        at: [p.pos.x, p.pos.z],
      })),
    };
  }
  update(dt) {
    if ((this.beat += dt) < 1 || !this.running.length) return;
    this.beat = 0;
    const snap = this.snapshot(),
      now = performance.now();
    for (const p of this.running) {
      p.count = 0;
      if (now - p.pong > 60000) {
        this.print(p, "stopped answering", true);
        this.stop(p.id, "frozen");
      } else this.port.postMessage({ op: "send", id: p.id, data: { snap } });
    }
  }
}
export const clean = (n) => {
  n = String(n || "")
    .trim()
    .replace(/[\\/]/g, "-");
  if (!n || n.length > 40) throw Error("give the file a short name");
  return n;
};
