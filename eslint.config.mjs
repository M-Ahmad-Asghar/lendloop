import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import convexPlugin from "@convex-dev/eslint-plugin";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Convex rules: explicit table names, no api.* calls from inside convex/, etc. (rule 27)
  ...convexPlugin.configs.recommended,
  {
    // Type-aware linting for backend + tests (enables precise Convex rules and floating-promise checks).
    files: ["convex/**/*.ts", "tests/**/*.ts"],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: { "@typescript-eslint/no-floating-promises": "error" },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "convex/_generated/**", "coverage/**"]),
]);

export default eslintConfig;
