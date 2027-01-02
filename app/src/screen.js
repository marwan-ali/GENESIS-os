// What a computer shows. One drawing serves the glass on the desk and the
// full view of whoever watches. Icons and all are drawn here.
import { DATA, RIVAL } from "./network.js";
import { word, clock } from "./words.js";
const W = 1024,
  H = 640,
  AR = "'Noto Sans Arabic', sans-serif",
  MONO = "'DejaVu Sans Mono', 'Roboto Mono', monospace";
const APPS = {
  files: ["الملفات", "#4f8ef7"],
  editor: ["المحرّر", "#f2f2ee"],
  terminal: ["الطرفية", "#22282b"],
  train: ["التدريب", "#e9a23b"],
  chat: ["المحادثة", "#35b36a"],
  web: ["المتصفّح", "#5bb8d6"],
  mail: ["البريد", "#8a62d6"],
  game: ["إكس أو", "#e0574f"],
};
const PLACE = {
  files: [60, 70, 400, 360],
  editor: [150, 52, 640, 470],
  terminal: [330, 250, 600, 290],
  train: [420, 70, 540, 340],
  chat: [560, 110, 400, 420],
  web: [120, 60, 700, 440],
  mail: [90, 60, 620, 430],
  game: [300, 90, 420, 430],
};
const LIGHT = [
  "#274f5a,#6fa08c,#e5d3a1",
  "#3a2f5b,#8b6fa8,#efb9a0",
  "#1f3d63,#4f86b8,#cfe3ea",
  "#4a2b2b,#b0664a,#f0cf9a",
  "#22463a,#5f9a6f,#dfe6b0",
  "#3b3b46,#8a8f9c,#e8e4da",
];
export class Screen {
  constructor(n, thing, network) {
    Object.assign(this, { n, thing, network });
    this.open = [];
    this.user = null;
    this.file = null;
    this.typed = 0;
    this.dirty = true;
    this.cx = thing.canvas.getContext("2d");
  }
  get front() {
    return this.open.at(-1);
  }
  show(app, more = {}) {
    Object.assign(this, more);
    this.open = [...this.open.filter((a) => a !== app), app].slice(-3);
    this.dirty = true;
  }
  // Written letter by letter, as fast as hands go.
  type(file, text) {
    this.show("editor", { file, text, typed: 0 });
  }
  get writing() {
    return this.front === "editor" && this.typed < (this.text?.length || 0);
  }
  update(dt, seen) {
    if (this.writing) {
      this.typed = Math.min(
        this.text.length,
        this.typed + dt * Math.max(30, this.text.length / 9),
      );
      this.dirty = true;
    }
    this.wait = (this.wait || 0) - dt;
    if (!this.dirty || this.wait > 0) return false;
    this.wait = seen ? 0.12 : 0.7;
    this.dirty = false;
    this.draw();
    this.thing.map.needsUpdate = true;
    return true;
  }
  text_(s, x, y, size, color = "#1d2224", o = {}) {
    const c = this.cx;
    c.font = `${o.bold ? "700 " : "500 "}${size}px ${o.mono ? MONO : AR}`;
    c.fillStyle = color;
    c.textAlign = o.align || (o.mono ? "left" : "right");
    c.direction = o.mono ? "ltr" : "rtl";
    c.fillText(s, x, y, o.max);
  }
  // Breaks a paragraph, returns the height it took.
  para(s, x, y, w, size, color, o = {}) {
    const c = this.cx,
      lines = [];
    c.font = `500 ${size}px ${o.mono ? MONO : AR}`;
    for (const p of String(s).split("\n")) {
      let l = "";
      for (const t of p.split(" ")) {
        if (l && c.measureText(l + " " + t).width > w) {
          lines.push(l);
          l = t;
        } else l = l ? l + " " + t : t;
      }
      lines.push(l);
    }
    const step = size * 1.55;
    for (const [i, l] of lines.slice(0, o.most || 99).entries())
      this.text_(l, o.mono ? x : x + w, y + i * step, size, color, o);
    return Math.min(lines.length, o.most || 99) * step;
  }
  box(x, y, w, h, r, fill) {
    const c = this.cx;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fillStyle = fill;
    c.fill();
  }
  draw() {
    const c = this.cx,
      g = c.createLinearGradient(0, 0, W, H),
      tones = LIGHT[this.n - 1].split(",");
    tones.forEach((t, i) => g.addColorStop(i / 2, t));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    for (const a of this.open) this.window(a);
    // the bar on top
    c.fillStyle = "#ffffffc4";
    c.fillRect(0, 0, W, 30);
    c.strokeStyle = "#22302c";
    c.lineWidth = 2.5;
    c.beginPath();
    c.ellipse(W - 22, 15, 11, 7.5, 0, 0, 7);
    c.stroke();
    this.box(W - 24.5, 12.5, 5, 5, 3, "#22302c");
    this.text_(
      this.front ? APPS[this.front][0] : "المكتب",
      W - 44,
      21,
      16,
      "#1a2220",
      { bold: true },
    );
    "ملف تحرير عرض نافذة"
      .split(" ")
      .forEach((t, i) => this.text_(t, W - 140 - i * 62, 21, 15, "#26302d"));
    this.text_(clock(this.network.place), 14, 21, 15, "#1a2220", {
      align: "left",
      bold: true,
    });
    this.text_(this.user ? word(this.user) : "مقفل", 86, 21, 14, "#3a4643", {
      align: "left",
    });
    // the dock
    const ids = Object.keys(APPS),
      w = ids.length * 58 + 14,
      x0 = (W - w) / 2;
    this.box(x0, H - 74, w, 64, 20, "#ffffff70");
    ids.forEach((id, i) => this.icon(id, x0 + 11 + i * 58, H - 66, 48));
  }
  icon(id, x, y, s) {
    const c = this.cx,
      [, color] = APPS[id];
    this.box(x, y, s, s, 12, color);
    c.save();
    c.translate(x + s / 2, y + s / 2);
    c.strokeStyle = c.fillStyle = id === "editor" ? "#4b5a66" : "#fff";
    c.lineWidth = 3;
    c.lineCap = c.lineJoin = "round";
    const line = (...p) => {
      c.beginPath();
      p.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b)));
      c.stroke();
    };
    if (id === "files")
      line(
        [-13, -8],
        [-4, -8],
        [0, -4],
        [13, -4],
        [13, 10],
        [-13, 10],
        [-13, -8],
      );
    if (id === "editor")
      [-9, -3, 3, 9].forEach((v, i) => line([-11, v], [i % 2 ? 4 : 11, v]));
    if (id === "terminal")
      (line([-11, -7], [-4, 0], [-11, 7]), line([1, 8], [11, 8]));
    if (id === "train") line([-12, -10], [-6, 2], [0, 5], [12, 8]);
    if (id === "chat") {
      c.beginPath();
      c.ellipse(0, -2, 13, 10, 0, 0, 7);
      c.fill();
      c.beginPath();
      c.moveTo(-8, 4);
      c.lineTo(-10, 13);
      c.lineTo(0, 7);
      c.fill();
    }
    if (id === "web") {
      for (const r of [13, 5]) {
        c.beginPath();
        c.ellipse(0, 0, r, 13, 0, 0, 7);
        c.stroke();
      }
      line([-13, 0], [13, 0]);
    }
    if (id === "mail")
      (line([-13, -9], [13, -9], [13, 9], [-13, 9], [-13, -9]),
        line([-13, -9], [0, 2], [13, -9]));
    if (id === "game") {
      line([-12, -6], [-2, 6]);
      line([-2, -6], [-12, 6]);
      c.beginPath();
      c.arc(7, 0, 6, 0, 7);
      c.stroke();
    }
    c.restore();
    if (this.open.includes(id))
      this.box(x + s / 2 - 2, y + s + 1, 4, 4, 2, "#1d2224");
  }
  window(id) {
    const c = this.cx,
      [x, y, w, h] = PLACE[id],
      dark = id === "editor" || id === "terminal";
    c.save();
    c.shadowColor = "#0009";
    c.shadowBlur = 34;
    c.shadowOffsetY = 12;
    this.box(x, y, w, h, 12, dark ? "#1b2124" : "#f7f7f4");
    c.restore();
    c.save();
    c.beginPath();
    c.roundRect(x, y, w, h, 12);
    c.clip();
    c.fillStyle = dark ? "#293136" : "#e6e7e2";
    c.fillRect(x, y, w, 34);
    ["#ec6a5e", "#f4bf4f", "#61c554"].forEach((k, i) =>
      this.box(x + 14 + i * 20, y + 11, 12, 12, 6, k),
    );
    const title = {
      editor: this.file,
      terminal: this.run?.file,
      train: this.run?.file,
    }[id];
    this.text_(
      title || APPS[id][0],
      x + w / 2,
      y + 23,
      15,
      dark ? "#b9c6c9" : "#4a5452",
      { align: "center" },
    );
    this["_" + id](x, y + 34, w, h - 34);
    c.restore();
  }
  _files(x, y, w, h) {
    const N = this.network,
      rows = [
        ...[...N.models].map(([n, m]) => [
          n,
          `${m.params.toLocaleString("en")} معامل`,
          "#e9a23b",
        ]),
        ...[...N.files].map(([n, f]) => [
          n,
          word(f.by),
          /\.js$/.test(n) ? "#4f8ef7" : "#98a4a0",
        ]),
        ...Object.entries(DATA).map(([n, t]) => [n + ".txt", t, "#35b36a"]),
      ];
    rows.slice(0, Math.floor(h / 29)).forEach(([n, t, k], i) => {
      const v = y + 24 + i * 29;
      this.box(x + 16, v - 12, 12, 15, 3, k);
      this.text_(n, x + 38, v, 16, "#1d2224", { align: "left", max: 200 });
      this.text_(t, x + w - 16, v, 14, "#6a7673", { max: 150 });
    });
  }
  _editor(x, y, w, h) {
    const c = this.cx,
      all = (this.text || "").slice(0, this.typed).split("\n"),
      step = 20,
      room = Math.floor((h - 16) / step),
      from = Math.max(0, all.length - room),
      code = /\.js$/.test(this.file || "");
    all.slice(from).forEach((l, i) => {
      const v = y + 22 + i * step;
      if (!code)
        return this.text_(l, x + w - 18, v, 16, "#dfe6e2", { max: w - 30 });
      this.text_(String(from + i + 1), x + 34, v, 13, "#56646a", {
        mono: true,
        align: "right",
      });
      let at = x + 46;
      // enough colour to tell words from commands
      for (const t of l.match(
        /\/\/.*|"[^"]*"?|'[^']*'?|`[^`]*`?|[\w$]+|\s+|./g,
      ) || []) {
        const k = /^\/\//.test(t)
          ? "#7f9b8c"
          : /^["'`]/.test(t)
            ? "#e9c46a"
            : /^(const|let|for|of|await|async|if|else|return|function|new|while)$/.test(
                  t,
                )
              ? "#8ab4f8"
              : /^\d/.test(t)
                ? "#f0a57a"
                : /^(lab|office|net|data|console)$/.test(t)
                  ? "#8fd0a8"
                  : "#d6e0dc";
        this.text_(t, at, v, 15, k, { mono: true });
        at += c.measureText(t).width;
        if (at > x + w) break;
      }
      if (this.writing && from + i === all.length - 1)
        this.box(at + 1, v - 14, 8, 17, 1, "#cfe3da");
    });
  }
  _terminal(x, y, w, h) {
    const r = this.run;
    if (!r) return;
    const say = {
      running: "يعمل",
      finished: "انتهى",
      crashed: "تعطّل",
      stopped: "أُوقف",
      frozen: "تجمّد",
      "cut off": "انقطع",
    };
    this.text_(
      `${r.file}  ·  ${say[r.status] || r.status}`,
      x + w - 16,
      y + 24,
      15,
      r.status === "crashed" ? "#f08a7a" : "#8fd0a8",
    );
    const out = r.log
      .flatMap((l) => l.text.match(/.{1,62}/g)?.map((t) => [t, l.error]) || [])
      .slice(-Math.floor((h - 44) / 21));
    out.forEach(([t, e], i) =>
      this.text_(t, x + 16, y + 52 + i * 21, 15, e ? "#f08a7a" : "#dfe6e2", {
        mono: true,
      }),
    );
  }
  _train(x, y, w, h) {
    const r = this.run,
      t = r?.training;
    if (!t)
      return this.text_("لا يوجد تدريب", x + w / 2, y + 60, 18, "#6a7673", {
        align: "center",
      });
    const c = this.cx,
      px = x + 46,
      py = y + 74,
      pw = w - 66,
      ph = h - 150,
      all = r.curve.flat(),
      lo = Math.min(...all) - 0.05,
      hi = Math.max(...all) + 0.05;
    this.text_(
      `${t.params.toLocaleString("en")} معامل`,
      x + w - 18,
      y + 30,
      20,
      "#1d2224",
      { bold: true },
    );
    this.text_(
      r.status === "running"
        ? `بقي ${Math.floor(t.left / 60)}:${String(t.left % 60).padStart(2, "0")}`
        : "انتهى",
      x + 20,
      y + 30,
      17,
      "#b9772a",
      { align: "left" },
    );
    this.text_(`ما رآه ${t.train}`, x + w - 18, y + 56, 15, "#3b7dd8");
    this.text_(`ما لم يره ${t.check}`, x + w - 150, y + 56, 15, "#d0603c");
    const rival = RIVAL.score[t.data];
    if (t.score)
      this.text_(
        `الدرجة ${t.score}${rival ? ` / كليد ${rival}` : ""}`,
        x + 20,
        y + 56,
        15,
        rival && t.score > rival ? "#1f8f4e" : "#6a7673",
        { align: "left", bold: true },
      );
    c.fillStyle = "#fff";
    c.fillRect(px, py, pw, ph);
    c.lineWidth = 2.5;
    [0, 1].forEach((k) => {
      c.strokeStyle = k ? "#d0603c" : "#3b7dd8";
      c.beginPath();
      r.curve.forEach((v, i) =>
        c.lineTo(
          px + (pw * i) / Math.max(1, r.curve.length - 1),
          py + ph * (1 - (v[k] - lo) / (hi - lo)),
        ),
      );
      c.stroke();
    });
    this.text_(hi.toFixed(1), px - 6, py + 10, 12, "#6a7673", {
      align: "right",
    });
    this.text_(lo.toFixed(1), px - 6, py + ph, 12, "#6a7673", {
      align: "right",
    });
    this.text_("يكتب الآن:", x + w - 18, y + h - 44, 14, "#6a7673");
    this.text_(
      t.sample.join("  ·  ").slice(0, 90),
      x + w - 18,
      y + h - 18,
      18,
      "#1d2224",
      { max: w - 36 },
    );
  }
  _chat(x, y, w, h) {
    const c = this.cx;
    let v = y + h - 14;
    for (const m of this.network.chat.slice(-9).reverse()) {
      c.font = `500 16px ${AR}`;
      const mine = m.by === this.user,
        wide = Math.min(w - 90, Math.max(c.measureText(m.text).width, 40)),
        rows = Math.ceil(c.measureText(m.text).width / (w - 96)) || 1,
        bh = rows * 25 + 12;
      v -= bh;
      if (v < y + 20) break;
      const bx = mine ? x + w - wide - 40 : x + 16;
      this.box(bx, v, wide + 24, bh, 14, mine ? "#35b36a" : "#e1e5e1");
      this.para(m.text, bx + 12, v + 24, wide, 16, mine ? "#fff" : "#1d2224", {
        most: rows + 1,
      });
      if (!mine)
        this.text_(word(m.by), bx + 6, (v -= 6), 13, "#6a7673", {
          align: "left",
        });
      v -= mine ? 8 : 20;
    }
  }
  _web(x, y, w) {
    this.box(x + 90, y + 10, w - 180, 26, 13, "#e6e9e6");
    this.text_("ejontec.example", x + w / 2, y + 28, 14, "#6a7673", {
      align: "center",
    });
    this.text_(RIVAL.firm, x + w - 30, y + 84, 22, "#c0502c", { bold: true });
    this.text_(`نقدّم «${RIVAL.name}»`, x + w - 30, y + 140, 44, "#1d2224", {
      bold: true,
    });
    this.para(
      `أكبر نموذج صنعناه: ${RIVAL.params.toLocaleString("en")} معامل. كتب أسماءً لم يحملها أحد، وأبياتاً لم يقلها شاعر. المستقبل لنا.`,
      x + 30,
      y + 190,
      w - 60,
      21,
      "#3a4643",
    );
    Object.entries(RIVAL.score).forEach(([k, v], i) => {
      this.box(x + 30 + i * 215, y + 280, 200, 90, 14, "#f0e4dc");
      this.text_(String(v), x + 130 + i * 215, y + 325, 34, "#c0502c", {
        align: "center",
        bold: true,
      });
      this.text_(DATA[k], x + 130 + i * 215, y + 355, 16, "#6a5a52", {
        align: "center",
      });
    });
  }
  _mail(x, y, w, h) {
    let v = y + 30;
    for (const m of this.network.mail.slice(-4).reverse()) {
      this.text_(m.from, x + w - 20, v, 16, "#8a62d6", { bold: true });
      this.text_(m.title, x + w - 20, v + 26, 18, "#1d2224", { bold: true });
      v +=
        52 +
        this.para(m.text, x + 20, v + 52, w - 40, 15, "#4a5452", { most: 5 }) +
        14;
      if (v > y + h - 60) break;
    }
  }
  _game(x, y, w) {
    const g = this.network.game,
      c = this.cx,
      s = 100,
      x0 = x + (w - s * 3) / 2,
      y0 = y + 56;
    if (!g) return;
    this.text_(
      `${word(g.x)} ✕   ضد   ${word(g.o)} ○`,
      x + w / 2,
      y + 34,
      18,
      "#1d2224",
      { align: "center" },
    );
    c.strokeStyle = "#b9c2be";
    c.lineWidth = 4;
    for (const k of [1, 2]) {
      c.strokeRect(x0 + k * s, y0, 0, s * 3);
      c.strokeRect(x0, y0 + k * s, s * 3, 0);
    }
    g.cells.forEach(
      (v, i) =>
        v &&
        this.text_(
          v === "x" ? "✕" : "○",
          x0 + (i % 3) * s + 50,
          y0 + ((i / 3) | 0) * s + 72,
          62,
          v === "x" ? "#e0574f" : "#3b7dd8",
          { align: "center", bold: true },
        ),
    );
    if (g.over)
      this.text_(g.over, x + w / 2, y0 + s * 3 + 34, 20, "#1d2224", {
        align: "center",
        bold: true,
      });
  }
}
