// The published build on a phone-sized screen, end to end.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { site } from "./serve.js";
mkdirSync("artifacts", { recursive: true });
const s = await site();
try {
  for (const [width, height] of [
    [360, 800],
    [1440, 844],
  ]) {
    const phone = width < 760,
      context = await s.browser.newContext({
        viewport: { width, height },
        hasTouch: phone,
        acceptDownloads: true,
      }),
      p = await context.newPage(),
      problems = [];
    p.on("pageerror", (e) => problems.push(e.message));
    p.on("console", (m) => m.type() === "error" && problems.push(m.text()));
    p.on("dialog", (d) => d.accept());
    p.setDefaultTimeout(9000);
    let model = 0;
    await context.route("https://openrouter.ai/**", (r) => {
      const u = r.request().url(),
        json = (x) => r.fulfill({ json: x });
      if (u.endsWith("/models"))
        return json({
          data: [
            {
              id: "deepseek/deepseek-v4-flash",
              context_length: 1e5,
              pricing: { prompt: "0.00000009", completion: "0.00000018" },
              supported_parameters: ["temperature"],
            },
          ],
        });
      if (u.endsWith("/key")) return json({ data: { limit_remaining: 1 } });
      model++;
      return json({
        usage: { cost: 0.0003, prompt_tokens: 1, completion_tokens: 1 },
        choices: [{ message: { content: '{"op":"note","text":"hello"}' } }],
      });
    });
    const open = async (i) => {
      if (phone) await p.locator(".tabs .more").click();
      await p.locator(`nav [data-app="${i}"]`).click();
      await p.waitForSelector("article");
    };
    const click = (text) => p.getByText(text, { exact: true }).first().click();
    const hour = async () => (await p.locator(".simtime").innerText()).trim();
    await p.goto(s.url);
    await p.waitForSelector(".room");
    assert.equal(await p.locator(".room").count(), 6);

    await p.locator(".controls select").selectOption("8");
    await click("تشغيل");
    await p.waitForTimeout(5000);
    // Going to the background stops the world, coming back does not restart it.
    await p.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        value: true,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await p.waitForSelector('.run:has-text("تشغيل")');
    const stopped = await hour();
    assert.notEqual(stopped, "00:00");
    await p.waitForTimeout(700);
    assert.equal(await hour(), stopped);
    await p.reload();
    await p.waitForSelector(".room");
    assert.equal(await hour(), stopped);
    await p.screenshot({ path: `artifacts/home-${width}.png` });

    // A room shows who works in it and its tools. Agents write their own page.
    await p.locator('[data-room="math"]').click();
    await p.waitForSelector(".roompage .toolset");
    await p.screenshot({ path: `artifacts/room-${width}.png` });
    await p.keyboard.press("Escape");
    await open(4);
    await p.locator("article .files .tr").first().click();
    await p.waitForSelector("article .doc");
    await p.screenshot({ path: `artifacts/file-${width}.png` });
    await p.keyboard.press("Escape");
    await p.keyboard.press("Escape");
    await open(1);
    await p.getByText("أمين المكتبة").first().click();
    await p.waitForSelector(".profile .bio");
    assert.match(await p.locator(".profile").innerText(), /أنا نبراس/);
    await p.screenshot({ path: `artifacts/profile-${width}.png` });
    await p.keyboard.press("Escape");
    await p.keyboard.press("Escape");
    // Nothing may stick out sideways on a phone.
    assert.ok(
      await p.evaluate(() =>
        [document.documentElement, document.querySelector("main")].every(
          (e) => e.scrollWidth <= e.clientWidth,
        ),
      ),
    );

    for (let i = 1; i <= 9; i++) {
      await open(i);
      if (i === 2) await p.waitForSelector(".graph canvas");
      if (i === 5 && phone) {
        await click("اختبر Python على هذا الجهاز");
        await p.waitForFunction(
          () => document.querySelectorAll("article .card").length === 4,
          null,
          { timeout: 60000 },
        );
        assert.ok(
          !(await p.locator("article .grid").innerText()).includes("Error"),
        );
      }
      if ([1, 4, 7, 8, 9].includes(i))
        await p.screenshot({ path: `artifacts/view${i}-${width}.png` });
      for (const x of await p.locator("article summary").all()) await x.click();
      await p.keyboard.press("Escape");
    }

    await open(8);
    const [file] = await Promise.all([
      p.waitForEvent("download"),
      click("تصدير الحضارة"),
    ]);
    const path = await file.path();
    await p.keyboard.press("Escape");
    await click("عالم جديد");
    await click("إنشاء العالم");
    await p.waitForFunction(
      () => document.querySelector(".simtime").innerText.trim() === "00:00",
    );
    await open(8);
    await p.locator("article input[type=file]").setInputFiles(path);
    await p.waitForFunction(
      (h) => document.querySelector(".simtime").innerText.trim() === h,
      stopped,
    );

    // A second tab must wait instead of writing the same world.
    const twin = await context.newPage();
    await twin.goto(s.url);
    await twin.getByText("مفتوح بتبويب ثانٍ").waitFor();
    await twin.close();

    await p.keyboard.press("Escape");
    await click("عالم جديد");
    await p.locator("article select").first().selectOption("live");
    await click("إنشاء مقارنة A/B");
    await p.locator("article input[type=password]").fill("sk-test-secret-1");
    await click("ربط");
    await click("تحقق وفعّل الإنفاق لهذا العالم");
    await p.waitForSelector('article button:has-text("مفعّل")');
    await p.keyboard.press("Escape");
    await p.locator(".controls button").nth(1).click();
    await p.waitForTimeout(500);
    assert.equal(model, 2);
    await click("مقارنة A/B");
    await p.locator(".content [data-trace]").first().click();
    await p.waitForSelector(".inspection");
    await p.keyboard.press("Escape");
    const stored = await p.evaluate(async () => {
      const db = await new Promise((ok) => {
        const r = indexedDB.open("genesis");
        r.onsuccess = () => ok(r.result);
      });
      const all = await Promise.all(
        [...db.objectStoreNames].map(
          (n) =>
            new Promise((ok) => {
              const r = db.transaction(n).objectStore(n).getAll();
              r.onsuccess = () => ok(r.result);
            }),
        ),
      );
      return JSON.stringify([all, { ...localStorage }]);
    });
    assert.ok(stored.length > 1000 && !stored.includes("sk-test-secret"));
    assert.deepEqual(problems, []);
    console.log(width, "PASS");
    await context.close();
  }
} finally {
  await s.close();
}
