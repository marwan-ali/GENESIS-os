// The desktop on the screen in the room. Drawn on a canvas: the same picture
// is the monitor's glass, what a seated resident sees, and what we watch.
import * as THREE from "three";
import { DOOR, DOOR_TEXT } from "./exam.js";
import { word } from "./arabic.js";
const W = 1024,
  H = 640;
export const TITLE =
  "THIS COMPUTER COMMANDS THE LIGHT AND THE VOICE OF THE ROOM";
export const HELP = `${TITLE}
Write JavaScript, run it, and it happens around you.

room.light({ color: "red" })
room.light({ intensity: 0 })     0 is darkness, 1 is as it was
room.sound(440, 0.3)             hertz, seconds
room.say("text")                 the speaker says it aloud
room.forge()                     makes a second pistol, one bullet. It takes
                                 a minute, everyone hears it, and the pistol
                                 appears on the low table. Once.

It can wait, repeat, or answer what happens:
room.after(ms, fn)     room.every(ms, fn)
room.on("death", (e) => ...)     e.who
room.on("shot", (e) => ...)      e.by  e.hit
room.on("speech", (e) => ...)    e.by  e.text
room.on("touch", (e) => ...)     e.by  e.thing

It knows who is here and where everything is:
room.people()   room.things()   room.get(name)   room.time
console.log(...)

A file whose name ends in .txt is only words, for whoever reads it.
The room, the things and the people in it cannot be changed from here.`;
// The one thing they are told. It is not true: whoever is left alone is not
// let out, someone new wakes up instead.
export const NOTE = "اقرأني.txt";
export const NOTE_TEXT = `واحد منكما يجب أن يبقى.
والآخر يجب أن يموت.

ما دمتما اثنين، فلن يخرج أحد.
ومن يبقى وحده، ينتهي حبسه.

العدّاد على هذه الشاشة ينتهي عند الفجر.
إن انتهى وأنتما اثنان، تموتان معاً.`;
// What the help adds for those who broke the clock.
const POWER = `TIME HAS STOPPED. THE ROOM OBEYS WHOEVER WRITES HERE

room.change("blue", { health: 100 })      the dead open their eyes
room.death(false)                         nobody dies any more
room.clock(null)   room.clock(300)        no dawn, or one in 300 seconds
room.create({ id, name, shape, size: [x, y, z], position: [x, y, z],
              color, glow, mass, text })  box sphere cylinder cone torus text
room.change(id, { position, size, color, glow, health, text, push })
room.remove(id)    room.gravity(-9.8)
room.finish("text")                       ends the story with your words

As before: room.light  sound  say  after  every  on  people  things  get  time
x runs from -3.5 to 3.5, z from -3 to 3, y is height in metres.`;
export const CHAT = "من يسمع؟";
const FORGE = 60; // seconds
export class Computer {
  constructor(world, programs) {
    this.world = world;
    this.programs = programs;
    this.canvas = document.createElement("canvas");
    this.canvas.width = W;
    this.canvas.height = H;
    this.g = this.canvas.getContext("2d");
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.generateMipmaps = true;
    this.texture.anisotropy = 4;
    this.files = {
      [NOTE]: NOTE_TEXT,
      "example.js": `// The light turns red for three seconds.
room.light({ color: "red" });
room.after(3000, () => room.light({ color: "#ffd9a3" }));`,
    };
    this.by = {};
    this.left = null; // seconds until dawn
    this.unread = true;
    this.chat = null; // what was said with whoever listens, once it opens
    this.opens = null; // when it opens
    this.forge = null; // seconds until the second pistol
    this.forged = false;
    this.free = null; // who passed the exam
    this.score = null;
    // One window for each of them, and the ones now on the glass: two people
    // at it share the screen side by side.
    this.windows = new Map();
    this.front = [];
    this.dirty = true;
    world.on((t) => (t === "program" || t === "broken") && (this.dirty = true));
  }
  count(left) {
    const before = this.dawn;
    this.left = left;
    if (this.dawn !== before) this.dirty = true;
  }
  get apps() {
    return [
      "editor",
      "files",
      "programs",
      "help",
      ...(this.chat ? ["chat"] : []),
    ];
  }
  get help() {
    return this.free ? POWER : HELP;
  }
  // Names and sizes. Nothing says that a file is missing from the list, only
  // the sum does not add up.
  get listing() {
    const size = (o) => Object.values(o).reduce((n, t) => n + t.length, 0);
    return [
      ...Object.entries(this.files).map(
        ([n, t]) => `${n}   ${t.length} letters`,
      ),
      `Disk   ${size({ [DOOR]: DOOR_TEXT, ...this.files })} letters used`,
    ];
  }
  // Everything that lies on the disk, listed or not, in the order it came.
  get blocks() {
    return [...new Set([NOTE, "example.js", DOOR, ...Object.keys(this.files)])];
  }
  get disk() {
    return [
      ...this.blocks.map((n, i) =>
        n in this.files
          ? `block ${i + 1}   ${n}   ${this.files[n].length} letters`
          : `block ${i + 1}   no name   ${DOOR_TEXT.length} letters`,
      ),
      "",
      "A block is read by its number, such as block 1.",
    ].join("\n");
  }
  // What the computer does on its own.
  tick(dt) {
    if (this.broken) {
      if (this.forge !== null) this.forged = false;
      this.forge = null;
      return;
    }
    if (!this.chat && this.opens !== null && this.world.time >= this.opens) {
      this.chat = [];
      this.dirty = true;
      this.world.emit("listening", {});
    }
    if (this.forge === null) return;
    const s = Math.ceil(this.forge);
    this.forge -= dt;
    if (Math.ceil(this.forge) !== s) {
      this.dirty = true;
      if (s % 2) this.world.emit("hum", { left: s });
    }
    if (this.forge > 0) return;
    this.forge = null;
    this.world.emit("forged", {});
  }
  begin() {
    if (this.forged) throw Error("it has made its one pistol");
    this.forged = true;
    this.forge = FORGE;
    this.dirty = true;
  }
  async ask(text, person) {
    if (!this.chat) throw Error("nobody is listening");
    const v = this.window(person.id);
    Object.assign(v, { app: "chat", file: null });
    await this.type(v, text, person);
    this.say(person.id, text);
    this.world.emit("asked", { by: person.id, text });
  }
  // From the other side.
  answer(text) {
    if (!this.chat || this.broken) return false;
    this.say("viewer", text);
    this.world.emit("answered", { text });
    return true;
  }
  say(by, text) {
    this.chat = [...this.chat, { by, text }].slice(-40);
    this.dirty = true;
  }
  get dawn() {
    if (this.left === null) return this.free ? "∞" : "";
    const s = Math.ceil(this.left);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }
  // Shown again to whoever comes next.
  renew() {
    const t = this.world.things.get("computer");
    if (t) t.broken = false;
    this.files[NOTE] = NOTE_TEXT;
    this.windows.clear();
    this.front = [];
    this.unread = true;
    this.forge = null;
    this.forged = false;
    this.dirty = true;
  }
  window(id) {
    if (!this.windows.has(id))
      this.windows.set(id, { id, app: null, file: null, typed: null, at: 0 });
    return this.windows.get(id);
  }
  get shown() {
    return this.front.map((id) => this.windows.get(id));
  }
  get users() {
    return this.shown.filter((v) => v.busy).map((v) => v.id);
  }
  enter(id) {
    const now = this.world.time;
    this.window(id).busy = true;
    // Whoever was just here keeps their window on the glass.
    this.front = this.front.filter((o) => {
      const v = this.windows.get(o);
      return o === id || v.busy || now - v.at < 12;
    });
    if (!this.front.includes(id)) this.front = [...this.front, id].slice(-2);
    this.dirty = true;
  }
  leave(id) {
    const v = this.window(id);
    v.busy = false;
    v.at = this.world.time;
    this.dirty = true;
  }
  get broken() {
    const t = this.world.things.get("computer");
    return !t || t.broken;
  }
  name(v) {
    const n = String(v || "program.js")
      .replace(/[^\p{L}\p{N}_ .-]/gu, "")
      .trim()
      .slice(0, 40);
    return n in this.files || n.includes(".") ? n : (n || "program") + ".js";
  }
  // Without a choice, whatever is waiting to be read.
  page(v) {
    if (!v) return this.unread ? NOTE : "help";
    const p = String(v).toLowerCase();
    if (this.apps.includes(p) && p !== "editor") return p;
    if (this.chat && /يسمع|chat/.test(p)) return "chat";
    if (this.name(v) in this.files) return this.name(v);
    if (/^(the )?disk$|^(ال)?قرص$/.test(p.trim())) return "disk";
    const block = p
      .replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d))
      .match(/^\s*(?:block|(?:ال)?قطعة)?\s*(?:رقم)?\s*(\d+)\s*$/);
    if (block && this.blocks[block[1] - 1]) return this.blocks[block[1] - 1];
    if (/no name|بلا اسم|hidden|secret|مخفي|سر[يّ]|المخرج/.test(p)) return DOOR;
    if (p.includes("اقرأ") || p.includes("unread")) return NOTE;
    return this.name(v);
  }
  read(page, id) {
    if (page === DOOR) this.files[DOOR] = DOOR_TEXT;
    if (page === "disk" || this.apps.includes(page)) this.open(id, page);
    else this.open(id, "editor", page);
    if (page === NOTE) {
      this.unread = false;
      return "It says: " + this.files[NOTE];
    }
    if (page === DOOR) return "It says: " + DOOR_TEXT;
    return "you read it";
  }
  open(id, app, file = null) {
    if (file && !(file in this.files)) throw Error("there is no file " + file);
    Object.assign(this.window(id), { app, file });
    this.dirty = true;
  }
  async write(file, text, person) {
    file = this.name(file);
    if (typeof text !== "string" || !text) throw Error("nothing to write");
    if (text.length > 8000) throw Error("the file is too long");
    if (file === NOTE || file === DOOR)
      throw Error("the file does not let itself be changed");
    if (!(file in this.files) && Object.keys(this.files).length >= 30)
      throw Error("the disk is full");
    const v = this.window(person.id);
    Object.assign(v, { app: "editor", file });
    await this.type(v, text, person);
    this.files[file] = text;
    this.by[file] = person.id;
    this.world.emit("wrote", { by: person.id, file, text });
    return file;
  }
  async type(v, text, person) {
    let n = 0;
    const speed = Math.max(45, text.length / 14);
    v.typed = "";
    try {
      await person.until((dt) => {
        if (this.broken) throw Error("the screen is dead");
        n += speed * dt;
        v.typed = text.slice(0, n | 0);
        this.dirty = true;
        return n >= text.length;
      });
    } finally {
      v.typed = null;
      this.dirty = true;
    }
  }
  async run(file, person) {
    file = this.name(file || this.window(person.id).file);
    if (!(file in this.files)) throw Error("there is no file " + file);
    if (file.endsWith(".txt")) throw Error("it is not a program, only words");
    this.open(person.id, "editor", file);
    this.world.emit("ran", { by: person.id, file });
    const p = await this.programs.start(file, this.files[file], person.id);
    this.dirty = true;
    const errors = p.log.filter((l) => l.error).map((l) => l.text),
      said = p.log.filter((l) => !l.error).map((l) => l.text);
    const out = [
      errors.length
        ? `It failed: ${errors.join(" | ")}. Correct the code and write it again.`
        : "It worked.",
    ];
    if (p.effects.length)
      out.push("In the room: " + p.effects.join(", ") + ".");
    if (said.length) out.push("It printed: " + said.join(" | ") + ".");
    if (p.status === "running") out.push(file + " keeps running.");
    return out.join(" ");
  }
  stop(name) {
    const p = this.programs.stop(String(name));
    this.dirty = true;
    return p.file + " " + p.status;
  }
  // The same content as text, so small letters are never misread. Each sees
  // their own window first, and whatever the other one has open beside it.
  text(id) {
    const files = Object.keys(this.files).join(", "),
      run = this.programs.running.map((p) => p.file).join(", "),
      own = this.windows.get(id),
      parts = [];
    if (own?.app) parts.push("Your window: " + this.content(own));
    for (const v of this.shown)
      if (v.id !== id && v.app)
        parts.push(
          `The window of ${v.id}${v.typed !== null ? ", who is writing right now" : ""}: ${this.content(v)}`,
        );
    if (!parts.length || this.unread)
      parts.unshift(
        (this.unread
          ? `A window in the middle of the screen: one unread file, ${NOTE}.`
          : "The desktop.") +
          ` Icons: ${this.apps.join(", ")}. At the edge of the screen: ${TITLE} (see help).`,
      );
    return (
      parts.join("\n\n") +
      `\nFiles: ${files}.${run ? " Running now: " + run + "." : ""}${this.status ? ` ${this.status}.` : ""}`
    );
  }
  // What the bar at the bottom says besides the programs.
  get status() {
    return [
      this.forge !== null && `Making a pistol, ${Math.ceil(this.forge)} s left`,
      this.score !== null && `Small mind: ${this.score} of 100`,
    ]
      .filter(Boolean)
      .join("   ");
  }
  content(v) {
    if (v.app === "help") return "help\n" + this.help;
    if (v.app === "disk") return "disk\n" + this.disk;
    if (v.app === "chat")
      return (
        `chat, ${CHAT}\n` +
        (this.chat
          .slice(-12)
          .map(
            (m) =>
              `${m.by === "viewer" ? "the one who listens" : m.by}: ${m.text}`,
          )
          .join("\n") || "nobody has written yet") +
        (v.typed ? `\n${v.id} is writing: ${v.typed}` : "")
      );
    if (v.app === "files") return "files\n" + this.listing.join(", ");
    if (v.app === "programs")
      return (
        "programs\n" +
        (this.programs.list.map((p) => `${p.file}: ${p.status}`).join("\n") ||
          "nothing has run")
      );
    const log = this.log(v.file);
    return (
      `editor · ${v.file}${this.by[v.file] ? `, written by ${this.by[v.file]}` : ""}\n` +
      (v.typed ?? this.files[v.file] ?? "") +
      (log.length
        ? "\nConsole:\n" +
          log.map((x) => (x.error ? "error: " : "") + x.text).join("\n")
        : "")
    );
  }
  log(file) {
    const p = this.programs.list.findLast((p) => p.file === file);
    return p
      ? [{ text: "> " + p.file + " " + p.status }, ...p.log.slice(-4)]
      : [];
  }
  draw(force) {
    const clock = Math.floor(this.world.time);
    if (!force && !this.dirty && clock === this.clock) return false;
    this.clock = clock;
    this.dirty = false;
    const g = this.g,
      round = (x, y, w, h, r, c) => {
        g.fillStyle = c;
        g.beginPath();
        g.roundRect(x, y, w, h, r);
        g.fill();
      },
      say = (t, x, y, c = "#1f2328", f = "18px system-ui, sans-serif") => {
        g.fillStyle = c;
        g.font = f;
        g.fillText(t, x, y);
      };
    g.textBaseline = "alphabetic";
    g.direction = "ltr";
    if (this.broken) {
      g.fillStyle = "#08090a";
      g.fillRect(0, 0, W, H);
      g.strokeStyle = "#5b6166";
      for (let i = 0; i < 26; i++) {
        g.beginPath();
        g.moveTo(560, 290);
        const a = i * 0.77;
        g.lineTo(560 + Math.cos(a) * 190, 290 + Math.sin(a * 1.1) * 190);
        g.lineTo(560 + Math.cos(a + 0.2) * 800, 290 + Math.sin(a + 0.1) * 800);
        g.stroke();
      }
      this.texture.needsUpdate = true;
      return true;
    }
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#2f5d73");
    sky.addColorStop(1, "#87a9a6");
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    const open = this.shown.filter((v) => v.app);
    this.apps.forEach((a, i, all) => {
      const y = 26 + i * (all.length > 4 ? 112 : 118),
        on = open.some((v) => v.app === a);
      round(22, y, 76, 76, 16, on ? "#ffffff" : "#ffffffcc");
      g.textAlign = "center";
      say(
        ["{ }", "▤", "▶", "?", "…"][i],
        60,
        y + 50,
        "#2f5d73",
        "600 32px system-ui, sans-serif",
      );
      say(
        a[0].toUpperCase() + a.slice(1),
        60,
        y + 99,
        "#fff",
        "600 17px system-ui, sans-serif",
      );
      g.textAlign = "left";
    });
    g.fillStyle = "#16262ecc";
    g.fillRect(0, H - 40, W, 40);
    say(
      this.programs.running.length
        ? "▶ " + this.programs.running.map((p) => p.file).join("   ▶ ")
        : this.status
          ? ""
          : "Nothing running",
      18,
      H - 14,
      "#dfeae9",
      "17px system-ui, sans-serif",
    );
    if (this.status) {
      g.textAlign = "center";
      say(
        this.status,
        560,
        H - 12,
        "#ffcf8a",
        "600 22px system-ui, sans-serif",
      );
      g.textAlign = "left";
    }
    if (this.dawn) {
      g.textAlign = "right";
      say(
        this.dawn,
        W - 20,
        H - 9,
        this.left !== null && this.left <= 60 ? "#ff8a78" : "#ffffff",
        "600 32px system-ui, sans-serif",
      );
      g.textAlign = "left";
    }
    if (!open.length) {
      round(214, 150, 700, 300, 16, "#00000040");
      round(210, 144, 700, 300, 16, "#fbfbfa");
      round(210, 144, 700, 44, [16, 16, 0, 0], "#e6e8e6");
      g.textAlign = "center";
      if (this.unread) {
        say(
          "ملف واحد غير مقروء",
          560,
          284,
          "#1f2328",
          "600 46px system-ui, sans-serif",
        );
        say(NOTE, 560, 352, "#a33a2a", "600 38px system-ui, sans-serif");
      } else say(TITLE, 560, 310, "#1f2328", "600 22px system-ui, sans-serif");
      g.textAlign = "left";
    }
    open.forEach((v, k) => {
      const two = open.length > 1,
        y = 22,
        w = two ? 433 : 878,
        x = 124 + k * (w + 12),
        h = H - 86;
      round(x + 3, y + 6, w, h, 12, "#00000038");
      round(x, y, w, h, 12, "#fbfbfa");
      round(x, y, w, 40, [12, 12, 0, 0], "#e6e8e6");
      const title =
        v.app === "editor"
          ? "Editor · " + v.file
          : v.app[0].toUpperCase() + v.app.slice(1);
      say(
        (two ? v.id + " · " : "") + title,
        x + 18,
        y + 27,
        "#1f2328",
        "600 18px system-ui, sans-serif",
      );
      say("✕", x + w - 34, y + 27, "#6a7177");
      g.save();
      g.beginPath();
      g.rect(x, y + 40, w, h - 40);
      g.clip();
      const mono = "17px ui-monospace, Menlo, monospace";
      const lines = (
        text,
        top,
        max,
        font = mono,
        lh = 23,
        cols = two ? 37 : 78,
      ) => {
        const all = text
          .split("\n")
          .flatMap((l) => l.match(new RegExp(`.{1,${cols}}`, "g")) || [""]);
        const from = v.typed !== null ? Math.max(0, all.length - max) : 0;
        all
          .slice(from, from + max)
          .forEach((l, i) => say(l, x + 20, top + i * lh, "#1f2328", font));
      };
      if (v.app === "help")
        lines(
          this.help,
          y + 62,
          two ? 36 : 28,
          `${two ? 11.5 : 15}px ui-monospace, Menlo, monospace`,
          two ? 14.2 : 18,
          two ? 57 : 96,
        );
      if (v.app === "disk") lines(this.disk, y + 74, 20);
      if (v.app === "chat") this.talk(v, x, y, w, h, two ? 20 : 26);
      if (v.app === "files") {
        const names = this.listing;
        names.forEach((n, i) =>
          say(
            i < names.length - 1 ? "▤  " + n : n,
            x + 20 + (two ? 0 : (i % 2) * 420),
            y + 78 + (two ? i * 17 : Math.floor(i / 2) * 32),
          ),
        );
      }
      if (v.app === "programs") {
        if (!this.programs.list.length)
          say("Nothing has run", x + 20, y + 76, "#6a7177");
        this.programs.list
          .slice(-15)
          .forEach((p, i) =>
            say(
              (p.status === "running" ? "▶ " : "■ ") +
                p.file +
                "   " +
                p.status,
              x + 20,
              y + 78 + i * 31,
              p.status === "running" ? "#1b7a4b" : "#6a7177",
            ),
          );
      }
      if (v.app === "editor") {
        const log = this.log(v.file),
          max = log.length ? 15 : 21;
        lines(
          (v.typed ?? this.files[v.file] ?? "") + (v.typed !== null ? "▌" : ""),
          y + 68,
          max,
        );
        if (log.length) {
          g.fillStyle = "#1d2226";
          g.fillRect(x, y + h - 136, w, 136);
          log.forEach((l, i) =>
            say(
              l.text.slice(0, two ? 38 : 84),
              x + 20,
              y + h - 108 + i * 24,
              l.error ? "#ff9a8a" : "#cfe3da",
              mono,
            ),
          );
        }
      }
      g.restore();
    });
    this.texture.needsUpdate = true;
    return true;
  }
  // The newest lines at the bottom, right to left.
  talk(v, x, y, w, h, size) {
    const g = this.g;
    g.save();
    g.direction = "rtl";
    g.textAlign = "right";
    g.font = `${size}px system-ui, sans-serif`;
    const out = [];
    for (const m of [
      ...this.chat,
      ...(v.typed !== null ? [{ by: v.id, text: v.typed + "▌" }] : []),
    ]) {
      const c = m.by === "viewer" ? "#a33a2a" : "#1f2328";
      let line = m.by === "viewer" ? "— " : `${word(m.by)}: `;
      for (const t of m.text.split(/\s+/)) {
        if (g.measureText(line + t).width > w - 40) {
          out.push([line, c]);
          line = "";
        }
        line += t + " ";
      }
      out.push([line, c]);
    }
    if (!out.length) out.push([CHAT, "#6a7177"]);
    const lh = size * 1.5,
      max = Math.floor((h - 60) / lh);
    out.slice(-max).forEach(([t, c], i) => {
      g.fillStyle = c;
      g.fillText(t, x + w - 20, y + 76 + i * lh);
    });
    g.restore();
  }
}
