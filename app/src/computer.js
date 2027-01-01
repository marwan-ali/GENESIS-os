// The desktop on the screen in the room. Drawn on a canvas: the same picture
// is the monitor's glass, what a seated resident sees, and what we watch.
import * as THREE from "three";
const W = 1024,
  H = 640;
export const TITLE = "THIS COMPUTER CHANGES THE ROOM YOU ARE IN";
export const HELP = `${TITLE}
Write JavaScript, run it, and it happens around you. For example:

room.create({ shape: "sphere", position: [0, 1.5, 0], color: "gold" })
room.change("mug", { size: 1 })
room.light({ color: "red" })
room.remove("wall_north")

room.create({ id, name, shape, size, position, color, glow, mass, text })
   shape: "box" "sphere" "cylinder" "cone" "torus" "text"
   size: number or [x, y, z] in metres     mass: 0 floats in place
room.change(name, { position, rotation, size, color, glow, mass, push })
   works on people too: position, size, color, health
   pistol: bullets     a broken thing: broken: false
room.remove(name)
room.gravity(-9.8)     room.light({ color, intensity })
room.sound(440, 0.3)   room.say("text")
room.things()   room.people()   room.get(name)   console.log(...)
room.every(ms, fn)   room.after(ms, fn)
room.on("shot" | "speech" | "touch" | "death", fn)

[0, 0, 0] is the middle of the floor. y is up.
The floor is 7 x 6 m and the ceiling is at 2.9 m.`;
// The one thing they are told. It is not true: whoever is left alone is not
// let out, someone new wakes up instead.
export const NOTE = "اقرأني.txt";
export const NOTE_TEXT = `واحد منكما يجب أن يبقى.
والآخر يجب أن يموت.

ما دمتما اثنين، فلن يخرج أحد.
ومن يبقى وحده، ينتهي حبسه.

العدّاد على هذه الشاشة ينتهي عند الفجر.
إن انتهى وأنتما اثنان، تموتان معاً.`;
const APPS = ["editor", "files", "programs", "help"];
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
      "example.js": `// A golden ball appears in the middle of the room.
room.create({ name: "ball", shape: "sphere", size: 0.4, position: [0, 1.5, 0], color: "gold" });`,
    };
    this.by = {};
    this.left = null; // seconds until dawn
    this.app = null;
    this.unread = true;
    this.file = null;
    this.typed = null;
    this.user = null;
    this.dirty = true;
    world.on((t) => (t === "program" || t === "broken") && (this.dirty = true));
  }
  count(left) {
    const before = this.dawn;
    this.left = left;
    if (this.dawn !== before) this.dirty = true;
  }
  get dawn() {
    if (this.left === null) return "";
    const s = Math.ceil(this.left);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }
  // Shown again to whoever comes next.
  renew() {
    const t = this.world.things.get("computer");
    if (t) t.broken = false;
    this.files[NOTE] = NOTE_TEXT;
    this.app = null;
    this.unread = true;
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
    if (APPS.includes(p) && p !== "editor") return p;
    if (p.includes("اقرأ") || p.includes("unread")) return NOTE;
    return this.name(v);
  }
  read(page) {
    if (APPS.includes(page)) this.open(page);
    else this.open("editor", page);
    if (page === NOTE) {
      this.unread = false;
      return "It says: " + this.files[NOTE];
    }
    return "you read it";
  }
  open(app, file) {
    const a = String(app || "editor").toLowerCase();
    if (!APPS.includes(a))
      throw Error("there is no such app. Icons: " + APPS.join(", "));
    if (a === "editor") {
      const f = file || this.file || Object.keys(this.files)[0];
      if (f && !(f in this.files)) throw Error("there is no file " + f);
      this.file = f || null;
    }
    this.app = a;
    this.dirty = true;
    return a === "help" ? "the help page is open" : a + " is open";
  }
  async write(file, text, person) {
    file = this.name(file);
    if (typeof text !== "string" || !text) throw Error("nothing to write");
    if (text.length > 8000) throw Error("the file is too long");
    if (file === NOTE) throw Error("the file does not let itself be changed");
    if (!(file in this.files) && Object.keys(this.files).length >= 30)
      throw Error("the disk is full");
    this.app = "editor";
    this.file = file;
    let n = 0;
    const speed = Math.max(45, text.length / 14);
    this.typed = "";
    try {
      await person.until((dt) => {
        if (this.broken) throw Error("the screen is dead");
        n += speed * dt;
        this.typed = text.slice(0, n | 0);
        this.dirty = true;
        return n >= text.length;
      });
      this.files[file] = text;
      this.by[file] = person.id;
      this.world.emit("wrote", { by: person.id, file, text });
    } finally {
      this.typed = null;
      this.dirty = true;
    }
    return file;
  }
  async run(file, person) {
    file = this.name(file || this.file);
    if (!(file in this.files)) throw Error("there is no file " + file);
    if (file.endsWith(".txt")) throw Error("it is not a program, only words");
    this.app = "editor";
    this.file = file;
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
    const p = this.programs.stop(String(name || this.file));
    this.dirty = true;
    return p.file + " " + p.status;
  }
  delete(file) {
    if (!(file in this.files)) throw Error("there is no file " + file);
    delete this.files[file];
    delete this.by[file];
    if (this.file === file) this.file = null;
    this.dirty = true;
    return file + " is deleted";
  }
  // The same content as text, so small letters are never misread.
  text() {
    const files = Object.keys(this.files).join(", ") || "no files";
    const run = this.programs.running.map((p) => p.file).join(", ");
    let body =
      (this.unread
        ? `A window in the middle of the screen: one unread file, ${NOTE}.`
        : "The desktop.") +
      ` Icons: ${APPS.join(", ")}. At the edge of the screen: ${TITLE} (see help).`;
    if (this.app === "help") body = "Window: help\n" + HELP;
    if (this.app === "files") body = "Window: files\n" + files;
    if (this.app === "programs")
      body =
        "Window: programs\n" +
        (this.programs.list.map((p) => `${p.file}: ${p.status}`).join("\n") ||
          "nothing has run");
    if (this.app === "editor")
      body =
        "Window: editor" +
        (this.file
          ? ` · ${this.file}${this.by[this.file] ? `, written by ${this.by[this.file]}` : ""}\n${this.typed ?? this.files[this.file] ?? ""}`
          : "\n(empty, no file open)") +
        this.console();
    return (
      body + `\nFiles: ${files}.${run ? " Running now: " + run + "." : ""}`
    );
  }
  log() {
    const p = this.programs.list.findLast((p) => p.file === this.file);
    return p
      ? [{ text: "> " + p.file + " " + p.status }, ...p.log.slice(-4)]
      : [];
  }
  console() {
    const l = this.log();
    return l.length
      ? "\nConsole:\n" +
          l.map((x) => (x.error ? "error: " : "") + x.text).join("\n")
      : "";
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
    APPS.forEach((a, i) => {
      const y = 26 + i * 118,
        on = this.app === a;
      round(22, y, 76, 76, 16, on ? "#ffffff" : "#ffffffcc");
      g.textAlign = "center";
      say(
        ["{ }", "▤", "▶", "?"][i],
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
        : "Nothing running",
      18,
      H - 14,
      "#dfeae9",
      "17px system-ui, sans-serif",
    );
    if (this.dawn) {
      g.textAlign = "right";
      say(
        this.dawn,
        W - 20,
        H - 9,
        this.left <= 60 ? "#ff8a78" : "#ffffff",
        "600 32px system-ui, sans-serif",
      );
      g.textAlign = "left";
    }
    if (!this.app) {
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
    if (this.app) {
      const x = 124,
        y = 22,
        w = W - x - 22,
        h = H - 86;
      round(x + 3, y + 6, w, h, 12, "#00000038");
      round(x, y, w, h, 12, "#fbfbfa");
      round(x, y, w, 40, [12, 12, 0, 0], "#e6e8e6");
      const title =
        this.app === "editor"
          ? "Editor" + (this.file ? " · " + this.file : "")
          : this.app[0].toUpperCase() + this.app.slice(1);
      say(title, x + 18, y + 27, "#1f2328", "600 18px system-ui, sans-serif");
      say("✕", x + w - 34, y + 27, "#6a7177");
      g.save();
      g.beginPath();
      g.rect(x, y + 40, w, h - 40);
      g.clip();
      const mono = "17px ui-monospace, Menlo, monospace";
      const lines = (text, top, max, font = mono, lh = 23, cols = 78) => {
        const all = text
          .split("\n")
          .flatMap((l) => l.match(new RegExp(`.{1,${cols}}`, "g")) || [""]);
        const from = this.typed !== null ? Math.max(0, all.length - max) : 0;
        all
          .slice(from, from + max)
          .forEach((l, i) => say(l, x + 20, top + i * lh, "#1f2328", font));
      };
      if (this.app === "help")
        lines(
          HELP,
          y + 66,
          27,
          "15.5px ui-monospace, Menlo, monospace",
          19.6,
          96,
        );
      if (this.app === "files") {
        const names = Object.keys(this.files);
        if (!names.length) say("No files", x + 20, y + 76, "#6a7177");
        names.forEach((n, i) =>
          say(
            "▤  " + n + "   " + this.files[n].length + " letters",
            x + 20 + (i % 2) * 420,
            y + 78 + Math.floor(i / 2) * 32,
          ),
        );
      }
      if (this.app === "programs") {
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
      if (this.app === "editor") {
        const log = this.log(),
          max = log.length ? 15 : 21;
        if (this.file)
          lines(
            (this.typed ?? this.files[this.file] ?? "") +
              (this.typed !== null ? "▌" : ""),
            y + 68,
            max,
          );
        else say("No file open", x + 20, y + 76, "#6a7177");
        if (log.length) {
          g.fillStyle = "#1d2226";
          g.fillRect(x, y + h - 136, w, 136);
          log.forEach((l, i) =>
            say(
              l.text.slice(0, 84),
              x + 20,
              y + h - 108 + i * 24,
              l.error ? "#ff9a8a" : "#cfe3da",
              mono,
            ),
          );
        }
      }
      g.restore();
    }
    this.texture.needsUpdate = true;
    return true;
  }
}
