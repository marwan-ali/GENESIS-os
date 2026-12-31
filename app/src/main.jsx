import { Decision } from "./research";
import React, {
  useState,
  useEffect,
  useRef,
  createContext,
  useContext,
} from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/ibm-plex-sans-arabic/400.css";
import "@fontsource/ibm-plex-sans-arabic/500.css";
import "@fontsource/ibm-plex-sans-arabic/600.css";
import "@fontsource/ibm-plex-mono/500.css";
import {
  Orbit,
  Monitor,
  Network,
  MessagesSquare,
  FolderOpen,
  TerminalSquare,
  ChartNoAxesCombined,
  Boxes,
  History,
  Settings,
  Play,
  Pause,
  StepForward,
  Save,
  Plus,
  Minus,
  Square,
  Copy,
  X,
  Clock3,
  Coins,
  HeartPulse,
  Activity,
  Users,
  ChevronLeft,
  ChevronRight,
  Radio,
  Calculator,
  Feather,
  CodeXml,
  Pickaxe,
  Layers,
  Globe2,
  ShieldCheck,
  CircleStop,
  Maximize2,
  Grid2X2,
  ArrowUpRight,
  PanelLeft,
  PanelRight,
  Bell,
  Database,
  FlaskConical,
  Wallet,
  Menu,
  Languages,
  ScanLine,
} from "lucide-react";
import { Planet, Avatar } from "./planet";
import { AppView } from "./views";
import "./style.css";
import { createEngine } from "../../engine/index.js";
import { Store } from "../../engine/store.js";
import { Python } from "./python";
export const C = createContext();
const icons = [
  Orbit,
  Monitor,
  Network,
  MessagesSquare,
  FolderOpen,
  TerminalSquare,
  ChartNoAxesCombined,
  Boxes,
  History,
  Settings,
];
const titles = [
  "المرصد",
  "الأجهزة",
  "الشبكة",
  "الرسائل",
  "الملفات",
  "الطرفية",
  "الاقتصاد",
  "الموارد",
  "السجل الزمني",
  "الإعدادات",
];
const en = [
  "Observatory",
  "Devices",
  "Network",
  "Messages",
  "Files",
  "Terminal",
  "Economy",
  "Resources",
  "Timeline",
  "Settings",
];
export const stations = {
  math: ["الرياضيات", "Mathematics", Calculator, "#65aaff"],
  haiku: ["الهايكو", "Haiku", Feather, "#b69bfa"],
  code: ["البرمجة", "Programming", CodeXml, "#4ad4be"],
  mine: ["التعدين", "Mining", Pickaxe, "#ecb462"],
};
export const time = (h) => String(h % 24).padStart(2, "0") + ":00";
export const sum = (list, key) => list.reduce((v, x) => v + (x[key] || 0), 0);
const names = {
  birth: "انضم إلى العالم",
  start: "بدأ العمل",
  produce: "أتم الإنتاج",
  queue: "حجز محطة",
  mine: "أتم التعدين",
  action: "اتخذ إجراءً",
  failed: "فشلت العملية",
  rejected: "رُفض الإجراء",
  living: "دفع المعيشة",
  death: "توفي",
  send: "أرسل رسالة",
  transfer: "حوّل رصيداً",
  trade: "أتم صفقة",
  loss: "خسر صحة",
  heal: "استعاد صحة",
  create: "أنشأ ملفاً",
  offer: "عرض",
  automated: "إنتاج آلي",
  compute: "تشغيل",
  output: "مخرجات",
};
const errors = {
  "Budget limit": "وصلت الميزانية لحدها",
  "Rate limit": "المزوّد يطلب التمهل، جرّب بعد قليل",
  "Invalid key": "المفتاح غير صالح",
  "Key allowance": "رصيد المفتاح منتهٍ",
  "Missing key or live world": "أنشئ عالماً بنوع OpenRouter واربط المفتاح أولاً",
  "Storage limit": "مساحة المتصفح امتلأت، صدّر الحضارة واحذف نقاط حفظ",
  "Storage failure": "تعذر الحفظ على الجهاز، صدّر الحضارة الآن",
  "Engine stopped": "توقف المحرك بسبب خطأ",
  "Provider stopped · cost reserved": "توقف الاتصال بالمزوّد، والكلفة محجوزة",
  "Unreadable file": "ملف غير مقروء",
  "Not a GENESIS file": "هذا ليس ملف حضارة",
  "File too large": "الملف كبير جداً",
  "Failed to fetch": "تعذر الاتصال بالشبكة",
};
export function Events({ list, short = false }) {
  const { t, open, inspect } = useContext(C);
  return (
    <div className="events">
      {list.map((e) => (
        <button
          data-trace={e.trace}
          title={e.trace ? t("فحص القرار", "Inspect decision") : e.id}
          className="event"
          key={e.id}
          onClick={() => (e.trace ? inspect(e.trace) : open(e.by))}
        >
          <span className="signal" />
          <bdi>{e.by}</bdi>
          <span>
            {t(names[e.type] || e.type, e.type)}{" "}
            {e.to === "world"
              ? ""
              : stations[e.to]
                ? t(...stations[e.to])
                : e.to}
          </span>
          {!short && (
            <em>
              {e.amount || ""} {e.detail}
            </em>
          )}
          <time>
            {!short ? "D" + Math.floor(e.t / 24) + " " : ""}
            {time(e.t)}
          </time>
        </button>
      ))}
    </div>
  );
}
export function Stations({ full = false }) {
  const { w, t, open } = useContext(C);
  return w.stations.map((s) => {
    const [ar, eng, I, color] = stations[s.id];
    return (
      <div key={s.id} className="station">
        <button onClick={() => open(full ? 8 : 7)}>
          <span style={{ color, background: color + "16" }}>
            <I />
          </span>
          {t(ar, eng)}
          <div className="spacer" />
          <bdi>
            {s.active.length} / {w.r.capacity}
          </bdi>
          <div className="bars">
            {Array.from({ length: w.r.capacity }, (_, i) => (
              <div
                key={i}
                style={{ background: i < s.active.length ? color : "" }}
              />
            ))}
          </div>
        </button>
        {full && (
          <>
            <p>
              {t("الإشغال", "Usage")}{" "}
              {Math.round((100 * s.hours) / Math.max(1, w.t * w.r.capacity))}% ·{" "}
              {t("الانتظار", "Queue")}{" "}
              {s.queue.map((j) => j.by).join(", ") || "—"} ·{" "}
              {s.active
                .map((j) => j.by + " (" + Math.max(0, j.end - w.t) + "h)")
                .join(" ")}
            </p>
            <Events
              list={w.events
                .filter((e) => e.to === s.id)
                .reverse()
                .slice(0, 10)}
            />
          </>
        )}
      </div>
    );
  });
}
function Dashboard() {
  const { t, w, d, open, control } = useContext(C),
    alive = w.agents.filter((a) => a.hp).length,
    spent = d.bills.reduce((s, x) => s + (x.cost ?? x.reserve), 0);
  return (
    <main>
      <div className="heading">
        <div>
          <h1>{t("المرصد العام", "Observatory")}</h1>
          <span className="sub">
            <span className="mint">●</span> {t("العالم", "World")}{" "}
            <bdi>GENESIS-{d.branch.slice(0, 4).toUpperCase()}</bdi>{" "}
            <span> / </span> {t("اليوم", "Day")} {Math.floor(w.t / 24) + 1}
          </span>
        </div>
        <div className="spacer" />
        <button
          className="btn"
          onClick={() =>
            control("save", {
              label: "Day " + (1 + Math.floor(w.t / 24)) + " · " + time(w.t),
            })
          }
        >
          <Save />
          {t("حفظ", "Save")}
        </button>
        <button className="btn primary" onClick={() => open(9)}>
          <Plus />
          {t("عالم جديد", "New world")}
        </button>
      </div>
      {w.arm && (
        <div className="row" style={{ marginBottom: 0 }}>
          <bdi className="mint">
            {w.arm} ·{" "}
            {w.arm === "A"
              ? "Do not die."
              : t("دون دافع صريح", "No explicit motive")}
          </bdi>
          <div className="spacer" />
          <button className="btn" onClick={() => open(8)}>
            {t("مقارنة", "Compare")} A/B
          </button>
        </div>
      )}
      <section className="metrics">
        {[
          [
            Users,
            t("الوكلاء الأحياء", "Living agents"),
            alive,
            " / " + w.agents.length,
            "#50dfbe",
          ],
          [
            HeartPulse,
            t("متوسط الصحة", "Mean health"),
            Math.round(
              (sum(w.agents, "hp") / w.agents.length / w.r.maxHealth) * 100,
            ),
            "%",
            "#67aafa",
          ],
          [
            Coins,
            t("الكتلة النقدية", "Money supply"),
            sum(w.agents, "balance"),
            " CR",
            "#edbb6c",
          ],
          [
            Wallet,
            t("ميزانية التجربة", "Experiment budget"),
            "$" + spent.toFixed(3),
            " / $" + w.r.budget,
            "#b79bf4",
          ],
        ].map(([I, label, value, suffix, color], index) => (
          <button key={index} onClick={() => open([1, 1, 6, 9][index])}>
            <I style={{ color }} />
            <div>
              <span>{label}</span>
              <strong>
                {value}
                <small>{suffix}</small>
              </strong>
            </div>
          </button>
        ))}
      </section>
      <div className="workspace">
        <section className="planet">
          <h3>
            <Globe2 />
            {t("خريطة العالم", "World map")}
            <div className="spacer" />
            <button onClick={() => open(2)}>
              <Network />
              {t("عرض الشبكة", "Network")}
              <ArrowUpRight />
            </button>
          </h3>
          <Planet w={w} t={t} open={open} />
        </section>
        <aside>
          <section>
            <h3>
              <Boxes />
              {t("محطات الإنتاج", "Production stations")}
              <div className="spacer" />
              <button onClick={() => open(7)}>
                <Maximize2 />
              </button>
            </h3>
            <div className="stationlist">
              <Stations />
            </div>
          </section>
          <section className="feed">
            <h3>
              <Activity />
              {t("آخر الأحداث", "Latest events")}
              <div className="spacer" />
              <button onClick={() => open(8)}>
                {t("عرض الكل", "View all")}
                <ChevronLeft />
              </button>
            </h3>
            <Events
              short
              list={w.events
                .filter((e) => e.type !== "action")
                .slice(-30)
                .reverse()}
            />
          </section>
        </aside>
      </div>
    </main>
  );
}
function Window({ win, change, close, focus, top, title }) {
  const { t } = useContext(C),
    [menu, show] = useState(false),
    drag = useRef(),
    I = icons[win.id] || Monitor;
  function snap(left) {
    change({
      max: false,
      x: left ? 8 : innerWidth / 2,
      y: 65,
      w: innerWidth / 2 - 10,
      h: innerHeight - 110,
    });
  }
  function down(e, resize) {
    if (e.target.closest("button") || win.max) return;
    if (innerWidth < 760) {
      drag.current = { swipe: e.clientX };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    drag.current = { x: e.clientX, y: e.clientY, win, resize };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (!drag.current || drag.current.swipe != null) return;
    const { x, y, win: v, resize } = drag.current,
      dx = e.clientX - x,
      dy = e.clientY - y;
    change(
      resize
        ? {
            w: Math.max(340, Math.min(innerWidth - v.x, v.w + dx)),
            h: Math.max(240, Math.min(innerHeight - v.y, v.h + dy)),
          }
        : {
            x: Math.min(innerWidth - 180, Math.max(0, v.x + dx)),
            y: Math.max(0, Math.min(innerHeight - 90, v.y + dy)),
          },
    );
  }
  return (
    <article
      style={{
        left: Math.min(win.x, innerWidth - 180),
        top: Math.min(win.y, innerHeight - 90),
        width: win.w,
        height: win.h,
        display: win.min ? "none" : "",
      }}
      className={(win.max ? "max " : "") + (top ? "focus" : "")}
      onPointerDown={focus}
    >
      <header
        onDoubleClick={() => change({ max: !win.max })}
        onContextMenu={(e) => {
          e.preventDefault();
          show(!menu);
        }}
        onPointerDown={(e) => down(e, false)}
        onPointerMove={move}
        onPointerUp={(e) => {
          if (drag.current?.swipe != null) {
            if (Math.abs(e.clientX - drag.current.swipe) > 80)
              change({ min: true });
          } else if (
            drag.current &&
            (e.clientX <= 10 || e.clientX >= innerWidth - 10)
          )
            snap(e.clientX <= 10);
          drag.current = null;
        }}
      >
        <button onClick={() => show(!menu)}>
          <I />
        </button>
        {title}
        <div className="spacer" />
        <button onClick={() => change({ min: true })}>
          <Minus />
        </button>
        <button onClick={() => change({ max: !win.max })}>
          {win.max ? <Copy /> : <Square />}
        </button>
        <button onClick={close}>
          <X />
        </button>
      </header>
      {menu && (
        <div className="popup">
          <button
            onClick={() => {
              snap(true);
              show(false);
            }}
          >
            <PanelLeft />
            {t("يسار", "Left")}
          </button>
          <button
            onClick={() => {
              snap(false);
              show(false);
            }}
          >
            <PanelRight />
            {t("يمين", "Right")}
          </button>
        </div>
      )}
      <div className="content">
        <AppView id={win.id} />
      </div>
      <div
        className="resize"
        onPointerDown={(e) => down(e, true)}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
      />
    </article>
  );
}
function Clock() {
  const [now, tick] = useState(new Date());
  useEffect(() => {
    const h = setInterval(() => tick(new Date()), 5000);
    return () => clearInterval(h);
  }, []);
  return <time>{now.toTimeString().slice(0, 5)}</time>;
}
function App({ engine, python }) {
  const arm = useRef("A"),
    [trace, inspect] = useState(null);
  function switchArm(k) {
    arm.current = k;
    inspect(null);
    layout([]);
    sync();
  }
  const [d, update] = useState(() => engine.state()),
    [ar, lang] = useState(localStorage.lang !== "en"),
    [wins, layout] = useState(JSON.parse(localStorage.layout || "[]")),
    [toast, say] = useState(""),
    [launch, toggle] = useState(false),
    timer = useRef();
  const t = (a, b) => (ar ? a : b),
    title = (id) => (ar ? titles : en)[id] || id;
  function notify(m) {
    say(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => say(""), 3800);
  }
  const sync = () => update(engine.state(arm.current));
  async function control(op, value) {
    try {
      await engine.control(op, value);
      if (["load", "new", "repeat", "pair", "import"].includes(op)) {
        arm.current = "A";
        inspect(null);
        layout([]);
        if (value?.mode === "live") open(9);
      }
      if (["save", "key", "enable", "import", "drop"].includes(op))
        notify(t("تم بنجاح", "Done"));
      sync();
      return true;
    } catch (e) {
      sync();
      notify(
        e.message === "Enable live first"
          ? t(
              "افتح الإعدادات لربط المفتاح وتفعيل الإنفاق",
              "Connect and enable in Settings",
            )
          : e.message === "Pause first"
            ? t("أوقف المحاكاة أولاً", "Pause first")
            : t(errors[e.message], e.message) || e.message,
      );
    }
  }
  function open(id) {
    toggle(false);
    if (id === 0) return layout((l) => l.map((v) => ({ ...v, min: true })));
    layout((l) => {
      let v = l.find((x) => x.id === id),
        w = Math.min(innerWidth * 0.8, 900),
        h = Math.min(innerHeight * 0.79, 690);
      return [
        ...l.filter((x) => x !== v),
        v
          ? { ...v, min: false }
          : {
              id,
              w,
              h,
              x: (innerWidth - w) / 2 + (l.length % 4) * 16,
              y: (innerHeight - h) / 2 + (l.length % 4) * 12,
            },
      ];
    });
  }
  useEffect(() => {
    const leave = () => engine.leave();
    const visibility = () => (document.hidden ? leave() : sync());
    // Many changes can land in one hour: repaint at most twice a second.
    let due = 0;
    const off = engine.subscribe(() => {
      due ||= setTimeout(() => {
        due = 0;
        if (!document.hidden) sync();
      }, 500);
    });
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", leave);
    return () => {
      off();
      clearTimeout(due);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", leave);
    };
  }, []);
  useEffect(() => {
    localStorage.layout = JSON.stringify(wins);
  }, [wins]);
  useEffect(() => {
    document.documentElement.dir = ar ? "rtl" : "ltr";
    document.documentElement.lang = localStorage.lang = ar ? "ar" : "en";
  }, [ar]);
  useEffect(() => {
    const key = (e) => {
      if (e.key === "Escape" && trace) {
        inspect(null);
        return;
      }
      if (e.key === "Escape") {
        toggle(false);
        layout((l) => l.filter((v) => v !== l.findLast((x) => !x.min)));
      }
      if (e.altKey && /^\d$/.test(e.key)) {
        e.preventDefault();
        open(+e.key);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [trace]);
  const { w } = d,
    top = wins.findLast((x) => !x.min),
    switchLang = () => lang(!ar);
  return (
    <C.Provider
      value={{
        t,
        d,
        w,
        open,
        engine,
        python,
        control,
        ar,
        switchLang,
        notify,
        inspect,
        switchArm,
      }}
    >
      <div className="shell">
        <div className="topbar">
          <div className="brand" dir="ltr">
            <svg
              width="35"
              height="35"
              viewBox="0 0 40 40"
              fill="none"
              stroke="currentColor"
              strokeWidth="3.4"
            >
              <path d="M35 12L20 3 5 12V29L20 37 35 29V19H20M28 15L20 11 12 16V25L20 29 28 25" />
            </svg>{" "}
            GENESIS <b>OS</b>
          </div>
          <div className="controls">
            <button
              className="run"
              onClick={() => {
                // Ask Android not to evict the saved worlds.
                navigator.storage?.persist?.();
                control(d.running ? "pause" : "run");
              }}
            >
              {d.running ? <Pause /> : <Play />}
              {d.running ? t("إيقاف مؤقت", "Pause") : t("تشغيل", "Start")}
            </button>
            <button
              title={t("خطوة واحدة", "Single step")}
              disabled={d.running}
              onClick={() => control("step")}
            >
              <StepForward />
            </button>
            <select
              value={d.speed}
              onChange={(e) => control("speed", +e.target.value)}
            >
              {[0.5, 1, 2, 4, 8].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
            <span className="simtime">
              <Clock3 />
              {time(w.t)}
            </span>
          </div>
          <div className="tools">
            <span className={"mode " + (w.r.mode === "live" ? "paid" : "")}>
              <FlaskConical />
              {w.r.mode === "demo"
                ? t("وضع تجريبي", "Demo mode")
                : "OpenRouter"}
            </span>
            <button onClick={switchLang}>
              <Languages />
            </button>
            <button
              className="emergency"
              title={t("إيقاف الطوارئ", "Emergency stop")}
              onClick={() => control("stop")}
            >
              <CircleStop />
            </button>
            <button className="mobile" onClick={() => toggle(!launch)}>
              <Menu />
            </button>
          </div>
        </div>
        <div className="middle">
          <nav className={launch ? "shown" : ""}>
            {icons.map((I, i) => (
              <button
                title={"Alt + " + i}
                className={(top?.id ?? 0) === i ? "selected" : ""}
                key={i}
                onClick={() => open(i)}
              >
                <I />
                {title(i)}
              </button>
            ))}
          </nav>
          <Dashboard />
        </div>
        <footer>
          {w.r.mode === "live" &&
            d.bills.reduce((a, b) => a + (b.cost ?? b.reserve), 0) >=
              w.r.budget * 0.75 && (
              <button className="paid" onClick={() => open(9)}>
                75%+
              </button>
            )}
          <span>
            <i />
            {t("محلي", "Local")}
          </span>
          <span>
            {d.running
              ? t("قيد التشغيل", "Running")
              : t("المحاكاة متوقفة", "Paused")}
          </span>
          <div className="spacer" />
          {wins.map((v) => {
            const I = icons[v.id] || Monitor;
            return (
              <button
                className={top === v ? "mint" : ""}
                key={v.id}
                onClick={() => open(v.id)}
              >
                <I />
                {title(v.id)}
              </button>
            );
          })}
          <div className="spacer" />
          <span className="desk">
            <Database /> IndexedDB
          </span>
          <Clock />
        </footer>
        <button className="mobile task" onClick={() => toggle(!launch)}>
          <Grid2X2 />
        </button>
      </div>
      {wins.map((v) => (
        <Window
          key={v.id}
          title={title(v.id)}
          win={v}
          top={top === v}
          focus={() => {
            if (top !== v) open(v.id);
          }}
          change={(patch) =>
            layout((l) =>
              l.map((x) => (x.id === v.id ? { ...x, ...patch } : x)),
            )
          }
          close={() => layout((l) => l.filter((x) => x.id !== v.id))}
        />
      ))}
      {trace && <Decision id={trace} close={() => inspect(null)} />}
      {launch && (
        <div className="switcher">
          {wins.map((x) => (
            <button key={x.id} onClick={() => open(x.id)}>
              {title(x.id)}
            </button>
          ))}
        </div>
      )}
      {(toast || d.warning) && (
        <button
          className="toast"
          onClick={() => {
            say("");
            if (d.warning) control("pause");
          }}
        >
          {toast || t(errors[d.warning], d.warning) || d.warning} ×
        </button>
      )}
    </C.Provider>
  );
}
const root = createRoot(document.getElementById("root"));
const say = (text) => root.render(<div className="loading">{text}</div>);
async function start() {
  say("GENESIS OS");
  // Two tabs writing one world would corrupt it.
  if (navigator.locks)
    await new Promise((ok) => {
      const wait = setTimeout(
        () => say("GENESIS مفتوح بتبويب ثانٍ. أغلقه حتى يكمل هنا."),
        1500,
      );
      navigator.locks.request("genesis", () => {
        clearTimeout(wait);
        ok();
        return new Promise(() => {});
      });
    });
  const python = new Python(),
    engine = await createEngine({ store: await Store.open(), python });
  root.render(<App engine={engine} python={python} />);
}
start().catch((e) => say("تعذر فتح التخزين المحلي · " + e.message));
