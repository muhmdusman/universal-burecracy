// Copies browser runtime assets (DuckDB-Wasm, pdf.js worker) from node_modules into public/ before `next build`.
// They are gitignored and regenerated on every build. Set CLEARPATH_DUCKDB=cdn to skip self-hosting DuckDB
// (useful for static hosts with a per-file size limit below ~34 MB); the app then falls back to jsDelivr.
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const pub = join(here, "..", "public");
const require = createRequire(import.meta.url);

function pkgDir(name) {
  return dirname(require.resolve(`${name}/package.json`));
}

function copy(from, toDir, name) {
  mkdirSync(toDir, { recursive: true });
  copyFileSync(from, join(toDir, name));
  console.log(`[assets] ${name}`);
}

const pdfjs = pkgDir("pdfjs-dist");
copy(join(pdfjs, "build", "pdf.worker.min.mjs"), join(pub, "pdfjs"), "pdf.worker.min.mjs");

const duckDir = join(pub, "duckdb");
if (process.env.CLEARPATH_DUCKDB === "cdn") {
  if (existsSync(duckDir)) rmSync(duckDir, { recursive: true });
  console.log("[assets] DuckDB self-hosting skipped (CLEARPATH_DUCKDB=cdn)");
} else {
  // the package's "exports" map hides package.json, so resolve an exported file instead
  const duck = dirname(require.resolve("@duckdb/duckdb-wasm/dist/duckdb-base.wasm"));
  copy(join(duck, "duckdb-base.wasm"), duckDir, "duckdb-base.wasm");
  copy(join(duck, "duckdb-browser-base.worker.js"), duckDir, "duckdb-browser-base.worker.js");
}
