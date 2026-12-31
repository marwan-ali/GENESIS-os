// Serves docs/ the way GitHub Pages does: static, under a sub-path.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".json": "application/json",
};
export async function site() {
  const hits = [];
  const server = createServer(async (req, res) => {
    hits.push(req.url);
    let path = new URL(req.url, "http://x").pathname;
    if (!path.startsWith("/GENESIS-os/")) return res.writeHead(404).end();
    path = normalize(path.slice(11)).replace(/\/$/, "/index.html");
    try {
      const data = await readFile(join("docs", path));
      res.writeHead(200, {
        "Content-Type": types[extname(path)] || "application/octet-stream",
      });
      res.end(data);
    } catch {
      res.writeHead(404).end();
    }
  });
  server.on("upgrade", (req, socket) => {
    hits.push(req.url);
    socket.destroy();
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  return {
    browser,
    hits,
    url: "http://127.0.0.1:" + server.address().port + "/GENESIS-os/",
    async close() {
      await browser.close();
      server.close();
    },
  };
}
