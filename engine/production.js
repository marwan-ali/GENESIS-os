export function problem(n) {
  const a = 11 + n,
    b = 3 + (n % 17),
    c = 2 + (n % 9);
  return [
    [a + " * " + b + " + " + c, a * b + c],
    ["Positive root x of x² = " + a * a, a],
    ["Find x: x+y=" + (a + b) + ", x-y=" + (a - b), a],
    ["Round " + a + " / " + b + " to 2 decimals", Number((a / b).toFixed(2))],
    ["Coefficient of x in " + a + "x + " + b + "(x+1)", a + b],
    ["Choose 2 from " + a, (a * (a - 1)) / 2],
  ][n % 6];
}
export const syllables = (line) =>
  (line.toLowerCase().match(/[a-z]+/g) || []).reduce(
    (sum, w) =>
      sum +
      Math.max(
        1,
        (w.replace(/([^aeiouy])e$/, "$1").match(/[aeiouy]+/g) || []).length,
      ),
    0,
  );
export function poem(text, pattern) {
  const lines = text.trim().split("\n"),
    counts = lines.map(syllables);
  if (!/^[a-z\s.,'!?;-]+$/i.test(text) || counts.join() != pattern)
    throw Error(
      "English syllables estimated " + counts.join() + " expected " + pattern,
    );
  return text.toLowerCase().replace(/[^a-z]/g, "");
}
