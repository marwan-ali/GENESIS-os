// A bad line: pieces that fail at first still arrive, and the next visit
// brings nothing twice. A dead line says so.
import { start } from "./serve.js";
import assert from "node:assert";
const s = await start(),
  cx = await s.browser.newContext({ viewport: { width: 800, height: 360 } }),
  p = await cx.newPage(),
  asked = {};
await cx.route("https://openrouter.ai/**", (r) => r.abort());
await cx.route("**/office/*.bin*", async (r) => {
  const n = r.request().url().split("/").at(-1);
  asked[n] = (asked[n] || 0) + 1;
  if (asked[n] === 1 && /office|clips_f/.test(n)) return r.abort();
  if (/^office/.test(n)) await new Promise((ok) => setTimeout(ok, 1500));
  r.continue();
});
await p.goto(s.url);
await p.waitForFunction(() =>
  /[1-9]\d?%/.test(document.querySelector("#wake").textContent),
);
await p.screenshot({ path: "artifacts/shots/l1.png" });
await p.waitForSelector("#wake:enabled", { timeout: 25000 });
assert.match(await p.textContent("#wake"), /ابدأ اليوم/);
assert.equal(Object.values(asked).filter((n) => n === 2).length, 2);
const before = JSON.stringify(asked);
await p.waitForTimeout(800);
await p.reload();
await p.waitForSelector("#wake:enabled", { timeout: 25000 });
assert.equal(JSON.stringify(asked), before, "nothing is brought twice");
console.log("ok load");
await s.close();
process.exit();
