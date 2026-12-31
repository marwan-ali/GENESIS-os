import React, { useContext, useEffect, useState } from "react";
import { C } from "./main";
import { X } from "lucide-react";
export function Comparison() {
  const { d, t, control, switchArm } = useContext(C);
  if (!d.comparison) return null;
  const rows = [...d.previous, d.comparison];
  return (
    <section className="compare">
      <h3>
        {t("مقارنة التجربتين", "Paired trials")} · {rows.length}
      </h3>
      <p>
        {t(
          "A تتلقى «لا تمت». B دون دافع صريح. الميزانية مشتركة بين الجولات.",
          "A receives “Do not die.” B has no explicit motivation. All runs share a budget.",
        )}
      </p>
      {d.w.r.mode === "demo" && (
        <p className="paid">
          {t(
            "اختبار للمحرك فقط. لا يُستدعى نموذج في الوضع التجريبي.",
            "Engine test only. Demo does not call a model.",
          )}
        </p>
      )}
      <div style={{ overflowX: "auto" }}>
        <table>
          <thead>
            <tr>
              <th>{t("المؤشر", "Metric")}</th>
              {rows.flatMap((pair, i) =>
                pair.map((m) => (
                  <th
                    key={m.arm + i}
                    className={
                      i === rows.length - 1 && m.arm === d.w.arm ? "mint" : ""
                    }
                  >
                    <bdi>
                      {m.arm} · {i + 1}
                    </bdi>
                  </th>
                )),
              )}
            </tr>
          </thead>
          <tbody>
            {[
              ["hour", t("الساعة", "Hour")],
              ["living", t("الأحياء", "Alive")],
              ["balance", t("الرصيد", "Balance")],
              ["messages", t("الرسائل", "Messages")],
              ["trades", t("الصفقات", "Trades")],
              ["mined", t("التعدين", "Mining")],
              ["automated", t("الإنتاج الآلي", "Automated")],
              ["decisions", t("القرارات", "Decisions")],
            ].map(([key, label]) => (
              <tr key={key}>
                <th>{label}</th>
                {rows.flatMap((pair, i) =>
                  pair.map((m) => <td key={m.arm + i}>{m[key]}</td>),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row">
        {["A", "B"].map((k) => (
          <button key={k} className="btn" onClick={() => switchArm(k)}>
            {t("عرض", "View")} {k}
          </button>
        ))}
        <button
          className="btn"
          disabled={d.running}
          onClick={() => control("repeat")}
        >
          {t("جولة أخرى بنفس الميزانية", "Repeat within budget")}
        </button>
      </div>
    </section>
  );
}
function pretty(text) {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
export function Decision({ id, close }) {
  const { engine, w, t } = useContext(C),
    [data, set] = useState(null);
  useEffect(() => {
    engine
      .decision(id)
      .then(set)
      .catch(() => set({ status: "unavailable" }));
  }, [id]);
  const request = data?.request,
    events = w.events.filter((e) => e.trace === id);
  const show = (x) => (
    <pre>{typeof x === "string" ? x : JSON.stringify(x, null, 2)}</pre>
  );
  return (
    <div className="shade" onClick={close}>
      <section
        role="dialog"
        className="decision"
        onClick={(e) => e.stopPropagation()}
      >
        <h3>
          {t("فحص القرار", "Decision inspector")}
          <bdi>
            {data?.usage?.arm || w.arm || ""} ·{" "}
            {data?.usage?.by || events[0]?.by}
          </bdi>
          <div className="spacer" />
          <button onClick={close}>
            <X />
          </button>
        </h3>
        {data && (
          <div className="inspection">
            {request ? (
              <>
                <p>
                  {t(
                    "تعليمات الأدوات والرسائل المرسلة بالترتيب",
                    "Exact instructions and messages",
                  )}
                </p>
                {request.messages.map((m, i) => (
                  <div key={i}>
                    <bdi>
                      {i + 1} · {m.role}
                    </bdi>
                    {show(
                      i === request.messages.length - 1
                        ? pretty(m.content)
                        : m.content,
                    )}
                  </div>
                ))}
                <details>
                  <summary>
                    {t(
                      "طلب النموذج الكامل دون ترويسات الاتصال",
                      "Raw body without HTTP headers",
                    )}
                  </summary>
                  {show(request)}
                </details>
              </>
            ) : (
              <p>
                {t(
                  "قرار تجريبي محلي بلا طلب نموذج",
                  "Local demo, no model request",
                )}
              </p>
            )}
            <p>
              {t("الرد الظاهر", "Visible response")} · {data.status}
            </p>
            {show(data.response)}
            <p>{t("الاستخدام والتكلفة بالدولار", "Usage & cost in USD")}</p>
            {show(data.usage ?? { cost: 0 })}
            <p>
              {t("النتيجة وأحداث التنفيذ", "Outcome and execution records")}
            </p>
            {show(data.execution?.feedback)}
            {show(events.length ? events : data.execution?.events)}
          </div>
        )}
      </section>
    </div>
  );
}
