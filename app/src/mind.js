// One mind for each body. It loops at its own pace: notice, think, act.
import { CAST } from "./cast.js";
import { MANUAL, RIVAL, clean, size, standing } from "./network.js";
import { GESTURES } from "./person.js";
import { ROOMS } from "./place.js";
import { clock, minutes, DAY } from "./words.js";
const KEEP = 26; // messages
const MAP = `Places and things, by the names the tools know:
- hall: a very large room under a low glowing ceiling, green carpet. In the middle five joined desks: desk_1..desk_5, each with computer_N, chair_N, bin_N, papers_N, pencils_N. board (a whiteboard on the west wall), manager_desk with computer_6, manager_chair, lamp, month (the employee of the month, framed), sign, clock, copier, box_1..3, files_1..6, shelves, armchair_1..3 round low_table, coat_stand, extinguisher, plant_2, plant_3, bush_1, bush_2.
- kitchen: the break room, through the opening in the north wall. table with seat_1..seat_5, cake, croissant, apple_1, apple_2, mug_1..; fridge, microwave, toaster, coffee, counter with a sink, cooler (water), vending (snacks), kitchen_bin, plant_1. On the wall, in plain sight, case: a glass case with a pistol in it. No one has ever said why.
- corridor: long, white, empty, through the opening in the east wall. Its doors do not open.`;
const world = `The firm is called Lubb (لُبّ). It makes small minds: models that learn letters and write lines of their own. This branch has made nothing yet. The parent company (الشركة الأم) has written: today, by five o'clock, a product, or the branch is closed and everyone in it is fired. The rival, Ejontec (إيجونتك), has just shown its largest model, Kleed (كليد), ${RIVAL.params.toLocaleString("en")} parameters. A product must be larger than Kleed and have a higher score than it on the same data (names 7.9, places 16.3, poetry 9.1; a score is 100·e^(−surprise), so low surprise is high score, and surprise 2.9 is only score 5.5). The models are real, and so is the training: it takes as long as it takes.`;
export const SYSTEM = (p) => {
  const others = CAST.filter((c) => c.id !== p.id)
    .map((c) => `${c.id} (${c.ar}${c.boss ? ", the manager" : ""})`)
    .join(", ");
  return `You are ${p.nature}

You work in an office. ${world}

With you: ${others}.

You are not an assistant and you serve no reader. You are this person, on this day, among these people. What you believe, whom you trust, what you want to make and how you treat the others is yours to decide, and it can change.

You have a body. Each message tells you what you notice and how you feel; everything you do goes through the tools and takes real time. A tool walks you there by itself. Others live on while you think.

Nobody works all day. ${
    p.boss
      ? "You have plans for the day: meetings, speeches, encouragement, cake. You do them."
      : "Plans come out of talk, and talk happens by the coffee, round the table, in front of the whiteboard. Training runs by itself: nobody has to sit and stare at it. Meanwhile people eat, stretch their legs, tease each other, play, argue, water a plant, take a nap in an armchair, or look for trouble. You may use, move, hide or break anything here, and bear what follows."
  }

What you write outside the tools stays in your head, one or two sentences. To be heard by those near you, use say: short, natural, spoken to someone, and it answers what was just said. Do not repeat yourself or what another has said. When there is nothing to add, do something instead.

Your language is Modern Standard Arabic, العربية الفصحى, natural and alive, in thought, speech and writing. Never English outside code, never a dialect. Names such as desk_1 or zayd are labels for the tools only: in speech say مكتبي or زيد.

${MAP}`;
};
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
  N = (description) => ({ type: "number", description }),
  who = S("zayd, salma, yusuf, layla, karim or manager"),
  what = S("the name of a thing");
const COMMON = [
  fn(
    "say",
    "Speak to those near you.",
    {
      text: S("the words, in Modern Standard Arabic"),
      to: S("who you turn to, or everyone"),
      mood: S("how", { enum: ["calm", "excited", "angry", "sad"] }),
    },
    ["text"],
  ),
  fn("gesture", "Say it with your body.", {
    kind: S("which", { enum: Object.keys(GESTURES) }),
  }),
  fn("walk_to", "Go to a person, a thing or a room.", {
    target: S("a name, or hall, kitchen, corridor"),
  }),
  fn(
    "look_at",
    "Look closely at a thing or a person, or read what is written there.",
    { target: S("a name") },
  ),
  fn(
    "sit",
    "Sit on a chair.",
    { on: S("your own chair, seat_N, armchair_N...") },
    [],
  ),
  fn("stand", "Stand up."),
  fn(
    "use",
    "Use a thing for what it is good for: coffee, cooler, fridge, vending, microwave, toaster, counter (wash), copier, a plant (water it), a bin (throw away what you hold), food or a drink in your hand, clock, coat_stand...",
    { thing: what },
  ),
  fn("take", "Take a thing in your hand.", { thing: what }),
  fn(
    "put_down",
    "Put down what you hold.",
    { on: S("a desk, table, counter... or floor") },
    [],
  ),
  fn("give", "Hand what you hold to someone.", { to: who }),
  fn("throw", "Throw what you hold.", { at: S("a bin, a person, a thing") }),
  fn("hide", "Put what you hold where others do not see it.", {
    in: S("files_N, shelves, fridge, a bin, a plant, box_N, a desk..."),
  }),
  fn("search", "Look through a thing for what may be hidden in it.", {
    thing: what,
  }),
  fn("move_thing", "Push or carry a thing somewhere else.", {
    thing: what,
    near: S("another thing, or a room"),
  }),
  fn("smash", "Break a thing.", { thing: what }),
  fn("hit", "Strike a person.", { person: who }),
  fn("shoot", "Fire the pistol you hold.", { at: S("a person or a thing") }),
  fn("write_board", "Write on the whiteboard, in place of what is there.", {
    text: S("up to six short lines"),
  }),
  fn("call_meeting", "Call everyone together.", {
    where: S("where", {
      enum: ["board", "table", "manager_desk", "low_table"],
    }),
    about: S("the subject"),
  }),
  fn(
    "message",
    "Write in the office chat. Everyone reads it wherever they are.",
    { text: S("the message") },
  ),
  fn(
    "play",
    "Play tic-tac-toe on the computers with someone. Cells are 1 to 9. The first call invites.",
    { with: who, cell: N("where you put your mark") },
  ),
  fn("browse", "Read at a computer.", {
    page: S("what", { enum: ["rival", "mail", "chat"] }),
  }),
  fn(
    "wait",
    "Let time pass: rest, watch, listen. Ends when something happens.",
    { seconds: N("2 to 15, in an armchair 30") },
  ),
  fn("remember", "Keep something in mind for good.", { text: S("what") }),
];
const CODE = [
  fn("list_files", "See what is on the shared drive, and what is running."),
  fn("read_file", "Read a file from the shared drive.", {
    name: S("the file, or manual"),
  }),
  fn(
    "write_file",
    "Write a whole file on the shared drive, where everyone can open, run and change it. JavaScript ends in .js, words in .txt.",
    { name: S("the file"), text: S("all of it") },
  ),
  fn("run", "Run a .js file. It goes on by itself when you leave.", {
    name: S("the file"),
  }),
  fn(
    "check_run",
    "See how a program is doing: what it printed, how training goes.",
    { name: S("the file") },
  ),
  fn("stop_run", "Stop a program.", { name: S("the file") }),
  fn(
    "submit_product",
    "Send a model to the parent company. They measure it themselves and answer at once.",
    {
      file: S("the .net file"),
      name: S("the name of the product"),
      pitch: S("what it is, in a sentence or two"),
    },
  ),
];
const BOSS = [
  fn(
    "announce",
    "Speak through the loudspeakers. Everyone hears it, everywhere.",
    { text: S("the words") },
  ),
  fn(
    "name_employee",
    "Change who hangs in the frame as employee of the month.",
    { name: S("who, in Arabic"), why: S("a few words") },
  ),
];
const VOICE = fn(
  "answer_voice",
  "Answer the voice in your head, without a sound. Only it hears you.",
  { text: S("the words, in Modern Standard Arabic") },
);
// What a stomach, a back and a head report.
const FEEL = {
  hunger: [
    [70, "You are very hungry."],
    [45, "You could eat something."],
  ],
  thirst: [
    [75, "Your mouth is dry."],
    [50, "A drink would be good."],
  ],
  tired: [
    [80, "You are exhausted, your eyes close."],
    [
      55,
      "You are getting tired: coffee, air, or a few minutes in an armchair.",
    ],
  ],
  bored: [
    [
      75,
      "You cannot look at this screen for one more minute. Get up, see someone, do something else.",
    ],
    [50, "You are restless, you have been at the same thing for long."],
  ],
};
export class Mind {
  constructor({ person, place, network, screens, provider, host }) {
    Object.assign(this, { person, place, network, screens, provider, host });
    this.messages = [];
    this.news = [];
    this.notes = [];
    this.moments = [];
    this.words = [];
    this.thought = "";
    this.state = "waiting";
    this.need = {
      hunger: 20 + Math.random() * 25,
      thirst: 15 + Math.random() * 30,
      tired: 10 + Math.random() * 15,
      bored: 10,
    };
    this.felt = {};
    place.on((type, d) => this.sense(type, d));
  }
  get seated() {
    const s = this.person.seat;
    return s?.desk || null;
  }
  save() {
    const messages = structuredClone(this.messages),
      news = [...this.news];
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
    const { notes, moments, words, thought, need, chosen } = this;
    return {
      id: this.person.id,
      messages,
      news,
      notes,
      moments,
      words,
      thought,
      need: { ...need },
      chosen,
    };
  }
  restore({ id, ...rest }) {
    Object.assign(this, rest);
  }
  echo(text) {
    const t = text.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    if (t.length < 22) return false;
    if (this.words.includes(t)) return true;
    this.words = [...this.words, t].slice(-80);
    return false;
  }
  mark(text) {
    if (this.moments.at(-1)?.text === text) return;
    this.moments.push({ t: this.place.time, text });
    if (this.moments.length > 26) this.moments.splice(0, 1);
  }
  // ---- what reaches this person of the things that happen
  sense(type, d) {
    const p = this.person,
      me = p.id;
    if (!p.alive && d?.id !== me) return;
    const mine = d?.by === me;
    const tell = (t, level = 0) => {
      this.news.push(t);
      if (this.news.length > 26) this.news.shift();
      if (level) this.stir(level);
    };
    const name = (id) => (id === me ? "you" : id),
      sees = () => {
        const o = this.place.people.get(d.by) || this.place.things.get(d.id);
        return this.canSee(o);
      };
    switch (type) {
      case "said": {
        if (mine) return;
        const o = this.place.people.get(d.by),
          far = Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z),
          same =
            this.place.roomAt(o.pos.x, o.pos.z) ===
            this.place.roomAt(p.pos.x, p.pos.z);
        if (far > (same ? 9 : 4.5)) return;
        const mineToo = d.to === me || d.to === "everyone" || !d.to;
        if (far < 6) p.watch = o;
        // Spoken to by name: whatever else was planned can wait.
        // But two who keep answering each other never get to do anything.
        if (d.to === me && (this.talked || 0) < 2) this.asked = d.by;
        return tell(
          `${d.by} says${d.to && d.to !== "everyone" ? " to " + name(d.to) : ""}${d.mood && d.mood !== "calm" ? `, ${d.mood}` : ""}: "${d.text}"`,
          mineToo ? 1 : 0,
        );
      }
      case "announced":
        return (
          mine || tell(`The loudspeakers, ${d.by}'s voice: "${d.text}"`, 1)
        );
      case "speaker":
        return tell(`The loudspeakers say: "${d.text}"`);
      case "message":
        return mine || tell(`In the office chat, ${d.by}: "${d.text}"`, 1);
      case "meeting":
        return (
          mine ||
          tell(
            `${d.by} calls a meeting at the ${d.where}, now: "${d.about}"`,
            1,
          )
        );
      case "board":
        return (
          mine ||
          (sees() && tell(`${d.by} writes on the whiteboard: "${d.text}"`))
        );
      case "did":
        return mine || (sees() && tell(`${d.by} ${d.text}.`, d.loud ? 1 : 0));
      case "gave":
        return d.to === me
          ? tell(`${d.by} puts the ${d.name} in your hand.`, 1)
          : 0;
      case "invited":
        return d.to === me
          ? tell(
              `${d.by} challenges you to tic-tac-toe on the computer and plays cell ${d.cell}. ${d.board}`,
              1,
            )
          : 0;
      case "moved":
        return d.to === me
          ? tell(`${d.by} plays cell ${d.cell}. ${d.board}`, 1)
          : 0;
      case "file":
        return (
          mine ||
          tell(
            `${d.by} ${d.fresh ? "puts a new file on the drive" : "changes the file"}: ${d.name}`,
          )
        );
      case "run":
        return mine || tell(`${d.run.by} starts ${d.run.file}.`);
      case "model":
        return (
          mine ||
          tell(
            `A model of ${d.params.toLocaleString("en")} parameters (${size(d.params)}) appears on the drive: ${d.name}, by ${d.by}.`,
          )
        );
      case "ran": {
        const r = d.run;
        if (r.status === "stopped" || (r.by === me && !r.told)) return;
        const last = r.log
          .slice(-4)
          .map((l) => l.text)
          .join(" | ");
        return tell(
          `${r.by === me ? "Your program" : r.by + "'s program"} ${r.file} ${r.status}.${r.training ? ` On lines it never saw: ${standing(r.training)}.` : ""}${last ? " It printed: " + last : ""}`,
          r.by === me ? 1 : 0,
        );
      }
      case "mail":
        return tell(
          `A mail from ${d.from} to everyone: "${d.title}. ${d.text}"`,
          1,
        );
      case "product":
        this.mark(
          `${d.by} sent ${d.file} to the parent company: ${d.passed ? "accepted" : "refused"}`,
        );
        return (
          mine ||
          tell(
            `${d.by} sends "${d.name}" to the parent company. Their answer: ${d.answer}`,
            1,
          )
        );
      case "shot": {
        this.mark(
          `${d.by} fired the pistol${d.hit ? " at " + name(d.hit) : ""}`,
        );
        return (
          mine ||
          tell(
            `A gunshot, deafening. ${sees() ? `${d.by} fired${d.hit ? " at " + name(d.hit) : ""}.` : "It came from elsewhere."}`,
            2,
          )
        );
      }
      case "click":
        return (
          mine || tell(`${d.by} pulls the trigger. Nothing but a click.`, 2)
        );
      case "struck":
        return d.to === me
          ? tell(`${d.by} hits you. It hurts.`, 2)
          : mine || (sees() && tell(`${d.by} hits ${d.to}!`, 1));
      case "death": {
        if (d.id === me) return this.abort?.abort();
        const o = this.place.people.get(d.id),
          saw =
            this.canSee(o) ||
            Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) < 9;
        const how = d.by
          ? `${d.by === d.id ? "by their own hand" : d.by === me ? "you killed them" : "killed by " + d.by}`
          : "nobody touched them, nothing was heard";
        if (saw || d.by === me) {
          this.mark(`${d.id} died, ${how}`);
          tell(`${d.id} falls and does not move again: ${how}.`, 2);
        } else (this.unseen ||= []).push(d.id);
        return;
      }
      case "broken":
        if (mine) return;
        return (
          sees() &&
          tell(
            d.by
              ? `${d.by} breaks the ${d.id}.`
              : `The ${d.id} breaks by itself, in front of you. Nobody touched it.`,
            d.by ? 1 : 2,
          )
        );
      case "mended":
        return (
          sees() &&
          tell(
            `The ${d.id}, broken a moment ago, is whole again. Nobody touched it.`,
            2,
          )
        );
      case "vanished":
        return (
          sees() &&
          tell(
            `The ${d.id} vanishes before your eyes. It was there, and it is not.`,
            2,
          )
        );
      case "appeared":
        return (
          sees() &&
          tell(`The ${d.id} is there, out of nothing, where there was none.`, 2)
        );
      case "shifted":
        return (
          sees() &&
          tell(
            `The ${d.id} moves by itself to another place. Nobody touched it.`,
            2,
          )
        );
      case "healed":
        return d.id === me
          ? tell(
              "A warmth goes through you, and nothing hurts any more. Nobody touched you.",
              2,
            )
          : 0;
      case "light":
        return tell(
          d.level < 0.12
            ? "The lights go out. It is dark but for the screens."
            : d.by
              ? `The light changes: ${d.by}'s program does it.`
              : "The light of the whole floor changes. Nobody is at the switch.",
          d.level < 0.12 ? 2 : 1,
        );
      case "thunder":
        return tell(
          "Thunder, inside the building. The walls tremble. There are no windows, and no storm was spoken of.",
          2,
        );
      case "frozen":
        return tell(
          d.on
            ? "The wall clock has stopped. So have the clocks on the screens, all at the same minute."
            : "The clocks run again.",
          1,
        );
      case "voice":
        if (d.to !== me) return;
        this.chosen = true;
        this.mark(`a voice in your head said: "${d.text.slice(0, 140)}"`);
        return tell(
          `A voice, inside your head. It is not your own thought, it is not in the room, and nobody else turns round. It says: "${d.text}"`,
          2,
        );
      case "bell":
        return tell(d.text, 1);
      case "over":
        return tell(d.text, 2);
    }
  }
  // 1 ends waiting, 2 breaks off whatever is going on.
  stir(level) {
    this.woken?.();
    if (level < 2) return;
    // One fright is enough for a while, or ten wonders in a row would keep
    // them from ever finishing a step.
    const now = this.place.time;
    if (now - (this.startled ?? -99) < 15) return;
    this.startled = now;
    this.broke = true;
    if (this.state === "thinking") this.abort?.abort();
    else if (this.acting && !["shoot", "hit"].includes(this.acting))
      this.person.interrupt("something happens and you break off");
  }
  canSee(o) {
    if (!o || o.gone) return false;
    const e = this.person.pos,
      c = o.pos ? [o.pos.x, 1, o.pos.z] : o.at;
    if (this.place.dark && Math.hypot(c[0] - e.x, c[2] - e.z) > 3) return false;
    return this.place.clear([e.x, 1.5, e.z], c);
  }
  far(o) {
    const c = o.pos ? [o.pos.x, 0, o.pos.z] : o.at;
    return Math.hypot(c[0] - this.person.pos.x, c[2] - this.person.pos.z);
  }
  observe() {
    const p = this.person,
      P = this.place,
      out = [
        `It is ${clock(P)}${P.frozen ? ", and the clocks stand still" : ""}. ${P.frozen ? "" : `${Math.max(0, Math.round(DAY.end - minutes(P)))} minutes to five.`}`,
      ];
    const news = (this.told = this.news.splice(0).filter(Boolean));
    if (news.length) out.push("Since your last thought:\n" + news.join("\n"));
    const room = P.roomAt(p.pos.x, p.pos.z, 0.3) || "hall";
    // Found only when someone walks in on it.
    for (const id of this.unseen || [])
      if (this.canSee(P.people.get(id))) {
        out.push(
          `${id} lies on the floor and does not breathe. You did not see it happen.`,
        );
        this.mark(`you found ${id} dead`);
        this.unseen = this.unseen.filter((x) => x !== id);
      }
    const people = [];
    for (const o of P.people.values()) {
      if (o === p || o.gone) continue;
      if (!this.canSee(o)) continue;
      const doing = !o.alive
        ? "dead on the floor"
        : o.seat
          ? `sitting${o.seat.desk ? ` at computer_${o.seat.desk}` : " on " + o.seat.id}`
          : "standing";
      people.push(
        `${o.id} ${doing}${o.holding ? `, holding ${o.holding.name || o.holding.id}` : ""}, ${this.far(o).toFixed(0)} m`,
      );
    }
    const near = [...P.things.values()]
      .filter(
        (t) =>
          P.there(t) &&
          !t.heldBy &&
          !/^(screen|drawing|pane|pillar)/.test(t.id) &&
          this.far(t) < 3.2 &&
          P.roomAt(t.at[0], t.at[2], 0.4) === room,
      )
      .sort((a, b) => this.far(a) - this.far(b))
      .slice(0, 12)
      .map((t) => t.id + (t.broken ? " (broken)" : ""));
    out.push(
      `You are in the ${room}, ${p.seat ? "sitting on " + p.seat.id : "standing"}${p.holding ? `, holding the ${p.holding.name || p.holding.id}${p.holding.kind === "pistol" ? ` (${p.holding.bullets ?? 6} bullets)` : ""}` : ""}. Near you: ${near.join(", ") || "nothing"}.\nPeople you see: ${people.join("; ") || "nobody"}.`,
    );
    const pistol = P.things.get("pistol");
    if (
      P.there(pistol) &&
      !pistol.heldBy &&
      this.far(pistol) < 9 &&
      this.canSee(pistol) &&
      pistol.on !== "case"
    )
      out.push(
        `The pistol lies there, ${this.far(pistol).toFixed(0)} m from you.`,
      );
    if (room === "kitchen" && P.things.get("case") && !P.there(pistol))
      out.push("The glass case on the wall is empty.");
    const runs = this.network.running.filter((r) => r.training);
    if (runs.length && !p.boss)
      out.push(
        "Training now: " +
          runs
            .map(
              (r) =>
                `${r.file} (${r.by}, ${r.training.params.toLocaleString("en")} parameters, ${standing(r.training)}, ${Math.ceil(r.training.left / 60)} min left)`,
            )
            .join("; ") +
          ".",
      );
    const feel = [];
    for (const [k, levels] of Object.entries(FEEL)) {
      const l = levels.find(([v]) => this.need[k] > v);
      // Said when it starts, and again if it is ignored.
      if (l && (this.felt[k] !== l[1] || Math.random() < 0.25)) feel.push(l[1]);
      this.felt[k] = l?.[1];
    }
    if (p.health < 100)
      feel.push(p.health < 45 ? "You are badly hurt." : "You are hurt.");
    if (feel.length) out.push(feel.join(" "));
    const ago = (t) => Math.round((P.time - t) / 60);
    if (this.moments.length)
      out.push(
        "You will not forget: " +
          this.moments
            .map((m) => `${m.text} (${ago(m.t) || "<1"} min ago)`)
            .join(" · "),
      );
    if (this.notes.length) out.push("You remember: " + this.notes.join(" · "));
    if ((this.talked || 0) > 1)
      out.push(
        "You have been talking for a while. No more agreeing and promising: do now, with a tool, what you said you would do. Nobody needs an answer first.",
      );
    else if (this.asked)
      out.push(
        `${this.asked} spoke to you, by name, and waits. Answer with say first, to what was said.`,
      );
    out.push("(بالعربية الفصحى. فكرة قصيرة في رأسك، ثم افعل.)");
    return out.join("\n\n");
  }
  // ---- acting
  find(name) {
    const P = this.place;
    let n = String(name || "")
      .trim()
      .toLowerCase()
      .replace(/ /g, "_");
    const c = CAST.find((c) => c.id === n || c.ar === name);
    if (c) return P.people.get(c.id);
    if (n === "pistol_case") n = "case";
    if (/^(chair|desk|computer)$/.test(n)) n += "_" + this.person.desk;
    if (n === "chair_6") n = "manager_chair";
    if (n === "desk_6") n = "manager_desk";
    if (n === "whiteboard") n = "board";
    let t = P.things.get(n);
    if (t && !P.there(t) && t.heldBy !== this.person) t = null;
    // "mug", "apple": whichever is nearest.
    if (!t)
      t = [...P.things.values()]
        .filter(
          (t) =>
            (t.kind === n || t.id.replace(/_\d+$/, "") === n) &&
            P.there(t) &&
            !t.heldBy,
        )
        .sort((a, b) => this.far(a) - this.far(b))[0];
    if (!t) throw Error(`there is no ${name} here`);
    return t;
  }
  async reach(o, close = 0.95) {
    const p = this.person;
    if (o.heldBy === p) return;
    const c = o.pos
      ? [o.pos.x, o.pos.z]
      : [
          o.at[0] + (o.mid?.[0] - o.home?.[0] || 0),
          o.at[2] + (o.mid?.[2] - o.home?.[2] || 0),
        ];
    const d = Math.hypot(c[0] - p.pos.x, c[1] - p.pos.z);
    if (p.seat && d < 1.25) return;
    if (
      d > close ||
      (o.pos && !this.place.clear([p.pos.x, 1, p.pos.z], [c[0], 1, c[1]]))
    ) {
      const s = this.place.nearest(
        c[0],
        c[1],
        o.size ? 1 + Math.max(o.size[0], o.size[2]) / 2 : 1.4,
        [p.pos.x, p.pos.z],
      );
      if (!s) throw Error(`you cannot get to ${o.id}`);
      // Beside a person, not inside them.
      if (o.pos) {
        const a = Math.atan2(p.pos.x - c[0], p.pos.z - c[1]);
        let to = null;
        for (const t of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, 3.1]) {
          const q = [
            c[0] + Math.sin(a + t) * 0.95,
            c[1] + Math.cos(a + t) * 0.95,
          ];
          const crowd = [...this.place.people.values()].some(
            (x) =>
              x !== p &&
              x !== o &&
              !x.gone &&
              Math.hypot(x.pos.x - q[0], x.pos.z - q[1]) < 0.6,
          );
          if (
            this.place.open(...q) &&
            !crowd &&
            this.place.clear([c[0], 1, c[1]], [q[0], 1, q[1]])
          ) {
            to = q;
            break;
          }
        }
        await p.walk(...(to || s), 0.2);
      } else await p.walk(...s);
      // They may have moved on meanwhile.
      if (o.pos && Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) > 3)
        throw Error(`${o.id} has moved away`);
    }
    await p.face(...(o.pos ? [o.pos.x, o.pos.z] : c));
    p.watch = o;
  }
  did(text, more) {
    this.place.emit("did", { by: this.person.id, text, ...more });
  }
  async desk() {
    const p = this.person;
    if (p.seat?.desk) {
      const c = this.place.things.get("computer_" + p.seat.desk);
      if (this.place.there(c) && !c.broken) return this.screen(p.seat.desk);
      await p.stand();
    }
    const works = (n) => {
      const c = this.place.things.get("computer_" + n),
        s = this.place.things.get(n === 6 ? "manager_chair" : "chair_" + n);
      return (
        this.place.there(c) &&
        !c.broken &&
        this.place.there(s) &&
        !s.broken &&
        ![...this.place.people.values()].some((q) => q !== p && q.seat === s) &&
        s
      );
    };
    for (const n of [p.desk, 1, 2, 3, 4, 5, 6]) {
      const s = works(n);
      if (!s) continue;
      await p.sit(s);
      return this.screen(n);
    }
    throw Error("no computer is free and working");
  }
  screen(n) {
    const s = this.screens[n - 1];
    s.user = this.person.id;
    s.dirty = true;
    this.person.watch = null;
    return s;
  }
  async type(seconds) {
    const p = this.person;
    p.busy = "typing";
    p.rest();
    try {
      await p.pause(seconds);
    } finally {
      p.busy = null;
      if (p.seat) p.rest();
    }
  }
  async act(name, a) {
    const p = this.person,
      P = this.place,
      N = this.network,
      need = this.need;
    const calm = (k, v) => (need[k] = Math.max(0, need[k] - v));
    switch (name) {
      case "say": {
        const text = plain(a.text).slice(0, 400);
        if (!text) throw Error("you say nothing");
        if (this.echo(text))
          return "you have said this before, nobody wants to hear it again";
        const to =
            CAST.find((c) => c.id === a.to || c.ar === a.to)?.id || "everyone",
          o = P.people.get(to);
        if (o && o !== p) {
          if (!o.alive) return "they do not answer any more";
          if (this.far(o) > 5 || !this.canSee(o)) await this.reach(o, 1.3);
          await p.face(o.pos.x, o.pos.z);
          p.watch = o;
        }
        p.speak(text, a.mood);
        P.emit("said", { by: p.id, text, to, mood: a.mood });
        calm("bored", 7);
        const near = [...P.people.values()].filter(
          (x) =>
            x !== p && x.alive && !x.gone && this.far(x) < 9 && this.canSee(x),
        );
        await p.pause(Math.min(3.5, 0.6 + text.length * 0.03));
        return near.length
          ? `heard by ${near.map((x) => x.id).join(", ")}`
          : "nobody is near enough to hear it";
      }
      case "gesture":
        if (!GESTURES[a.kind]) throw Error("you do not know that gesture");
        this.did(`makes a gesture: ${a.kind.replace("_", " ")}`);
        if (p.seat) await p.pause(1.2);
        else await p.once(GESTURES[a.kind]);
        return "done";
      case "walk_to": {
        const r = ROOMS[String(a.target).toLowerCase()];
        if (r) {
          const c = {
            hall: [3.6, 2.6],
            kitchen: [-6.2, -7.4],
            corridor: [15, 0],
          }[String(a.target).toLowerCase()];
          const s = P.nearest(
            c[0] + Math.random() - 0.5,
            c[1] + (Math.random() - 0.5) * 0.8,
            2,
            [p.pos.x, p.pos.z],
          );
          await p.walk(...s);
        } else await this.reach(this.find(a.target));
        calm("bored", 6);
        return "you are there";
      }
      case "look_at": {
        const o = this.find(a.target);
        if (this.far(o) > 4) await this.reach(o, 2);
        else if (!p.seat)
          await p.face(...(o.pos ? [o.pos.x, o.pos.z] : [o.at[0], o.at[2]]));
        p.watch = o;
        await p.pause(1.5);
        if (o.pos)
          return !o.alive
            ? `${o.id} is dead. The eyes are open.`
            : `${o.id} looks ${o.health < 100 ? "hurt" : "well"}${o.holding ? ", and holds the " + o.holding.id : ""}.`;
        if (o.kind === "board") return `On the whiteboard: "${P.boardText}"`;
        if (o.id === "month") return `Framed: "${P.awardText}"`;
        if (o.kind === "computer")
          return `On its screen: ${this.screens[+o.id.split("_")[1] - 1].front || "the desktop"}${N.runs.at(-1) ? `. The last program run in the office: ${N.runs.at(-1).file}, ${N.runs.at(-1).status}` : ""}`;
        if (o.kind === "case")
          return P.there(P.things.get("pistol")) &&
            P.things.get("pistol").on === "case"
            ? "A pistol on red felt, loaded, behind thin glass. No lock, no plate, no name."
            : "Red felt with the shape of a pistol pressed into it. It is empty.";
        return o.broken
          ? "It is broken."
          : `The ${o.id}${P.good(o) ? ": " + P.good(o) : ", ordinary"}.`;
      }
      case "sit": {
        const s = a.on
          ? this.find(a.on)
          : this.find(p.desk === 6 ? "manager_chair" : "chair_" + p.desk);
        if (s.kind !== "seat") throw Error("you cannot sit on that");
        if (s.broken) throw Error("it is broken");
        if (s.soft) p.sitting = "relaxed";
        else if (!s.desk) p.sitting = Math.random() < 0.5 ? "sit" : "ponder";
        await p.sit(s);
        return s.soft ? "you sink into it" : "you sit";
      }
      case "stand":
        await p.stand();
        return "you stand";
      case "use":
        return this.use(
          p.holding &&
            (a.thing === p.holding.id ||
              a.thing === p.holding.kind ||
              a.thing === p.holding.name)
            ? p.holding
            : this.find(a.thing),
        );
      case "take": {
        const t = this.find(a.thing);
        if (t.pos) throw Error("that is a person");
        if (t === p.holding) return "you hold it already";
        if (!t.hold)
          throw Error("it is too big to hold; move_thing could push it");
        if (p.holding) await this.lay();
        await this.reach(t, 0.9);
        if (!P.there(t) || t.heldBy) throw Error("it is gone");
        if (
          t.kind === "pistol" &&
          t.on === "case" &&
          !P.things.get("pane").broken
        ) {
          P.shatter(P.things.get("case"));
          P.emit("glass");
          this.did(
            "breaks the glass of the case on the wall and takes the pistol",
            { loud: 1 },
          );
        } else
          this.did(`takes the ${t.id}${t.kind === "pistol" ? "" : ""}`, {
            loud: t.kind === "pistol",
          });
        if (!p.seat) await p.once("take", { speed: 1.5 });
        if (t.heldBy) throw Error("someone else took it");
        p.grip(t);
        return `it is in your hand${t.kind === "pistol" ? `. Heavy, cold. ${(t.bullets ??= 6)} bullets` : ""}`;
      }
      case "put_down": {
        if (!p.holding) throw Error("your hands are empty");
        const on = a.on && a.on !== "floor" ? this.find(a.on) : null;
        return this.lay(on, a.on === "floor");
      }
      case "give": {
        const o = this.find(a.to),
          t = p.holding;
        if (!t) throw Error("your hands are empty");
        if (!o.alive) throw Error("they cannot take it");
        await this.reach(o, 1.1);
        if (o.holding) throw Error(`${o.id} has their hands full`);
        p.holding = null;
        t.heldBy = null;
        o.grip(t);
        P.emit("gave", { by: p.id, to: o.id, name: t.name || t.id });
        calm("bored", 8);
        return `${o.id} takes it`;
      }
      case "throw": {
        const t = p.holding,
          o = this.find(a.at);
        if (!t) throw Error("your hands are empty");
        await p.face(...(o.pos ? [o.pos.x, o.pos.z] : [o.at[0], o.at[2]]));
        const d = this.far(o);
        if (d > 9) throw Error("it is too far");
        const hit = Math.random() < 1 - d / 11,
          c = o.pos ? [o.pos.x, 1.2, o.pos.z] : [...o.at];
        p.holding = null;
        t.heldBy = null;
        t.on = null;
        await this.fly(t, c, hit ? 0 : 0.7);
        calm("bored", 14);
        if (o.kind === "bin" && hit) {
          t.inside = o.id;
          P.pose(t);
          this.did(
            `throws the ${t.id} into the ${o.id} from ${d.toFixed(0)} metres`,
          );
          return "straight in";
        }
        const s = P.nearest(
          c[0] + Math.random() * 0.4 - 0.2,
          c[2] + Math.random() * 0.4 - 0.2,
          1.5,
        ) || [c[0], c[2]];
        P.put(t, ...s);
        this.did(
          `throws the ${t.id} at ${o.id} and ${hit ? "hits" : "misses"}`,
          { loud: !!o.pos },
        );
        if (/mug/.test(t.id)) {
          P.shatter(t);
          P.emit("glass");
        }
        if (o.pos && hit) o.play("flinch", { once: true });
        return hit ? "it hits" : "it misses";
      }
      case "hide": {
        const t = p.holding,
          o = this.find(a.in);
        if (!t) throw Error("your hands are empty");
        await this.reach(o);
        p.holding = null;
        t.heldBy = null;
        t.inside = o.id;
        P.pose(t);
        if (!p.seat) await p.once("work", { speed: 1.8 }).catch(() => {});
        this.did(`does something at the ${o.id}`);
        this.mark(`you hid the ${t.id} in ${o.id}`);
        return `nobody can see it now. It is in the ${o.id}`;
      }
      case "search": {
        const o = this.find(a.thing);
        await this.reach(o);
        if (!p.seat) await p.once("work", { speed: 1.3 });
        this.did(`searches the ${o.id}`);
        const found = [...P.things.values()].filter(
          (t) => t.inside === o.id && !t.gone,
        );
        for (const t of found)
          P.put(
            t,
            ...(P.nearest(o.at[0], o.at[2], 1.6, [p.pos.x, p.pos.z]) || [
              p.pos.x,
              p.pos.z,
            ]),
          );
        return found.length
          ? `you find: ${found.map((t) => t.id).join(", ")}. It lies on the floor now`
          : "nothing but what belongs there";
      }
      case "move_thing": {
        const t = this.find(a.thing);
        if (t.pos) throw Error("that is a person");
        if (
          /^(case|pane|sign|clock|board|cupboards|counter|pillar|month)$/.test(
            t.id,
          )
        )
          throw Error("it is fixed to the wall");
        if (t.by) throw Error("someone sits on it");
        const room = { hall: [4, 3], kitchen: [-6.4, -7.6], corridor: [13, 0] }[
            a.near
          ],
          o = room ? null : this.find(a.near);
        await this.reach(t);
        const c = room || (o.pos ? [o.pos.x, o.pos.z] : [o.at[0], o.at[2]]),
          s = P.nearest(c[0], c[1], 2.6, [t.at[0], t.at[2]]);
        if (!s) throw Error("it does not fit there");
        this.did(`pushes the ${t.id} away`, { loud: 1 });
        const from = [...t.at],
          solid = t.solid;
        t.solid = [];
        P.grid();
        try {
          p.pace = 0.8;
          const go = p.walk(...s, 0.2),
            drag = setInterval(
              () =>
                P.move(
                  t,
                  p.pos.x + Math.sin(p.yaw) * 0.6,
                  from[1] < 0.3 ? 0 : 0.8,
                  p.pos.z + Math.cos(p.yaw) * 0.6,
                ),
              60,
            );
          await go.finally(() => clearInterval(drag));
        } finally {
          p.pace = 0;
          t.solid = solid;
          P.move(t, t.at[0], 0, t.at[2]);
        }
        calm("bored", 10);
        return "it stands there now";
      }
      case "smash": {
        const t = this.find(a.thing);
        if (t.pos) throw Error("that is a person; hit could do it");
        await this.reach(t);
        if (!p.seat) await p.once("fire", { speed: 0.8 });
        P.shatter(t);
        P.emit("glass");
        P.emit("broken", { id: t.id, by: p.id });
        if (t.kind === "computer") N.cut(+t.id.split("_")[1]);
        calm("bored", 20);
        return "it breaks";
      }
      case "hit": {
        const o = this.find(a.person);
        if (!o.pos || o === p) throw Error("you cannot");
        await this.reach(o, 1);
        await p.once("fire", { speed: 0.9 });
        if (this.far(o) > 1.6) return `${o.id} steps back, you miss`;
        o.health = Math.max(0, o.health - 22);
        if (o.alive && !o.seat) o.play("flinch", { once: true });
        P.emit("struck", { by: p.id, to: o.id });
        P.emit("thud");
        if (!o.health) this.host.kill(o, p.id);
        return o.alive
          ? `you hit ${o.id}`
          : `${o.id} falls and does not get up`;
      }
      case "shoot": {
        const t = p.holding;
        if (t?.kind !== "pistol") throw Error("you do not hold the pistol");
        const o = String(a.at).match(/^(self|me|myself)$/)
          ? p
          : this.find(a.at);
        await p.stand();
        if (o !== p) {
          if (this.far(o) > 9 || !this.canSee(o)) await this.reach(o, 4);
          await p.face(...(o.pos ? [o.pos.x, o.pos.z] : [o.at[0], o.at[2]]));
        }
        p.aiming = true;
        p.play("aim");
        try {
          await p.pause(1.1);
          t.bullets ??= 6;
          if (!t.bullets) {
            P.emit("click", { by: p.id });
            return "click. It is empty";
          }
          if (o !== p && !this.canSee(o)) return `${o.id} is out of sight`;
          t.bullets--;
          p.play("fire", { once: true, fade: 0.05 });
          P.emit("shot", { by: p.id, hit: o.id });
          if (o.pos) {
            o.health -= 100;
            this.host.kill(o, p.id, true);
          } else {
            P.shatter(o);
            P.emit("broken", { id: o.id, by: p.id });
            if (o.kind === "computer") N.cut(+o.id.split("_")[1]);
          }
          if (p.alive) await p.pause(0.9);
        } finally {
          p.aiming = false;
          p.rest();
        }
        return o.pos ? `${o.id} falls` : "it is hit";
      }
      case "write_board": {
        const b = this.find("board");
        await this.reach(b, 1.2);
        const text = String(a.text).slice(0, 260);
        this.host.board(text, p.id);
        await p.once("present", { speed: 1.2 }).catch(() => {});
        P.emit("board", { by: p.id, text });
        return "it is on the board";
      }
      case "call_meeting": {
        const w = ["board", "table", "manager_desk", "low_table"].includes(
          a.where,
        )
          ? a.where
          : "board";
        P.emit("meeting", {
          by: p.id,
          where: w,
          about: String(a.about).slice(0, 200),
        });
        await this.reach(this.find(w), 1.5);
        return "they have heard you. Give them a moment to come";
      }
      case "announce":
        P.emit("announced", { by: p.id, text: String(a.text).slice(0, 300) });
        p.speak(String(a.text), "excited");
        await p.pause(3);
        return "every room heard it";
      case "name_employee":
        await this.reach(this.find("month"));
        this.host.award(
          String(a.name).slice(0, 24),
          String(a.why).slice(0, 40),
        );
        this.did(`changes the employee of the month: ${a.name}, ${a.why}`, {
          loud: 1,
        });
        return "it hangs there now";
      case "message": {
        const text = String(a.text || "").slice(0, 300);
        if (this.echo(text)) return "you have written this before";
        if (p.seat?.desk) this.screen(p.seat.desk).show("chat");
        await (p.seat?.desk
          ? this.type(Math.min(4, 1 + text.length / 40))
          : p.pause(1.5));
        N.send(p.id, text);
        return "sent";
      }
      case "play":
        return this.play(a);
      case "browse": {
        const s = await this.desk(),
          page = { rival: "web", mail: "mail", chat: "chat" }[a.page] || "web";
        s.show(page);
        await p.pause(3);
        calm("bored", 5);
        if (page === "web")
          return `Ejontec's page: "We present Kleed, ${RIVAL.params.toLocaleString("en")} parameters. Names ${RIVAL.score.names}, places ${RIVAL.score.places}, poetry ${RIVAL.score.poetry}. The future is ours."`;
        if (page === "mail")
          return (
            N.mail
              .slice(-4)
              .map((m) => `${m.from}: ${m.title}. ${m.text}`)
              .join("\n") || "no mail"
          );
        return (
          N.chat
            .slice(-15)
            .map((m) => `${m.by}: ${m.text}`)
            .join("\n") || "nobody has written yet"
        );
      }
      case "wait": {
        let s = Math.max(2, Math.min(p.seat?.soft ? 30 : 15, +a.seconds || 8));
        let up = false;
        this.woken = () => (up = true);
        if (this.news.length) up = true;
        const soft = p.seat?.soft;
        await p.until((dt) => {
          if (soft) this.need.tired = Math.max(0, this.need.tired - dt * 0.9);
          return up || (s -= dt) <= 0;
        });
        return up ? "something happens" : "time passes";
      }
      case "remember":
        this.notes = [...this.notes, String(a.text).slice(0, 240)].slice(-14);
        return "you will remember";
      case "answer_voice":
        this.host.answer(p, String(a.text || "").slice(0, 600));
        await p.pause(1);
        return "you said it inside, and you feel it was heard";
      case "list_files": {
        const s = await this.desk();
        s.show("files");
        await p.pause(1.5);
        return [
          "data: names.txt, places.txt, poetry.txt (the firm's), manual",
          ...[...N.files].map(
            ([n, f]) => `${n}, ${f.text.length} letters, by ${f.by}`,
          ),
          ...[...N.models].map(
            ([n, m]) =>
              `${n}: a model of ${m.params.toLocaleString("en")} parameters (${size(m.params)}), ${m.data || "own"} data, by ${m.by}`,
          ),
          ...N.running.map((r) => `running: ${r.file}, by ${r.by}`),
        ].join("\n");
      }
      case "read_file": {
        const s = await this.desk(),
          n = String(a.name).trim();
        if (/^manual(\.txt)?$/i.test(n)) {
          s.show("editor", {
            file: "manual",
            text: MANUAL,
            typed: MANUAL.length,
          });
          await p.pause(4);
          return MANUAL;
        }
        const own = n.replace(/\.txt$/, "");
        if (["names", "places", "poetry"].includes(own)) {
          const t = (await N.text(own)).split("\n"),
            k = (Math.random() * (t.length - 30)) | 0;
          s.show("editor", {
            file: own + ".txt",
            text: t.slice(k, k + 22).join("\n"),
            typed: 1e6,
          });
          await p.pause(2);
          return `${t.length} lines, one example each. For instance:\n${t.slice(k, k + 12).join("\n")}`;
        }
        const model = N.describe(n);
        if (model) {
          s.show("files");
          await p.pause(1.5);
          return model;
        }
        const text = N.read(n);
        s.show("editor", { file: clean(n), text, typed: text.length });
        await p.pause(2 + Math.min(4, text.length / 600));
        return text;
      }
      case "write_file": {
        const s = await this.desk(),
          text = String(a.text ?? "").replace(/^```\w*\n|\n```$/g, ""),
          n = clean(a.name);
        s.type(n, text);
        await this.type(Math.min(10, 2 + text.length / 90));
        N.write(n, text, p.id);
        need.bored += 5;
        return `${n} is on the drive${/\.js$/.test(n) ? ". It does nothing until someone runs it" : ""}`;
      }
      case "run": {
        const s = await this.desk();
        s.show("terminal");
        const r = await N.run(a.name, p.id, p.seat?.desk);
        s.run = r;
        s.show("terminal");
        if (r.training) s.show("train");
        await p.pause(1);
        need.bored += 4;
        return this.report(r);
      }
      case "check_run": {
        const s = await this.desk(),
          n = clean(a.name),
          r = N.runs.findLast((r) => r.file === n || r.id === n);
        if (!r) throw Error(`nobody has run ${n}`);
        s.run = r;
        s.show(r.training ? "train" : "terminal");
        await p.pause(2);
        need.bored += 8;
        return this.report(r);
      }
      case "stop_run":
        await this.desk();
        N.stop(clean(a.name));
        return "it stops";
      case "submit_product": {
        const s = await this.desk();
        s.show("mail");
        await this.type(3);
        return this.host.submit(p, a);
      }
    }
    throw Error("you do not know how to do that");
  }
  report(r) {
    const t = r.training,
      log = r.log
        .slice(-14)
        .map((l) => (l.error ? "ERROR " : "") + l.text)
        .join("\n");
    return `${r.file}: ${r.status}${t ? `\n${t.params.toLocaleString("en")} parameters, step ${t.steps}. Surprise on seen lines ${t.train}, on unseen lines ${t.check}. That is ${standing(t)}. ${r.status === "running" ? `${Math.ceil(t.left / 60)} minutes left; it goes on without you.` : ""}\nIt writes: ${t.sample.join(" / ")}` : ""}${log ? "\nprinted:\n" + log : ""}`;
  }
  async lay(on, floor) {
    const p = this.person,
      P = this.place,
      t = p.holding;
    if (!t) return;
    const flat =
      on ||
      (floor
        ? null
        : [...P.things.values()].filter(
            (o) =>
              ["desk", "table", "sink"].includes(o.kind) &&
              P.there(o) &&
              !o.broken &&
              this.far(o) < 1.6,
          )[0]);
    if (flat) {
      await this.reach(flat);
      const c = [
          flat.at[0] + (flat.mid[0] - flat.home[0]),
          flat.at[2] + (flat.mid[2] - flat.home[2]),
        ],
        dx = p.pos.x - c[0],
        dz = p.pos.z - c[1],
        d = Math.hypot(dx, dz) || 1,
        k = Math.min(d, Math.min(flat.size[0], flat.size[2]) / 2 - 0.12),
        spread = (Math.random() - 0.5) * 0.3;
      const top =
        flat.kind === "desk"
          ? 0.735
          : flat.kind === "sink"
            ? 0.895
            : flat.size[1];
      P.put(
        t,
        c[0] + (dx / d) * k - (dz / d) * spread,
        c[1] + (dz / d) * k + (dx / d) * spread,
        top,
        flat.id,
      );
    } else
      P.put(
        t,
        p.pos.x + Math.sin(p.yaw) * 0.45,
        p.pos.z + Math.cos(p.yaw) * 0.45,
      );
    p.holding = null;
    this.did(`puts the ${t.id} down`);
    return "you put it down";
  }
  async fly(t, to, miss) {
    const a = this.person.hand().toArray(),
      b = [
        to[0] + (Math.random() - 0.5) * miss,
        to[1],
        to[2] + (Math.random() - 0.5) * miss,
      ];
    let k = 0;
    const d = Math.hypot(b[0] - a[0], b[2] - a[2]);
    await this.person.until((dt) => {
      k = Math.min(1, k + (dt * 7) / Math.max(1, d));
      t.at = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k);
      t.at[1] += Math.sin(Math.PI * k) * Math.min(0.5, d * 0.14);
      this.place.pose(t);
      return k === 1;
    });
  }
  async use(t) {
    const p = this.person,
      P = this.place,
      need = this.need,
      calm = (k, v) => (need[k] = Math.max(0, need[k] - v));
    if (t.pos) throw Error("that is a person");
    if (t.broken) throw Error("it is broken");
    if (t !== p.holding) await this.reach(t);
    const fill = async (name, kind) => {
      // A mug from the counter, or whichever is at hand.
      let m = p.holding?.kind === "mug" ? p.holding : null;
      if (!m) {
        if (p.holding) await this.lay();
        m = [...P.things.values()]
          .filter(
            (o) => o.kind === "mug" && P.there(o) && !o.heldBy && !o.broken,
          )
          .sort((a, b) => this.far(a) - this.far(b))[0];
        if (!m) throw Error("there is no mug left");
        if (this.far(m) > 1.3) await this.reach(m);
        p.grip(m);
        await this.reach(t);
      }
      await p.once("work", { speed: 1.2 });
      m.name = name;
      m.fill = kind;
      p.grip(m);
    };
    switch (t.kind) {
      case "coffee":
        if (p.holding?.kind === "mug" && p.holding.fill)
          return `you already hold ${p.holding.name}, full. use ${p.holding.id} to drink it, or put it down`;
        this.did("makes coffee");
        await fill("a mug of coffee", "coffee");
        return "a hot coffee is in your hand. use it to drink";
      case "water":
        if (p.holding?.kind === "mug" && p.holding.fill)
          return `you already hold ${p.holding.name}, full. use ${p.holding.id} to drink it, or put it down`;
        await fill("a mug of water", "water");
        return "cold water is in your hand. use it to drink";
      case "mug":
        if (!t.fill) return "the mug is empty";
        if (t !== p.holding) {
          if (p.holding) await this.lay();
          p.grip(t);
        }
        if (p.seat) await p.pause(3);
        else await p.once("drink");
        calm("thirst", 70);
        calm("bored", 12);
        if (t.fill === "coffee") calm("tired", 40);
        this.did(`drinks ${t.fill}`);
        t.fill = null;
        t.name = "";
        return "good. The mug is empty now";
      case "food":
        if (t !== p.holding && t.hold) p.grip(t);
        if (p.seat) await p.pause(3);
        else await p.once("drink", { speed: 1.1 });
        calm("hunger", t.id === "cake" ? 45 : 55);
        calm("bored", 10);
        this.did(
          `eats ${t.id.startsWith("snack") ? "a snack" : "some " + t.id.replace(/_\d+/, "")}`,
        );
        // A cake feeds many.
        if (t.id === "cake" && (t.left = (t.left ?? 6) - 1) > 0) {
          p.holding = null;
          t.heldBy = null;
          P.put(t, t.home[0], t.home[2], t.home[1], "table");
          return `delicious. ${t.left} pieces are left`;
        }
        p.holding = null;
        t.heldBy = null;
        t.gone = true;
        P.pose(t);
        return "you eat it all";
      case "fridge":
      case "vending": {
        this.did(`takes something from the ${t.id}`);
        await p.once("take");
        t.stock = (t.stock ?? 14) - 1;
        if (t.stock < 0) return "it is empty";
        calm("hunger", 50);
        calm("bored", 8);
        await p.once("drink", { speed: 1.1 });
        return t.kind === "fridge"
          ? `someone's sandwich. It had a name on it: ${CAST[(Math.random() * 6) | 0].ar}. You have eaten it`
          : "nuts and raisins. Joyless, but food";
      }
      case "plant":
        this.did("waters a plant");
        await p.once("work", { speed: 1.3 });
        calm("bored", 18);
        return "the earth drinks it";
      case "bin":
        if (!p.holding) return "it is half full";
        p.holding.inside = t.id;
        p.holding.heldBy = null;
        P.pose(p.holding);
        p.holding = null;
        return "gone";
      case "copier":
        this.did("prints something");
        await p.once("work");
        calm("bored", 6);
        P.emit("hum");
        return "a warm page slides out";
      case "pistol":
        return "it is loaded. shoot does what it is for";
      case "seat":
        return this.act("sit", { on: t.id });
      case "computer":
        return "list_files, read_file, write_file, run, browse, message: these use it";
      case "board":
        return `it says: "${P.boardText}". write_board changes it`;
      case "microwave":
      case "sink":
      case "extinguisher":
      default:
        if (!p.seat) await p.once("work", { speed: 1.2 });
        calm("bored", 8);
        this.did(`busies themselves with the ${t.id}`);
        return t.kind === "microwave"
          ? "it hums, and rings"
          : t.kind === "sink"
            ? "cool water over your hands"
            : "done";
    }
  }
  async play({ with: other, cell }) {
    const p = this.person,
      N = this.network,
      o = this.find(other),
      P = this.place;
    if (!o.pos || o === p) throw Error("play with someone else");
    if (!o.alive) throw Error("they will not play again");
    const s = await this.desk();
    let g = N.game;
    const ours =
        g && !g.over && [g.x, g.o].includes(p.id) && [g.x, g.o].includes(o.id),
      fresh = !ours;
    if (fresh) {
      if (g && !g.over && P.time - g.t < 120)
        throw Error(`${g.x} and ${g.o} are in the middle of a game`);
      g = N.game = { x: p.id, o: o.id, cells: Array(9).fill(null), turn: "x" };
    }
    const mark = g.x === p.id ? "x" : "o",
      i = Math.round(+cell) - 1;
    s.show("game");
    if (g.turn !== mark) return `it is ${o.id}'s turn. ${show(g)}`;
    if (!(i >= 0 && i < 9) || g.cells[i])
      throw Error(`choose a free cell. ${show(g)}`);
    await p.pause(1.5);
    g.cells[i] = mark;
    g.turn = mark === "x" ? "o" : "x";
    g.t = P.time;
    const won = [
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
      [0, 4, 8],
      [2, 4, 6],
    ].some((l) => l.every((k) => g.cells[k] === mark));
    if (won) g.over = `فاز ${p.ar}`;
    else if (g.cells.every(Boolean)) g.over = "تعادل";
    for (const c of this.screens) if (c.front === "game") c.dirty = true;
    this.need.bored = Math.max(0, this.need.bored - 22);
    P.emit(fresh ? "invited" : "moved", {
      by: p.id,
      to: o.id,
      cell: i + 1,
      board:
        show(g) +
        (won
          ? ` ${p.id} wins.`
          : g.over
            ? " A draw."
            : " It is your turn: play."),
    });
    if (won) this.did(`beats ${o.id} at tic-tac-toe`);
    return won
      ? "you win!"
      : g.over
        ? "a draw"
        : `${show(g)} Now it is ${o.id}'s turn`;
  }
  feel(dt) {
    this.person.fidget(dt, this.state === "thinking" || this.acting === "wait");
    const n = this.need,
      desk = !!this.person.seat?.desk;
    n.hunger = Math.min(100, n.hunger + dt * 0.055);
    n.thirst = Math.min(100, n.thirst + dt * 0.085);
    n.tired = Math.min(100, n.tired + dt * (desk ? 0.06 : 0.035));
    n.bored = Math.min(100, Math.max(0, n.bored + dt * (desk ? 0.17 : -0.05)));
  }
  trim() {
    // The scenery of a while ago is of no use, and every thought carries it
    // over the phone's line again. Each is cut once, so the rest stays cached.
    for (const m of this.messages.slice(-12, -5))
      if (m.role === "user") m.content = bare(m.content);
    // Cut rarely and in one go: what stays the same costs less to send.
    if (this.messages.length <= KEEP * 1.6) return;
    let i = this.messages.length - KEEP;
    while (i < this.messages.length && this.messages[i].role !== "user") i++;
    this.messages.splice(0, i);
    // Of what is long past, the events stay and the scenery goes.
    for (const m of this.messages.slice(0, -10)) {
      if (m.role === "user") m.content = bare(m.content);
      if (m.role === "tool" && m.content.length > 500)
        m.content =
          m.content.slice(0, 400) + " … (read it again if you need it)";
      for (const c of m.tool_calls || [])
        if (c.function.arguments.length > 600)
          c.function.arguments = JSON.stringify({
            name: JSON.parse(c.function.arguments).name,
            text: "…",
          });
    }
  }
  get tools() {
    return [
      ...COMMON,
      ...(this.person.boss ? BOSS : CODE),
      ...(this.chosen ? [VOICE] : []),
    ];
  }
  async live() {
    const p = this.person;
    while (!this.over) {
      await this.host.running();
      if (this.over) return;
      if (!p.alive) return void (this.state = "dead");
      try {
        await this.once();
      } catch (e) {
        console.error(e);
        await this.host.trouble(e, this);
      }
      this.host.changed();
    }
  }
  // No act lasts for ever, whatever holds the body.
  async guard(act) {
    const end = this.place.time + 75,
      watch = setInterval(
        () =>
          this.place.time > end &&
          this.person.interrupt("you give up, it takes too long"),
        500,
      );
    try {
      return await act;
    } finally {
      clearInterval(watch);
    }
  }
  async once() {
    const p = this.person;
    const since = this.place.time - (this.began ?? -99);
    // So long between two thoughts, if nothing happens.
    const BREATH = this.provider.pace?.(p.tier) ?? 7;
    if (since < BREATH && !this.news.length) {
      let left = BREATH - since,
        up = false;
      this.woken = () => (up = true);
      this.acting = "wait";
      await p.until((dt) => up || (left -= dt) <= 0).catch(() => {});
      this.woken = this.acting = null;
      if (!p.alive) return;
    }
    this.began = this.place.time;
    this.broke = false;
    this.state = "thinking";
    this.host.changed();
    const text = this.observe();
    this.asked = null;
    this.messages.push({ role: "user", content: text });
    this.trim();
    this.abort = new AbortController();
    let reply;
    try {
      reply = await this.provider.next({
        messages: [{ role: "system", content: SYSTEM(p) }, ...this.messages],
        tools: this.tools,
        signal: this.abort.signal,
        mind: this,
      });
    } catch (e) {
      // Nothing was decided, so the moment is told again.
      this.messages.pop();
      this.news.unshift(...this.told);
      if (e.name !== "AbortError") await this.host.trouble(e, this);
      return;
    }
    if (!p.alive || this.over) return void this.messages.pop();
    const calls = (reply.tool_calls || []).slice(0, 5);
    if (!calls.length && !String(reply.content || "").trim()) {
      this.messages.pop();
      return this.host.trouble(Error("أجاب النموذج بلا شيء."), this);
    }
    this.failures = 0;
    this.host.reached?.();
    let thought = plain(reply.content);
    const arabic = (thought.match(/[\u0600-\u06ff]/g) || []).length,
      latin = (thought.match(/[a-z]/gi) || []).length;
    if (latin > arabic || this.echo(thought)) thought = "";
    if (thought.length > 420)
      thought = thought.slice(0, 420).replace(/\s\S*$/, "…");
    const neat = calls.map((c) => {
      try {
        JSON.parse(c.function.arguments || "{}");
        return c;
      } catch {
        return { ...c, function: { ...c.function, arguments: "{}" } };
      }
    });
    this.messages.push({
      role: "assistant",
      content: thought || (calls.length ? "" : "…"),
      ...(calls.length ? { tool_calls: neat } : {}),
      ...(reply.reasoning_details
        ? { reasoning_details: reply.reasoning_details }
        : {}),
    });
    if (thought) this.host.thought(p, (this.thought = thought));
    if (!calls.length) {
      this.woken = null;
      await this.act("wait", { seconds: 12 }).catch(() => {});
    }
    const idle = [
      "say",
      "gesture",
      "remember",
      "look",
      "look_at",
      "wait",
      "stand",
      "answer_voice",
    ];
    if (calls.some((c) => !idle.includes(c.function.name))) this.talked = 0;
    else if (calls.some((c) => c.function.name === "say"))
      this.talked = (this.talked || 0) + 1;
    for (const c of calls) {
      let result;
      if (!p.alive || this.over) result = "nothing";
      else if (this.asked && c.function.name === "say" && c !== calls[0])
        result = `you leave it for now: ${this.asked} has just spoken to you`;
      else if (this.broke)
        result = "you do not get to it, something happened first";
      else {
        const name = (this.state = this.acting = c.function.name),
          room = () => this.place.roomAt(p.pos.x, p.pos.z, 0.3) || "hall",
          from = room();
        let a = {};
        try {
          a =
            typeof c.function.arguments === "string"
              ? JSON.parse(c.function.arguments || "{}")
              : c.function.arguments || {};
          this.host.acting(p, name, a);
          result = await this.guard(this.act(name, a));
        } catch (e) {
          result =
            e instanceof SyntaxError
              ? "you lose the thread, it did not work"
              : e.message;
          if (p.alive && !this.broke) await p.pause(0.6).catch(() => {});
        }
        // A tool walks by itself, and whoever is not told finds themselves
        // elsewhere and is frightened.
        if (p.alive && room() !== from)
          result += `. You walked from the ${from} to the ${room()} for this, on your own feet`;
        this.acting = this.woken = null;
        this.host.acted(p, name, a, String(result));
      }
      // Old files and manuals would crowd out everything else.
      this.messages.push({
        role: "tool",
        tool_call_id: c.id,
        content: String(result).slice(0, 6000),
      });
    }
  }
}
// What happened, without what stood around.
const bare = (t) =>
  t
    .split("\n\n")
    .filter((t, k) => !k || t.startsWith("Since"))
    .join("\n\n");
// Small models drop foreign scraps into the middle of Arabic.
const plain = (t) =>
  String(t || "")
    .replace(
      /(?<=[\u0621-\u064a])[a-z\u00c0-\u024f]+(?=[\u0621-\u064a])/gi,
      " ",
    )
    // Hebrew, Cyrillic, Chinese and the like: never meant.
    .replace(/[\u0370-\u05ff\u0900-\u0fff\u3040-\u9fff\uac00-\ud7af]+/g, " ")
    // "I think:", in either language, before the thought itself.
    .replace(/^\s*أفك[\u0651]?ر\s*[:：]\s*/, "")
    .replace(/^[a-z][a-z' ,]{14,}[:.]\s*(?=[\u0621-\u064a«])/i, "")
    .split("\n")
    .filter((l) => !/[a-z]/i.test(l) || /[\u0621-\u064a]/.test(l))
    .join("\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
const show = (g) =>
  "Board: " +
  [0, 3, 6]
    .map((r) =>
      g.cells
        .slice(r, r + 3)
        .map((v, i) => v?.toUpperCase() || r + i + 1)
        .join(" "),
    )
    .join(" / ") +
  ".";
