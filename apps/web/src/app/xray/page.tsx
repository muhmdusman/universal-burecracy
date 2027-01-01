import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { DocumentXray } from "@/components/xray/xray";

export const metadata: Metadata = {
  title: "Document X-Ray",
  description: "Scan a lease, freelance contract, job offer, scholarship bond, insurance denial or medical bill for red flags. Processed entirely on your device.",
};

export default function XrayPage() {
  return (
    <>
      <PageHeader eyebrow="Zero-upload Document X-Ray" title="See the clauses that cost people money">
        Paste text or drop a PDF. A Web Worker on this device runs deterministic red-flag rules for leases, freelance contracts, job offers, scholarship bonds, insurance denials and medical bills, and drafts your pushback.
      </PageHeader>
      <PageBody>
        <DocumentXray />
      </PageBody>
    </>
  );
}
