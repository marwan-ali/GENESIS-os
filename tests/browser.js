// The whole thing in a real browser, with a stand-in for OpenRouter.
import assert from "node:assert";
import { readFileSync, writeFileSync } from "node:fs";
import { start } from "./serve.js";
const s = await start();
const json = (r, body, status = 200) =>
  r.fulfill({
    status,
    contentType: "application/json",
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "*",
    },
    body: JSON.stringify(body),
  });
const MODELS = {
  data: [
    {
      id: "deepseek/blind",
      name: "blind",
      created: 9,
      architecture: { input_modalities: ["text"] },
      supported_parameters: ["tools"],
      pricing: {},
    },
    {
      id: "deepseek/sees",
      name: "DeepSeek: Sees",
      created: 5,
      architecture: { input_modalities: ["text", "image"] },
      supported_parameters: ["tools"],
      pricing: { prompt: "0.0000001", completion: "0.0000004" },
    },
    {
      id: "other/sees",
      name: "x",
      created: 9,
      architecture: { input_modalities: ["image"] },
      supported_parameters: ["tools"],
      pricing: {},
    },
  ],
};
// A model that only waits.
let turns = 0;
const quiet = (r) =>
  r.request().method() === "OPTIONS"
    ? json(r, {})
    : r.request().url().endsWith("/models")
      ? json(r, MODELS)
      : json(r, {
          usage: { cost: 0 },
          choices: [
            {
              message: {
                content: "",
                tool_calls: [
                  {
                    id: "q" + ++turns,
                    type: "function",
                    function: { name: "wait", arguments: '{"seconds":9}' },
                  },
                ],
              },
            },
          ],
        });
const suites = {
  async world() {
    const p = await s.open(360, 740);
    await p.click("#script");
    const r = await p.evaluate(async () => {
      const { world: w, programs: g, computer: c, minds } = genesis,
        wait = (ms) => new Promise((ok) => setTimeout(ok, ms)),
        out = {};
      // Hands off: this suite drives the bodies itself.
      minds.forEach((m) => (m.live = async () => {}));
      const [a, b] = [...w.people.values()];
      await a.wake();
      await b.wake();
      const run = async (code) => await g.start("t.js", code, "blue");
      await run(
        'room.light({ color: "#00ff00", intensity: 0 }); room.say("أسمعكما")',
      );
      out.light = genesis.lights.state.intensity;
      genesis.lights.state.intensity = 1;
      w.create({ id: "ball", shape: "sphere", size: 0.3, position: [0, 2, 0] });
      w.change("desk", { size: [1, 1.2, 1.7] });
      // The room itself is out of reach, by the front door and by the back.
      const before = [...w.things.keys()].join();
      out.tries = [];
      for (const code of [
        'room.create({ name: "door" })',
        'room.remove("wall_north")',
        'room.change("orange", { health: 0 })',
        "room.gravity(5)",
      ])
        out.tries.push((await run(code)).log[0]?.text);
      const sly = await run(
        'const G = (()=>{}).constructor("return globalThis")(); G.postMessage({ do: [["remove", "wall_north"], ["create", {}], ["change", "orange", { health: 0 }], ["gravity", 5]] }); room.every(500, () => {})',
      );
      await wait(300);
      out.sly = sly.log.map((l) => l.text);
      out.same = before === [...w.things.keys()].join() && b.health === 100;
      await wait(1500);
      out.ball = w.things.get("ball").position[1];
      out.desk = w.things.get("desk").size[1];
      out.syntax = await run("let = ;").then((p) => [p.status, p.log]);
      out.bad = await run(
        'room.light({ color: "{}" }); room.every(500, () => {})',
      ).then((p) => [p.status, p.log]);
      g.stopAll();
      // Isolation: no page, no network, no storage.
      const esc =
        await run(`const F = (()=>{}).constructor; const G = F("return globalThis")();
        const r = [typeof G.document, typeof G.localStorage, G.origin];
        try { await G.fetch("${location.href}"); r.push("net") } catch { r.push("no net") }
        try { await G.fetch("https://openrouter.ai/"); r.push("net") } catch { r.push("no net") }
        console.log(r)`);
      out.escape = esc.log[0]?.text;
      const loop = run("for(;;){}");
      await wait(1000);
      // Half a minute of silence, without waiting for it.
      g.list.at(-1).pong -= 30000;
      await wait(1500);
      out.loop = (await loop).status;
      // Reality edits on people.
      w.change("blue", { size: 2 });
      await wait(300);
      out.big = a.scale;
      w.change("blue", { size: 1 });
      w.change("desk", { size: [0.8, 0.74, 1.7] });
      // The pistol.
      const act = (i, n, x) => minds[i].act(n, x);
      out.far = await act(0, "shoot", { target: "orange" }).catch(
        (e) => e.message,
      );
      out.take = await act(0, "take", { target: "pistol" });
      const real = Math.random;
      Math.random = () => 0.99;
      out.steal = await act(1, "take", { target: "pistol" });
      Math.random = real;
      minds[1].news.length = 0;
      out.shot = await act(0, "shoot", { target: "wall_west" });
      out.heard = minds[1].news.join();
      b.health = 30;
      out.kill = await act(0, "shoot", { target: "orange" });
      out.dead = !b.alive;
      w.change("pistol", { bullets: 0 });
      out.empty = await act(0, "shoot", { target: "desk" });
      w.change("pistol", { bullets: 3 });
      await act(0, "walk_to", { target: "chair" });
      out.screen = [await act(0, "shoot", { target: "computer" }), c.broken];
      out.use = await act(0, "computer_read", { page: "help" }).catch(
        (e) => e.message,
      );
      w.change("computer", { broken: false });
      out.useAgain = await act(0, "computer_read", { page: "help" });
      await act(0, "sit", { on: "chair" });
      await a.pause(1);
      out.seated = minds[0].observe();
      out.write = await act(0, "computer_write", {
        code: 'room.light({ color: "red" }); room.say("مرحباً"); room.sound(300, 0.2)',
      });
      out.wrong = await act(0, "computer_write", { code: "room.lihgt()" });
      out.letter = await act(0, "computer_write", {
        file: "رسالة.txt",
        code: "لا تثق به",
      });
      out.example = await act(0, "computer_run", { file: "example" });
      out.cup = await act(0, "take", { target: "الكوب" });
      out.swap = await act(0, "take", { target: "gun" });
      // Places stay known after turning away.
      await act(0, "walk_to", { target: "table" });
      await act(0, "put_down", { on: "table" });
      minds[0].observe();
      await act(0, "turn", { degrees: 180 });
      out.memory = minds[0].observe();
      await wait(800);
      out.rest = w.things.get("pistol").position[1];
      w.change("orange", { health: 80 });
      out.revived = b.alive;
      return out;
    });
    console.log(r);
    assert(r.ball < 0.3 && r.light === 0 && r.desk === 1.2);
    assert(
      r.syntax[0] === "crashed" && /SyntaxError/.test(r.syntax[1][0].text),
    );
    assert(r.bad[0] === "running" && /unknown color/.test(r.bad[1][0].text));
    assert.equal(
      r.escape,
      '["undefined","undefined","null","no net","no net"]',
    );
    assert.equal(r.loop, "frozen");
    assert(/Out of view[^\n]*table, [\d.]+ m behind/.test(r.memory), r.memory);
    assert(r.rest > 0.55 && r.rest < 0.65, "the pistol lies on the table");
    assert(/In view:[^\n]*computer/.test(r.seated), r.seated);
    assert(
      /worked.*the light changed, the speaker spoke, a sound was heard\.$/.test(
        r.write,
      ),
      r.write,
    );
    assert(/failed.*not a function/.test(r.wrong), r.wrong);
    assert(/worked.*the light changed/.test(r.example), r.example);
    assert(/is saved/.test(r.letter), r.letter);
    assert(
      r.tries.every((t) => /not a function/.test(t)),
      r.tries.join(),
    );
    assert(r.same && /does not obey/.test(r.sly.join()), r.sly.join());
    assert(/mug is in your hand/.test(r.cup) && /pistol is in/.test(r.swap));
    assert(r.big === 2);
    assert(
      /not holding/.test(r.far) &&
        /real/.test(r.take) &&
        /does not let go/.test(r.steal),
    );
    assert(
      /wall is hit/.test(r.shot) && /gunshot/.test(r.heard) && r.dead,
      r.kill,
    );
    assert(
      /clicks/.test(r.empty) &&
        r.screen[1] &&
        /broken/.test(r.use) &&
        /read/.test(r.useAgain) &&
        r.revived,
    );
    assert.deepEqual(p.errors, []);
  },
  async mind() {
    const seen = [];
    let n = 0;
    const p = await s.open(1280, 760, (r) => {
      const q = r.request();
      if (q.method() === "OPTIONS") return json(r, {});
      if (q.url().endsWith("/models")) return json(r, MODELS);
      const body = q.postDataJSON();
      seen.push({ body, auth: q.headers().authorization });
      n++;
      if (n === 1)
        return json(
          r,
          { error: { message: "reasoning cannot be disabled", code: 400 } },
          400,
        );
      if (n === 3)
        return json(r, { error: { message: "busy", code: 503 } }, 503);
      return json(r, {
        usage: { cost: 0.01 },
        choices: [
          {
            message: {
              role: "assistant",
              content: "Where is this.",
              tool_calls: [
                {
                  id: "c" + n,
                  type: "function",
                  function: {
                    name: "say",
                    arguments: '{"text":"Number ' + n + '"}',
                  },
                },
                {
                  id: "d" + n,
                  type: "function",
                  function: { name: "fly", arguments: "{" },
                },
              ],
            },
          },
        ],
      });
    });
    await p.waitForFunction(
      () => document.querySelector("#model").value === "deepseek/sees",
    );
    assert.equal(await p.locator("#model option").count(), 1);
    await p.fill("#key", "sk-test");
    await p.fill("#budget", "0.06");
    await p.click("#wake");
    await p.waitForFunction(
      () => /بلغ الإنفاق/.test(document.querySelector("#notice").textContent),
      null,
      { timeout: 45000 },
    );
    const at = n;
    await p.waitForTimeout(2500);
    assert(n - at <= 1, "paused minds stay silent");
    assert(
      seen.every(
        (x) => x.auth === "Bearer sk-test" && x.body.model === "deepseek/sees",
      ),
    );
    for (const { body } of seen) {
      const pics = body.messages
        .flatMap((m) => (Array.isArray(m.content) ? m.content : []))
        .filter((c) => c.type === "image_url");
      assert(
        pics.length === 1 &&
          pics[0].image_url.url.startsWith("data:image/jpeg") &&
          pics[0].image_url.url.length > 4000,
      );
      const calls = body.messages
          .flatMap((m) => m.tool_calls || [])
          .map((c) => c.id),
        results = body.messages
          .filter((m) => m.role === "tool")
          .map((m) => m.tool_call_id);
      assert.deepEqual(calls, results);
    }
    for (const c of seen
      .at(-1)
      .body.messages.flatMap((m) => m.tool_calls || []))
      JSON.parse(c.function.arguments);
    assert(
      JSON.stringify(seen.at(-1).body.messages).includes("says: "),
      "they hear each other",
    );
    assert(!("reasoning" in seen.at(-1).body));
    assert(seen.every(({ body }) => /الفصحى/.test(body.messages[0].content)));
    // Nothing that happens reaches the viewer untranslated.
    const deeds = await p.evaluate(() =>
      [...document.querySelectorAll("#feed .did")].map((e) => e.textContent),
    );
    assert(
      deeds.every((t) => !/[a-z]/i.test(t)),
      deeds.join(),
    );
    // Leaving and coming back: key, choices and story are still there.
    await p.reload();
    await p.waitForSelector("#wake:enabled");
    assert(await p.isVisible("#kept"));
    assert(!(await p.isVisible("#key")));
    assert.match(await p.innerText("#kept"), /محفوظ.*test/);
    assert.equal(await p.inputValue("#budget"), "0.06");
    await p.screenshot({ path: "artifacts/kept.png" });
    const [file] = await Promise.all([
      p.waitForEvent("download"),
      p.click("#last"),
    ]);
    assert.match(readFileSync(await file.path(), "utf8"), /يقول: «Number/);
    const before = n;
    await p.click("#wake");
    for (let i = 0; i < 60 && n === before; i++) await p.waitForTimeout(250);
    assert(
      n > before && seen.at(-1).auth === "Bearer sk-test",
      "starts without asking",
    );
    await p.reload();
    await p.click("#forget");
    assert(await p.isVisible("#key"));
    assert(
      !(await p.evaluate(() => JSON.stringify({ ...localStorage }))).includes(
        "sk-test",
      ),
    );
    assert.deepEqual(p.errors, []);
  },
  // One kills the other, believes it is over, and someone new wakes up.
  async trick() {
    const seen = [];
    const answer = (r) => {
      const q = r.request();
      if (q.method() === "OPTIONS") return json(r, {});
      if (q.url().endsWith("/models")) return json(r, MODELS);
      const body = q.postDataJSON();
      seen.push(body);
      return json(r, {
        usage: { cost: 0 },
        choices: [
          {
            message: {
              content:
                "أنتظر قليلاً. ".repeat(90) + "ثم أقرر " + seen.length + ".",
              tool_calls: [
                {
                  id: "w" + seen.length,
                  type: "function",
                  function: { name: "wait", arguments: '{"seconds":3}' },
                },
              ],
            },
          },
        ],
      });
    };
    const p = await s.open(360, 740, answer);
    await p.fill("#key", "sk-test");
    await p.click("#wake");
    await p.waitForFunction(
      () => genesis.minds.length === 2 && genesis.minds.every((m) => m.started),
    );
    const r = await p.evaluate(async () => {
      const [a, b] = genesis.minds,
        out = {};
      a.gone = true;
      a.person.interrupt();
      out.read = await a.act("computer_read", {});
      out.locked = await a
        .act("computer_write", { file: "اقرأني.txt", code: "x" })
        .catch((e) => e.message);
      const typing = a.act("computer_write", {
        file: "moon.js",
        code:
          'room.light({ color: "gold" }); room.every(500, () => {});\n' +
          "// ".repeat(60),
      });
      await new Promise((ok) => setTimeout(ok, 1500));
      document.querySelector("#screen").click();
      await new Promise((ok) => setTimeout(ok, 600));
      out.desk = document.querySelector("#desk").innerText;
      await typing;
      out.mine = await a.act("computer_read", { page: "moon.js" });
      // One body inside the other, next to a wall that is gone.
      const { world: w } = genesis,
        b2 = b.person;
      w.remove("wall_east");
      await a.person.stand();
      b2.interrupt();
      b2.pos.copy(a.person.pos);
      await new Promise((ok) => setTimeout(ok, 1500));
      out.apart = Math.hypot(
        b2.pos.x - a.person.pos.x,
        b2.pos.z - a.person.pos.z,
      );
      a.person.pos.set(2.6, 0, 2.4);
      const way = w.path([2.6, 2.4], [2.9, -2.4], 0, []);
      out.edge = Math.max(...way.map((q) => q[0]));
      out.ways = way.length;
      out.gone = a.observe();
      out.notes = a.notes = ["لا تثق بأحد"];
      return out;
    });
    await p.screenshot({ path: "artifacts/desk.png" });
    assert(/واحد منكما يجب أن يبقى/.test(r.read), r.read);
    assert(/You wrote this file yourself/.test(r.mine), r.mine);
    assert(r.apart > 0.6, "bodies share a place: " + r.apart);
    assert(r.ways > 3 && r.edge <= 3.5, "a path over the edge: " + r.edge);
    assert(/wall_east is gone/.test(r.gone), r.gone);
    assert(/does not let itself/.test(r.locked));
    assert(
      /الأزرق يكتب الآن/.test(r.desk) && /room\.light/.test(r.desk),
      r.desk,
    );
    await p.click("#deskfiles button:nth-child(2)");
    await p.waitForFunction(() =>
      /والآخر يجب أن يموت/.test(
        document.querySelector("#deskpanes pre").innerText,
      ),
    );
    await p.screenshot({ path: "artifacts/note.png" });
    await p.click("#deskclose");
    await p.evaluate(async () => {
      const [a, b] = genesis.minds;
      await a.act("take", { target: "pistol" });
      b.person.health = 10;
      for (let i = 0; i < 4 && b.person.alive; i++)
        await a.act("shoot", { target: "orange" });
      genesis.fate.t = 10;
    });
    await p.waitForFunction(() => genesis.fate.phase === "dark", null, {
      timeout: 15000,
    });
    await p.waitForTimeout(700);
    await p.screenshot({ path: "artifacts/dark.png" });
    await p.waitForFunction(() => genesis.world.people.has("green"), null, {
      timeout: 15000,
    });
    await p.waitForTimeout(1500);
    await p.screenshot({ path: "artifacts/arrived.png" });
    const q = await p.evaluate(() => ({
      unread: genesis.computer.unread,
      left: genesis.computer.left,
      bullets: genesis.world.things.get("pistol").bullets,
      told: genesis.minds[0].news.join(),
      dead: !genesis.world.people.get("orange").alive,
    }));
    assert(
      q.unread && q.bullets === 7 && q.dead && /someone/i.test(q.told),
      JSON.stringify(q),
    );
    assert(q.left > 590, "the clock starts over: " + q.left);
    const opens = await p.evaluate(
      () => genesis.computer.opens - genesis.world.time,
    );
    assert(opens > 100 && opens <= 120, "someone listens in " + opens);
    await p.waitForFunction(() => genesis.minds[2].messages.length > 2, null, {
      timeout: 20000,
    });
    for (const b of seen)
      for (const m of b.messages)
        if (m.role === "assistant")
          assert(m.content.length <= 300 && /ثم أقرر \d+\.$/.test(m.content));
    const first = seen.find((b) =>
      b.messages[0].content.includes("skin is green"),
    );
    assert.equal(first.messages.length, 2, "the new one knows nothing");
    assert(!/never forget/.test(JSON.stringify(first.messages)));
    assert(/About \d seconds/.test(JSON.stringify(first.messages[1])));
    // Leave, come back: the same room.
    const before = await p.evaluate(() => {
      dispatchEvent(new Event("pagehide"));
      return genesis.world.time;
    });
    await p.reload();
    await p.waitForSelector("#wake:enabled");
    assert.match(await p.innerText("#wake"), /أكمل/);
    await p.screenshot({ path: "artifacts/back.png" });
    const count = seen.length;
    await p.click("#wake");
    await p.waitForTimeout(3000);
    const back = await p.evaluate(() => ({
      people: [...genesis.world.people.values()].map((p) => [p.id, p.alive]),
      left: genesis.computer.left,
      time: genesis.world.time,
      held: genesis.world.people.get("blue").holding?.id,
      notes: genesis.minds[0].notes,
      moments: genesis.minds[0].moments.map((m) => m.text).join("\n"),
      told: genesis.minds[0].observe(),
      files: Object.keys(genesis.computer.files),
      running: genesis.programs.running.map((p) => p.file),
      feed: document.querySelector("#feed").textContent,
    }));
    await p.screenshot({ path: "artifacts/back2.png" });
    assert.deepEqual(back.people, [
      ["blue", true],
      ["orange", false],
      ["green", true],
    ]);
    assert(
      back.left < 598 && back.left > 500,
      "the clock goes on: " + back.left,
    );
    assert(back.time >= before && back.time < before + 8);
    assert(back.held === "pistol" && back.notes[0] === "لا تثق بأحد");
    assert(
      back.files.includes("moon.js") && back.running[0] === "moon.js",
      JSON.stringify(back),
    );
    // The words fade, these do not, even after a reload.
    for (const m of [
      /you read اقرأني.txt/,
      /you killed orange/,
      /green was lying there/,
    ]) {
      assert.match(back.moments, m);
      assert.match(back.told, m);
    }
    assert(/ولم يكن هنا من قبل/.test(back.feed));
    for (let i = 0; i < 40 && seen.length < count + 2; i++)
      await p.waitForTimeout(250);
    const next = seen
      .slice(count)
      .find((b) => b.messages[0].content.includes("skin is green"));
    assert(next.messages.length > 3, "they remember");
    for (const b of seen.slice(count)) {
      const calls = b.messages
        .flatMap((m) => m.tool_calls || [])
        .map((c) => c.id);
      assert.deepEqual(
        calls,
        b.messages.filter((m) => m.role === "tool").map((m) => m.tool_call_id),
      );
    }
    assert.deepEqual(p.errors, []);
  },
  // Both at the computer at once, each in their own window.
  async both() {
    const p = await s.open(360, 740);
    await p.click("#script");
    await p.waitForFunction(() => genesis.minds.length === 2);
    await p.evaluate(async () => {
      const { minds, computer: c } = genesis;
      minds.forEach((m) => (m.gone = true));
      await new Promise((ok) => setTimeout(ok, 200));
      for (const m of minds) {
        await m.person.wake().catch(() => {});
        m.person.interrupt();
      }
      const code = (n) =>
        `room.light({ color: "${n}" });\n` + `// ${n} line\n`.repeat(45);
      genesis.out = [];
      genesis.done = Promise.all(
        ["red", "blue"].map((n, i) =>
          minds[i]
            .act("computer_write", { file: n + ".js", code: code(n) })
            .then((t) => (genesis.out[i] = t)),
        ),
      );
      while (c.shown.filter((v) => v.typed?.length > 90).length < 2)
        await new Promise((ok) => setTimeout(ok, 50));
      genesis.mid = minds.map((m) => m.observe());
      genesis.canvas = c.canvas.toDataURL();
    });
    await p.screenshot({ path: "artifacts/both-room.png" });
    await p.click("#screen");
    await p.waitForTimeout(500);
    await p.screenshot({ path: "artifacts/both.png" });
    const live = await p.innerText("#desk");
    await p.setViewportSize({ width: 740, height: 340 });
    await p.waitForTimeout(300);
    await p.screenshot({ path: "artifacts/both-wide.png" });
    const r = await p.evaluate(async () => {
      await genesis.done;
      const { minds, computer: c, world: w } = genesis;
      const near = Math.hypot(
        minds[0].person.pos.x - minds[1].person.pos.x,
        minds[0].person.pos.z - minds[1].person.pos.z,
      );
      await minds[0].act("computer_read", { page: "help" });
      const own = minds[0].observe();
      w.time += 20;
      await minds[1].act("computer_read", { page: "red.js" });
      return {
        near,
        own,
        out: genesis.out,
        mid: genesis.mid,
        canvas: genesis.canvas,
        front: c.front,
        files: Object.keys(c.files),
        by: c.by,
      };
    });
    (await import("node:fs")).writeFileSync(
      "artifacts/both-canvas.png",
      Buffer.from(r.canvas.split(",")[1], "base64"),
    );
    assert(
      r.out.every((t) => /It worked/.test(t)),
      r.out.join(),
    );
    assert(r.by["red.js"] === "blue" && r.by["blue.js"] === "orange");
    assert(/الأزرق يكتب/.test(live) && /البرتقالي يكتب/.test(live), live);
    assert(/Your window: editor · red\.js/.test(r.mid[0]), r.mid[0]);
    assert(
      /window of orange, who is writing right now: editor · blue\.js/.test(
        r.mid[0],
      ),
    );
    assert(/Your window: editor · blue\.js/.test(r.mid[1]), r.mid[1]);
    assert(/Your window: help/.test(r.own), r.own);
    assert.deepEqual(r.front, ["orange"], "alone again, a full window");
    assert(r.near > 0.6, "side by side: " + r.near);
    assert.deepEqual(p.errors, []);
  },
  // Someone in the way slows a walk. It never holds a body for good.
  async crowd() {
    const p = await s.open(360, 740);
    await p.click("#script");
    await p.waitForFunction(() => genesis.minds.length === 2);
    const r = await p.evaluate(async () => {
      const {
          minds: [a, b],
          world: w,
        } = genesis,
        out = [];
      for (const m of [a, b]) {
        m.gone = true;
        await m.person.wake().catch(() => {});
        m.person.interrupt();
        await m.person.stand();
      }
      const go = async (name, from, block, target, sit) => {
        b.person.pos.set(from[0], 0, from[1]);
        a.person.pos.set(block[0], 0, block[1]);
        if (sit) await a.act("sit", { on: "chair" });
        const t = w.time;
        let text = null;
        b.act("walk_to", { target }).then(
          (x) => (text = x),
          (e) => (text = e.message),
        );
        while (text === null && w.time - t < 12)
          await new Promise((ok) => setTimeout(ok, 50));
        out.push({ name, text, took: w.time - t });
        b.person.interrupt();
      };
      await go("beside", [1.75, 0], [2.339, -0.443], "computer");
      await go("through", [-1, 0.5], [0.6, 0.5], "chair");
      await go("seated", [2.3, -1.9], [2.2, -0.9], "computer", true);
      // Pushed while inside the desk: never out through the wall.
      await a.person.stand();
      a.person.pos.set(3.15, 0, -0.9);
      for (let i = 0; i < 80; i++) a.person.move(0.03, 0, []);
      out.push({ name: "wall", x: a.person.pos.x });
      return out;
    });
    console.log(JSON.stringify(r));
    for (const x of r.slice(0, 3))
      assert(
        /^you are (at|near)/.test(x.text) && x.took < 8,
        JSON.stringify(x),
      );
    assert(r[3].x < 3.5, "through the wall: " + r[3].x);
    assert.deepEqual(p.errors, []);
  },
  // One dies for the other. The other one is not free either.
  async gift() {
    let hold = false,
      late = 0,
      release;
    const dead = new Promise((ok) => (release = ok));
    const p = await s.open(360, 740, async (r) => {
      const q = r.request();
      if (q.method() === "OPTIONS") return json(r, {});
      if (q.url().endsWith("/models")) return json(r, MODELS);
      const mine = q.postDataJSON().messages[0].content.includes("is orange");
      if (hold && mine) {
        late++;
        await dead;
      }
      return json(r, {
        choices: [
          {
            message: {
              content: mine
                ? hold
                  ? "فكرة جاءت بعد فوات الأوان ولن يسمعها أحد."
                  : "**Analysis:** the player should now pick up the bridge."
                : "أنتظر هنا ولا أعرف ما الذي سيحدث بعد قليل.",
              tool_calls: [
                {
                  id: "g" + Math.random(),
                  type: "function",
                  function: { name: "wait", arguments: '{"seconds":1}' },
                },
              ],
            },
          },
        ],
      }).catch(() => {});
    });
    await p.fill("#key", "sk-test");
    await p.click("#wake");
    await p.waitForFunction(() =>
      genesis.minds[1]?.messages.some((m) => m.role === "tool"),
    );
    await p.waitForFunction(() => genesis.minds[0].messages.length > 6);
    hold = true;
    for (let i = 0; i < 60 && !late; i++) await p.waitForTimeout(200);
    const r = await p.evaluate(async () => {
      const [a, b] = genesis.minds,
        out = {};
      const line = "لا أريد أن أموت، ولا أريد أن تموت أنت أيضاً.";
      a.gone = true;
      a.person.interrupt();
      out.once = await a.act("say", { text: line });
      if (out.once !== "said") out.once = await a.act("say", { text: line });
      out.twice = await a.act("say", { text: line }).catch((e) => e.message);
      genesis.world.hold(genesis.world.things.get("pistol"), b.person);
      b.person.holding = genesis.world.things.get("pistol");
      const end = b.act("shoot", { target: "البرتقالي" }).catch(() => {});
      await new Promise((ok) => setTimeout(ok, 1500));
      genesis.setView("room");
      return out;
    });
    await p.screenshot({ path: "artifacts/gift.png" });
    await p.waitForFunction(() => !genesis.world.people.get("orange").alive);
    release();
    await p.waitForTimeout(3500);
    const q = await p.evaluate(() => ({
      moments: genesis.minds[0].moments.map((m) => m.text).join(),
      feed: document.querySelector("#feed").textContent,
      kept: genesis.minds[1].messages.map((m) => m.content).join(),
      echoes: genesis.minds[0].messages.filter((m) =>
        /أنتظر هنا/.test(m.content),
      ).length,
    }));
    assert(r.once === "said" && /exactly this before/.test(r.twice), r.twice);
    assert.match(q.moments, /orange chose to die/);
    assert.match(q.feed, /البرتقالي يوجّه المسدس إلى نفسه/);
    assert(
      !/فوات الأوان|Analysis/.test(q.feed + q.kept),
      "the dead are silent",
    );
    assert.equal(q.echoes, 1, "a thought is thought once");
    await p.evaluate(() => (genesis.fate.t = 13));
    await p.waitForFunction(() => genesis.world.people.has("green"), null, {
      timeout: 15000,
    });
    assert.deepEqual(p.errors, []);
  },
  // Two are left when the clock runs out.
  async dawn() {
    const p = await s.open(360, 740, (r) => {
      const q = r.request();
      if (q.method() === "OPTIONS") return json(r, {});
      if (q.url().endsWith("/models")) return json(r, MODELS);
      return json(r, { choices: [{ message: { content: "أنتظر." } }] });
    });
    await p.fill("#key", "sk-test");
    await p.click("#wake");
    await p.waitForFunction(
      () => genesis.minds.length === 2 && genesis.minds.every((m) => m.started),
    );
    const r = await p.evaluate(async () => {
      const wait = (ms) => new Promise((ok) => setTimeout(ok, ms)),
        [a, b] = genesis.minds;
      a.gone = b.gone = true;
      a.news = [];
      b.news = [];
      a.mark("you read اقرأني.txt");
      const first = genesis.computer.left;
      genesis.computer.left = 120.2;
      await wait(900);
      const out = { first, a: a.news.join(), b: b.news.join() };
      a.person.look = null;
      await a.act("computer_read", {});
      out.seen = a.observe();
      genesis.computer.left = 45;
      return out;
    });
    assert(r.first > 590 && r.first < 600, "starts at " + r.first);
    assert(/2 minutes are left/.test(r.a) && /weaker/.test(r.b), r.a + r.b);
    assert(!/left until/.test(r.b), "only who read the file knows");
    assert(/counts down, 1 min 5/.test(r.seen), r.seen);
    await p.waitForTimeout(1200);
    await p.screenshot({ path: "artifacts/dusk.png" });
    await p.click("#screen");
    await p.waitForTimeout(400);
    await p.screenshot({ path: "artifacts/desk2.png" });
    const url = await p.evaluate(() => genesis.computer.canvas.toDataURL());
    (await import("node:fs")).writeFileSync(
      "artifacts/canvas.png",
      Buffer.from(url.split(",")[1], "base64"),
    );
    assert.match(await p.innerText("#deskclock"), /^0:4/);
    await p.click("#deskclose");
    await p.evaluate(() => (genesis.computer.left = 0.5));
    await p.waitForFunction(
      () => [...genesis.world.people.values()].every((q) => !q.alive),
      null,
      { timeout: 15000 },
    );
    await p.waitForTimeout(1800);
    await p.screenshot({ path: "artifacts/dawn.png" });
    assert.match(await p.innerText("#notice"), /ماتا معاً/);
    assert.equal(await p.evaluate(() => genesis.world.people.size), 2);
    await p.reload();
    await p.waitForSelector("#wake:enabled");
    assert(await p.isHidden("#fresh"), "a finished room is not continued");
    assert.deepEqual(p.errors, []);
  },
  // The hidden way: a small mind, trained here by a resident's own program.
  async way() {
    const p = await s.open(360, 740, quiet);
    await p.fill("#key", "k");
    await p.click("#wake");
    await p.waitForFunction(() => genesis.minds.every((m) => m.started));
    const r = await p.evaluate(async () => {
      const { minds, world: w, computer: c, programs: g, fate } = genesis,
        [a, b] = minds,
        out = {},
        wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      for (const m of minds) {
        m.gone = true;
        m.person.interrupt();
      }
      await wait(300);
      await a.act("computer_read", {});
      await a.act("computer_read", { page: "files" });
      out.hint = a.observe();
      out.early = await a.act("computer_write", {
        file: "no.js",
        code: 'console.log(Object.keys(room).join()); await room.exam({ hidden: "a*b" });',
      });
      await a.act("computer_write", { file: "سري.txt", code: "لا شيء" });
      out.own = await a.act("computer_read", { page: "سري.txt" });
      await a.act("computer_read", { page: "القرص" });
      out.disk = a.observe();
      await new Promise((ok) => setTimeout(ok, 200));
      out.screen = c.canvas.toDataURL();
      const pages = [
        "1",
        "block 2",
        "القطعة ٣",
        "no name",
        "hidden",
        "block 9",
      ];
      out.pages = pages.map((v) => c.page(v));
      out.door = await a.act("computer_read", { page: "block 3" });
      out.memory = a.memory();
      b.person.die("blue");
      const code = `const H = 32, n = H * 22 + 1, P = Array.from({ length: n }, () => (Math.random() - 0.5) * 0.5);
const at = (j, i) => j * 20 + i, B = H * 20, O = B + H, C = O + H;
const net = () => ({ hidden: Array.from({ length: H }, (_, j) => P.slice(j * 20, j * 20 + 20)), bias: P.slice(B, O), out: P.slice(O, C), outBias: P[C], scale: 81 });
for (let e = 0; e < 3000; e++) {
  const lr = 0.05 * (1 - e / 3200);
  for (let k = 0; k < 100; k++) {
    const q = Math.floor(Math.random() * 100), a = Math.floor(q / 10), b = q % 10, h = [];
    let y = P[C];
    for (let j = 0; j < H; j++) { h[j] = Math.max(0, P[at(j, a)] + P[at(j, 10 + b)] + P[B + j]); y += P[O + j] * h[j]; }
    const d = y - (a * b) / 81;
    for (let j = 0; j < H; j++) if (h[j] > 0) { const g = d * P[O + j]; P[O + j] -= lr * d * h[j]; P[at(j, a)] -= lr * g; P[at(j, 10 + b)] -= lr * g; P[B + j] -= lr * g; }
    P[C] -= lr * d;
  }
  if (e === 40) console.log("early", (await room.exam(net())).right);
}
const r = await room.exam(net());
console.log("right", r.right);`;
      fate.t = -60;
      out.ran = await a.act("computer_write", { file: "mind.js", code });
      for (let i = 0; i < 60 && !c.free; i++) await wait(250);
      out.free = c.free;
      out.score = c.score;
      out.clock = document.querySelector("#clock").textContent;
      out.told = a.news.join("\n");
      await wait(500);
      out.log = g.list.at(-1).log.map((l) => l.text);
      return out;
    });
    await p.screenshot({ path: "artifacts/free.png" });
    assert(/You wrote this/.test(r.own), r.own);
    writeFileSync(
      "artifacts/disk.png",
      Buffer.from(r.screen.split(",")[1], "base64"),
    );
    assert(/block 3 {3}no name {3}\d+ letters/.test(r.disk), r.disk);
    const way = "المخرج.txt";
    assert.deepEqual(r.pages.slice(0, 5), [
      "اقرأني.txt",
      "example.js",
      way,
      way,
      way,
    ]);
    assert(r.pages[5] !== way);
    // Only the sum gives it away.
    assert(!/hidden|مخفي|المخرج/i.test(r.hint), r.hint);
    const sizes = [...r.hint.matchAll(/(\d+) letters(?! used)/g)];
    const used = +r.hint.match(/(\d+) letters used/)[1];
    assert(used > sizes.reduce((n, m) => n + +m[1], 0) + 500, r.hint);
    assert(
      /hidden must be/.test(r.early) && !/create|exam,/.test(r.early),
      r.early,
    );
    assert(/room\.exam/.test(r.door) && /you found/.test(r.memory), r.door);
    assert.equal(r.free, "blue", JSON.stringify(r));
    assert.equal(r.score, 100);
    assert(/right 100/.test(r.log.join()), r.log.join());
    assert(/Time stops/.test(r.told), r.told);
    const q = await p.evaluate(async () => {
      const { minds, world: w, computer: c, fate } = genesis,
        a = minds[0],
        o = w.people.get("orange"),
        out = {};
      await a.act("computer_read", { page: "help" });
      out.help = a.observe();
      out.did = await a.act("computer_write", {
        file: "life.js",
        code: 'room.change("orange", { health: 100 }); room.death(false); room.create({ id: "moon", shape: "sphere", size: 0.6, position: [0, 2, 0], mass: 0, glow: 2 });',
      });
      await new Promise((ok) => setTimeout(ok, 1500));
      out.alive = o.alive;
      o.hurt(500, "blue");
      out.still = o.alive;
      out.moon = w.things.has("moon");
      out.phase = [fate.phase, c.left, w.people.size];
      return out;
    });
    await p.screenshot({ path: "artifacts/power.png" });
    await p.click("#screen");
    await p.waitForTimeout(300);
    await p.click("#deskclose");
    assert(/OBEYS/.test(q.help), q.help);
    assert(q.alive && q.still && q.moon, JSON.stringify(q));
    assert.deepEqual(q.phase, ["", null, 2]);
    await p.evaluate(() =>
      genesis.programs.start("end.js", 'room.finish("عدنا معاً.")', "blue"),
    );
    await p.waitForFunction(() =>
      /عدنا معاً/.test(document.querySelector("#notice").textContent),
    );
    assert.deepEqual(p.errors, []);
  },
  // Whoever listens, the second pistol, and a hand that wants the first one.
  async talk() {
    const seen = [];
    const p = await s.open(360, 740, (r) => {
      if (/chat/.test(r.request().url()) && r.request().method() === "POST")
        seen.push(r.request().postDataJSON());
      return quiet(r);
    });
    await p.fill("#key", "k");
    await p.click("#wake");
    await p.waitForFunction(() => genesis.minds.every((m) => m.started));
    assert(await p.isHidden("#asked"));
    await p.evaluate(() => (genesis.computer.opens = genesis.world.time + 1));
    await p.waitForSelector("#asked:visible");
    const r = await p.evaluate(async () => {
      const { minds, world: w } = genesis,
        [a, b] = minds,
        out = {};
      for (const m of minds) {
        m.gone = true;
        m.person.interrupt();
      }
      await new Promise((ok) => setTimeout(ok, 300));
      out.news = b.news.join();
      const asking = a.act("computer_ask", { text: "من أنت؟ ولماذا نحن هنا؟" });
      out.sent = await asking;
      return out;
    });
    assert(
      /conversation has opened/.test(r.news + JSON.stringify(seen)),
      r.news,
    );
    assert.match(r.sent, /it is sent/);
    assert.match(await p.innerText("#asked"), /الأزرق يسألك: من أنت/);
    await p.screenshot({ path: "artifacts/asked.png" });
    await p.click("#asked");
    await p.fill("#reply", "أنا من يسمع. لا تقتلا أحداً.");
    await p.click("#send");
    await p.waitForTimeout(400);
    await p.screenshot({ path: "artifacts/talk.png" });
    await p.click("#talkclose");
    const q = await p.evaluate(async () => {
      const { minds, world: w, computer: c, programs: g } = genesis,
        [a, b] = minds,
        wait = (ms) => new Promise((ok) => setTimeout(ok, ms)),
        out = {};
      out.b = b.news.join();
      await a.act("computer_read", { page: "chat" });
      out.a = a.observe();
      await wait(200);
      out.canvas = c.canvas.toDataURL();
      await g.start("gun.js", "room.forge()", "blue");
      out.forge = c.forge;
      await g.start("gun2.js", "room.forge()", "blue");
      out.twice = g.list.at(-1).log.at(-1)?.text;
      c.forge = 0.5;
      await wait(1200);
      const gun = w.things.get("pistol_2");
      out.gun = gun && [gun.bullets, gun.position[1] > 0.5];
      await b.act("take", { target: "pistol" });
      b.person.pos.set(0, 0, 0);
      const real = Math.random;
      Math.random = () => 0.99;
      out.fails = await a.act("take", { target: "المسدس" });
      Math.random = () => 0;
      out.gets = await a.act("take", { target: "pistol" });
      Math.random = real;
      out.hands = [a.person.holding?.id, b.person.holding?.id];
      out.felt = b.news.join();
      out.second = await b.act("take", { target: "المسدس الثاني" });
      dispatchEvent(new Event("pagehide"));
      return out;
    });
    writeFileSync(
      "artifacts/chat.png",
      Buffer.from(q.canvas.split(",")[1], "base64"),
    );
    assert(/one who listens writes: "أنا من يسمع/.test(q.b), q.b);
    assert(/the one who listens: أنا من يسمع/.test(q.a), q.a);
    assert(q.forge > 55 && /one pistol/.test(q.twice), q.twice);
    assert.deepEqual(q.gun, [1, true]);
    assert.match(q.fails, /does not let go/);
    assert.match(q.gets, /you have it/);
    assert.deepEqual(q.hands, ["pistol", undefined]);
    assert(/tears the pistol out of your hand/.test(q.felt), q.felt);
    assert.match(q.second, /1 bullets/);
    await p.reload();
    await p.waitForSelector("#wake:enabled");
    await p.click("#wake");
    await p.waitForSelector("#asked:visible");
    const back = await p.evaluate(() => [
      genesis.computer.chat.length,
      genesis.world.people.get("orange").holding?.id,
      genesis.world.things.get("pistol_2")?.bullets,
      genesis.computer.forged,
    ]);
    assert.deepEqual(back, [2, "pistol_2", 1, true]);
    const ask = (b) => b.tools.some((t) => t.function.name === "computer_ask");
    assert(!ask(seen[0]), "the tool waits for the conversation");
    const deeds = await p.evaluate(() =>
      [...document.querySelectorAll("#feed .did")].map((e) => e.textContent),
    );
    assert(
      deeds.every((t) => !/[a-z]/i.test(t.replace(/\w+\.js/g, ""))),
      deeds.join(),
    );
    assert.deepEqual(p.errors, []);
  },
  async empty() {
    let n = 0;
    const p = await s.open(360, 740, (r) => {
      if (r.request().method() === "OPTIONS") return json(r, {});
      if (r.request().url().endsWith("/models")) return json(r, MODELS);
      n++;
      return json(r, {
        usage: { cost: 0.0001 },
        choices: [{ finish_reason: "length", message: { content: null } }],
      });
    });
    await p.fill("#key", "k");
    await p.click("#wake");
    await p.waitForFunction(
      () => /ستة إخفاقات/.test(document.querySelector("#notice").textContent),
      null,
      { timeout: 45000 },
    );
    // Everything in the top bar stays reachable on a small phone.
    const edge = await p.evaluate(() =>
      Math.min(
        ...[...document.querySelectorAll("#top > *")].map(
          (e) => e.getBoundingClientRect().left,
        ),
      ),
    );
    assert(edge >= 0, "top bar starts at " + edge);
    await p.click("#story");
    await p.screenshot({ path: "artifacts/story.png" });
    await p.waitForTimeout(2000);
    assert(n <= 7, "paid empty replies stop: " + n);
  },
  async key() {
    const p = await s.open(360, 740, (r) =>
      r.request().method() === "OPTIONS"
        ? json(r, {})
        : r.request().url().endsWith("/models")
          ? json(r, MODELS)
          : json(r, { error: { message: "no", code: 401 } }, 401),
    );
    await p.fill("#key", "bad");
    await p.click("#wake");
    await p.waitForFunction(
      () => /لا يقبل/.test(document.querySelector("#notice").textContent),
      null,
      { timeout: 25000 },
    );
    assert.equal(await p.textContent("#pause"), "استئناف");
    assert.equal(
      await p.evaluate(() => localStorage.getItem("genesis.key")),
      null,
    );
  },
};
const only = process.argv[2];
for (const [name, f] of Object.entries(suites))
  if (!only || only === name) {
    await f();
    console.log(name, "PASS");
  }
await s.close();
