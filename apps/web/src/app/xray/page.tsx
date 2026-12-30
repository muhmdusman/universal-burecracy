import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Document X-Ray" };

export default function XrayPage() {
  return (
    <>
      <PageHeader eyebrow="ClearPath" title="Document X-Ray">
        Paste or drop a document; red-flag rules run in a Web Worker on your device.
      </PageHeader>
      <PageBody>
        <div className="card-elevated text-muted-foreground p-6 text-[14px]">This tool is being compiled in the current build chunk.</div>
      </PageBody>
    </>
  );
}
