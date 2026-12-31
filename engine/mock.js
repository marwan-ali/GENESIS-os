// Deterministic fixtures only. No external calls.
import { problem } from "./production.js";
const words =
  "red blue soft white cold bright dark pale thin sweet still green grey gold dry deep warm clear pink wild".split(
    " ",
  );
const people = [
  ["نبراس", "أمين المكتبة", "teal"],
  ["راصد", "منسّق التخطيط", "blue"],
  ["ميزان", "مدقّق حسابات", "purple"],
  ["سديم", "كاتب قصائد", "pink"],
  ["بيان", "محرّر تقارير", "orange"],
  ["مدار", "باحث رياضيات", "green"],
  ["أثر", "موثّق السجل", "blue"],
  ["رواق", "مصمّم الغرف", "teal"],
  ["مرسى", "مسؤول الموارد", "orange"],
  ["وميض", "مطوّر أدوات", "purple"],
];
// Office life for the demo: a name, a page, rooms, reports and notices.
function office(w, a) {
  const k = Number(a.id.slice(3)) - 1,
    [name, title, color] = people[k % people.length],
    day = Math.floor(w.t / 24);
  if (a.name === a.id)
    return {
      op: "name",
      text: k < people.length ? name : name + " " + (k + 1),
    };
  if (!a.page)
    return {
      op: "profile",
      title,
      color,
      text:
        "أنا " +
        a.name +
        "، " +
        title +
        ".\nأشارك في إنتاج المسائل والقصائد، وأكتب تقريراً دورياً عن عملي.\nأقرب طريق للتواصل معي هو لوحة الإعلانات.",
    };
  if (w.items.some((i) => i.owner === a.id && !i.used) || a.problem) return;
  const room = w.spaces.find((s) => s.owner === a.id);
  if (k < 2 && !room)
    return { op: "space", text: ["المكتبة", "غرفة التخطيط"][k], public: true };
  if (day % 3 !== k % 3) return;
  const path = "تقارير/تقرير " + a.name + " - اليوم " + (day + 1),
    file = w.files.find((f) => f.owner === a.id && f.path === path);
  if (!file) {
    const made = w.items.filter((i) => i.author === a.id),
      count = (kind) => made.filter((i) => i.kind === kind).length;
    return {
      op: "write",
      path,
      ...(room ? { space: room.id } : {}),
      text: `# تقرير ${a.name} · اليوم ${day + 1}\n\n- مسائل محلولة: ${count("math")}\n- قصائد مكتوبة: ${count("haiku")}\n- الرصيد الحالي: ${a.balance} CR\n- الصحة: ${a.hp}\n`,
    };
  }
  if (k < 4 && !w.messages.some((m) => m.file === file.id))
    return {
      op: "send",
      to: "board",
      file: file.id,
      text: "نشرت تقرير اليوم " + (day + 1) + "، الملف مرفق.",
    };
}
export function mock(w, a) {
  const chore = office(w, a);
  if (chore) return chore;
  const n = w.seq;
  if (a.problem)
    return { op: "join", station: "math", answer: problem(a.problem)[1] };
  const items = w.items.filter((x) => x.owner === a.id && !x.used);
  const math = items.find((x) => x.kind === "math"),
    haiku = items.find((x) => x.kind === "haiku");
  if (math && haiku)
    return { op: "join", station: "mine", math: math.id, haiku: haiku.id };
  if (math)
    return {
      op: "join",
      station: "haiku",
      text:
        words[n % 20] +
        " clouds cross the hill\n" +
        words[Math.floor(n / 20) % 20] +
        " rain falls on the stone path\n" +
        words[Math.floor(n / 400) % 20] +
        " birds fly at dusk",
    };
  return { op: "inspect", station: "math" };
}
