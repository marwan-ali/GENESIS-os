// What the room looks like at the start. No door, no window, no clock.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
function grain(size, draw) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d"), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function speckle(g, s, base, n, alpha, max) {
  g.fillStyle = base;
  g.fillRect(0, 0, s, s);
  for (let i = 0; i < n; i++) {
    const v = rnd() > 0.5 ? 255 : 0,
      r = rnd() * max + 0.4,
      x = rnd() * s,
      y = rnd() * s;
    g.fillStyle = `rgba(${v},${v},${v},${rnd() * alpha})`;
    for (const dx of [0, -s])
      for (const dy of [0, -s]) {
        g.beginPath();
        g.ellipse(
          x + dx + (r > 9 ? 0 : 0),
          y + dy,
          r,
          r * (0.5 + rnd() * 0.5),
          rnd() * 3,
          0,
          7,
        );
        g.fill();
      }
  }
}
const mat = (o, tint) => {
  const m = new THREE.MeshStandardMaterial(o);
  m.userData.tint = !!tint;
  return m;
};
const part = (group, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.castShadow = o.receiveShadow = true;
  group.add(o);
  return o;
};
const block = (x, y, z, r = 0.01) => new RoundedBoxGeometry(x, y, z, 2, r);
export const SIZE = { x: 7, y: 2.9, z: 6 };
export function furnish(world, screen) {
  const { x: X, y: Y, z: Z } = SIZE;
  const plaster = grain(512, (g, s) => {
      speckle(g, s, "#cfcabf", 200, 0.018, 70);
      for (let i = 0; i < 5000; i++) {
        g.fillStyle = `rgba(${rnd() > 0.5 ? "255,255,255" : "60,50,40"},${rnd() * 0.07})`;
        g.fillRect(rnd() * s, rnd() * s, 1.4, 1.4);
      }
    }),
    concrete = grain(1024, (g, s) => {
      speckle(g, s, "#8d8981", 500, 0.05, 90);
      for (let i = 0; i < 14000; i++) {
        g.fillStyle = `rgba(${rnd() > 0.5 ? "235,230,220" : "30,28,25"},${rnd() * 0.13})`;
        g.fillRect(rnd() * s, rnd() * s, 1.6, 1.6);
      }
    }),
    wood = grain(512, (g, s) => {
      g.fillStyle = "#8a6241";
      g.fillRect(0, 0, s, s);
      for (let i = 0; i < 240; i++) {
        g.strokeStyle = `rgba(${rnd() > 0.45 ? "50,28,12" : "205,160,110"},${rnd() * 0.18})`;
        g.lineWidth = rnd() * 2.6;
        const y = rnd() * s,
          a = rnd() * 9;
        g.beginPath();
        for (let x = 0; x <= s; x += 16)
          g.lineTo(x, y + Math.sin(x / 70 + i) * a);
        g.stroke();
      }
    });
  const face = (w, h, map, rep) => {
    const t = map.clone();
    t.repeat.set(w / rep, h / rep);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      mat({ map: t, roughness: 0.93 }, true),
    );
    m.receiveShadow = true;
    return m;
  };
  // One-sided faces: from outside, the viewer looks straight into the room.
  const slab = (id, name, size, position, w, h, map, rep, place) => {
    const g = new THREE.Group(),
      f = face(w, h, map, rep);
    place(f);
    g.add(f);
    world.add({ id, name, size, position, color: "#ffffff" }, g);
  };
  slab(
    "floor",
    "floor",
    [X, 0.2, Z],
    [0, -0.1, 0],
    X,
    Z,
    concrete,
    3.2,
    (f) => {
      f.rotation.x = -Math.PI / 2;
      f.position.y = 0.1;
    },
  );
  slab(
    "ceiling",
    "ceiling",
    [X, 0.2, Z],
    [0, Y + 0.1, 0],
    X,
    Z,
    plaster,
    2.4,
    (f) => {
      f.rotation.x = Math.PI / 2;
      f.position.y = -0.1;
    },
  );
  for (const [id, sx, sz] of [
    ["wall_north", 0, -1],
    ["wall_south", 0, 1],
    ["wall_west", -1, 0],
    ["wall_east", 1, 0],
  ])
    slab(
      id,
      "wall",
      sx ? [0.2, Y, Z] : [X, Y, 0.2],
      [sx * (X / 2 + 0.1), Y / 2, sz * (Z / 2 + 0.1)],
      sx ? Z : X,
      Y,
      plaster,
      2.4,
      (f) => {
        f.position.set(-sx * 0.1, 0, -sz * 0.1);
        f.rotation.y = sx ? (-sx * Math.PI) / 2 : sz > 0 ? Math.PI : 0;
      },
    );
  const group = () => new THREE.Group(),
    steel = mat({ color: "#3b3d40", roughness: 0.45, metalness: 0.75 }),
    board = () => mat({ map: wood, roughness: 0.6 }, true);
  for (const [i, z] of [
    [1, -1.75],
    [2, 1.75],
  ]) {
    const g = group();
    part(
      g,
      block(2.0, 0.17, 0.92, 0.06),
      mat({ color: "#c9c4b6", roughness: 1 }, true),
      0,
      -0.02,
    );
    part(
      g,
      block(0.34, 0.1, 0.6, 0.045),
      mat({ color: "#e6e2d8", roughness: 1 }),
      -0.78,
      0.09,
    );
    part(
      g,
      block(0.95, 0.045, 0.96, 0.02),
      mat({ color: i === 1 ? "#5a6b75" : "#7a5b4c", roughness: 1 }),
      0.5,
      0.075,
    );
    world.add(
      {
        id: "mattress_" + i,
        name: "mattress",
        size: [2, 0.2, 0.92],
        position: [-2.4, 0.1, z],
        color: "#ffffff",
      },
      g,
    );
  }
  {
    const g = group();
    part(g, block(0.8, 0.045, 1.7), board(), 0, 0.3475);
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        part(
          g,
          new THREE.BoxGeometry(0.045, 0.69, 0.045),
          steel,
          a * 0.35,
          -0.02,
          b * 0.79,
        );
    world.add(
      {
        id: "desk",
        name: "desk",
        size: [0.8, 0.74, 1.7],
        position: [3.06, 0.37, -0.9],
        color: "#ffffff",
      },
      g,
    );
  }
  {
    const g = group(),
      dark = mat({ color: "#1d1f22", roughness: 0.5 }, true);
    part(g, block(0.05, 0.5, 0.78, 0.012), dark, 0.03, 0.06, 0, 0, 0, -0.03);
    const glass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.74, 0.4625),
      new THREE.MeshBasicMaterial({ map: screen, toneMapped: false }),
    );
    glass.rotation.set(0, -Math.PI / 2, 0);
    glass.position.set(0.002, 0.06, 0);
    glass.name = "glass";
    const tilt = group();
    tilt.rotation.z = -0.03;
    tilt.add(glass);
    g.add(tilt);
    part(g, block(0.04, 0.2, 0.08), dark, 0.08, -0.24);
    part(g, block(0.22, 0.014, 0.28), dark, 0.07, -0.318);
    part(
      g,
      block(0.15, 0.018, 0.44),
      mat({ color: "#2b2e32", roughness: 0.7 }),
      -0.3,
      -0.316,
      0,
    );
    for (let r = 0; r < 4; r++)
      part(
        g,
        new THREE.BoxGeometry(0.024, 0.008, 0.4),
        mat({ color: "#55595f", roughness: 0.8 }),
        -0.348 + r * 0.032,
        -0.304,
        0,
      );
    part(
      g,
      block(0.1, 0.026, 0.06, 0.012),
      mat({ color: "#2b2e32", roughness: 0.6 }),
      -0.3,
      -0.312,
      0.32,
    );
    world.add(
      {
        id: "computer",
        name: "computer",
        size: [0.6, 0.65, 0.8],
        position: [3.1, 1.067, -0.9],
        color: "#1d1f22",
      },
      g,
    );
  }
  {
    const g = group();
    part(g, block(0.42, 0.04, 0.42, 0.015), board(), 0, 0.02);
    part(g, block(0.03, 0.4, 0.4, 0.012), board(), -0.2, 0.26);
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        part(
          g,
          new THREE.CylinderGeometry(0.014, 0.014, 0.45, 10),
          steel,
          a * 0.18,
          -0.225,
          b * 0.18,
        );
    world.add(
      {
        id: "chair",
        name: "chair",
        size: [0.44, 0.92, 0.42],
        position: [2.16, 0.46, -0.9],
        color: "#ffffff",
      },
      g,
    );
  }
  {
    const g = group();
    part(g, block(0.74, 0.04, 0.74), board(), 0, 0.26);
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        part(
          g,
          new THREE.BoxGeometry(0.05, 0.52, 0.05),
          board(),
          a * 0.31,
          -0.02,
          b * 0.31,
        );
    world.add(
      {
        id: "table",
        name: "low table",
        size: [0.74, 0.56, 0.74],
        position: [0.7, 0.28, 1.9],
        color: "#ffffff",
      },
      g,
    );
  }
  {
    const g = group(),
      gun = mat({ color: "#26282b", roughness: 0.32, metalness: 0.85 }, true),
      grip = mat({ color: "#171513", roughness: 0.9 });
    part(g, block(0.03, 0.036, 0.2, 0.006), gun, 0, 0.045, 0.02);
    part(g, block(0.026, 0.022, 0.17, 0.005), gun, 0, 0.018, 0.02);
    part(g, block(0.029, 0.11, 0.046, 0.008), grip, 0, -0.035, -0.055, 0.24);
    part(
      g,
      new THREE.TorusGeometry(0.019, 0.0035, 8, 18),
      gun,
      0,
      -0.004,
      -0.008,
      0,
      Math.PI / 2,
    );
    part(
      g,
      new THREE.BoxGeometry(0.005, 0.02, 0.006),
      gun,
      0,
      -0.002,
      -0.008,
      0.3,
    );
    part(
      g,
      new THREE.CylinderGeometry(0.0065, 0.0065, 0.01, 12),
      grip,
      0,
      0.046,
      0.121,
      Math.PI / 2,
    );
    part(g, new THREE.BoxGeometry(0.004, 0.008, 0.008), gun, 0, 0.067, 0.11);
    part(g, new THREE.BoxGeometry(0.016, 0.008, 0.008), gun, 0, 0.067, -0.07);
    world.add(
      {
        id: "pistol",
        name: "pistol",
        size: [0.2, 0.04, 0.16],
        position: [0.7, 0.59, 1.9],
        mass: 1,
        bullets: 7,
        color: "#26282b",
      },
      lie(g),
    );
  }
  {
    const g = group(),
      cup = mat(
        { color: "#e9e4d8", roughness: 0.35, side: THREE.DoubleSide },
        true,
      );
    part(g, new THREE.CylinderGeometry(0.04, 0.036, 0.09, 24, 1, true), cup);
    part(
      g,
      new THREE.CylinderGeometry(0.036, 0.036, 0.006, 24),
      cup,
      0,
      -0.042,
    );
    part(g, new THREE.TorusGeometry(0.024, 0.006, 8, 18), cup, 0.046);
    world.add(
      {
        id: "mug",
        name: "empty mug",
        size: [0.08, 0.09, 0.08],
        position: [2.95, 0.79, -0.28],
        mass: 0.4,
        color: "#e9e4d8",
      },
      g,
    );
  }
  {
    const g = group();
    part(g, new THREE.CylinderGeometry(0.006, 0.006, 0.55, 8), steel, 0, 0.3);
    const shade = part(
      g,
      new THREE.CylinderGeometry(0.05, 0.21, 0.16, 32, 1, true),
      mat({ color: "#31403a", roughness: 0.6, side: THREE.DoubleSide }),
    );
    shade.castShadow = false;
    const bulb = mat(
      { color: "#ffe2b0", emissive: "#ffcf8a", emissiveIntensity: 4 },
      false,
    );
    const b = part(g, new THREE.SphereGeometry(0.055, 18, 12), bulb, 0, -0.05);
    b.castShadow = false;
    b.name = "bulb";
    world.add(
      {
        id: "lamp",
        name: "hanging lamp",
        size: [0.42, 0.7, 0.42],
        position: [0, 2.3, 0],
        solid: false,
        color: "#ffe2b0",
      },
      g,
    );
  }
}
// The pistol rests on its side; in a hand it points forward (see resident.js).
function lie(model) {
  const g = new THREE.Group();
  model.name = "model";
  model.rotation.set(0, Math.PI / 2, Math.PI / 2);
  g.add(model);
  return g;
}
export function light(scene, world) {
  const lamp = new THREE.PointLight("#ffd9a3", 26, 0, 1.9);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.002;
  lamp.shadow.normalBias = 0.03;
  lamp.shadow.camera.near = 0.15;
  lamp.shadow.radius = 4;
  const fill = new THREE.HemisphereLight("#c4c6c8", "#6b6258", 0.55);
  // A fixed pool: adding lights later would recompile every material.
  const glows = [0, 1, 2].map(() => new THREE.PointLight("#fff", 0, 7, 2));
  const screen = new THREE.PointLight("#d3e0f5", 0.9, 3, 2);
  scene.add(lamp, fill, screen, ...glows);
  const state = { color: "#ffd9a3", intensity: 1, dark: false, dusk: 1 };
  return {
    state,
    update() {
      const t = world.things.get("lamp"),
        on = t && !t.broken && !state.dark ? state.intensity * state.dusk : 0;
      if (t) {
        lamp.position.fromArray(t.position);
        lamp.position.y -= 0.14;
        t.mesh.getObjectByName("bulb").material.emissiveIntensity = on * 4;
        t.mesh.getObjectByName("bulb").material.emissive.set(state.color);
      }
      lamp.color.set(state.color);
      lamp.intensity = 26 * on;
      fill.intensity = state.dark ? 0.015 : 0.12 + 0.43 * Math.min(on, 2);
      const c = world.things.get("computer");
      screen.intensity = c && !c.broken ? 0.9 : 0;
      if (c)
        screen.position.set(
          c.position[0] - 0.4,
          c.position[1] + 0.1,
          c.position[2],
        );
      const bright = [...world.things.values()]
        .filter((t) => t.glow > 0)
        .sort((a, b) => b.glow - a.glow);
      glows.forEach((l, i) => {
        const g = bright[i];
        l.intensity = g ? g.glow * 3 : 0;
        if (g) {
          l.color.set(g.color);
          l.position.fromArray(g.position);
        }
      });
    },
  };
}
