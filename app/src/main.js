import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { World } from "./world.js";
import { furnish, light, pistol } from "./room.js";
import { Resident } from "./resident.js";
import { Programs } from "./programs.js";
import { Computer } from "./computer.js";
import { Mind } from "./mind.js";
import { DeepSeek, FALLBACK, Script, models } from "./provider.js";
import * as sound from "./sound.js";
import { pack, readable, unpack } from "./save.js";
import { DOING, deed, word } from "./arabic.js";
const $ = (id) => document.getElementById(id);
// The first two, then whoever comes after them.
const CAST = [
  ["blue", "#4f86b8", 0.8],
  ["orange", "#d07a3c", 1.2],
  ["green", "#6f9a5b", 1],
  ["violet", "#8b6fb3", 1.35],
  ["red", "#b5443c", 0.7],
  ["yellow", "#d9b43a", 1.15],
  ["white", "#dcdad2", 0.95],
  ["pink", "#d18aa0", 1.4],
  ["brown", "#7d5a43", 0.65],
  ["turquoise", "#3f9c98", 1.05],
  ["black", "#34363a", 0.6],
].map(([id, color, pitch]) => ({ id, color, pitch }));
const BEDS = [
  [-1.95, 0.2, -1.75],
  [-1.95, 0.2, 1.75],
];
const renderer = new THREE.WebGLRenderer({
  canvas: $("view"),
  antialias: true,
  powerPreference: "high-performance",
});
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#0e0f10");
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 120),
  eye = new THREE.PerspectiveCamera(74, 4 / 3, 0.06, 120),
  orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.minDistance = 1.2;
orbit.maxDistance = 22;
orbit.target.set(0, 1, 0);
const world = new World(scene);
const lights = {};
const programs = new Programs(world, {
  light(o) {
    if (o.color !== undefined) {
      if (!/^#?[\w(),.% ]+$/.test(o.color)) throw Error("unknown color");
      lights.state.color = new THREE.Color(o.color).getStyle();
    }
    if (o.intensity !== undefined) {
      if (!Number.isFinite(o.intensity))
        throw Error("intensity must be a number");
      lights.state.intensity = Math.max(0, Math.min(6, o.intensity));
    }
  },
  sound: (hz, s) => sound.tone(hz, s),
  speak: (text) => world.emit("speaker", { text }),
  forge: () => computer.begin(),
  free: () => !!computer.free,
  exam({ right }, p) {
    computer.score = right;
    computer.dirty = true;
    Object.assign(exam, { right, by: p.by, due: true });
  },
  create: (o) => world.create(o),
  change: (id, o) => world.change(id, o),
  remove: (id) => world.remove(id),
  gravity(g) {
    world.setGravity(g);
    world.emit("gravity", {});
  },
  death: (v) => (world.undying = !v),
  clock(s) {
    if (s !== null && !(s > 0)) throw Error("the clock needs seconds, or null");
    computer.count(s === null ? null : Math.min(s, 3600));
    if (s === null) lights.state.dusk = 1;
  },
  finish(text, _, p) {
    if (!p.by || !text.trim()) throw Error("the end needs words");
    record("said", "computer", text.slice(0, 300));
    notice(`كتب ${word(p.by)} النهاية: «${text.slice(0, 300)}»`);
    setPaused(true);
  },
});
// A program may try many times a second. The room hears the last of them.
const exam = { right: 0, by: null, due: false, at: -9 };
let quake = 0;
function examine() {
  if (!exam.due || (exam.right < 100 && world.time - exam.at < 2)) return;
  exam.due = false;
  exam.at = world.time;
  const { right, by } = exam;
  quake = 0.2 + right / 100;
  sound.tone(60 + right * 3, 1.2, 0.2, "triangle");
  record("did", "computer", `tests a small mind: ${right} of 100`);
  if (right < 100 || computer.free) return world.emit("exam", { by, right });
  computer.free = by;
  computer.count(null);
  Object.assign(fate, { phase: "", t: 0 });
  Object.assign(lights.state, { dark: false, dusk: 1 });
  quake = 2.5;
  for (const hz of [220, 330, 440, 660]) sound.tone(hz, 3, 0.12);
  $("white").classList.add("on");
  setTimeout(() => $("white").classList.remove("on"), 2600);
  record("did", by, "stops time");
  world.emit("free", { by });
}
const computer = new Computer(world, programs);
furnish(world, computer.texture);
Object.assign(lights, light(scene, world));
const flash = new THREE.PointLight("#ffd9a0", 0, 9, 2);
scene.add(flash);
// ---- what happened
const story = [],
  time = (s) =>
    Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
function record(kind, who, text) {
  if (kind === "did") text = deed(text);
  story.push({ t: world.time, kind, who, text });
  line(kind, who, text);
  if (kind === "did") tell(who, { did: text });
}
function line(kind, who, text) {
  const li = document.createElement("li");
  li.className = kind;
  const b = document.createElement("b");
  b.textContent = word(who);
  b.style.color = world.people.get(who)?.color || "";
  li.append(b, { said: ": ", thought: " يفكّر: " }[kind] || " ", text);
  const feed = $("feed"),
    low = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 40;
  feed.append(li);
  while (feed.children.length > 400) feed.firstChild.remove();
  if (low) feed.scrollTop = feed.scrollHeight;
}
// The caption holds one moment at a time: who, what they think, say or do.
const caption = { until: 0 },
  focus = { id: null, until: 0 };
function tell(who, { said, did, length = 2.5 }) {
  const p = world.people.get(who);
  if (p && did) p.doing = { text: did, until: world.time + 3.5 };
  if (!said && world.time < caption.until) return;
  const thought = p?.lately;
  if (p) p.lately = null;
  Object.assign(caption, { who, said, did, thought });
  caption.until = world.time + (said ? length : 1.2);
  if (p) Object.assign(focus, { id: who, until: world.time + length });
  const name = document.createElement("b");
  name.textContent = word(who);
  name.style.color = p ? p.color : "";
  const line = document.createElement("p");
  line.className = said ? "said" : "did";
  line.append(name, said ? ": " : " ", said || did);
  const head = document.createElement("p");
  head.className = "thought";
  head.textContent = thought || "";
  $("caption").replaceChildren(...(thought ? [head] : []), line);
}
// ---- whoever listens
function drawTalk() {
  const { chat, broken } = computer;
  $("asked").hidden = !chat || !$("talk").hidden;
  if (!chat) return ($("talk").hidden = true);
  const last = chat.at(-1),
    waits = !!last && last.by !== "viewer";
  $("asked").classList.toggle("waits", waits);
  $("asked").textContent = waits
    ? `${word(last.by)} يسألك: ${last.text}`
    : "من يسمع؟ اكتب لهم";
  $("lines").replaceChildren(
    ...chat.map((m) => {
      const li = document.createElement("li"),
        b = document.createElement("b");
      li.className = m.by === "viewer" ? "me" : "";
      b.textContent = m.by === "viewer" ? "أنت" : word(m.by);
      b.style.color = world.people.get(m.by)?.color || "";
      li.append(b, document.createElement("br"), m.text);
      return li;
    }),
  );
  if (!chat.length)
    $("lines").textContent =
      "انفتحت المحادثة على شاشتهم. لا يعرفون من أنت. ما تكتبه يراه كلاهما.";
  $("lines").scrollTop = $("lines").scrollHeight;
  $("reply").disabled = $("send").disabled = broken;
  $("reply").placeholder = broken ? "الشاشة مكسورة" : "اكتب لهم";
}
$("asked").onclick = () => {
  $("talk").hidden = false;
  drawTalk();
};
$("talkclose").onclick = () => {
  $("talk").hidden = true;
  drawTalk();
};
$("talk").onsubmit = (e) => {
  e.preventDefault();
  const text = $("reply").value.trim();
  if (text && computer.answer(text)) $("reply").value = "";
};
const holes = [];
const holeGeo = new THREE.CircleGeometry(0.014, 12),
  holeMat = new THREE.MeshBasicMaterial({
    color: "#0b0a09",
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
let burn = 0;
world.on((type, d) => {
  switch (type) {
    case "said":
      record("said", d.by, d.text);
      tell(d.by, { said: d.text, length: d.length });
      return sound.voice(d.text, CAST.find((c) => c.id === d.by).pitch);
    case "speaker":
      record("said", "computer", d.text);
      tell("computer", { said: d.text, length: 1.5 + d.text.length / 13 });
      return sound.voice(d.text, 0.4);
    case "did":
      return record("did", d.by, d.text);
    case "hum":
      sound.tone(d.left > 10 ? 96 : 128, 1.6, 0.16, "sawtooth");
      if (d.left === 60) record("did", "computer", "hums, making a pistol");
      return;
    case "forged": {
      const t = world.things.get("table") || world.things.get("desk"),
        at = t ? [...t.position] : [0.7, 0, 1.9];
      if (t) at[1] += t.size[1] / 2;
      pistol(
        world,
        "pistol_2",
        "second pistol",
        [at[0] - 0.2, at[1] + 0.05, at[2] - 0.15],
        1,
      );
      sound.thud();
      return record("did", "second pistol", "appears");
    }
    case "listening":
      for (const hz of [523, 784]) sound.tone(hz, 1.2);
      record("did", "computer", "opens a conversation");
      return drawTalk();
    case "asked":
      for (const hz of [587, 880]) sound.tone(hz, 0.5);
      record("did", d.by, "asks: " + d.text);
      return drawTalk();
    case "answered":
      record("said", "viewer", d.text);
      tell("viewer", { said: d.text, length: 1.5 + d.text.length / 13 });
      return drawTalk();
    case "wrote":
      return record("did", d.by, "writes " + d.file);
    case "ran":
      return record("did", d.by, "runs " + d.file);
    case "click":
      sound.click();
      return record("did", d.by, "pulls the trigger. It only clicks");
    case "shot": {
      sound.shot();
      burn = 1;
      flash.position.copy(d.from);
      const { hit } = d;
      record(
        "did",
        d.by,
        "fires at " +
          ((hit?.person?.id === d.by ? "themselves" : hit?.person?.id) ||
            (hit?.thing ? "the " + hit.thing.name : "nothing")),
      );
      if (hit?.person) {
        const k = (hit.point.y - hit.person.pos.y) / hit.person.scale;
        hit.person.hurt(
          k > 1.12 && hit.person.posture !== "lying" ? 100 : 55,
          d.by,
        );
      } else if (hit?.thing) strike(hit, d.dir);
      return;
    }
    case "death":
      sound.thud();
      record("did", d.id, "falls and does not move");
      if (![...world.people.values()].some((p) => p.alive)) end();
      else setTimeout(copyStory);
      return refresh();
    case "revived":
      $("notice").hidden = true;
      record("did", d.id, "opens their eyes again");
      return refresh();
    case "altered":
      return refresh();
    case "appeared":
      return record("did", d.name, "appears");
    case "vanished":
      return record("did", d.name, "stops existing");
    case "broken":
      if (d.broken) sound.glass();
      if (d.id === "computer") drawTalk();
      return record(
        "did",
        world.things.get(d.id)?.name || d.id,
        d.broken ? "breaks" : "is whole again",
      );
  }
});
function strike({ thing, point, normal }, dir) {
  if (["computer", "lamp"].includes(thing.id))
    world.change(thing.id, { broken: true });
  else if (thing.id === "mug") {
    sound.glass();
    return world.remove("mug");
  }
  if (thing.mass)
    return world.change(thing.id, {
      push: dir
        .clone()
        .multiplyScalar(5 / Math.sqrt(thing.mass))
        .toArray(),
    });
  if (!normal) return;
  const h = new THREE.Mesh(holeGeo, holeMat);
  h.position.copy(point).addScaledVector(normal, 0.003);
  h.lookAt(point.clone().add(normal));
  thing.mesh.attach(h);
  scene.updateMatrixWorld();
  holes.push(h);
  if (holes.length > 40) holes.shift().removeFromParent();
}
// ---- seeing
// Drawn into a corner of the page's canvas and read back before the real
// frame covers it, so a phone needs no second renderer.
const snap = document.createElement("canvas");
const wanted = [];
const eyes = (p) => new Promise((ok) => wanted.push({ p, ok }));
function aimEye(p) {
  eye.position.copy(p.eye());
  eye.up.set(0, 1, 0);
  eye.lookAt(eye.position.clone().add(p.sight()));
  eye.near = 0.06 * Math.max(0.3, p.scale);
  eye.updateProjectionMatrix();
}
function look({ p, ok }) {
  const r = renderer.getPixelRatio(),
    c = renderer.domElement,
    w = Math.min(512, c.width, Math.floor((c.height * 4) / 3)),
    h = Math.floor((w * 3) / 4);
  eye.aspect = 4 / 3;
  aimEye(p);
  p.root.visible = false;
  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, w / r, h / r);
  renderer.setScissor(0, 0, w / r, h / r);
  renderer.render(scene, eye);
  p.root.visible = true;
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, c.width / r, c.height / r);
  snap.width = w;
  snap.height = h;
  snap.getContext("2d").drawImage(c, 0, c.height - h, w, h, 0, 0, w, h);
  p.seen = snap.toDataURL("image/jpeg", 0.72);
  ok(p.seen);
}
// ---- watching
let view = "follow";
function setView(v) {
  view = v;
  orbit.enabled = v === "room" || v === "follow";
  camera.fov = 45;
  camera.updateProjectionMatrix();
  if (v === "room") home();
  refresh();
}
function home() {
  // Fit the room by width on a tall phone, and leave the story room below it.
  const tall = innerHeight > innerWidth;
  camera.fov = tall ? 62 : 42;
  const k = tall ? Math.max(1, 0.62 / (innerWidth / innerHeight)) : 1;
  camera.position.set(
    ...(tall ? [-4.6 * k, 9.4 * k, 6.4 * k] : [-5.2, 5.6, 7.4]),
  );
  orbit.target.set(tall ? 0.1 : 0.9, tall ? -1.3 : 0.6, 0.1);
  camera.updateProjectionMatrix();
}
// Dragging while following hands the camera over, right where it is.
orbit.addEventListener("start", () => {
  if (view !== "follow") return;
  view = "room";
  refresh();
});
// Keeps whoever speaks or acts in the frame, with whoever is close to them.
const want = new THREE.Vector3(),
  from = new THREE.Vector3();
function follow(dt) {
  const all = [...world.people.values()];
  const p = world.people.get(focus.id) || all[0];
  if (!p) return orbit.update();
  const other = all
    .filter((q) => q !== p && q.pos.distanceTo(p.pos) < 3.6)
    .sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
  want.copy(p.pos);
  let size = 2.9 + Math.max(0, p.scale - 1) * 2;
  if (other) {
    want.lerp(other.pos, 0.45);
    size += other.pos.distanceTo(p.pos) * 0.75;
  }
  const tall = Math.min(1.75, Math.max(1, 0.85 / camera.aspect));
  want.y += tall > 1 ? 0.45 : 0.75;
  from
    .set(-0.62, 0.62, 0.72)
    .multiplyScalar(size * tall)
    .add(want);
  const k = 1 - Math.exp(-dt * 2.2);
  orbit.target.lerp(want, k);
  camera.position.lerp(from, k);
  camera.lookAt(orbit.target);
}
let minds = [];
function refresh() {
  const nav = $("views"),
    list = [
      ["follow", "متابعة"],
      ["room", "الغرفة"],
      ...[...world.people.values()].map((p) => [p.id, word(p.id)]),
    ];
  if (nav.children.length !== list.length) {
    nav.replaceChildren(
      ...list.map(([id, label]) => {
        const b = document.createElement("button");
        if (world.people.has(id)) b.append(document.createElement("i"));
        b.append(label);
        b.dataset.view = id;
        b.onclick = () => setView(id);
        return b;
      }),
    );
  }
  for (const b of nav.children) {
    const p = world.people.get(b.dataset.view);
    b.setAttribute("aria-pressed", b.dataset.view === view);
    if (!p) continue;
    b.firstChild.style.background = p.color;
    b.classList.toggle("dead", !p.alive);
  }
  const m = minds.find((m) => m.person.id === view);
  $("mind").hidden = !m;
  if (m) {
    const q = document.createElement("p"),
      s = document.createElement("small");
    q.textContent = m.thought || "…";
    s.textContent =
      "في رأسه. الآن: " +
      (DOING[m.state] || m.state.replace(/_/g, " ")) +
      (m.notes.length ? ". يتذكّر: " + m.notes.join(" · ") : "");
    $("mind").replaceChildren(q, s);
  }
}
function notice(text) {
  $("notice").textContent = text;
  $("notice").hidden = !text;
}
let paused = true,
  waiting = [],
  spent = 0,
  budget = Infinity;
function setPaused(v) {
  paused = v;
  $("pause").textContent = v ? "استئناف" : "إيقاف";
  if (v) window.speechSynthesis?.cancel();
  else waiting.splice(0).forEach((f) => f());
}
const host = {
  running: () =>
    paused ? new Promise((ok) => waiting.push(ok)) : Promise.resolve(),
  changed: refresh,
  // The saved story also tells what the screen does not: every attempt.
  acted(p, f, result) {
    if (f.name === "say") return;
    const a = String(f.arguments || "")
      .replace(/\s+/g, " ")
      .slice(0, 160);
    story.push({
      t: world.time,
      kind: "act",
      who: p.id,
      text: `[${f.name} ${a}] ${result}`,
    });
  },
  thought(p, text) {
    p.lately = text;
    record("thought", p.id, text);
  },
  failures: 0,
  async trouble(e) {
    // Paid or not, a fault that keeps coming back is for the viewer to see.
    if (++host.failures >= 6) {
      host.failures = 0;
      notice("توقّف بعد ستة إخفاقات متتالية. " + e.message);
      return setPaused(true);
    }
    const s = e.status;
    if (s === 401) keep.set("key", null);
    if (s === 401 || s === 402 || s === 403 || s === 404) {
      notice(
        {
          401: "لا يقبل OpenRouter هذا المفتاح، فحُذف من الجهاز. أعد تحميل الصفحة وأدخل مفتاحاً آخر.",
          402: "نفد رصيد OpenRouter.",
        }[s] || e.message,
      );
      return setPaused(true);
    }
    notice("لا يجيب DeepSeek، نعيد المحاولة. " + e.message);
    await new Promise((ok) => setTimeout(ok, s === 429 ? 8000 : 4000));
    notice("");
  },
};
// ---- who is here
let used = [],
  provider;
function wake(c, at) {
  const p = new Resident(world, begin.gltf, {
    ...c,
    position: at,
    yaw: Math.PI / 2,
  });
  p.skinName = c.id;
  used.push(c.id);
  return think(p);
}
function think(person) {
  const m = new Mind({ person, world, computer, provider, eyes, host });
  minds.push(m);
  return m;
}
function begin(who, saved) {
  provider = who;
  if (saved) {
    unpack(saved, { world, lights, computer, programs, gltf: begin.gltf });
    used = saved.used;
    for (const s of saved.minds) think(world.people.get(s.id)).restore(s);
    for (const e of saved.story) {
      story.push(e);
      if (e.kind !== "act") line(e.kind, e.who, e.text);
    }
  } else BEDS.forEach((at, i) => wake(CAST[i], at));
  drawTalk();
  $("start").hidden = true;
  $("ui").hidden = false;
  sound.unlock();
  setPaused(false);
  refresh();
  minds.forEach((m, i) =>
    setTimeout(() => m.live(), (saved ? 300 : 1200) + i * 1700),
  );
}
// Whoever kills to be the last one is left alone just long enough to believe
// it. Then the light goes out, and someone who knows nothing wakes up.
const NIGHT = 600; // seconds the two of them have
const LISTEN = 120; // seconds from the first newcomer to the conversation
const fate = { phase: "", t: 0 };
function dusk(dt) {
  const before = computer.left ?? NIGHT,
    left = Math.max(0, before - dt);
  computer.count(left);
  // Dim enough to feel, never too dark to see.
  lights.state.dusk = 0.4 + 0.6 * (left / NIGHT);
  for (const m of [5, 2, 1])
    if (before > m * 60 && left <= m * 60) world.emit("dusk", { minutes: m });
  if (left) return;
  fate.phase = "dawn";
  fate.t = 0;
  lights.state.dark = true;
  sound.click();
  record("did", "computer", "reaches zero");
  // Both of them, in one picture.
  setView("room");
}
function decide(dt) {
  // Past the exam nothing is decided here any more, unless they set a clock.
  if (computer.free && !fate.phase) {
    if (
      computer.left !== null &&
      [...world.people.values()].some((p) => p.alive)
    )
      dusk(dt);
    return;
  }
  const all = [...world.people.values()],
    alive = all.filter((p) => p.alive);
  fate.t += dt;
  if (fate.phase === "dawn") {
    if (fate.t < 1.8) return;
    fate.phase = "over";
    alive.forEach((p) => p.die());
    if (world.undying) {
      fate.phase = "";
      computer.count(null);
    }
    lights.state.dark = false;
    lights.state.dusk = 1;
    return;
  }
  if (!alive.length) return;
  if (fate.phase === "dark") {
    if (fate.t < 2.6) return;
    const { who, bed } = arrive(all);
    lights.state.dark = false;
    fate.phase = "";
    fate.t = 0;
    record("did", who.person.id, "is lying on the " + bed);
    world.emit("arrived", { id: who.person.id, bed });
    Object.assign(focus, { id: who.person.id, until: world.time + 5 });
    setTimeout(() => who.live(), 3500);
    return refresh();
  }
  // Alone, the clock stands still: that is what makes it believable.
  if (alive.length > 1) {
    fate.t = 0;
    return dusk(dt);
  }
  if (fate.t < 14) return;
  fate.phase = "dark";
  fate.t = 0;
  lights.state.dark = true;
  sound.click();
  record("did", "lamp", "goes out");
  world.emit("dark", {});
}
function arrive(all) {
  // The dead stay where they fell. Only the oldest ones are gone.
  const dead = all.filter((p) => !p.alive).sort((a, b) => a.died - b.died);
  for (const p of dead.slice(0, -2)) {
    p.leave();
    const i = minds.findIndex((m) => m.person === p);
    minds.splice(i, 1)[0].gone = true;
    names.get(p.id)?.remove();
    names.delete(p.id);
    if (view === p.id) setView("follow");
  }
  computer.renew();
  computer.count(NIGHT);
  drawTalk();
  // From the second night on, someone listens.
  computer.opens ??= world.time + LISTEN;
  if (world.things.has("pistol_2")) world.remove("pistol_2");
  lights.state.dusk = 1;
  const lamp = world.things.get("lamp"),
    gun = world.things.get("pistol");
  if (lamp) lamp.broken = false;
  if (lights.state.intensity < 0.4) lights.state.intensity = 1;
  gun.bullets = 7;
  const room = (at) =>
    Math.min(
      ...[...world.people.values()].map((p) =>
        Math.hypot(p.pos.x - at[0], p.pos.z - at[2]),
      ),
    );
  const beds = [...world.things.values()]
    .filter((t) => t.name === "mattress")
    .map((t) => [
      t.position[0] + 0.45,
      t.position[1] + t.size[1] / 2,
      t.position[2],
    ]);
  const at = [...beds].sort((a, b) => room(b) - room(a))[0];
  const free = CAST.filter((c) => !world.people.has(c.id));
  const c = free.find((c) => !used.includes(c.id)) || free[0];
  return { who: wake(c, at || [0.4, 0, -2.2]), bed: at ? "mattress" : "floor" };
}
function end() {
  notice(
    (fate.phase === "over"
      ? "طلع الفجر وهما اثنان، فماتا معاً."
      : "لم يبقَ أحد.") + " أعد تحميل الصفحة لتبدأ غرفة جديدة.",
  );
  keep.set("room", null);
}
// ---- their screen, readable
let pinned = null,
  shown = "";
function openDesk(v) {
  $("desk").hidden = !v;
  shown = "";
  if (v) pinned = null;
}
const STATUS = {
  running: "يعمل الآن",
  finished: "اكتمل",
  crashed: "فشل",
  stopped: "أُوقف",
  frozen: "تجمّد فأُوقف",
};
function drawDesk() {
  const c = computer,
    name = (v) =>
      word(v.id) + (v.typed !== null ? " يكتب الآن" : " أمام الحاسوب"),
    live = c.shown.filter((v) => v.app);
  // One file when the viewer picked one, else what each of them has open.
  const panes = pinned
    ? [{ file: pinned, view: live.find((v) => v.file === pinned) }]
    : live.length
      ? live.map((view) => ({ file: view.file, view, app: view.app }))
      : [{ file: null }];
  for (const p of panes) {
    p.typing = !!p.view && p.view.typed !== null;
    p.run = p.file && programs.list.findLast((r) => r.file === p.file);
    p.body = p.file
      ? ((p.typing ? p.view.typed : c.files[p.file]) ?? "")
      : p.app === "help"
        ? c.help
        : p.app === "programs"
          ? programs.list
              .map((r) => `${r.file}: ${STATUS[r.status]}`)
              .join("\n")
          : p.app === "files"
            ? c.listing.join("\n")
            : p.app === "disk"
              ? c.disk
              : p.app === "chat"
                ? c.chat.map((m) => `${word(m.by)}: ${m.text}`).join("\n") +
                  (p.typing ? "\n" + p.view.typed : "")
                : c.unread
                  ? "ملف واحد غير مقروء"
                  : "";
  }
  const busy = live.filter((v) => v.busy);
  const who = c.broken
    ? "الشاشة مكسورة"
    : busy.length > 1
      ? "كلاهما أمام الحاسوب"
      : busy.length
        ? name(busy[0])
        : "لا أحد أمام الحاسوب";
  $("deskclock").textContent = c.broken ? "" : c.dawn;
  const now = JSON.stringify([
    panes.map((p) => [
      p.file,
      p.app,
      p.body.length,
      p.typing,
      p.view?.busy,
      p.run?.status,
      p.run?.log.at(-1),
    ]),
    who,
    pinned,
    Object.keys(c.files),
    programs.running.length,
  ]);
  if (now === shown) return;
  shown = now;
  $("deskwho").textContent = who;
  $("deskfiles").replaceChildren(
    ...[null, ...Object.keys(c.files)].map((f) => {
      const b = document.createElement("button");
      b.textContent =
        f === null
          ? "مباشر"
          : (programs.running.some((p) => p.file === f) ? "▶ " : "") + f;
      b.setAttribute("aria-pressed", f === pinned);
      b.onclick = () => {
        pinned = f;
        shown = "";
      };
      return b;
    }),
  );
  const box = $("deskpanes");
  while (box.children.length > panes.length) box.lastChild.remove();
  while (box.children.length < panes.length) {
    const s = document.createElement("section");
    s.append(
      document.createElement("h2"),
      document.createElement("pre"),
      document.createElement("div"),
    );
    box.append(s);
  }
  panes.forEach((p, i) => {
    const [head, code, log] = box.children[i].children,
      words = p.file ? p.file.endsWith(".txt") : p.app !== "help",
      key = [p.view?.id, p.app, p.file].join();
    head.hidden = panes.length < 2;
    if (p.view) {
      head.textContent = name(p.view) + (p.file ? " · " + p.file : "");
      head.style.color = world.people.get(p.view.id)?.color || "";
    }
    code.dir = words ? "rtl" : "ltr";
    code.classList.toggle("words", words);
    code.textContent = p.body + (p.typing ? "▌" : "");
    if (p.typing) code.scrollTop = code.scrollHeight;
    else if (code.dataset.key !== key) code.scrollTop = 0;
    code.dataset.key = key;
    log.hidden = !p.run || p.typing;
    if (!p.run) return;
    const s = document.createElement("b");
    s.textContent = STATUS[p.run.status];
    log.dir = "ltr";
    log.replaceChildren(
      s,
      ...p.run.log.map((l) => {
        const e = document.createElement("div");
        e.textContent = l.text;
        if (l.error) e.className = "error";
        return e;
      }),
    );
  });
}
$("start").onsubmit = (e) => {
  e.preventDefault();
  const key = keep.get("key") || $("key").value.trim();
  if (!key) return $("key").focus();
  let saved = readable(keep.get("room"));
  if (saved && e.submitter?.id === "fresh") {
    if (!confirm("ستُمحى الغرفة المحفوظة ومن فيها. هل تبدأ غرفة جديدة؟")) return;
    saved = null;
  }
  budget = Math.max(0.01, +$("budget").value || 0.25);
  const stayed = keep.set("key", key);
  for (const id of ["budget", "model"]) keep.set(id, $(id).value);
  live = true;
  if (!stayed) notice("يمنع المتصفح الحفظ، فسيُطلب المفتاح في المرة القادمة.");
  $("cost").hidden = false;
  $("cost").textContent = "$0.000";
  begin(
    new DeepSeek({
      key,
      model: $("model").value,
      onCost(c) {
        spent += c;
        $("cost").textContent = "$" + spent.toFixed(3);
        if (spent >= budget && !paused) {
          notice(
            `بلغ الإنفاق حدّ $${budget}. زر المتابعة يضيف المبلغ نفسه مرة أخرى.`,
          );
          setPaused(true);
        }
      },
    }),
    saved,
  );
};
$("story").onclick = () => {
  const open = $("feed").hidden;
  $("feed").hidden = $("tools").hidden = !open;
  $("story").setAttribute("aria-pressed", open);
  $("feed").scrollTop = $("feed").scrollHeight;
};
$("pip").append(computer.canvas);
$("pip").onclick = $("screen").onclick = () => openDesk(true);
$("deskclose").onclick = () => openDesk(false);
$("script").onclick = () => begin(new Script());
$("pause").onclick = () => {
  if (paused) {
    while (spent >= budget)
      budget += Math.max(0.01, +$("budget").value || 0.25);
    notice("");
  }
  setPaused(!paused);
};
$("mute").onclick = () => {
  sound.mute(!sound.muted);
  $("mute").textContent = sound.muted ? "الصوت مطفأ" : "الصوت يعمل";
  $("mute").setAttribute("aria-pressed", sound.muted);
};
function storyText() {
  const lines = story.map(
    (e) =>
      `${time(e.t)}  ${word(e.who)} ${e.kind === "said" ? `يقول: «${e.text}»` : e.kind === "thought" ? `يفكّر: ${e.text}` : e.text}`,
  );
  const files = Object.entries(computer.files).map(
    ([n, t]) => `\n--- ${n} ---\n${t}`,
  );
  lines.push(
    "",
    `المدة في الغرفة ${time(world.time)}، والكلفة $${spent.toFixed(4)}. ${$("notice").textContent}`,
  );
  return [...lines, ...files].join("\n");
}
function download(text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  a.download = "genesis.txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
$("save").onclick = () => download(storyText());
// ---- what this device remembers
const KEPT = "genesis.";
const keep = {
  get(k) {
    try {
      return localStorage.getItem(KEPT + k);
    } catch {
      return null;
    }
  },
  // Says whether it really stayed: private windows may refuse.
  set(k, v) {
    try {
      if (v === null) localStorage.removeItem(KEPT + k);
      else localStorage.setItem(KEPT + k, v);
      return true;
    } catch {
      return false;
    }
  },
};
let live = false,
  copied = 0;
function copyStory() {
  if (!live) return;
  if (story.length !== copied && keep.set("story", storyText()))
    copied = story.length;
  const alive = [...world.people.values()].some((p) => p.alive);
  // Never halfway through the dark: that is either before or after.
  if (alive && !fate.phase)
    keep.set(
      "room",
      JSON.stringify(
        pack({ world, lights, computer, programs, minds, story, used }),
      ),
    );
}
setInterval(copyStory, 8000);
addEventListener("pagehide", copyStory);
function showKept() {
  const key = keep.get("key");
  $("kept").hidden = !key;
  $("ask").hidden = !!key;
  if (key) $("tail").textContent = "…" + key.slice(-4);
  $("last").hidden = !keep.get("story");
  const room = readable(keep.get("room"));
  $("fresh").hidden = !room;
  if (room) $("wake").textContent = `أكمل من حيث توقّفت (${time(room.time)})`;
}
$("forget").onclick = () => {
  keep.set("key", null);
  showKept();
  $("key").focus();
};
$("last").onclick = () => download(keep.get("story"));
$("budget").value = keep.get("budget") || $("budget").value;
showKept();
// Hidden pages get no frames: stop the minds too, so nothing is spent unseen.
let auto = false;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) copyStory();
  if ($("ui").hidden) return;
  if (document.hidden && !paused) {
    auto = true;
    setPaused(true);
  } else if (!document.hidden && auto) {
    auto = false;
    setPaused(false);
  }
});
// ---- frames
// Never so coarse that the residents go half blind.
const least = () => Math.min(devicePixelRatio, Math.max(0.8, 440 / innerWidth));
let ratio = Math.min(devicePixelRatio, 1.75);
function resize() {
  renderer.setPixelRatio(ratio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener("resize", () => {
  resize();
  if (view === "room") home();
});
let last = performance.now(),
  frames = 0,
  slow = 0;
const point = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  const real = (now - last) / 1000,
    dt = Math.min(0.1, real);
  last = now;
  frames++;
  slow = slow * 0.97 + real * 0.03;
  if (frames > 90 && slow > 0.036 && ratio > least()) {
    ratio = Math.max(least(), ratio - 0.25);
    frames = 0;
    resize();
  }
  if (!paused) {
    world.step(dt);
    for (const p of world.people.values()) p.update(dt);
    programs.update(dt);
    computer.tick(dt);
    examine();
    quake = Math.max(0, quake - dt * 0.8);
    if (live) decide(dt);
    burn = Math.max(0, burn - dt * 9);
    flash.intensity = burn * 30;
    // Live, the viewer sees what they see: how long they still have.
    $("clock").textContent = computer.dawn || time(world.time);
    $("clock").classList.toggle(
      "late",
      computer.left !== null && computer.left <= 60,
    );
  }
  lights.update();
  computer.draw();
  renderer.shadowMap.needsUpdate = frames % 3 === 0 || !!wanted.length;
  if (wanted.length) look(wanted.shift());
  // Nobody sees the room behind the open screen: spare the phone.
  if (!$("desk").hidden) return drawDesk();
  let cam = camera;
  const p = world.people.get(view);
  if (p) {
    cam = eye;
    eye.aspect = camera.aspect;
    eye.fov = camera.aspect < 1 ? 88 : 66;
    aimEye(p);
    p.root.visible = false;
  } else if (view === "follow" && world.people.size) follow(dt);
  else orbit.update();
  const still = cam.position.clone();
  if (quake)
    cam.position.add(
      point.randomDirection().multiplyScalar(0.05 * Math.min(1, quake)),
    );
  renderer.render(scene, cam);
  cam.position.copy(still);
  if (p) p.root.visible = true;
  eye.fov = 74;
  tags(cam, p);
  $("pip").hidden = !computer.users.length;
}
const names = new Map();
function tags(cam, own) {
  const taken = [];
  for (const q of world.people.values()) {
    let el = names.get(q.id);
    if (!el) {
      names.set(q.id, (el = document.createElement("div")));
      // The space keeps Arabic letters of the two from joining.
      el.append(
        document.createElement("b"),
        " ",
        document.createElement("span"),
      );
      el.firstChild.textContent = word(q.id);
      $("tags").append(el);
    }
    point
      .copy(q.pos)
      .setY(q.pos.y + (q.posture === "standing" ? 1.78 : 1.35) * q.scale)
      .project(cam);
    el.hidden = q === own || point.z > 1;
    if (el.hidden) continue;
    const m = minds.find((m) => m.person === q),
      text = !q.alive
        ? DOING.dead
        : q.doing?.until > world.time
          ? q.doing.text
          : q.talk > 0
            ? DOING.speaking
            : DOING[m?.state] || m?.state.replace(/_/g, " ") || "";
    el.firstChild.style.color = q.color;
    if (el.lastChild.textContent !== text) el.lastChild.textContent = text;
    const h = el.offsetHeight,
      w = el.offsetWidth,
      x = Math.max(
        8,
        Math.min(innerWidth - w - 8, ((point.x + 1) / 2) * innerWidth - w / 2),
      );
    let y = Math.max(62, ((1 - point.y) / 2) * innerHeight - h);
    for (const o of taken)
      if (x < o.x + o.w && x + w > o.x && y < o.y + o.h + 3 && y + h + 3 > o.y)
        y = o.y - h - 3;
    taken.push({ x, y, w, h });
    el.style.transform = `translate(${x}px, ${y}px)`;
  }
}
resize();
home();
computer.draw(true);
requestAnimationFrame(frame);
const option = (id, label) => new Option(label, id);
$("model").append(option(FALLBACK, FALLBACK.split("/")[1]));
models()
  .then((list) => {
    if (list.length)
      $("model").replaceChildren(
        ...list.map((m) =>
          option(
            m.id,
            `${m.name.replace(/^DeepSeek: /, "")} ($${+m.in.toFixed(2)} / $${+m.out.toFixed(2)})`,
          ),
        ),
      );
    const was = keep.get("model");
    if (list.some((m) => m.id === was)) $("model").value = was;
  })
  .catch(() => {});
new GLTFLoader().load(
  "robot.glb",
  (g) => {
    begin.gltf = g;
    $("wake").disabled = $("script").disabled = $("fresh").disabled = false;
  },
  undefined,
  () => alert("لم تُحمَّل الأجساد. أعد تحميل الصفحة."),
);
// For tests.
window.genesis = {
  camera,
  orbit,
  world,
  programs,
  computer,
  minds,
  begin,
  setView,
  fate,
  lights,
  eyes,
  THREE,
};
