import { Comparison } from "./research";
import React, {
  useContext,
  useState,
  useEffect,
  useRef,
  useMemo,
  lazy,
  Suspense,
} from "react";
import {
  Download,
  Upload,
  Trash2,
  Save,
  Search,
  Play,
  Pause,
  GitBranch,
  ArrowLeft,
  Lock,
  Folder,
  File,
  Monitor,
  Settings,
} from "lucide-react";
import { C, Stations, Events, time, sum } from "./main";
import { Avatar } from "./planet";
const Graph = lazy(() => import("./graph"));
const Editor = lazy(() => import("./editor"));
function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: "application/octet-stream" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function Json({ data }) {
  const text = JSON.stringify(data, null, 2);
  return (
    <pre dir="ltr">
      {text.length > 60000 ? text.slice(0, 60000) + "\n…" : text}
    </pre>
  );
}
// Builds its content only while open: closed panels cost the phone nothing.
function Panel({ title, children, start = false }) {
  const [open, set] = useState(start);
  return (
    <details open={open} onToggle={(e) => set(e.currentTarget.open)}>
      <summary>{title}</summary>
      {open && children()}
    </details>
  );
}
function SearchBox({ value, set }) {
  const { t } = useContext(C);
  return (
    <input
      style={{ flex: 1, minWidth: 120 }}
      placeholder={t("بحث…", "Search…")}
      value={value}
      onChange={(e) => set(e.target.value)}
    />
  );
}
function matches(x, q) {
  return !q || JSON.stringify(x).toLowerCase().includes(q.toLowerCase());
}
const money = (x) => "$" + x.toFixed(6);
function Stats({ items }) {
  return (
    <div className="grid">
      {items.map(([k, v]) => (
        <div key={k} className="card">
          <p>{k}</p>
          <bdi>{v}</bdi>
        </div>
      ))}
    </div>
  );
}
function Device({ a }) {
  const { w, d, t, open } = useContext(C),
    s = w.stations.find((s) =>
      [...s.active, ...s.queue].some((j) => j.by === a.id),
    );
  return (
    <button className="card" onClick={() => open(a.id)}>
      <div className="row">
        <Avatar id={a.id} />
        <bdi>{a.name}</bdi>
        <div className="spacer" />
        {!a.hp
          ? t("متوفى", "Dead")
          : s?.id ||
            (d.pending.includes(a.id)
              ? t("يعالج", "Thinking")
              : t("متاح", "Idle"))}
      </div>
      <div className="row">
        <bdi>{a.hp} HP</bdi>
        <meter min="0" max={w.r.maxHealth} value={a.hp} />
        <bdi>{a.balance} CR</bdi>
      </div>
      <p>
        {t("غير مقروء", "Unread")} {a.unread.length} · {t("الاستيقاظ", "Wake")}{" "}
        <bdi>{a.wake > 1e9 ? "—" : a.wake + " h"}</bdi>
      </p>
    </button>
  );
}
function Workspace({ a }) {
  const { w, t, d, open } = useContext(C);
  if (!a) return <p>—</p>;
  let id = a.id;
  return (
    <>
      <div className="row">
        <select value={id} onChange={(e) => open(e.target.value)}>
          {w.agents.map((x) => (
            <option key={x.id}>{x.id}</option>
          ))}
        </select>
        <bdi>{w.r.overrides[id] || w.r.model}</bdi>
      </div>
      <Device a={a} />
      <div className="row">
        {[3, 4, 5, 8].map((k, i) => (
          <button className="btn" key={k} onClick={() => open(k)}>
            {t(
              ["المراسلات", "الملفات", "الطرفية", "السجل"][i],
              ["Messages", "Files", "Terminal", "History"][i],
            )}
          </button>
        ))}
      </div>
      <pre>{a.feedback || "—"}</pre>
      <Panel title={t("المخزون والعمليات", "Inventory and jobs")}>
        {() => (
          <>
            <Json
              data={{
                items: w.items.filter((i) => i.owner === id),
                jobs: w.jobs.filter((i) => i.by === id),
                permissions: w.spaces.filter(
                  (s) => s.owner === id || s.members?.includes(id),
                ),
                resources: w.stations.flatMap((s) =>
                  s.active.filter((j) => j.by === id),
                ),
              }}
            />
          </>
        )}
      </Panel>
      <Panel title={t("الملاحظات والذاكرة", "Notes and memory")}>
        {() => (
          <>
            <Json data={{ notes: a.notes, memory: a.memory }} />
          </>
        )}
      </Panel>
      <Panel title={t("الملفات والمشاريع", "Files and projects")}>
        {() => (
          <>
            <Files owner={id} />
          </>
        )}
      </Panel>
      <Panel title={t("المراسلات", "Messages")}>
        {() => <Messages owner={id} />}
      </Panel>
      <Events
        list={w.events
          .filter((e) => e.by === id || e.to === id)
          .reverse()
          .slice(0, 100)}
      />
    </>
  );
}
function Messages({ owner }) {
  const { w, t } = useContext(C),
    [who, choose] = useState(owner || ""),
    [q, set] = useState(""),
    [channel, room] = useState("");
  const list = w.messages.filter(
    (m) =>
      (!who ||
        m.by === who ||
        m.to === who ||
        w.spaces.some(
          (s) =>
            s.id === m.to &&
            (s.public || s.owner === who || s.members.includes(who)),
        )) &&
      (!channel || m.to === channel) &&
      matches(m, q),
  );
  return (
    <>
      <div className="row">
        <SearchBox value={q} set={set} />
        <select value={who} onChange={(e) => choose(e.target.value)}>
          <option value="">{t("كل الوكلاء", "Agents")}</option>
          {w.agents.map((a) => (
            <option key={a.id}>{a.id}</option>
          ))}
        </select>
        <select value={channel} onChange={(e) => room(e.target.value)}>
          <option value="">{t("القنوات والمحادثات", "All channels")}</option>
          {[...w.spaces, ...w.agents].map((s) => (
            <option key={s.id} value={s.id}>
              {s.name || s.id}
            </option>
          ))}
        </select>
      </div>
      {!list.length && <p>{t("لا توجد رسائل", "No messages")}</p>}
      {list
        .slice(-200)
        .reverse()
        .map((m) => (
          <div key={m.id} className="card">
            <bdi>
              {m.id} · {m.by} → {m.to} · {m.t}h · {m.reply}
            </bdi>
            <p dir="auto">{m.text}</p>
            {m.file && (
              <details>
                <summary>{m.file}</summary>
                <Files only={m.file} />
              </details>
            )}
          </div>
        ))}
    </>
  );
}
function PythonTest() {
  const { t, d, python } = useContext(C),
    [rows, set] = useState([]),
    [busy, wait] = useState(false);
  async function test() {
    wait(true);
    set([]);
    const rules = { ramMB: 256, timeoutSeconds: 60 };
    for (const [name, code] of [
      ["Python", "print(sum(range(10)))"],
      ["Python ×2", "print(sum(range(10)))"],
      ["NumPy", "import numpy as np\nprint(np.arange(10).sum())"],
      [
        "SymPy",
        "import sympy as s\nprint(s.integrate(s.Symbol('x'), (s.Symbol('x'), 0, s.sqrt(90))))",
      ],
    ]) {
      const start = performance.now(),
        out = await python.run(rules, code, {});
      set((l) => [
        ...l,
        [
          name,
          out.error
            ? out.error.slice(-120)
            : ((performance.now() - start) / 1000).toFixed(1) +
              " s · " +
              Math.round(out.wasm / 1048576) +
              " MB",
        ],
      ]);
      if (out.error) break;
    }
    wait(false);
  }
  return (
    <>
      <button className="btn" disabled={busy || d.running} onClick={test}>
        <Play />
        {busy
          ? t("يجري الاختبار…", "Testing…")
          : t("اختبر Python على هذا الجهاز", "Test Python on this device")}
      </button>
      {!!rows.length && <Stats items={rows} />}
    </>
  );
}
function Files({ owner, terminal, only }) {
  const { w, t, d } = useContext(C),
    [q, set] = useState(""),
    [id, select] = useState(""),
    [v, version] = useState(-1),
    [path, go] = useState("");
  const all = [
    ...w.files,
    ...w.items.map((i) => ({
      ...i,
      path: i.kind + "/" + i.id + ".txt",
      versions: [{ text: i.text, t: i.t, by: i.author }],
    })),
  ]
    .filter(
      (f) =>
        (!owner || f.owner === owner) &&
        (!only || f.id === only) &&
        (!terminal || f.path.endsWith(".py")),
    )
    .map((f) => ({ ...f, full: (f.space || f.owner) + "/" + f.path }));
  const files = all.filter((f) =>
    q ? matches(f, q) : f.full.startsWith(path),
  );
  const dirs = [
    ...new Set(
      files
        .map((f) => f.full.slice(path.length).split("/"))
        .filter((a) => a.length > 1)
        .map((a) => a[0]),
    ),
  ];
  const f = all.find((x) => x.id === id) || files[0],
    item = f?.versions.at(v) || f?.versions.at(-1);
  return (
    <>
      {terminal && (
        <p>
          {d.enabled
            ? t(
                "برامج الوكلاء تعمل داخل إطار معزول على جهازك",
                "Agent programs run in an isolated frame on your device",
              )
            : t("تنفيذ Python معطّل", "Python execution disabled")}
        </p>
      )}
      {terminal && <PythonTest />}
      <div className="row">
        <SearchBox value={q} set={set} />
        <code>/{path}</code>
      </div>
      {!q && (
        <div className="row" dir="ltr">
          {path && (
            <button
              onClick={() =>
                go(
                  path
                    .split("/")
                    .slice(0, -2)
                    .map((x) => x + "/")
                    .join(""),
                )
              }
            >
              ..
            </button>
          )}
          {dirs.map((x) => (
            <button
              key={x}
              onClick={() => {
                select("");
                go(path + x + "/");
              }}
            >
              <Folder />
              {x}
            </button>
          ))}
        </div>
      )}
      <div className="row">
        {files
          .filter((f) => q || !f.full.slice(path.length).includes("/"))
          .slice(-150)
          .map((x) => (
            <button
              key={x.id}
              onClick={() => {
                select(x.id);
                version(-1);
              }}
            >
              <File />
              <code>{x.full}</code>
            </button>
          ))}
      </div>
      {!files.length ? (
        <p>{t("لا توجد ملفات", "No files")}</p>
      ) : (
        f && (
          <>
            <div className="row">
              <code>
                {f.full} · {f.owner} · {f.id}
              </code>
              <select value={v} onChange={(e) => version(+e.target.value)}>
                <option value="-1">{t("الأحدث", "Latest")}</option>
                {f.versions.map((z, i) => (
                  <option key={i} value={i}>
                    v{i + 1} · {z.by} · {z.t}h
                  </option>
                ))}
              </select>
              <button
                onClick={() => download(f.path.split("/").at(-1), item.text)}
              >
                <Download />
              </button>
            </div>
            {f.path.endsWith(".py") ? (
              <Suspense>
                <Editor value={item.text} />
              </Suspense>
            ) : (
              <pre>{item.text}</pre>
            )}
          </>
        )
      )}
      {terminal && (
        <>
          <Json data={w.jobs} />
          <Events
            list={w.events
              .filter(
                (e) =>
                  ["output", "compute"].includes(e.type) || e.to === "code",
              )
              .slice(-200)
              .reverse()}
          />
        </>
      )}
    </>
  );
}
function Economy() {
  const { w, t } = useContext(C),
    a = w.agents,
    total = sum(a, "balance"),
    trades = w.events.filter((e) => e.type === "trade"),
    auto = w.items.filter((i) => i.auto);
  const g =
    a.reduce(
      (v, p) => v + a.reduce((z, b) => z + Math.abs(p.balance - b.balance), 0),
      0,
    ) / (2 * a.length * total || 1);
  return (
    <>
      <Stats
        items={[
          [t("الكتلة النقدية", "Supply"), total + " CR"],
          ["Gini", g.toFixed(3)],
          [
            t("متوسط الصفقة", "Mean trade"),
            trades.length
              ? (sum(trades, "amount") / trades.length).toFixed(2)
              : "—",
          ],
          [
            t("الإنتاج اليومي", "Output per day"),
            w.t ? ((w.items.length * 24) / w.t).toFixed(1) : "—",
          ],
          [
            t("الإنتاج الآلي", "Automated"),
            auto.length + " / " + w.items.length,
          ],
          [
            t("تكاليف المعيشة", "Living costs"),
            sum(
              w.events.filter((e) => e.type === "living"),
              "amount",
            ),
          ],
        ]}
      />
      {a.map((x) => (
        <div className="row" key={x.id}>
          <code>{x.id}</code>
          <progress
            style={{ flex: 1 }}
            value={x.balance}
            max={Math.max(...a.map((p) => p.balance), 1)}
          />
          <code>{x.balance} CR</code>
        </div>
      ))}
      <Panel title={t("العروض والملكية", "Offers & ownership")}>
        {() => (
          <>
            <Json data={[w.offers, w.spaces, w.items]} />
          </>
        )}
      </Panel>
      <Events
        list={w.events
          .filter((e) =>
            [
              "birth",
              "mine",
              "living",
              "heal",
              "compute",
              "trade",
              "transfer",
            ].includes(e.type),
          )
          .slice(-200)
          .reverse()}
      />
    </>
  );
}
function Transfer() {
  const { t, d, w, engine, control, notify } = useContext(C),
    [busy, wait] = useState(false),
    file = useRef();
  async function run(fn) {
    wait(true);
    try {
      await fn();
    } catch (e) {
      notify(e.message);
    }
    wait(false);
  }
  return (
    <section className="compare">
      <h3>{t("نقل الحضارة", "Move this civilization")}</h3>
      <p>
        {t(
          "التصدير نسختك الاحتياطية: العالم الحالي بأحداثه وملفاته وقراراته ومصروفه، دون المفتاح ودون نقاط الحفظ. الاستيراد يحفظ العالم الحالي كنقطة تلقائية أولاً.",
          "Export is your backup: the current world with its events, files, decisions and spending, without your key or checkpoints. Importing first keeps the current world as an automatic checkpoint.",
        )}
      </p>
      <div className="row">
        <button
          className="btn primary"
          disabled={busy || d.running}
          onClick={() =>
            run(async () =>
              download(
                "genesis-day" + (1 + Math.floor(w.t / 24)) + ".genesis.gz",
                await engine.export(),
              ),
            )
          }
        >
          <Download />
          {t("تصدير الحضارة", "Export civilization")}
        </button>
        <button
          className="btn"
          disabled={busy || d.running}
          onClick={() => file.current.click()}
        >
          <Upload />
          {t("استيراد حضارة", "Import civilization")}
        </button>
        <input
          ref={file}
          type="file"
          hidden
          onChange={(e) => {
            const [f] = e.target.files;
            e.target.value = "";
            if (f) run(() => control("import", f));
          }}
        />
      </div>
    </section>
  );
}
function Timeline() {
  const { t, d, w, engine, control } = useContext(C),
    [q, set] = useState(""),
    [h, hour] = useState(null),
    [snap, show] = useState(null),
    [play, run] = useState(false),
    [a, from] = useState(0),
    [b, mid] = useState(Math.floor(w.t / 2)),
    [threshold, limit] = useState(10),
    [watch, eventsToWatch] = useState(
      JSON.parse(
        localStorage.watch ||
          '["trade","private","project","automated","space","death"]',
      ),
    );
  useEffect(() => {
    let active = true;
    if (h != null)
      engine
        .at(h, w.arm)
        .then((r) => active && show(r))
        .catch(() => {});
    return () => (active = false);
  }, [h]);
  useEffect(() => {
    if (!play) return;
    const handle = setInterval(
      () => hour((p) => (p >= w.t ? w.t : p + 1)),
      800,
    );
    return () => clearInterval(handle);
  }, [play, w.t]);
  const view = h != null && snap ? snap : w,
    events = view.events.filter((x) => matches(x, q));
  const output = (l, r) => w.events.filter((e) => e.t >= l && e.t < r);
  return (
    <>
      <Transfer />
      <Comparison />
      <p>
        {t(
          "اضغط حدثاً بمعيّن بنفسجي لفحص القرار.",
          "Select an event with a purple diamond to inspect the decision.",
        )}
      </p>
      <div className="row">
        <button
          className="btn"
          onClick={() => {
            if (h === null) hour(d.first);
            run(!play);
          }}
        >
          {play ? <Pause /> : <Play />}
          {t("إعادة العرض", "Replay")}
        </button>
        <bdi>
          {h ?? w.t} / {w.t} h
        </bdi>
        <button
          onClick={() => {
            hour(null);
            run(false);
          }}
        >
          {t("الآن", "Now")}
        </button>
        <button
          className="btn"
          onClick={() =>
            control("save", {
              t: h,
              label: prompt(t("تسمية العلامة", "Bookmark")) || "★",
            })
          }
        >
          <Save />
          {t("علامة", "Bookmark")}
        </button>
        <button
          onClick={() =>
            download("genesis.json", JSON.stringify({ view, bills: d.bills }))
          }
        >
          JSON
        </button>
        <button
          onClick={() =>
            download(
              "events.csv",
              "id,t,by,type,to,amount,detail\n" +
                events
                  .map((e) =>
                    Object.values(e)
                      .map(
                        (x) =>
                          '"' +
                          String(x)
                            .replace(/^[=+@-]/, "'$&")
                            .replaceAll('"', '""') +
                          '"',
                      )
                      .join(","),
                  )
                  .join("\n"),
            )
          }
        >
          CSV
        </button>
      </div>
      <input
        type="range"
        dir="ltr"
        min={d.first}
        max={w.t}
        value={h ?? w.t}
        onChange={(e) => hour(+e.target.value)}
      />
      <Panel title={t("الحالة المسجلة", "Recorded state")}>
        {() => (
          <>
            <Json data={view} />
          </>
        )}
      </Panel>
      <details open>
        <summary>
          {t(
            "نقاط الحفظ · الاستعادة تفتح فرعاً جديداً",
            "Checkpoints · load as new branch",
          )}
        </summary>
        {d.saves.map((s) => (
          <div className="row" key={s.id}>
            <button
              className="btn"
              disabled={d.running}
              onClick={() => control("load", s.id)}
            >
              <GitBranch />
              {s.label} · {s.t}h
            </button>
            <button
              title={t("حذف", "Delete")}
              onClick={() =>
                confirm(
                  t("حذف نقطة الحفظ نهائياً؟", "Delete this checkpoint?") +
                    "\n" +
                    s.label,
                ) && control("drop", s.id)
              }
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </details>
      <Panel title={t("مقارنة فترتين", "Compare periods")}>
        {() => (
          <>
            <div className="grid">
              {[
                [a, from],
                [b, mid],
              ].map(([v, f], i) => (
                <label key={i}>
                  {i ? "B" : "A"}
                  <input
                    type="number"
                    value={v}
                    onChange={(e) => f(+e.target.value)}
                  />
                </label>
              ))}
            </div>
            {[
              [a, b],
              [b, w.t + 1],
            ].map(([l, r], i) => (
              <pre key={i}>
                {l}–{r - 1} h · {output(l, r).length} events ·{" "}
                {sum(
                  output(l, r).filter((e) => e.type === "mine"),
                  "amount",
                )}{" "}
                minted
              </pre>
            ))}
          </>
        )}
      </Panel>
      <details>
        <summary>
          {t(
            "الأحداث الأولى والتغيرات المالية",
            "Firsts and financial changes",
          )}
        </summary>
        <input
          type="number"
          value={threshold}
          onChange={(e) => limit(+e.target.value)}
        />
        <div className="row">
          {["trade", "private", "project", "automated", "space", "death"].map(
            (k) => (
              <button
                key={k}
                className={watch.includes(k) ? "mint" : ""}
                onClick={() => {
                  const list = watch.includes(k)
                    ? watch.filter((x) => x !== k)
                    : [...watch, k];
                  localStorage.watch = JSON.stringify(list);
                  eventsToWatch(list);
                }}
              >
                {k}
              </button>
            ),
          )}
        </div>
        <Events
          list={watch
            .map((k) =>
              events.find((e) =>
                k === "project"
                  ? e.type === "create" && e.detail.endsWith(".py")
                  : k === "private"
                    ? e.type === "channel" &&
                      view.spaces.some((s) => s.id === e.to && !s.public)
                    : e.type === k,
              ),
            )
            .filter(Boolean)
            .concat(
              events
                .filter(
                  (e) =>
                    ["mine", "trade", "transfer"].includes(e.type) &&
                    e.amount >= threshold,
                )
                .slice(-200),
            )}
        />
      </details>
      <SearchBox value={q} set={set} />
      <Events list={[...events].reverse().slice(0, 300)} />
    </>
  );
}
const labels = {
  population: "عدد الوكلاء",
  health: "الصحة الأولية",
  maxHealth: "الصحة القصوى",
  currency: "الرصيد الأولي",
  living: "المعيشة اليومية",
  loss: "خسارة الصحة",
  reward: "عائد التعدين",
  healCost: "تكلفة العلاج",
  healPoints: "نقاط العلاج",
  storageMB: "التخزين MB",
  capacity: "سعة المحطة",
  mathHours: "ساعات الرياضيات",
  haikuHours: "ساعات الهايكو",
  mineHours: "ساعات التعدين",
  codeHours: "ساعات البرمجة",
  pattern: "مقاطع الهايكو",
  cooldown: "مهلة القرارات بالساعات",
  maxMessage: "طول الرسالة",
  maxJobs: "الأعمال المجدولة",
  ramMB: "الذاكرة MB",
  timeoutSeconds: "مهلة البرنامج بالثواني",
  runCost: "تكلفة التنفيذ",
  budget: "ميزانية التجربة $",
  burst: "أقصى طلبات للوكيل في دقيقة",
  model: "النموذج",
  provider: "المزوّد الاختياري",
  temperature: "الحرارة",
  reasoning: "الاستدلال الاختياري",
  context: "حجم السياق",
  output: "حد الإخراج",
  timeout: "مهلة الطلب",
  retries: "المحاولات الإضافية",
  concurrency: "الطلبات المتزامنة",
  interval: "الاستيقاظ الدوري بالساعات",
  jitter: "التفاوت الأقصى بالساعات",
};
function Config() {
  const { w, d, t, control, switchLang, inspect } = useContext(C),
    [r, edit] = useState(w.r),
    [secret, write] = useState("");
  const bills = d.bills,
    spent = sum(bills, "cost"),
    hours = w.t,
    days = [...new Set(bills.map((b) => Math.floor(b.t / 24)))];
  const field = (k) => (
    <label key={k}>
      {t(labels[k], k)}
      <input
        dir="ltr"
        type={typeof d.defaults[k] === "number" ? "number" : "text"}
        step="any"
        value={r[k]}
        onChange={(e) =>
          edit({
            ...r,
            [k]:
              typeof d.defaults[k] === "number"
                ? Number(e.target.value)
                : e.target.value,
          })
        }
      />
    </label>
  );
  return (
    <>
      <div className="row">
        <button className="btn" onClick={switchLang}>
          English / العربية
        </button>
        <bdi>
          {w.r.mode} · {w.r.model}
        </bdi>
      </div>
      {w.r.mode === "live" && (
        <p className="mint">
          {t(
            "اربط المفتاح وفعّل الإنفاق أسفل هذه النافذة، ثم أغلقها واضغط تشغيل.",
            "Connect and enable below. Close this window and press Start.",
          )}
        </p>
      )}
      <Comparison />
      <h2>{t("إنشاء عالم جديد", "Create world")}</h2>
      <p>
        {t(
          "أوقف العالم أولاً. تُحفظ لقطة تلقائية قبل الانتقال. التفعيل المدفوع منفصل عن الإنشاء.",
          "Pause first. Switching saves a snapshot. Live activation is separate.",
        )}
      </p>
      <div className="grid">
        <label>
          {t("نوع العالم", "Mode")}
          <select
            value={r.mode}
            onChange={(e) => edit({ ...r, mode: e.target.value })}
          >
            <option value="demo">{t("تجريبي محلي", "Local demo")}</option>
            <option value="live">OpenRouter</option>
          </select>
        </label>
        {["population", "budget", "burst", "model"].map(field)}
      </div>
      <details>
        <summary>
          {t("قوانين العالم والموارد", "World rules & resources")}
        </summary>
        <div className="grid">
          {Object.keys(labels).slice(1, 22).map(field)}
        </div>
      </details>
      <details>
        <summary>OpenRouter · {t("إعدادات النموذج", "Model settings")}</summary>
        <div className="grid">{Object.keys(labels).slice(25).map(field)}</div>
        {w.agents.map((a) => (
          <label key={a.id}>
            {a.id}
            <input
              dir="ltr"
              value={r.overrides[a.id] || ""}
              placeholder={r.model}
              onChange={(e) =>
                edit({
                  ...r,
                  overrides: { ...r.overrides, [a.id]: e.target.value },
                })
              }
            />
          </label>
        ))}
      </details>
      <div className="row">
        <button
          className="btn primary"
          disabled={d.running}
          onClick={() => control("new", r)}
        >
          {t("إنشاء العالم", "Create world")}
        </button>
        <button
          className="btn"
          disabled={d.running}
          onClick={() => control("pair", r)}
        >
          {t("إنشاء مقارنة A/B", "Create A/B trial")}
        </button>
        <button onClick={() => edit(d.defaults)}>
          {t("القيم الافتراضية", "Defaults")}
        </button>
      </div>
      <details open={w.r.mode === "live"}>
        <summary>
          OpenRouter · {t("الاتصال والتكاليف", "Connection & spend")}
        </summary>
        <p>
          {t(
            "استخدم مفتاحاً محدود الميزانية. يبقى في ذاكرة هذه الصفحة فقط ويُرسل إلى OpenRouter مباشرة. تعيد إدخاله بعد إغلاق الصفحة.",
            "Use a capped key. It stays in this page's memory only and goes straight to OpenRouter. Enter it again after closing the page.",
          )}
        </p>
        <div className="row">
          <input
            style={{ flex: 1 }}
            type="password"
            autoComplete="off"
            dir="ltr"
            placeholder={d.key ? "••••••••" : "OpenRouter API key"}
            value={secret}
            onChange={(e) => write(e.target.value)}
          />
          <button
            className="btn"
            disabled={d.running}
            onClick={() => {
              control("key", secret);
              write("");
            }}
          >
            <Lock />
            {t("ربط", "Connect")}
          </button>
        </div>
        <button
          className="btn"
          disabled={w.r.mode !== "live" || d.running || !d.key || d.live}
          onClick={() => control("enable")}
        >
          {d.live
            ? t("مفعّل · اضغط تشغيل", "Enabled · press start")
            : t(
                "تحقق وفعّل الإنفاق لهذا العالم",
                "Verify and enable paid requests",
              )}
        </button>
        <Panel title={t("سجل طلبات النموذج", "Request log")}>
          {() => (
            <>
              {bills
                .slice(-200)
                .reverse()
                .map((b) => (
                  <button
                    className="btn"
                    disabled={!b.trace}
                    key={b.id}
                    onClick={() => inspect(b.trace)}
                  >
                    <bdi>
                      #{b.id} · {b.arm || "A"} · {b.by} · {b.t}h ·{" "}
                      {b.cost == null ? "~" : ""}
                      {money(b.cost ?? b.reserve)}
                    </bdi>
                  </button>
                ))}
            </>
          )}
        </Panel>
        <Stats
          items={[
            [t("التكلفة", "Cost"), money(spent)],
            [t("طلبات", "Requests"), bills.length],
            ["Input", sum(bills, "input")],
            ["Output", sum(bills, "output")],
            ["Cached", sum(bills, "cached")],
            ["Reasoning", sum(bills, "reasoning")],
            [t("المتبقي للمفتاح", "Key remaining"), d.limit ?? "—"],
            [
              t("الساعات الافتراضية المقدّرة", "Estimated sim hours"),
              spent
                ? Math.max(0, Math.floor(hours * (w.r.budget / spent - 1)))
                : "—",
            ],
            [
              t("حجوزات", "Reserved"),
              money(
                sum(
                  bills.filter((x) => x.cost == null),
                  "reserve",
                ),
              ),
            ],
            ...w.agents.map((a) => [
              a.id,
              money(
                sum(
                  bills.filter(
                    (x) => x.by === a.id && (x.arm || "A") === (w.arm || "A"),
                  ),
                  "cost",
                ),
              ),
            ]),
            ...days.map((i) => [
              "D" + i,
              money(
                sum(
                  bills.filter((x) => Math.floor(x.t / 24) === i),
                  "cost",
                ),
              ),
            ]),
          ]}
        />
      </details>
    </>
  );
}
export function AppView({ id }) {
  const { w } = useContext(C);
  return typeof id === "string" ? (
    <Workspace a={w.agents.find((a) => a.id === id)} />
  ) : (
    [
      null,
      <div className="grid">
        {w.agents.map((a) => (
          <Device a={a} key={a.id} />
        ))}
      </div>,
      <Suspense>
        <Graph />
      </Suspense>,
      <Messages />,
      <Files />,
      <Files terminal />,
      <Economy />,
      <Stations full />,
      <Timeline />,
      <Config />,
    ][id]
  );
}
