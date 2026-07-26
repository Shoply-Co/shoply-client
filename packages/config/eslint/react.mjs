import { defineConfig } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";

import baseConfig from "./base.mjs";

export default defineConfig([
  ...baseConfig,
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    plugins: {
      "react-hooks": reactHooks
    },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error"
    }
  }
]);
