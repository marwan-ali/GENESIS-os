// A body. It can wake, walk, hold, aim, sit, speak, be hurt and die.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { SIZE } from "./room.js";
const V = () => new THREE.Vector3(),
  up = new THREE.Vector3(0, 1, 0);
const HEIGHT = 1.62;
const turnBetween = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const GESTURES = {
  wave: "Wave",
  nod: "Yes",
  shake: "No",
  dance: "Dance",
  jump: "Jump",
  thumbs_up: "ThumbsUp",
  punch: "Punch",
};
export class Resident {
  constructor(world, gltf, { id, color, position, yaw }) {
    Object.assign(this, { world, id, color, yaw });
    this.pos = new THREE.Vector3(...position);
    this.scale = 1;
    this.health = 100;
    this.name = null;
    this.vy = 0;
    this.holding = null;
    this.posture = "lying";
    this.seat = null;
    this.jobs = new Set();
    this.look = null;
    this.headYaw = 0;
    this.pitch = 0;
    this.aim = null;
    this.armed = 0;
    this.talk = 0;
    this.twisted = new Map();
    this.model = clone(gltf.scene);
    const box = new THREE.Box3().setFromObject(gltf.scene);
    this.unit = HEIGHT / (box.max.y - box.min.y);
    this.root = new THREE.Group();
    this.root.add(this.model);
    world.scene.add(this.root);
    this.skin = [];
    this.bones = {};
    this.model.traverse((o) => {
      if (o.isBone) this.bones[o.name] ??= o;
      if (!o.isMesh) return;
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      o.material = o.material.clone();
      o.material.metalness = 0.1;
      o.material.roughness = 0.62;
      if (o.material.name === "Main") this.skin.push(o.material);
      if (o.material.name === "Grey") o.material.color.set("#3a3937");
      if (o.morphTargetDictionary) this.mask = o;
    });
    this.skin.forEach((m) => m.color.set(color));
    this.mixer = new THREE.AnimationMixer(this.model);
    this.clips = {};
    for (const c of gltf.animations)
      this.clips[c.name] = this.mixer.clipAction(c);
    this.fall(true);
    world.people.set(id, this);
    this.place();
  }
  restore(d) {
    this.scale = d.scale;
    this.health = d.health;
    this.died = d.died;
    this.posture = d.posture;
    if (!this.alive || d.posture === "lying") return;
    if (d.posture === "sitting") {
      this.seat = d.seat;
      const a = this.play("Sitting", { once: true, fade: 0 });
      a.time = a.getClip().duration - 0.001;
    } else this.play("Idle", { fade: 0 });
  }
  // Taken away for good.
  leave() {
    this.interrupt("gone");
    this.world.people.delete(this.id);
    this.world.scene.remove(this.root);
  }
  get alive() {
    return this.health > 0;
  }
  // ---- animation
  play(name, { once = false, fade = 0.25, speed = 1, from } = {}) {
    const a = this.clips[name];
    if (this.current === a && !once) return a;
    a.reset();
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    a.timeScale = speed;
    if (from !== undefined) a.time = from;
    a.enabled = true;
    a.setEffectiveWeight(1).play();
    if (this.current && this.current !== a)
      this.current.crossFadeTo(a, fade, false);
    this.current = a;
    return a;
  }
  fall(still) {
    const a = this.play("Death", { once: true, fade: 0.15 });
    if (still) a.time = a.getClip().duration - 0.001;
  }
  feel(name, v = 0.9) {
    if (!this.mask) return;
    const d = this.mask.morphTargetDictionary;
    for (const k in d)
      this.mask.morphTargetInfluences[d[k]] = k === name ? v : 0;
  }
  // ---- time
  until(step) {
    return new Promise((ok, fail) => {
      const job = { step, ok, fail };
      this.jobs.add(job);
    });
  }
  interrupt(why = "you are interrupted") {
    for (const j of [...this.jobs]) {
      this.jobs.delete(j);
      j.fail(Error(why));
    }
  }
  pause(s) {
    let t = 0;
    return this.until((dt) => (t += dt) >= s);
  }
  async wake() {
    const a = this.clips.Death,
      d = a.getClip().duration;
    a.reset();
    a.setLoop(THREE.LoopOnce);
    a.clampWhenFinished = true;
    a.time = d;
    a.timeScale = -0.55;
    a.play();
    this.current = a;
    await this.pause(d / 0.55);
    this.posture = "standing";
    this.play("Idle", { fade: 0.4 });
  }
  async stand() {
    if (this.posture === "lying") return this.wake();
    if (this.posture === "sitting") {
      this.play("Standing", { once: true });
      this.seat = null;
      this.onLeave?.();
      await this.pause(0.7);
      this.posture = "standing";
      this.play("Idle");
    }
  }
  // ---- moving
  async walk(x, z, stop = 0.1, skip = []) {
    await this.stand();
    const near = () => Math.hypot(x - this.pos.x, z - this.pos.z);
    if (near() <= stop) return true;
    const path = this.world.path(
      [this.pos.x, this.pos.z],
      [x, z],
      this.pos.y,
      skip,
      // Around whoever stands in between.
      [...this.world.people.values()]
        .filter((o) => o !== this && o.alive && o.posture !== "lying")
        .map(({ pos }) => [
          pos.x - 0.25,
          pos.x + 0.25,
          pos.z - 0.25,
          pos.z + 0.25,
        ]),
    );
    path.push([x, z]);
    this.play("Walking", { speed: 1.05 });
    // Counted by ground gained, not by movement: someone in the way pushes
    // back, and a body could tread there forever.
    let time = 0,
      idle = 0,
      best = Infinity;
    const rest = () => {
      let d = 0,
        [x, z] = [this.pos.x, this.pos.z];
      for (const [a, b] of path) {
        d += Math.hypot(a - x, b - z);
        [x, z] = [a, b];
      }
      return d;
    };
    try {
      await this.until((dt) => {
        if (near() <= stop) return true;
        while (
          path.length > 1 &&
          Math.hypot(path[0][0] - this.pos.x, path[0][1] - this.pos.z) < 0.16
        )
          path.shift();
        const [tx, tz] = path[0],
          want = Math.atan2(tx - this.pos.x, tz - this.pos.z),
          off = turnBetween(this.yaw, want);
        this.yaw += THREE.MathUtils.clamp(off, -5 * dt, 5 * dt);
        const v =
            1.15 * Math.sqrt(this.scale) * Math.max(0, Math.cos(off)) * dt,
          d = Math.hypot(tx - this.pos.x, tz - this.pos.z);
        if (d < 0.03 && path.length === 1) return true;
        this.move(
          Math.sin(want) * Math.min(v, d),
          Math.cos(want) * Math.min(v, d),
          skip,
        );
        const left = rest();
        if (left < best - 0.04 || Math.abs(off) > 0.5) {
          best = Math.min(best, left);
          idle = 0;
        } else idle += dt;
        return idle > 0.9 || (time += dt) > 25;
      });
    } finally {
      if (this.alive && this.posture === "standing") this.play("Idle");
    }
    return near() <= stop + 0.25;
  }
  move(dx, dz, skip) {
    const r = 0.22 * this.scale,
      obs = this.world.obstacles(this.pos.y, skip),
      within = (o, x, z) =>
        x > o[0] - r && x < o[1] + r && z > o[2] - r && z < o[3] + r;
    // Already inside one thing, a body may leave it, never enter another: that
    // is how someone once went through the desk and then through the wall.
    const ahead = obs.filter((o) => !within(o, this.pos.x, this.pos.z)),
      open = (x, z) => !ahead.some((o) => within(o, x, z));
    if (open(this.pos.x + dx, this.pos.z)) this.pos.x += dx;
    if (open(this.pos.x, this.pos.z + dz)) this.pos.z += dz;
  }
  // Two bodies never share one place: whoever stands gives way.
  part(dt) {
    if (!this.alive || this.posture !== "standing") return;
    for (const o of this.world.people.values()) {
      if (o === this || !o.alive || Math.abs(o.pos.y - this.pos.y) > 1)
        continue;
      let x = this.pos.x - o.pos.x,
        z = this.pos.z - o.pos.z,
        d = Math.hypot(x, z);
      const room = 0.36 * (this.scale + o.scale);
      if (d >= room) continue;
      if (d < 0.01) {
        // Exactly inside each other: each picks its own side.
        const a = this.id < o.id ? 0.7 : 0.7 + Math.PI;
        [x, z, d] = [Math.sin(a), Math.cos(a), 1];
      }
      const s = Math.min(1.5 * dt, room) / d,
        g = this.world.ground(
          this.pos.x + x * s,
          this.pos.z + z * s,
          this.pos.y,
        );
      if (g > this.pos.y - 1) this.move(x * s, z * s);
    }
  }
  async face(x, z) {
    if (this.posture === "lying") await this.wake();
    const want = Math.atan2(x - this.pos.x, z - this.pos.z);
    if (
      this.posture === "sitting" &&
      Math.abs(turnBetween(this.yaw, want)) < 1.3
    )
      return;
    await this.stand();
    await this.until((dt) => {
      const off = turnBetween(this.yaw, want);
      this.yaw += THREE.MathUtils.clamp(off, -4 * dt, 4 * dt);
      return Math.abs(off) < 0.04;
    });
  }
  async turn(degrees) {
    const a = this.yaw - THREE.MathUtils.degToRad(degrees);
    this.look = null;
    await this.face(this.pos.x + Math.sin(a), this.pos.z + Math.cos(a));
  }
  async gesture(kind) {
    const clip = GESTURES[kind];
    if (!clip) throw Error("no such gesture");
    await this.stand();
    const a = this.play(clip, { once: true });
    await this.pause(Math.min(3.2, a.getClip().duration));
    this.play("Idle");
  }
  async sit(seat) {
    await this.stand();
    if (seat) {
      const from = this.pos.clone();
      let k = 0;
      const y = seat.yaw,
        to = new THREE.Vector3(seat.x, this.pos.y, seat.z);
      await this.until((dt) => {
        k = Math.min(1, k + dt * 1.8);
        this.yaw += turnBetween(this.yaw, y) * Math.min(1, dt * 7);
        this.pos.lerpVectors(from, to, k);
        return k === 1;
      });
      this.yaw = y;
      this.seat = seat;
    }
    this.posture = "sitting";
    this.play("Sitting", { once: true });
    await this.pause(0.8);
  }
  async lie() {
    await this.stand();
    this.posture = "lying";
    this.fall();
    await this.pause(1);
  }
  // ---- hands
  reach() {
    return 1.5 * Math.max(1, this.scale);
  }
  async take(t) {
    const r = this.reach();
    await this.walk(t.position[0], t.position[2], r * 0.8);
    if (t.heldBy) throw Error("someone else has it");
    if (!this.world.things.has(t.id)) throw Error("it is gone");
    if (
      Math.hypot(t.position[0] - this.pos.x, t.position[2] - this.pos.z) >
      r + 0.3
    )
      throw Error("could not reach it");
    if (!t.holdable) throw Error("it is too heavy to lift");
    await this.face(t.position[0], t.position[2]);
    if (this.holding) this.put();
    this.aim = new THREE.Vector3(...t.position);
    await this.pause(0.45);
    if (t.heldBy) throw Error("someone else took it first");
    this.world.hold(t, this);
    this.holding = t;
    this.aim = null;
  }
  put(velocity, on) {
    const t = this.holding;
    if (!t) throw Error("your hands are empty");
    this.holding = null;
    const f = this.forward(),
      reach = velocity ? 0.5 : 0.55;
    let x = this.pos.x + f.x * reach,
      z = this.pos.z + f.z * reach;
    if (on) {
      // The nearest spot that is well inside the surface.
      const { c, h } = this.world.box(on),
        near = (v, i) =>
          THREE.MathUtils.clamp(v, c[i] - h[i] * 0.55, c[i] + h[i] * 0.55);
      x = near(this.pos.x, 0);
      z = near(this.pos.z, 2);
    }
    const g = on
      ? on.position[1] + on.size[1] / 2
      : this.world.ground(x, z, this.pos.y);
    const y = velocity
      ? this.pos.y + 1.2 * this.scale
      : (Number.isFinite(g) ? g : this.pos.y) + t.size[1] / 2 + 0.03;
    t.mesh.getObjectByName("model")?.rotation.set(0, Math.PI / 2, Math.PI / 2);
    t.rotation = [0, this.yaw, 0];
    this.world.release(t, [x, y, z], velocity);
    return t;
  }
  async throw(point) {
    if (!this.holding) throw Error("your hands are empty");
    await this.face(point.x, point.z);
    this.play("Punch", { once: true, fade: 0.1 });
    await this.pause(0.25);
    const d = point.clone().sub(this.pos),
      flat = Math.hypot(d.x, d.z),
      v = Math.min(11, 4 + flat * 1.3),
      t = flat / v;
    this.put([(d.x / flat) * v, (d.y - 1.2) / t + 4.9 * t, (d.z / flat) * v]);
    await this.pause(0.4);
    this.play("Idle");
  }
  async shoot(target) {
    const gun = this.holding,
      w = this.world;
    const self = target === this;
    const point = () =>
      self
        ? this.eye().add(new THREE.Vector3(0, 0.12 * this.scale, 0))
        : target.pos
          ? target.pos
              .clone()
              .add(
                new THREE.Vector3(
                  0,
                  (target.posture === "lying" ? 0.2 : 0.95) * target.scale,
                  0,
                ),
              )
          : target.isVector3
            ? target
            : new THREE.Vector3(...target.position);
    this.look = self ? null : target;
    if (!self) await this.face(point().x, point().z);
    this.aim = point();
    // Long enough for the other one to speak.
    if (self) await this.pause(1.6);
    await this.until(() => {
      this.aim = point();
      return this.armed > 0.97;
    });
    if (this.holding !== gun) return "it is not in your hand";
    if (!(gun.bullets > 0)) {
      this.aim = null;
      w.emit("click", { by: this.id });
      return "it only clicks";
    }
    w.change(gun.id, { bullets: gun.bullets - 1 });
    const from = this.hand().add(
        this.aim.clone().sub(this.hand()).normalize().multiplyScalar(0.16),
      ),
      dir = this.aim.clone().sub(from).normalize();
    dir.x += (Math.random() - 0.5) * 0.05;
    dir.y += (Math.random() - 0.5) * 0.04;
    dir.z += (Math.random() - 0.5) * 0.05;
    const hit = self
      ? { person: this, point: this.eye() }
      : w.trace(from, dir.normalize(), this);
    w.emit("shot", { by: this.id, from, dir, hit });
    if (self) return "";
    this.kick = 1;
    await this.pause(0.55);
    this.aim = null;
    if (!hit) return "it fires into nothing";
    return (
      "it fires. " +
      (hit.person
        ? hit.person.id + " is hit"
        : "the " + hit.thing.name + " is hit")
    );
  }
  hurt(amount, by) {
    if (!this.alive) return;
    this.health = Math.max(this.world.undying ? 1 : 0, this.health - amount);
    this.world.emit("hurt", { id: this.id, by, health: this.health });
    this.feel("Sad", 1);
    if (this.health) return;
    this.die(by);
  }
  die(killer) {
    if (this.world.undying) return;
    this.health = 0;
    this.died = this.world.time;
    this.aim = this.look = null;
    this.interrupt("dead");
    this.onLeave?.();
    this.seat = null;
    if (this.holding) this.put();
    this.posture = "lying";
    this.fall();
    this.world.emit("death", { id: this.id, killer });
  }
  // ---- senses
  forward() {
    return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }
  hand() {
    return (this.bones.Palm2R || this.bones.LowerArmR).getWorldPosition(V());
  }
  eye() {
    const e = this.bones.Head.getWorldPosition(V());
    if (this.posture !== "lying") e.y += 0.2 * this.scale;
    else e.y = Math.max(e.y, this.pos.y + 0.25);
    return e;
  }
  sight() {
    const a = this.yaw + this.headYaw;
    if (this.posture === "lying") {
      // On its back: mostly ceiling.
      return new THREE.Vector3(
        Math.sin(a) * 0.5,
        0.85,
        Math.cos(a) * 0.5,
      ).normalize();
    }
    const c = Math.cos(this.pitch);
    return new THREE.Vector3(
      Math.sin(a) * c,
      Math.sin(this.pitch),
      Math.cos(a) * c,
    );
  }
  bounds(b) {
    const r = 0.25 * this.scale,
      h =
        (this.posture === "lying"
          ? 0.4
          : this.posture === "sitting"
            ? 1.25
            : 1.6) * this.scale;
    const wide = this.posture === "lying" ? 0.6 * this.scale : r;
    b.min.set(this.pos.x - wide, this.pos.y, this.pos.z - wide);
    b.max.set(this.pos.x + wide, this.pos.y + h, this.pos.z + wide);
    return b;
  }
  data() {
    const r = (v) => Math.round(v * 1000) / 1000;
    return {
      id: this.id,
      position: [r(this.pos.x), r(this.pos.y), r(this.pos.z)],
      size: this.scale,
      color: this.color,
      health: this.health,
      alive: this.alive,
      ...(this.holding ? { holding: this.holding.id } : {}),
    };
  }
  // Reality does not stop at the skin.
  alter(patch, { num, vec, color }) {
    const next = {};
    if (patch.position !== undefined)
      next.position = vec(patch.position, -60, 60, "position");
    if (patch.size !== undefined) next.size = num(patch.size, 0.15, 5, "size");
    if (patch.color !== undefined) next.color = color(patch.color);
    if (patch.health !== undefined)
      next.health = num(patch.health, 0, 100, "health");
    if (next.position) {
      if (this.posture === "sitting") {
        this.seat = null;
        this.posture = "standing";
        this.onLeave?.();
        this.play("Idle");
      }
      this.pos.set(...next.position);
      this.vy = 0;
      this.interrupt("everything jumps");
    }
    if (next.size) this.scale = next.size;
    if (next.color) {
      this.color = next.color;
      this.skin.forEach((m) => m.color.set(next.color));
    }
    if (next.health !== undefined) {
      const was = this.alive;
      if (next.health === 0 && was) this.die();
      else {
        this.health = next.health;
        if (!was && next.health) this.world.emit("revived", { id: this.id });
      }
    }
    if (Object.keys(next).length)
      this.world.emit("altered", { id: this.id, what: Object.keys(next) });
  }
  // ---- every frame
  update(dt) {
    for (const j of [...this.jobs]) {
      if (!this.jobs.has(j)) continue;
      let done;
      try {
        done = j.step(dt);
      } catch (e) {
        this.jobs.delete(j);
        j.fail(e);
        continue;
      }
      if (done) {
        this.jobs.delete(j);
        j.ok();
      }
    }
    this.part(dt);
    if (!this.seat) {
      const w = this.world,
        g = w.ground(this.pos.x, this.pos.z, this.pos.y);
      this.vy += w.gravity * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= g && this.vy <= 0) {
        this.pos.y =
          this.pos.y < g - 0.02 ? Math.min(g, this.pos.y + dt * 3 + 0.02) : g;
        this.vy = 0;
      }
      const roof = w.things.get("ceiling");
      if (roof && this.vy > 0) {
        const top = roof.position[1] - roof.size[1] / 2 - 1.65 * this.scale;
        if (this.pos.y > top && this.pos.y < roof.position[1]) {
          this.pos.y = Math.max(top, g);
          this.vy = 0;
        }
      }
      if (Math.abs(this.pos.y) > 25) {
        this.pos.set(0, SIZE.y - 1.7, 0.4);
        this.vy = 0;
        this.world.emit("returned", { id: this.id });
      }
    }
    if (this.posture === "lying") {
      // A fallen body is long: slide it off the wall behind its head.
      const from = this.pos.clone().setY(this.pos.y + 0.3 * this.scale),
        hit = this.world.trace(from, this.forward().negate(), this);
      if (hit?.thing && !hit.thing.mass && hit.distance < 1.95 * this.scale)
        this.pos.addScaledVector(
          this.forward(),
          Math.min(2 * dt, 1.95 * this.scale - hit.distance),
        );
    }
    // Head follows attention.
    let yaw = 0,
      pitch = 0;
    if (this.look && this.alive) {
      const p = this.look.pos
        ? this.look.eye()
        : this.look.isVector3
          ? this.look
          : new THREE.Vector3(...this.look.position);
      const e = this.pos.clone();
      e.y += (this.posture === "sitting" ? 1.1 : 1.35) * this.scale;
      yaw = THREE.MathUtils.clamp(
        turnBetween(this.yaw, Math.atan2(p.x - e.x, p.z - e.z)),
        -1.1,
        1.1,
      );
      pitch = THREE.MathUtils.clamp(
        Math.atan2(p.y - e.y, Math.hypot(p.x - e.x, p.z - e.z)),
        -0.9,
        0.9,
      );
    }
    const k = Math.min(1, dt * 5);
    this.headYaw += (yaw - this.headYaw) * k;
    this.pitch += (pitch - this.pitch) * k;
    this.talk = Math.max(0, this.talk - dt);
    // The mixer skips bones whose clip stands still: undo our own twist first,
    // or it adds up frame after frame.
    for (const [b, q] of this.twisted) b.quaternion.copy(q);
    this.twisted.clear();
    this.mixer.update(dt);
    this.place();
    if (this.posture !== "lying") {
      const h = this.bones.Head,
        q = new THREE.Quaternion().setFromAxisAngle(up, this.headYaw);
      const side = new THREE.Vector3(
        Math.cos(this.yaw + this.headYaw),
        0,
        -Math.sin(this.yaw + this.headYaw),
      );
      const nod =
        -this.pitch * 0.7 +
        (this.talk ? Math.sin(performance.now() / 70) * 0.05 : 0);
      q.premultiply(new THREE.Quaternion().setFromAxisAngle(side, nod));
      this.twist(h, q);
    }
    this.armed += ((this.aim ? 1 : 0) - this.armed) * Math.min(1, dt * 7);
    this.kick = Math.max(0, (this.kick || 0) - dt * 5);
    const relaxed = this.holding && !this.aim && this.posture === "standing";
    if (this.armed > 0.02 || relaxed) this.raise(relaxed);
    if (this.holding) this.carry();
  }
  place() {
    const s = this.unit * this.scale;
    this.root.position.copy(this.pos);
    if (this.seat) this.root.position.y += this.seat.lift || 0;
    this.root.rotation.y = this.yaw;
    this.root.scale.setScalar(s);
    this.root.updateMatrixWorld(true);
  }
  twist(bone, q) {
    if (!this.twisted.has(bone))
      this.twisted.set(bone, bone.quaternion.clone());
    const world = bone
        .getWorldQuaternion(new THREE.Quaternion())
        .premultiply(q),
      parent = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
    bone.quaternion.copy(parent.multiply(world));
    bone.updateMatrixWorld(true);
  }
  // Points the right arm at the target, or holds it half raised.
  raise(relaxed) {
    const { UpperArmR: a, LowerArmR: b } = this.bones;
    if (!a || !b) return;
    const f = this.forward();
    for (const [bone, child] of [
      [a, b],
      [b, this.bones.Palm2R || b.children[0]],
    ]) {
      const p = bone.getWorldPosition(V()),
        now = child.getWorldPosition(V()).sub(p).normalize();
      let want, k;
      if (this.aim && !relaxed) {
        want = this.aim.clone().sub(p).normalize();
        want.y += this.kick * 0.35;
        k = this.armed;
      } else {
        want =
          bone === a
            ? f
                .clone()
                .multiplyScalar(0.35)
                .add(new THREE.Vector3(0, -1, 0))
            : f.clone().add(new THREE.Vector3(0, -0.25, 0));
        k = relaxed ? 0.9 : this.armed;
      }
      const q = new THREE.Quaternion().setFromUnitVectors(
        now,
        want.normalize(),
      );
      this.twist(bone, new THREE.Quaternion().slerp(q, k));
    }
  }
  carry() {
    const t = this.holding,
      h = this.hand();
    const dir = this.aim ? this.aim.clone().sub(h).normalize() : this.forward();
    dir.y += (this.kick || 0) * 0.35;
    h.addScaledVector(
      dir,
      0.05 * this.scale + Math.max(0, t.size[2] / 2 - 0.1),
    );
    t.position = h.toArray();
    t.mesh.position.copy(h);
    const inner = t.mesh.getObjectByName("model"),
      m = new THREE.Matrix4().lookAt(dir, new THREE.Vector3(), up);
    t.mesh.quaternion.setFromRotationMatrix(m);
    if (inner) inner.rotation.set(0, 0, 0);
  }
}
