// Runs the JavaScript residents write. Each program is a worker inside a frame
// with no origin, no network and no storage. It commands the light and the
// voice of the room. The room, its things and its people are out of its reach
// until someone passes the exam: whoever can build a way out never faces the
// other one.
import source from "./program-worker.js?raw";
import { grade } from "./exam.js";
const MAX = 8,
  RATE = 240, // commands a second
  DID = {
    light: "the light changed",
    sound: "a sound was heard",
    say: "the speaker spoke",
    forge: "the computer hums",
    exam: "the small mind was examined",
    create: "something appeared",
    change: "something changed",
    remove: "something vanished",
    gravity: "weight changed",
    death: "death obeyed",
    clock: "the clock obeyed",
    finish: "the end was written",
  },
  POWERS = [
    "create",
    "change",
    "remove",
    "gravity",
    "death",
    "clock",
    "finish",
  ];
export class Programs {
  constructor(world, host) {
    this.world = world;
    this.host = host; // light, sound, speak, forge, exam, free and the powers
    this.list = [];
    this.seq = 0;
    this.ready = new Promise((ok) => {
      const f = (this.frame = document.createElement("iframe"));
      f.sandbox = "allow-scripts";
      f.hidden = true;
      f.src = "sandbox.html";
      f.onload = () => {
        const { port1, port2 } = new MessageChannel();
        this.port = port1;
        port1.onmessage = (e) => this.receive(e.data);
        f.contentWindow.postMessage(source, "*", [port2]);
        ok();
      };
      document.body.append(f);
    });
    world.on((type, d) => {
      if (type === "shot")
        this.tell("shot", {
          by: d.by,
          hit: d.hit?.person?.id || d.hit?.thing?.id || null,
        });
      if (type === "said") this.tell("speech", { by: d.by, text: d.text });
      if (type === "touch") this.tell("touch", { by: d.by, thing: d.id });
      if (type === "death") this.tell("death", { who: d.id });
    });
    this.beat = 0;
  }
  get running() {
    return this.list.filter((p) => p.status === "running");
  }
  async start(file, code, by) {
    await this.ready;
    for (const p of this.running) if (p.file === file) this.stop(p.id);
    if (this.running.length >= MAX)
      throw Error("too many programs are running");
    const p = {
      id: "program_" + ++this.seq,
      file,
      by,
      code,
      status: "running",
      log: [],
      effects: [],
      pong: performance.now(),
      count: 0,
    };
    this.list = [...this.list.slice(-20), p];
    this.port.postMessage({
      op: "start",
      id: p.id,
      code,
      free: this.host.free(),
      snap: this.world.snapshot(),
    });
    // Long enough to learn whether it worked at all.
    await new Promise((ok) => {
      p.settled = ok;
      setTimeout(ok, 700);
    });
    // From here on its end is news to whoever wrote it.
    p.told = true;
    return p;
  }
  stop(id, status = "stopped") {
    const p = this.list.find((p) => p.id === id || p.file === id);
    if (!p) throw Error("no such program");
    if (p.status !== "running") return p;
    p.status = status;
    p.settled?.();
    this.port?.postMessage({ op: "kill", id: p.id });
    this.world.emit("program", { program: p });
    return p;
  }
  stopAll() {
    for (const p of this.running) this.stop(p.id);
  }
  tell(name, data) {
    for (const p of this.running)
      this.port.postMessage({
        op: "send",
        id: p.id,
        data: { event: name, data },
      });
  }
  print(p, text, error) {
    p.log = [...p.log, { text: String(text).slice(0, 300), error }].slice(-12);
  }
  receive({ id, data }) {
    const p = this.list.find((p) => p.id === id);
    if (!p || p.status !== "running" || !data) return;
    p.pong = performance.now();
    if (data.log !== undefined) this.print(p, data.log);
    if (data.error !== undefined) {
      this.print(p, data.error, true);
      p.failed = true;
      if (data.fatal) this.stop(id, "crashed");
    }
    if (data.idle) this.stop(id, "finished");
    if (data.started) p.settled?.();
    if (Array.isArray(data.do))
      for (const c of data.do) {
        if (++p.count > RATE) {
          if (p.count === RATE + 1)
            this.print(p, "too many changes a second, some were skipped", true);
          break;
        }
        try {
          this.exec(c, p);
          const line = DID[c[0]];
          if (p.effects.length < 8 && !p.effects.includes(line))
            p.effects.push(line);
        } catch (e) {
          p.failed = true;
          if (p.last !== e.message) this.print(p, (p.last = e.message), true);
        }
      }
  }
  exec([op, a, b], p) {
    if (POWERS.includes(op)) {
      if (!this.host.free()) throw Error("the room does not obey");
      return this.host[op](a, b, p);
    }
    switch (op) {
      case "forge":
        return this.host.forge(p);
      case "exam": {
        let score;
        try {
          score = grade(a);
        } catch (e) {
          score = { error: e.message };
        }
        this.port.postMessage({
          op: "send",
          id: p.id,
          data: { score: { ...score, n: b } },
        });
        return score.error || this.host.exam(score, p);
      }
      case "light":
        return this.host.light(a || {});
      case "sound":
        return this.host.sound(+a || 440, Math.min(3, +b || 0.2));
      case "say":
        return this.host.speak(String(a).slice(0, 200), p);
      default:
        throw Error("unknown request");
    }
  }
  update(dt) {
    this.beat += dt;
    if (this.beat < 0.1 || !this.running.length) return;
    this.beat = 0;
    this.second = (this.second || 0) + 1;
    const snap = this.world.snapshot(),
      now = performance.now();
    for (const p of this.running) {
      if (this.second % 10 === 0) p.count = 0;
      if (now - p.pong > 30000) {
        this.print(p, "stopped responding", true);
        this.stop(p.id, "frozen");
        continue;
      }
      this.port.postMessage({ op: "send", id: p.id, data: { snap } });
    }
  }
}
