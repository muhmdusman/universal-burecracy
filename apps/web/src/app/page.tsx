import Link from "next/link";
import { ArrowRight, Database, FileSearch, Gamepad2, Radar, ScrollText, Smartphone } from "lucide-react";
import { GoalSynthesizer } from "@/components/synth/goal-synthesizer";
import { HeroCopy } from "@/components/synth/hero-copy";
import { getStats } from "@/lib/corpus-server";

const TOOLS = [
  { href: "/xray/", icon: FileSearch, title: "Document X-Ray", body: "Drop a lease, contract, offer or bill. Red flags, missing rights and pushback wording, computed on your device." },
  { href: "/contradictions/", icon: Radar, title: "Contradiction radar", body: "Where an embassy's web page and its own PDF disagree, side by side, with the stricter path." },
  { href: "/simulators/", icon: Gamepad2, title: "Portal flight simulator", body: "Rehearse confusing official forms with every trap annotated, before you touch the real one." },
  { href: "/costs/", icon: Database, title: "True cost engine", body: "SQL over Parquet in your browser: fees, parked funds and hidden costs before day one." },
  { href: "/letters/", icon: ScrollText, title: "Letter studio", body: "Jurisdiction-aware letters with signature and scannable citations to the official source." },
  { href: "/vault/", icon: Smartphone, title: "Offline vault & QR beam", body: "Install it, keep plans on-device, beam a plan to your phone with a QR code." },
];

export default function Home() {
  const stats = getStats();
  return (
    <>
      <section className="canvas-dots relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[radial-gradient(60%_60%_at_50%_0%,color-mix(in_oklch,var(--primary)_10%,transparent),transparent)]" />
        <div className="relative mx-auto max-w-[1320px] px-4 pt-12 pb-10 sm:px-6 sm:pt-20">
          <HeroCopy stats={{ sources: Number(stats.sources_verified), quotes: Number(stats.quotes_checked), workflows: Number(stats.workflows) }} />
          <div className="mt-8">
            <GoalSynthesizer />
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-[1320px] px-4 py-14 sm:px-6" aria-labelledby="tools-h">
        <h2 id="tools-h" className="text-[22px] font-semibold tracking-tight">Everything a caseworker would check, compiled once</h2>
        <p className="text-muted-foreground mt-1 max-w-2xl text-[14.5px]">
          Every rule below ships with a verbatim quote from an official source, the snapshot hash and the date it was verified. Nothing runs on a server.
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map(({ href, icon: Icon, title, body }) => (
            <Link key={href} href={href} className="card-elevated group hover:border-primary/40 p-5 transition-[transform,border-color] hover:-translate-y-0.5">
              <Icon size={20} className="text-primary" />
              <h3 className="mt-3 flex items-center gap-1.5 text-[15.5px] font-semibold">
                {title} <ArrowRight size={14} className="opacity-0 transition-opacity group-hover:opacity-100 rtl:rotate-180" />
              </h3>
              <p className="text-muted-foreground mt-1 text-[13.5px] leading-relaxed">{body}</p>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
