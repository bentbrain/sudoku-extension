import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    emptyOutDir: true,
    rolldownOptions: {
      input: {
        popup: resolve(import.meta.dirname, "popup.html"),
        content: resolve(import.meta.dirname, "src/content.ts"),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === "content" ? "assets/content.js" : "assets/[name].js",
      },
    },
  },
});
