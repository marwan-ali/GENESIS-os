// The parent company's examiner: counts the numbers itself, and asks about
// lines nobody was shown.
import { mark } from "./score.js";
import { Net, split } from "./net.js";
onmessage = async ({ data: { plain, name } }) => {
  try {
    const text = await (
        await fetch(new URL(`../data/${name}.txt`, self.location.href))
      ).text(),
      { hidden, lines } = split(text),
      net = Net.from(plain),
      loss = net.judge(hidden, 2500),
      known = new Set([...lines, ...hidden]),
      wrote = [...new Set(net.write(40, 0.7).map((s) => s.trim()))].filter(
        (s) => s.length > 1,
      ),
      fresh = wrote.filter((s) => !known.has(s));
    postMessage({
      params: net.params,
      loss: +loss.toFixed(3),
      score: mark(loss),
      fresh: Math.round((fresh.length / (wrote.length || 1)) * 100),
      sample: (fresh.length ? fresh : wrote).slice(0, 8),
    });
  } catch (e) {
    postMessage({ error: String(e.message || e) });
  }
};
