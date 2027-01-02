// A Net whose learning is done by train.wasm. Without it, Net learns by itself.
const HEAP = 65536;
export async function quicken(net, source) {
  const top = net.sizes.length - 1,
    most = 256,
    lens = net.w.map((a) => a.length),
    cells = net.sizes.reduce((a, b) => a + b, 0),
    size = (net.params * 4 + cells * most * 2) * 4,
    memory = new WebAssembly.Memory({
      initial: Math.ceil((size + 4 * HEAP) / HEAP) + 64,
      maximum: 16384,
    }),
    { instance } = await WebAssembly.instantiate(source, {
      env: { memory },
      m: { exp: Math.exp, log: Math.log },
    }),
    f = instance.exports;
  let end = (f.__heap_base.value + 15) & ~15;
  const room = (bytes) => {
      const at = end;
      end = (end + bytes + 15) & ~15;
      const more = Math.ceil((end - memory.buffer.byteLength) / HEAP);
      if (more > 0) memory.grow(more);
      return at;
    },
    list = (values) => {
      const at = room(values.length * 4);
      new Int32Array(memory.buffer, at, values.length).set(values);
      return at;
    },
    four = () => lens.map((n) => room(n * 4)),
    w = four(),
    each = [w, four(), four(), four()].map(list),
    a = list(net.sizes.map((n) => room(n * most * 4))),
    d = list(net.sizes.map((n) => room(n * most * 4))),
    sizes = list(net.sizes),
    long = list(lens),
    pick = room(most * 4);
  const put = () =>
      net.w.forEach((s, i) =>
        new Float32Array(memory.buffer, w[i], s.length).set(s),
      ),
    // The lines, kept inside so they are not copied at every step.
    lines = ({ x, y }) => {
      const at = [room(x.byteLength), room(y.byteLength)];
      new Uint16Array(memory.buffer, at[0], x.length).set(x);
      new Uint16Array(memory.buffer, at[1], y.length).set(y);
      return { at, n: y.length };
    };
  put();
  let t = 0;
  return {
    lines,
    learn({ at, n }, batch, rate, decay) {
      batch = Math.max(1, Math.min(most, batch | 0));
      const p = new Int32Array(memory.buffer, pick, batch);
      for (let b = 0; b < batch; b++) p[b] = (Math.random() * n) | 0;
      net.steps++;
      t++;
      const k = (rate * Math.sqrt(1 - 0.999 ** t)) / (1 - 0.9 ** t);
      return f.learn(
        top,
        sizes,
        long,
        ...each,
        a,
        d,
        ...at,
        pick,
        batch,
        net.context,
        net.embed,
        k,
        rate * decay,
      );
    },
    judge({ at, n }, limit = 4000) {
      const all = Math.min(n, limit);
      let s = 0;
      for (let k = 0; k < all; k += 64) {
        const m = Math.min(64, all - k),
          p = new Int32Array(memory.buffer, pick, m);
        for (let b = 0; b < m; b++) p[b] = Math.floor(((k + b) * n) / all);
        s += f.forward(
          top,
          sizes,
          each[0],
          a,
          ...at,
          pick,
          m,
          net.context,
          net.embed,
        );
      }
      return s / all;
    },
    // Brings what was learned back into the net.
    take: () =>
      net.w.forEach((s, i) =>
        s.set(new Float32Array(memory.buffer, w[i], s.length)),
      ),
  };
}
