import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Letter studio" };

export default function LettersPage() {
  return (
    <>
      <PageHeader eyebrow="ClearPath" title="Letter studio">
        Validated, jurisdiction-aware letters with signature and citation QR codes.
      </PageHeader>
      <PageBody>
        <div className="card-elevated text-muted-foreground p-6 text-[14px]">This tool is being compiled in the current build chunk.</div>
      </PageBody>
    </>
  );
}
