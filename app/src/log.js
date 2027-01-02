// The day written down: on the screen, as a page to keep, and as plain text.
import { CAST } from "./cast.js";
import { word } from "./words.js";
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const ENDS = {
  finished: "انتهى",
  crashed: "تعطّل",
  stopped: "أُوقف",
  frozen: "تجمّد",
  "cut off": "انقطع",
};
const WHERE = {
  board: "عند اللوح",
  table: "حول الطاولة",
  manager_desk: "عند مكتب المدير",
  low_table: "عند الكراسي",
};
// One line of the day: what it says, and what may be unfolded under it.
function tell(s) {
  const d = {
    said: () => [
      (s.to && s.to !== "everyone" ? `إلى ${word(s.to)}: ` : "") + s.text,
    ],
    announced: () => ["في السمّاعات: " + s.text],
    thought: () => [s.text],
    message: () => ["في المحادثة: " + s.text],
    meeting: () => [`دعا إلى اجتماع ${WHERE[s.where] || ""}: ${s.text}`],
    board: () => ["كتب على اللوح:", s.text],
    did: () => [s.text, s.result],
    file: () => [(s.fresh ? "كتب الملف " : "عدّل الملف ") + s.text, s.code],
    run: () => ["شغّل " + s.text],
    ran: () => [
      `${s.text}: ${ENDS[s.status] || s.status}${s.training ? `. ${s.training.params.toLocaleString("en")} معامل، ما لم يره ${s.training.check}${s.training.score ? `، الدرجة ${s.training.score}${s.training.rival ? ` و«كليد» ${s.training.rival}` : ""}، ${s.training.steps} خطوة` : ""}` : ""}`,
      [...(s.out || []), ...(s.training?.sample || [])].join("\n"),
    ],
    model: () => [
      `حفظ نموذجاً: ${s.text}، ${s.params.toLocaleString("en")} معامل`,
    ],
    mail: () => [s.text],
    product: () => [`سلّم «${s.text}» إلى الشركة الأم`, s.answer],
    shot: () => ["أطلق النار" + (s.text ? " على " + s.text : "")],
    struck: () => ["ضرب " + s.text],
    death: () => ["مات. " + s.text],
    broken: () => ["حطّم " + s.text],
    god: () => [s.text],
    voice: () => [`في رأس ${word(s.to)}: ${s.text}`],
    answer: () => ["في رأسه، إليك: " + s.text],
  }[s.kind];
  return d ? d() : [s.text];
}
const row = (s) => {
  const [text, more] = tell(s),
    c = CAST.find((c) => c.id === s.by);
  return `<li class="${s.kind}"><time>${s.c}</time><div>${s.by ? `<b style="--c:${c?.color || "#d9c79a"}">${esc(word(s.by))}</b> ` : ""}<span>${esc(text)}</span>${more ? `<details><summary>التفاصيل</summary><pre dir="auto">${esc(more)}</pre></details>` : ""}</div></li>`;
};
export function page(story, f, bare) {
  const rows = story.map(row).join("\n");
  if (bare) return rows;
  const list = (t, a) => (a.length ? `<h2>${t}</h2>${a.join("")}` : "");
  return `<!doctype html>
<html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>يوم في لُبّ</title>
<style>
body{margin:0 auto;max-width:46rem;padding:24px 16px 80px;background:#f3f5ef;color:#1d2721;font:17px/1.75 "Noto Sans Arabic",system-ui,sans-serif}
h1{font-size:2.2rem;margin:0}h2{margin:2.5rem 0 .6rem}ol{list-style:none;padding:0;margin:1rem 0}
li{display:flex;gap:12px;padding:5px 0;align-items:baseline}li>div{min-width:0;flex:1}time{color:#64736a;font-size:.8em;font-variant-numeric:tabular-nums;width:3em;flex:none}
b{background:linear-gradient(var(--c),var(--c)) 0 100%/100% 3px no-repeat}.thought span{color:#566b5e;font-style:normal}.thought span::before{content:"(";}.thought span::after{content:")"}
.did span,.run span,.file span{color:#566b5e}.death,.shot{color:#a02a1c;font-weight:700}.voice,.answer{background:#f4e6bd;padding-inline:8px;border-radius:6px}
pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#fff;border-radius:8px;padding:10px 12px;font:14px/1.6 ui-monospace,monospace}summary{color:#3c7a57;cursor:pointer;font-size:.85em}
</style>
<h1>يوم في لُبّ</h1>
<p>حتى الساعة ${esc(f.clock)}. ${f.product ? `المنتج: «${esc(f.product.name)}»، ${f.product.params.toLocaleString("en")} معامل، والدرجة ${f.product.score} مقابل ${f.product.rival} لـ«كليد».` : "لا منتج."}${f.dead.length ? ` مات: ${esc(f.dead.join("، "))}.` : ""}</p>
<ol>${rows}</ol>
${list(
  "سرعة العقول",
  [...f.speed, ...f.faults].map((t) => `<p dir="auto">${esc(t)}</p>`),
)}
${list(
  "النماذج",
  f.models.map(
    (m) =>
      `<p><b style="--c:#e9a23b" dir="ltr">${esc(m.n)}</b> ${esc(word(m.by))}، ${m.params.toLocaleString("en")} معامل${m.data ? `، ${esc(m.data)}` : ""}</p>`,
  ),
)}
${list(
  "الملفات",
  f.files.map(
    (m) =>
      `<details><summary dir="auto">${esc(m.n)} (${esc(word(m.by))})</summary><pre dir="auto">${esc(m.text)}</pre></details>`,
  ),
)}
</html>`;
}
export const plainText = (story, f) =>
  [
    "يوم في لُبّ، حتى الساعة " + f.clock,
    "",
    ...story.map((s) => {
      const [t, more] = tell(s);
      return `[${s.c}] ${s.by ? word(s.by) + ": " : ""}${s.kind === "thought" ? `(${t})` : t}${more ? "\n    " + String(more).replace(/\n/g, "\n    ") : ""}`;
    }),
    "",
    "=== سرعة العقول",
    ...f.speed,
    ...f.faults,
    ...f.files.flatMap((m) => ["", `=== ${m.n} (${word(m.by)})`, m.text]),
  ].join("\n");
