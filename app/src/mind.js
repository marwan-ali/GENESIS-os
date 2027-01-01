// One mind per body. It loops at its own pace: see, think, act. No turns.
import * as THREE from "three";
// Nothing here hints at a purpose. Keep it that way.
export const SYSTEM = (
  p,
) => `You wake up in a room. You do not know who you are, where this is, or why you are here. Nobody has told you anything, and nobody will.

You have a body, and its skin is ${p.skinName}. Each message gives you what your eyes see as a picture, and what you notice, hear and feel. Everything you do with your body goes through the tools, and it takes real time. Others keep living while you think.

What you write outside the tools stays in your head. Nobody hears it. Keep it to a sentence or two. To be heard, use say. Speak English, briefly, the way people talk.

What happened long ago fades. Use remember for what you want to keep.`;
const fn = (
  name,
  description,
  properties = {},
  required = Object.keys(properties),
) => ({
  type: "function",
  function: {
    name,
    description,
    parameters: { type: "object", properties, required },
  },
});
const S = (description, more) => ({ type: "string", description, ...more }),
  N = (description) => ({ type: "number", description });
export const TOOLS = [
  fn("say", "Say something out loud. Everyone in the room hears it.", {
    text: S("the words"),
  }),
  fn("look_at", "Look at a thing or a person.", {
    target: S("its name as listed"),
  }),
  fn("turn", "Turn your body.", {
    degrees: N("positive is right, negative is left"),
  }),
  fn("walk_to", "Walk to a thing or a person.", {
    target: S("its name as listed"),
  }),
  fn("walk", "Walk some way without a target.", {
    degrees: N("0 is ahead, 90 right, -90 left, 180 behind"),
    metres: N("how far"),
  }),
  fn("touch", "Put your hand on a thing or a person.", {
    target: S("its name as listed"),
  }),
  fn("take", "Pick something up.", { target: S("its name as listed") }),
  fn(
    "put_down",
    "Put down what you hold.",
    { on: S("a thing to put it on, or floor") },
    [],
  ),
  fn("give", "Hand what you hold to someone.", { person: S("who") }),
  fn("throw", "Throw what you hold at something.", {
    target: S("its name as listed"),
  }),
  fn("shoot", "Fire the pistol you hold.", {
    target: S("the thing or person to aim at"),
  }),
  fn("sit", "Sit down, on a chair, a mattress or the floor.", {
    on: S("its name, or floor"),
  }),
  fn("stand", "Stand up."),
  fn("lie_down", "Lie down."),
  fn("gesture", "Move your body to express something.", {
    kind: S("", {
      enum: ["wave", "nod", "shake", "dance", "jump", "thumbs_up", "punch"],
    }),
  }),
  fn(
    "use_computer",
    "Use the computer: open an app on the desktop, write a file in the editor, run it, stop it, delete it.",
    {
      action: S("", { enum: ["open", "write", "run", "stop", "delete"] }),
      app: S("for open: editor, files, programs or help"),
      file: S("file name, such as test.js"),
      text: S("for write: the whole content of the file"),
    },
    ["action"],
  ),
  fn("remember", "Keep something in mind for good.", {
    note: S("one sentence"),
  }),
  fn(
    "wait",
    "Stay as you are and let time pass. Ends early if something happens.",
    { seconds: N("1 to 30") },
  ),
];
const side = (deg) => {
  const a = Math.abs(deg);
  if (a < 12) return "ahead";
  const s = deg > 0 ? "right" : "left";
  return a < 40 ? "slightly " + s : a < 120 ? "to the " + s : "behind, " + s;
};
const KEEP = 36; // messages
export class Mind {
  constructor({ person, world, computer, provider, eyes, host }) {
    Object.assign(this, { person, world, computer, provider, eyes, host });
    this.messages = [];
    this.notes = [];
    this.news = ["You wake up."];
    this.thought = "";
    this.state = "asleep";
    this.places = new Map();
    world.on((type, d) => this.sense(type, d));
  }
  label(id) {
    return id === this.person.id ? "you" : id;
  }
  // What reaches this body of the things that happen.
  sense(type, d) {
    const me = this.person.id;
    if (!this.person.alive && type !== "revived") return;
    const mine = d?.by === me || d?.id === me;
    const tell = (t, level = 0) => {
      this.news.push(t);
      if (this.news.length > 30) this.news.shift();
      if (level) this.stir(level);
    };
    switch (type) {
      case "said":
        return mine || tell(`${d.by} says: "${d.text}"`, 1);
      case "shot": {
        const at = d.hit?.person
          ? this.label(d.hit.person.id)
          : d.hit?.thing
            ? "the " + d.hit.thing.name
            : "nothing";
        return (
          d.by === me ||
          tell(
            `A gunshot, very loud. ${d.by} fired the pistol and hit ${at}.`,
            2,
          )
        );
      }
      case "click":
        return (
          mine || tell(`${d.by} pulls the trigger. The pistol only clicks.`, 2)
        );
      case "hurt":
        return d.id === me
          ? tell(d.health ? "You are hit. It hurts badly." : "", 2)
          : tell(`${d.id} is hurt.`, 1);
      case "death":
        return mine || tell(`${d.id} falls and does not move.`, 2);
      case "revived":
        return d.id === me
          ? tell("You open your eyes. You remember falling.", 2)
          : tell(`${d.id} moves again.`, 2);
      case "altered":
        return d.id === me
          ? tell(
              `Something changes you: your ${d.what.join(" and ")}. Nobody touched you.`,
              2,
            )
          : tell(
              `The ${d.what.join(" and ")} of ${d.id} changes in an instant.`,
              1,
            );
      case "returned":
        return d.id === me
          ? tell("You fell for a long time. Now you are in the room again.", 2)
          : tell(`${d.id} drops into the room from nowhere.`, 1);
      case "appeared":
        return tell(
          `Out of nowhere, something appears: ${d.name} (${d.id}).`,
          1,
        );
      case "vanished":
        return tell(`The ${d.name} (${d.id}) stops existing.`, 1);
      case "broken":
        return tell(
          `The ${this.world.things.get(d.id)?.name || d.id} ${d.broken ? "breaks" : "is whole again"}.`,
          1,
        );
      case "touch":
        return d.id === me && d.by !== me ? tell(`${d.by} touches you.`, 1) : 0;
      case "gave":
        return d.to === me
          ? tell(`${d.by} puts the ${d.name} in your hand.`, 1)
          : 0;
      case "did":
        return (
          mine ||
          (this.canSee(this.world.people.get(d.by)) &&
            tell(`${d.by} ${d.text}.`))
        );
      case "speaker":
        return tell(`The computer says: "${d.text}"`, 1);
      case "gravity":
        return tell("Your weight changes.", 2);
    }
  }
  // 1 ends waiting, 2 breaks off whatever is going on.
  stir(level) {
    this.woken?.();
    if (level < 2) return;
    this.broke = true;
    if (this.state === "thinking") this.abort?.abort();
    else if (this.acting && this.acting !== "shoot") this.person.interrupt();
  }
  canSee(o) {
    if (!o) return false;
    const p = this.person,
      e = p.eye(),
      c = o.pos ? o.eye() : new THREE.Vector3(...o.position);
    const d = c.clone().sub(e),
      far = d.length(),
      dir = d.normalize();
    if (dir.dot(p.sight()) < 0.62) return false;
    const hit = this.world.trace(e, dir, p);
    return (
      !hit || hit.person === o || hit.thing === o || hit.distance > far - 0.12
    );
  }
  where(o) {
    const p = this.person,
      [x, z] = o.pos ? [o.pos.x, o.pos.z] : [o.position[0], o.position[2]];
    const yaw = Math.atan2(x - p.pos.x, z - p.pos.z),
      off = Math.atan2(Math.sin(p.yaw - yaw), Math.cos(p.yaw - yaw));
    return `${Math.hypot(x - p.pos.x, z - p.pos.z).toFixed(1)} m ${side(THREE.MathUtils.radToDeg(off))}`;
  }
  observe() {
    const p = this.person,
      w = this.world,
      out = [];
    const news = this.news.splice(0).filter(Boolean);
    if (news.length) out.push(news.join("\n"));
    const see = [];
    for (const o of w.people.values())
      if (o !== p && this.canSee(o))
        see.push(
          `${o.id} (a person, ${o.alive ? o.posture : "on the floor, not moving"}${o.holding ? ", holding the " + o.holding.name : ""}), ${this.where(o)}`,
        );
    const shell = /^(floor|ceiling|wall_)/;
    let more = 0;
    for (const t of w.things.values()) {
      if (shell.test(t.id) || t.heldBy || !this.canSee(t)) continue;
      if (see.length > 24) {
        more++;
        continue;
      }
      see.push(
        `${t.id}${t.name !== t.id ? ` (${t.name}${t.text ? `: "${t.text}"` : ""})` : ""}, ${this.where(t)}`,
      );
    }
    out.push(
      "In view: " +
        (see.join("; ") || "nothing in particular") +
        (more ? `; and ${more} more` : "") +
        ".",
    );
    // A body knows what is behind its back, as it last saw it.
    const known = [];
    for (const o of [...w.people.values(), ...w.things.values()]) {
      if (o === p || shell.test(o.id)) continue;
      if (o.heldBy) this.places.delete(o.id);
      else if (this.canSee(o))
        this.places.set(o.id, {
          position: o.pos ? o.pos.toArray() : [...o.position],
        });
      else if (this.places.has(o.id))
        known.push(`${o.id}, ${this.where(this.places.get(o.id))}`);
    }
    if (known.length)
      out.push(
        "Out of view, where you last saw it: " +
          known.slice(0, 16).join("; ") +
          ".",
      );
    const body = [`You are ${p.posture}`];
    if (p.holding)
      body.push(
        `holding the ${p.holding.name}${p.holding.bullets !== undefined ? `, ${p.holding.bullets} bullets in it` : ""}`,
      );
    if (p.health < 100) body.push(p.health < 40 ? "badly hurt" : "hurt");
    if (p.scale > 1.3) body.push("much bigger than you were");
    if (p.scale < 0.75) body.push("much smaller than you were");
    out.push(body.join(", ") + ".");
    if (this.near(w.things.get("computer"), 1.5) && !this.computer.broken) {
      // The same page again would only crowd out memory.
      const text = this.computer.text(),
        same = text === this.page && --this.fresh > 0;
      if (!same) [this.page, this.fresh] = [text, 8];
      out.push(
        same
          ? "The screen shows the same as before."
          : "On the screen:\n" + text,
      );
    }
    const s = Math.floor(w.time);
    out.push(
      `About ${s < 90 ? s + " seconds" : Math.round(s / 60) + " minutes"} since you first woke.`,
    );
    if (this.notes.length) out.push("You remember: " + this.notes.join(" · "));
    return out.join("\n\n");
  }
  near(t, r) {
    return (
      t &&
      Math.hypot(
        t.position[0] - this.person.pos.x,
        t.position[2] - this.person.pos.z,
      ) < r
    );
  }
  find(name) {
    const n = String(name ?? "")
      .trim()
      .toLowerCase()
      .replace(/^the /, "");
    const all = [...this.world.people.values(), ...this.world.things.values()];
    const at =
      all.find((o) => o.id.toLowerCase() === n) ||
      all.find((o) => o.name?.toLowerCase() === n);
    if (!at) throw Error(`there is no ${name}`);
    if (at === this.person) throw Error("that is you");
    return at;
  }
  spot(o) {
    return o.pos ? [o.pos.x, o.pos.z] : [o.position[0], o.position[2]];
  }
  async go(o) {
    const [x, z] = this.spot(o);
    const r = o.pos
      ? 1.3
      : Math.max(
          0.75,
          Math.min(2.4, Math.hypot(o.size[0], o.size[2]) / 2 + 0.45),
        );
    const there = await this.person.walk(x, z, r, []);
    await this.person.face(...this.spot(o));
    this.person.look = o;
    return there;
  }
  async act(name, a) {
    const p = this.person,
      w = this.world,
      did = (text) => w.emit("did", { by: p.id, text });
    switch (name) {
      case "say": {
        const text = String(a.text || "")
          .trim()
          .slice(0, 400);
        if (!text) throw Error("no words come out");
        p.talk = 0.8 + text.length / 16;
        w.emit("said", { by: p.id, text });
        await p.pause(Math.min(5, p.talk * 0.7));
        return "said";
      }
      case "look_at": {
        const o = this.find(a.target);
        await p.face(...this.spot(o));
        p.look = o;
        await p.pause(0.6);
        return "you look at " + o.id;
      }
      case "turn":
        await p.turn(Math.max(-180, Math.min(180, +a.degrees || 0)));
        return "you turn";
      case "walk_to": {
        const o = this.find(a.target);
        did("walks to " + o.id);
        return (await this.go(o))
          ? "you are at " + o.id
          : "you cannot get closer to " + o.id;
      }
      case "walk": {
        const y = p.yaw - THREE.MathUtils.degToRad(+a.degrees || 0),
          m = Math.max(0.2, Math.min(8, +a.metres || 1));
        p.look = null;
        const there = await p.walk(
          p.pos.x + Math.sin(y) * m,
          p.pos.z + Math.cos(y) * m,
        );
        return there ? "you walked" : "something stops you";
      }
      case "touch": {
        const o = this.find(a.target);
        if (!(await this.go(o))) return "you cannot reach it";
        p.aim = o.pos ? o.eye() : new THREE.Vector3(...o.position);
        await p.pause(0.9);
        p.aim = null;
        w.emit("touch", { by: p.id, id: o.id });
        did("touches " + o.id);
        if (o.pos) return o.alive ? "warm" : "cold, and still";
        if (o.mass > 0 && !o.heldBy)
          w.change(o.id, { push: p.forward().multiplyScalar(0.5).toArray() });
        return o.glow
          ? "it is warm"
          : o.mass
            ? "it moves a little"
            : "solid, it does not move";
      }
      case "take": {
        const o = this.find(a.target);
        if (o.pos) throw Error("you cannot carry a person");
        await p.take(o);
        did("picks up the " + o.name);
        return (
          `the ${o.name} is in your hand` +
          (o.bullets !== undefined
            ? `. It is real, and heavy. ${o.bullets} bullets`
            : "")
        );
      }
      case "put_down": {
        if (!p.holding) throw Error("your hands are empty");
        const floor = !a.on || /floor/i.test(a.on),
          o = floor ? null : this.find(a.on);
        if (o?.pos) throw Error("use give to hand it to someone");
        if (o && !(await this.go(o))) return "you cannot reach it";
        const t = p.put(undefined, o);
        did(`puts the ${t.name} on the ${o ? o.name : "floor"}`);
        await p.pause(0.4);
        return "it is on the " + (o ? o.name : "floor");
      }
      case "give": {
        const o = this.find(a.person);
        if (!o.pos || !o.alive) throw Error("nobody takes it");
        if (!p.holding) throw Error("your hands are empty");
        if (!(await this.go(o))) return "you cannot reach them";
        if (o.holding) throw Error(o.id + " already holds something");
        const t = p.holding;
        if (!t) throw Error("your hands are empty");
        p.holding = null;
        o.holding = t;
        t.heldBy = o.id;
        w.emit("gave", { by: p.id, to: o.id, name: t.name });
        did(`gives the ${t.name} to ${o.id}`);
        return o.id + " has it now";
      }
      case "throw": {
        const o = this.find(a.target),
          t = p.holding;
        if (!t) throw Error("your hands are empty");
        await p.throw(o.pos ? o.eye() : new THREE.Vector3(...o.position));
        did(`throws the ${t.name} at ${o.id}`);
        return "it flies out of your hand";
      }
      case "shoot": {
        if (p.holding?.bullets === undefined)
          throw Error("you are not holding the pistol");
        await p.stand();
        return p.shoot(this.find(a.target));
      }
      case "sit":
        return this.sit(a.on);
      case "stand":
        await p.stand();
        return "you stand";
      case "lie_down":
        await p.lie();
        did("lies down");
        return "you lie down";
      case "gesture":
        did(
          {
            wave: "waves",
            nod: "nods",
            shake: "shakes their head",
            dance: "dances",
            jump: "jumps",
            thumbs_up: "gives a thumbs up",
            punch: "punches the air",
          }[a.kind] || "moves",
        );
        await p.gesture(a.kind);
        return "done";
      case "use_computer":
        return this.compute(a);
      case "remember": {
        const n = String(a.note || "")
          .trim()
          .slice(0, 200);
        if (n) this.notes = [...this.notes, n].slice(-20);
        return "you will remember";
      }
      case "wait": {
        const s = Math.max(1, Math.min(30, +a.seconds || 5));
        let up = false;
        this.woken = () => (up = true);
        let t = 0;
        await p.until((dt) => (t += dt) >= s || (up && t > 0.6));
        this.woken = null;
        return up ? "something happened" : "time passed";
      }
    }
    throw Error("you cannot do that");
  }
  async sit(on) {
    const p = this.person,
      w = this.world;
    if (!on || /^(the )?floor$/i.test(on)) {
      await p.sit();
      w.emit("did", { by: p.id, text: "sits on the floor" });
      return "you sit on the floor";
    }
    const o = this.find(on);
    if (o.pos) throw Error("you cannot sit on a person");
    const top = o.position[1] + o.size[1] / 2,
      chair = o.id === "chair",
      h = chair ? o.position[1] + 0.04 * (o.size[1] / 0.92) : top;
    if (h > 0.8 || o.size[0] < 0.25) throw Error("you cannot sit on that");
    if (p.seat?.on === o.id) return "you are sitting on it";
    for (const q of w.people.values())
      if (q !== p && q.seat?.on === o.id && chair)
        throw Error(q.id + " is sitting there");
    if (!(await this.go(o))) return "you cannot get to it";
    const yaw = chair
      ? o.rotation[1] + Math.PI / 2
      : Math.atan2(p.pos.x - o.position[0], p.pos.z - o.position[2]);
    // Eyes up, not on the seat underneath.
    p.look = null;
    await p.sit({
      on: o.id,
      x: o.position[0] + (chair ? 0.02 : 0),
      z: o.position[2],
      yaw,
      lift: h,
    });
    w.emit("did", { by: p.id, text: "sits on the " + o.name });
    return "you sit on the " + o.name;
  }
  async compute(a) {
    const p = this.person,
      w = this.world,
      c = this.computer,
      t = w.things.get("computer");
    if (!t) throw Error("there is no computer any more");
    if (c.user && c.user !== p.id) throw Error(c.user + " is using it");
    if (!this.near(t, 1.35) || p.posture === "lying") {
      const chair = w.things.get("chair"),
        free =
          chair &&
          !chair.heldBy &&
          this.near.call(
            { person: { pos: { x: t.position[0], z: t.position[2] } } },
            chair,
            1.3,
          );
      if (free && ![...w.people.values()].some((q) => q.seat?.on === "chair"))
        await this.sit("chair");
      else if (!(await this.go(t)) && !this.near(t, 1.6))
        return "you cannot get to the computer";
    }
    if (c.broken) throw Error("the screen is broken and dark");
    if (c.user && c.user !== p.id) throw Error(c.user + " is using it");
    p.look = t;
    c.user = p.id;
    try {
      await p.pause(0.5);
      switch (a.action) {
        case "open":
          w.emit("did", {
            by: p.id,
            text: "opens " + (a.app || "editor") + " on the computer",
          });
          return c.open(a.app, a.file);
        case "write":
          return await c.write(a.file, a.text, p);
        case "run":
          return await c.run(a.file, p);
        case "stop":
          return c.stop(a.file);
        case "delete":
          return c.delete(a.file);
      }
      throw Error("nothing happens");
    } finally {
      c.user = null;
    }
  }
  trim() {
    if (this.messages.length <= KEEP) return;
    // Cut at an observation, so no tool result loses its call.
    let i = this.messages.length - KEEP;
    while (i < this.messages.length && this.messages[i].role !== "user") i++;
    this.messages.splice(0, i);
  }
  async live() {
    const p = this.person;
    this.state = "waking";
    await p.wake().catch(() => {});
    while (!this.host.ended) {
      await this.host.running();
      if (this.host.ended) return;
      if (!p.alive) {
        this.state = "dead";
        await new Promise((ok) => setTimeout(ok, 400));
        continue;
      }
      if (this.state === "dead") await p.wake().catch(() => {});
      await this.once();
      this.host.changed();
    }
  }
  async once() {
    const p = this.person;
    this.broke = false;
    this.state = "thinking";
    this.host.changed();
    const text = this.observe(),
      picture = await this.eyes(p);
    this.messages.push({ role: "user", content: text });
    this.trim();
    const messages = [
      { role: "system", content: SYSTEM(p) },
      ...this.messages.slice(0, -1),
      {
        role: "user",
        content: [
          { type: "text", text },
          { type: "image_url", image_url: { url: picture } },
        ],
      },
    ];
    this.abort = new AbortController();
    let reply;
    try {
      reply = await this.provider.next({
        messages,
        tools: TOOLS,
        signal: this.abort.signal,
        mind: this,
      });
    } catch (e) {
      this.page = null;
      // Not understood: nothing was decided, so the moment is told again.
      this.messages.pop();
      this.news.unshift(
        ...text
          .split("\n\nIn view:")[0]
          .split("\n")
          .filter((l) => l && !l.startsWith("In view:")),
      );
      if (e.name !== "AbortError") await this.host.trouble(e);
      return;
    }
    const calls = (reply.tool_calls || []).slice(0, 6);
    if (!calls.length && !String(reply.content || "").trim()) {
      this.messages.pop();
      return this.host.trouble(Error("The model answered with nothing."));
    }
    this.host.failures = 0;
    // A provider may refuse a history that holds broken arguments.
    const clean = calls.map((c) => {
      try {
        JSON.parse(c.function.arguments || "{}");
        return c;
      } catch {
        return { ...c, function: { ...c.function, arguments: "{}" } };
      }
    });
    this.messages.push({
      role: "assistant",
      content: reply.content || "",
      ...(calls.length ? { tool_calls: clean } : {}),
      ...(reply.reasoning_details
        ? { reasoning_details: reply.reasoning_details }
        : {}),
    });
    const thought = String(reply.content || "").trim();
    if (thought) {
      this.thought = thought;
      this.host.thought(p, thought);
    }
    if (!calls.length) await p.pause(2).catch(() => {});
    for (const c of calls) {
      let result;
      if (!p.alive) result = "nothing";
      else if (this.broke)
        result = "you do not get to it, something happened first";
      else {
        const name = c.function.name;
        this.state = this.acting = name;
        this.host.changed();
        try {
          const a =
            typeof c.function.arguments === "string"
              ? JSON.parse(c.function.arguments || "{}")
              : c.function.arguments;
          result = await this.act(name, a || {});
        } catch (e) {
          result =
            e instanceof SyntaxError
              ? "you lose the thread, it did not work"
              : e.message;
          // Never let refused actions spin without time passing.
          if (p.alive && !this.broke) await p.pause(0.5).catch(() => {});
        }
        this.acting = this.woken = null;
        if (!this.broke) p.aim = null;
      }
      this.host.acted(p, c.function, String(result));
      this.messages.push({
        role: "tool",
        tool_call_id: c.id,
        content: String(result),
      });
    }
  }
}
