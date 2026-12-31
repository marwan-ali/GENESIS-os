import { problem, poem } from "./production.js";
const encoder = new TextEncoder();
export const byteLength = (s) => encoder.encode(s).length;
export const defaults = {
  population: 10,
  health: 100,
  maxHealth: 100,
  currency: 30,
  living: 3,
  loss: 10,
  reward: 10,
  healCost: 2,
  healPoints: 10,
  storageMB: 8,
  capacity: 2,
  mathHours: 2,
  haikuHours: 2,
  mineHours: 1,
  codeHours: 1,
  pattern: "5,7,5",
  cooldown: 2,
  maxMessage: 1000,
  maxJobs: 3,
  ramMB: 256,
  timeoutSeconds: 25,
  runCost: 1,
  budget: 0.25,
  burst: 12,
  interval: 24,
  jitter: 12,
  model: "deepseek/deepseek-v4-flash",
  provider: "",
  temperature: 0.6,
  reasoning: "",
  context: 8192,
  output: 512,
  timeout: 45,
  retries: 1,
  concurrency: 2,
  overrides: {},
  mode: "demo",
};
export const colors = ["teal", "blue", "purple", "orange", "pink", "green"];
export function check(ok, msg = "Invalid action") {
  if (!ok) throw Error(msg);
}
export function rules(input = {}) {
  let r = { ...defaults };
  for (let [k, v] of Object.entries(r)) {
    const x = input[k] ?? v;
    if (typeof v === "number")
      check(
        Number.isFinite(x) &&
          x >= 0 &&
          x <=
            ({
              population: 100,
              capacity: 20,
              ramMB: 256,
              timeoutSeconds: 45,
              maxJobs: 10,
              storageMB: 64,
              context: 65536,
              output: 4096,
              timeout: 120,
              concurrency: 8,
              retries: 3,
              temperature: 2,
            }[k] ?? 1000000) &&
          (["temperature", "budget"].includes(k) || Number.isSafeInteger(x)) &&
          (x > 0 ||
            [
              "jitter",
              "living",
              "currency",
              "temperature",
              "retries",
              "runCost",
            ].includes(k)),
        k,
      );
    else if (k !== "overrides")
      check(typeof x === "string" && x.length <= 150, k);
    r[k] = x;
  }
  check(
    r.health <= r.maxHealth &&
      ["demo", "live"].includes(r.mode) &&
      /^\d+,\d+,\d+$/.test(r.pattern) &&
      r.context >= 2048 &&
      r.output < r.context &&
      r.ramMB >= 64,
    "rules",
  );
  check(
    r.overrides &&
      Object.values(r.overrides).every(
        (x) => typeof x === "string" && x.length <= 150,
      ),
    "overrides",
  );
  return r;
}
export const docs = {
  math: 'For self.question use {"op":"join","station":"math","answer":NUMBER} or {"op":"answer","answer":NUMBER}. Replace NUMBER with your numeric solution. Produces a math item.',
  haiku:
    "Join with text, English, three lines. Approximate syllables via vowel groups minus silent e, no duplicates.",
  mine: "Use op=join, station=mine, math=<owned unused math item ID>, haiku=<owned unused haiku item ID>. Both are spent for currency.",
  code: "Join with file ID of readable .py and optional data (readable file ID). Python stdin is JSON {data,question,items}. Last stdout line may be a JSON action, subject to same permissions. Optional repeat in hours.",
};
export function create(input) {
  const r = rules(input),
    w = {
      r,
      t: 0,
      seq: 0,
      problemNo: 0,
      events: [],
      agents: [],
      stations: Object.keys(docs).map((id) => ({
        id,
        queue: [],
        active: [],
        hours: 0,
      })),
      items: [],
      files: [],
      messages: [],
      offers: [],
      spaces: [
        { id: "global", public: true },
        { id: "board", public: true },
      ],
      jobs: [],
    };
  for (let i = 1; i <= r.population; i++) {
    let id = "AG-" + String(i).padStart(2, "0");
    w.agents.push({
      id,
      name: id,
      hp: r.health,
      balance: r.currency,
      wake: 0,
      next: 0,
      notes: [],
      memory: [],
      unread: [],
      feedback: "",
      problem: null,
    });
    log(w, id, "birth", "world", r.currency);
  }
  return w;
}
export function log(w, by, type, to = "", amount = 0, detail = "") {
  const e = { id: "E" + ++w.seq, t: w.t, by, type, to, amount, detail };
  w.events.push(e);
  return e;
}
const get = (arr, id) => arr.find((x) => x.id === id);
export const agent = (w, id) => get(w.agents, id);
export const busy = (w, id) =>
  w.stations.find((s) => [...s.queue, ...s.active].some((j) => j.by === id));
const str = (x, max = 256) => {
  check(typeof x === "string" && x.trim() && x.length <= max, "text");
  return x;
};
const integer = (x, min = 1) => {
  check(Number.isSafeInteger(x) && x >= min && x <= 1e8, "integer");
  return x;
};
const member = (s, id) => s && (s.owner === id || s.members?.includes(id));
export const access = (w, f, id) =>
  f &&
  (f.owner === id ||
    f.licenses[id] > w.t ||
    member(get(w.spaces, f.space), id) ||
    get(w.spaces, f.space)?.public);
const visible = (w, m, id) =>
  m.by === id ||
  m.to === id ||
  member(get(w.spaces, m.to), id) ||
  get(w.spaces, m.to)?.public;
const usedBytes = (w, a) =>
  byteLength(
    JSON.stringify([
      w.files.filter((f) => f.owner === a.id),
      a.memory,
      a.notes,
    ]),
  );
function notify(w, a) {
  if (a?.hp) a.wake = Math.min(a.wake, w.t + 1);
}
function pay(w, a, b, n, type, ref = "") {
  check(a.balance >= n, "Insufficient balance");
  a.balance -= n;
  if (b) {
    b.balance += n;
    notify(w, b);
  }
  log(w, a.id, type, b?.id || "world", n, ref);
}
function fill(w, s) {
  while (s.active.length < w.r.capacity && s.queue.length) {
    const j = s.queue.shift();
    if (agent(w, j.by).hp) {
      s.active.push({ ...j, end: w.t + w.r[s.id + "Hours"] });
      log(w, j.by, "start", s.id);
    }
  }
}
function priority(n = 0) {
  check(Number.isInteger(n) && n >= 0 && n <= 5, "priority 0-5");
  return n;
}
export function upgrade(w) {
  w.r = rules(w.r);
  for (const a of w.agents)
    a.memory = a.memory.map((m, i) =>
      typeof m === "string" ? { id: "M" + i, priority: 0, text: m } : m,
    );
}
export function action(w, id, x, auto = false) {
  const a = agent(w, id),
    r = w.r;
  check(
    x &&
      Object.values(x).every((v) =>
        ["string", "number", "boolean"].includes(typeof v),
      ),
    "scalar fields",
  );
  check(a?.hp && x && typeof x === "object", "Inactive or malformed");
  if (x.op === "answer") {
    check(
      Object.keys(x).every((k) =>
        ["op", "station", "question", "answer", "text"].includes(k),
      ) &&
        (x.station === undefined || x.station === "math") &&
        !(x.text !== undefined && x.answer !== undefined),
      "Ambiguous answer fields",
    );
    x = {
      op: "join",
      station: "math",
      ...(x.question === undefined ? {} : { question: x.question }),
      answer: x.answer ?? x.text,
    };
  }
  if (x.op === "join" && x.station === "math") {
    check(a.problem, "No assigned question. Use inspect with station=math.");
    check(
      x.question === undefined || x.question === problem(a.problem)[0],
      "Question differs from self.question",
    );
    let value = x.answer;
    if (typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value.trim()))
      value = Number(value);
    check(Number.isFinite(value), "Missing numeric answer. " + docs.math);
    x = { ...x, answer: value };
  }
  const s = get(w.stations, x.station),
    b = agent(w, x.to),
    f = get(w.files, x.file),
    room = get(w.spaces, x.to),
    uid = "R" + (w.seq + 1);
  let result = "OK";
  switch (x.op) {
    case "wait":
      a.wake = x.hours ? w.t + integer(x.hours) : Number.MAX_SAFE_INTEGER;
      break;
    case "name": {
      const name = str(x.text, 36).trim();
      // Names are identities here: nobody can pose as someone else.
      check(
        !/[\x00-\x1f]/.test(name) &&
          !w.agents.some(
            (p) =>
              p !== a &&
              [p.id, p.name].some(
                (v) => v.toLowerCase() === name.toLowerCase(),
              ),
          ),
        "Name taken",
      );
      if (name !== a.name) log(w, id, "rename", "", 0, a.name + " → " + name);
      a.name = name;
      break;
    }
    case "profile": {
      check(
        ["title", "text", "color"].some((k) => x[k] !== undefined),
        "Empty profile",
      );
      const old = a.page || { title: "", text: "", color: "", edits: 0 };
      if (x.color !== undefined) check(colors.includes(x.color), "color");
      a.page = {
        title: x.title === undefined ? old.title : str(x.title, 80),
        text: x.text === undefined ? old.text : str(x.text, 2000),
        color: x.color ?? old.color,
        edits: old.edits + 1,
        t: w.t,
      };
      log(w, id, "profile", "", 0, a.page.title);
      break;
    }
    case "visit":
      check(b, "recipient");
      result = JSON.stringify({ id: b.id, name: b.name, ...b.page });
      break;
    case "forget":
    case "prioritize":
    case "disclose": {
      const i = a.memory.findIndex((m) => m.id === x.ref);
      check(i >= 0, "Unknown memory");
      const entry = a.memory[i];
      if (x.op === "forget") a.memory.splice(i, 1);
      if (x.op === "prioritize") entry.priority = priority(x.priority);
      if (x.op === "disclose") {
        check(x.to && x.to !== id, "recipient");
        action(w, id, { op: "send", to: x.to, text: entry.text }, auto);
      }
      break;
    }
    case "note":
    case "remember": {
      const text = str(x.text, 4000);
      check(
        usedBytes(w, a) + byteLength(JSON.stringify(text)) + 2 <=
          r.storageMB * 1048576,
        "quota",
      );
      if (x.op === "note") a.notes.push(text);
      else {
        const entry = { id: uid, priority: priority(x.priority), text };
        check(
          usedBytes(w, a) + byteLength(JSON.stringify(entry)) + 2 <=
            r.storageMB * 1048576,
          "quota",
        );
        a.memory.push(entry);
        result = uid;
      }
      break;
    }
    case "search": {
      let q = str(x.text);
      result = JSON.stringify(
        [
          ...a.memory.map((m) => JSON.stringify(m)),
          ...a.notes,
          ...w.messages
            .filter((m) => visible(w, m, id))
            .map((m) => JSON.stringify(m)),
          ...w.items
            .filter((i) => i.owner === id)
            .map((i) => JSON.stringify(i)),
        ]
          .filter((t) => t.includes(q))
          .slice(-6),
      ).slice(-4000);
      break;
    }
    case "archive": {
      let items = w.items.filter((i) => i.owner === id);
      const offset = integer(x.offset ?? 0, 0);
      result = JSON.stringify(items.slice(offset, offset + 8));
      break;
    }
    case "read":
      check(access(w, f, id), "Access denied");
      result = f.versions
        .at(-1)
        .text.slice(integer(x.offset ?? 0, 0), (x.offset ?? 0) + 4000);
      break;
    case "write": {
      const path = str(x.path, 150),
        text = str(x.text, 64000);
      check(byteLength(text) <= 64000, "File write limit");
      check(
        !/[\x00-\x1f]/.test(path) &&
          !path.split("/").some((v) => !v || v === "." || v === ".."),
        "path",
      );
      if (x.space) check(member(get(w.spaces, x.space), id), "membership");
      let file = w.files.find(
        (y) =>
          y.path === path &&
          (x.space ? y.space === x.space : y.owner === id && !y.space),
      );
      check(
        !file || file.owner === id || member(get(w.spaces, file.space), id),
        "write permission",
      );
      let owner = file?.owner || id;
      check(
        usedBytes(w, agent(w, owner)) +
          byteLength(JSON.stringify(text)) +
          1024 <=
          r.storageMB * 1048576,
        "quota",
      );
      if (!file) {
        file = {
          id: uid,
          path,
          owner: id,
          space: x.space || "",
          licenses: {},
          versions: [],
        };
        w.files.push(file);
      }
      file.versions.push({ by: id, t: w.t, text });
      log(
        w,
        id,
        file.versions.length === 1 ? "create" : "edit",
        file.id,
        0,
        path,
      );
      result = file.id;
      break;
    }
    case "space":
    case "channel": {
      let o = {
        id: uid,
        name: str(x.text, 60),
        owner: id,
        members: [],
        public: x.public === true,
        kind: x.op,
        description: "",
        rules: "",
      };
      w.spaces.push(o);
      log(w, id, x.op, uid, 0, o.name);
      result = uid;
      break;
    }
    case "configure": {
      check(room?.owner === id);
      const description = str(x.text, 2000),
        name = x.name ? str(x.name, 60) : room.name,
        rules = x.rules ? str(x.rules, 1000) : room.rules;
      Object.assign(room, { description, name, rules });
      break;
    }
    case "invite":
    case "remove": {
      const peer = agent(w, x.member);
      check(
        room?.owner === id &&
          peer &&
          !w.offers.some(
            (o) =>
              o.ref === room.id &&
              o.kind === "rent" &&
              o.until > w.t &&
              o.buyer === peer.id,
          ),
      );
      room.members = room.members.filter((v) => v !== peer.id);
      if (x.op === "invite") {
        room.members.push(peer.id);
        notify(w, peer);
      }
      log(w, id, x.op, peer.id, 0, room.id);
      break;
    }
    case "send": {
      check(
        (b?.hp || room?.public || member(room, id)) &&
          (!x.file || f?.owner === id),
        "recipient or attachment",
      );
      check(
        !x.reply ||
          w.messages.some((m) => m.id === x.reply && visible(w, m, id)),
        "reply",
      );
      check(w.t >= (a.sendAfter || 0), "cooldown");
      const m = {
        id: uid,
        t: w.t,
        by: id,
        to: x.to,
        text: str(x.text, r.maxMessage),
        file: x.file || "",
        reply: x.reply || "",
      };
      w.messages.push(m);
      a.sendAfter = w.t + r.cooldown;
      for (let p of w.agents)
        if (p.id !== id && visible(w, m, p.id) && p.hp) {
          p.unread.push(uid);
          notify(w, p);
          if (f) f.licenses[p.id] = Number.MAX_SAFE_INTEGER;
        }
      log(w, id, "send", x.to, 0, uid);
      break;
    }
    case "transfer":
      check(b?.hp && b !== a);
      pay(w, a, b, integer(x.amount), "transfer");
      break;
    case "heal":
      check(a.hp < r.maxHealth, "Cannot heal: health already full");
      pay(w, a, null, r.healCost, "heal");
      a.hp = Math.min(r.maxHealth, a.hp + r.healPoints);
      break;
    case "offer": {
      check(
        ["item", "license", "service", "rent"].includes(x.kind) &&
          ["buy", "sell"].includes(x.side),
      );
      const o = {
        id: uid,
        by: id,
        to: x.to ? str(x.to) : "",
        kind: x.kind,
        side: x.side,
        ref: str(x.ref),
        price: integer(x.price),
        hours: integer(x.hours || 100000000),
        status: "open",
      };
      w.offers.push(o);
      log(w, id, "offer", uid, o.price, o.ref);
      notify(w, b);
      break;
    }
    case "cancel":
    case "accept": {
      const o = get(w.offers, x.offer);
      check(o?.status === "open");
      if (x.op === "cancel") {
        check(o.by === id);
        o.status = "cancelled";
        break;
      }
      check(o.by !== id && (!o.to || o.to === id));
      const other = agent(w, o.by),
        [seller, buyer] = o.side === "buy" ? [a, other] : [other, a];
      check(other.hp && buyer.balance >= o.price, "funds or inactive");
      if (o.kind === "item") {
        const i = get(w.items, o.ref);
        check(i?.owner === seller.id && !i.used);
        i.owner = buyer.id;
      }
      if (o.kind === "license") {
        const y = get(w.files, o.ref);
        check(y?.owner === seller.id);
        y.licenses[buyer.id] = Math.max(
          y.licenses[buyer.id] || 0,
          w.t + o.hours,
        );
      }
      if (o.kind === "rent") {
        const y = get(w.spaces, o.ref);
        check(y?.owner === seller.id && !member(y, buyer.id));
        y.members.push(buyer.id);
        o.until = w.t + o.hours;
      }
      Object.assign(o, {
        status: "accepted",
        seller: seller.id,
        buyer: buyer.id,
      });
      pay(w, buyer, seller, o.price, "trade", o.ref);
      break;
    }
    case "inspect":
      check(s);
      a.inspected ??= [];
      if (!a.inspected.includes(s.id)) a.inspected.push(s.id);
      result = docs[s.id];
      if (s.id === "math") {
        a.problem ??= ++w.problemNo;
        result += " " + problem(a.problem)[0];
      }
      if (s.id === "haiku") result += " " + r.pattern;
      if (s.id === "mine") result += " " + r.reward;
      break;
    case "publish": {
      check(f?.owner === id && room?.owner === id && f.path.endsWith(".py"));
      room.app = f.id;
      f.space = room.id;
      log(w, id, "publish", room.id, 0, f.id);
      break;
    }
    case "stop":
      w.jobs = w.jobs.filter((j) => j.by !== id || j.id !== x.job);
      break;
    case "join": {
      check(
        s,
        "join requires station=<station ID>. Use inspect with station for fields.",
      );
      check(!busy(w, id), "Already queued or active");
      if (s.id === "mine")
        check(x.math && x.haiku, "Missing item IDs. " + docs.mine);
      if (x.op === "join" && s.id !== "code")
        check(JSON.stringify(x).length < 2000, "Input limit");
      if (s.id === "code") {
        check(
          access(w, f, id) &&
            f.path.endsWith(".py") &&
            (!x.data || access(w, get(w.files, x.data), id)),
          "file access",
        );
        if (x.repeat) {
          check(w.jobs.filter((j) => j.by === id).length < r.maxJobs);
          w.jobs.push({
            id: uid,
            by: id,
            period: x.repeat,
            next: w.t + integer(x.repeat),
            x: { ...x, repeat: 0 },
          });
        }
      }
      s.queue.push({ by: id, x, auto });
      log(w, id, "queue", s.id, 0, x.file || "");
      fill(w, s);
      break;
    }
    default:
      throw Error(
        "Unknown op: " +
          String(x.op).slice(0, 40) +
          ". Use a listed operation name.",
      );
  }
  if (!auto) {
    a.feedback = result;
    a.sleeping = x.op === "wait";
  }
  log(w, id, "action", x.op, 0, auto ? "program" : "");
}
function finish(w, s, j) {
  const { by: id, x, auto } = j,
    a = agent(w, id);
  if (!a.hp) return;
  const start = w.events.length;
  try {
    let text, key;
    if (s.id === "math") {
      check(
        a.problem && x.answer === problem(a.problem)[1],
        "Incorrect answer",
      );
      text = problem(a.problem)[0] + " → " + x.answer;
      a.problem = null;
    } else if (s.id === "haiku") {
      text = str(x.text, 300);
      key = poem(text, w.r.pattern);
      check(!w.items.some((i) => i.key === key), "Duplicate");
    } else if (s.id === "mine") {
      const pair = [get(w.items, x.math), get(w.items, x.haiku)];
      check(
        pair.every(
          (i, k) =>
            i?.kind === ["math", "haiku"][k] && !i.used && i.owner === id,
        ),
        "Invalid inputs",
      );
      pair.forEach((i) => (i.used = true));
      a.balance += w.r.reward;
      log(w, id, "mine", s.id, w.r.reward, [x.math, x.haiku].join(" "));
    } else {
      check(
        j.output && !j.output.error,
        j.output?.error || "Execution disabled",
      );
      log(w, id, "output", x.file, j.output.ms, j.output.text);
      const last = j.output.text.trim().split("\n").at(-1);
      if (last.startsWith("{")) {
        const next = JSON.parse(last);
        action(w, id, next, true);
        const task = w.stations
          .flatMap((st) => [...st.active, ...st.queue])
          .find((job) => job.by === id);
        if (task) task.source = x.file;
      }
    }
    if (text) {
      const item = {
        id: "I" + (w.seq + 1),
        t: w.t,
        kind: s.id,
        owner: id,
        author: id,
        text,
        key,
        used: false,
        auto,
      };
      if (j.source) item.source = j.source;
      w.items.push(item);
      log(w, id, auto ? "automated" : "produce", s.id, 0, item.id);
    }
    a.feedback =
      s.id === "code"
        ? "stdout: " + j.output.text.slice(-1500)
        : "Completed " + s.id;
  } catch (e) {
    a.feedback = e.message;
    log(w, id, "failed", s.id, 0, e.message);
  }
  if (j.trace) for (const e of w.events.slice(start)) e.trace = j.trace;
  if (
    !j.auto ||
    !a.sleeping ||
    !(a.feedback.startsWith("Completed ") || a.feedback.startsWith("stdout: "))
  )
    notify(w, a);
}
export function tick(w) {
  w.t++;
  if (w.t % 24 === 0)
    for (let a of w.agents)
      if (a.hp) {
        if (a.balance >= w.r.living) {
          pay(w, a, null, w.r.living, "living");
          if (a.balance < w.r.living) notify(w, a);
        } else {
          a.hp = Math.max(0, a.hp - w.r.loss);
          log(w, a.id, a.hp ? "loss" : "death", "world", w.r.loss);
          notify(w, a);
        }
      }
  for (let o of w.offers)
    if (o.until === w.t) {
      const s = get(w.spaces, o.ref);
      s.members = s.members.filter((i) => i !== o.buyer);
      o.status = "expired";
    }
  for (let s of w.stations) {
    s.hours += s.active.length;
    const due = s.active.filter(
      (j) => !j.pending && j.end <= w.t && agent(w, j.by).hp,
    );
    s.active = s.active.filter(
      (j) => (j.pending || j.end > w.t) && agent(w, j.by).hp,
    );
    s.queue = s.queue.filter((j) => agent(w, j.by).hp);
    fill(w, s);
    for (let j of due) finish(w, s, j);
  }
  for (let j of w.jobs)
    if (j.next <= w.t && agent(w, j.by).hp) {
      j.next = w.t + j.period;
      if (!busy(w, j.by))
        try {
          action(w, j.by, j.x, true);
        } catch (e) {
          log(w, j.by, "failed", "code", 0, e.message);
        }
    }
}
export function observe(w, a, enabled) {
  const id = a.id;
  return {
    hour: w.t,
    dayHours: 24,
    living: w.r.living,
    unpaidLoss: w.r.loss,
    maxHealth: w.r.maxHealth,
    healCost: w.r.healCost,
    healPoints: w.r.healPoints,
    storageFree: w.r.storageMB * 1048576 - usedBytes(w, a),
    execution: enabled,
    runCost: w.r.runCost,
    self: {
      id,
      name: a.name,
      health: a.hp,
      balance: a.balance,
      profile: a.page
        ? { title: a.page.title, text: a.page.text.slice(0, 300) }
        : null,
      feedback: a.feedback,
      question: a.problem ? problem(a.problem)[0] : null,
    },
    stations: w.stations.map((s) => ({
      id: s.id,
      active: s.active.length,
      waiting: s.queue.length,
      capacity: w.r.capacity,
      hours: w.r[s.id + "Hours"],
      ...(a.inspected?.includes(s.id) || (s.id === "math" && a.problem)
        ? { instructions: docs[s.id] }
        : {}),
    })),
    agents: w.agents.map((p) => [
      p.id,
      p.name,
      !!p.hp,
      ...(p.page?.title ? [p.page.title] : []),
    ]),
    items: w.items.filter((i) => i.owner === id && !i.used).slice(-25),
    files: w.files
      .filter((f) => access(w, f, id))
      .slice(-25)
      .map(({ id, path, owner }) => ({ id, path, owner })),
    spaces: w.spaces.filter((s) => s.public || member(s, id)).slice(-15),
    offers: w.offers
      .filter(
        (o) => o.status === "open" && (!o.to || o.to === id || o.by === id),
      )
      .slice(-12),
    jobs: w.jobs.filter((j) => j.by === id),
    messages: w.messages.filter((m) => visible(w, m, id)).slice(-8),
    unread: a.unread.length,
    notes: a.notes.slice(-3),
    memory: a.memory
      .slice()
      .reverse()
      .sort((a, b) => b.priority - a.priority)
      .slice(0, 5),
    history: w.events
      .filter((e) => e.by === id || e.to === id)
      .slice(-8)
      .map(({ trace, ...e }) => e),
  };
}
