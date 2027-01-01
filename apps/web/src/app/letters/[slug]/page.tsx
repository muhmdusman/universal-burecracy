import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LetterStudio } from "@/components/letters/letter-studio";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { getCorpus } from "@/lib/corpus-server";

export const dynamicParams = false;

export function generateStaticParams() {
  return getCorpus().letters.map((l) => ({ slug: l.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const l = getCorpus().letters.find((x) => x.id === slug);
  return l ? { title: l.title, description: l.description } : {};
}

export default async function LetterPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const corpus = getCorpus();
  const template = corpus.letters.find((x) => x.id === slug);
  if (!template) notFound();
  const ids = new Set(template.citations.map((c) => c.source_id));
  const sources = corpus.sources.filter((s) => ids.has(s.id));
  const ledger = Object.fromEntries(Object.entries(corpus.ledger).filter(([k]) => ids.has(k)));
  return (
    <>
      <div className="no-print">
        <PageHeader eyebrow="Letter studio" title={template.title}>
          {template.description}
        </PageHeader>
      </div>
      <PageBody>
        <LetterStudio template={template} sources={sources} ledger={ledger} />
      </PageBody>
    </>
  );
}
