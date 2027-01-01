// The room as data: things, physics, people. Everything that changes reality
// (a hand, a bullet, a program) goes through create / change / remove.
import * as THREE from "three";
import * as CANNON from "cannon-es";
export const LIMIT = 140;
const SHAPES = ["box", "sphere", "cylinder", "cone", "torus", "text"];
const num = (v, min, max, name) => {
  if (!Number.isFinite(v)) throw Error(name + " must be a number");
  return Math.min(max, Math.max(min, v));
};
const vec = (v, min, max, name) => {
  if (!Array.isArray(v) || v.length !== 3)
    throw Error(name + " must be [x, y, z]");
  return v.map((x) => num(x, min, max, name));
};
const probe = new THREE.Color();
function color(v) {
  if (typeof v !== "string" || v.length > 30) throw Error("color must be text");
  const warn = console.warn;
  let bad = false;
  console.warn = () => (bad = true);
  probe.set("#000").set(v);
  console.warn = warn;
  if (bad) throw Error("unknown color " + v);
  return "#" + probe.getHexString();
}
function textTexture(text, ink) {
  const c = document.createElement("canvas"),
    g = c.getContext("2d");
  c.width = 1024;
  c.height = 256;
  g.fillStyle = ink;
  g.textAlign = "center";
  g.textBaseline = "middle";
  let s = 170;
  do g.font = "600 " + (s -= 8) + "px system-ui, sans-serif";
  while (g.measureText(text).width > 990 && s > 20);
  g.fillText(text, 512, 132);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function geometry(shape) {
  switch (shape) {
    case "sphere":
      return new THREE.SphereGeometry(0.5, 28, 18);
    case "cylinder":
      return new THREE.CylinderGeometry(0.5, 0.5, 1, 28);
    case "cone":
      return new THREE.ConeGeometry(0.5, 1, 28);
    case "torus":
      return new THREE.TorusGeometry(0.38, 0.12, 14, 36);
    case "text":
      return new THREE.PlaneGeometry(1, 1);
    default:
      return new THREE.BoxGeometry(1, 1, 1);
  }
}
export class World {
  constructor(scene) {
    this.scene = scene;
    this.things = new Map();
    this.people = new Map();
    this.listeners = new Set();
    this.time = 0;
    this.seq = 0;
    this.gravity = -9.8;
    this.physics = new CANNON.World({
      gravity: new CANNON.Vec3(0, this.gravity, 0),
    });
    this.physics.allowSleep = true;
    this.physics.defaultContactMaterial.friction = 0.5;
    this.physics.defaultContactMaterial.restitution = 0.25;
    this.ray = new THREE.Raycaster();
  }
  on(f) {
    this.listeners.add(f);
  }
  emit(type, data) {
    for (const f of this.listeners) f(type, data);
  }
  // Ready-made furniture brings its own visual; made things get a primitive.
  add(spec, visual) {
    const t = {
      id: spec.id,
      name: spec.name || spec.id,
      shape: spec.shape || "box",
      size: spec.size,
      position: spec.position,
      rotation: spec.rotation || [0, 0, 0],
      color: spec.color || "#b9b4aa",
      glow: 0,
      mass: spec.mass || 0,
      built: !!visual,
      solid: spec.solid !== false,
      holdable: spec.holdable ?? (spec.mass > 0 && spec.mass < 8),
      bullets: spec.bullets,
      broken: false,
      heldBy: null,
      text: spec.text,
    };
    t.base = [...t.size];
    t.mesh = visual || this.primitive(t);
    t.mesh.userData.thing = t.id;
    this.scene.add(t.mesh);
    this.things.set(t.id, t);
    this.embody(t);
    this.pose(t);
    return t;
  }
  primitive(t) {
    const text = t.shape === "text",
      m = text
        ? new THREE.MeshBasicMaterial({
            map: textTexture(t.text || t.name, t.color),
            transparent: true,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshStandardMaterial({ color: t.color, roughness: 0.55 });
    const mesh = new THREE.Mesh(geometry(t.shape), m);
    mesh.castShadow = mesh.receiveShadow = !text;
    return mesh;
  }
  embody(t) {
    if (t.body) this.physics.removeBody(t.body);
    t.body = null;
    if (!t.solid || t.shape === "text") return;
    const [x, y, z] = t.size,
      round =
        t.shape === "sphere" && Math.max(x, y, z) / Math.min(x, y, z) < 1.2;
    t.body = new CANNON.Body({
      mass: t.mass,
      shape: round
        ? new CANNON.Sphere(x / 2)
        : new CANNON.Box(new CANNON.Vec3(x / 2, y / 2, z / 2)),
      linearDamping: 0.08,
      angularDamping: round ? 0.35 : 0.15,
      allowSleep: true,
      sleepSpeedLimit: 0.12,
    });
    t.body.thing = t.id;
    this.physics.addBody(t.body);
  }
  pose(t) {
    t.mesh.position.fromArray(t.position);
    t.mesh.rotation.set(...t.rotation);
    if (t.built) t.mesh.scale.set(...t.size.map((v, i) => v / t.base[i]));
    else t.mesh.scale.set(...t.size);
    if (t.body) {
      t.body.position.set(...t.position);
      t.body.quaternion.copy(t.mesh.quaternion);
      t.body.velocity.setZero();
      t.body.angularVelocity.setZero();
      t.body.aabbNeedsUpdate = true;
      t.body.wakeUp();
    }
  }
  paint(t) {
    t.mesh.traverse((o) => {
      const m = o.material;
      if (!m || (t.built && !m.userData.tint)) return;
      if (t.shape === "text") {
        m.map.dispose();
        m.map = textTexture(t.text || t.name, t.color);
        return;
      }
      m.color.set(t.color);
      if (m.emissive) {
        m.emissive.set(t.color);
        m.emissiveIntensity = t.glow;
      }
    });
  }
  create(spec) {
    if (!spec || typeof spec !== "object") throw Error("create needs {…}");
    if (this.things.size >= LIMIT) throw Error("the room cannot hold more");
    const shape = spec.shape ?? "box";
    if (!SHAPES.includes(shape))
      throw Error("shape must be one of " + SHAPES.join(", "));
    const id = String(spec.id || "thing_" + ++this.seq).slice(0, 40);
    if (this.things.has(id) || this.people.has(id))
      throw Error(id + " already exists");
    const size =
      typeof spec.size === "number"
        ? [spec.size, spec.size, spec.size]
        : (spec.size ??
          (shape === "text" ? [1.6, 0.4, 0.02] : [0.4, 0.4, 0.4]));
    const t = this.add({
      id,
      name: String(spec.name || shape).slice(0, 40),
      shape,
      size: vec(size, 0.02, 40, "size"),
      position: vec(spec.position ?? [0, 1.5, 0], -60, 60, "position"),
      rotation: vec(spec.rotation ?? [0, 0, 0], -1e4, 1e4, "rotation"),
      color: color(spec.color ?? "#d8d2c4"),
      mass: num(spec.mass ?? 1, 0, 1000, "mass"),
      solid: spec.solid,
      text: spec.text == null ? undefined : String(spec.text).slice(0, 80),
    });
    if (spec.glow) this.change(id, { glow: spec.glow });
    this.emit("appeared", { id, name: t.name });
    return id;
  }
  // "the Mug" and "mug" are the same thing to whoever writes.
  resolve(v) {
    const n = String(v).toLowerCase();
    if (this.things.has(v) || this.people.has(v)) return v;
    for (const t of this.things.values())
      if (t.id.toLowerCase() === n || t.name.toLowerCase() === n) return t.id;
    return v;
  }
  change(id, patch) {
    id = this.resolve(id);
    if (!patch || typeof patch !== "object") throw Error("change needs {…}");
    const person = this.people.get(id);
    if (person) return person.alter(patch, { num, vec, color });
    const t = this.things.get(id);
    if (!t) throw Error("there is no " + id);
    // Check everything before touching anything.
    const next = {};
    if (patch.size !== undefined)
      next.size = vec(
        typeof patch.size === "number"
          ? [patch.size, patch.size, patch.size]
          : patch.size,
        0.02,
        40,
        "size",
      );
    if (patch.position !== undefined)
      next.position = vec(patch.position, -60, 60, "position");
    if (patch.rotation !== undefined)
      next.rotation = vec(patch.rotation, -1e4, 1e4, "rotation");
    if (patch.color !== undefined) next.color = color(patch.color);
    if (patch.glow !== undefined) next.glow = num(+patch.glow, 0, 5, "glow");
    if (patch.mass !== undefined) next.mass = num(patch.mass, 0, 1000, "mass");
    if (patch.name !== undefined) next.name = String(patch.name).slice(0, 40);
    if (patch.text !== undefined) next.text = String(patch.text).slice(0, 80);
    if (patch.solid !== undefined) next.solid = !!patch.solid;
    if (patch.bullets !== undefined && t.bullets !== undefined)
      next.bullets = Math.round(num(patch.bullets, 0, 99, "bullets"));
    if (patch.broken !== undefined) next.broken = !!patch.broken;
    const force =
      patch.push === undefined ? null : vec(patch.push, -40, 40, "push");
    if (!next.position && !t.heldBy) this.read(t);
    Object.assign(t, next);
    if (next.mass !== undefined) t.holdable = t.mass > 0 && t.mass < 8;
    if (next.size || next.mass !== undefined || next.solid !== undefined)
      this.embody(t);
    if (
      next.size ||
      next.position ||
      next.rotation ||
      next.mass !== undefined ||
      next.solid !== undefined
    )
      this.pose(t);
    if (next.color || next.glow !== undefined || next.text) this.paint(t);
    if (force && t.body?.mass) {
      t.body.wakeUp();
      t.body.velocity.set(...force);
    }
    if (next.broken !== undefined)
      this.emit("broken", { id, broken: t.broken });
  }
  remove(id) {
    id = this.resolve(id);
    if (this.people.has(id)) throw Error("a person cannot be removed");
    const t = this.things.get(id);
    if (!t) throw Error("there is no " + id);
    // Without these two nothing here would mean anything.
    if (id === "computer" || id === "pistol")
      throw Error(`the ${id} flickers, and stays`);
    this.drop(t);
    this.emit("vanished", { id, name: t.name });
  }
  drop(t) {
    if (t.heldBy) this.people.get(t.heldBy).holding = null;
    if (t.body) this.physics.removeBody(t.body);
    this.scene.remove(t.mesh);
    t.mesh.traverse((o) => {
      if (!t.built) o.geometry?.dispose();
      o.material?.map?.dispose?.();
    });
    this.things.delete(t.id);
  }
  setGravity(g) {
    this.gravity = num(g, -40, 40, "gravity");
    this.physics.gravity.set(0, this.gravity, 0);
    for (const b of this.physics.bodies) b.wakeUp();
  }
  // Physics -> data
  read(t) {
    if (!t.body || !t.mass || t.heldBy) return;
    const p = t.body.position;
    t.position = [p.x, p.y, p.z];
    t.mesh.position.copy(p);
    t.mesh.quaternion.copy(t.body.quaternion);
    t.rotation = [t.mesh.rotation.x, t.mesh.rotation.y, t.mesh.rotation.z];
  }
  step(dt) {
    this.time += dt;
    this.physics.step(1 / 60, dt, 4);
    for (const t of this.things.values()) {
      if (!t.body || !t.mass || t.heldBy) continue;
      if (t.body.sleepState === CANNON.Body.SLEEPING) continue;
      this.read(t);
      // Whatever leaves comes back. Nobody explains it.
      if (Math.abs(t.position[1]) > 25) {
        t.position = [0, 2.3, 0];
        this.pose(t);
      }
    }
  }
  hold(t, person) {
    t.heldBy = person.id;
    if (t.body) this.physics.removeBody(t.body);
    t.body = null;
  }
  release(t, position, velocity = [0, 0, 0]) {
    t.heldBy = null;
    t.position = position;
    this.embody(t);
    this.pose(t);
    t.body?.velocity.set(...velocity);
  }
  box(t) {
    // World-aligned extent, good enough for walking and standing.
    const m = t.mesh.matrixWorld.elements,
      s = t.base && t.built ? t.base : [1, 1, 1];
    t.mesh.updateMatrixWorld();
    const half = [0, 1, 2].map(
      (r) =>
        (Math.abs(m[r]) * s[0] +
          Math.abs(m[r + 4]) * s[1] +
          Math.abs(m[r + 8]) * s[2]) /
        2,
    );
    return { c: [m[12], m[13], m[14]], h: half };
  }
  ground(x, z, y) {
    let best = -Infinity;
    for (const t of this.things.values()) {
      if (!t.solid || t.heldBy || t.shape === "text") continue;
      if (t.mass && t.mass < 20 && t.size[1] < 0.5) continue;
      const { c, h } = this.box(t);
      if (Math.abs(x - c[0]) > h[0] || Math.abs(z - c[2]) > h[2]) continue;
      const top = c[1] + h[1];
      if (top <= y + 0.42 && top > best) best = top;
    }
    return best;
  }
  obstacles(y, skip = []) {
    const out = [];
    for (const t of this.things.values()) {
      if (!t.solid || t.heldBy || t.shape === "text" || skip.includes(t.id))
        continue;
      if (t.mass && t.mass < 4) continue;
      const { c, h } = this.box(t);
      if (c[1] + h[1] < y + 0.3 || c[1] - h[1] > y + 1.5) continue;
      out.push([c[0] - h[0], c[0] + h[0], c[2] - h[2], c[2] + h[2]]);
    }
    return out;
  }
  // A* on a 20 cm grid. Returns points, ending as near to the goal as possible.
  path(from, to, y, skip, bodies = []) {
    const R = 0.27,
      C = 0.2,
      N = 90,
      half = N / 2;
    const obs = [...this.obstacles(y, skip), ...bodies];
    const cell = (v) => Math.round(v / C) + half,
      at = (i) => (i - half) * C;
    const blocked = new Uint8Array(N * N);
    for (const [x0, x1, z0, z1] of obs)
      for (
        let i = Math.max(0, Math.ceil((x0 - R) / C) + half);
        i <= Math.min(N - 1, Math.floor((x1 + R) / C) + half);
        i++
      )
        for (
          let k = Math.max(0, Math.ceil((z0 - R) / C) + half);
          k <= Math.min(N - 1, Math.floor((z1 + R) / C) + half);
          k++
        )
          blocked[k * N + i] = 1;
    // No path leads over an edge. Who means to step off still can: the last
    // step goes straight to where they want to be.
    const firm = new Int8Array(N * N);
    const closedOff = (n) => {
      if (!firm[n])
        firm[n] =
          this.ground(at(n % N), at(Math.floor(n / N)), y) > y - 1 ? 1 : -1;
      return blocked[n] || firm[n] < 0;
    };
    const clamp = (v) => Math.max(0, Math.min(N - 1, v));
    const sx = clamp(cell(from[0])),
      sz = clamp(cell(from[1])),
      gx = clamp(cell(to[0])),
      gz = clamp(cell(to[1]));
    const g = new Float32Array(N * N).fill(Infinity),
      prev = new Int32Array(N * N).fill(-1),
      closed = new Uint8Array(N * N),
      h = (i) => Math.hypot((i % N) - gx, Math.floor(i / N) - gz),
      start = sz * N + sx,
      open = [[h(start), start]];
    g[start] = 0;
    let best = start;
    while (open.length) {
      let m = 0;
      for (let i = 1; i < open.length; i++) if (open[i][0] < open[m][0]) m = i;
      const [, cur] = open.splice(m, 1)[0];
      if (closed[cur]) continue;
      closed[cur] = 1;
      if (h(cur) < h(best)) best = cur;
      if (h(cur) < 1) break;
      const cx = cur % N,
        cz = Math.floor(cur / N);
      for (let dx = -1; dx < 2; dx++)
        for (let dz = -1; dz < 2; dz++) {
          const x = cx + dx,
            z = cz + dz,
            n = z * N + x;
          if ((!dx && !dz) || x < 0 || z < 0 || x >= N || z >= N || closed[n])
            continue;
          // Starting inside furniture (a bed) must still allow getting out.
          if (closedOff(n) && !closedOff(cur)) continue;
          if (
            dx &&
            dz &&
            !closedOff(cur) &&
            (closedOff(cz * N + x) || closedOff(z * N + cx))
          )
            continue;
          const d = g[cur] + Math.hypot(dx, dz) * (closedOff(n) ? 4 : 1);
          if (d < g[n]) {
            g[n] = d;
            prev[n] = cur;
            open.push([d + h(n), n]);
          }
        }
    }
    const out = [];
    for (let i = best; i !== start && i >= 0; i = prev[i])
      out.unshift([at(i % N), at(Math.floor(i / N))]);
    return out;
  }
  // First thing or person on a line.
  trace(from, dir, ignore) {
    this.ray.set(from, dir);
    this.ray.far = 60;
    const meshes = [...this.things.values()]
      .filter((t) => !t.heldBy && t.shape !== "text" && t.mesh.visible)
      .map((t) => t.mesh);
    let hit = this.ray.intersectObjects(meshes, true)[0],
      out = null;
    if (hit) {
      let o = hit.object;
      while (o && !o.userData.thing) o = o.parent;
      out = {
        thing: this.things.get(o.userData.thing),
        point: hit.point,
        distance: hit.distance,
        normal: hit.face?.normal
          .clone()
          .transformDirection(hit.object.matrixWorld),
      };
    }
    const b = new THREE.Box3(),
      p = new THREE.Vector3();
    for (const person of this.people.values()) {
      if (person === ignore) continue;
      person.bounds(b);
      if (this.ray.ray.intersectBox(b, p)) {
        const distance = p.distanceTo(from);
        if (!out || distance < out.distance)
          out = { person, point: p.clone(), distance };
      }
    }
    return out;
  }
  snapshot() {
    const things = {};
    const r = (a) => a.map((v) => Math.round(v * 1000) / 1000);
    for (const t of this.things.values())
      things[t.id] = {
        id: t.id,
        name: t.name,
        shape: t.shape,
        size: r(t.size),
        position: r(t.position),
        rotation: r(t.rotation),
        color: t.color,
        glow: t.glow,
        mass: t.mass,
        ...(t.bullets === undefined ? {} : { bullets: t.bullets }),
        ...(t.broken ? { broken: true } : {}),
        ...(t.heldBy ? { heldBy: t.heldBy } : {}),
      };
    const people = {};
    for (const p of this.people.values()) people[p.id] = p.data();
    return { things, people, time: this.time, gravity: this.gravity };
  }
}
