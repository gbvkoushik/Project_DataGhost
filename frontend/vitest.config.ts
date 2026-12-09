import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const srcPath = decodeURIComponent(
  new URL("./src", import.meta.url).pathname
).replace(/^\/([A-Za-z]:)/, "$1");

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": srcPath,
    },
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
    css: true,
  },
});
