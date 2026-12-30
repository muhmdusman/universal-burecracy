import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WorkflowDetail } from "@/components/workflows/workflow-detail";
import { getCorpus } from "@/lib/corpus-server";

export const dynamicParams = false;

export function generateStaticParams() {
  return getCorpus().workflows.map((w) => ({ slug: w.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const w = getCorpus().workflows.find((x) => x.id === slug);
  return w ? { title: w.title, description: w.summary.standard.slice(0, 160) } : {};
}

export default async function WorkflowPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const corpus = getCorpus();
  const w = corpus.workflows.find((x) => x.id === slug);
  if (!w) notFound();
  return <WorkflowDetail workflowId={w.id} initial={w} />;
}
