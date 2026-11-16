import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // The back end is a separate CommonJS Node project (require(), no TypeScript): not linted by the
    // Next.js/TypeScript rules. Check it with its own tests (cd drnos-backend; npm run test:smoke).
    "drnos-backend/**",
  ]),
]);

export default eslintConfig;
