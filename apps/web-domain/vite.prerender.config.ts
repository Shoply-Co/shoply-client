import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const fromProjectRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": fromProjectRoot("./src")
    }
  },
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        entryFileNames: "entry-server.js"
      }
    }
  }
});
