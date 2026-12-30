import type { Metadata } from "next";
import { PageBody, PageHeader } from "@/components/shell/page-header";

export const metadata: Metadata = { title: "Portal flight simulators" };

export default function SimulatorsPage() {
  return (
    <>
      <PageHeader eyebrow="ClearPath" title="Portal flight simulators">
        Annotated, non-submitting rehearsals of confusing official forms.
      </PageHeader>
      <PageBody>
        <div className="card-elevated text-muted-foreground p-6 text-[14px]">This tool is being compiled in the current build chunk.</div>
      </PageBody>
    </>
  );
}
