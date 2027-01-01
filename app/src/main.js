import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { World } from "./world.js";
import { furnish, light } from "./room.js";
import { Resident } from "./resident.js";
import { Programs } from "./programs.js";
import { Computer } from "./computer.js";
import { Mind } from "./mind.js";
import { DeepSeek, FALLBACK, Script, models } from "./provider.js";
import * as sound from "./sound.js";
import { DOING, deed, word } from "./arabic.js";
const $ = (id) => document.getElementById(id);
const CAST = [
  {
    id: "blue",
    color: "#4f86b8",
    position: [-1.95, 0.2, -1.75],
    yaw: Math.PI / 2,
    pitch: 0.8,
  },
  {
    id: "orange",
    color: "#d07a3c",
    position: [-1.95, 0.2, 1.75],
    yaw: Math.PI / 2,
    pitch: 1.2,
  },
  {
    id: "green",
    color: "#6f9a5b",
    position: [0.4, 0, -2.2],
    yaw: -Math.PI / 2,
    pitch: 1,
  },
  {
    id: "violet",
    color: "#8b6fb3",
    position: [2.3, 0, 1.3],
    yaw: Math.PI,
    pitch: 1.35,
  },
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
});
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
  if (kind === "did") tell(who, { did: text });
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
          (hit?.person?.id ||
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
      if (![...world.people.values()].some((p) => p.alive))
        notice("لم يبقَ أحد.");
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
      ["screen", "الشاشة"],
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
  $("pause").textContent = v ? "متابعة العرض" : "إيقاف";
  if (v) window.speechSynthesis?.cancel();
  else waiting.splice(0).forEach((f) => f());
}
const host = {
  ended: false,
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
function begin(provider, count) {
  for (const c of CAST.slice(0, count)) {
    const p = new Resident(world, begin.gltf, c);
    p.skinName = c.id;
    minds.push(new Mind({ person: p, world, computer, provider, eyes, host }));
  }
  $("start").hidden = true;
  $("ui").hidden = false;
  sound.unlock();
  setPaused(false);
  refresh();
  minds.forEach((m, i) =>
    setTimeout(() => m.live(), 1200 + i * 1700 + Math.random() * 900),
  );
}
$("start").onsubmit = (e) => {
  e.preventDefault();
  const key = keep.get("key") || $("key").value.trim();
  if (!key) return $("key").focus();
  budget = Math.max(0.01, +$("budget").value || 0.25);
  const stayed = keep.set("key", key);
  for (const id of ["count", "budget", "model"]) keep.set(id, $(id).value);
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
    +$("count").value,
  );
};
$("story").onclick = () => {
  const open = $("feed").hidden;
  $("feed").hidden = $("tools").hidden = !open;
  $("story").setAttribute("aria-pressed", open);
  $("feed").scrollTop = $("feed").scrollHeight;
};
$("pip").append(computer.canvas);
$("pip").onclick = () => setView("screen");
$("script").onclick = () => begin(new Script(), +$("count").value);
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
  if (!live || story.length === copied) return;
  if (keep.set("story", storyText())) copied = story.length;
}
setInterval(copyStory, 8000);
addEventListener("pagehide", copyStory);
function showKept() {
  const key = keep.get("key");
  $("kept").hidden = !key;
  $("ask").hidden = !!key;
  if (key) $("tail").textContent = "…" + key.slice(-4);
  $("last").hidden = !keep.get("story");
}
$("forget").onclick = () => {
  keep.set("key", null);
  showKept();
  $("key").focus();
};
$("last").onclick = () => download(keep.get("story"));
for (const id of ["count", "budget"]) $(id).value = keep.get(id) || $(id).value;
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
    burn = Math.max(0, burn - dt * 9);
    flash.intensity = burn * 30;
    $("clock").textContent = time(world.time);
  }
  lights.update();
  computer.draw();
  renderer.shadowMap.needsUpdate = frames % 3 === 0 || !!wanted.length;
  if (wanted.length) look(wanted.shift());
  let cam = camera;
  const p = world.people.get(view);
  if (p) {
    cam = eye;
    eye.aspect = camera.aspect;
    eye.fov = camera.aspect < 1 ? 88 : 66;
    aimEye(p);
    p.root.visible = false;
  } else if (view === "screen") {
    const c = world.things.get("computer");
    if (c) {
      const half = Math.tan(THREE.MathUtils.degToRad(25)),
        far = Math.max(0.3 / half, 0.43 / (half * camera.aspect));
      camera.fov = 50;
      camera.position.set(
        c.position[0] - far,
        c.position[1] + 0.09,
        c.position[2],
      );
      camera.lookAt(c.position[0], c.position[1] + 0.05, c.position[2]);
      camera.updateProjectionMatrix();
    }
  } else if (view === "follow" && world.people.size) follow(dt);
  else orbit.update();
  renderer.render(scene, cam);
  if (p) p.root.visible = true;
  eye.fov = 74;
  tags(cam, p);
  $("pip").hidden = !computer.user || view === "screen";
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
    el.hidden = q === own || view === "screen" || point.z > 1;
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
    $("wake").disabled = $("script").disabled = false;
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
  eyes,
  THREE,
};
