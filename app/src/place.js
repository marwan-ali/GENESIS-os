// The office and everything in it. Any thing can be moved, hidden or broken,
// by those who work here and by whoever watches over them.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
export const ROOMS = {
  hall: { ar: "القاعة", box: [-10, 10, -6, 6] },
  kitchen: { ar: "غرفة الاستراحة", box: [-8.6, -3.4, -10.6, -6] },
  corridor: { ar: "الممر", box: [10, 22, -8.5, 0.75] },
};
const FLOORS = [
  [-10, 10, -6, 6],
  [-6.9, -5.1, -6.3, -5.9],
  [-8.6, -3.4, -10.6, -6.2],
  [9.9, 22, -0.75, 0.75],
  [20.5, 22, -8.5, 0.75],
];
const CELL = 0.2,
  X0 = -10.2,
  Z0 = -10.8,
  NX = 162,
  NZ = 86,
  BODY = 0.23;
const at = (x, z) =>
  Math.round((x - X0) / CELL) + Math.round((z - Z0) / CELL) * NX;
const spot = (i) => [X0 + (i % NX) * CELL, Z0 + Math.floor(i / NX) * CELL];
export const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Words for what a thing is good for, as those who look at it are told.
const GOOD = {
  coffee: "makes coffee",
  water: "cold water",
  vending: "snacks",
  fridge: "food inside",
  microwave: "heats food",
  seat: "you can sit on it",
  board: "you can write on it",
  copier: "prints and copies",
  food: "can be eaten",
  plant: "needs water",
  bin: "for rubbish, or for aiming at",
  pistol: "loaded",
  shelves: "old files",
  files: "drawers, things fit in",
  extinguisher: "can be taken off",
};
export class Place {
  constructor(scene) {
    this.scene = scene;
    this.things = new Map();
    this.people = new Map();
    this.heard = [];
    this.time = 0;
    this.light = { level: 1, color: "#ffffff" };
    this.materials = new Set();
    this.glow = { value: new THREE.Color(1, 1, 1) };
    this.falling = [];
  }
  on(f) {
    this.heard.push(f);
  }
  emit(type, data = {}) {
    for (const f of this.heard) f(type, data);
  }
  async load() {
    const [gltf, data, lit] = await Promise.all([
      loader.loadAsync("office/office.glb"),
      fetch("office/office.json").then((r) => r.json()),
      new THREE.TextureLoader().loadAsync("office/shell.jpg"),
    ]);
    lit.flipY = false;
    lit.colorSpace = THREE.SRGBColorSpace;
    this.height = data.H;
    this.walls = data.walls;
    const swap = new Map();
    const plain = (m, extra = {}) => {
      const key = m.name + JSON.stringify(Object.keys(extra));
      if (!swap.has(key)) {
        const n = new THREE.MeshBasicMaterial({
          name: m.name,
          map: m.map,
          vertexColors: true,
          ...(m.name.startsWith("leaf")
            ? { alphaTest: 0.5, side: THREE.DoubleSide }
            : {}),
          ...extra,
        });
        swap.set(key, this.dim(n));
      }
      return swap.get(key);
    };
    const nodes = [...gltf.scene.children],
      known = new Set(data.things.map((t) => t.id));
    // Blender numbers a name it has seen before.
    for (const n of nodes)
      if (!known.has(n.name) && known.has(n.name.replace(/_?\d{3}$/, "")))
        n.name = n.name.replace(/_?\d{3}$/, "");
    for (const n of nodes) {
      const big = n.name === "shell_big",
        shell = n.name.startsWith("shell");
      n.traverse((o) => {
        if (!o.isMesh) return;
        const white = n.name === "shell_light";
        if (!o.geometry.attributes.color)
          o.geometry.setAttribute("color", white$(o.geometry));
        o.material = plain(o.material, big ? { map: lit } : {});
      });
      if (shell) this.scene.add(n);
    }
    const shadow = blob();
    for (const d of data.things) {
      const mesh = nodes.find((n) => n.name === d.id);
      if (!mesh) continue;
      // Packed meshes carry their own offset, so the thing itself is a frame
      // around them, standing where the thing stands.
      const node = new THREE.Group();
      mesh.position.x -= d.at[0];
      mesh.position.y -= d.at[1];
      mesh.position.z -= d.at[2];
      node.add(mesh);
      const t = {
        ...d,
        node,
        home: [...d.at],
        turn: 0,
        q0: node.quaternion.clone(),
        broken: false,
        hidden: false,
      };
      t.low = d.mid[1] - d.at[1];
      if (d.at[1] < 0.3 && d.size[1] > 0.2 && d.id !== "pillar") {
        t.shade = new THREE.Mesh(shadow.g, shadow.m);
        t.shade.scale.set(d.size[0] * 1.45 + 0.15, 1, d.size[2] * 1.45 + 0.15);
        t.shade.renderOrder = 1;
        this.scene.add(t.shade);
      }
      node.userData.thing = t;
      node.traverse((o) => (o.userData.thing = t));
      this.scene.add(node);
      this.things.set(d.id, t);
      this.pose(t);
    }
    this.boards();
    this.grid();
  }
  // Every surface obeys the same lamp.
  dim(m) {
    m.onBeforeCompile = (s) => {
      s.uniforms.lamp = this.glow;
      s.fragmentShader = s.fragmentShader
        .replace("void main() {", "uniform vec3 lamp;\nvoid main() {")
        .replace(
          "#include <opaque_fragment>",
          "outgoingLight *= lamp;\n#include <opaque_fragment>",
        );
    };
    m.customProgramCacheKey = () => "lamp";
    return m;
  }
  boards() {
    const face = (id, w, h) => {
      const t = this.things.get(id),
        c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      map.flipY = false;
      map.anisotropy = 4;
      let mesh = t.node;
      t.node.traverse((o) => o.isMesh && (mesh = o));
      // Screens burn by themselves, paper needs the lamp.
      const m = new THREE.MeshBasicMaterial({ map });
      mesh.material = id.startsWith("screen") ? m : this.dim(m);
      t.canvas = c;
      t.map = map;
      return t;
    };
    const glass = new THREE.MeshBasicMaterial({
      color: "#e8fff2",
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
    });
    this.things
      .get("pane")
      .node.traverse((o) => o.isMesh && (o.material = glass));
    this.board = face("drawing", 1400, 700);
    this.award = face("month", 440, 560);
    for (let i = 1; i < 7; i++) face("screen_" + i, 1024, 640);
  }
  setLight(level = this.light.level, color = this.light.color) {
    const c = new THREE.Color(color);
    this.light = {
      level: Math.max(0, Math.min(1.3, +level)),
      color: "#" + c.getHexString(),
    };
    const k = 0.05 + this.light.level * 0.95;
    this.glow.value.set(c.r * k, c.g * k, c.b * k);
    this.dark = this.light.level < 0.12;
  }
  pose(t) {
    t.node.position.set(...t.at);
    t.node.quaternion.copy(t.q0);
    if (t.turn)
      t.node.quaternion.premultiply(
        new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          t.turn,
        ),
      );
    if (t.broken && !t.heldBy && !/^(screen|drawing|pane)/.test(t.id))
      t.node.quaternion.premultiply(
        new THREE.Quaternion().setFromEuler(
          t.at[1] < 0.1 && t.size[1] > 0.5
            ? new THREE.Euler(0, 0.3, 0.16)
            : new THREE.Euler(1.35, 0.4, 0.3),
        ),
      );
    t.node.visible = !t.hidden && !t.inside && !t.gone;
    if (t.shade) {
      t.shade.visible = t.node.visible && !t.heldBy;
      t.shade.position.set(
        t.at[0] + t.mid[0] - t.home[0],
        0.006,
        t.at[2] + t.mid[2] - t.home[2],
      );
    }
  }
  there(t) {
    return !!t && !t.hidden && !t.inside && !t.gone;
  }
  // ---- what can happen to a thing
  move(t, x, y, z) {
    t.at = [x, y, z];
    t.on = null;
    this.pose(t);
    if (t.solid.length) this.grid();
  }
  hide(t, v = true) {
    t.hidden = v;
    for (const o of this.parts(t)) ((o.hidden = v), this.pose(o));
    if (v) this.drop(t);
    this.pose(t);
    this.grid();
  }
  // A screen goes with its computer, the drawing with its board.
  parts(t) {
    const n = t.id.split("_")[1],
      ids = {
        computer: ["screen_" + n],
        board: ["drawing"],
        case: ["pane"],
      }[t.kind];
    return (ids || []).map((i) => this.things.get(i)).filter(Boolean);
  }
  // Whatever stood on it falls to the floor.
  drop(t) {
    for (const o of this.things.values()) {
      const over =
        o.on === t.id ||
        (t.kind === "desk" &&
          /^(computer|screen)_/.test(o.id) &&
          this.deskOf(t) === +o.id.split("_")[1]);
      if (!over || o.hidden || o.heldBy || o.inside) continue;
      o.on = null;
      if (o.at[1] > 0.1) this.falling.push({ t: o, v: 0 });
    }
  }
  deskOf(t) {
    return t.id === "manager_desk" ? 6 : +t.id.split("_")[1];
  }
  shatter(t, v = true) {
    if (t.broken === v) return;
    t.broken = v;
    if (v) this.drop(t);
    if (t.kind === "computer")
      for (const o of this.parts(t)) ((o.broken = v), (o.node.visible = !v));
    if (t.kind === "case" || t.kind === "glass") {
      const pane = this.things.get("pane");
      pane.broken = pane.gone = v;
      this.things.get("case").broken = false;
      this.pose(pane);
    }
    this.pose(t);
  }
  put(t, x, z, y = 0, on = null) {
    Object.assign(t, { heldBy: null, inside: null, on, turn: 0 });
    t.at = [x, y + (t.kind === "pistol" ? 0.02 : 0), z];
    this.pose(t);
    // A pistol lies down.
    if (t.kind === "pistol") {
      t.node.quaternion.premultiply(
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2)),
      );
      t.node.position.y = y + 0.03;
    }
  }
  // ---- where one may walk
  grid() {
    const g = (this.free = new Uint8Array(NX * NZ)),
      inside = (x, z) =>
        FLOORS.some(([a, b, c, d]) => x >= a && x <= b && z >= c && z <= d),
      solid = [];
    for (const t of this.things.values())
      if (t.solid.length && this.there(t)) {
        const dx = t.at[0] - t.home[0],
          dz = t.at[2] - t.home[2];
        for (const [a, b, c, d] of t.solid)
          solid.push([
            a + dx - BODY,
            b + dx + BODY,
            c + dz - BODY,
            d + dz + BODY,
          ]);
      }
    const r = BODY;
    for (let i = 0; i < g.length; i++) {
      const [x, z] = spot(i);
      if (
        inside(x - r, z - r) &&
        inside(x + r, z - r) &&
        inside(x - r, z + r) &&
        inside(x + r, z + r) &&
        !solid.some(([a, b, c, d]) => x > a && x < b && z > c && z < d)
      )
        g[i] = 1;
    }
    // Chairs can be squeezed past, but nobody prefers to.
    for (const t of this.things.values())
      if (t.kind === "seat" && this.there(t))
        for (let dx = -2; dx < 3; dx++)
          for (let dz = -2; dz < 3; dz++) {
            const i = at(t.at[0] + dx * CELL, t.at[2] + dz * CELL);
            if (g[i] === 1) g[i] = 2;
          }
  }
  open(x, z) {
    return !!this.free[at(x, z)];
  }
  nearest(x, z, r = 2.4, from) {
    let best = null,
      score = Infinity;
    const n = Math.ceil(r / CELL);
    for (let a = -n; a <= n; a++)
      for (let b = -n; b <= n; b++) {
        const px = x + a * CELL,
          pz = z + b * CELL,
          i = at(px, pz);
        if (!this.free[i]) continue;
        const [qx, qz] = spot(i),
          d = Math.hypot(qx - x, qz - z);
        if (d > r || this.roomAt(qx, qz) !== this.roomAt(x, z, 0.5)) continue;
        const s =
          d + (from ? Math.hypot(qx - from[0], qz - from[1]) * 0.12 : 0);
        if (s < score) ((score = s), (best = [qx, qz]));
      }
    return best;
  }
  roomAt(x, z, slack = 0) {
    for (const [id, { box }] of Object.entries(ROOMS))
      if (
        x >= box[0] - slack &&
        x <= box[1] + slack &&
        z >= box[2] - slack &&
        z <= box[3] + slack
      )
        if (
          id !== "corridor" ||
          FLOORS.slice(3).some(
            ([a, b, c, d]) =>
              x >= a - slack &&
              x <= b + slack &&
              z >= c - slack &&
              z <= d + slack,
          )
        )
          return id;
    return null;
  }
  // bodies: [x, z, r] to walk round
  path(from, to, bodies = []) {
    const s = at(...from),
      e = at(...to);
    const cost = new Map();
    for (const [x, z, r] of bodies) {
      const n = Math.ceil(r / CELL);
      for (let a = -n; a <= n; a++)
        for (let b = -n; b <= n; b++)
          if (Math.hypot(a, b) * CELL < r)
            cost.set(at(x + a * CELL, z + b * CELL), 9);
    }
    const g = new Float32Array(NX * NZ).fill(Infinity),
      back = new Int32Array(NX * NZ).fill(-1),
      heap = [[0, s]];
    const [ex, ez] = spot(e),
      guess = (i) => {
        const [x, z] = spot(i);
        return Math.hypot(x - ex, z - ez) / CELL;
      };
    const push = (v) => {
      heap.push(v);
      for (let i = heap.length - 1; i;) {
        const p = (i - 1) >> 1;
        if (heap[p][0] <= heap[i][0]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0],
        last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          let c = i * 2 + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[i][0] <= heap[c][0]) break;
          [heap[c], heap[i]] = [heap[i], heap[c]];
          i = c;
        }
      }
      return top;
    };
    g[s] = 0;
    while (heap.length) {
      const [, i] = pop();
      if (i === e) break;
      for (let a = -1; a < 2; a++)
        for (let b = -1; b < 2; b++) {
          if (!a && !b) continue;
          const j = i + a + b * NX;
          if (!this.free[j] && j !== e) continue;
          // Whoever stands inside a thing may step out, nobody cuts corners.
          if (a && b && (!this.free[i + a] || !this.free[i + b * NX])) continue;
          const c =
            g[i] +
            Math.hypot(a, b) +
            (this.free[j] === 2 ? 3 : 0) +
            (cost.get(j) || 0);
          if (c < g[j]) {
            g[j] = c;
            back[j] = i;
            push([c + guess(j), j]);
          }
        }
    }
    if (back[e] < 0 && s !== e) return null;
    const cells = [];
    for (let i = e; i >= 0 && i !== s; i = back[i]) cells.unshift(i);
    // Straight lines wherever nothing is in the way.
    const clear = (p, q) => {
      const n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.1);
      for (let k = 1; k < n; k++) {
        const i = at(
          p[0] + ((q[0] - p[0]) * k) / n,
          p[1] + ((q[1] - p[1]) * k) / n,
        );
        if (this.free[i] !== 1 || cost.has(i)) return false;
      }
      return true;
    };
    const way = [];
    let p = from,
      i = 0;
    while (i < cells.length) {
      let k = Math.min(cells.length - 1, i + 60);
      while (k > i && !clear(p, spot(cells[k]))) k--;
      way.push((p = spot(cells[k])));
      i = k + 1;
    }
    if (way.length && this.free[e]) way[way.length - 1] = [...to];
    return way;
  }
  // Is there air between two points? Only walls and tall things stop the eye.
  clear(a, b) {
    const ra = this.roomAt(a[0], a[2]),
      rb = this.roomAt(b[0], b[2], 0.3);
    if (ra !== rb) {
      // Through the openings only.
      const n = 40;
      for (let k = 1; k < n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n,
          z = a[2] + ((b[2] - a[2]) * k) / n;
        if (this.walls.some(([p, q, r, s]) => x > p && x < q && z > r && z < s))
          return false;
      }
    }
    return true;
  }
  good(t) {
    return t.broken ? "" : GOOD[t.kind] || "";
  }
  update(dt) {
    this.time += dt;
    this.falling = this.falling.filter((f) => {
      f.v += 9.8 * dt;
      f.t.at[1] = Math.max(0, f.t.at[1] - f.v * dt);
      this.pose(f.t);
      if (f.t.at[1] > 0) return true;
      const frail = /computer|mug|glass|food/.test(f.t.kind || "");
      if (frail && !f.t.broken) {
        this.shatter(f.t);
        this.emit("broken", { id: f.t.id });
      }
      this.emit("thud");
      return false;
    });
  }
}
const white$ = (g) => {
  const a = new Float32Array(g.attributes.position.count * 3).fill(1);
  return new THREE.BufferAttribute(a, 3);
};
// A soft patch of shade for whatever stands on the floor.
export function blob() {
  if (blob.made) return blob.made;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d"),
    d = x.createImageData(128, 128),
    f = (v) => {
      const k = Math.min(1, Math.max(0, (1 - Math.abs(v)) / 0.55));
      return k * k * (3 - 2 * k);
    };
  for (let i = 0; i < 128 * 128; i++)
    d.data[i * 4 + 3] =
      150 * f(((i % 128) - 63.5) / 64) * f((((i / 128) | 0) - 63.5) / 64);
  x.putImageData(d, 0, 0);
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  return (blob.made = {
    g,
    m: new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
      color: "#06180c",
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  });
}
