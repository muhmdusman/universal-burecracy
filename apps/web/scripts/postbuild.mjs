// Runs after `next build` (static export in out/): builds the Pagefind WASM full-text index over the HTML.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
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
