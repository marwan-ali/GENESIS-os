import React, { useState, useRef, useContext, useEffect } from "react";
import cytoscape from "cytoscape";
import { C, Events } from "./main";
import { nameOf } from "./rooms";
const RECENT = 400;
export default function Graph() {
  const { w, t, d } = useContext(C),
    box = useRef(),
    cy = useRef(),
    [q, set] = useState(""),
    [kind, filter] = useState(""),
    [ids, select] = useState([]),
    [h, time] = useState(null),
    [multi, toggle] = useState(false);
  const records = w.events.filter(
    (e) =>
      e.t <= (h ?? w.t) &&
      !["action", "rejected"].includes(e.type) &&
      (!kind || e.type === kind),
  );
  // Rebuilding the drawing is heavy: every six hours while the world runs.
  const version = d.running ? "r" + Math.floor(w.t / 6) : records.length;
  function edges(e) {
    let list = [[e.by, e.to]];
    if (
      ["compute", "trade", "invite", "remove", "offer", "publish"].includes(
        e.type,
      ) &&
      /^[IR][0-9]+$/.test(e.detail)
    )
      list.push([e.to, e.detail]);
    if (e.type === "send") {
      const m = w.messages.find((m) => m.id === e.detail);
      if (m?.file) list.push([e.by, m.file]);
    }
    if (["produce", "automated", "mine"].includes(e.type))
      for (let ref of e.detail.split(" ")) list.push([e.by, ref]);
    const output = w.items.find((i) => i.id === e.detail);
    if (output?.source) list.push([output.source, output.id]);
    return list.filter((p) => p.every(Boolean));
  }
  useEffect(() => {
    const links = new Map(),
      nodes = new Set();
    for (let e of records.slice(-RECENT))
      for (let [source, target] of edges(e)) {
        nodes.add(source);
        nodes.add(target);
        links.set(JSON.stringify([source, target, e.type]), {
          data: { source, target, label: e.type },
        });
      }
    const graph = cytoscape({
      container: box.current,
      elements: [
        ...[...nodes].map((id) => ({
          data: {
            id,
            label: nameOf(w, id, t),
            color:
              id === "world"
                ? "#4893ef"
                : id.startsWith("AG-")
                  ? "#49c8b4"
                  : id.startsWith("I")
                    ? "#efbe63"
                    : "#b393f9",
          },
        })),
        ...links.values(),
      ],
      layout: { name: nodes.size > 60 ? "grid" : "circle", padding: 38 },
      minZoom: 0.1,
      maxZoom: 4,
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            color: "#1d2939",
            "font-size": 11,
            "background-color": "data(color)",
            "text-margin-y": -5,
          },
        },
        {
          selector: "edge",
          style: {
            width: 1,
            "line-color": "#c5ccd6",
            "target-arrow-color": "#98a2b3",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
          },
        },
        {
          selector: ":selected",
          style: { "background-color": "#ffba61", "line-color": "#e7b067" },
        },
      ],
    });
    cy.current = graph;
    graph.on("tap", "node", (e) => {
      const id = e.target.id();
      select((old) =>
        graph.selectionType() === "single"
          ? [id]
          : old.includes(id)
            ? old.filter((x) => x !== id)
            : [...old, id],
      );
    });
    return () => graph.destroy();
  }, [kind, h, version]);
  useEffect(() => {
    cy.current.selectionType(multi ? "additive" : "single");
  }, [multi, kind, h, version]);
  function find() {
    const group = cy.current
      .nodes()
      .filter((n) => n.id().toLowerCase().includes(q.toLowerCase()));
    if (group.length) {
      select(group.map((n) => n.id()));
      cy.current.fit(group.closedNeighborhood(), 24);
    }
  }
  const files = w.files.filter((f) => ids.includes(f.id));
  const related = !ids.length
    ? []
    : records.filter((e) =>
        edges(e).some((pair) => pair.some((id) => ids.includes(id))),
      );
  return (
    <>
      <div className="row">
        <input
          style={{ flex: 1 }}
          value={q}
          placeholder="AG-01"
          onChange={(e) => set(e.target.value)}
        />
        <button onClick={find}>{t("بحث", "Search")}</button>
        <select value={kind} onChange={(e) => filter(e.target.value)}>
          <option value="">{t("كل العلاقات", "Relations")}</option>
          {[...new Set(w.events.map((e) => e.type))].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <button className={multi ? "mint" : ""} onClick={() => toggle(!multi)}>
          {t("تحديد متعدد", "Multi-select")}
        </button>
      </div>
      <div className="graph" ref={box} />
      <input
        dir="ltr"
        type="range"
        min={0}
        max={w.t}
        value={h ?? w.t}
        onChange={(e) => time(+e.target.value)}
      />
      <p>
        {h ?? w.t} h ·{" "}
        {t(
          "الروابط من آخر 400 حدث مسجّل",
          "Links from the latest 400 recorded events",
        )}
      </p>
      <div className="row">
        <bdi>{ids.join(", ")}</bdi>
        <button
          onClick={() => {
            const n = cy.current
              .nodes()
              .filter((n) => ids.includes(n.id()))
              .closedNeighborhood();
            if (n.length) {
              n.select();
              select(n.nodes().map((x) => x.id()));
              cy.current.fit(n, 30);
            }
          }}
        >
          {t("توسيع", "Expand")}
        </button>
      </div>
      <details open>
        <summary>{t("تتبّع التاريخ", "Trace history")}</summary>
        {files.map((f) => (
          <pre key={f.id}>
            {JSON.stringify(
              {
                path: f.path,
                versions: f.versions
                  .filter((x) => x.t <= (h ?? w.t))
                  .map(({ by, t }) => ({ by, t })),
                sales: related
                  .filter((e) => e.type === "trade" && e.detail === f.id)
                  .reduce((a, e) => a + e.amount, 0),
                outputs: w.items
                  .filter((i) => i.source === f.id && i.t <= (h ?? w.t))
                  .map((i) => i.id),
              },
              null,
              2,
            )}
          </pre>
        ))}
        <Events list={related.slice().reverse().slice(0, 150)} />
      </details>
    </>
  );
}
