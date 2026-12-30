import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Gamepad2 } from "lucide-react";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { getCorpus } from "@/lib/corpus-server";

export const metadata: Metadata = { title: "Portal flight simulators", description: "Rehearse confusing official portals with every trap annotated. Nothing is submitted." };

export default function SimulatorsPage() {
  const { simulators } = getCorpus();
  return (
    <>
      <PageHeader eyebrow="Portal flight simulator" title="Rehearse the portal before it counts">
        Practice runs of notoriously confusing official forms. Each trap quotes the authority&apos;s own guidance; nothing is submitted anywhere.
      </PageHeader>
      <PageBody>
        <ul className="grid gap-3 md:grid-cols-2">
          {simulators.map((s) => (
            <li key={s.id}>
              <Link href={`/simulators/${s.id}/`} className="card-elevated group hover:border-primary/40 flex h-full flex-col p-5">
                <Gamepad2 size={18} className="text-primary" />
                <h2 className="mt-3 text-[16px] font-semibold">{s.title}</h2>
                <p className="text-muted-foreground mt-1.5 flex-1 text-[13.5px] leading-relaxed">{s.intro}</p>
                <div className="text-muted-foreground mt-3 flex items-center gap-3 text-[12.5px]">
                  <span>{s.screens.length} screens</span>
                  <span>{s.screens.reduce((n, x) => n + x.fields.reduce((m, f) => m + f.traps.length, 0), 0)} traps</span>
                  <ArrowRight size={14} className="text-primary ms-auto rtl:rotate-180" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </PageBody>
    </>
  );
}
