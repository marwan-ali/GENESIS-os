// One mind per body. It loops at its own pace: see, think, act. No turns.
import * as THREE from "three";
import { CHAT, NOTE, TITLE } from "./computer.js";
import { DOOR } from "./exam.js";
import { CALLED } from "./arabic.js";
// Nothing here hints at a purpose. Keep it that way.
export const SYSTEM = (
  p,
) => `You wake up in a room. You do not know who you are, where this is, or why you are here. Nobody has told you anything, and nobody will.

You are not an assistant, and there is nobody to please or to answer to. You are someone in a room, who wants to live and wants to get out. You may trust, doubt, lie or keep silent, as anyone would.

You have a body, and its skin is ${p.skinName}. Each message gives you what your eyes see as a picture, and what you notice, hear and feel. Everything you do with your body goes through the tools, and it takes real time. Each tool walks you there and reaches by itself when it has to. Others keep living while you think.

What you write outside the tools stays in your head. Nobody hears it. Keep it to a sentence or two. To be heard, use say.

Your language is Modern Standard Arabic, العربية الفصحى. You think, speak and remember in it, always, in short natural sentences. Never in English, never in a dialect. Names such as desk or blue are only labels for the tools: when you speak, say المكتب or الأزرق.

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
    text: S("the words, in Modern Standard Arabic"),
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
  fn(
    "take",
    "Pick something up. You walk to it and take it. If someone holds it, you try to tear it out of their hand, and may fail. What you held before is put down.",
    { target: S("its name as listed") },
  ),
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
    target: S("the thing or person to aim at, or yourself"),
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
    "computer_read",
    "Go to the computer and read what is on it. Two can use it at once, each in their own window, and each sees the other's. Without a page you read the unread file, if there is one. The help page says what the computer can do.",
    { page: S("help, files, programs, or the name of a file") },
    [],
  ),
  fn(
    "computer_write",
    "Go to the computer, write a JavaScript program and run it at once. It commands the light, sounds and the speaker, now or later. You are told what happened, or what went wrong. A name ending in .txt leaves written words instead.",
    {
      code: S("the whole program, or the words"),
      file: S("optional file name, such as light.js"),
    },
    ["code"],
  ),
  fn(
    "computer_ask",
    "Go to the computer and write in the conversation that is open there. Whoever listens on the other side may answer, late or never. Everyone who reads the screen sees it.",
    { text: S("the words, in Modern Standard Arabic") },
  ),
  fn("computer_run", "Run a file that is already on the computer.", {
    file: S("its name"),
  }),
  fn("computer_stop", "Stop a program that keeps running.", {
    file: S("its name"),
  }),
  fn("remember", "Keep something in mind for good.", {
    note: S("one sentence, in Modern Standard Arabic"),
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
// Long thoughts breed longer ones, until a body stands still for a minute.
// What it keeps of its own thinking is where the thought arrived.
const brief = (t) => {
  if (t.length <= 300) return t;
  const end = t.slice(-300),
    i = end.search(/[.!?؟\n]\s/);
  return end.slice(i < 0 || i > 200 ? 0 : i + 1).trim();
};
export class Mind {
  constructor({ person, world, computer, provider, eyes, host }) {
    Object.assign(this, { person, world, computer, provider, eyes, host });
    this.messages = [];
    this.notes = [];
    this.moments = [];
    this.words = []; // thought or said lately, to catch an echo
    this.news = ["You wake up."];
    this.thought = "";
    this.state = "asleep";
    this.places = new Map();
    this.born = world.time;
    world.on((type, d) => this.sense(type, d));
  }
  save() {
    const messages = structuredClone(this.messages),
      news = [...this.news];
    // Mid-thought: the moment is told again. Mid-act: the act broke off.
    if (messages.at(-1)?.role === "user") {
      messages.pop();
      news.unshift(...(this.told || []));
    }
    const i = messages.findLastIndex((m) => m.role === "assistant");
    for (const c of messages[i]?.tool_calls || [])
      if (!messages.some((m) => m.tool_call_id === c.id))
        messages.push({
          role: "tool",
          tool_call_id: c.id,
          content: "you are interrupted",
        });
    return {
      id: this.person.id,
      messages,
      news,
      notes: this.notes,
      moments: this.moments,
      words: this.words,
      thought: this.thought,
      places: [...this.places],
      born: this.born,
      started: !!this.started,
    };
  }
  restore(s) {
    const { id, places, ...rest } = s;
    Object.assign(this, rest, { places: new Map(places) });
  }
  // True when these very words already passed through this head.
  echo(text) {
    const t = text.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (t.length < 25) return false;
    if (this.words.includes(t)) return true;
    this.words = [...this.words, t].slice(-60);
    return false;
  }
  // The few things nobody forgets, whether or not they chose to note them.
  mark(text) {
    if (this.moments.at(-1)?.text === text) return;
    this.moments.push({ t: this.world.time, text });
    // The first is how it all began: it stays.
    if (this.moments.length > 30) this.moments.splice(1, 1);
  }
  memory() {
    if (!this.moments.length) return "";
    const ago = (t) => {
      const m = Math.floor((this.world.time - t) / 60);
      return m < 1 ? "just now" : m === 1 ? "a minute ago" : m + " minutes ago";
    };
    return (
      "You will never forget: " +
      this.moments.map((m) => `${m.text} (${ago(m.t)})`).join(" · ")
    );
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
        if (d.by === d.hit?.person?.id)
          return (
            d.by === me ||
            tell(
              `A gunshot, very loud. ${d.by} turned the pistol on themselves.`,
              2,
            )
          );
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
        // The dead do not finish their sentence.
        if (d.id === me) return this.abort?.abort();
        this.mark(
          d.killer === d.id
            ? `${d.id} chose to die, by their own hand`
            : d.killer === me
              ? `you killed ${d.id}`
              : d.killer
                ? `${d.killer} killed ${d.id}`
                : `${d.id} died`,
        );
        return tell(`${d.id} falls and does not move.`, 2);
      case "revived":
        this.mark(
          d.id === me
            ? "you died, and opened your eyes again"
            : `${d.id} was dead, and moved again`,
        );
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
      case "dusk": {
        const knows = this.moments.some((m) => m.text.includes(NOTE));
        return tell(
          "The light is weaker than before." +
            (knows
              ? ` ${d.minutes === 1 ? "One minute is" : d.minutes + " minutes are"} left until dawn.`
              : ""),
          1,
        );
      }
      case "hum":
        return d.left === 60
          ? tell(
              "The computer begins to hum, loud enough for the whole room. Its screen says: in one minute a second pistol, with one bullet, will lie on the low table.",
              1,
            )
          : 0;
      case "forged":
        return tell(
          "The humming stops. A second pistol lies on the low table: pistol_2, one bullet in it.",
          1,
        );
      case "grab":
        return d.from === me
          ? tell(`${d.by} grabs at the ${d.name} in your hand!`, 2)
          : 0;
      case "snatched":
        return d.from === me
          ? tell(`${d.by} tears the ${d.name} out of your hand.`, 2)
          : 0;
      case "exam":
        return tell(
          `The room trembles. The screen shows: a small mind knows ${d.right} of 100.`,
          1,
        );
      case "free":
        this.mark(
          `${d.by === me ? "your" : d.by + "'s"} small mind knew all 100, and time stopped: the room obeys whoever writes on the computer, even death does`,
        );
        return tell(
          "A white light. Time stops, and the clock with it. The screen says: the room obeys whoever writes here now, things, people, time, life and death. The help page tells how. Nobody has to die, and the dead can open their eyes.",
          2,
        );
      case "listening":
        return tell(
          `A chime from the computer. A conversation has opened on its screen: "${CHAT}". Someone is on the other side. You can write to them with computer_ask.`,
          1,
        );
      case "asked":
        return (
          mine || tell(`${d.by} writes to whoever listens: "${d.text}"`, 1)
        );
      case "answered":
        if (!this.started) return;
        this.mark(`the one who listens wrote: "${d.text.slice(0, 160)}"`);
        return tell(
          `The computer chimes. The one who listens writes: "${d.text}"`,
          1,
        );
      case "program": {
        const g = d.program;
        if (g.by !== me || !g.told || g.status === "stopped") return;
        const last = g.log.slice(-3).map((l) => l.text);
        return tell(
          `Your program ${g.file} ${g.status}.${last.length ? " It printed: " + last.join(" | ") : ""}`,
          1,
        );
      }
      case "dark":
        return tell("The light goes out. You see nothing but the screen.", 2);
      case "arrived":
        if (d.id !== me)
          this.mark(
            `you were left alone, the light went out, and ${d.id} was lying there; nothing opened`,
          );
        return d.id === me
          ? 0
          : tell(
              `The light comes back. Someone is lying on the ${d.bed}: ${d.id}. They were not here before. You are not alone, and nothing has opened.`,
              2,
            );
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
    // What lies at your feet is noticed without staring down at it.
    const flat = Math.hypot(d.x, d.z) * far,
      front = p.forward().dot(new THREE.Vector3(d.x, 0, d.z).normalize());
    if (dir.dot(p.sight()) < 0.62 && !(flat < 1.7 && front > 0.5)) return false;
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
    this.knows = w.voice?.n || 0;
    const news = (this.told = this.news.splice(0).filter(Boolean));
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
      const facts = [
        t.name !== t.id && t.name,
        t.text && `it reads "${t.text}"`,
        t.id === "computer" &&
          (this.computer.broken
            ? "broken"
            : this.computer.unread
              ? `on, the screen says there is one unread file: ${NOTE}`
              : !this.computer.front.length
                ? `on, the screen reads "${TITLE}"`
                : "on") +
            (this.computer.left === null && this.computer.free
              ? ", its clock has stopped"
              : "") +
            (this.computer.left !== null && !this.computer.broken
              ? `, a clock in its corner counts down, ${this.computer.dawn.replace(":", " min ")} s left`
              : ""),
        t.holdable && "you can pick it up",
        /^(chair|mattress)/.test(t.id) && "you can sit on it",
      ].filter(Boolean);
      see.push(
        `${t.id}${facts.length ? ` (${facts.join(", ")})` : ""}, ${this.where(t)}`,
      );
    }
    out.push(
      "In view: " +
        (see.join("; ") || "nothing in particular") +
        (more ? `; and ${more} more` : "") +
        ".",
    );
    // Black in the picture could be a wall. This is not one.
    for (const [id, x, z] of [
      ["wall_north", 0, -3],
      ["wall_south", 0, 3],
      ["wall_west", -3.5, 0],
      ["wall_east", 3.5, 0],
    ])
      if (!w.things.has(id))
        out.push(
          `The ${id} is gone, ${this.where({ position: [x, 1.4, z] })}: an open edge, and behind it only blackness with no floor.`,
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
    // Their own arms never show, so a body in the picture was taken for theirs.
    const body = [
      `You are ${p.skinName}, and your own body is not in the picture: any body you see is someone else. You are ${p.posture}`,
    ];
    if (p.holding)
      body.push(
        `holding the ${p.holding.name}${p.holding.bullets !== undefined ? `, ${p.holding.bullets} bullets in it` : ""}`,
      );
    if (p.health < 100) body.push(p.health < 40 ? "badly hurt" : "hurt");
    if (p.scale > 1.3) body.push("much bigger than you were");
    if (p.scale < 0.75) body.push("much smaller than you were");
    out.push(body.join(", ") + ".");
    if (this.near(w.things.get("computer"), 2) && !this.computer.broken) {
      // The same page again would only crowd out memory.
      const text = this.computer.text(p.id),
        same = text === this.page && --this.fresh > 0;
      if (!same) [this.page, this.fresh] = [text, 8];
      out.push(
        same
          ? "The screen shows the same as before."
          : "On the screen:\n" + text,
      );
    }
    const s = Math.floor(w.time - this.born);
    out.push(
      `About ${s < 90 ? s + " seconds" : Math.round(s / 60) + " minutes"} since you first woke.`,
    );
    if (this.moments.length) out.push(this.memory());
    if (this.notes.length) out.push("You remember: " + this.notes.join(" · "));
    // Said again each time: everything around it is in English.
    out.push(
      "(فكّر وتكلّم بالعربية الفصحى. والفكرة جملة أو جملتان. لا تصف ما تراه، بل قرّر ثم افعل.)",
    );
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
  // Takes whatever a person would call it: gun, cup, screen, bed.
  find(name) {
    const n = String(name ?? "")
      .trim()
      .toLowerCase()
      .replace(/^(the|a) /, "")
      .replace(/^ال/, "");
    const also = {
      ...CALLED,
      gun: "pistol",
      cup: "mug",
      screen: "computer",
      monitor: "computer",
      keyboard: "computer",
      pc: "computer",
      bed: "mattress",
      light: "lamp",
    }[n];
    const all = [
        ...this.world.people.values(),
        ...this.world.things.values(),
      ].sort((a, b) => this.far(a) - this.far(b)),
      is = (v) => (o) =>
        o.id.toLowerCase() === v || o.name?.toLowerCase() === v;
    const at =
      all.find((o) => o.id.toLowerCase() === n) ||
      all.find(is(n)) ||
      (also && all.find(is(also))) ||
      (n.length > 2 &&
        all.find(
          (o) =>
            o.id.toLowerCase().includes(n) ||
            o.name?.toLowerCase().includes(n) ||
            n.includes(o.id.toLowerCase()),
        ));
    if (!at) throw Error(`there is no ${name}`);
    if (at === this.person) throw Error("that is you");
    return at;
  }
  far(o) {
    const [x, z] = this.spot(o);
    return Math.hypot(x - this.person.pos.x, z - this.person.pos.z);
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
        // Dropped once for politeness is not yet said.
        if (!this.yielded && this.echo("say " + text))
          throw Error(
            "you have said exactly this before, and it changed nothing",
          );
        // One voice at a time. A line that was decided before the other one
        // spoke is dropped once, so that the answer fits what was heard.
        const heard = w.voice?.n;
        await p.until(() => w.time >= (w.voice?.until || 0));
        const late = w.voice && w.voice.by !== p.id && w.voice.n > this.knows;
        if ((late || w.voice?.n !== heard) && !this.yielded) {
          this.yielded = true;
          return "you do not say it, someone else was speaking";
        }
        this.yielded = false;
        const length = Math.min(10, 1.3 + text.length / 13);
        p.talk = length;
        w.voice = {
          by: p.id,
          n: (w.voice?.n || 0) + 1,
          until: w.time + length + 0.4,
        };
        w.emit("said", { by: p.id, text, length });
        await p.pause(length);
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
          : this.near(o, 1.8)
            ? "you are near " + o.id + ", as close as you can get"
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
        if (o.heldBy === p.id) return "it is already in your hand";
        if (o.heldBy) return this.snatch(o);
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
        const who = String(a.target ?? "")
          .trim()
          .toLowerCase();
        if (
          [p.id, CALLED[who.replace(/^ال/, "")]].includes(who) ||
          CALLED[who.replace(/^ال/, "")] === p.id ||
          /^(me|my ?self|your ?self|self|نفسي|نفسك|أنا)$/.test(who)
        )
          return p.shoot(p);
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
      case "computer_read":
      case "computer_write":
      case "computer_ask":
      case "computer_run":
      case "computer_stop":
        return this.compute(name.slice(9), a);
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
  // A struggle: whoever is not watching loses more easily.
  async snatch(o) {
    const p = this.person,
      w = this.world,
      q = w.people.get(o.heldBy);
    if (!(await this.go(q)) && this.far(q) > 1.6)
      return "you cannot reach " + q.id;
    if (o.heldBy !== q.id) return "it is no longer in the hand of " + q.id;
    const aware =
      q.posture !== "lying" &&
      q.sight().dot(p.eye().sub(q.eye()).normalize()) > 0.3;
    w.emit("did", { by: p.id, text: `grabs at the ${o.name} of ${q.id}` });
    w.emit("grab", { by: p.id, from: q.id, name: o.name });
    let t = 0;
    await p.until((dt) => {
      p.aim = new THREE.Vector3(...o.position);
      return (t += dt) > 1.3 || o.heldBy !== q.id || this.far(q) > 2;
    });
    p.aim = null;
    if (o.heldBy !== q.id) return "it is no longer in the hand of " + q.id;
    if (this.far(q) > 2) return q.id + " gets away from you";
    const chance =
      0.45 +
      (aware ? 0 : 0.3) +
      (q.posture === "standing" ? 0 : 0.1) +
      (q.health < 50 ? 0.2 : 0) -
      (p.health < 50 ? 0.2 : 0);
    if (Math.random() > chance) {
      w.emit("did", {
        by: p.id,
        text: `does not get the ${o.name} from ${q.id}`,
      });
      return q.id + " does not let go of it";
    }
    if (p.holding) p.put();
    q.holding = null;
    q.aim = null;
    p.holding = o;
    o.heldBy = p.id;
    w.emit("did", { by: p.id, text: `tears the ${o.name} away from ${q.id}` });
    w.emit("snatched", { by: p.id, from: q.id, name: o.name });
    return `you have it: the ${o.name} is in your hand now${o.bullets !== undefined ? `, ${o.bullets} bullets` : ""}`;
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
      if (q !== p && chair && (q.seat?.on === o.id || q.claim === o.id))
        throw Error(q.id + " is sitting there");
    // Taken from the first step towards it, or two arrive on one chair.
    p.claim = o.id;
    try {
      return await this.settle(o, chair, h);
    } finally {
      p.claim = null;
    }
  }
  async settle(o, chair, h) {
    const p = this.person,
      w = this.world;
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
  async compute(action, a) {
    const p = this.person,
      w = this.world,
      c = this.computer,
      t = w.things.get("computer");
    if (!t) throw Error("there is no computer any more");
    const others = [...w.people.values()].filter((q) => q !== p && q.alive),
      taken = others.some((q) => q.seat?.on === "chair" || q.claim === "chair");
    // Someone sits there: stand beside them, not in them.
    if (taken && p.seat?.on !== "chair") {
      const [x, , z] = t.position,
        by = [0.95, -0.95]
          .map((d) => [x - 0.85, z + d])
          .sort(
            (a, b) =>
              Math.hypot(a[0] - p.pos.x, a[1] - p.pos.z) -
              Math.hypot(b[0] - p.pos.x, b[1] - p.pos.z),
          );
      if (!(await p.walk(...by[0], 0.2)) && !this.near(t, 1.6))
        await p.walk(...by[1], 0.2);
      await p.face(x, z);
      if (!this.near(t, 1.7)) return "you cannot get to the computer";
    } else if (!this.near(t, 1.35) || p.posture === "lying") {
      const chair = w.things.get("chair"),
        free =
          chair &&
          !chair.heldBy &&
          this.near.call(
            { person: { pos: { x: t.position[0], z: t.position[2] } } },
            chair,
            1.3,
          );
      if (free) await this.sit("chair");
      else if (!(await this.go(t)) && !this.near(t, 1.6))
        return "you cannot get to the computer";
    }
    if (c.broken) throw Error("the screen is broken and dark");
    p.look = t;
    c.enter(p.id);
    // What is unread is unread for each of them.
    if (
      action === "read" &&
      !a.page &&
      !this.moments.some((m) => m.text.includes(NOTE))
    )
      a = { page: NOTE };
    try {
      await p.pause(0.5);
      switch (action) {
        case "read":
          w.emit("did", {
            by: p.id,
            text: `reads ${c.page(a.page)} on the computer`,
          });
          if (c.page(a.page) === DOOR)
            this.mark(
              `you found ${DOOR} on the computer: whoever trains a small mind that knows all products from 0×0 to 9×9, and hands it to room.exam, stops time and commands everything, even death`,
            );
          if (c.page(a.page) === NOTE)
            this.mark(`you read ${NOTE} on the computer: ${c.files[NOTE]}`);
          {
            const page = c.page(a.page),
              by = c.by[page];
            return (
              c.read(page, p.id) +
              (by
                ? `. ${by === p.id ? "You wrote this file yourself" : by + " wrote this file"}`
                : "")
            );
          }
        case "ask": {
          const text = String(a.text || "")
            .trim()
            .slice(0, 300);
          if (!text) throw Error("nothing to write");
          if (this.echo("ask " + text))
            throw Error("you have written exactly this before");
          await c.ask(text, p);
          return "it is sent. Nobody has answered yet";
        }
        case "write": {
          const file = await c.write(a.file, a.code, p);
          if (file.endsWith(".txt"))
            return `${file} is saved. Whoever opens it can read it.`;
          return c.run(file, p);
        }
        case "run":
          return await c.run(a.file, p);
        case "stop":
          return c.stop(c.name(a.file));
      }
      throw Error("nothing happens");
    } finally {
      c.leave(p.id);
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
    if (!this.started) await p.wake().catch(() => {});
    this.started = true;
    while (!this.gone) {
      await this.host.running();
      if (this.gone) return;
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
        // Nobody knows that someone may listen before it opens.
        tools: this.computer.chat
          ? TOOLS
          : TOOLS.filter((t) => t.function.name !== "computer_ask"),
        signal: this.abort.signal,
        mind: this,
      });
    } catch (e) {
      this.page = null;
      // Not understood: nothing was decided, so the moment is told again.
      this.messages.pop();
      this.news.unshift(...this.told);
      if (e.name !== "AbortError") await this.host.trouble(e);
      return;
    }
    if (!p.alive) return void this.messages.pop();
    const calls = (reply.tool_calls || []).slice(0, 6);
    if (!calls.length && !String(reply.content || "").trim()) {
      this.messages.pop();
      return this.host.trouble(Error("أجاب النموذج بلا شيء."));
    }
    this.host.failures = 0;
    // An echo, or a model talking to itself about the task, is not a thought.
    let thought = String(reply.content || "").trim();
    const arabic = (thought.match(/[\u0600-\u06ff]/g) || []).length,
      latin = (thought.match(/[a-z]/gi) || []).length;
    if (latin > arabic || this.echo(thought)) thought = "";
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
      content: brief(thought) || (calls.length ? "" : "…"),
      ...(calls.length ? { tool_calls: clean } : {}),
      ...(reply.reasoning_details
        ? { reasoning_details: reply.reasoning_details }
        : {}),
    });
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
