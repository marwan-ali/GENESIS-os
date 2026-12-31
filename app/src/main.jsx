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
  LayoutGrid,
  Users,
  Network,
  MessagesSquare,
  FolderOpen,
  TerminalSquare,
  ChartNoAxesCombined,
  Briefcase,
  History,
  Settings,
  Play,
  Pause,
  StepForward,
  Minus,
  Square,
  Copy,
  X,
  Clock3,
  CircleStop,
  PanelLeft,
  PanelRight,
  Database,
  Menu,
  Languages,
  FileText,
  DoorOpen,
} from "lucide-react";
import { Home, nameOf, stamp, roomsOf } from "./rooms";
import { AppView } from "./views";
import "./style.css";
import { createEngine } from "../../engine/index.js";
import { Store } from "../../engine/store.js";
import { Python } from "./python";
export const C = createContext();
// Position is the app id. "order" is how the menu shows them.
const icons = [
  LayoutGrid,
  Users,
  Network,
  MessagesSquare,
  FolderOpen,
  TerminalSquare,
  ChartNoAxesCombined,
  Briefcase,
  History,
  Settings,
];
const order = [0, 7, 4, 1, 3, 5, 6, 2, 8, 9],
  tabs = [0, 7, 4, 1];
const titles = [
  "الغرف",
  "الوكلاء",
  "الشبكة",
  "الرسائل",
  "الملفات",
  "الطرفية",
  "الاقتصاد",
  "العمل",
  "السجل الزمني",
  "الإعدادات",
];
const en = [
  "Rooms",
  "Agents",
  "Network",
  "Messages",
  "Files",
  "Terminal",
  "Economy",
  "Work",
  "Timeline",
  "Settings",
];
const iconOf = (id) =>
  icons[id] ||
  (String(id).startsWith("room:")
    ? DoorOpen
    : String(id).startsWith("file:")
      ? FileText
      : Users);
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
  rename: "غيّر اسمه",
  profile: "حدّث صفحته",
  space: "أنشأ غرفة",
  channel: "أنشأ قناة",
  edit: "عدّل ملفاً",
  publish: "نشر أداة",
  invite: "دعا",
  remove: "أزال",
  cooldown: "استراحة إجبارية",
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
  "Reasoning exhausted output":
    "توقف التشغيل لحماية الرصيد. استهلك الاستدلال كامل حد الإخراج ولم يصل قرار.",
  "Output token limit":
    "توقف التشغيل لحماية الرصيد. بلغ الرد حد توكنات الإخراج. راجع حد الإخراج والاستدلال.",
  "Empty model response":
    "توقف التشغيل لحماية الرصيد. لم يُرجع النموذج نصاً. راجع الاستدلال وحد الإخراج.",
  "Incomplete model response": "توقف التشغيل لأن رد النموذج لم يكتمل.",
  "Invalid action JSON":
    "توقف التشغيل لحماية الرصيد. صيغة JSON غير صالحة. راجع آخر قرار.",
  "Missing action op": "توقف التشغيل. لم يحدد النموذج إجراءً بصيغة op.",
  "Ambiguous action fields":
    "توقف التشغيل. حقول الإجراء متعارضة. راجع آخر قرار.",
  "Expected flat action fields":
    "توقف التشغيل. أرسل النموذج حقولاً متداخلة أو فارغة. راجع آخر قرار.",
  "Five consecutive rejections":
    "توقف التشغيل لحماية الرصيد بعد رفض خمسة قرارات متتالية. راجع سجل القرارات.",
  "Provider stopped · cost reserved": "توقف الاتصال بالمزوّد، والكلفة محجوزة",
  "Unreadable file": "ملف غير مقروء",
  "Not a GENESIS file": "هذا ليس ملف حضارة",
  "File too large": "الملف كبير جداً",
  "Failed to fetch": "تعذر الاتصال بالشبكة",
};
export function Events({ list, short = false }) {
  const { t, w, open, inspect } = useContext(C);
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
          <b dir="auto">{nameOf(w, e.by)}</b>
          <span>
            {t(names[e.type] || e.type, e.type)}{" "}
            {e.to === "world" || ["create", "edit"].includes(e.type)
              ? ""
              : nameOf(w, e.to, t)}
          </span>
          {!short && (
            <em>
              {e.amount || ""}{" "}
              {e.type === "send"
                ? ""
                : e.type === "rejected" &&
                    e.detail === "Cannot heal: health already full"
                  ? t("تعذّر العلاج لأن الصحة مكتملة", e.detail)
                  : e.detail}
            </em>
          )}
          <time>{short ? time(e.t) : stamp(e.t)}</time>
        </button>
      ))}
    </div>
  );
}
function Window({ win, change, close, focus, top, title }) {
  const { t } = useContext(C),
    [menu, show] = useState(false),
    drag = useRef(),
    I = iconOf(win.id);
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
        <span className="wintitle" dir="auto">
          {title}
        </span>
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
    [wins, layout] = useState(JSON.parse(localStorage.windows || "[]")),
    [toast, say] = useState(""),
    [launch, toggle] = useState(false),
    timer = useRef();
  const t = (a, b) => (ar ? a : b),
    title = (id) => {
      if (typeof id === "number") return (ar ? titles : en)[id];
      const [kind, ref] = id.split(":");
      if (kind === "file") {
        const f = d.w.files.find((f) => f.id === ref);
        return f
          ? f.path.split("/").at(-1)
          : d.w.items.find((i) => i.id === ref)?.text.split("\n")[0] || ref;
      }
      if (kind === "room") {
        const r = roomsOf(d.w).find((r) => r.id === ref);
        return r ? t(...r.name) : ref;
      }
      return nameOf(d.w, id);
    };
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
    localStorage.windows = JSON.stringify(wins);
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
          </div>
        </div>
        <div className="middle">
          <nav className={launch ? "shown" : ""}>
            {order.map((i) => {
              const I = icons[i];
              return (
                <button
                  data-app={i}
                  title={"Alt + " + i}
                  className={(top?.id ?? 0) === i ? "selected" : ""}
                  key={i}
                  onClick={() => open(i)}
                >
                  <I />
                  {title(i)}
                </button>
              );
            })}
          </nav>
          <Home />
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
            const I = iconOf(v.id);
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
        <div className="mobile tabs">
          {tabs.map((i) => {
            const I = icons[i];
            return (
              <button
                key={i}
                data-tab={i}
                className={!launch && (top?.id ?? 0) === i ? "selected" : ""}
                onClick={() => open(i)}
              >
                <I />
                {title(i)}
              </button>
            );
          })}
          <button
            className={"more " + (launch ? "selected" : "")}
            onClick={() => toggle(!launch)}
          >
            <Menu />
            {t("المزيد", "More")}
          </button>
        </div>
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
