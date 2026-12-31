import { defineConfig } from "vite";
// Relative base: the same build works at any GitHub Pages sub-path.
export default defineConfig({
  root: "app",
  base: "./",
  publicDir: "../public",
  server: { fs: { allow: [".."] } },
  build: { outDir: "../docs", emptyOutDir: true, chunkSizeWarningLimit: 600 },
});
