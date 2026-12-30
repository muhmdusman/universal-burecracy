import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { getCorpus } from "@/lib/corpus-server";

export const metadata: Metadata = { title: "Verified workflows", description: "Every ClearPath workflow, with its jurisdictions, steps, official sources and verification date." };

export default function WorkflowsPage() {
  const c = getCorpus();
  return (
    <>
      <PageHeader eyebrow="Workflows" title="Verified workflows">
        Each workflow is a dependency graph of steps. Every step quotes an official source verbatim; the quote is re-checked against a fresh snapshot of the page at build time.
      </PageHeader>
      <PageBody>
        <ul className="grid gap-3 md:grid-cols-2">
          {c.workflows.map((w) => {
            const sources = new Set(w.steps.flatMap((s) => s.evidence.map((e) => e.source_id)));
            const quotes = w.steps.reduce((n, s) => n + s.evidence.length, 0);
            return (
              <li key={w.id}>
                <Link href={`/workflows/${w.id}/`} className="card-elevated group hover:border-primary/40 flex h-full flex-col p-5 transition-colors">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="pill-mono">{w.category}</span>
                    {w.jurisdictions.map((j) => (
                      <span key={j} className="pill-mono">{j}</span>
                    ))}
                    <span className="text-verified ms-auto flex items-center gap-1 text-[12px] font-medium">
                      <ShieldCheck size={13} /> verified {w.last_verified}
                    </span>
                  </div>
                  <h2 className="mt-3 text-[17px] font-semibold">{w.title}</h2>
                  <p className="text-muted-foreground mt-1.5 flex-1 text-[13.5px] leading-relaxed">{w.summary.standard}</p>
                  <div className="text-muted-foreground mt-3 flex items-center gap-3 text-[12.5px]">
                    <span>{w.steps.length} steps</span>
                    <span>{sources.size} sources</span>
                    <span>{quotes} quotes</span>
                    <ArrowRight size={14} className="text-primary ms-auto transition-transform group-hover:translate-x-0.5 rtl:rotate-180" />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </PageBody>
    </>
  );
}
