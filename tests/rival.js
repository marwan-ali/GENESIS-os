// Trains the rival's model for real and prints what it scores. node tests/rival.js DATA SECONDS EMBED H
import { readFileSync } from "node:fs";
import { Net, split } from "../app/src/net.js";
const [name = "names", s = 20, e = 24, h = 560, hh = 440] =
    process.argv.slice(2),
  { lines, hidden, vocab } = split(
    readFileSync(`public/data/${name}.txt`, "utf8"),
  ),
  net = new Net({
    vocab,
    context: 8,
    embed: +e,
    hidden: +hh ? [+h, +hh] : [+h],
  }),
  data = net.encode(lines),
  t0 = performance.now();
let n = 0,
  l = 0,
  next = 0;
while (performance.now() - t0 < s * 1000) {
  l = l * 0.98 + net.learn(data, 32, 0.0015) * 0.02;
  n++;
  if (performance.now() - t0 > next) {
    console.log(
      Math.round(next / 1000) + "s",
      "step",
      n,
      "train",
      (l / (1 - 0.98 ** n)).toFixed(3),
      "unseen",
      net.judge(hidden, 1500).toFixed(3),
    );
    next += (s * 1000) / 8;
  }
}
const loss = net.judge(hidden);
console.log(
  name,
  {
    params: net.params,
    letters: data.y.length,
    perSecond: Math.round((n * 32) / s),
    loss: +loss.toFixed(3),
    score: +(100 * Math.exp(-loss)).toFixed(1),
  },
  net.write(12, 0.8).join(" | "),
);
