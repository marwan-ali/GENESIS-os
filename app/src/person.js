// A body: walks, sits, drinks, types, falls. What it wants is decided elsewhere.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { model } from "./load.js";
import { blob } from "./place.js";
const clips = {};
export async function loadClips() {
  const both = await Promise.all([model("clips_m"), model("clips_f")]);
  for (const [i, s] of ["m", "f"].entries()) {
    const g = both[i];
    clips[s] = new Map(g.animations.map((a) => [a.name, a]));
    // The face is ours to move: the mouth speaks, the eyes blink.
    for (const a of g.animations)
      a.tracks = a.tracks.filter((t) => !/MJaw/.test(t.name));
  }
}
const GUN = Math.PI; // how the pistol lies in its case
const Y = new THREE.Vector3(0, 1, 0),
  q1 = new THREE.Quaternion(),
  q2 = new THREE.Quaternion(),
  v1 = new THREE.Vector3(),
  v2 = new THREE.Vector3();
const near = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
// What a body does with its hands while it speaks.
const TALK = { calm: "talk", excited: "excited", angry: "angry", sad: "sad" };
export const GESTURES = {
  nod: "nod",
  shake: "shake",
  shrug: "shrug",
  wave: "wave",
  think: "think",
  present: "present",
  fold_arms: "fold",
  scratch_head: "scratch",
  look_around: "look",
  nervous: "nervous",
};
// Whoever works pulls the chair up to the desk.
const tuck = (s) => (s.desk && s.desk < 6 ? -0.24 : 0);
export class Person {
  constructor(place, gltf, def) {
    Object.assign(this, def, { place, alive: true, health: 100 });
    this.root = new THREE.Group();
    this.body = clone(gltf.scene);
    this.root.add(this.body);
    this.root.userData.person = this;
    this.bones = {};
    this.body.traverse((o) => {
      o.userData.person = this;
      if (o.isBone) this.bones[o.name.replace(/^Bip01_?/, "")] = o;
      if (!o.isMesh) return;
      o.frustumCulled = false;
      const m = o.material,
        hair = m.name === "hair";
      const n = hair
        ? new THREE.MeshBasicMaterial({
            map: m.map,
            alphaTest: 0.35,
            side: THREE.DoubleSide,
          })
        : new THREE.MeshLambertMaterial({ map: m.map });
      o.material = place.dim(n);
      if (hair) o.renderOrder = 2;
    });
    this.mixer = new THREE.AnimationMixer(this.body);
    this.clips = clips[def.sex];
    this.shade = new THREE.Mesh(blob().g, blob().m);
    this.shade.scale.set(0.85, 1, 0.75);
    place.scene.add(this.root, this.shade);
    this.pos = new THREE.Vector3(...(def.pos || [0, 0, 0]));
    this.yaw = def.yaw || 0;
    this.posture = "standing";
    this.head = 0;
    this.nodding = 0;
    this.jobs = [];
    this.play("idle", { fade: 0 });
    place.people.set(def.id, this);
    this.pose();
  }
  play(name, { once = false, fade = 0.3, speed = 1, from } = {}) {
    const clip = this.clips.get(name);
    if (!clip) return;
    const a = this.mixer.clipAction(clip);
    if (this.action === a && !once) {
      a.timeScale = speed;
      return a;
    }
    a.reset();
    a.timeScale = speed;
    a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    a.clampWhenFinished = once;
    a.time = from ?? (once ? 0 : Math.random() * clip.duration);
    a.enabled = true;
    a.setEffectiveWeight(1);
    if (this.action && this.action !== a)
      fade ? this.action.crossFadeTo(a, fade) : this.action.stop();
    a.play();
    this.action = a;
    this.playing = name;
    return a;
  }
  rest() {
    if (!this.alive) return;
    if (this.posture === "sitting")
      return this.play(
        this.busy === "typing"
          ? "type"
          : this.seat?.soft
            ? "relaxed"
            : this.sitting || "sit",
      );
    this.play(this.holding?.kind === "pistol" && this.aiming ? "aim" : "idle");
  }
  // Small life for whoever thinks or waits: nobody stands like a post.
  fidget(dt, free) {
    if (this.toy) {
      if (this.playing !== this.toy.name) return void (this.toy = null);
      if ((this.toy.left -= dt) <= 0) ((this.toy = null), this.rest());
      return;
    }
    this.still = free && !this.talking ? (this.still ?? 2) - dt : 2;
    if (this.still > 0) return;
    this.still = 4 + Math.random() * 6;
    const any = (l) => l[(Math.random() * l.length) | 0];
    if (this.posture === "sitting") {
      if (this.busy || this.seat.soft) return;
      this.sitting = any(["sit", "ponder", "relaxed"]);
      return void this.rest();
    }
    if (this.playing !== "idle" || this.holding?.kind === "pistol") return;
    const name = any(["look", "think", "scratch", "look"]),
      a = this.play(name, { once: true, fade: 0.4 });
    if (a) this.toy = { name, left: a.getClip().duration - 0.4 };
  }
  // Runs until step says it is over. Anything stronger can cut it short.
  until(step) {
    return new Promise((ok, no) => {
      const job = { step, ok, no };
      this.jobs.push(job);
    });
  }
  interrupt(why = "you are interrupted") {
    const all = this.jobs.splice(0);
    for (const j of all) j.no(Error(why));
  }
  pause(s) {
    return this.until((dt) => (s -= dt) <= 0);
  }
  async once(name, { speed = 1, keep = false } = {}) {
    const a = this.play(name, { once: true, speed });
    if (!a) return;
    await this.pause(a.getClip().duration / speed - 0.25);
    if (!keep) this.rest();
  }
  async face(x, z) {
    if (this.posture === "sitting") return;
    const want = Math.atan2(x - this.pos.x, z - this.pos.z);
    await this.until((dt) => {
      const d = near(this.yaw, want);
      this.yaw += Math.sign(d) * Math.min(Math.abs(d), dt * 4.5);
      return Math.abs(d) < 0.05;
    });
  }
  async walk(x, z, stop = 0.15) {
    await this.stand();
    const others = () =>
      [...this.place.people.values()]
        .filter((p) => p !== this && p.posture !== "sitting" && !p.gone)
        .map((p) => [p.pos.x, p.pos.z, p.alive ? 0.5 : 0.4]);
    const plan = () =>
      this.place.path(
        [this.pos.x, this.pos.z],
        [x, z],
        others().filter(([a, b]) => Math.hypot(a - x, b - z) > 0.4),
      );
    let way = plan();
    if (!way) throw Error("there is no way there");
    let best = Infinity,
      idle = 0,
      tries = 0,
      total = 0;
    const speed = this.pace || 1.3;
    this.play("walk", { speed: speed / 1.35 });
    try {
      await this.until((dt) => {
        total += dt;
        // The steps stay small however slow the machine is.
        for (let left = dt; left > 0; left -= 0.04) {
          const s = Math.min(0.04, left);
          while (
            way.length > 1 &&
            Math.hypot(way[0][0] - this.pos.x, way[0][1] - this.pos.z) < 0.18
          )
            way.shift();
          const [tx, tz] = way[0] || [x, z],
            dx = tx - this.pos.x,
            dz = tz - this.pos.z,
            d = Math.hypot(dx, dz);
          if (way.length < 2 && d < stop) return true;
          const off = near(this.yaw, Math.atan2(dx, dz));
          this.yaw += Math.sign(off) * Math.min(Math.abs(off), s * 6);
          const go =
            Math.max(0, Math.cos(off)) * speed * s * Math.min(1, d / 0.1);
          this.step(Math.sin(this.yaw) * go, Math.cos(this.yaw) * go);
        }
        const rest =
          (way.length - 1) * 10 +
          Math.hypot(
            (way[0]?.[0] ?? x) - this.pos.x,
            (way[0]?.[1] ?? z) - this.pos.z,
          );
        if (rest < best - 0.03) ((best = rest), (idle = 0));
        else idle += dt;
        if (idle > 0.9) {
          // Somebody stands in the way: think again, then settle for near.
          if (
            ++tries > 3 ||
            Math.hypot(x - this.pos.x, z - this.pos.z) < 0.55
          ) {
            if (Math.hypot(x - this.pos.x, z - this.pos.z) < 1) return true;
            throw Error("someone or something blocks the way");
          }
          way = plan() || way;
          best = Infinity;
          idle = 0;
        }
        if (total > 45) throw Error("you lost your way");
        return false;
      });
    } finally {
      if (this.playing === "walk") this.rest();
    }
  }
  step(dx, dz) {
    const P = this.place,
      x = this.pos.x + dx,
      z = this.pos.z + dz,
      stuck = !P.open(this.pos.x, this.pos.z);
    if (stuck || P.open(x, z)) this.pos.set(x, 0, z);
    else if (P.open(x, this.pos.z)) this.pos.x = x;
    else if (P.open(this.pos.x, z)) this.pos.z = z;
  }
  // ---- sitting. A chair at a desk is pulled out, and back in with its guest.
  async sit(seat) {
    if (this.seat === seat) return;
    await this.stand();
    const taken = [...this.place.people.values()].find((p) => p.seat === seat);
    if (taken) throw Error(`${taken.id} sits there`);
    const f = [Math.sin(seat.yaw + seat.turn), Math.cos(seat.yaw + seat.turn)],
      deep = seat.soft ? 0 : seat.id === "manager_chair" ? 0.42 : 0.5,
      home = [seat.at[0], seat.at[2]],
      foot = [home[0] + f[0] * (0.56 - deep), home[1] + f[1] * (0.56 - deep)];
    const spot = this.place.open(...foot)
      ? foot
      : this.place.nearest(...foot, 1.2, [this.pos.x, this.pos.z]);
    if (!spot) throw Error("there is no way to that seat");
    await this.walk(...spot, 0.12);
    if (
      [...this.place.people.values()].some((p) => p !== this && p.seat === seat)
    )
      throw Error("someone sat there first");
    this.seat = seat;
    seat.by = this;
    const slide = (k) => {
      seat.node.position.x = home[0] - f[0] * deep * k;
      seat.node.position.z = home[1] - f[1] * deep * k;
    };
    this.home = home;
    try {
      const a = [this.pos.x, this.pos.z];
      let k = 0;
      const want = seat.yaw + seat.turn;
      await this.until((dt) => {
        k = Math.min(1, k + dt * 2.2);
        slide(k);
        this.pos.x = a[0] + (foot[0] - a[0]) * k;
        this.pos.z = a[1] + (foot[1] - a[1]) * k;
        const d = near(this.yaw, want);
        this.yaw += Math.sign(d) * Math.min(Math.abs(d), dt * 5);
        return k === 1 && Math.abs(d) < 0.03;
      });
      this.yaw = want;
      // From here the body is measured from where it will sit.
      const at = (k) => {
        this.pos.x = home[0] - f[0] * deep * k;
        this.pos.z = home[1] - f[1] * deep * k;
      };
      at(1);
      this.posture = "sitting";
      const s = this.play("sitdown", { once: true, fade: 0, speed: 1.25 });
      await this.pause(s.getClip().duration / 1.25 - 0.1);
      this.rest();
      k = 1;
      await this.until((dt) => {
        k = Math.max(tuck(seat), k - dt * 1.6);
        at(k);
        slide(k);
        return k === tuck(seat);
      });
    } catch (e) {
      this.leave();
      throw e;
    }
  }
  leave() {
    const s = this.seat;
    if (!s) return;
    s.by = null;
    this.place.pose(s);
    this.seat = null;
    this.busy = null;
    this.posture = this.alive ? "standing" : "dead";
  }
  async stand() {
    const s = this.seat;
    if (!s) return;
    const f = [Math.sin(this.yaw), Math.cos(this.yaw)],
      deep = s.soft ? 0 : s.id === "manager_chair" ? 0.42 : 0.5,
      home = this.home;
    let k = tuck(s);
    this.busy = null;
    await this.until((dt) => {
      k = Math.min(1, k + dt * 2);
      for (const p of [this.pos, s.node.position]) {
        p.x = home[0] - f[0] * deep * k;
        p.z = home[1] - f[1] * deep * k;
      }
      return k === 1;
    });
    const a = this.play("standup", { once: true, speed: 1.3 });
    await this.pause(a.getClip().duration / 1.3 - 0.06);
    this.pos.x += f[0] * 0.54;
    this.pos.z += f[1] * 0.54;
    this.leave();
    this.play("idle", { fade: 0 });
  }
  // Put down at once, for the morning and for a saved day.
  plant(seat) {
    this.seat = seat;
    seat.by = this;
    this.home = [seat.at[0], seat.at[2]];
    this.yaw = seat.yaw + seat.turn;
    const in_ = tuck(seat) * -0.5;
    for (const p of [this.pos, seat.node.position]) {
      p.x = seat.at[0] + Math.sin(this.yaw) * in_;
      p.z = seat.at[2] + Math.cos(this.yaw) * in_;
    }
    this.pos.y = 0;
    this.posture = "sitting";
    this.sitting = ["sit", "ponder", "chat"][(Math.random() * 3) | 0];
    this.rest();
    this.mixer.update(Math.random() * 3);
  }
  speak(text, mood) {
    this.talking = Math.min(9, 0.9 + text.length * 0.055);
    if (this.posture === "sitting") {
      if (this.busy !== "typing") this.play("chat");
    } else if (this.playing !== "walk") this.play(TALK[mood] || "talk");
  }
  grip(t) {
    if (t.seat) return;
    t.heldBy = this;
    t.on = null;
    this.holding = t;
    this.place.pose(t);
  }
  die(how = "die") {
    if (!this.alive) return;
    this.alive = false;
    this.health = 0;
    this.interrupt("you die");
    const s = this.seat;
    if (s) {
      // Down beside the chair.
      const side = [Math.cos(this.yaw), -Math.sin(this.yaw)],
        p = this.place.nearest(
          this.pos.x + side[0] * 0.6 - Math.sin(this.yaw) * 0.5,
          this.pos.z + side[1] * 0.6 - Math.cos(this.yaw) * 0.5,
          1.5,
        );
      this.leave();
      if (p) this.pos.set(p[0], 0, p[1]);
    }
    this.posture = "dead";
    this.talking = 0;
    this.play(how, { once: true, fade: 0.1 });
    this.died = this.place.time;
  }
  // As found in a saved day: already on the floor.
  lie() {
    const a = this.play("die", { once: true, fade: 0 });
    a.time = a.getClip().duration;
    this.mixer.update(0);
    this.posture = "dead";
  }
  hand(out = new THREE.Vector3()) {
    return this.bones.R_Hand.getWorldPosition(out);
  }
  eye(out = new THREE.Vector3()) {
    this.bones.Head.getWorldPosition(out);
    out.y += 0.08;
    return out;
  }
  // The heart of the body, wherever the clip has carried it.
  chest(out = new THREE.Vector3()) {
    return this.bones.Spine2.getWorldPosition(out);
  }
  update(dt) {
    for (const j of [...this.jobs]) {
      if (!this.jobs.includes(j)) continue;
      let done;
      try {
        done = j.step(dt);
      } catch (e) {
        this.jobs.splice(this.jobs.indexOf(j), 1);
        j.no(e);
        continue;
      }
      if (done) {
        this.jobs.splice(this.jobs.indexOf(j), 1);
        j.ok();
      }
    }
    if (this.talking > 0 && (this.talking -= dt) <= 0) {
      this.talking = 0;
      if (Object.values(TALK).concat("chat").includes(this.playing))
        this.rest();
    }
    // The mixer skips bones its clip holds still, so what the gaze added last
    // time has to be taken off first, or the neck winds up.
    for (const b of [this.bones.Neck, this.bones.Head])
      if (b.userData.q) b.quaternion.copy(b.userData.q);
    this.mixer.update(dt);
    for (const b of [this.bones.Neck, this.bones.Head])
      (b.userData.q ||= b.quaternion.clone()).copy(b.quaternion);
    this.pose(dt);
  }
  pose(dt = 0) {
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    this.root.updateMatrixWorld(true);
    if (this.alive) this.gaze(dt);
    const dead = !this.alive;
    (dead ? this.chest(v1) : v1.copy(this.pos)).y = 0.008;
    this.shade.position.copy(v1);
    this.shade.visible = this.root.visible;
    const t = this.holding;
    if (!t) return;
    this.hand(v1);
    this.bones.R_Finger2?.getWorldPosition(v2);
    v1.lerp(v2, 0.8);
    const gun = t.kind === "pistol";
    const ahead = gun && this.aiming ? 0.07 : 0;
    t.node.position.set(
      v1.x + Math.sin(this.yaw) * ahead,
      v1.y - (gun ? 0.045 : Math.min(0.12, t.size[1] * 0.5)),
      v1.z + Math.cos(this.yaw) * ahead,
    );
    t.node.quaternion
      .setFromAxisAngle(Y, this.yaw + (gun ? GUN : 0))
      .multiply(gun ? t.q0 : q1.identity());
    if (!gun) t.node.quaternion.multiply(t.q0);
    if (gun && !this.aiming) {
      q1.setFromAxisAngle(
        v2.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)),
        1.1,
      );
      t.node.quaternion.premultiply(q1);
    }
    t.at = t.node.position.toArray();
  }
  // Eyes follow whoever speaks or is spoken to.
  gaze(dt) {
    const h = this.bones.Head,
      j = this.bones.MJaw;
    let yaw = 0,
      pitch = 0;
    const o = this.watch;
    if (o) {
      const p = o.isVector3 ? o : o.eye ? o.eye(v1) : v1.set(...o.at),
        e = this.eye(v2),
        dx = p.x - e.x,
        dz = p.z - e.z;
      yaw = near(this.yaw, Math.atan2(dx, dz));
      if (Math.abs(yaw) > 1.9) yaw = 0;
      yaw = Math.max(-1.1, Math.min(1.1, yaw));
      pitch = Math.max(
        -0.5,
        Math.min(0.5, Math.atan2(e.y - p.y, Math.hypot(dx, dz))),
      );
    }
    const k = 1 - Math.exp(-dt * 5);
    this.head += (yaw - this.head) * k;
    this.nodding += (pitch - this.nodding) * k;
    const side = v1.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const bend = (b, axis, a) => {
      if (Math.abs(a) < 0.002) return;
      b.getWorldQuaternion(q1);
      q1.premultiply(q2.setFromAxisAngle(axis, a));
      b.parent.getWorldQuaternion(q2).invert();
      b.quaternion.copy(q2.multiply(q1));
      b.updateMatrixWorld(true);
    };
    const neck = this.bones.Neck;
    bend(neck, Y, this.head * 0.4);
    bend(h, Y, this.head * 0.6);
    bend(h, side, this.nodding * 0.7);
    if (j) {
      j.userData.q ||= j.quaternion.clone();
      j.quaternion.copy(j.userData.q);
      j.updateMatrixWorld(true);
      if (this.talking > 0) {
        const t = this.place.time * 1000 + this.id.length * 700;
        bend(
          j,
          side,
          0.05 + 0.13 * Math.abs(Math.sin(t / 74) * Math.sin(t / 190)),
        );
      }
    }
  }
}
