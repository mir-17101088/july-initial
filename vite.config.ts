/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig({
  plugins: [react()],
  // Explicit empty PostCSS config: stops Vite walking up to the repo root's
  // stale postcss.config.mjs (Remotion template leftovers, tailwind not installed here).
  css: { postcss: {} },
  server: { port: 5173, strictPort: true },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        // killtest is a dev-only benchmark page; excluded from production builds
      },
    },
  },
});
