import type { Metadata } from "next";
import { ContradictionsClient } from "@/components/workflows/contradictions-client";
import { PageBody, PageHeader } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Contradiction radar", description: "Where official web pages, their PDFs and sister offices disagree, verbatim and side by side." };

export default function ContradictionsPage() {
  return (
    <>
      <PageHeader eyebrow="Contradiction radar" title="When the officials disagree with themselves">
        Mined automatically from verified snapshots (numeric facts, fees, exchange rates), then reviewed. Each side is a verbatim quote with the snapshot hash. The stricter path satisfies every source at once.
      </PageHeader>
      <PageBody>
        <ContradictionsClient />
      </PageBody>
    </>
  );
}
