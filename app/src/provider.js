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
export class DeepSeek {
  constructor({ key, model, onCost, patience = 90 }) {
    Object.assign(this, { key, model, onCost, patience, quiet: true });
  }
  async next({ messages, tools, signal }) {
    const limit = AbortSignal.any([
      signal,
      AbortSignal.timeout(this.patience * 1000),
    ]);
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
        // Long silent reasoning would freeze a body that lives in real time.
        ...(this.quiet ? { reasoning: { enabled: false } } : {}),
        usage: { include: true },
      }),
    });
    const body = await r.json().catch((e) => {
      // Broken off in the middle is not the same as broken.
      if (/Abort|Timeout/.test(e.name)) throw e;
      return {};
    });
    const problem = body.error || body.choices?.[0]?.error;
    if (!r.ok || problem) {
      const text = problem?.message || "HTTP " + r.status;
      if (this.quiet && /reasoning/i.test(text)) {
        this.quiet = false;
        return this.next({ messages, tools, signal });
      }
      const e = Error(text);
      e.status = problem?.code || r.status;
      throw e;
    }
    this.onCost(+body.usage?.cost || 0);
    const m = body.choices?.[0]?.message;
    if (!m) throw Error("ردّ فارغ.");
    return m;
  }
}
// Who thinks with what. Two think for free, the rest with DeepSeek. Whoever's model fails borrows the next one down the list.
export class Crew {
  real = true;
  constructor({ key, main, free, light, boss, onCost, onSwitch }) {
    this.rows = {
      main: [main],
      free: [...free, light, main],
      boss: [boss, main],
    };
    for (const k in this.rows)
      this.rows[k] = [...new Set(this.rows[k].filter(Boolean))];
    Object.assign(this, {
      key,
      onCost,
      onSwitch,
      minds: {},
      rest: {},
      now: {},
    });
  }
  // Seconds between thoughts: what is free is also counted.
  pace(tier) {
    return tier === "free" ? 25 : 7;
  }
  async next(ask) {
    const { id, tier = "main" } = ask.mind.person,
      row = this.rows[tier];
    for (const model of row) {
      const last = model === row.at(-1);
      if (!last && this.rest[model] > Date.now()) continue;
      const m = (this.minds[model] ||= new DeepSeek({
        key: this.key,
        model,
        onCost: this.onCost,
        patience: last ? 90 : 35,
      }));
      try {
        const reply = await m.next(ask);
        if (
          !reply.tool_calls?.length &&
          !String(reply.content || "").trim() &&
          !last
        )
          throw Error("ردّ فارغ.");
        // Another model may not accept this one's private notes.
        if (tier !== "main") delete reply.reasoning_details;
        if (this.now[id] !== model) {
          const before = this.now[id];
          this.now[id] = model;
          this.onSwitch?.(id, model, before);
        }
        return reply;
      } catch (e) {
        if (e.name === "AbortError" || e.status === 401 || last) throw e;
        const daily = e.status === 429 && /per.day|daily/i.test(e.message);
        // The daily count is one for all free models, and starts over at
        // midnight in Greenwich.
        for (const f of daily ? row.filter((r) => /free$/.test(r)) : [model])
          this.rest[f] = daily
            ? new Date().setUTCHours(24, 0, 0, 0)
            : Date.now() + (e.status === 429 ? 60000 : 300000);
      }
    }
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
