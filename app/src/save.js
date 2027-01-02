// The whole day as plain data, kept in this browser. Weights are large, so
// they live in the browser's database, not in its small notebook.
const open = () =>
  new Promise((ok, no) => {
    const r = indexedDB.open("lubb", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("day");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
const go = async (mode, f) => {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction("day", mode),
      r = f(t.objectStore("day"));
    t.oncomplete = () => (db.close(), ok(r.result));
    t.onerror = t.onabort = () => (db.close(), no(t.error));
  });
};
export const keep = (day) => go("readwrite", (s) => s.put(day, "now"));
export const kept = () => go("readonly", (s) => s.get("now")).catch(() => null);
export const forget = () => go("readwrite", (s) => s.delete("now"));
const THING = [
  "at",
  "turn",
  "broken",
  "hidden",
  "gone",
  "on",
  "inside",
  "left",
  "stock",
  "fill",
  "name",
  "bullets",
];
export function pack({ place, network, screens, minds, story, used, state }) {
  return {
    v: 3,
    time: place.time,
    day: place.day,
    frozen: !!place.frozen,
    light: place.light,
    board: place.boardText,
    award: [place.awardName, place.awardWhy],
    used,
    state: { ...state },
    story: story.slice(-6000),
    things: [...place.things.values()].map((t) => ({
      id: t.id,
      ...Object.fromEntries(THING.map((k) => [k, t[k]])),
    })),
    people: [...place.people.values()].map((p) => ({
      id: p.id,
      pos: p.pos.toArray(),
      yaw: p.yaw,
      health: p.health,
      alive: p.alive,
      seat: p.seat?.id,
      holding: p.holding?.id,
      died: p.died,
      shot: p.shot,
    })),
    minds: minds.map((m) => m.save()),
    files: [...network.files],
    models: [...network.models],
    chat: network.chat,
    mail: network.mail,
    game: network.game,
    runs: network.runs.map(({ settled, pong, ...r }) => ({
      ...r,
      status: r.status === "running" ? "cut off" : r.status,
    })),
    screens: screens.map(({ open, user, file, text, run }) => ({
      open,
      user,
      file,
      text,
      run: run?.id,
    })),
  };
}
export function unpack(d, { place, network, screens }) {
  Object.assign(place, { time: d.time, day: d.day, frozen: d.frozen });
  place.setLight(d.light.level, d.light.color);
  for (const s of d.things) {
    const t = place.things.get(s.id);
    if (!t) continue;
    const { broken, ...rest } = s;
    Object.assign(t, rest);
    if (broken) place.shatter(t);
    place.pose(t);
  }
  place.falling = [];
  place.grid();
  for (const s of d.people) {
    const p = place.people.get(s.id);
    p.health = s.health;
    p.pos.fromArray(s.pos);
    p.yaw = s.yaw;
    p.shot = s.shot;
    if (!s.alive) {
      p.alive = false;
      p.died = s.died;
      p.lie();
    } else if (s.seat) p.plant(place.things.get(s.seat));
    const t = place.things.get(s.holding);
    if (t) p.grip(t);
  }
  network.files = new Map(d.files);
  network.models = new Map(d.models);
  Object.assign(network, {
    chat: d.chat,
    mail: d.mail,
    game: d.game,
    runs: d.runs,
  });
  network.seq = Math.max(0, ...d.runs.map((r) => +r.id.split("_")[1]));
  d.screens.forEach((s, i) =>
    Object.assign(screens[i], s, {
      run: d.runs.find((r) => r.id === s.run),
      typed: s.text?.length || 0,
      dirty: true,
    }),
  );
}
