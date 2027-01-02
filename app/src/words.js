// Arabic for everything the watcher reads.
import { CAST } from "./cast.js";
const NAMES = Object.fromEntries(CAST.map((c) => [c.id, c.ar]));
export const things = new Map();
const SOME = {
  mug: "الكوب",
  manual: "الدليل",
  names: "أسماء الناس",
  places: "أسماء الأماكن",
  poetry: "الشعر القديم",
  hall: "القاعة",
  kitchen: "الاستراحة",
  corridor: "الممر",
  rival: "صفحة «كليد»",
  mail: "البريد",
  chat: "المحادثة",
  floor: "الأرض",
  self: "نفسه",
  chair: "الكرسي",
  desk: "المكتب",
  computer: "الحاسوب",
  plant: "النبتة",
  apple: "التفاحة",
  everyone: "الجميع",
};
export const word = (id) =>
  SOME[id] ||
  NAMES[id] ||
  things.get(id) ||
  { you: "أنت", voice: "أنت" }[id] ||
  id;
export const DAY = { start: 9 * 60, end: 17 * 60, rate: 8 / 60 }; // minutes of the day for each second
export const minutes = (p) => DAY.start + (p.day || 0) * DAY.rate;
export const clock = (p) => {
  const m = Math.floor(minutes(p));
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
};
export const DOING = {
  walk_to: "يمشي إلى",
  look_at: "ينظر إلى",
  sit: "يجلس على",
  stand: "ينهض",
  take: "يأخذ",
  put_down: "يضع ما في يده",
  give: "يعطي",
  throw: "يرمي",
  hide: "يخبّئ",
  search: "يفتّش",
  smash: "يحطّم",
  move_thing: "ينقل",
  use: "يستخدم",
  hit: "يضرب",
  shoot: "يطلق النار على",
  write_board: "يكتب على اللوح",
  wait: "ينتظر",
  call_meeting: "يدعو إلى اجتماع",
  write_file: "يكتب ملف",
  read_file: "يقرأ",
  list_files: "يتصفّح الملفات",
  run: "يشغّل",
  stop_run: "يوقف",
  message: "يراسل الجميع",
  browse: "يتصفّح",
  play: "يلعب إكس أو",
  submit_product: "يسلّم المنتج",
  answer_voice: "يجيب الصوت",
  announce: "يعلن في السمّاعات",
  name_employee: "يختار موظف الشهر",
  gesture: "يومئ",
  say: "يتكلّم",
  remember: "يتذكّر",
};
