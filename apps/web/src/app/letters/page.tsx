import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ScrollText } from "lucide-react";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { getCorpus } from "@/lib/corpus-server";

export const metadata: Metadata = { title: "Letter studio", description: "Validated, jurisdiction-aware letters: deposit demands, late payment notices, insurance appeals, bill disputes, visa cover letters." };

export default function LettersPage() {
  const { letters } = getCorpus();
  return (
    <>
      <PageHeader eyebrow="Action packet & letter studio" title="Letters that cite the rule they rely on">
        Fill a validated template, sign it on screen, and print it with scannable QR citations to the official source. Drafts stay on this device.
      </PageHeader>
      <PageBody>
        <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {letters.map((l) => (
            <li key={l.id}>
              <Link href={`/letters/${l.id}/`} className="card-elevated group hover:border-primary/40 flex h-full flex-col p-5 transition-colors">
                <div className="flex items-center gap-2">
                  <ScrollText size={18} className="text-primary" />
                  {l.jurisdictions.map((j) => (
                    <span key={j} className="pill-mono">{j}</span>
                  ))}
                </div>
                <h2 className="mt-3 text-[15.5px] font-semibold">{l.title}</h2>
                <p className="text-muted-foreground mt-1.5 flex-1 text-[13.5px] leading-relaxed">{l.description}</p>
                <span className="text-primary mt-3 flex items-center gap-1 text-[13px] font-medium">
                  Open template <ArrowRight size={14} className="rtl:rotate-180" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </PageBody>
    </>
  );
}
