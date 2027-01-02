// A small mind that guesses the next letter, trained for real, letter by letter.
// The same code runs in the employees' programs and in the examiner.
export class Net {
  constructor({ vocab, context = 8, embed = 32, hidden = [64], weights }) {
    const whole = (v, a, b, n) => {
      if (!Number.isInteger(v) || v < a || v > b)
        throw Error(`${n} must be a whole number from ${a} to ${b}`);
      return v;
    };
    this.vocab = vocab; // vocab[0] is the end of a line
    this.context = whole(context, 1, 32, "context");
    this.embed = whole(embed, 1, 256, "embed");
    this.hidden = [...hidden].map((h) => whole(h, 1, 2048, "hidden"));
    if (this.hidden.length > 4) throw Error("at most 4 hidden layers");
    this.sizes = [context * embed, ...this.hidden, vocab.length];
    this.index = new Map([...vocab].map((c, i) => [c, i]));
    const rnd = (n, s) =>
      Float32Array.from({ length: n }, () => (Math.random() * 2 - 1) * s);
    this.w = weights || [
      rnd(vocab.length * embed, 0.5),
      ...this.sizes.slice(1).flatMap((m, l) => {
        const n = this.sizes[l],
          last = l === this.sizes.length - 2;
        return [
          rnd(n * m, (last ? 0.1 : 1) / Math.sqrt(n)),
          new Float32Array(m),
        ];
      }),
    ];
    if (this.params > 3e6) throw Error("too large: at most 3,000,000");
    this.h = this.sizes.map((n) => new Float32Array(n));
    this.d = this.sizes.map((n) => new Float32Array(n));
    this.steps = 0;
  }
  get params() {
    return this.w.reduce((n, a) => n + a.length, 0);
  }
  // Every letter of every line, each with the letters before it.
  encode(lines) {
    const C = this.context,
      x = [],
      y = [];
    for (const line of lines) {
      const s = [...line].map((c) => this.index.get(c)).filter((i) => i);
      const at = new Array(C).fill(0);
      for (const t of [...s, 0]) {
        x.push(...at);
        y.push(t);
        at.shift();
        at.push(t);
      }
    }
    return { x: Uint16Array.from(x), y: Uint16Array.from(y) };
  }
  forward(x, at) {
    const { embed: E, context: C, w, h, sizes } = this;
    for (let c = 0; c < C; c++) {
      const t = x[at + c] * E;
      for (let j = 0; j < E; j++) h[0][c * E + j] = w[0][t + j];
    }
    for (let l = 1; l < sizes.length; l++) {
      const n = sizes[l - 1],
        m = sizes[l],
        a = h[l - 1],
        o = h[l],
        W = w[l * 2 - 1];
      o.set(w[l * 2]);
      let i = 0;
      // Four rows at once: the page's language has nothing faster.
      for (; i + 3 < n; i += 4) {
        const p = a[i],
          q = a[i + 1],
          r = a[i + 2],
          s = a[i + 3];
        if (!p && !q && !r && !s) continue;
        const A = i * m,
          B = A + m,
          D = B + m,
          F = D + m;
        for (let j = 0; j < m; j++)
          o[j] += p * W[A + j] + q * W[B + j] + r * W[D + j] + s * W[F + j];
      }
      for (; i < n; i++)
        for (let j = 0, r = i * m; j < m; j++) o[j] += a[i] * W[r + j];
      if (l < sizes.length - 1)
        for (let j = 0; j < m; j++) if (o[j] < 0) o[j] = 0;
    }
    const o = h.at(-1);
    let max = -Infinity,
      z = 0;
    for (const v of o) if (v > max) max = v;
    for (let j = 0; j < o.length; j++) z += o[j] = Math.exp(o[j] - max);
    for (let j = 0; j < o.length; j++) o[j] /= z;
    return o;
  }
  backward(x, at, y) {
    const { w, g, h, d, sizes, embed: E, context: C } = this,
      top = sizes.length - 1;
    d[top].set(h[top]);
    d[top][y] -= 1;
    for (let l = top; l > 0; l--) {
      const n = sizes[l - 1],
        m = sizes[l],
        a = h[l - 1],
        e = d[l],
        o = d[l - 1],
        W = w[l * 2 - 1],
        G = g[l * 2 - 1],
        b = g[l * 2];
      for (let j = 0; j < m; j++) b[j] += e[j];
      for (let i = 0; i < n; i++) {
        const v = a[i],
          r = i * m;
        // A silent cell learns nothing and passes nothing down.
        if (!v && l > 1) {
          o[i] = 0;
          continue;
        }
        let s = 0;
        for (let j = 0; j < m; j++) {
          const q = e[j];
          s += W[r + j] * q;
          G[r + j] += v * q;
        }
        o[i] = s;
      }
    }
    for (let c = 0; c < C; c++) {
      const t = x[at + c] * E;
      for (let j = 0; j < E; j++) g[0][t + j] += d[0][c * E + j];
    }
  }
  // One step of learning on a handful of letters. Returns how surprised it was.
  learn({ x, y }, batch = 32, rate = 0.002, decay = 0) {
    this.g ||= this.w.map((a) => new Float32Array(a.length));
    this.m ||= this.w.map((a) => new Float32Array(a.length));
    this.v ||= this.w.map((a) => new Float32Array(a.length));
    for (const a of this.g) a.fill(0);
    let loss = 0;
    for (let b = 0; b < batch; b++) {
      const i = (Math.random() * y.length) | 0,
        at = i * this.context;
      loss -= Math.log(this.forward(x, at)[y[i]] + 1e-9);
      this.backward(x, at, y[i]);
    }
    const t = ++this.steps,
      k =
        (rate * Math.sqrt(1 - 0.999 ** Math.min(t, 1e4))) /
        (1 - 0.9 ** Math.min(t, 500));
    for (let l = 0; l < this.w.length; l++) {
      const a = this.w[l],
        g = this.g[l],
        m = this.m[l],
        v = this.v[l];
      for (let i = 0; i < a.length; i++) {
        const q = g[i] / batch;
        m[i] = 0.9 * m[i] + 0.1 * q;
        v[i] = 0.999 * v[i] + 0.001 * q * q;
        a[i] -= (k * m[i]) / (Math.sqrt(v[i]) + 1e-8) + rate * decay * a[i];
      }
    }
    return loss / batch;
  }
  // Average surprise on lines it is shown, without learning from them.
  judge(lines, most = Infinity) {
    const { x, y } = this.encode(lines),
      n = Math.min(y.length, most);
    let s = 0;
    for (let k = 0; k < n; k++) {
      const i = Math.floor((k * y.length) / n);
      s -= Math.log(this.forward(x, i * this.context)[y[i]] + 1e-9);
    }
    return s / n;
  }
  write(count = 10, heat = 0.8, start = "") {
    const out = [];
    for (let n = 0; n < Math.min(count, 100); n++) {
      const at = new Array(this.context).fill(0);
      let s = "";
      const put = (t) => {
        at.shift();
        at.push(t);
      };
      for (const c of String(start)) {
        const t = this.index.get(c);
        if (t) {
          put(t);
          s += c;
        }
      }
      while (s.length < 120) {
        const p = this.forward(at, 0);
        let z = 0;
        const q = Array.from(p, (v) => {
          const e = Math.pow(v, 1 / Math.max(0.05, heat));
          z += e;
          return e;
        });
        let r = Math.random() * z,
          t = 0;
        while (t < q.length - 1 && (r -= q[t]) > 0) t++;
        if (!t) break;
        put(t);
        s += this.vocab[t];
      }
      out.push(s);
    }
    return out;
  }
  plain() {
    const { vocab, context, embed, hidden, steps } = this;
    return { vocab, context, embed, hidden, steps, weights: this.w };
  }
  static from(o) {
    const shape = new Net({ ...o, weights: undefined }),
      fits =
        o.weights?.length === shape.w.length &&
        o.weights.every(
          (a, i) =>
            a instanceof Float32Array &&
            a.length === shape.w[i].length &&
            a.every(Number.isFinite),
        );
    if (!fits) throw Error("the weights do not fit the model");
    shape.w = o.weights.map((a) => a.slice());
    shape.steps = o.steps || 0;
    return shape;
  }
}
// One line in ten is never shown to anyone: the examiner asks about those.
export const split = (text) => {
  const all = text.split("\n").filter(Boolean),
    kept = (i) => (i * 7919) % 10 === 3;
  return {
    lines: all.filter((_, i) => !kept(i)),
    hidden: all.filter((_, i) => kept(i)),
    vocab: ["\n", ...new Set(text.replace(/\n/g, ""))].sort(),
  };
};
