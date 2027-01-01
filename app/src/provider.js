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
      "A ceiling. I don't know it.",
      act("turn", { degrees: -60 }),
      act("say", { text: "Hello? Is anyone awake?" }),
    ],
    [
      "Someone else is here.",
      act("walk_to", { target: "orange" }),
      act("say", { text: "Do you know this place?" }),
    ],
    [
      "No door. Not one.",
      act("look_at", { target: "computer" }),
      act("use_computer", { action: "open", app: "help" }),
    ],
    [
      "It says the room listens to what is written here.",
      act("use_computer", {
        action: "write",
        file: "moon.js",
        text: `// does it listen?
const id = room.create({ shape: "sphere", size: 0.5, position: [0, 1.3, 0], color: "#ffd27a", glow: 1.4, mass: 0, name: "small moon" });
room.every(50, () => {
  const a = room.time;
  room.change(id, { position: [Math.cos(a) * 1.3, 1.5 + Math.sin(a * 2) * 0.2, Math.sin(a) * 1.3] });
});
console.log("made", id);`,
      }),
      act("use_computer", { action: "run", file: "moon.js" }),
    ],
    [
      "It listened.",
      act("stand"),
      act("say", { text: "I wrote it, and it is here." }),
      act("wait", { seconds: 6 }),
    ],
    [
      "I should not be the only one who can do this.",
      act("walk_to", { target: "orange" }),
      act("say", { text: "You try. Type something." }),
      act("wait", { seconds: 20 }),
    ],
  ],
  [
    [
      "My hands. Are these mine?",
      act("wait", { seconds: 4 }),
      act("turn", { degrees: 70 }),
    ],
    [
      "A voice, so I am not alone.",
      act("say", { text: "I'm awake. I don't know my name." }),
      act("wait", { seconds: 2 }),
      act("lie_down"),
      act("wait", { seconds: 12 }),
      act("walk_to", { target: "table" }),
    ],
    [
      "It is a gun. Why would someone leave that.",
      act("take", { target: "pistol" }),
      act("say", { text: "There's a gun here. It's loaded." }),
    ],
    [
      "I want to know if it is real.",
      act("shoot", { target: "wall_south" }),
      act("say", { text: "It's real." }),
      act("put_down", { on: "table" }),
    ],
    [
      "There is a light moving around us.",
      act("look_at", { target: "computer" }),
      act("say", { text: "What did you do?" }),
      act("gesture", { kind: "shake" }),
    ],
    ["", act("sit", { on: "mattress_2" }), act("wait", { seconds: 20 })],
  ],
  [
    ["I keep still. They have not seen me.", act("wait", { seconds: 9 })],
    [
      "",
      act("walk_to", { target: "mug" }),
      act("take", { target: "mug" }),
      act("say", { text: "Empty. Of course." }),
    ],
    ["", act("wait", { seconds: 25 })],
  ],
  [
    [
      "The wall is cold.",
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
