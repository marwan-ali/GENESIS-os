// Watches the written scene and takes pictures. node tests/scene.js WIDTH HEIGHT
import { start } from "./serve.js";
const [w, h] = process.argv.slice(2).map(Number),
  s = await start(),
  p = await s.open(w || 360, h || 740);
const shot = (n) => p.screenshot({ path: `artifacts/${n}-${w || 360}.png` });
await shot("start");
await p.click("#script");
for (let i = 1; i <= 8; i++) {
  await p.waitForTimeout(6500);
  await shot("s" + i);
}
await p.click("#story");
await p.waitForTimeout(400);
await shot("story");
await p.click("#story");
await p.click('[data-view="blue"]');
await p.waitForTimeout(900);
await shot("blue");
await p.click('[data-view="screen"]');
await p.waitForTimeout(900);
await shot("screen");
console.log(
  await p.evaluate(() =>
    [
      genesis.world.time,
      document.querySelector("#feed").textContent,
      genesis.minds
        .map((m) =>
          m.messages
            .filter((x) => x.role !== "assistant")
            .map((x) => x.content)
            .join("\n"),
        )
        .join("\n=====\n"),
    ].join("\n"),
  ),
);
await import("node:fs").then(async (f) =>
  f.writeFileSync(
    `artifacts/eye-${w || 360}.jpg`,
    Buffer.from(
      (await p.evaluate(() => genesis.minds[0].person.seen)).split(",")[1],
      "base64",
    ),
  ),
);
console.log("errors", p.errors);
await s.close();
