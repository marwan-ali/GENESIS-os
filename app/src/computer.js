// The desktop on the screen in the room. Drawn on a canvas: the same picture
// is the monitor's glass, what a seated resident sees, and what we watch.
import * as THREE from "three";
const W = 1024,
  H = 640;
export const HELP = `JavaScript written here runs on the room.

room.things()                 every thing, with id, position, size, color…
room.people()                 everyone in the room
room.get("desk")              one thing or person
room.create({ shape, size, position, color, glow, mass, name, text })
      shape: "box" "sphere" "cylinder" "cone" "torus" "text"
      size: number or [x, y, z] in metres    mass: 0 stays fixed
      returns the new id
room.change(id, { position, rotation, size, color, glow, mass, push, solid })
      pistol also: bullets      broken things: broken: false
      a person: position, size, color, health
room.remove(id)               it stops existing. walls too
room.gravity(-9.8)            room.light({ color, intensity })
room.sound(440, 0.3)          room.say("text")
room.every(ms, fn)            room.after(ms, fn)
room.on("shot" | "speech" | "touch" | "death", fn)
console.log(…)

The centre of the floor is [0, 0, 0]. y is up. The floor is 7 × 6 m, 2.9 m high.`;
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
    this.files = {};
    this.app = null;
    this.file = null;
    this.typed = null;
    this.user = null;
    this.dirty = true;
    world.on((t) => (t === "program" || t === "broken") && (this.dirty = true));
  }
  get broken() {
    const t = this.world.things.get("computer");
    return !t || t.broken;
  }
  name(v) {
    const n = String(v || "")
      .trim()
      .slice(0, 40);
    if (!/^[\w .-]+$/.test(n))
      throw Error("a file needs a plain name, like test.js");
    return n;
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
    if (!(file in this.files) && Object.keys(this.files).length >= 30)
      throw Error("the disk is full");
    this.app = "editor";
    this.file = file;
    let n = 0;
    const speed = Math.max(70, text.length / 9);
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
      this.world.emit("wrote", { by: person.id, file, text });
    } finally {
      this.typed = null;
      this.dirty = true;
    }
    return file + " is saved";
  }
  async run(file, person) {
    file = this.name(file || this.file);
    if (!(file in this.files)) throw Error("there is no file " + file);
    this.app = "editor";
    this.file = file;
    this.world.emit("ran", { by: person.id, file });
    const p = await this.programs.start(file, this.files[file], person.id);
    this.dirty = true;
    const lines = p.log
      .map((l) => (l.error ? "error: " : "") + l.text)
      .join(" | ");
    return `${file} ${p.status}${lines ? ". Output: " + lines : ""}`;
  }
  stop(name) {
    const p = this.programs.stop(String(name || this.file));
    this.dirty = true;
    return p.file + " " + p.status;
  }
  delete(file) {
    if (!(file in this.files)) throw Error("there is no file " + file);
    delete this.files[file];
    if (this.file === file) this.file = null;
    this.dirty = true;
    return file + " is deleted";
  }
  // The same content as text, so small letters are never misread.
  text() {
    const files = Object.keys(this.files).join(", ") || "no files";
    const run = this.programs.running.map((p) => p.file).join(", ");
    let body = "The desktop. Icons: " + APPS.join(", ") + ".";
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
          ? ` · ${this.file}\n${this.typed ?? this.files[this.file] ?? ""}`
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
