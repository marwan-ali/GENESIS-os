import { defineConfig } from "vite";
export default defineConfig({
  root: "app",
  base: "./",
  define: {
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
