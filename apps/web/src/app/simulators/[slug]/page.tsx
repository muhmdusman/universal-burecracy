import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { PortalSimulator } from "@/components/simulator/portal-simulator";
import { getCorpus } from "@/lib/corpus-server";

export const dynamicParams = false;

export function generateStaticParams() {
  return getCorpus().simulators.map((s) => ({ slug: s.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const s = getCorpus().simulators.find((x) => x.id === slug);
  return s ? { title: s.title, description: s.intro } : {};
}

export default async function SimulatorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const corpus = getCorpus();
  const sim = corpus.simulators.find((x) => x.id === slug);
  if (!sim) notFound();
  const ids = new Set(sim.screens.flatMap((s) => s.fields.flatMap((f) => f.traps.flatMap((t) => t.evidence.map((e) => e.source_id)))));
  return (
    <>
      <PageHeader eyebrow="Portal flight simulator" title={sim.title}>
        {sim.intro}
      </PageHeader>
      <PageBody>
        <PortalSimulator sim={sim} corpus={{ sources: corpus.sources.filter((s) => ids.has(s.id)), ledger: Object.fromEntries(Object.entries(corpus.ledger).filter(([k]) => ids.has(k))) }} />
      </PageBody>
    </>
  );
}
