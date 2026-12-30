import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { getStats } from "@/lib/corpus-server";

export const metadata: Metadata = { title: "Method", description: "How ClearPath compiles, verifies and publishes official requirements." };

export default function AboutPage() {
  const s = getStats();
  const rows: [string, string][] = [
    ["1 · Discover", "Search waves seed candidate pages per corpus tier (scholarships, visas, document chains, everyday legal survival). Only canonical official pages become sources; applicant experience is labelled community_tip."],
    ["2 · Crawl", "A polite fetcher with an identifiable user agent, per-domain rate limits and exponential backoff. Fallbacks, in order: browser user agent, headless rendering (Crawl4AI), and a reader proxy for official sites geo-fenced from the build region. The method used is recorded per source."],
    ["3 · Parse", "HTML via a lexbor DOM; PDFs via Docling (layout-aware, OCR) when available, otherwise pypdf. Raw snapshots stay out of the repository; only hashes and statuses are committed."],
    ["4 · Extract", "Claims are authored at build time as structured data with mandatory evidence: source id, verbatim quote (at most 30 words) and location."],
    ["5 · Verify", "An adversarial pass re-fetches every source, hashes it (SHA-256), normalises whitespace and punctuation only, and requires every quote to appear verbatim. A single missing quote blocks the build."],
    ["6 · Mine", "Numeric facts (fees, amounts, rates, durations) are extracted across snapshots to surface contradictions between official pages, their PDFs and sister offices."],
    ["7 · Compile", "Zod validates every artifact; the compiler emits JSON shards, Parquet tables, a search corpus, llms.txt, openapi.json, catalog.json and a freshness manifest that a scheduled job re-checks."],
  ];
  return (
    <>
      <PageHeader eyebrow="Method" title="Compiled once, verifiable forever">
        ClearPath does its expensive thinking at build time and ships the result as static files. Current corpus: {String(s.workflows)} workflows, {String(s.quotes_checked)} verbatim quotes checked across {String(s.sources_verified)} verified sources.
      </PageHeader>
      <PageBody>
        <ol className="grid gap-3 md:grid-cols-2">
          {rows.map(([h, b]) => (
            <li key={h} className="card-elevated p-5">
              <h2 className="text-[15px] font-semibold">{h}</h2>
              <p className="text-muted-foreground mt-1.5 text-[13.5px] leading-relaxed">{b}</p>
            </li>
          ))}
        </ol>
        <div className="card-elevated mt-6 p-5 text-[13.5px] leading-relaxed">
          <h2 className="text-[15px] font-semibold">What ClearPath is not</h2>
          <p className="text-muted-foreground mt-1.5">
            It is not legal advice, and it is not a substitute for the official portal. Processing times marked “estimate” are planning buffers, not promises. When a source is unreachable or a quote stops matching, the freshness monitor opens an issue and the affected claims are re-verified before the next release.
          </p>
        </div>
      </PageBody>
    </>
  );
}
