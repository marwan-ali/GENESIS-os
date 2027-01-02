// The watcher's side: first page, powers, screens, log, saving, a fake model.
import { start } from "./serve.js";
import assert from "node:assert";
import { readFile } from "node:fs/promises";
const s = await start(),
  cx = await s.browser.newContext({
    viewport: { width: 860, height: 390 },
    hasTouch: true,
    acceptDownloads: true,
  }),
  p = await cx.newPage(),
  errors = (p.setDefaultTimeout(8000), []),
  sent = [];
let size = 0,
  dry = false;
const asked = [];
p.on("pageerror", (e) => errors.push(e.stack));
const tool = (name, a) => ({
  id: "c" + Math.random(),
  type: "function",
  function: { name, arguments: JSON.stringify(a) },
});
await cx.route("https://openrouter.ai/**", async (r) => {
  const q = r.request();
  if (q.url().endsWith("/key"))
    return r.fulfill({
      status: /test/.test(q.headers().authorization) ? 200 : 401,
      json: { data: {} },
    });
  if (q.method() === "GET")
    return r.fulfill({
      json: {
        data: [
          ["deepseek/deepseek-v4-flash", 1e-7, 2e-7],
          ["qwen/big:free", 0, 0],
          ["google/other:free", 0, 0],
          ["nobody/mute:free", 0, 0, []],
          ["mistral/tiny", 2e-8, 4e-8],
          ["qwen/mid", 9e-8, 2e-7],
        ].map(([id, a, b, t = ["tools"]], k) => ({
          id,
          name: "Firm: " + id.split("/")[1],
          created: k,
          context_length: 128000,
          supported_parameters: t,
          pricing: { prompt: String(a), completion: String(b) },
        })),
      },
    });
  const b = q.postDataJSON(),
    sys = b.messages[0].content,
    last = b.messages.at(-1).content;
  size = Math.max(size, q.postData().length);
  asked.push([/^You are (\w+( \w+)?) \(/.exec(sys)[1], b.model]);
  // The free ones run dry after a while.
  if (/free$/.test(b.model) && dry)
    return r.fulfill({
      status: 429,
      json: {
        error: {
          code: 429,
          message: "Rate limit exceeded: free-models-per-day",
        },
      },
    });
  sent.push({
    sys,
    last,
    key: q.headers().authorization,
    tools: b.tools.map((t) => t.function.name),
  });
  const voice = /A voice, inside your head/.test(last);
  await new Promise((ok) => setTimeout(ok, 500));
  await r.fulfill({
    json: {
      choices: [
        {
          message: {
            role: "assistant",
            content: "أنا أفكّر في اليوم " + sent.length,
            tool_calls: [
              voice
                ? tool("answer_voice", { text: "من أنت؟" })
                : sys.includes("Zayd") &&
                    !/plan.txt is on the drive/.test(JSON.stringify(b.messages))
                  ? tool("write_file", { name: "plan.txt", text: "خطتنا" })
                  : tool("wait", { seconds: 4 }),
            ],
          },
        },
      ],
      usage: { cost: 0.0004 },
    },
  });
});
const open = async () => {
  await p.goto(s.url + "?test");
  await p.waitForSelector("#script:enabled", { timeout: 25000 });
};
const shot = (n) => p.screenshot({ path: `artifacts/shots/${n}.png` });
await open();
await p.setViewportSize({ width: 800, height: 310 });
await shot("k1");
await p.click("#activate");
assert(await p.isVisible("#keysays.bad"), "an empty key is told so");
await p.fill("#key", "sk-or-wrong");
await p.click("#activate");
await p.waitForSelector('#keysays.bad:has-text("رفض")');
assert(await p.isVisible("#ask"));
await p.fill("#key", " sk-or-test-1234 ");
await p.click("#activate");
await p.waitForSelector('#keysays:has-text("يعمل")');
assert((await p.textContent("#tail")).includes("1234"));
const low = await p.locator("#wake").boundingBox();
assert(low.y + low.height <= 310, "the start button is within a low screen");
await shot("k2");
await p.setViewportSize({ width: 390, height: 700 });
await shot("k3");
await p.setViewportSize({ width: 860, height: 390 });

await p.click("#wake");
await p.waitForTimeout(6000);
assert(sent.length >= 6, "all six think");
assert(sent.every((x) => x.key === "Bearer sk-or-test-1234"));
assert(
  !sent.some((x) => /sk-or/.test(x.sys + x.last)),
  "the key stays out of minds",
);
assert(
  !sent.some((x) => x.tools.includes("answer_voice")),
  "nobody expects a voice",
);
const by = (who) =>
  [...new Set(asked.filter((a) => a[0] === who).map((a) => a[1]))].join();
for (const w of ["Zayd", "Salma", "Layla"])
  assert.equal(by(w), "deepseek/deepseek-v4-flash");
for (const w of ["Yusuf", "Karim"]) assert.equal(by(w), "qwen/big:free");
assert.equal(by("Abu Nabil"), "deepseek/deepseek-v4-flash");
dry = true;
// a messenger, and only he hears
await p.click('#people button:has-text("يوسف")');
await p.click('#card button:has-text("رسولي")');
await p.click('#card button:has-text("اختره")');
await p.fill("#words", "أنا معك");
await p.click("#whisper button:not([type])");
await p.waitForFunction(
  () => document.querySelectorAll("#voices li:not(.mine)").length,
  null,
  { timeout: 15000 },
);
const heard = sent.filter((x) => x.last.includes("أنا معك"));
assert(
  heard.length && heard.every((x) => x.sys.startsWith("You are Yusuf")),
  "only the messenger hears",
);
assert.equal(
  asked.findLast((a) => a[0] === "Yusuf")[1],
  "mistral/tiny",
  "when the free runs dry, the cheap takes over",
);
assert(
  asked.filter((a) => /free$/.test(a[1])).length < 6,
  "a dry well is not asked again",
);
await shot("u1");
await p.click("#whisperclose");
// powers over things
await p.click("#powers");
await p.click('#god button:has-text("أطفئ")');
await p.waitForTimeout(700);
await shot("u2");
await p.click('#god button:has-text("أعد الضوء")');
await p.evaluate(() => {
  const { place, look, select } = app;
  look("kitchen");
  select(place.things.get("cake"));
});
await p.waitForTimeout(1200);
await p.click('#card button:has-text("أخفه")');
await p.click("#powers");
assert(
  await p.isVisible('#god button:has-text("الكعكة")'),
  "hidden things can return",
);
await shot("u3");
await p.click('#god button:has-text("الكعكة")');
await p.evaluate(() => app.select(app.place.things.get("table")));
await p.click('#card button:has-text("حطّمه")');
await p.waitForTimeout(1500);
await shot("u4");
await p.evaluate(() => app.select(app.place.people.get("karim")));
await p.click('#card button:has-text("أمِته")');
await p.click('#card button:has-text("نعم")');
await p.waitForTimeout(3500);
await shot("u5");
// through their eyes
await p.evaluate(() => app.select(app.place.people.get("layla")));
await p.click('#card button:has-text("بعينيها")');
await p.waitForTimeout(1500);
await shot("u6");
// screens and log
await p.evaluate(() => (app.speed = 3));
await p.waitForFunction(() => app.network.files.has("plan.txt"), null, {
  timeout: 25000,
});
await p.evaluate(() => (app.speed = 1));
await p.click("#screens");
await p.click('#desktabs button:has-text("الملفات")');
await p.waitForTimeout(300);
await shot("u7");
await p.click("#desk [data-close]");
await p.click("#logopen");
await p.waitForTimeout(300);
await shot("u8");
const [d] = await Promise.all([
    p.waitForEvent("download"),
    p.click("#savehtml"),
  ]),
  html = await readFile(await d.path(), "utf8");
assert(
  d.suggestedFilename() === "lubb.html" &&
    html.includes("plan.txt") &&
    html.includes("مات"),
);
await p.click("#log [data-close]");
// tomorrow
await p.evaluate(() => app.saveNow());
const before = await p.evaluate(() => ({
  t: app.place.time,
  n: app.story.length,
}));
await open();
assert((await p.textContent("#wake")).includes("أكمل"));
assert(await p.isHidden("#ask"), "the key is remembered");
await shot("u9");
await p.click("#wake");
await p.waitForTimeout(2500);
const after = await p.evaluate(() => ({
  t: app.place.time,
  n: app.story.length,
  karim: app.place.people.get("karim").alive,
  table: app.place.things.get("table").broken,
  chosen: app.state.chosen,
  files: [...app.network.files.keys()],
  messages: app.minds.map((m) => m.messages.length),
}));
assert(
  after.t >= before.t &&
    after.n >= before.n &&
    !after.karim &&
    after.table &&
    after.chosen === "yusuf" &&
    after.files.includes("plan.txt"),
  JSON.stringify(after),
);
await shot("ua");
await p.evaluate(() => app.finish("fired"));
await p.waitForTimeout(300);
await shot("ub");
await p.setViewportSize({ width: 390, height: 800 });
await p.click("#end button:has-text('يكملون')");
await p.evaluate(() => app.look("above"));
await p.waitForTimeout(1500);
await shot("uc");
assert(!errors.length, errors.join("\n"));
console.log("ok", sent.length, "thoughts, the largest request", size);
await s.close();
process.exit();
