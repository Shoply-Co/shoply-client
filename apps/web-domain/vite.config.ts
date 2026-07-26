import { cloudflare } from "@cloudflare/vite-plugin";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

import { sites } from "./hosting/sites-vite-plugin";

const isCodexSeatbeltSandbox = process.env.CODEX_SANDBOX === "seatbelt";
const fromProjectRoot = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const localBindingConfig = {
  main: "./worker/index.ts",
  compatibility_date: "2026-05-15",
  assets: {
    binding: "ASSETS",
    html_handling: "drop-trailing-slash" as const,
    not_found_handling: "404-page" as const
  }
};

export default defineConfig(() => {
  process.env.WRANGLER_WRITE_LOGS ??= "false";
  process.env.WRANGLER_LOG_PATH ??= ".wrangler/logs";
  process.env.MINIFLARE_REGISTRY_PATH ??= ".wrangler/registry";

  return {
    appType: "mpa" as const,
    resolve: {
      alias: {
        "@": fromProjectRoot("./src")
      }
    },
    server: isCodexSeatbeltSandbox
      ? {
          host: "127.0.0.1",
          port: 3000,
          strictPort: true,
          watch: { useFsEvents: false, usePolling: true }
        }
      : {
          host: "127.0.0.1",
          port: 3000,
          strictPort: true
        },
    preview: {
      host: "127.0.0.1",
      port: 3000,
      strictPort: true
    },
    environments: {
      client: {
        build: {
          rolldownOptions: {
            input: [
              fromProjectRoot("./index.html"),
              fromProjectRoot("./ko.html"),
              fromProjectRoot("./en.html"),
              fromProjectRoot("./ja.html"),
              fromProjectRoot("./404.html")
            ]
          }
        }
      }
    },
    plugins: [
      react(),
      sites(),
      cloudflare({
        viteEnvironment: { name: "server" },
        config: localBindingConfig
      })
    ]
  };
});
