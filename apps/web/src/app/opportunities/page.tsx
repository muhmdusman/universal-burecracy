import type { Metadata } from "next";
import Link from "next/link";
import { CalendarClock, ShieldCheck } from "lucide-react";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { getCorpus } from "@/lib/corpus-server";

export const metadata: Metadata = { title: "Opportunities", description: "Verified scholarships and exchanges with coverage, deadlines and the evidence behind them." };

export default function OpportunitiesPage() {
  const { opportunities, sources } = getCorpus();
  const src = new Map(sources.map((s) => [s.id, s]));
  return (
    <>
      <PageHeader eyebrow="Opportunities" title="Funding you can verify">
        Every coverage line below is a verbatim quote from the funder. Deadlines that change each cycle are marked with the cycle they were verified for.
      </PageHeader>
      <PageBody>
        <ul className="space-y-4">
          {opportunities.map((o) => (
            <li key={o.id} id={o.id} className="card-elevated scroll-mt-24 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="pill-mono">{o.kind}</span>
                <span className="pill-mono">{o.funding} funding</span>
                {o.levels.map((l) => (
                  <span key={l} className="pill-mono">{l}</span>
                ))}
                <span className="text-verified ms-auto flex items-center gap-1 text-[12px] font-medium"><ShieldCheck size={13} /> verified {o.last_verified}</span>
              </div>
              <h2 className="mt-3 text-[18px] font-semibold">{o.name}</h2>
              <p className="text-muted-foreground text-[13px]">{o.provider}</p>
              <p className="mt-2 text-[14px] leading-relaxed">{o.summary.standard}</p>
              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                {o.coverage.map((c) => (
                  <div key={c.label} className="border-border bg-muted/40 rounded-xl border p-3">
                    <dt className="text-muted-foreground text-[12px]">{c.label}</dt>
                    <dd className="text-[15px] font-semibold">{c.value}</dd>
                    <dd className="text-muted-foreground mt-1 border-s-2 ps-2 text-[12px]">“{c.evidence[0]!.quote}” · {src.get(c.evidence[0]!.source_id)?.publisher}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
                <CalendarClock size={14} className="text-caution" />
                <span>{o.deadline.note}</span>
                {o.deadline.varies_by_cycle && <span className="pill-mono">varies by cycle · {o.deadline.cycle_year}</span>}
                <a href={o.url} target="_blank" rel="noreferrer noopener" className="text-primary ms-auto font-medium hover:underline">Official catalogue ↗</a>
                {o.workflow_id && <Link href={`/workflows/${o.workflow_id}/`} className="text-primary font-medium hover:underline">Step-by-step plan →</Link>}
              </div>
            </li>
          ))}
        </ul>
      </PageBody>
    </>
  );
}
