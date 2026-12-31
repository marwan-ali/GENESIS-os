// A 90-day world on a CPU slowed four times: how heavy is one hour?
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync } from "node:fs";
import { create, tick, action, busy } from "../engine/world.js";
import { heartbeat, eligible } from "../engine/research.js";
import { mock } from "../engine/mock.js";
import { encode } from "../engine/civ.js";
import { site } from "./serve.js";
const w = create();
while (w.t < 24 * 90) {
  tick(w);
  for (const a of w.agents)
    if (eligible(w, a) && !busy(w, a.id)) {
      a.wake = a.next = w.t + w.r.cooldown;
      heartbeat(w, a);
      try {
        action(w, a.id, mock(w, a));
      } catch (e) {
        a.feedback = e.message;
      }
    }
}
mkdirSync("artifacts", { recursive: true });
const file = await encode({
  format: "genesis-civilization",
  version: 1,
  state: w,
});
writeFileSync("artifacts/heavy.gz", Buffer.from(await file.arrayBuffer()));
const s = await site();
try {
  const p = await s.browser.newPage({ viewport: { width: 360, height: 800 } }),
    c = await p.context().newCDPSession(p);
  await c.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await p.goto(s.url);
  await p.waitForSelector(".room");
  await p.locator(".tabs .more").click();
  await p.locator('nav [data-app="8"]').click();
  let t = Date.now();
  await p
    .locator("article input[type=file]")
    .setInputFiles("artifacts/heavy.gz");
  await p.waitForFunction(
    () => document.querySelector(".heading").innerText.includes("91"),
    null,
    { timeout: 60000 },
  );
  console.log("events", w.events.length, "file KB", file.size >> 10);
  console.log("import ms", Date.now() - t);
  t = Date.now();
  await p.reload();
  await p.waitForSelector(".room");
  console.log("open ms", Date.now() - t);
  await p.evaluate(() => {
    window.long = [];
    new PerformanceObserver((l) =>
      l.getEntries().forEach((e) => long.push(Math.round(e.duration))),
    ).observe({ entryTypes: ["longtask"] });
  });
  await p.locator(".controls select").selectOption("8");
  await p.locator(".run").click();
  for (const view of [0, 1, 2, 4, 6, 7, 8]) {
    if (view) {
      await p.keyboard.press("Escape");
      await p.locator(".tabs .more").click();
      await p.locator(`nav [data-app="${view}"]`).click();
      await p.waitForTimeout(1500);
    }
    const before = await p.locator(".simtime").innerText();
    await p.evaluate(() => (long.length = 0));
    await p.waitForTimeout(3000);
    const long = await p.evaluate(() => window.long);
    const sum = long.reduce((a, b) => a + b, 0);
    console.log(
      `view ${view}: ${before} -> ${await p.locator(".simtime").innerText()}, blocked ${sum} of 3000 ms, longest ${Math.max(0, ...long)}`,
    );
    assert.notEqual(await p.locator(".simtime").innerText(), before);
  }
  await p.keyboard.press("Escape");
  await p.screenshot({ path: "artifacts/heavy.png" });
  await c.send("HeapProfiler.collectGarbage");
  const { usedSize } = await c.send("Runtime.getHeapUsage");
  console.log("heap MB", (usedSize / 1048576).toFixed(0));
  console.log("clock", await p.locator(".simtime").innerText());
  assert.ok(usedSize < 150e6);
} finally {
  await s.close();
}
