// The internet drops in the middle of the day: the clock waits, nobody gives
// up, and all go on when it is back.
import { start } from "./serve.js";
import assert from "node:assert";
const s = await start(),
  p = await (
    await s.browser.newContext({ viewport: { width: 860, height: 390 } })
  ).newPage(),
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
let down = false,
  got = 0;
await p.route("https://openrouter.ai/**", async (r) => {
  if (r.request().method() === "GET") return r.fulfill({ json: { data: [] } });
  if (down) return r.abort("internetdisconnected");
  await new Promise((ok) => setTimeout(ok, 300));
  got++;
  await r
    .fulfill({
      json: {
        choices: [
          {
            message: {
              content: "المديرóstفي المطبخ " + got + "\ncurrently thinking...",
              tool_calls: [
                {
                  id: "c" + got,
                  type: "function",
                  function: { name: "wait", arguments: '{"seconds":2}' },
                },
              ],
            },
          },
        ],
        usage: { cost: 0.0001 },
      },
    })
    .catch(() => {});
});
await p.goto(s.url + "?test");
await p.fill("#key", "sk-or-test-1234");
await p.click("#activate");
await p.waitForSelector("#wake:enabled", { timeout: 30000 });
await p.click("#wake");
await p.waitForFunction(() => app.minds.every((m) => m.thought), null, {
  timeout: 25000,
});
const thought = await p.evaluate(() => app.minds[0].thought);
assert.match(thought, /^المدير في المطبخ \d+$/, thought);
down = true;
await p.waitForSelector('#notice:has-text("انقطع الإنترنت")', {
  timeout: 15000,
});
const day = () => p.evaluate(() => app.place.day);
const a = await day();
// Longer than the eight failures that used to end the day.
await p.waitForTimeout(20000);
await p.screenshot({ path: "artifacts/shots/line.png" });
assert.equal(await day(), a, "the clock waits");
const n = got;
down = false;
await p.waitForFunction((a) => app.place.day > a, a, { timeout: 8000 });
await p.waitForTimeout(4000);
assert(got >= n + 6, "all of them go on " + (got - n));
assert(
  !/انقطع/.test(
    (await p.isVisible("#notice")) ? await p.textContent("#notice") : "",
  ),
);
assert(!errors.length, errors.join("\n"));
console.log("ok line");
await s.close();
process.exit();
