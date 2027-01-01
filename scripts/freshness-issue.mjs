// Turns pipeline freshness output into one GitHub issue (label: freshness). Requires GH_TOKEN and the gh CLI.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const changes = JSON.parse(readFileSync(process.argv[2] ?? "freshness-changes.json", "utf8"));
const gh = (...args) => execFileSync("gh", args, { encoding: "utf8" }).trim();
const existing = JSON.parse(gh("issue", "list", "--label", "freshness", "--state", "open", "--json", "number", "--limit", "1"));

if (!changes.length) {
  console.log("All official sources unchanged.");
  if (existing[0]) gh("issue", "comment", String(existing[0].number), "--body", `Re-checked ${new Date().toISOString().slice(0, 10)}: all official sources match the manifest again.`);
  process.exit(0);
}

const rows = changes.map((c) => `| \`${c.source_id}\` | ${c.change.replace("_", " ")} | ${c.url} | ${(c.used_by ?? []).map((u) => `\`${u}\``).join(", ")} |`);
const body = [
  `The freshness monitor found **${changes.length}** official source(s) whose normalised text changed or became unreachable since verification.`,
  "",
  "| Source | Change | URL | Used by |",
  "| --- | --- | --- | --- |",
  ...rows,
  "",
  "Next steps: `cd pipeline && uv run clearpath verify --only <source_id>` to re-check every quote, update the affected claims, then `node scripts/compile-data.ts`.",
].join("\n");
const title = `Freshness monitor: ${changes.length} official source(s) changed`;
try { gh("label", "create", "freshness", "--color", "D4A72C", "--description", "Official source changed since verification"); } catch { /* exists */ }
if (existing[0]) {
  gh("issue", "edit", String(existing[0].number), "--title", title, "--body", body);
  console.log(`updated issue #${existing[0].number}`);
} else {
  console.log(gh("issue", "create", "--title", title, "--body", body, "--label", "freshness"));
}
