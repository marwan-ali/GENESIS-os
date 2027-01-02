// Serves docs/ and returns a browser page factory.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
};
export async function start() {
  const server = http.createServer(async (q, r) => {
    const path = normalize(new URL(q.url, "http://x").pathname);
    try {
      const body = await readFile(
        join("docs", path === "/" ? "index.html" : path),
      );
      r.writeHead(200, {
        "content-type":
          types[path === "/" ? ".html" : extname(path)] ||
          "application/octet-stream",
      });
      r.end(body);
    } catch {
      r.writeHead(404).end();
    }
  });
  await new Promise((ok) => server.listen(0, ok));
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/opt/pw-browsers/chromium",
    args: [
      "--no-sandbox",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
    ],
  });
  return {
    url: `http://localhost:${server.address().port}/`,
    browser,
    async open(width, height, routes, query = "") {
      const p = await browser.newPage({ viewport: { width, height } });
      p.errors = [];
      p.on("pageerror", (e) => p.errors.push(e.stack || String(e)));
      await p.route("https://openrouter.ai/**", routes || ((r) => r.abort()));
      await p.goto(this.url + query);
      await p.waitForSelector("#script:enabled", { timeout: 25000 });
      return p;
    },
    async close() {
      await browser.close();
      server.close();
    },
  };
}
