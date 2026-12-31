import React, { useEffect, useState, useRef, memo } from "react";
import { geoOrthographic, geoPath, geoGraticule10 } from "d3-geo";
import { feature } from "topojson-client";
import atlas from "world-atlas/land-110m.json";
import {
  Plus,
  Minus,
  Scan,
  Maximize,
  Network,
  Monitor,
  Pause,
  Play,
  Clock,
  Radio,
  Orbit,
} from "lucide-react";
const Globe = memo(function Globe() {
  const ref = useRef();
  useEffect(() => {
    const c = ref.current.getContext("2d"),
      p = geoOrthographic()
        .translate([300, 300])
        .scale(274)
        .rotate([-34, -19, -13]),
      path = geoPath(p, c);
    c.fillStyle = "white";
    c.beginPath();
    path(feature(atlas, atlas.objects.land));
    c.fill();
    const mask = c.getImageData(0, 0, 600, 600).data;
    c.clearRect(0, 0, 600, 600);
    const light = c.createRadialGradient(345, 347, 40, 300, 300, 275);
    ["#071620", "#092433", "#0f4657", "#159293", "#8dffed"].forEach((v, i) =>
      light.addColorStop([0, 0.65, 0.91, 0.994, 1][i], v),
    );
    c.fillStyle = light;
    c.beginPath();
    c.arc(300, 300, 275, 0, 7);
    c.fill();
    c.lineWidth = 1;
    c.strokeStyle = "#63f4ed45";
    c.beginPath();
    path(geoGraticule10());
    c.stroke();
    for (let y = 26; y < 576; y += 6)
      for (let x = 26; x < 576; x += 6) {
        const d = Math.hypot(x - 300, y - 300);
        if (d > 274) continue;
        const l = mask[(y * 600 + x) * 4 + 3],
          rand = (1 + Math.sin(x * 17 + y * 151)) / 2;
        c.fillStyle = l
          ? "rgba(87,255,228," + (0.45 + rand * 0.5) + ")"
          : "#57cada40";
        c.beginPath();
        c.arc(x, y, l ? 2.3 : 1, 0, 7);
        c.fill();
      }
  }, []);
  return <canvas width="600" height="600" ref={ref} />;
});
export function Avatar({ id }) {
  const k = Number(id.split("-")[1]) || 0,
    col = ["#55dec9", "#60aaff", "#9e94fd", "#e6ad64", "#61c8ec"][k % 5];
  return (
    <svg width="32" height="32" viewBox="0 0 36 36" style={{ color: col }}>
      {Array.from({ length: 6 }, (_, i) => (
        <g
          key={i}
          transform={"rotate(" + i * 60 + " 18 18)"}
          fill="currentColor"
        >
          <path
            opacity={0.5 + (i % 3) * 0.23}
            d={
              [
                "M18 1L26 11L18 14L14 9Z",
                "M18 1L25 5L18 15L11 6Z",
                "M18 2L26 7L23 14L18 11Z",
                "M18 1L25 12L18 16L17 9Z",
                "M12 4L24 4L18 14Z",
              ][k % 5]
            }
          />
          {k % 2 === 0 && <path d="M18 12L22 15L18 17Z" />}
        </g>
      ))}
    </svg>
  );
}
export function Planet({ w, t, open }) {
  const ref = useRef(),
    [box, size] = useState([700, 500]),
    [zoom, set] = useState(1),
    [pos, move] = useState([0, 0]),
    start = useRef();
  useEffect(() => {
    let ro = new ResizeObserver(([{ contentRect: r }]) =>
      size([r.width, r.height]),
    );
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const [width, height] = box,
    n = w.agents.length,
    rx = Math.min(width * 0.395, height * 0.57),
    ry = Math.min(height * 0.37, width * 0.34),
    d = Math.min(rx, ry) * 1.25;
  const points = w.agents.map((a, i) => {
    let q = (i * Math.PI * 2) / n - Math.PI / 2 + Math.PI / n;
    return { ...a, x: rx * Math.cos(q), y: ry * Math.sin(q) };
  });
  return (
    <div
      className="map"
      ref={ref}
      onWheel={(e) => set(Math.max(0.55, Math.min(3, zoom - e.deltaY * 0.001)))}
      onPointerDown={(e) => {
        if (e.target.closest("button")) return;
        start.current = [e.clientX - pos[0], e.clientY - pos[1]];
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (start.current)
          move([e.clientX - start.current[0], e.clientY - start.current[1]]);
      }}
      onPointerUp={() => (start.current = null)}
      onPointerCancel={() => (start.current = null)}
    >
      <div
        className="layer"
        style={{
          transform:
            "translate(" + pos[0] + "px," + pos[1] + "px) scale(" + zoom + ")",
        }}
      >
        <svg className="orbits" overflow="visible" width="1" height="1">
          {[0.73, 1, 1.16].map((v) => (
            <ellipse
              key={v}
              rx={rx * v}
              ry={ry * v}
              fill="none"
              stroke="#42647c"
              opacity=".48"
              strokeDasharray={v === 1 ? "" : "3 6"}
            />
          ))}
          <circle
            r={d * 0.55}
            fill="none"
            stroke="#5aefda66"
            strokeDasharray="1 5"
            strokeWidth="4"
          />
          {points.map((a) => (
            <g key={a.id}>
              <line
                x2={a.x}
                y2={a.y}
                stroke="#4ab6b3"
                opacity=".58"
                strokeDasharray="4 4"
              />
              <circle cx={a.x * 0.73} cy={a.y * 0.73} r="2.6" fill="#61e4d2" />
            </g>
          ))}
        </svg>
        <div className="globe" style={{ width: d, height: d }}>
          <Globe />
        </div>
        {points.map((a) => (
          <button
            key={a.id}
            title={a.name}
            className={"node " + (!a.hp ? "dead" : "")}
            style={{ left: a.x, top: a.y, scale: n > 14 ? 0.72 : 1 }}
            onClick={() => open(a.id)}
          >
            <Avatar id={a.id} />
            <i />
            <bdi>{a.id}</bdi>
          </button>
        ))}
      </div>
      <div className="maptools">
        <button onClick={() => set(Math.min(3, zoom + 0.2))}>
          <Plus />
        </button>
        <button onClick={() => set(Math.max(0.55, zoom - 0.2))}>
          <Minus />
        </button>
        <button
          onClick={() => {
            move([0, 0]);
            set(1);
          }}
        >
          <Scan />
        </button>
      </div>
      <small className="legend">
        <i />
        {t("حي", "Alive")} <i className="grey" />
        {t("متوقف", "Inactive")}
      </small>
    </div>
  );
}
