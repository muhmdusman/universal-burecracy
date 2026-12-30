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
    // generated runtime assets copied/built into public/
    "public/duckdb/**",
    "public/pdfjs/**",
    "public/_pagefind/**",
    "public/sw.js",
    // vendored Watermelon UI registry sources (installed via shadcn CLI, kept verbatim for provenance);
    // the adapted, linted copies used by the app live elsewhere in src/components/
    "src/components/watermelon/**",
  ]),
]);

export default eslintConfig;
