// How far the models are from this phone: there and back, with nothing in it.
// Any answer counts, so no key is sent and nothing is spent.
const WHERE = "https://openrouter.ai/api/v1/key";
const all = [];
let lost = 0;
async function once() {
  const t = performance.now();
  try {
    await fetch(WHERE, {
      mode: "no-cors",
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(8000),
    });
    return performance.now() - t;
  } catch {
    return null;
  }
}
export const grade = (ms) =>
  ms === null ? "dead" : ms < 300 ? "good" : ms < 800 ? "fair" : "poor";
export const pings = () => {
  if (!all.length && !lost) return [];
  const s = [...all].sort((a, b) => a - b),
    f = (n) => Math.round(n).toLocaleString("en");
  return [
    `البنگ: ${s.length ? `الوسط ${f(s[s.length >> 1])} م.ث، الأفضل ${f(s[0])}، الأسوأ ${f(s.at(-1))}، ` : ""}ضاع ${lost} من ${all.length + lost}`,
  ];
};
// Shows each measure, every few seconds, while somebody is looking.
export async function watch(show) {
  await once(); // the first also opens the line, which is not distance
  for (;;) {
    if (!document.hidden) {
      const ms = await once();
      if (!document.hidden) {
        if (ms === null) lost++;
        else all.push(ms);
        if (all.length > 2000) all.shift();
        show(ms);
      }
    }
    await new Promise((ok) => setTimeout(ok, 6000));
  }
}
