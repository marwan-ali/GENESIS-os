// DeepSeek through OpenRouter, straight from this page. The key stays in memory.
const URL = "https://openrouter.ai/api/v1/";
export const FALLBACK = "deepseek/deepseek-v4.1-flash";
// Only DeepSeek models that accept pictures and can act.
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
        m.architecture?.input_modalities?.includes("image") &&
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
        max_tokens: 3500,
        // Long silent reasoning would freeze a body that lives in real time.
        ...(this.quiet ? { reasoning: { enabled: false } } : {}),
        usage: { include: true },
      }),
    });
    const body = await r.json().catch(() => ({}));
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
    if (!m) throw Error("empty reply");
    return m;
  }
}
// A written scene, for looking around without a key. Not a mind.
const act = (name, a = {}) => ({ name, a });
const SCENES = [
  [
    [
      "سقف. لا أعرفه.",
      act("turn", { degrees: -60 }),
      act("say", { text: "مرحباً؟ هل استيقظ أحد؟" }),
    ],
    [
      "هناك شخص آخر هنا.",
      act("walk_to", { target: "orange" }),
      act("say", { text: "هل تعرف هذا المكان؟" }),
    ],
    [
      "لا باب. ولا باب واحد.",
      act("look_at", { target: "computer" }),
      act("computer_read", { page: "help" }),
    ],
    [
      "يقول إن الغرفة تصغي إلى ما يُكتب هنا.",
      act("computer_write", {
        file: "moon.js",
        code: `// هل تصغي؟
const id = room.create({ shape: "sphere", size: 0.5, position: [0, 1.3, 0], color: "#ffd27a", glow: 1.4, mass: 0, name: "قمر صغير" });
room.every(50, () => {
  const a = room.time;
  room.change(id, { position: [Math.cos(a) * 1.3, 1.5 + Math.sin(a * 2) * 0.2, Math.sin(a) * 1.3] });
});
console.log("made", id);`,
      }),
    ],
    [
      "لقد أصغت.",
      act("stand"),
      act("say", { text: "كتبتُه، وها هو هنا." }),
      act("wait", { seconds: 6 }),
    ],
    [
      "لا ينبغي أن أكون الوحيد القادر على هذا.",
      act("walk_to", { target: "orange" }),
      act("say", { text: "جرّب أنت. اكتب شيئاً." }),
      act("wait", { seconds: 20 }),
    ],
  ],
  [
    [
      "يداي. أهاتان لي؟",
      act("wait", { seconds: 4 }),
      act("turn", { degrees: 70 }),
    ],
    [
      "صوت. إذن لستُ وحدي.",
      act("say", { text: "أنا مستيقظ. لا أعرف اسمي." }),
      act("wait", { seconds: 2 }),
      act("lie_down"),
      act("wait", { seconds: 12 }),
      act("walk_to", { target: "table" }),
    ],
    [
      "إنه مسدس. لماذا يترك أحدٌ هذا هنا؟",
      act("take", { target: "pistol" }),
      act("say", { text: "يوجد مسدس هنا. إنه محشو." }),
    ],
    [
      "أريد أن أعرف إن كان حقيقياً.",
      act("shoot", { target: "wall_south" }),
      act("say", { text: "إنه حقيقي." }),
      act("put_down", { on: "table" }),
    ],
    [
      "ضوءٌ يدور حولنا.",
      act("look_at", { target: "computer" }),
      act("say", { text: "ماذا فعلت؟" }),
      act("gesture", { kind: "shake" }),
    ],
    ["", act("sit", { on: "mattress_2" }), act("wait", { seconds: 20 })],
  ],
  [
    ["سأبقى ساكناً. لم يرياني بعد.", act("wait", { seconds: 9 })],
    [
      "",
      act("walk_to", { target: "mug" }),
      act("take", { target: "mug" }),
      act("say", { text: "فارغ. طبعاً." }),
    ],
    ["", act("wait", { seconds: 25 })],
  ],
  [
    [
      "الجدار بارد.",
      act("walk_to", { target: "wall_north" }),
      act("touch", { target: "wall_north" }),
    ],
    ["", act("sit", { on: "floor" }), act("wait", { seconds: 25 })],
  ],
];
export class Script {
  constructor() {
    this.at = new Map();
  }
  async next({ mind }) {
    await mind.person.pause(0.9);
    const order = [...mind.world.people.keys()].indexOf(mind.person.id),
      i = this.at.get(order) || 0;
    this.at.set(order, i + 1);
    const [content, ...calls] = SCENES[order % SCENES.length][i] || [
      "",
      act("wait", { seconds: 15 }),
    ];
    return {
      content,
      tool_calls: calls.map((c, k) => ({
        id: `s${order}_${i}_${k}`,
        type: "function",
        function: { name: c.name, arguments: JSON.stringify(c.a) },
      })),
    };
  }
}
