// Training in the page's own worker: fast, honest about the score, and a model
// that beats Kleed is accepted by the examiner.
import { start } from "./serve.js";
import assert from "node:assert";
const s = await start(),
  p = await (await s.browser.newContext()).newPage(),
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => /slow training/.test(m.text()) && errors.push(m.text()));
await p.route("https://openrouter.ai/**", (r) => r.abort());
await p.goto(s.url + "?test");
await p.waitForSelector("#wake:enabled", { timeout: 30000 });
const out = await p.evaluate(async () => {
  const N = app.network,
    go = async (name, code, s = 40) => {
      N.write(name, code, "salma");
      const r = await N.run(name, "salma", "desk_1");
      for (let k = 0; k < s * 5 && r.status === "running"; k++)
        await new Promise((ok) => setTimeout(ok, 200));
      return { status: r.status, log: r.log.map((l) => l.text), t: r.training };
    },
    a = await go(
      "a.js",
      `const data = await lab.data("names"); let n = 0;
      const net = lab.model({ data, context: 8, embed: 24, hidden: [640, 512] });
      await lab.train(net, data, { minutes: 1, rate: 0.001, batch: 64, decay: 0.1, stopWhenWorse: true, save: "a.net", each: () => n++ });
      console.log("each " + n, lab.score(net, data.check));
      const b = await lab.load("a.net"); console.log("same", lab.score(b, data.check) === lab.score(net, data.check));`,
    ),
    b = await go("b.js", `const fs = require("fs")`, 5),
    c = await go(
      "c.js",
      `const data = await lab.data("names"); const net = lab.model({ data, context: 4, embed: 8, hidden: [16] }); await lab.train(net, data, { minutes: 0.05, rate: 90 });`,
      10,
    );
  N.write(
    "d.js",
    `const data = await lab.data("names"); await lab.train(lab.model({ data }), data, { minutes: 5 })`,
    "salma",
  );
  const d = await N.run("d.js", "salma", "desk_1");
  N.stop("d.js");
  return {
    a,
    b,
    c,
    d: [d.status, d.trainers],
    e: await N.examine("a.net"),
    what: N.describe("a"),
  };
});
console.log(JSON.stringify(out, null, 1).slice(0, 2600));
assert(out.a.status === "finished" && out.a.t.steps > 150);
assert(
  out.a.log.some((l) => l === "same true") &&
    out.a.log.some((l) => /each [1-9]/.test(l)),
);
assert(out.b.status === "crashed" && /lab.data/.test(out.b.log[0]));
assert(out.c.status !== "running");
assert(out.d[0] === "stopped" && !out.d[1]);
assert(out.e.large && out.e.score > 7, "near or above Kleed");
assert(/SMALLER|larger/.test(out.what));
assert(!errors.length, errors.join("\n"));
console.log("ok train");
await s.close();
process.exit();
