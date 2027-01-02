// A browser that holds an old page finds the new one by itself, once.
import { start } from "./serve.js";
import assert from "node:assert";
const s = await start(),
  p = await s.browser.newPage();
let pages = 0;
await p.route("https://openrouter.ai/**", (r) => r.abort());
await p.route(s.url, async (r) => {
  const q = r.request();
  if (q.isNavigationRequest()) pages++;
  const a = await r.fetch(),
    t = await a.text();
  // What a fetch sees is newer than the page that is running.
  await r.fulfill({
    response: a,
    body: q.isNavigationRequest()
      ? t
      : t.replace(/index-[\w-]+\.js/, "index-NEWER.js"),
  });
});
await p.goto(s.url);
await p.waitForTimeout(5000);
assert.equal(pages, 2, "reloads once, never in a circle");
assert(/\d/.test(await p.textContent("#built")));
console.log("ok update", await p.textContent("#built"));
await s.close();
process.exit();
