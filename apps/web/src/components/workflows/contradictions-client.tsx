"use client";

import { ContradictionList } from "@/components/blueprint/contradictions";
import { useCorpus } from "@/lib/corpus-client";

export function ContradictionsClient() {
  const c = useCorpus();
  if (!c.data) return <div className="skeleton-shimmer h-72 rounded-2xl" />;
  return <ContradictionList items={c.data.contradictions} corpus={c.data} />;
}
