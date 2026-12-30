import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Offline vault" };

export default function VaultPage() {
  return (
    <>
      <PageHeader eyebrow="ClearPath" title="Offline vault">
        Install the app, keep plans on this device, beam them by QR.
      </PageHeader>
      <PageBody>
        <div className="card-elevated text-muted-foreground p-6 text-[14px]">This tool is being compiled in the current build chunk.</div>
      </PageBody>
    </>
  );
}
