import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { defineConfig } from "vite";
const pack = Object.fromEntries(
  readdirSync("public/office").map((f) => {
    const b = readFileSync("public/office/" + f);
    return [
      f,
      [b.length, createHash("sha1").update(b).digest("hex").slice(0, 8)],
    ];
  }),
);
export default defineConfig({
  root: "app",
  base: "./",
  define: {
    PACK: JSON.stringify(pack),
    // Shown on the first page, so anyone can tell which version they have.
    BUILT: JSON.stringify(
      new Date().toLocaleString("en-GB", {
        timeZone: "Asia/Baghdad",
        day: "numeric",
        month: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }),
    ),
  },
  publicDir: "../public",
  server: { fs: { allow: [".."] } },
  build: { outDir: "../docs", emptyOutDir: true, chunkSizeWarningLimit: 1200 },
});
