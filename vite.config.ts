import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import path from "node:path";

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [svelte()],
  worker: { format: "es" },
  clearScreen: false,
  optimizeDeps: {
    include: ["@codemirror/lang-markdown", "@codemirror/legacy-modes/mode/xml", "@codemirror/legacy-modes/mode/css", "dompurify", "pdfjs-dist"],
  },
  resolve: {
    dedupe: ["@codemirror/state","@codemirror/view"],
    alias: {
      $lib: path.resolve("./src"),
    },
  },
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
});
