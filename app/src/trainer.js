// One training, in a worker of the page itself. The employees' programs live in
// a hidden frame, which a phone treats as background and starves: there a
// training made fourteen steps in minutes. Only numbers come in here, no code.
import { quicken } from "./fast.js";
import { Net } from "./net.js";
import { mark } from "./score.js";
const pause = () => new Promise((ok) => setTimeout(ok, 0));
onmessage = async ({ data: { plain, lines, check, name, o } }) => {
  try {
    const net = Net.from(plain),
      { minutes, rate, batch, decay, stopWhenWorse, save } = o;
    let fast = null;
    try {
      const r = await fetch(new URL("../train.wasm", self.location.href));
      fast = await quicken(net, await r.arrayBuffer());
    } catch (e) {
      console.warn("slow training:", e);
    }
    const x = fast ? fast.lines(net.encode(lines)) : net.encode(lines),
      c = fast && fast.lines(net.encode(check)),
      t0 = performance.now(),
      end = t0 + minutes * 60000,
      first = net.steps;
    let loss = 0,
      k = 0,
      next = 0,
      kept = t0,
      best = Infinity,
      worse = 0,
      top = null,
      last,
      early = false;
    for (;;) {
      const s = performance.now();
      while (performance.now() - s < 200) {
        loss =
          loss * 0.98 +
          (fast
            ? fast.learn(x, batch, rate, decay)
            : net.learn(x, batch, rate, decay)) *
            0.02;
        k++;
      }
      const now = performance.now(),
        over = now >= end;
      if (now >= next || over) {
        next = now + 4000;
        fast?.take();
        const unseen = fast ? fast.judge(c) : net.judge(check, 600);
        if (!Number.isFinite(unseen))
          throw Error("the numbers ran away: use a smaller rate");
        last = {
          params: net.params,
          steps: net.steps,
          speed: Math.round((net.steps - first) / ((now - t0) / 1000)),
          train: +(loss / (1 - 0.98 ** k)).toFixed(3),
          check: +unseen.toFixed(3),
          score: mark(unseen),
          left: Math.max(0, Math.round((end - now) / 1000)),
          data: name,
          sample: net.write(2, 0.8),
        };
        postMessage({ progress: last });
        const better = unseen < best;
        worse = better ? 0 : worse + 1;
        if (better) {
          best = unseen;
          if (stopWhenWorse) top = { last, w: net.w.map((a) => a.slice()) };
        }
        if (save && (stopWhenWorse ? better : now - kept > 20000)) {
          kept = now;
          postMessage({ save: net.plain() });
        }
        if (stopWhenWorse && worse > 7) {
          early = true;
          break;
        }
      }
      if (over) break;
      await pause();
    }
    if (top) {
      net.w = top.w;
      last = { ...top.last, steps: net.steps, left: 0 };
    }
    if (save) postMessage({ save: net.plain() });
    postMessage({ done: { plain: net.plain(), last, early } });
  } catch (e) {
    postMessage({ error: String(e.message || e) });
  }
};
