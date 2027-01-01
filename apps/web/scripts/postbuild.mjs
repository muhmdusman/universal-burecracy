// Runs after `next build` (static export in out/): builds the Pagefind WASM full-text index over the HTML.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "out");
if (!existsSync(out)) {
  console.error("[postbuild] out/ not found; did next build run with output: export?");
  process.exit(1);
}
const r = spawnSync("pnpm", ["exec", "pagefind", "--site", out, "--output-subdir", "_pagefind"], { stdio: "inherit" });
if (r.status !== 0) {
  console.error("[postbuild] pagefind failed");
  process.exit(r.status ?? 1);
}
console.log("[postbuild] pagefind index ready at out/_pagefind/");

// stamp the service worker with the corpus version + build time so clients pick up new deploys
const swPath = join(out, "sw.js");
if (existsSync(swPath)) {
  const corpus = JSON.parse(readFileSync(join(out, "data", "corpus.json"), "utf8"));
  const version = `${corpus.version}-${Date.now().toString(36)}`;
  writeFileSync(swPath, readFileSync(swPath, "utf8").replace("__CLEARPATH_VERSION__", version));
  console.log(`[postbuild] sw.js stamped ${version}`);
}
