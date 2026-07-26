import { defineConfig } from "eslint/config";
import { reactRefresh } from "eslint-plugin-react-refresh";
import globals from "globals";

import reactConfig from "./react.mjs";

export default defineConfig([
  ...reactConfig,
  {
    files: ["src/**/*.{js,jsx,ts,tsx}"],
    languageOptions: {
      globals: globals.browser
    }
  },
  {
    files: [
      "*.{js,mjs,ts}",
      "hosting/**/*.{js,mjs,ts}",
      "scripts/**/*.{js,mjs,ts}",
      "worker/**/*.{js,mjs,ts}"
    ],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node
      }
    }
  },
  {
    ...reactRefresh.configs.vite(),
    files: ["**/*.{jsx,tsx}"]
  }
]);
