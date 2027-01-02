// DeepSeek through OpenRouter, straight from this page. The key stays in memory.
const URL = "https://openrouter.ai/api/v1/";
export const FALLBACK = "deepseek/deepseek-v4.1-flash";
// Only DeepSeek models that can act.
export async function models() {
  const r = await fetch(URL + "models");
  if (!r.ok) throw Error("HTTP " + r.status);
  const { data } = await r.json();
  return { main: pick(data), free: pickFree(data), light: pickLight(data) };
}
const row = (m) => ({
  id: m.id,
  name: m.name,
  in: m.pricing?.prompt * 1e6,
  out: m.pricing?.completion * 1e6,
});
const acts = (m) =>
  // ":batch" and its like do not answer in a conversation.
  !/:(?!free$)/.test(m.id) &&
  m.supported_parameters?.includes("tools") &&
  !(m.context_length < 32000) &&
  !/guard|safe|ocr|embed|image|audio/i.test(m.id);
// Families that know Arabic well enough to hold a conversation, best first.
const SPEAK = [
  "deepseek",
  "qwen",
  "google",
  "z-ai",
  "moonshot",
  "openai",
  "meta-llama",
  "mistral",
  "nvidia",
];
const rank = (m) => {
  const i = SPEAK.findIndex((f) => m.id.startsWith(f));
  return i < 0 ? 99 : i;
};
// OpenRouter's own router takes whichever free model is awake.
export const ROUTER = {
  id: "openrouter/free",
  name: "أيّ نموذج مجاني",
  in: 0,
  out: 0,
};
export const pickFree = (data) => [
  ...data
    .filter((m) => m.id.endsWith(":free") && acts(m))
    .sort((a, b) => rank(a) - rank(b) || b.created - a.created)
    .map(row),
  ROUTER,
];
// The cheapest that can act: not clever, and that is the point.
export const pickLight = (data) =>
  data
    .filter((m) => +m.pricing?.prompt > 0 && acts(m) && rank(m) < 99)
    .map(row)
    .sort((a, b) => a.in * 10 + a.out - b.in * 10 - b.out)
    .slice(0, 12);
export const pick = (data) =>
  data
    .filter(
      (m) =>
        m.id.startsWith("deepseek/") &&
        m.supported_parameters?.includes("tools"),
    )
    .sort(
      (a, b) =>
        (b.id === FALLBACK) - (a.id === FALLBACK) || b.created - a.created,
    )
    .map((m) => ({
      id: m.id,
      name: m.name,
      in: m.pricing?.prompt * 1e6,
      out: m.pricing?.completion * 1e6,
    }));
// Is this key good? Asks OpenRouter, which answers without charging.
export async function check(key) {
  const r = await fetch(URL + "key", {
    headers: { Authorization: "Bearer " + key },
    signal: AbortSignal.timeout(15000),
  });
  if (r.ok) return true;
  if (r.status === 401 || r.status === 403) return false;
  throw Error("HTTP " + r.status);
}
// Puts a reply together from the pieces it arrives in.
export async function gather(r, onFirst) {
  const m = {
    role: "assistant",
    content: "",
    tool_calls: [],
    reasoning_details: [],
  };
  let usage,
    rest = "",
    first = true,
    some = false;
  const reader = r.body.getReader(),
    text = new TextDecoder();
  const line = (l) => {
    if (!l.startsWith("data:")) return;
    l = l.slice(5).trim();
    if (!l || l === "[DONE]") return;
    const c = JSON.parse(l);
    if (c.error || c.choices?.[0]?.error)
      throw fault(c.error || c.choices[0].error);
    if (c.usage) usage = c.usage;
    const d = c.choices?.[0]?.delta;
    if (!d) return;
    if (
      d.content ||
      d.tool_calls?.length ||
      d.reasoning ||
      d.reasoning_details?.length
    ) {
      some = true;
      if (first) ((first = false), onFirst?.());
    }
    if (d.content) m.content += d.content;
    for (const t of d.tool_calls || []) {
      const o = (m.tool_calls[t.index ?? 0] ||= {
        id: "",
        type: "function",
        function: { name: "", arguments: "" },
      });
      if (t.id) o.id = t.id;
      if (t.function?.name) o.function.name ||= t.function.name;
      if (t.function?.arguments) o.function.arguments += t.function.arguments;
    }
    for (const t of d.reasoning_details || []) {
      const o = m.reasoning_details.at(-1);
      if (o && o.type === t.type && o.index === t.index) {
        for (const k of ["text", "summary", "data"])
          if (t[k]) o[k] = (o[k] || "") + t[k];
        if (t.signature) o.signature = t.signature;
      } else m.reasoning_details.push({ ...t });
    }
  };
  for (;;) {
    const { done, value } = await reader.read();
    rest += done ? "\n" : text.decode(value, { stream: true });
    const all = rest.split("\n");
    rest = all.pop();
    all.forEach(line);
    if (done) break;
  }
  m.tool_calls = m.tool_calls.filter((t) => t?.function.name);
  for (const t of m.tool_calls)
    t.id ||= "c" + Math.random().toString(36).slice(2);
  if (!m.tool_calls.length) delete m.tool_calls;
  if (!m.reasoning_details.length) delete m.reasoning_details;
  return { message: some ? m : null, usage };
}
const fault = (p, status) => {
  const e = Error(p?.message || "HTTP " + status);
  e.status = +p?.code || status;
  return e;
};
export class DeepSeek {
  constructor({ key, model, onCost, fast }) {
    Object.assign(this, { key, model, onCost, fast, quiet: true });
  }
  async next({ messages, tools, signal, onFirst, onStart, line }) {
    const leave = await line?.enter(signal);
    onStart?.();
    const stop = new AbortController(),
      limit = AbortSignal.any([signal, stop.signal]);
    let timer, body;
    // A reply may be long, but never silent for long.
    const alive = (s = 20) => {
      clearTimeout(timer);
      timer = setTimeout(
        () => stop.abort(new DOMException("صمت طويل", "TimeoutError")),
        s * 1000,
      );
    };
    alive(Math.max(25, 4 * (line?.lag || 0)));
    try {
      const r = await fetch(URL + "chat/completions", {
        method: "POST",
        signal: limit,
        headers: {
          Authorization: "Bearer " + this.key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: this.model,
          messages,
          tools,
          max_tokens: 3000,
          stream: true,
          // Long silent reasoning would freeze a body that lives in real time.
          reasoning: this.quiet ? { enabled: false } : { effort: "low" },
          // Of those who serve this model, whoever answers soonest.
          ...(this.fast ? { provider: { sort: "latency" } } : {}),
          usage: { include: true },
        }),
      });
      // It is all sent: the next one may go.
      leave?.();
      if (r.ok && /event-stream/.test(r.headers.get("content-type"))) {
        const watched = {
          body: r.body.pipeThrough(
            new TransformStream({
              transform(x, c) {
                // A comment that only keeps the line open is not an answer.
                if (x.length > 40) alive();
                c.enqueue(x);
              },
            }),
          ),
        };
        body = await gather(watched, onFirst);
      } else {
        const b = await r.json().catch((e) => {
          if (/Abort|Timeout/.test(e.name)) throw e;
          return {};
        });
        const problem = b.error || b.choices?.[0]?.error;
        if (!r.ok || problem) throw fault(problem, r.status);
        body = { message: b.choices?.[0]?.message, usage: b.usage };
      }
    } catch (e) {
      if (this.quiet && /reasoning/i.test(e.message)) {
        this.quiet = false;
        leave?.();
        return this.next({ messages, tools, signal, onFirst, onStart, line });
      }
      throw e;
    } finally {
      leave?.();
      clearTimeout(timer);
    }
    this.onCost(+body.usage?.cost || 0);
    const m = body.message;
    if (!m || (!m.tool_calls?.length && !String(m.content || "").trim()))
      throw Error("ردّ فارغ.");
    return m;
  }
}
// The phone's own line. Six minds sending at once choke a slow one, so few send
// at a time, and how long an answer takes to begin is remembered.
export class Line {
  lag = 0;
  #busy = 0;
  #queue = [];
  async enter(signal) {
    if (this.#busy >= 3)
      await new Promise((ok, no) => {
        const one = () => (signal?.removeEventListener("abort", quit), ok()),
          quit = () => {
            this.#queue = this.#queue.filter((q) => q !== one);
            no(new DOMException("", "AbortError"));
          };
        this.#queue.push(one);
        signal?.addEventListener("abort", quit);
      });
    else this.#busy++;
    let left = false;
    return () => {
      if (left) return;
      left = true;
      const next = this.#queue.shift();
      if (next) next();
      else this.#busy--;
    };
  }
  learn(s) {
    this.lag = this.lag ? this.lag * 0.7 + s * 0.3 : s;
  }
  // How long to wait before asking somebody else as well: asking twice over a
  // slow line only makes it slower.
  patience(s) {
    return Math.min(25, Math.max(s, 2.5 * this.lag));
  }
}
// Who thinks with what. Two think for free, the rest with DeepSeek. Nobody waits
// for a silent model: soon the next one is asked too, and whoever starts
// answering first is listened to.
export class Crew {
  real = true;
  constructor({ key, main, free, light, boss, onCost, onSwitch }) {
    // "!" asks the same model again, at whichever provider OpenRouter prefers.
    this.rows = {
      main: [main, main + "!", light],
      boss: [boss, boss + "!", main, light],
      free: [...free, light, main],
    };
    for (const k in this.rows)
      this.rows[k] = [
        ...new Set(this.rows[k].filter((x) => x && x !== "undefined!")),
      ];
    Object.assign(this, {
      key,
      onCost,
      onSwitch,
      minds: {},
      rest: {},
      now: {},
      slow: {},
      times: {},
      line: new Line(),
    });
  }
  // Seconds between thoughts: what is free is also counted.
  pace(tier) {
    return (
      (tier === "free" ? 14 : 5) + Math.min(8, Math.max(0, this.line.lag - 3))
    );
  }
  mind(id) {
    return (this.minds[id] ||= new DeepSeek({
      key: this.key,
      model: id.replace(/!$/, ""),
      fast: !/free$|!$/.test(id),
      onCost: this.onCost,
    }));
  }
  next(ask) {
    const { id, tier = "main" } = ask.mind.person,
      all = this.rows[tier],
      row = all.filter(
        (m, i) => i === all.length - 1 || !(this.rest[m] > Date.now()),
      ),
      t0 = Date.now(),
      runs = [];
    return new Promise((ok, no) => {
      let over = false,
        leader = null,
        timer,
        i = 0,
        open = 0;
      const end = (f, v, keep) => {
        over = true;
        clearTimeout(timer);
        ask.signal.removeEventListener("abort", quit);
        for (const r of runs) if (r !== keep) r.stop.abort();
        f(v);
      };
      const quit = () => end(no, new DOMException("", "AbortError"));
      ask.signal.addEventListener("abort", quit);
      const more = () => {
        clearTimeout(timer);
        if (over || i >= row.length) return;
        const model = row[i++],
          run = { model, stop: new AbortController() };
        runs.push(run);
        open++;
        this.mind(model)
          .next({
            ...ask,
            signal: run.stop.signal,
            line: this.line,
            onStart: () => {
              run.t = Date.now();
              clearTimeout(timer);
              if (!over && !leader)
                timer = setTimeout(
                  more,
                  this.line.patience(/free$/.test(model) ? 5 : 8) * 1000,
                );
            },
            onFirst: () => {
              if (over || leader) return;
              leader = run;
              this.line.learn((Date.now() - run.t) / 1000);
              clearTimeout(timer);
              for (const r of runs)
                if (r !== run) {
                  // Left behind twice: let it rest a while.
                  if ((this.slow[r.model] = (this.slow[r.model] || 0) + 1) > 1)
                    ((this.rest[r.model] = Date.now() + 120000),
                      (this.slow[r.model] = 0));
                  r.stop.abort();
                }
            },
          })
          .then(
            (reply) => {
              open--;
              if (over) return;
              if (tier !== "main") delete reply.reasoning_details;
              const name = model.replace(/!$/, ""),
                s = (Date.now() - t0) / 1000,
                before = this.now[id];
              if (!leader || leader === run) this.slow[model] = 0;
              const t = (this.times[id] ||= { n: 0, sum: 0, max: 0, by: {} });
              t.n++;
              t.sum += s;
              t.last = s;
              t.max = Math.max(t.max, s);
              t.by[name] = (t.by[name] || 0) + 1;
              if (before !== name) {
                this.now[id] = name;
                this.onSwitch?.(id, name, before);
              }
              end(ok, reply, run);
            },
            (e) => {
              open--;
              if (over) return;
              if (leader === run) leader = null;
              // No answer with a number means it never got there: the line is
              // down, which is no model's fault, and the others are no nearer.
              if (e.name === "TypeError") {
                e.offline = true;
                run.fault = e;
                if (!open) end(no, e);
                return;
              }
              if (e.name !== "AbortError") {
                (this.faults ||= {})[model] = e.message;
                if (e.status === 401) return end(no, e);
                const daily =
                  e.status === 429 && /per.day|daily/i.test(e.message);
                // The daily count is one for all free models, and starts over
                // at midnight in Greenwich.
                for (const f of daily
                  ? all.filter((r) => /free$/.test(r))
                  : [model])
                  this.rest[f] = daily
                    ? new Date().setUTCHours(24, 0, 0, 0)
                    : Date.now() + (e.status === 429 ? 30000 : 60000);
                if (daily)
                  while (i < row.length - 1 && /free$/.test(row[i])) i++;
                run.fault = e;
              }
              if (i < row.length && !leader) more();
              else if (!open) {
                const f = runs.findLast((r) => r.fault)?.fault || e;
                // All of them silent at once: that is the line too.
                if (runs.every((r) => r.fault?.name === "TimeoutError")) {
                  f.offline = true;
                  for (const r of runs) delete this.rest[r.model];
                }
                end(no, f);
              }
            },
          );
      };
      more();
    });
  }
}
// A written scene, for looking around without a key. Not minds.
const act = (name, a = {}) => ({ name, a });
const first = `// أول تجربة: أسماء لم يحملها أحد
const data = await lab.data("names");
const net = lab.model({
  data, context: 7, embed: 24,
  hidden: [640, 560],
});
await lab.train(net, data, {
  minutes: 3, decay: 0.02,
  stopWhenWorse: true,
  save: "first.net",
});
console.log(net.write(6, 0.8).join(" | "));`;
const SCENES = {
  manager: [
    [
      "يجب أن أبدأ بشيء عظيم.",
      act("say", {
        text: "صباح العظمة! قال لي رجل حكيم: النموذج مثل الكعكة. والرجل هو أنا.",
        mood: "excited",
      }),
      act("wait", { seconds: 5 }),
    ],
    [
      "لم يضحكوا. لم يسمعوا جيداً.",
      act("say", {
        text: "اليوم نصنع نموذجاً. لا أريد أن أشرح لكم ما النموذج، أريدكم أن تشرحوا لي، لأختبركم.",
        to: "zayd",
      }),
      act("use", { thing: "cake" }),
    ],
    [
      "سأجمعهم. الاجتماع يحلّ كل شيء.",
      act("call_meeting", { where: "board", about: "قمة العقول الكبرى" }),
      act("write_board", {
        text: "قمة العقول الكبرى\n١. المدير\n٢. كعكة\n٣. النموذج (ما هو؟)",
      }),
      act("wait", { seconds: 25 }),
    ],
    [
      "أنا أستحق هذا.",
      act("name_employee", { name: "أبو نبيل", why: "للمرة الثامنة" }),
      act("sit"),
      act("wait", { seconds: 50 }),
    ],
  ],
  zayd: [
    [
      "لا أحد يعرف ما يتكلم عنه.",
      act("gesture", { kind: "think" }),
      act("wait", { seconds: 6 }),
    ],
    [
      "قهوة أولاً.",
      act("use", { thing: "coffee" }),
      act("use", { thing: "mug" }),
    ],
    ["لنبدأ بما يمكن قياسه.", act("read_file", { name: "manual" })],
    [
      "خمسمئة ألف. فلنرَ.",
      act("write_file", { name: "first.js", text: first }),
      act("run", { name: "first.js" }),
    ],
    [
      "سيأخذ وقته.",
      act("message", {
        text: "بدأ التدريب. من يريد أن يكسر شيئاً فليكسره الآن.",
      }),
      act("walk_to", { target: "salma" }),
      act("say", { text: "النموذج يتدرّب وحده. تعالي نشرب شيئاً.", to: "salma" }),
    ],
    ["", act("sit", { on: "armchair_1" }), act("wait", { seconds: 60 })],
  ],
  salma: [
    [
      "أسماء؟ أم شعر؟",
      act("say", {
        text: "ماذا لو جعلناه يخترع أسماء لم يحملها أحد؟",
        to: "everyone",
        mood: "excited",
      }),
    ],
    [
      "سأرى ما لدى المنافس.",
      act("browse", { page: "rival" }),
      act("message", { text: "كليد متواضع أكثر مما تظنون." }),
    ],
    ["", act("play", { with: "karim", cell: 5 }), act("wait", { seconds: 20 })],
    ["", act("use", { thing: "bush_1" }), act("wait", { seconds: 50 })],
  ],
  yusuf: [
    [
      "ذلك المسدس على الحائط. لماذا؟",
      act("look_at", { target: "case" }),
      act("say", { text: "هل سأل أحدكم يوماً لماذا يوجد مسدس قرب الكعكة؟" }),
    ],
    ["", act("use", { thing: "cooler" }), act("use", { thing: "mug" })],
    [
      "",
      act("walk_to", { target: "layla" }),
      act("say", {
        text: "الشعر القديم أجمل من الأسماء. ألا ترين؟",
        to: "layla",
      }),
      act("wait", { seconds: 40 }),
    ],
  ],
  layla: [
    [
      "إن تركتهم فلن ننتهي أبداً.",
      act("say", { text: "الوقت يمرّ. من سيكتب السطر الأول؟", mood: "angry" }),
    ],
    [
      "",
      act("walk_to", { target: "board" }),
      act("gesture", { kind: "fold_arms" }),
      act("wait", { seconds: 15 }),
    ],
    ["", act("read_file", { name: "names" }), act("wait", { seconds: 60 })],
  ],
  karim: [
    [
      "إن أُغلق الفرع، ماذا أقول في البيت؟",
      act("gesture", { kind: "nervous" }),
      act("wait", { seconds: 8 }),
    ],
    ["", act("use", { thing: "fridge" }), act("wait", { seconds: 20 })],
    [
      "",
      act("take", { thing: "papers_5" }),
      act("throw", { at: "bin_5" }),
      act("wait", { seconds: 60 }),
    ],
  ],
};
export class Script {
  constructor() {
    this.at = {};
  }
  async next({ mind }) {
    await mind.person.pause(1 + Math.random() * 1.5);
    const id = mind.person.id,
      i = (this.at[id] = (this.at[id] ?? -1) + 1),
      [content, ...calls] = SCENES[id][i] || ["", act("wait", { seconds: 40 })];
    return {
      content,
      tool_calls: calls.map((c, k) => ({
        id: `s_${id}_${i}_${k}`,
        type: "function",
        function: { name: c.name, arguments: JSON.stringify(c.a) },
      })),
    };
  }
}
