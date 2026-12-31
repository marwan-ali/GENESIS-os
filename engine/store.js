// IndexedDB persistence. Writes are issued synchronously (IndexedDB clones
// values at put time and orders transactions), so a frame is always coherent.
import { check } from "./world.js";
const KEEP = 168, // hourly frames kept for the last week, daily before that
  AUTO = 8; // automatic checkpoints kept
const LISTS = ["events", "messages", "items", "files"];
const uuid = () => crypto.randomUUID();
const wait = (req) =>
  new Promise((ok, fail) => {
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
const under = (...prefix) => IDBKeyRange.bound(prefix, [...prefix, []]);
export class Store {
  static async open(name = "genesis") {
    const s = new Store(),
      req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      for (const k of [
        "records",
        "frames",
        "meta",
        "saves",
        "states",
        "traces",
      ])
        req.result.createObjectStore(k);
      req.result
        .createObjectStore("bills")
        .createIndex("experiment", "experiment");
    };
    s.db = await wait(req);
    // A newer version elsewhere must be able to upgrade the schema.
    s.db.onversionchange = () => s.db.close();
    const tx = s.db.transaction(["meta", "saves", "bills"]);
    const [meta, saves, bills] = await Promise.all([
      wait(tx.objectStore("meta").get("head")),
      wait(tx.objectStore("saves").getAll()),
      wait(tx.objectStore("bills").getAllKeys()),
    ]);
    s.saves = saves.sort((a, b) => b.id - a.id);
    s.saveId = Math.max(0, ...saves.map((x) => x.id));
    s.billId = Math.max(0, ...bills);
    s.cache = {};
    s.ledger = [];
    if (meta) {
      Object.assign(s, meta);
      s.ledger = await s.read("bills", (o) =>
        o.index("experiment").getAll(s.experiment),
      );
    }
    return s;
  }
  onerror() {}
  read(name, fn) {
    return wait(fn(this.db.transaction(name).objectStore(name)));
  }
  write(names, fn) {
    return new Promise((ok, fail) => {
      let tx;
      try {
        tx = this.db.transaction(names, "readwrite");
        fn((k) => tx.objectStore(k));
      } catch (e) {
        try {
          tx?.abort();
        } catch {}
        this.cache = {};
        this.onerror(e);
        return fail(e);
      }
      tx.oncomplete = () => ok();
      tx.onabort = () => {
        // Forget what we believed was stored, the next save rewrites it.
        this.cache = {};
        this.onerror(tx.error);
        fail(tx.error || Error("Storage failure"));
      };
    });
  }
  async begin(w, experiment = uuid()) {
    this.cache = {};
    if (experiment !== this.experiment) {
      this.experiment = experiment;
      this.ledger = await this.read("bills", (o) =>
        o.index("experiment").getAll(experiment),
      );
    }
    const old = this.branch;
    this.branch = uuid();
    this.start = w.t;
    await this.save(w);
    // The previous branch lives on in its automatic checkpoint.
    if (old)
      await this.write(["records", "frames"], (o) => {
        o("records").delete(under(old));
        o("frames").delete(under(old));
      });
  }
  save(w) {
    const { branch, start, experiment } = this,
      t = w.t;
    this.t = t;
    return this.write(["records", "frames", "meta"], (o) => {
      const head = { ...w, ...(w.peer ? { peer: { ...w.peer } } : {}) },
        records = o("records");
      for (const key of LISTS)
        for (const [prefix, source, target] of w.peer
          ? [
              ["", w, head],
              ["peer.", w.peer, head.peer],
            ]
          : [["", w, head]]) {
          const k = prefix + key,
            list = source[key],
            log = key === "events" || key === "messages",
            prev = (this.cache[k] ||= []);
          for (let i = log ? prev.length : 0; i < list.length; i++) {
            const x = list[i];
            // Spent items never change again: skip comparing them.
            if (prev[i] === 1) continue;
            const mark = log || x.used ? 1 : JSON.stringify(x);
            if (mark === prev[i]) continue;
            records.put({ i, t, x }, [branch, k, i, t]);
            prev[i] = mark;
          }
          delete target[key];
        }
      o("frames").put(head, [branch, t]);
      const old = t - KEEP;
      if (old > start && old % 24) o("frames").delete([branch, old]);
      o("meta").put({ branch, t, start, experiment }, "head");
    });
  }
  // State at hour t, or the closest kept hour before it.
  async frame(t = this.t) {
    const { branch } = this,
      tx = this.db.transaction(["frames", "records"]);
    const cursor = await wait(
      tx
        .objectStore("frames")
        .openCursor(IDBKeyRange.bound([branch, 0], [branch, t]), "prev"),
    );
    check(cursor, "Missing frame");
    const head = cursor.value,
      at = head.t;
    await Promise.all(
      LISTS.flatMap((key) =>
        (head.peer
          ? [
              ["", head],
              ["peer.", head.peer],
            ]
          : [["", head]]
        ).map(async ([prefix, target]) => {
          const list = (target[key] = []);
          for (const r of await wait(
            tx.objectStore("records").getAll(under(branch, prefix + key)),
          ))
            if (r.t <= at) list[r.i] = r.x;
        }),
      ),
    );
    return head;
  }
  async mark(label, state, auto = false, protect = 0) {
    const row = {
      id: ++this.saveId,
      label,
      t: state.t,
      experiment: this.experiment,
      auto,
    };
    await this.write(["saves", "states"], (o) => {
      o("saves").put(row, row.id);
      o("states").put(state, row.id);
    });
    this.saves = [row, ...this.saves];
    for (const old of this.saves.filter((s) => s.auto).slice(AUTO))
      if (old.id !== protect) await this.drop(old.id);
    return row.id;
  }
  async drop(id) {
    const row = this.saves.find((s) => s.id === id);
    check(row, "Unknown checkpoint");
    this.saves = this.saves.filter((s) => s !== row);
    const e = row.experiment,
      orphan =
        e !== this.experiment && !this.saves.some((s) => s.experiment === e);
    const bills = orphan
      ? await this.read("bills", (o) => o.index("experiment").getAllKeys(e))
      : [];
    await this.write(["saves", "states", "bills", "traces"], (o) => {
      o("saves").delete(id);
      o("states").delete(id);
      if (orphan) {
        o("traces").delete(under(e));
        for (const k of bills) o("bills").delete(k);
      }
    });
  }
  async load(id) {
    const row = this.saves.find((s) => s.id === id);
    check(row, "Unknown checkpoint");
    const w = await this.read("states", (o) => o.get(id));
    await this.begin(w, row.experiment);
    return w;
  }
  trace(id, data) {
    const key = [this.experiment, id];
    return this.write(["traces"], (o) => o("traces").put(data, key));
  }
  async decision(id) {
    const row = await this.read("traces", (o) => o.get([this.experiment, id]));
    check(row, "Unknown decision");
    return row;
  }
  bill(row) {
    const b = { ...row, id: ++this.billId, experiment: this.experiment };
    this.ledger.push(b);
    return [b.id, this.write(["bills"], (o) => o("bills").put(b, b.id))];
  }
  settle(id, row) {
    const i = this.ledger.findIndex((b) => b.id === id),
      b = { ...this.ledger[i], ...row };
    this.ledger[i] = b;
    return this.write(["bills"], (o) => o("bills").put(b, id));
  }
  async traces() {
    const tx = this.db.transaction("traces"),
      o = tx.objectStore("traces"),
      range = under(this.experiment);
    const [keys, rows] = await Promise.all([
      wait(o.getAllKeys(range)),
      wait(o.getAll(range)),
    ]);
    return keys.map((k, i) => [k[1], rows[i]]);
  }
  async adopt(w, bills, traces) {
    const experiment = uuid();
    await this.write(["bills", "traces"], (o) => {
      for (const b of bills) {
        const id = ++this.billId;
        o("bills").put({ ...b, id, experiment }, id);
      }
      for (const [id, data] of traces) o("traces").put(data, [experiment, id]);
    });
    await this.begin(w, experiment);
  }
}
