import { defineConfig } from "vite";
export default defineConfig({
  root: "app",
  base: "./",
  publicDir: "../public",
  server: { fs: { allow: [".."] } },
  build: { outDir: "../docs", emptyOutDir: true, chunkSizeWarningLimit: 1200 },
});
