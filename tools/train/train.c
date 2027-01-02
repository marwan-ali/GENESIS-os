// The heart of the training: the same sums as Net in app/src/net.js, done for a
// whole handful of letters at once, so that every row of numbers is fetched
// from memory once and not thirty-two times. build.sh makes public/train.wasm.
typedef unsigned short u16;
__attribute__((import_module("m"), import_name("exp"))) float expo(float);
__attribute__((import_module("m"), import_name("log"))) float loga(float);

// Lets each letter's context run through, and returns the whole surprise.
// a[l] holds batch x sizes[l] numbers.
__attribute__((export_name("forward"))) float
forward(int top, const int *sizes, float **w, float **a, const u16 *x,
        const u16 *y, const int *pick, int batch, int C, int E) {
  for (int b = 0; b < batch; b++)
    for (int c = 0; c < C; c++) {
      const float *from = w[0] + x[pick[b] * C + c] * E;
      float *to = a[0] + b * sizes[0] + c * E;
      for (int j = 0; j < E; j++) to[j] = from[j];
    }
  for (int l = 1; l <= top; l++) {
    const int n = sizes[l - 1], m = sizes[l];
    const float *W = w[l * 2 - 1], *B = w[l * 2];
    for (int b = 0; b < batch; b++) {
      float *o = a[l] + b * m;
      for (int j = 0; j < m; j++) o[j] = B[j];
    }
    int i = 0;
    for (; i + 3 < n; i += 4) {
      const float *r0 = W + i * m, *r1 = r0 + m, *r2 = r1 + m, *r3 = r2 + m;
      for (int b = 0; b < batch; b++) {
        const float *v = a[l - 1] + b * n + i;
        const float p = v[0], q = v[1], r = v[2], s = v[3];
        if (p == 0 && q == 0 && r == 0 && s == 0) continue;
        float *restrict o = a[l] + b * m;
        for (int j = 0; j < m; j++)
          o[j] += p * r0[j] + q * r1[j] + r * r2[j] + s * r3[j];
      }
    }
    for (; i < n; i++)
      for (int b = 0; b < batch; b++) {
        const float p = a[l - 1][b * n + i];
        float *restrict o = a[l] + b * m;
        for (int j = 0; j < m; j++) o[j] += p * W[i * m + j];
      }
    if (l < top)
      for (int k = 0; k < batch * m; k++)
        if (a[l][k] < 0) a[l][k] = 0;
  }
  float loss = 0;
  const int m = sizes[top];
  for (int b = 0; b < batch; b++) {
    float *o = a[top] + b * m, max = o[0], z = 0;
    for (int j = 1; j < m; j++)
      if (o[j] > max) max = o[j];
    for (int j = 0; j < m; j++) z += o[j] = expo(o[j] - max);
    for (int j = 0; j < m; j++) o[j] /= z;
    loss -= loga(o[y[pick[b]]] + 1e-9f);
  }
  return loss;
}

__attribute__((export_name("learn"))) float
learn(int top, const int *sizes, const int *lens, float **w, float **g,
      float **M, float **V, float **a, float **d, const u16 *x, const u16 *y,
      const int *pick, int batch, int C, int E, float k, float fade) {
  const float loss = forward(top, sizes, w, a, x, y, pick, batch, C, E);
  for (int l = 0; l <= top * 2; l++)
    for (int i = 0; i < lens[l]; i++) g[l][i] = 0;
  const int z = sizes[top];
  for (int b = 0; b < batch; b++) {
    for (int j = 0; j < z; j++) d[top][b * z + j] = a[top][b * z + j];
    d[top][b * z + y[pick[b]]] -= 1;
  }
  for (int l = top; l > 0; l--) {
    const int n = sizes[l - 1], m = sizes[l];
    const float *W = w[l * 2 - 1];
    for (int b = 0; b < batch; b++)
      for (int j = 0; j < m; j++) g[l * 2][j] += d[l][b * m + j];
    for (int i = 0; i < n; i++) {
      const float *r = W + i * m;
      float *restrict G = g[l * 2 - 1] + i * m;
      for (int b = 0; b < batch; b++) {
        const float v = a[l - 1][b * n + i], *e = d[l] + b * m;
        float s = 0;
        // A silent cell learns nothing and passes nothing down.
        if (v != 0 || l == 1)
          for (int j = 0; j < m; j++) {
            s += r[j] * e[j];
            G[j] += v * e[j];
          }
        d[l - 1][b * n + i] = s;
      }
    }
  }
  for (int b = 0; b < batch; b++)
    for (int c = 0; c < C; c++) {
      float *to = g[0] + x[pick[b] * C + c] * E;
      const float *from = d[0] + b * sizes[0] + c * E;
      for (int j = 0; j < E; j++) to[j] += from[j];
    }
  const float one = 1.0f / batch;
  for (int l = 0; l <= top * 2; l++) {
    float *restrict p = w[l], *restrict q = g[l], *restrict m = M[l],
          *restrict v = V[l];
    for (int i = 0; i < lens[l]; i++) {
      const float t = q[i] * one;
      m[i] = 0.9f * m[i] + 0.1f * t;
      v[i] = 0.999f * v[i] + 0.001f * t * t;
      p[i] -= k * m[i] / (__builtin_sqrtf(v[i]) + 1e-8f) + fade * p[i];
    }
  }
  return loss / batch;
}
