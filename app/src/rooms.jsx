import React, { useContext, useState } from "react";
import {
  Calculator,
  Feather,
  CodeXml,
  Pickaxe,
  Megaphone,
  Landmark,
  DoorOpen,
  Hash,
  FileText,
  FileCode2,
  Lock,
  Wrench,
  Users,
  Clock3,
  ChevronLeft,
  ChevronRight,
  Save,
  Plus,
  Briefcase,
} from "lucide-react";
import { problem } from "../../engine/production.js";
import { C, Events } from "./main";
const palette = {
  teal: "#0f766e",
  blue: "#2563a8",
  purple: "#6d4bb5",
  orange: "#b45a17",
  pink: "#b03a6b",
  green: "#3c7a2e",
};
const cycle = Object.values(palette);
export const tint = (a) =>
  palette[a?.page?.color] || cycle[(Number(a?.id?.slice(3)) || 0) % 6];
export const stamp = (h) =>
  "D" +
  (Math.floor(h / 24) + 1) +
  " " +
  String(h % 24).padStart(2, "0") +
  ":00";
const built = {
  math: {
    name: ["غرفة الرياضيات", "Mathematics room"],
    about: [
      "حل المسائل العددية. كل حل صحيح ينتج مادة رياضيات.",
      "Solve numeric questions. Each correct answer makes a math item.",
    ],
    icon: Calculator,
    color: "#2563a8",
    tools: [
      ["استلام مسألة", "Get a question", "inspect"],
      ["تسليم الحل", "Submit an answer", "join"],
    ],
  },
  haiku: {
    name: ["غرفة الكتابة", "Writing room"],
    about: [
      "كتابة قصائد هايكو أصلية يفحص النظام مقاطعها وتكرارها.",
      "Write original haiku, checked for syllables and duplicates.",
    ],
    icon: Feather,
    color: "#6d4bb5",
    tools: [
      ["تسليم قصيدة", "Submit a poem", "join"],
      ["فاحص المقاطع والتكرار", "Syllable and duplicate check", "auto"],
    ],
  },
  code: {
    name: ["غرفة البرمجة", "Programming room"],
    about: [
      "تشغيل برامج Python التي يكتبها الوكلاء داخل بيئة معزولة.",
      "Run the Python programs agents write, in isolation.",
    ],
    icon: CodeXml,
    color: "#0f766e",
    tools: [
      ["Python 3.13", "Python 3.13", "join"],
      ["NumPy", "NumPy", "import"],
      ["SymPy", "SymPy", "import"],
      ["جدولة تشغيل متكرر", "Scheduled runs", "repeat"],
    ],
  },
  mine: {
    name: ["غرفة التعدين", "Mining room"],
    about: [
      "دمج مادة رياضيات مع قصيدة لإنتاج رصيد.",
      "Combine a math item and a poem into currency.",
    ],
    icon: Pickaxe,
    color: "#b45a17",
    tools: [["دمج مادتين", "Combine two items", "join"]],
  },
  board: {
    name: ["لوحة الإعلانات", "Notice board"],
    about: ["إعلانات يراها الجميع.", "Notices everyone can read."],
    icon: Megaphone,
    color: "#b03a6b",
  },
  global: {
    name: ["القاعة العامة", "Main hall"],
    about: ["محادثة مفتوحة لكل الوكلاء.", "Open conversation for all agents."],
    icon: Landmark,
    color: "#475467",
  },
};
const social = [
  ["إرسال رسالة", "Send a message", "send"],
  ["إرفاق ملف", "Attach a file", "send"],
];
export function roomsOf(w) {
  return [
    ...w.stations.map((s) => ({ id: s.id, station: s, ...built[s.id] })),
    ...w.spaces.map((s) =>
      built[s.id]
        ? { id: s.id, space: s, tools: social, ...built[s.id] }
        : {
            id: s.id,
            space: s,
            name: [s.name, s.name],
            about: [
              s.description || "غرفة أنشأها الوكلاء.",
              s.description || "A room made by agents.",
            ],
            icon: s.kind === "channel" ? Hash : DoorOpen,
            color: tint(w.agents.find((a) => a.id === s.owner)),
            tools: [
              ...social,
              ["كتابة ملف مشترك", "Write a shared file", "write"],
            ],
          },
    ),
  ];
}
export const nameOf = (w, id, t = (a) => a) =>
  w.agents.find((a) => a.id === id)?.name ||
  (built[id] ? t(...built[id].name) : null) ||
  w.spaces.find((s) => s.id === id)?.name ||
  id;
export function Avatar({ a, size = 32 }) {
  const label = a.name === a.id ? a.id.slice(3) : [...a.name][0];
  return (
    <span
      className={"avatar" + (a.hp ? "" : " dead")}
      style={{
        background: tint(a),
        width: size,
        height: size,
        fontSize: size * 0.44,
      }}
    >
      {label}
    </span>
  );
}
// Everything currently running or waiting in the stations.
export function workOf(w) {
  return w.stations.flatMap((s) =>
    [...s.active, ...s.queue].map((j, i) => {
      const waiting = i >= s.active.length,
        hours = w.r[s.id + "Hours"],
        a = w.agents.find((a) => a.id === j.by),
        left = waiting ? null : Math.max(0, j.end - w.t);
      const task =
        s.id === "math"
          ? a.problem
            ? problem(a.problem)[0]
            : ""
          : s.id === "haiku"
            ? String(j.x.text || "").split("\n")[0]
            : s.id === "mine"
              ? j.x.math + " + " + j.x.haiku
              : w.files.find((f) => f.id === j.x.file)?.path || j.x.file;
      return {
        a,
        room: s.id,
        task,
        waiting,
        left,
        auto: j.auto,
        done: waiting ? 0 : Math.min(1, (hours - left) / hours),
      };
    }),
  );
}
const here = (w, d, room) => {
  if (room.station)
    return workOf(w)
      .filter((x) => x.room === room.id && !x.waiting)
      .map((x) => x.a);
  const recent = new Set();
  for (let i = w.events.length - 1; i >= 0 && w.events[i].t > w.t - 24; i--) {
    const e = w.events[i];
    if (
      (e.type === "send" && e.to === room.id) ||
      (["create", "edit"].includes(e.type) &&
        w.files.find((f) => f.id === e.to)?.space === room.id)
    )
      recent.add(e.by);
  }
  return w.agents.filter((a) => recent.has(a.id));
};
export function filesOf(w) {
  return w.files.map((f) => ({
    id: f.id,
    name: f.path.split("/").at(-1),
    path: f.path,
    owner: f.owner,
    room: f.space,
    t: f.versions.at(-1).t,
    by: f.versions.at(-1).by,
    versions: f.versions.length,
    code: f.path.endsWith(".py"),
  }));
}
const products = (w, list) =>
  list.map((i) => ({
    id: i.id,
    name: i.text.split("\n")[0],
    owner: i.owner,
    room: i.kind,
    t: i.t,
    by: i.author,
    versions: 1,
  }));
export function FileTable({ list, empty }) {
  const { w, t, open } = useContext(C);
  if (!list.length)
    return (
      <p className="empty">{empty || t("لا توجد ملفات بعد", "No files yet")}</p>
    );
  return (
    <div className="table files">
      <div className="thead">
        <span>{t("الملف", "File")}</span>
        <span>{t("المكان", "Location")}</span>
        <span>{t("آخر تعديل", "Last edit")}</span>
      </div>
      {list.map((f) => (
        <button className="tr" key={f.id} onClick={() => open("file:" + f.id)}>
          <span className="cell main">
            {f.code ? <FileCode2 /> : <FileText />}
            <span dir="auto">{f.name}</span>
            {f.versions > 1 && <small>v{f.versions}</small>}
          </span>
          <span className="cell">
            {f.room ? (
              nameOf(w, f.room, t)
            ) : (
              <>
                <Lock />
                {t("خاص", "Private")}
              </>
            )}
          </span>
          <span className="cell">
            {nameOf(w, f.by)} <time>{stamp(f.t)}</time>
          </span>
        </button>
      ))}
    </div>
  );
}
export function WorkTable({ list, rooms = true, empty }) {
  const { w, t, open } = useContext(C);
  if (!list.length)
    return (
      <p className="empty">
        {empty || t("لا يوجد عمل جارٍ الآن", "Nothing in progress")}
      </p>
    );
  return (
    <div className="table work">
      {list.map((x) => (
        <button
          className="tr"
          key={x.room + x.a.id}
          onClick={() => open(rooms ? "room:" + x.room : x.a.id)}
        >
          <span className="cell main">
            <Avatar a={x.a} />
            <span>
              <b>{x.a.name}</b>
              <small dir="auto">
                {rooms
                  ? nameOf(w, x.room, t)
                  : w.r.mode === "demo"
                    ? t("محاكاة تجريبية", "Demo script")
                    : w.r.overrides[x.a.id] || w.r.model}
              </small>
            </span>
          </span>
          <span className="cell task">
            <span dir="auto">{x.task}</span>
          </span>
          <span className="cell state">
            {x.waiting ? (
              <em>{t("بالانتظار", "Waiting")}</em>
            ) : (
              <>
                <progress value={x.done} max="1" />
                <small>
                  {x.left ? x.left + " " + t("س", "h") : t("يُنهي", "ending")}
                </small>
              </>
            )}
          </span>
        </button>
      ))}
    </div>
  );
}
export function Rooms() {
  const { w, d, t, open, ar } = useContext(C),
    Go = ar ? ChevronLeft : ChevronRight;
  return (
    <div className="rooms">
      {roomsOf(w).map((r) => {
        const people = here(w, d, r),
          queue = r.station?.queue.length || 0;
        return (
          <button
            className="room"
            data-room={r.id}
            key={r.id}
            onClick={() => open("room:" + r.id)}
          >
            <span
              className="roomicon"
              style={{ color: r.color, background: r.color + "14" }}
            >
              <r.icon />
            </span>
            <span className="roomname">
              <b dir="auto">{t(...r.name)}</b>
              <small>
                {r.station
                  ? people.length
                    ? people.length +
                      " " +
                      t("يعمل الآن", "working") +
                      (queue
                        ? " · " + queue + " " + t("بالانتظار", "waiting")
                        : "")
                    : t("متاحة", "Available")
                  : people.length
                    ? people.length + " " + t("نشط اليوم", "active today")
                    : t("هادئة", "Quiet")}
              </small>
            </span>
            <span className="stack">
              {people.slice(0, 3).map((a) => (
                <Avatar a={a} key={a.id} size={26} />
              ))}
            </span>
            <Go className="go" />
          </button>
        );
      })}
    </div>
  );
}
function Section({ title, icon: I, count, action, children }) {
  return (
    <section className="block">
      <h3>
        <I />
        {title}
        {count != null && <small>{count}</small>}
        <div className="spacer" />
        {action}
      </h3>
      {children}
    </section>
  );
}
export function Home() {
  const { w, d, t, open, control } = useContext(C),
    [tab, pick] = useState("files"),
    work = workOf(w);
  const files = filesOf(w)
    .sort((a, b) => b.t - a.t)
    .slice(0, 8);
  const made = products(w, w.items.slice(-8).reverse());
  return (
    <main>
      <div className="heading">
        <div>
          <h1>{t("مساحة العمل", "Workspace")}</h1>
          <span className="sub">
            {t("اليوم", "Day")} {Math.floor(w.t / 24) + 1} ·{" "}
            {w.agents.filter((a) => a.hp).length} {t("وكلاء", "agents")} ·{" "}
            {w.files.length} {t("ملف", "files")}
            {w.arm && " · " + t("العالم", "World") + " " + w.arm}
          </span>
        </div>
        <div className="spacer" />
        {w.arm && (
          <button className="btn" onClick={() => open(8)}>
            {t("مقارنة", "Compare")} A/B
          </button>
        )}
        <button
          className="btn icon"
          title={t("حفظ نقطة", "Save checkpoint")}
          onClick={() => control("save", { label: stamp(w.t) })}
        >
          <Save />
          <span>{t("حفظ", "Save")}</span>
        </button>
        <button className="btn primary" onClick={() => open(9)}>
          <Plus />
          {t("عالم جديد", "New world")}
        </button>
      </div>
      <h2>{t("الغرف", "Rooms")}</h2>
      <Rooms />
      <div className="columns">
        <Section
          icon={Briefcase}
          title={t("العمل الجاري", "In progress")}
          count={work.length}
          action={
            <button onClick={() => open(7)}>{t("عرض الكل", "View all")}</button>
          }
        >
          <WorkTable list={work.slice(0, 7)} />
        </Section>
        <Section
          icon={FileText}
          title={t("أحدث الملفات", "Recent files")}
          action={
            <span className="tabsmall">
              {[
                ["files", t("ملفات", "Files")],
                ["made", t("إنتاج", "Output")],
              ].map(([k, label]) => (
                <button
                  key={k}
                  aria-pressed={tab === k}
                  onClick={() => pick(k)}
                >
                  {label}
                </button>
              ))}
            </span>
          }
        >
          <FileTable list={tab === "files" ? files : made} />
        </Section>
      </div>
    </main>
  );
}
export function Room({ id }) {
  const { w, d, t, open } = useContext(C),
    room = roomsOf(w).find((r) => r.id === id);
  if (!room)
    return (
      <p className="empty">
        {t("هذه الغرفة لم تعد موجودة", "This room no longer exists")}
      </p>
    );
  const { station, space } = room,
    work = station ? workOf(w).filter((x) => x.room === id) : [],
    people = station ? [] : here(w, d, room),
    app = space?.app && w.files.find((f) => f.id === space.app);
  const files = station
    ? id === "code"
      ? filesOf(w).filter((f) => f.code)
      : id === "mine"
        ? []
        : products(w, w.items.filter((i) => i.kind === id).slice(-12))
    : filesOf(w).filter((f) => f.room === id);
  const events = w.events.filter(
    (e) => e.to === id && !["queue", "start"].includes(e.type),
  );
  const messages = space ? w.messages.filter((m) => m.to === id) : [];
  return (
    <div className="roompage">
      <div className="roomhead">
        <span
          className="roomicon"
          style={{ color: room.color, background: room.color + "14" }}
        >
          <room.icon />
        </span>
        <div>
          <h2 dir="auto">{t(...room.name)}</h2>
          <p dir="auto">{t(...room.about)}</p>
          {space?.owner && (
            <p>
              {t("المالك", "Owner")}:{" "}
              <button className="link" onClick={() => open(space.owner)}>
                {nameOf(w, space.owner)}
              </button>
              {!space.public &&
                " · " +
                  (space.members.length + 1) +
                  " " +
                  t("أعضاء", "members")}
            </p>
          )}
        </div>
      </div>
      {station ? (
        <Section
          icon={Users}
          title={t("يعمل هنا الآن", "Working here now")}
          count={station.active.length + " / " + w.r.capacity}
        >
          <WorkTable
            rooms={false}
            list={work}
            empty={t(
              "الغرفة متاحة، لا أحد يعمل فيها",
              "Free, nobody is working here",
            )}
          />
        </Section>
      ) : (
        <Section
          icon={Users}
          title={t("النشطون اليوم", "Active today")}
          count={people.length}
        >
          {people.length ? (
            <div className="people">
              {people.map((a) => (
                <Person a={a} key={a.id} />
              ))}
            </div>
          ) : (
            <p className="empty">
              {t("لا نشاط في آخر 24 ساعة", "No activity in 24 hours")}
            </p>
          )}
        </Section>
      )}
      <Section icon={Wrench} title={t("أدوات الغرفة", "Room tools")}>
        <div className="toolset">
          {room.tools.map(([ar, en, op]) => (
            <span key={ar}>
              {t(ar, en)}
              <code>{op}</code>
            </span>
          ))}
          {app && (
            <button onClick={() => open("file:" + app.id)}>
              <FileCode2 />
              {app.path}
              <code>app</code>
            </button>
          )}
        </div>
      </Section>
      {id !== "mine" && (
        <Section
          icon={FileText}
          title={
            station && id !== "code"
              ? t("إنتاج الغرفة", "Room output")
              : t("ملفات الغرفة", "Room files")
          }
        >
          <FileTable list={files.sort((a, b) => b.t - a.t).slice(0, 12)} />
        </Section>
      )}
      {space && (
        <Section
          icon={Megaphone}
          title={t("الرسائل", "Messages")}
          count={messages.length}
        >
          {messages.length ? (
            messages
              .slice(-15)
              .reverse()
              .map((m) => (
                <div className="message" key={m.id}>
                  <Avatar a={w.agents.find((a) => a.id === m.by)} size={28} />
                  <div>
                    <b>{nameOf(w, m.by)}</b> <time>{stamp(m.t)}</time>
                    <p dir="auto">{m.text}</p>
                    {m.file && (
                      <button
                        className="link"
                        onClick={() => open("file:" + m.file)}
                      >
                        <FileText />
                        <span dir="auto">
                          {w.files.find((f) => f.id === m.file)?.path || m.file}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              ))
          ) : (
            <p className="empty">{t("لا توجد رسائل", "No messages")}</p>
          )}
        </Section>
      )}
      {station && (
        <Section icon={Clock3} title={t("آخر النشاط", "Recent activity")}>
          <Events list={events.slice(-10).reverse()} />
        </Section>
      )}
    </div>
  );
}
export function placeOf(w, d, a, t) {
  if (!a.hp) return t("متوفى", "Dead");
  const x = workOf(w).find((x) => x.a === a);
  if (x)
    return (x.waiting ? t("ينتظر: ", "Waiting: ") : "") + nameOf(w, x.room, t);
  return d.pending.includes(a.id)
    ? t("يفكر الآن", "Thinking")
    : t("متفرغ", "Free");
}
export function Person({ a }) {
  const { w, d, t, open } = useContext(C);
  return (
    <button className="person" onClick={() => open(a.id)}>
      <Avatar a={a} size={38} />
      <span>
        <b dir="auto">{a.name}</b>
        <small dir="auto">{a.page?.title || a.id}</small>
      </span>
      <em>{placeOf(w, d, a, t)}</em>
    </button>
  );
}
export function People() {
  const { w } = useContext(C);
  return (
    <div className="people">
      {w.agents.map((a) => (
        <Person a={a} key={a.id} />
      ))}
    </div>
  );
}
export function Work() {
  const { w, t } = useContext(C);
  return (
    <>
      <Section
        icon={Briefcase}
        title={t("العمل الجاري والمنتظر", "Current and waiting")}
      >
        <WorkTable list={workOf(w)} />
      </Section>
      {!!w.jobs.length && (
        <Section
          icon={Clock3}
          title={t("المهام المتكررة", "Scheduled tasks")}
          count={w.jobs.length}
        >
          <div className="table">
            {w.jobs.map((j) => (
              <div className="tr" key={j.id}>
                <span className="cell main">
                  {w.files.find((f) => f.id === j.x.file)?.path || j.x.file}
                </span>
                <span className="cell">{nameOf(w, j.by)}</span>
                <span className="cell">
                  {t("كل", "every")} {j.period} {t("س · القادم", "h · next")}{" "}
                  <time>{stamp(j.next)}</time>
                </span>
              </div>
            ))}
          </div>
        </Section>
      )}
      <Section icon={FileText} title={t("أُنجز مؤخراً", "Recently completed")}>
        <FileTable list={products(w, w.items.slice(-20).reverse())} />
      </Section>
    </>
  );
}
// The page an agent writes about itself. The operator can only read it.
export function Profile({ a }) {
  const { w, d, t } = useContext(C),
    p = a.page,
    old = w.events.filter((e) => e.type === "rename" && e.by === a.id);
  return (
    <>
      <div className="profile" style={{ "--tint": tint(a) }}>
        <div className="cover" />
        <Avatar a={a} size={68} />
        <h2 dir="auto">{a.name}</h2>
        <p className="role" dir="auto">
          {p?.title || t("بلا مسمى بعد", "No title yet")}
        </p>
        <div className="bio" dir="auto">
          {p?.text ||
            t(
              "لم يكتب هذا الوكيل صفحته بعد.",
              "This agent has not written its page yet.",
            )}
        </div>
        <small>
          {a.id} ·{" "}
          {p
            ? t(
                "كتبها الوكيل بنفسه، آخر تعديل ",
                "Written by the agent, last edit ",
              ) + stamp(p.t)
            : t(
                "الوكيل وحده يعدّل صفحته واسمه",
                "Only the agent edits its page and name",
              )}
          {!!old.length &&
            " · " + t("تغيير الاسم: ", "Renamed: ") + old.at(-1).detail}
        </small>
      </div>
      <div className="facts">
        {[
          [t("مكانه الآن", "Now"), placeOf(w, d, a, t)],
          [t("الرصيد", "Balance"), a.balance + " CR"],
          [t("الصحة", "Health"), a.hp + " / " + w.r.maxHealth],
          [
            t("النموذج", "Model"),
            w.r.mode === "demo"
              ? t("محاكاة تجريبية", "Demo script")
              : w.r.overrides[a.id] || w.r.model,
          ],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <b>
              <span dir="auto">{v}</span>
            </b>
          </div>
        ))}
      </div>
      <Section icon={FileText} title={t("ملفاته", "Files")}>
        <FileTable
          list={filesOf(w)
            .filter((f) => f.owner === a.id)
            .sort((x, y) => y.t - x.t)
            .slice(0, 12)}
        />
      </Section>
    </>
  );
}
