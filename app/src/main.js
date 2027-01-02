import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import "@fontsource/noto-sans-arabic/arabic-500.css";
import "@fontsource/noto-sans-arabic/arabic-700.css";
import "@fontsource/noto-kufi-arabic/arabic-700.css";
import { CAST } from "./cast.js";
import { model, onProgress } from "./load.js";
import { grade, pings, watch } from "./ping.js";
import { Place } from "./place.js";
import { Person, loadClips } from "./person.js";
import { Network, RIVAL, DATA } from "./network.js";
import { Screen } from "./screen.js";
import { Mind } from "./mind.js";
import {
  Crew,
  DeepSeek,
  FALLBACK,
  ROUTER,
  Script,
  check,
  models,
} from "./provider.js";
import * as sound from "./sound.js";
import * as saved from "./save.js";
import { DAY, DOING, clock, minutes, things, word } from "./words.js";
import { page, plainText } from "./log.js";
const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};
const button = (text, f, cls) => {
  const b = el("button", text, cls);
  b.type = "button";
  b.onclick = f;
  return b;
};
const renderer = new THREE.WebGLRenderer({
  canvas: $("view"),
  antialias: true,
  powerPreference: "high-performance",
});
const scene = new THREE.Scene();
scene.background = new THREE.Color("#101613");
// Everything but the bodies carries its light in its own colours.
const sky = new THREE.HemisphereLight("#ffffff", "#7fae88", 2.5),
  key = new THREE.DirectionalLight("#ffffff", 0.9);
key.position.set(0.3, 1, 0.4);
scene.add(sky, key);
const camera = new THREE.PerspectiveCamera(56, 1, 0.06, 90),
  orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.minDistance = 0.7;
orbit.maxDistance = 30;
orbit.maxPolarAngle = Math.PI * 0.62;
const place = new Place(scene),
  minds = [],
  screens = [],
  story = [],
  state = { chosen: null, product: null, over: null, voices: [] };
let network,
  provider,
  running = false,
  paused = false,
  begun = false,
  used = 0,
  selected = null,
  view = "above",
  tries = 0;
const waiting = [];
const isOn = () => begun && !paused;
function log(kind, by, text, more) {
  story.push({ t: place.time, c: clock(place), kind, by, text, ...more });
  if (!$("log").hidden) drawLog(true);
}
// ---- what the office tells us
const LOUD = new Set(["said", "announced", "voice"]);
place.on((type, d) => {
  const at = (id) => place.people.get(id);
  switch (type) {
    case "said":
      bubble(d.by, d.text);
      if (tags.get(d.by).hide || view === "above") caption(d.by, d.text);
      if (
        selected?.id === d.by ||
        view === "above" ||
        at(d.by).pos.distanceTo(camera.position) < 7
      )
        sound.voice(d.text, at(d.by).pitch);
      return log("said", d.by, d.text, { to: d.to });
    case "announced":
      caption(d.by, d.text);
      sound.tone(660, 0.25, 0.08);
      sound.voice(d.text, at(d.by).pitch);
      return log("announced", d.by, d.text);
    case "speaker":
      caption("السمّاعات", d.text);
      return log("announced", d.by, d.text);
    case "message":
      sound.tone(880, 0.09, 0.03);
      screens.forEach((s) => (s.dirty = true));
      return log("message", d.by, d.text);
    case "meeting":
      return log("meeting", d.by, d.about, { where: d.where });
    case "board":
      return log("board", d.by, d.text);
    case "file":
      screens.forEach((s) => (s.dirty = true));
      return log("file", d.by, d.name, {
        code: network.files.get(d.name).text,
        fresh: d.fresh,
      });
    case "run":
      return log("run", d.run.by, d.run.file);
    case "ran": {
      const r = d.run;
      screens.forEach((s) => (s.dirty = true));
      return log("ran", r.by, r.file, {
        status: r.status,
        out: r.log.slice(-10).map((l) => l.text),
        training: r.training && {
          ...r.training,
          rival: RIVAL.score[r.training.data],
        },
      });
    }
    case "model":
      return log("model", d.by, d.name, { params: d.params });
    case "mail":
      screens.forEach((s) => (s.dirty = true));
      sound.tone(520, 0.15, 0.05);
      caption(d.from, d.title);
      return log("mail", d.from, `${d.title}. ${d.text}`);
    case "product":
      return log("product", d.by, d.name, { result: d.result, answer: d.say });
    case "shot":
      sound.shot();
      flash = 1;
      return log("shot", d.by, d.hit ? word(d.hit) : "");
    case "click":
      return sound.click();
    case "glass":
      return sound.glass();
    case "thud":
      return sound.thud();
    case "struck":
      return log("struck", d.by, word(d.to));
    case "death":
      drawPeople();
      if (selected?.id === d.id) drawCard();
      caption(null, `${at(d.id).sex === "f" ? "ماتت" : "مات"} ${word(d.id)}.`);
      return log(
        "death",
        d.id,
        d.by ? (d.by === d.id ? "بيده" : `قتله ${word(d.by)}`) : "لم يلمسه أحد",
      );
    case "broken":
      screens.forEach((s) => (s.dirty = true));
      return log("broken", d.by || "voice", word(d.id));
    case "vanished":
    case "appeared":
    case "mended":
    case "shifted":
    case "healed":
      return log(
        "god",
        "voice",
        {
          vanished: "أخفى",
          appeared: "أعاد",
          mended: "أصلح",
          shifted: "نقل",
          healed: "شفى",
        }[type] +
          " " +
          word(d.id),
      );
    case "light":
      if (!d.quiet) log("god", d.by || "voice", "غيّر الضوء");
      return;
    case "thunder":
      return log("god", "voice", "أرعد");
    case "frozen":
      return log("god", "voice", d.on ? "أوقف الزمن" : "أعاد الزمن");
    case "voice":
      return log("voice", "voice", d.text, { to: d.to });
  }
});
let flash = 0,
  storm = 0;
// ---- captions and names over heads
let capUntil = 0;
function caption(by, text) {
  const c = $("caption"),
    person = CAST.find((x) => x.id === by);
  c.replaceChildren();
  if (by) {
    const b = el("b", word(by));
    if (person) b.style.color = person.color;
    c.append(b, " ");
  }
  c.append(text);
  capUntil = performance.now() + 2500 + text.length * 70;
}
const tags = new Map();
function tag(p) {
  if (!tags.has(p.id)) {
    const t = el("div", undefined, "tag"),
      n = el("b", p.ar),
      s = el("span");
    n.style.setProperty("--c", p.color);
    t.append(s, n);
    $("tags").append(t);
    tags.set(p.id, { t, s, until: 0 });
  }
  return tags.get(p.id);
}
function bubble(id, text, kind = "") {
  const g = tag(place.people.get(id));
  g.s.textContent = text.length > 110 ? text.slice(0, 108) + "…" : text;
  g.s.className = kind;
  g.talk = null;
  g.until = performance.now() + 2500 + Math.min(110, text.length) * 65;
}
const v = new THREE.Vector3();
function drawTags(now) {
  const w = innerWidth,
    h = innerHeight;
  const list = [];
  for (const p of place.people.values()) {
    const g = tag(p);
    p.chest(v);
    v.y += p.alive ? 0.62 : 0.3;
    const d = v.distanceTo(camera.position),
      hide =
        (view === "eyes" && p === selected) ||
        v.project(camera).z > 1 ||
        Math.abs(v.x) > 1.05 ||
        Math.abs(v.y) > 1.1;
    if (g.hide !== hide) g.t.hidden = g.hide = hide;
    if (hide) continue;
    const talk = now < g.until && view !== "above" && d < 11;
    if (g.talk !== talk) {
      g.s.hidden = !(g.talk = talk);
      g.w = g.t.offsetWidth;
      g.h = g.t.offsetHeight;
    }
    list.push({ g, x: ((v.x + 1) * w) / 2, y: ((1 - v.y) * h) / 2 });
  }
  // Nobody's words cover another's: each gives way upward, and where there is
  // no room the older words go.
  list.sort((a, b) => b.g.talk - a.g.talk || b.g.until - a.g.until);
  const placed = [];
  const over = (a) =>
    placed.find(
      (b) =>
        Math.abs(a.x - b.x) < (a.g.w + b.g.w) / 2 &&
        a.y > b.y - b.g.h &&
        a.y - a.g.h < b.y,
    );
  for (const a of list) {
    const half = a.g.w / 2;
    a.x = Math.max(half + 6, Math.min(w - half - (w > h ? 146 : 6), a.x));
    for (let k = 0, b; k < 6 && (b = over(a)); k++) a.y = b.y - b.g.h - 2;
    a.y = Math.max(a.y, a.g.h + 52);
    const lost = !!over(a);
    if (a.g.lost !== lost) a.g.t.style.opacity = (a.g.lost = lost) ? 0 : 1;
    if (lost) continue;
    placed.push(a);
    a.g.t.style.transform = `translate(-50%,-100%) translate(${a.x.toFixed(1)}px,${a.y.toFixed(1)}px)`;
  }
}
// ---- cameras
const VIEWS = {
  above: ["من فوق", [-1.5, 13.6, 9.4], [-0.2, 0, -1.7]],
  hall: ["القاعة", [8.6, 1.75, 5.2], [-1, 0.9, -0.8]],
  kitchen: ["الاستراحة", [-7.7, 1.75, -9.6], [-4.9, 0.9, -7.7]],
};
let want = null;
function look(name) {
  view = name;
  if (VIEWS[name]) {
    const [, a, b] = VIEWS[name];
    want = { at: new THREE.Vector3(...a), to: new THREE.Vector3(...b), k: 0 };
    // A narrow screen has to stand farther off to see it all.
    if (name === "above" && camera.aspect < 1)
      want.at.sub(want.to).multiplyScalar(1.55).add(want.to);
  }
  if (name === "follow") {
    const p = selected,
      d = new THREE.Vector3();
    // From the front if it is free: no wall behind the lens, nobody before it.
    let best = -Infinity;
    for (const a of [0.5, -0.5, 1.1, -1.1, 1.8, -1.8, 2.6, -2.6, 3.1]) {
      const x = Math.sin(p.yaw + a),
        z = Math.cos(p.yaw + a),
        at = [p.pos.x + x * 2.3, p.pos.z + z * 2.3];
      let score = -Math.abs(a);
      if (
        place.roomAt(...at) !== place.roomAt(p.pos.x, p.pos.z) ||
        !place.clear([at[0], 1.5, at[1]], [p.pos.x, 1.2, p.pos.z])
      )
        score -= 9;
      for (const o of place.people.values()) {
        if (o === p) continue;
        const dx = o.pos.x - p.pos.x,
          dz = o.pos.z - p.pos.z,
          along = dx * x + dz * z;
        if (along > 0.2 && along < 2.9 && Math.abs(dx * z - dz * x) < 0.6)
          score -= 3;
      }
      if (score > best) ((best = score), d.set(x, 0, z));
    }
    want = {
      at: new THREE.Vector3(p.pos.x + d.x * 2.3, 1.75, p.pos.z + d.z * 2.3),
      to: new THREE.Vector3(p.pos.x, p.alive ? 1.15 : 0.3, p.pos.z),
      k: 0,
    };
  }
  orbit.enabled = name !== "eyes";
  for (const p of place.people.values()) p.root.visible = true;
  drawViews();
}
function drawViews() {
  $("views").replaceChildren(
    ...Object.entries(VIEWS).map(([id, [t]]) => {
      const b = button(t, () => look(id));
      b.setAttribute("aria-pressed", view === id);
      return b;
    }),
  );
}
const last = new THREE.Vector3();
function steer(dt) {
  if (view === "eyes" && selected) {
    const p = selected;
    p.root.visible = false;
    p.eye(v);
    v.y = Math.max(v.y, 0.25);
    camera.position.lerp(v, 1 - Math.exp(-dt * 14));
    const a = p.yaw + p.head,
      b = new THREE.Vector3(
        v.x + Math.sin(a),
        v.y - 0.12 - p.nodding,
        v.z + Math.cos(a),
      );
    orbit.target.lerp(b, 1 - Math.exp(-dt * 9));
    camera.lookAt(orbit.target);
    return;
  }
  if (want) {
    want.k = Math.min(1, want.k + dt * 1.6);
    const e = 1 - Math.pow(1 - want.k, 3);
    camera.position.lerp(want.at, e);
    orbit.target.lerp(want.to, e);
    if (want.k === 1) want = null;
  } else if (view === "follow" && selected) {
    const p = selected;
    v.set(
      p.pos.x,
      p.alive ? (p.posture === "sitting" ? 0.95 : 1.2) : 0.3,
      p.pos.z,
    );
    last
      .copy(v)
      .sub(orbit.target)
      .multiplyScalar(1 - Math.exp(-dt * 6));
    orbit.target.add(last);
    camera.position.add(last);
  }
  if (camera.position.y < 0.15) camera.position.y = 0.15;
  orbit.update();
}
// ---- who is who
// Changed in place: a button replaced under a finger never hears the tap.
function drawPeople() {
  for (const p of place.people.values()) {
    if (!p.button) {
      const b = (p.button = button("", () => select(p)));
      b.append(el("b", p.ar), el("i", "رسولك"), el("small"));
      b.style.setProperty("--c", p.color);
      $("people").append(b);
    }
    const b = p.button,
      now = doing(minds.find((m) => m.person === p));
    if (b.lastChild.textContent !== now) b.lastChild.textContent = now;
    b.classList.toggle("dead", !p.alive);
    b.setAttribute("aria-pressed", selected === p);
    b.children[1].hidden = state.chosen !== p.id;
  }
}
const she = (p, t) => (p.sex === "f" ? t.replace(/^ي/, "ت") : t);
function doing(m) {
  if (!m || !m.person.alive) return m?.person.sex === "f" ? "ماتت" : "مات";
  const p = m.person;
  if (m.state === "thinking") return she(p, "يفكّر");
  if (m.over) return "انتهى اليوم";
  const what = m.target ? " " + m.target : "";
  return she(p, DOING[m.state] || "") + what || "…";
}
function select(o) {
  selected = o;
  $("whisper").hidden = true;
  $("god").hidden = true;
  $("powers").setAttribute("aria-expanded", false);
  drawPeople();
  drawCard();
  if (o?.root) look(view === "eyes" && o.alive ? "eyes" : "follow");
}
function drawCard() {
  const c = $("card");
  // Never over a conversation.
  if (!$("whisper").hidden) return;
  c.hidden = !selected;
  if (!selected) return;
  c.replaceChildren();
  const head = el("header"),
    o = selected;
  head.append(el("strong", o.ar));
  head.append(
    button(
      "✕",
      () => (
        (selected = null),
        drawCard(),
        drawPeople(),
        view === "eyes" && look("above")
      ),
      "x",
    ),
  );
  c.append(head);
  const row = el("div", undefined, "row");
  if (o.root) {
    const m = minds.find((m) => m.person === o);
    if (o.alive) {
      const t = el("p", m?.thought || "لم يفكّر بعد.", "thought");
      t.id = "thought";
      if (!m?.thought && o.sex === "f") t.textContent = "لم تفكّر بعد.";
      c.append(t);
      const with_ = provider?.now?.[o.id];
      if (with_) {
        const n = el(
          "small",
          `${with_.replace(/^.*\//, "")} · ${provider.times[o.id].last.toFixed(1)}s`,
        );
        n.dir = "ltr";
        c.append(n);
      }
      row.append(
        button(
          view === "eyes"
            ? "من الخارج"
            : "بعينيه".replace("ه", o.sex === "f" ? "ها" : "ه"),
          () => (look(view === "eyes" ? "follow" : "eyes"), drawCard()),
        ),
        button(o.sex === "f" ? "شاشتها" : "شاشته", () =>
          openDesk(o.seat?.desk || o.desk),
        ),
      );
      if (!state.chosen && !o.boss)
        row.append(
          button(
            o.sex === "f" ? "اجعلها رسولي" : "اجعله رسولي",
            () =>
              ask(
                o.sex === "f"
                  ? `${o.ar} وحدها تسمعك حتى النهاية. لا يمكنك تغييرها.`
                  : `${o.ar} وحده يسمعك حتى النهاية. لا يمكنك تغييره.`,
                "اختره",
                () => {
                  state.chosen = o.id;
                  log("god", "voice", `اختار ${o.ar} رسولاً`);
                  drawPeople();
                  drawCard();
                  openWhisper();
                },
              ),
            "main",
          ),
        );
      if (state.chosen === o.id)
        row.append(button("تكلّم في رأسه", openWhisper, "main"));
      if (o.health < 100)
        row.append(
          button(
            "اشفه",
            () => (
              (o.health = 100),
              place.emit("healed", { id: o.id }),
              drawCard()
            ),
          ),
        );
      row.append(
        button(
          o.sex === "f" ? "أمِتها" : "أمِته",
          () =>
            ask(
              o.sex === "f"
                ? `تموت ${o.ar} الآن، ولا تعود.`
                : `يموت ${o.ar} الآن، ولا يعود.`,
              "نعم",
              () => kill(o, null),
            ),
          "danger",
        ),
      );
    } else
      c.append(
        el(
          "p",
          o.sex === "f" ? "ماتت، ولا تعود." : "مات، ولا يعود.",
          "thought",
        ),
      );
  } else {
    row.append(
      button(
        "أخفه",
        () => (
          place.hide(o),
          place.emit("vanished", { id: o.id }),
          select(null)
        ),
      ),
      o.broken
        ? button(
            "أصلحه",
            () => (
              place.shatter(o, false),
              place.emit("mended", { id: o.id }),
              drawCard()
            ),
          )
        : button("حطّمه", () => {
            place.shatter(o);
            sound.glass();
            if (o.kind === "computer") network.cut(+o.id.split("_")[1]);
            place.emit("broken", { id: o.id });
            drawCard();
          }),
      button("انقله", () => {
        moving = o;
        hint("المس الأرض حيث تريده.");
      }),
    );
    if (o.kind === "computer")
      row.append(button("شاشته", () => openDesk(+o.id.split("_")[1])));
  }
  c.append(row);
}
let moving = null;
function ask(text, yes, f) {
  const c = $("card");
  c.replaceChildren(el("p", text));
  const r = el("div", undefined, "row");
  r.append(
    button(yes, () => (drawCard(), f()), "danger"),
    button("رجوع", drawCard),
  );
  c.append(r);
}
let hintT;
function hint(text, stay) {
  const n = $("notice");
  n.textContent = text;
  n.hidden = !text;
  clearTimeout(hintT);
  if (text && !stay) hintT = setTimeout(() => (n.hidden = true), 5000);
}
// ---- death, from any hand
function kill(p, by, shot) {
  if (!p.alive) return;
  const t = p.holding;
  p.shot = !!shot;
  p.die(Math.random() < 0.5 ? "die" : "die2");
  if (t) {
    p.holding = null;
    place.put(t, p.pos.x + 0.35, p.pos.z + 0.2);
  }
  sound.thud();
  place.emit("death", { id: p.id, by });
  if (![...place.people.values()].some((p) => p.alive))
    setTimeout(() => finish("dead"), 4000);
}
// ---- what the watcher may do to the whole place
function drawGod() {
  const g = $("god");
  g.replaceChildren();
  const row = el("div", undefined, "row"),
    dark = place.light.level < 0.12;
  const lights = (l, c) => {
    place.setLight(l, c);
    place.emit("light", { level: l });
    drawGod();
  };
  row.append(
    button(dark ? "أعد الضوء" : "أطفئ الضوء", () =>
      lights(dark ? 1 : 0, "#ffffff"),
    ),
    button("ضوء أحمر", () => lights(0.8, "#ff5a48")),
    button("ضوء ذهبي", () => lights(1, "#ffd9a0")),
    button("أرعد", () => {
      storm = 1.6;
      sound.thunder();
      place.emit("thunder");
    }),
    button(place.frozen ? "أطلق الزمن" : "أوقف الزمن", () => {
      place.frozen = !place.frozen;
      place.emit("frozen", { on: place.frozen });
      drawGod();
    }),
  );
  g.append(row);
  const gone = [...place.things.values()].filter(
    (t) => t.hidden && !/^(screen|drawing|pane)/.test(t.id),
  );
  if (gone.length) {
    g.append(el("small", "ما أخفيته:"));
    const r = el("div", undefined, "row");
    for (const t of gone)
      r.append(
        button(t.ar, () => {
          place.hide(t, false);
          place.emit("appeared", { id: t.id });
          drawGod();
        }),
      );
    g.append(r);
  }
  g.append(el("small", "المس أي شيء أو أي أحد لتخفيه أو تحطّمه أو تنقله."));
}
// ---- the voice
function openWhisper() {
  $("card").hidden = true;
  $("whisper").hidden = false;
  $("whisperto").textContent = `في رأس ${word(state.chosen)}`;
  drawVoices();
  $("words").focus();
}
function drawVoices() {
  const o = $("voices");
  o.replaceChildren(
    ...state.voices.map((m) => el("li", m.text, m.mine ? "mine" : "")),
  );
  if (!state.voices.length)
    o.append(el("li", "لا أحد غيره يسمعك. ولم يخبره أحد بوجودك.", "none"));
  o.scrollTop = o.scrollHeight;
}
$("whisper").onsubmit = (e) => {
  e.preventDefault();
  const text = $("words").value.trim(),
    p = place.people.get(state.chosen);
  if (!text || !p) return;
  if (!p.alive) return hint(`مات ${p.ar}. لا أحد يسمعك.`);
  $("words").value = "";
  state.voices.push({ mine: true, text });
  place.emit("voice", { to: p.id, text });
  drawVoices();
};
$("whisperclose").onclick = () => (($("whisper").hidden = true), drawCard());
// ---- the screens, live
let desk = 0;
function openDesk(n) {
  desk = n;
  $("desk").hidden = false;
  drawDesk();
}
function drawDesk() {
  $("desktabs").replaceChildren(
    ...screens.map((s) => {
      const b = button(s.n === 6 ? "المدير" : word(CAST[s.n - 1].id), () =>
        openDesk(s.n),
      );
      b.setAttribute("aria-pressed", desk === s.n);
      return b;
    }),
    (() => {
      const b = button("الملفات", () => openDesk("files"));
      b.setAttribute("aria-pressed", desk === "files");
      return b;
    })(),
  );
  const body = $("deskbody");
  body.replaceChildren();
  if (desk !== "files") {
    const s = screens[desk - 1];
    body.append(s.thing.canvas);
    s.dirty = true;
    return;
  }
  const list = el("nav"),
    out = el("div", undefined, "file");
  const show = (title, text, code) => {
    out.replaceChildren(
      el("h2", title),
      Object.assign(el("pre", text), { dir: code ? "ltr" : "auto" }),
    );
  };
  for (const [n, f] of network.files)
    list.append(
      button(`${n} · ${word(f.by)}`, () => show(n, f.text, /\.js$/.test(n))),
    );
  for (const [n, m] of network.models)
    list.append(
      button(`${n} · ${m.params.toLocaleString("en")}`, () =>
        show(
          n,
          `${m.params.toLocaleString("en")} معامل\n${m.data ? DATA[m.data] : "بيانات من عندهم"}\n${m.plain.steps} خطوة تدريب\nصنعه ${word(m.by)}\nالطبقات: ${[m.plain.context * m.plain.embed, ...m.plain.hidden, m.plain.vocab.length].join(" ← ")}`,
        ),
      ),
    );
  if (!list.children.length)
    out.append(el("p", "القرص المشترك فارغ. لم يكتب أحد شيئاً بعد."));
  for (const r of network.runs.slice(-6).reverse())
    list.append(
      button(
        `▸ ${r.file} · ${{ running: "يعمل", finished: "انتهى", crashed: "تعطّل", stopped: "أُوقف", frozen: "تجمّد", "cut off": "انقطع" }[r.status]}`,
        () =>
          show(
            r.file,
            r.log.map((l) => l.text).join("\n") || "لم يطبع شيئاً.",
            true,
          ),
      ),
    );
  body.append(list, out);
  list.firstChild?.click();
}
// ---- the log
const KINDS = {
  all: ["الكل"],
  said: ["الكلام", "said", "announced", "message", "voice", "answer"],
  thought: ["الأفكار", "thought", "voice", "answer"],
  did: [
    "الأفعال",
    "did",
    "meeting",
    "board",
    "struck",
    "shot",
    "death",
    "broken",
    "god",
  ],
  work: ["العمل", "file", "run", "ran", "model", "product", "mail"],
};
let filter = "all";
const shown = () =>
  filter === "all"
    ? story
    : story.filter((s) => KINDS[filter].includes(s.kind));
function drawLog(more) {
  const o = $("lines"),
    end = !more || o.scrollHeight - o.scrollTop - o.clientHeight < 120;
  if (!more) {
    $("logtabs").replaceChildren(
      ...Object.entries(KINDS).map(([id, [t]]) => {
        const b = button(t, () => ((filter = id), drawLog()));
        b.setAttribute("aria-pressed", filter === id);
        return b;
      }),
    );
  }
  const doc = new DOMParser().parseFromString(
    page(shown().slice(-400), {}, true),
    "text/html",
  );
  o.replaceChildren(...doc.body.children);
  if (!story.length) o.append(el("li", "لم يحدث شيء بعد."));
  if (end) o.scrollTop = o.scrollHeight;
}
const facts = () => ({
  speed: pings().concat(
    Object.entries(provider?.times || {}).map(
      ([id, t]) =>
        `${word(id)}: ${t.n} فكرة، المعدّل ${(t.sum / t.n).toFixed(1)} ث، الأبطأ ${t.max.toFixed(1)} ث، ${Object.entries(
          t.by,
        )
          .map(([m, n]) => `${m} ×${n}`)
          .join("، ")}`,
    ),
  ),
  faults: Object.entries(provider?.faults || {}).map(([m, e]) => `${m}: ${e}`),
  clock: clock(place),
  product: state.product,
  over: state.over,
  used,
  files: network
    ? [...network.files].map(([n, f]) => ({ n, by: f.by, text: f.text }))
    : [],
  models: network
    ? [...network.models].map(([n, m]) => ({
        n,
        by: m.by,
        params: m.params,
        data: DATA[m.data] || "",
        steps: m.plain.steps,
      }))
    : [],
  dead: [...place.people.values()].filter((p) => !p.alive).map((p) => p.ar),
});
function give(name, type, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 9000);
}
$("savehtml").onclick = () =>
  give("lubb.html", "text/html;charset=utf-8", page(story, facts()));
$("savetext").onclick = () =>
  give("lubb.txt", "text/plain;charset=utf-8", plainText(story, facts()));
$("logopen").onclick = () => (($("log").hidden = false), drawLog());
$("screens").onclick = () => openDesk(desk || 1);
for (const b of document.querySelectorAll("[data-close]"))
  b.onclick = () => (b.closest(".page").hidden = true);
$("powers").onclick = () => {
  const g = $("god");
  g.hidden = !g.hidden;
  $("powers").setAttribute("aria-expanded", !g.hidden);
  if (!g.hidden) {
    selected = null;
    drawCard();
    drawPeople();
    drawGod();
  }
};
$("mute").onclick = () => {
  sound.mute(!sound.muted);
  $("mute").textContent = sound.muted ? "الصوت: صامت" : "الصوت: يعمل";
};
$("pause").onclick = () => {
  paused = !paused;
  $("pause").textContent = paused ? "متابعة" : "إيقاف";
  hint("");
  if (!paused) waiting.splice(0).forEach((f) => f());
  else saveNow();
};
// ---- touch: a tap picks, a drag turns
const ray = new THREE.Raycaster(),
  down = new THREE.Vector2();
renderer.domElement.addEventListener("pointerdown", (e) =>
  down.set(e.clientX, e.clientY),
);
renderer.domElement.addEventListener("pointerup", (e) => {
  if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 9 || !begun) return;
  const p = new THREE.Vector2(
    (e.clientX / innerWidth) * 2 - 1,
    1 - (e.clientY / innerHeight) * 2,
  );
  ray.setFromCamera(p, camera);
  if (moving) {
    const q = new THREE.Vector3();
    if (
      !ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), q)
    )
      return;
    const t = moving,
      s = place.nearest(q.x, q.z, 1.5);
    if (!s) return hint("هذا خارج المكتب.");
    moving = null;
    if (t.by) t.by.stand().catch(() => {});
    place.drop(t);
    place.move(t, s[0], 0, s[1]);
    place.emit("shifted", { id: t.id });
    hint("");
    return drawCard();
  }
  // People first, with a finger's generosity.
  let best = null,
    near = 46;
  for (const o of place.people.values()) {
    if (view === "eyes" && o === selected) continue;
    for (const h of [0.35, 0.9, 1.45]) {
      v.set(o.pos.x, o.posture === "sitting" ? h * 0.8 : h, o.pos.z);
      if (!o.alive) o.chest(v);
      const far = v.distanceTo(camera.position);
      v.project(camera);
      if (v.z > 1) continue;
      const d = Math.hypot(
        ((v.x + 1) * innerWidth) / 2 - e.clientX,
        ((1 - v.y) * innerHeight) / 2 - e.clientY,
      );
      const r = Math.max(18, Math.min(near, (innerHeight * 0.28) / far));
      if (d < r && (!best || far < best.far)) best = { o, far };
    }
  }
  const hit = ray
    .intersectObjects(scene.children, true)
    .find(
      (h) =>
        h.object.visible &&
        h.object.parent?.visible !== false &&
        !h.object.userData.person &&
        h.object.material !== undefined &&
        !h.object.material.transparent,
    );
  if (best && (!hit || best.far < hit.distance + 0.5)) return select(best.o);
  const t = hit?.object.userData.thing;
  if (t && place.there(t) && t.id !== "pillar") {
    const whole = {
      screen: "computer_" + t.id.split("_")[1],
      drawing: "board",
      pane: "case",
    }[t.id.split("_")[0]];
    return select(whole ? place.things.get(whole) : t);
  }
  if (selected && view !== "eyes") {
    selected = null;
    drawCard();
    drawPeople();
  }
});
// ---- the day
const EVENTS = [
  [
    9 * 60 + 40,
    "mail",
    {
      from: "الشركة الأم",
      title: "إلى فرع لُبّ",
      text: "ننتظر منتجاً قبل الخامسة. لا نريد خططاً ولا عروضاً. فرعٌ بلا منتج هو إيجار بلا سبب.",
    },
  ],
  [
    11 * 60 + 30,
    "mail",
    {
      from: "إيجونتك",
      title: "«كليد» بين أيديكم",
      text: `أكبر نموذج في السوق: ${RIVAL.params.toLocaleString("en")} معامل. ونوظّف الآن، لمن يبحث عن عمل.`,
    },
  ],
  [
    12 * 60 + 45,
    "bell",
    { text: "It is past half past twelve: lunch time. Stomachs say so too." },
  ],
  [
    14 * 60 + 30,
    "mail",
    {
      from: "الشركة الأم",
      title: "تذكير",
      text: "بقيت ساعتان ونصف. جهّزنا خطابات الفصل، ونأمل ألا نرسلها.",
    },
  ],
  [
    16 * 60,
    "mail",
    {
      from: "الشركة الأم",
      title: "ساعة واحدة",
      text: "إن كان لديكم شيء فأرسلوه الآن، ولو كان ناقصاً. يمكنكم الإرسال أكثر من مرة.",
    },
  ],
];
let cut = 0,
  hush = 0;
function day(dt) {
  if (place.frozen || state.over) return;
  // Time nobody could use is not taken from them.
  const alive = minds.filter((m) => m.person.alive);
  hush =
    alive.length && alive.every((m) => m.state === "thinking" && !m.acting)
      ? hush + dt
      : 0;
  if (cut || hush > 3) return;
  const a = minutes(place);
  place.day = (place.day || 0) + dt;
  const b = minutes(place);
  for (const [t, type, d] of EVENTS)
    if (a < t && b >= t) {
      if (type === "mail") network.mail.push(d);
      place.emit(type, d);
    }
  if (Math.floor(a) !== Math.floor(b)) {
    $("clock").textContent = clock(place);
    for (const s of screens) s.dirty = true;
  }
  if (b >= DAY.end) finish(state.product ? "won" : "fired");
}
async function submit(p, a) {
  const r = await network.examine(a.file),
    data = DATA[r.data];
  const say = r.passed
      ? `مقبول. ${r.params.toLocaleString("en")} معامل، والدرجة ${r.score} مقابل ${r.rival} لـ«كليد». الفرع باقٍ.`
      : `مرفوض. ${r.large ? "" : `الحجم ${r.params.toLocaleString("en")} معامل، أصغر من «كليد». `}${r.better ? "" : `الدرجة ${r.score} في ${data}، و«كليد» ${r.rival}.`}`,
    answer = r.passed
      ? `Accepted. ${r.params.toLocaleString("en")} parameters, score ${r.score} against Kleed's ${r.rival}. The branch stays open`
      : `Refused. ${r.params.toLocaleString("en")} parameters (${r.large ? "larger than Kleed" : `too small, more than ${RIVAL.params.toLocaleString("en")} are needed`}), score ${r.score} on ${r.data}, Kleed has ${r.rival}${r.better ? "" : ": not good enough"}. They may send again`;
  const title = String(a.name || a.file).slice(0, 40),
    d = {
      from: "الشركة الأم",
      title: `بشأن «${title}»`,
      text: `${say} مما كتبه: ${r.sample.slice(0, 5).join("، ")}.`,
    };
  network.mail.push(d);
  if (r.passed && !(state.product?.score > r.score))
    state.product = {
      name: title,
      file: a.file,
      by: p.id,
      pitch: String(a.pitch || "").slice(0, 300),
      ...r,
    };
  place.emit("product", {
    by: p.id,
    file: a.file,
    name: title,
    passed: r.passed,
    answer,
    say: d.text,
    result: r,
  });
  screens.forEach((s) => (s.dirty = true));
  caption("الشركة الأم", say);
  return `They answer at once: ${answer}. Of its lines they quote: ${r.sample.join(" / ")}`;
}
function finish(how) {
  if (state.over) return;
  state.over = how;
  const text = {
    won: `انتهى اليوم، والفرع باقٍ. المنتج: «${state.product?.name}».`,
    fired: "الخامسة. لا منتج. أُغلق الفرع وفُصل الجميع.",
    dead: "لم يبقَ أحد في المكتب.",
  }[how];
  log("end", null, text);
  place.emit("over", {
    text:
      how === "won"
        ? "It is five o'clock. The product was accepted, the branch stays. The day is over."
        : "It is five o'clock. No product was accepted. A last mail: the branch is closed, and every one of you is fired.",
  });
  const e = $("end");
  e.hidden = false;
  e.replaceChildren(el("h2", text));
  if (state.product)
    e.append(
      el(
        "p",
        `${state.product.params.toLocaleString("en")} معامل، والدرجة ${state.product.score} مقابل ${state.product.rival}. كتب: ${state.product.sample.slice(0, 6).join("، ")}.`,
      ),
    );
  const r = el("div", undefined, "row");
  r.append(
    button("السجل", () => $("logopen").click(), "main"),
    button("نزّل السجل", () => $("savehtml").click()),
  );
  if (how !== "dead")
    r.append(
      button("أعد الساعة ساعتين", () => {
        state.over = null;
        place.day -= 120 / DAY.rate;
        e.hidden = true;
        $("clock").textContent = clock(place);
        log("god", "voice", "أعاد الساعة ساعتين إلى الوراء");
        place.emit("bell", {
          text: `Every clock in the building jumps back two hours, by itself. It is ${clock(place)} again. Nothing else has changed.`,
        });
      }),
      button("دعهم يكملون", () => (e.hidden = true)),
    );
  e.append(r);
  saveNow();
}
// ---- host for the minds
const host = {
  running: () =>
    isOn() ? Promise.resolve() : new Promise((ok) => waiting.push(ok)),
  changed: () => (dirtyPeople = true),
  thought(p, text) {
    log("thought", p.id, text);
    if (selected === p && $("thought")) $("thought").textContent = text;
  },
  acting(p, name, a) {
    const m = minds.find((m) => m.person === p),
      t =
        a.target ||
        a.thing ||
        a.at ||
        a.on ||
        a.in ||
        a.to ||
        a.with ||
        a.person ||
        a.name;
    m.target =
      name === "say" || name === "gesture"
        ? ""
        : t
          ? word(things.has(t) || CAST.some((c) => c.id === t) ? t : t)
          : "";
    dirtyPeople = true;
  },
  acted(p, name, a, result) {
    const quiet = [
      "say",
      "message",
      "remember",
      "wait",
      "write_file",
      "run",
      "announce",
      "write_board",
      "call_meeting",
      "answer_voice",
      "submit_product",
    ];
    if (name === "remember") return log("thought", p.id, `سأتذكر: ${a.text}`);
    if (quiet.includes(name)) return;
    const m = minds.find((m) => m.person === p);
    log(
      "did",
      p.id,
      she(p, DOING[name] || name) + (m.target ? " " + m.target : ""),
      { result },
    );
  },
  kill,
  board: drawBoard,
  award: drawAward,
  submit,
  answer(p, text) {
    state.voices.push({ text });
    log("answer", p.id, text);
    sound.tone(740, 0.5, 0.05);
    if ($("whisper").hidden)
      hint(`${p.ar} ${p.sex === "f" ? "تجيبك" : "يجيبك"}: ${text}`);
    drawVoices();
  },
  reached() {
    if (!cut) return;
    cut = 0;
    hint("عاد الإنترنت.");
  },
  // Each mind counts its own failures: one bad line must not slow the rest.
  async trouble(e, mind) {
    if (e.offline) {
      // Nobody gives up because of the line: the day stands still until it is back.
      cut ||= performance.now();
      hint("انقطع الإنترنت. الساعة متوقفة، ونكمل حالما يعود.", true);
      return new Promise((ok) => {
        const go = () => {
          clearTimeout(t);
          removeEventListener("online", go);
          ok();
        };
        const t = setTimeout(go, 2000 + Math.random() * 2000);
        addEventListener("online", go);
      });
    }
    mind.failures = (mind.failures || 0) + 1;
    if (e.status === 401) return halt("المفتاح غير مقبول. " + e.message);
    if (e.status === 402) return halt("لا رصيد كافياً في OpenRouter.");
    if (mind.failures > 8) return halt("تعذّر الوصول إلى النموذج: " + e.message);
    if (mind.failures > 1)
      hint(`${mind.person.ar} ينتظر جواب النموذج. ${e.message}`);
    await new Promise((ok) =>
      setTimeout(ok, Math.min(8000, 700 * mind.failures)),
    );
  },
};
function halt(text) {
  if (!paused) $("pause").click();
  hint(text, true);
}
let dirtyPeople = true;
// ---- what hangs on the walls
function paper(t, draw) {
  const c = t.canvas,
    x = c.getContext("2d");
  x.direction = "rtl";
  x.textAlign = "right";
  draw(x, c.width, c.height);
  t.map.needsUpdate = true;
}
function wrap(x, text, w) {
  return String(text)
    .split("\n")
    .flatMap((p) => {
      const out = [];
      let l = "";
      for (const t of p.split(" ")) {
        if (l && x.measureText(l + " " + t).width > w) {
          out.push(l);
          l = t;
        } else l = l ? l + " " + t : t;
      }
      return [...out, l];
    });
}
function drawBoard(text, by) {
  place.boardText = text;
  paper(place.board, (x, w, h) => {
    x.fillStyle = "#f4f6f1";
    x.fillRect(0, 0, w, h);
    let size = 84,
      lines;
    do {
      x.font = `700 ${size}px 'Noto Sans Arabic'`;
      lines = wrap(x, text, w - 130);
      size -= 6;
    } while (lines.length * size * 1.55 > h - 90 && size > 26);
    const ink = { manager: "#b3382c" }[by] || "#23418c";
    lines.forEach((l, i) => {
      x.fillStyle = i % 4 === 3 ? "#2b7a45" : ink;
      x.save();
      x.translate(w - 64, 50 + size + i * size * 1.6);
      x.rotate(((i % 3) - 1) * 0.008);
      x.fillText(l, 0, 0);
      x.restore();
    });
  });
}
function drawAward(name, why) {
  Object.assign(place, {
    awardName: name,
    awardWhy: why,
    awardText: `موظف الشهر: ${name}. ${why}`,
  });
  paper(place.award, (x, w, h) => {
    x.textAlign = "center";
    x.fillStyle = "#c9a24a";
    x.fillRect(0, 0, w, h);
    x.fillStyle = "#f4f2ea";
    x.fillRect(16, 16, w - 32, h - 32);
    x.fillStyle = "#2f4a3b";
    x.font = "700 50px 'Noto Kufi Arabic'";
    x.fillText("موظف الشهر", w / 2, 104);
    x.fillStyle = "#7fa08a";
    x.beginPath();
    x.arc(w / 2, 250, 96, 0, 7);
    x.save();
    x.clip();
    x.fillRect(0, 0, w, h);
    x.fillStyle = "#f4f2ea";
    x.beginPath();
    x.arc(w / 2, 226, 36, 0, 7);
    x.ellipse(w / 2, 340, 70, 66, 0, 0, 7);
    x.fill();
    x.restore();
    x.fillStyle = "#2f4a3b";
    x.font = "700 44px 'Noto Sans Arabic'";
    x.fillText(name, w / 2, 418);
    x.fillStyle = "#7d857c";
    x.font = "500 27px 'Noto Sans Arabic'";
    wrap(x, why, w - 80)
      .slice(0, 2)
      .forEach((l, i) => x.fillText(l, w / 2, 466 + i * 36));
  });
}
// ---- blood, for the shot
const pools = new Map();
function bleed() {
  for (const p of place.people.values()) {
    if (!p.shot) continue;
    if (!pools.has(p)) {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(1, 26).rotateX(-Math.PI / 2),
        place.dim(
          new THREE.MeshBasicMaterial({
            color: "#5c0f0c",
            polygonOffset: true,
            polygonOffsetFactor: -3,
          }),
        ),
      );
      scene.add(m);
      pools.set(p, m);
    }
    const m = pools.get(p),
      k = Math.min(1, (place.time - p.died - 1.2) / 14);
    m.visible = k > 0;
    p.chest(m.position);
    m.position.y = 0.012;
    m.scale.set(0.1 + k * 0.42, 1, 0.1 + k * 0.33);
  }
}
// ---- beginning
async function prepare() {
  const [bodies] = await Promise.all([
    Promise.all(CAST.map((c) => model(c.body))),
    place.load(),
    loadClips(),
    document.fonts.load("700 40px 'Noto Sans Arabic'", "لب"),
    document.fonts.load("500 40px 'Noto Sans Arabic'", "لب"),
    document.fonts.load("700 40px 'Noto Kufi Arabic'", "لب"),
  ]);
  for (const t of place.things.values()) things.set(t.id, t.ar);
  CAST.forEach((c, i) => new Person(place, bodies[i], c));
  network = new Network(place, {
    light(l, c, r) {
      place.setLight(l ?? place.light.level, c || "#ffffff");
      const now = place.time;
      if (now - (r.lit ?? -99) > 20)
        ((r.lit = now),
          place.emit("light", { level: place.light.level, by: r.by }));
    },
    sound: (hz, s) => sound.tone(hz, s),
    speaker: (text, r) => place.emit("speaker", { text, by: r.by }),
  });
  for (let i = 1; i < 7; i++)
    screens.push(new Screen(i, place.things.get("screen_" + i), network));
  drawBoard(
    "إيجونتك: «كليد» = ٤٥٠ ألف معامل!!\nنحن: أكثر\n١. ماذا نصنع؟\n٢. البيانات ثم التدريب\n٣. لا نُفصَل",
    "zayd",
  );
  drawAward("أبو نبيل", "للشهر السابع على التوالي");
  screens.forEach((s) => s.draw());
  const seats = [1, 2, 3, 4, 5];
  CAST.forEach((c) => {
    const p = place.people.get(c.id);
    if (c.boss) {
      p.pos.set(-6.3, 0, -6.8);
      p.yaw = 2.6;
    } else p.plant(place.things.get("seat_" + seats.shift()));
  });
  look("kitchen");
  want = null;
  camera.position.set(...VIEWS.kitchen[1]);
  orbit.target.set(...VIEWS.kitchen[2]);
  frame(performance.now());
}
function wake(who) {
  provider = who;
  for (const c of CAST) {
    const m = new Mind({
      person: place.people.get(c.id),
      place,
      network,
      screens,
      provider,
      host,
    });
    minds.push(m);
  }
}
function opening() {
  for (const m of minds)
    m.news.push(
      m.person.boss
        ? "Nine in the morning. Your five employees sit round the table in the break room, with the cake you brought. You stand before them. You were about to say something great, and have forgotten what."
        : "Nine in the morning. You sit in the break room with the other four, round a table with a cake on it. The manager stands by the opening and seems about to speak. Nobody has started anything yet. The day is still long.",
    );
}
async function begin(who, old) {
  sound.unlock();
  wake(who);
  if (old) {
    saved.unpack(old, { place, network, screens });
    story.push(...old.story);
    Object.assign(state, old.state);
    used = old.used || 0;
    drawBoard(old.board);
    drawAward(...old.award);
    for (const m of minds) {
      const s = old.minds.find((s) => s.id === m.person.id);
      if (s) m.restore(s);
    }
    for (const r of network.runs)
      if (r.status === "cut off" && !r.seen) r.seen = true;
    if (old.runs.some((r) => r.status === "cut off"))
      for (const m of minds)
        m.news.push(
          "The power failed for a moment: every running program was cut off. What was saved on the drive is still there.",
        );
  } else {
    opening();
    log("start", null, "التاسعة صباحاً. خمسة حول الكعكة، والمدير واقف.");
  }
  $("clock").textContent = clock(place);
  begun = true;
  $("start").hidden = true;
  $("ui").hidden = false;
  drawPeople();
  drawViews();
  for (const m of minds)
    setTimeout(() => m.live(), m.person.boss ? 0 : 700 + Math.random() * 2500);
  if (who.real) setInterval(saveNow, 20000);
}
let saving = false;
async function saveNow() {
  if (!begun || saving || !provider.real) return;
  saving = true;
  try {
    await saved.keep(
      saved.pack({ place, network, screens, minds, story, used, state }),
    );
  } catch (e) {
    console.error(e);
  } finally {
    saving = false;
  }
}
addEventListener("visibilitychange", () => document.hidden && saveNow());
addEventListener("pagehide", saveNow);
// ---- the whole screen, lying down
const wide = () => {
  const d = document.documentElement;
  (d.requestFullscreen?.({ navigationUI: "hide" }) || Promise.reject())
    .then(() => screen.orientation?.lock?.("landscape"))
    .catch(() => {});
};
$("full").onclick = wide;
const full = () =>
  ($("full").hidden =
    !!document.fullscreenElement ||
    !document.documentElement.requestFullscreen ||
    matchMedia("(display-mode: fullscreen)").matches);
document.addEventListener("fullscreenchange", full);
full();
let lock;
const awake = () =>
  navigator.wakeLock
    ?.request("screen")
    .then((l) => (lock = l))
    .catch(() => {});
// ---- the first page
const KEY = "genesis.key",
  store = {
    get: (k) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set: (k, v) => {
      try {
        v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
      } catch {}
    },
  };
// GitHub lets browsers keep an old page for ten minutes, and an installed one
// stays open for days. Ask for the newest, as long as no day has begun.
$("built").textContent = BUILT;
async function newest() {
  if (begun || import.meta.env.DEV) return;
  try {
    const html = await (await fetch("./", { cache: "reload" })).text(),
      name = /index-[\w-]+\.js/.exec(html)?.[0];
    if (!name || begun || import.meta.url.includes(name)) return;
    if (sessionStorage.getItem("asked") === name) return;
    sessionStorage.setItem("asked", name);
    location.reload();
  } catch {}
}
newest();
watch((ms) => {
  for (const n of document.querySelectorAll(".ping")) {
    n.hidden = false;
    n.textContent = ms === null ? "لا اتصال" : `${Math.round(ms)} ms`;
    n.dataset.is = grade(ms);
  }
});
document.addEventListener(
  "visibilitychange",
  () => document.hidden || newest(),
);
let old = null,
  cheap; // stands in when the free ones run dry
function door() {
  const k = store.get(KEY);
  $("kept").hidden = !k;
  $("ask").hidden = !!k;
  $("tail").textContent = k ? "…" + k.slice(-4) : "";
  $("fresh").hidden = !old;
  if ($("wake").disabled) return;
  $("wake").textContent = old ? `أكمل اليوم (${clock(old)})` : "ابدأ اليوم";
}
const keySays = (text, bad) => {
  $("keysays").textContent = text;
  $("keysays").hidden = !text;
  $("keysays").classList.toggle("bad", !!bad);
};
async function activate() {
  // Copying on a phone often brings a space or a line along.
  const k = $("key").value.replace(/\s+/g, "");
  if (!k) {
    keySays("الصق المفتاح أولاً.", true);
    return $("key").focus();
  }
  $("activate").disabled = true;
  keySays("نسأل OpenRouter…");
  let good;
  try {
    good = await check(k);
  } catch {}
  $("activate").disabled = false;
  if (good === false)
    return keySays("رفض OpenRouter هذا المفتاح. انسخه كاملاً من جديد.", true);
  store.set(KEY, k);
  $("key").blur();
  door();
  keySays(
    good
      ? $("wake").disabled
        ? "المفتاح يعمل. المكتب في الطريق."
        : "المفتاح يعمل. ابدأ اليوم."
      : "حُفظ المفتاح، ولم نستطع فحصه الآن.",
  );
}
$("activate").onclick = activate;
$("key").onkeydown = (e) => {
  if (e.key !== "Enter") return;
  e.preventDefault();
  activate();
};
$("forget").onclick = () => (store.set(KEY, null), keySays(""), door());
const launch = (day) => {
  const k = store.get(KEY) || $("key").value.replace(/\s+/g, "");
  if (!k) return activate();
  store.set(KEY, k);
  store.set("genesis.model", $("model").value);
  store.set("genesis.free", $("free").value);
  store.set("genesis.boss", $("boss").value);
  store.set("genesis.budget", $("budget").value);
  wide();
  awake();
  const limit = Math.max(0.01, +$("budget").value || 0.5);
  let spent = 0;
  const who = new Crew({
    key: k,
    main: $("model").value,
    // The chosen one first, two more behind it, then whichever is awake.
    free: [
      $("free").value,
      ...[...$("free").options].map((o) => o.value).slice(0, 2),
      ROUTER.id,
    ],
    light: cheap,
    boss: $("boss").value,
    onSwitch(id, model, before) {
      const o = place.people.get(id);
      if (/free$/.test(before || "") && !/free$/.test(model))
        hint(`نفد المجاني الآن، و${o.ar} يفكّر مؤقتاً بنموذج رخيص.`);
    },
    onCost(c) {
      spent += c;
      used += c;
      $("cost").hidden = false;
      $("cost").textContent = `$${spent.toFixed(3)} / ${limit}`;
      if (spent >= limit && !paused)
        halt("بلغت حدّ الإنفاق. «متابعة» تكمل رغم ذلك.");
    },
  });
  begin(who, day);
};
$("start").onsubmit = (e) => (e.preventDefault(), launch(old));
$("fresh").onclick = async () => {
  if ($("fresh").dataset.sure) return (await saved.forget(), launch(null));
  $("fresh").dataset.sure = 1;
  $("fresh").textContent = "يُمحى اليوم السابق. أكيد؟";
};
$("script").onclick = () => (wide(), awake(), begin(new Script(), null));
// ---- every frame
let then = 0,
  slow = 0,
  ratio = Math.min(devicePixelRatio, 1.75);
function size() {
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect > 1 ? 52 : 68;
  camera.updateProjectionMatrix();
}
addEventListener("resize", size);
size();
function frame(now) {
  requestAnimationFrame(frame);
  if (now - then < 24) return;
  const dt = Math.min(0.1, (now - then) / 1000 || 0) * (window.app?.speed || 1);
  then = now;
  if (!paused) {
    place.update(dt);
    if (begun) day(dt);
    for (const p of place.people.values()) p.update(dt);
    if (begun) for (const m of minds) m.person.alive && m.feel(dt);
    network?.update(dt);
    bleed();
  }
  for (const s of screens) {
    if (s.run?.status === "running" && Math.random() < dt) s.dirty = true;
    s.update(dt, !$("desk").hidden && desk === s.n);
  }
  steer(dt);
  // Lightning, and the light of a shot.
  const k = 0.05 + place.light.level * 0.95;
  storm = Math.max(0, storm - dt);
  flash = Math.max(0, flash - dt * 9);
  const f = storm ? (Math.random() < 0.3 ? 2 : 0.25) : 1 + flash * 0.6,
    c = new THREE.Color(place.light.color);
  place.glow.value.set(c.r * k * f, c.g * k * f, c.b * k * f);
  if ($("desk").hidden && $("log").hidden) renderer.render(scene, camera);
  if (begun) {
    drawTags(now);
    if (dirtyPeople) {
      dirtyPeople = false;
      drawPeople();
    }
    if (now > capUntil && $("caption").childNodes.length)
      $("caption").replaceChildren();
  }
  // A phone that struggles gets fewer dots, not fewer moments.
  slow = slow * 0.95 + dt * 0.05;
  if (slow > 0.045 && ratio > 0.8) {
    ratio = Math.max(0.8, ratio - 0.2);
    slow = 0.03;
    size();
  }
}
if (new URLSearchParams(location.search).has("test"))
  window.app = {
    place,
    minds,
    screens,
    story,
    state,
    get network() {
      return network;
    },
    select,
    look,
    openDesk,
    camera,
    orbit,
    finish,
    saveNow,
    drawLog,
    saved,
    kill,
    DeepSeek,
    begin,
  };
(async () => {
  $("model").append(new Option("DeepSeek", FALLBACK));
  $("free").append(new Option(ROUTER.name, ROUTER.id));
  $("boss").append(new Option("DeepSeek", FALLBACK));
  const fill = (id, list) => {
    if (!list.length) return;
    $(id).replaceChildren(
      ...list.map((m) => {
        const name = m.name.replace(/^.*?: /, "").replace(/ \(free\)/, "");
        return new Option(
          m.in ? `${name} · $${m.in.toFixed(2)}/${m.out.toFixed(2)}` : name,
          m.id,
        );
      }),
    );
    $(id).value = store.get("genesis." + id) || list[0].id;
    if (!$(id).value) $(id).selectedIndex = 0;
  };
  models()
    .then((l) => {
      fill("model", l.main);
      fill("free", l.free);
      fill("boss", [...l.main, ...l.light]);
      cheap = l.light[0]?.id;
    })
    .catch(() => {});
  if (store.get("genesis.budget"))
    $("budget").value = store.get("genesis.budget");
  onProgress((k) => {
    $("wake").textContent =
      k < 1 ? `يصل المكتب: ${Math.floor(k * 100)}%` : "نرتّب المكتب…";
    $("wake").style.setProperty("--done", k);
  });
  const office = prepare();
  office.catch(() => {});
  // A database that never answers must not keep the door shut.
  old = await Promise.race([
    saved.kept(),
    new Promise((ok) => setTimeout(ok, 6000)),
  ]);
  if (old?.v !== 3) old = null;
  door();
  try {
    await office;
  } catch (e) {
    console.error(e);
    keySays("لم يكتمل المكتب: " + e.message, true);
    // What arrived is kept, so trying again only brings the rest.
    $("script").replaceWith(
      button("حاول من جديد", () => location.reload(), "main"),
    );
    $("wake").textContent = "لم يكتمل المكتب";
    return;
  }
  for (const id of ["wake", "script"]) $(id).disabled = false;
  door();
})();
