// DeepSeek through OpenRouter, straight from this page. The key stays in memory.
const URL = "https://openrouter.ai/api/v1/";
export const FALLBACK = "deepseek/deepseek-v4.1-flash";
// Only DeepSeek models that can act.
export async function models() {
  const r = await fetch(URL + "models");
  if (!r.ok) throw Error("HTTP " + r.status);
  const { data } = await r.json();
  return pick(data);
}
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
export class DeepSeek {
  constructor({ key, model, onCost }) {
    Object.assign(this, { key, model, onCost, quiet: true });
  }
  async next({ messages, tools, signal }) {
    const limit = AbortSignal.any([signal, AbortSignal.timeout(90000)]);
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
      if (e.name === "AbortError") throw e;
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
