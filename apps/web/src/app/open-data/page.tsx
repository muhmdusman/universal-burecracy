import type { Metadata } from "next";
import { Bot, Braces, Database, FileJson, FileText, Network, ShieldCheck } from "lucide-react";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { getCorpus, getStats } from "@/lib/corpus-server";

export const metadata: Metadata = { title: "Open civic knowledge graph", description: "Static, keyless endpoints for ClearPath's verified civic graph: llms.txt, OpenAPI, DCAT catalog, JSON Schemas, Parquet and an MCP server." };

const ENDPOINTS = [
  { href: "/llms.txt", icon: Bot, title: "llms.txt", body: "Agent-oriented index with rules for citing evidence." },
  { href: "/openapi.json", icon: Braces, title: "openapi.json", body: "OpenAPI 3.1 description of every static GET endpoint." },
  { href: "/catalog.json", icon: Network, title: "catalog.json", body: "DCAT catalog of datasets, versions and licences." },
  { href: "/data/corpus.json", icon: FileJson, title: "corpus.json", body: "Everything: workflows, rules, contradictions, templates, sources, ledger." },
  { href: "/schemas/Corpus.schema.json", icon: FileText, title: "JSON Schemas", body: "Exported from the Zod schemas the build validates against." },
  { href: "/data/parquet/steps.parquet", icon: Database, title: "Parquet tables", body: "workflows, steps, costs, facts, sources, opportunities (zstd)." },
  { href: "/data/freshness_manifest.json", icon: ShieldCheck, title: "Freshness manifest", body: "Normalised-text SHA-256 of every official source." },
  { href: "/data/redflags.json", icon: FileJson, title: "Red-flag rules", body: "Deterministic clause rules with pushback wording." },
];

const MCP_LOCAL = `{
  "mcpServers": {
    "clearpath": {
      "command": "node",
      "args": ["packages/mcp-server/src/index.ts"]
    }
  }
}`;

const MCP_REMOTE = `{
  "mcpServers": {
    "clearpath": {
      "command": "node",
      "args": ["packages/mcp-server/src/index.ts"],
      "env": { "CLEARPATH_BASE_URL": "https://your-clearpath-site" }
    }
  }
}`;

export default function OpenDataPage() {
  const c = getCorpus();
  const s = getStats();
  return (
    <>
      <PageHeader eyebrow="Open civic knowledge graph" title="The static site is the API">
        No keys, no rate limits beyond your host&apos;s, no runtime model. Version <span className="pill-mono">{String(s.version)}</span>, generated {String(s.generated_at).slice(0, 10)}, MIT licensed.
      </PageHeader>
      <PageBody className="space-y-10">
        <section aria-labelledby="ep-h">
          <h2 id="ep-h" className="mb-3 text-[18px] font-semibold">Endpoints</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {ENDPOINTS.map(({ href, icon: Icon, title, body }) => (
              <li key={href}>
                <a href={href} className="card-elevated hover:border-primary/40 flex h-full flex-col p-4 transition-colors">
                  <Icon size={18} className="text-primary" />
                  <span className="mt-2 font-mono text-[13.5px] font-semibold">{title}</span>
                  <span className="text-muted-foreground mt-1 text-[12.5px] leading-relaxed">{body}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="mcp-h" className="grid gap-4 lg:grid-cols-2">
          <div>
            <h2 id="mcp-h" className="text-[18px] font-semibold">MCP server for AI agents</h2>
            <p className="text-muted-foreground mt-1.5 text-[14px] leading-relaxed">
              A stdio Model Context Protocol server in <code className="pill-mono">packages/mcp-server</code> exposes six tools: <strong>search</strong>, <strong>get_workflow</strong>, <strong>plan</strong> (sentence → dated plan), <strong>preflight</strong>, <strong>scan_document</strong> and <strong>list_contradictions</strong>. Every answer carries the verbatim quote, source URL, verification date and snapshot hash.
            </p>
            <p className="text-muted-foreground mt-2 text-[13px]">Clone the repository, run <code className="pill-mono">pnpm install</code>, then add one of these to your MCP client.</p>
          </div>
          <div className="space-y-3">
            <pre className="border-border bg-card overflow-x-auto rounded-xl border p-4 font-mono text-[12px] leading-relaxed" dir="ltr">{MCP_LOCAL}</pre>
            <pre className="border-border bg-card overflow-x-auto rounded-xl border p-4 font-mono text-[12px] leading-relaxed" dir="ltr">{MCP_REMOTE}</pre>
          </div>
        </section>

        <section aria-labelledby="fresh-h">
          <h2 id="fresh-h" className="text-[18px] font-semibold">Freshness: every official source</h2>
          <p className="text-muted-foreground mt-1 mb-3 text-[13.5px]">
            A scheduled GitHub Action re-fetches each source weekly and opens an issue when its normalised text changes, so claims are re-verified before they drift.
          </p>
          <div className="border-border overflow-x-auto rounded-xl border">
            <table className="w-full text-[12.5px]">
              <thead className="bg-muted/70">
                <tr>
                  {["Source", "Publisher", "Status", "Fetched via", "Verified", "SHA-256"].map((h) => (
                    <th key={h} className="px-3 py-2 text-start font-semibold whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {c.sources.map((src) => {
                  const l = c.ledger[src.id];
                  return (
                    <tr key={src.id} className="border-border border-t">
                      <td className="px-3 py-2"><a href={src.url} className="hover:text-primary font-medium" target="_blank" rel="noreferrer noopener">{src.title}</a></td>
                      <td className="text-muted-foreground px-3 py-2">{src.publisher}</td>
                      <td className="px-3 py-2"><span className={l?.verification_status === "verified" ? "text-verified font-medium" : "text-caution font-medium"}>{l?.verification_status ?? "pending"}</span></td>
                      <td className="px-3 py-2 font-mono">{l && l.confidence < 0.9 ? "fallback" : "direct"}</td>
                      <td className="px-3 py-2 font-mono whitespace-nowrap">{l?.retrieved_at.slice(0, 10)}</td>
                      <td className="px-3 py-2 font-mono">{l?.sha256?.slice(0, 16)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </PageBody>
    </>
  );
}
