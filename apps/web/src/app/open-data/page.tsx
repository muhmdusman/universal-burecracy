import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Open civic knowledge graph" };

export default function OpenDataPage() {
  return (
    <>
      <PageHeader eyebrow="ClearPath" title="Open civic knowledge graph">
        llms.txt, openapi.json, catalog.json, Parquet downloads and an MCP server.
      </PageHeader>
      <PageBody>
        <div className="card-elevated text-muted-foreground p-6 text-[14px]">This tool is being compiled in the current build chunk.</div>
      </PageBody>
    </>
  );
}
