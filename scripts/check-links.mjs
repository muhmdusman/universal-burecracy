// Link integrity for the static export and the data.
//
//   node scripts/check-links.mjs              internal: every href/src in apps/web/out/**/*.html resolves to a file
//   node scripts/check-links.mjs --external   + every portal / opportunity / workflow URL in data/ answers over HTTP
//
// Internal failures exit 1 (deterministic, used in CI). External results are classified so that bot protection
// (401/403/429/202) is reported as "blocked", not as a broken link; only 404/410/5xx and DNS failures fail.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "apps", "web", "out");
const DATA = join(ROOT, "data");
const external = process.argv.includes("--external");

function walk(dir, pred, acc = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, pred, acc);
    else if (pred(p)) acc.push(p);
  }
  return acc;
}

// ------------------------------------------------------------ internal
if (!existsSync(OUT)) {
  console.error("apps/web/out not found: build first (pnpm --filter @clearpath/web build)");
  process.exit(1);
}
const html = walk(OUT, (p) => p.endsWith(".html"));
const ATTR = /\s(?:href|src)="([^"]+)"/g;
const missing = new Map();
let checked = 0;
for (const file of html) {
  const text = readFileSync(file, "utf8");
  for (const m of text.matchAll(ATTR)) {
    let url = m[1];
    if (!url.startsWith("/") || url.startsWith("//")) continue;
    url = decodeURI(url.split("#")[0].split("?")[0]);
    if (!url) continue;
    checked++;
    const target = join(OUT, url);
    const ok =
      (existsSync(target) && statSync(target).isFile()) ||
      existsSync(join(target, "index.html")) ||
      existsSync(`${target}.html`);
    if (!ok) {
      if (!missing.has(url)) missing.set(url, new Set());
      missing.get(url).add(relative(OUT, file));
    }
  }
}
console.log(`internal: ${checked} links in ${html.length} pages`);
for (const [url, pages] of missing) console.error(`  missing ${url}  (from ${[...pages].slice(0, 3).join(", ")})`);

// ------------------------------------------------------------ external
let externalFailures = 0;
if (external) {
  const urls = new Map(); // url -> where
  const visit = (node, where) => {
    if (Array.isArray(node)) node.forEach((x) => visit(x, where));
    else if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) {
        if ((k === "url" || k === "href") && typeof v === "string" && /^https?:\/\//.test(v)) {
          if (!urls.has(v)) urls.set(v, where);
        } else visit(v, where);
      }
    }
  };
  for (const f of walk(DATA, (p) => p.endsWith(".json") && !p.endsWith("sources.json") && !p.endsWith("freshness_manifest.json"))) {
    visit(JSON.parse(readFileSync(f, "utf8")), relative(DATA, f));
  }
  const UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 ClearPathLinkCheck/0.1";
  const results = [];
  const queue = [...urls.entries()];
  const worker = async () => {
    while (queue.length) {
      const [url, where] = queue.shift();
      let status = 0;
      let note = "";
      for (let attempt = 0; attempt < 3 && !status; attempt++) {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 25_000);
          const r = await fetch(url, { redirect: "follow", headers: { "user-agent": UA }, signal: ctrl.signal });
          clearTimeout(t);
          status = r.status;
        } catch (e) {
          note = e.name === "AbortError" ? "timeout" : e.cause?.code ?? e.message;
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        }
      }
      const verdict = status >= 200 && status < 400 ? "ok" : [202, 401, 403, 429, 503].includes(status) ? "blocked" : status === 0 ? "unreachable" : "broken";
      results.push({ url, where, status, verdict, note });
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  results.sort((a, b) => a.verdict.localeCompare(b.verdict) || a.url.localeCompare(b.url));
  for (const r of results) console.log(`  ${r.verdict.padEnd(11)} ${String(r.status).padStart(3)} ${r.url}  [${r.where}]${r.note ? ` ${r.note}` : ""}`);
  externalFailures = results.filter((r) => r.verdict === "broken").length;
  const counts = results.reduce((m, r) => ((m[r.verdict] = (m[r.verdict] ?? 0) + 1), m), {});
  console.log(`external: ${results.length} URLs ${JSON.stringify(counts)}`);
}

if (missing.size || externalFailures) process.exit(1);
console.log("links OK");
