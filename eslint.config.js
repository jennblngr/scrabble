import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // Build output and data: never linted.
  { ignores: ["**/dist/", "**/dev-dist/", "**/build/", "packages/backend/data/"] },

  // Every package: the recommended rules only, no strict or type-checked preset for now.
  js.configs.recommended,
  tseslint.configs.recommended,

  // Backend, scripts and config files run on Node.
  {
    files: ["packages/backend/**", ".github/scripts/**", "*.js", "packages/*/*.config.ts"],
    languageOptions: { globals: globals.node },
  },

  // Frontend: browser globals and the two rules of hooks.
  {
    files: ["packages/frontend/src/**"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
  {
    files: ["packages/frontend/src/sw.ts"],
    languageOptions: { globals: globals.serviceworker },
  },

  // Last: turns off every rule that would conflict with Prettier.
  prettier,
);
