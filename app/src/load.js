// Brings the office to the phone: counts what arrives, tries again when the
// line drops, and keeps every finished piece for the next visit.
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// PACK comes from the build: name -> [bytes, fingerprint].
const total = Object.values(PACK).reduce((n, [b]) => n + b, 0),
  got = {};
let tell = () => {};
export const onProgress = (f) => (tell = f);
const count = (name, n) => {
  got[name] = n;
  tell(Object.values(got).reduce((a, b) => a + b, 0) / total);
};
const box = () => caches.open("lubb").catch(() => null);
async function once(name, url) {
  const stop = new AbortController();
  let timer;
  // Silence for this long means the line is dead, however slow it was before.
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => stop.abort(), 15000);
  };
  alive();
  try {
    const r = await fetch(url, { signal: stop.signal });
    if (!r.ok) throw Error("HTTP " + r.status);
    const reader = r.body.getReader(),
      parts = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      alive();
      parts.push(value);
      count(name, (n += value.length));
    }
    if (n !== PACK[name][0]) throw Error("وصل الملف ناقصاً");
    return new Blob(parts);
  } finally {
    clearTimeout(timer);
  }
}
async function grab(name) {
  const url = `office/${name}?${PACK[name][1]}`,
    store = globalThis.caches ? await box() : null,
    had = await store?.match(url).catch(() => null);
  if (had) {
    const b = await had.blob();
    if (b.size === PACK[name][0]) {
      count(name, b.size);
      return b;
    }
  }
  for (let k = 1; ; k++) {
    try {
      const b = await once(name, url);
      store
        ?.keys()
        .then(async (old) => {
          // One copy of each: what an older version left behind goes.
          for (const q of old)
            if (q.url.includes(`/${name}?`) && !q.url.endsWith(url))
              await store.delete(q);
          await store.put(url, new Response(b));
        })
        .catch(() => {});
      return b;
    } catch (e) {
      count(name, 0);
      if (k > 5) throw Error(`الإنترنت ينقطع (${name}: ${e.message})`);
      await new Promise((ok) => setTimeout(ok, 800 * k));
    }
  }
}
const open = async (name) =>
  new Response(
    (await grab(name)).stream().pipeThrough(new DecompressionStream("gzip")),
  );
export const model = async (name) =>
  gltf.parseAsync(await (await open(name + ".bin")).arrayBuffer(), "");
export const plan = async () => (await open("plan.bin")).json();
export const picture = async () =>
  URL.createObjectURL(
    new Blob([await grab("shell.bin")], { type: "image/jpeg" }),
  );
