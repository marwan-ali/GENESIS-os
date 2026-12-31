// Runs agent programs one at a time, each in a brand-new isolated worker.
import worker from "../../engine/sandbox-worker.js?raw";
const VERSION = "0.29.3",
  BASE = "runtime/" + VERSION + "/",
  LIBS = { numpy: [], mpmath: [], sympy: ["mpmath"] };
export function libraries(code) {
  const found = new Set();
  for (const line of code.match(/^[ \t]*(?:import|from)[ \t].*$/gm) || [])
    for (const k of Object.keys(LIBS))
      if (new RegExp("\\b" + k + "\\b").test(line))
        for (const x of [...LIBS[k], k]) found.add(x);
  return [...found];
}
async function get(name) {
  const url = new URL(BASE + name, document.baseURI).href;
  let cache;
  try {
    cache = await caches.open("genesis-python-" + VERSION);
    const hit = await cache.match(url);
    if (hit) return hit;
  } catch {}
  const r = await fetch(url);
  if (!r.ok) throw Error(name + " " + r.status);
  try {
    await cache?.put(url, r.clone());
  } catch {} // Full storage: run without the cache.
  return r;
}
const buffer = async (name) => (await get(name)).arrayBuffer();
export class Python {
  queue = Promise.resolve();
  generation = 0;
  id = 0;
  spare = null;
  run(rules, code, input) {
    const generation = this.generation;
    const job = this.queue.then(() =>
      generation === this.generation
        ? this.execute(rules, code, JSON.stringify(input))
        : { error: "Interrupted" },
    );
    const safe = job.then(
      (out) => ({
        ms: Number.isFinite(out.ms) ? Math.max(0, Math.round(out.ms)) : 0,
        text: String(out.text ?? "").slice(0, 16000),
        error: String(out.error ?? "").slice(-1000),
        boot: out.boot,
        wasm: out.wasm,
      }),
      (e) => ({ ms: 0, text: "", error: e.message }),
    );
    this.queue = safe;
    return safe;
  }
  open() {
    return (this.frame ??= this.connect().catch((e) => {
      this.close();
      throw e;
    }));
  }
  async connect() {
    const generation = this.generation;
    const stop = new Promise((_, fail) => (this.cancel = fail));
    stop.catch(() => {});
    this.stop = stop;
    const work = (async () => {
      const [asm, api, wasm, stdlib, lock] = await Promise.all([
        get("pyodide.asm.js").then((r) => r.text()),
        get("pyodide.js").then((r) => r.text()),
        buffer("pyodide.asm.wasm"),
        buffer("python_stdlib.zip"),
        buffer("pyodide-lock.json"),
      ]);
      if (generation !== this.generation) throw Error("Interrupted");
      const frame = document.createElement("iframe");
      frame.sandbox = "allow-scripts";
      frame.hidden = true;
      frame.src = "sandbox.html";
      this.element = frame;
      this.packages = JSON.parse(new TextDecoder().decode(lock)).packages;
      await new Promise((ok) => {
        frame.onload = ok;
        document.body.append(frame);
      });
      const { port1, port2 } = new MessageChannel();
      this.port = port1;
      this.waiting = new Map();
      await new Promise((ok, fail) => {
        port1.onmessage = ({ data }) => {
          if (data.type === "loaded") ok();
          else if (data.type === "failed") fail(Error(data.error));
          else this.waiting.get(data.id)?.(data.data);
        };
        frame.contentWindow.postMessage(
          { script: [asm, api, worker].join("\n"), wasm, stdlib, lock },
          "*",
          [port2, wasm, stdlib, lock],
        );
      });
    })();
    work.catch(() => {});
    await Promise.race([work, stop]);
  }
  boot(ramMB) {
    const id = ++this.id,
      port = this.port;
    const w = { ramMB, handler: null, kill: () => {} };
    w.kill = () => {
      this.waiting.delete(id);
      port.postMessage({ op: "kill", id });
    };
    w.send = (job) => port.postMessage({ op: "exec", id, job });
    w.ready = new Promise((ok, fail) => {
      this.waiting.set(id, (m) => {
        if (w.handler) return w.handler(m);
        m?.error ? fail(Error(String(m.error))) : ok(m?.ready);
      });
    });
    w.ready.catch(() => {});
    port.postMessage({ op: "boot", id, ramMB });
    return w;
  }
  async execute(rules, code, input) {
    const start = performance.now(),
      generation = this.generation;
    let w, timer;
    try {
      await this.open();
      const libs = libraries(code),
        wheels = {};
      for (const k of libs) {
        const name = this.packages[k].file_name;
        wheels[name] = await buffer(name);
      }
      if (generation !== this.generation) throw Error("Interrupted");
      if (this.spare?.ramMB === rules.ramMB) w = this.spare;
      else {
        this.spare?.kill();
        w = this.boot(rules.ramMB);
      }
      this.spare = null;
      const late = (ms, text) =>
        new Promise((_, fail) => {
          clearTimeout(timer);
          timer = setTimeout(() => fail(Error(text)), ms);
        });
      await Promise.race([w.ready, this.stop, late(90000, "Startup timeout")]);
      let boot;
      const done = new Promise((ok, fail) => {
        w.handler = (m) => {
          if (m?.running && boot == null) {
            boot = performance.now() - start;
            // The program's own deadline starts once its libraries are ready.
            late(rules.timeoutSeconds * 1000, "Timeout").catch(fail);
          } else ok({ ...m, boot });
        };
      });
      w.send({ code, input, libs, wheels });
      const out = await Promise.race([
        done,
        this.stop,
        late(90000, "Startup timeout"),
      ]);
      return out;
    } finally {
      clearTimeout(timer);
      w?.kill();
      // Agents that use Python use it again: have the next worker ready.
      if (w && generation === this.generation)
        this.spare = this.boot(rules.ramMB);
    }
  }
  close() {
    this.element?.remove();
    this.port?.close();
    this.element = this.port = this.frame = this.spare = null;
  }
  // Gives the memory back to the phone.
  dispose() {
    this.generation++;
    this.cancel?.(Error("Interrupted"));
    this.close();
  }
}
