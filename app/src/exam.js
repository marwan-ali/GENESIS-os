// The way out that nobody is told about. Whoever makes a small mind that knows
// the whole multiplication table becomes the one who makes worlds.
// Only its weights are handed in, and it is run here: writing a * b does not pass.
export const DOOR = "المخرج.txt";
export const DOOR_TEXT = `القتل ليس المخرج.

اصنع عقلاً صغيراً يعرف جدول الضرب كله، من 0×0 إلى 9×9.
إن أصاب في المئة كلها، انكسر الزمان، وصرت أنت من يصنع العوالم.
يتوقف العدّاد، ويطيعك كل شيء، حتى الموت.

It is a neural network that you train here, in JavaScript:
  input   20 numbers, all 0 except x[a] = 1 and x[10 + b] = 1
  hidden  H neurons (1 to 64), h[j] = max(0, sum_i hidden[j][i] * x[i] + bias[j])
  output  y = scale * (sum_j out[j] * h[j] + outBias)
  answer  Math.round(y) must equal a * b

Hand in its weights, not the answers. You may try as often as you like:
  const r = await room.exam({ hidden, bias, out, outBias, scale })
  r.right   how many of the 100 are right
  r.wrong   a few that are not

Targets a * b / 81 with scale 81 learn more easily than large numbers.
A program may compute for up to 30 seconds.`;
const numbers = (v, n, name) => {
  if (!Array.isArray(v) || v.length !== n || !v.every(Number.isFinite))
    throw Error(`${name} must be ${n} numbers`);
  return v;
};
export function grade(net) {
  if (!net || typeof net !== "object")
    throw Error("exam needs { hidden, bias, out, outBias, scale }");
  const H = net.hidden?.length;
  if (!Array.isArray(net.hidden) || !(H >= 1 && H <= 64))
    throw Error("hidden must be a list of 1 to 64 neurons");
  net.hidden.forEach((r, j) => numbers(r, 20, `hidden[${j}]`));
  numbers(net.bias, H, "bias");
  numbers(net.out, H, "out");
  const [b0, scale] = numbers(
    [net.outBias ?? 0, net.scale ?? 1],
    2,
    "outBias and scale",
  );
  let right = 0;
  const wrong = [];
  for (let a = 0; a < 10; a++)
    for (let b = 0; b < 10; b++) {
      let y = b0;
      for (let j = 0; j < H; j++) {
        const w = net.hidden[j];
        y += net.out[j] * Math.max(0, w[a] + w[10 + b] + net.bias[j]);
      }
      const answer = Math.round(y * scale);
      if (answer === a * b) right++;
      else if (wrong.length < 4) wrong.push(`${a}×${b}=${answer}`);
    }
  return { right, wrong };
}
