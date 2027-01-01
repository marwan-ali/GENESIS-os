// The whole room as plain data, and back.
import { NOTE, NOTE_TEXT } from "./computer.js";
import { Resident } from "./resident.js";
import { pistol } from "./room.js";
const VERSION = 1;
export function pack({
  world,
  lights,
  computer,
  programs,
  minds,
  story,
  used,
}) {
  return {
    v: VERSION,
    time: world.time,
    gravity: world.gravity,
    undying: !!world.undying,
    light: { ...lights.state },
    used,
    story: story.slice(-4000),
    things: [...world.things.values()].map((t) => ({
      id: t.id,
      name: t.name,
      shape: t.shape,
      size: t.size,
      position: t.position,
      rotation: t.rotation,
      color: t.color,
      glow: t.glow,
      mass: t.mass,
      solid: t.solid,
      holdable: t.holdable,
      bullets: t.bullets,
      broken: t.broken,
      text: t.text,
      built: t.built,
    })),
    people: [...world.people.values()].map((p) => ({
      id: p.id,
      skinName: p.skinName,
      color: p.color,
      position: p.pos.toArray(),
      yaw: p.yaw,
      scale: p.scale,
      health: p.health,
      posture: p.posture,
      seat: p.seat,
      holding: p.holding?.id,
      died: p.died,
    })),
    minds: minds.map((m) => m.save()),
    computer: {
      files: computer.files,
      by: computer.by,
      front: computer.front,
      windows: [...computer.windows.values()].map(({ id, app, file }) => ({
        id,
        app,
        file: file in computer.files ? file : null,
      })),
      unread: computer.unread,
      left: computer.left,
      chat: computer.chat,
      opens: computer.opens,
      forge: computer.forge,
      forged: computer.forged,
      free: computer.free,
      score: computer.score,
    },
    running: programs.running.map((p) => ({
      file: p.file,
      code: p.code,
      by: p.by,
    })),
  };
}
export function readable(text) {
  try {
    const s = JSON.parse(text);
    return s?.v === VERSION && s.people.length ? s : null;
  } catch {
    return null;
  }
}
export function unpack(s, { world, lights, computer, programs, gltf }) {
  world.time = s.time;
  world.setGravity(s.gravity);
  world.undying = s.undying;
  Object.assign(lights.state, s.light);
  const kept = new Map(s.things.map((t) => [t.id, t]));
  for (const t of [...world.things.values()])
    if (!kept.has(t.id)) world.drop(t);
  const second = kept.get("pistol_2");
  if (second)
    pistol(world, second.id, second.name, second.position, second.bullets);
  for (const t of kept.values()) {
    const { built, ...state } = t,
      old = world.things.get(t.id);
    if (built && !old) continue;
    const thing = old || world.add(state);
    const repaint = thing.color !== state.color || state.glow > 0;
    Object.assign(thing, state);
    world.embody(thing);
    world.pose(thing);
    if (repaint) world.paint(thing);
  }
  const { windows = [], app: _a, file: _f, ...rest } = s.computer;
  Object.assign(computer, { front: [] }, rest, { dirty: true });
  for (const v of windows)
    Object.assign(computer.window(v.id), v.file || v.app !== "editor" ? v : {});
  // A room from before the clock: the file says something new to read.
  if (computer.files[NOTE] !== NOTE_TEXT) computer.renew();
  for (const d of s.people) {
    const p = new Resident(world, gltf, d);
    p.skinName = d.skinName;
    p.restore(d);
    const t = world.things.get(d.holding);
    if (t) {
      world.hold(t, p);
      p.holding = t;
    }
  }
  for (const p of s.running)
    programs.start(p.file, p.code, p.by).catch(() => {});
}
