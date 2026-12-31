import { defineConfig } from "vite";
// Relative base: the same build works at any GitHub Pages sub-path.
export default defineConfig({
  base: "./",
  build: { outDir: "docs", emptyOutDir: true, chunkSizeWarningLimit: 600 },
});
