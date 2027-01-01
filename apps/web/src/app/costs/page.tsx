import type { Metadata } from "next";
import { SqlExplorer } from "@/components/costs/sql-explorer";
import { PageBody, PageHeader } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "True cost engine", description: "Query every fee, parked fund and hidden cost with SQL in your browser (DuckDB-Wasm over Parquet)." };

export default function CostsPage() {
  return (
    <>
      <PageHeader eyebrow="Hidden cost & reality engine" title="The real price, in SQL, in your browser">
        DuckDB-Wasm runs inside this tab over the compiled Parquet tables: official fees, parked funds such as blocked accounts, costs that only an official page confirms exist, and step durations. Start with a preset or write your own query.
      </PageHeader>
      <PageBody>
        <SqlExplorer />
      </PageBody>
    </>
  );
}
