import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "True cost engine" };

export default function CostsPage() {
  return (
    <>
      <PageHeader eyebrow="ClearPath" title="True cost engine">
        In-browser SQL (DuckDB-Wasm) over the compiled Parquet tables.
      </PageHeader>
      <PageBody>
        <div className="card-elevated text-muted-foreground p-6 text-[14px]">This tool is being compiled in the current build chunk.</div>
      </PageBody>
    </>
  );
}
