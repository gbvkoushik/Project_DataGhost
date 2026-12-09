import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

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
  server: {
    port: 5173,
    open: false,
  },
});
