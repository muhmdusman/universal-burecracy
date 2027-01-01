"use client";

import { Check, Copy, ExternalLink, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState } from "react";
import type { Corpus, Evidence } from "@clearpath/schemas";
import { Pill } from "@/components/ui/primitives";
import { useT } from "@/i18n/provider";
import { cn } from "@/lib/utils";

type LedgerInfo = Corpus["ledger"][string];

export function VerificationBadge({ info, compact = false }: { info?: LedgerInfo; compact?: boolean }) {
  const t = useT();
  if (!info) return <Pill tone="neutral">pending</Pill>;
  if (info.verification_status === "verified") {
    const proxied = info.confidence < 0.9;
    return (
      <Pill tone={proxied ? "primary" : "verified"} className="gap-1">
        <ShieldCheck size={12} />
        {compact ? (proxied ? "verified*" : t("evidence.verified")) : proxied ? "Verified via fallback fetch" : t("evidence.verified")}
      </Pill>
    );
  }
  return (
    <Pill tone="caution" className="gap-1">
      <ShieldAlert size={12} />
      {info.verification_status === "bot_blocked_manual_check" ? t("evidence.blocked") : info.verification_status.replace(/_/g, " ")}
    </Pill>
  );
}

export function HashPill({ hash }: { hash: string | null | undefined }) {
  const [copied, setCopied] = useState(false);
  if (!hash) return null;
  return (
    <button
      type="button"
      title={`SHA-256 ${hash}`}
      onClick={() => {
        void navigator.clipboard?.writeText(hash).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        });
      }}
      className="pill-mono hover:text-foreground inline-flex items-center gap-1 transition-colors"
    >
      {copied ? <Check size={11} /> : <Copy size={11} />}
      sha256:{hash.slice(0, 10)}…
    </button>
  );
}

export function EvidenceList({ evidence, corpus, className, dense = false }: { evidence: Evidence[]; corpus: Corpus; className?: string; dense?: boolean }) {
  const t = useT();
  const byId = new Map(corpus.sources.map((s) => [s.id, s]));
  return (
    <ul className={cn("space-y-2.5", className)}>
      {evidence.map((e, i) => {
        const src = byId.get(e.source_id);
        const led = corpus.ledger[e.source_id];
        return (
          <li key={`${e.source_id}-${i}`} className="border-border bg-muted/40 rounded-xl border p-3">
            <blockquote lang={src?.language} className={cn("text-foreground border-primary/50 border-s-2 ps-3 leading-relaxed", dense ? "text-[12.5px]" : "text-[13.5px]")}>
              “{e.quote}”
            </blockquote>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <VerificationBadge info={led} compact={dense} />
              {src?.kind === "community_tip" && <Pill tone="caution">{t("evidence.community")}</Pill>}
              {led?.retrieved_at && <span className="pill-mono">{led.retrieved_at.slice(0, 10)}</span>}
              <HashPill hash={led?.sha256} />
            </div>
            {src && (
              <a
                href={src.url}
                target="_blank"
                rel="noreferrer noopener"
                className="text-muted-foreground hover:text-primary mt-1.5 flex items-center gap-1 text-[12px] break-all"
              >
                <ExternalLink size={12} className="shrink-0" />
                <span className="font-medium">{src.publisher}</span>
                <span className="truncate">· {src.title}</span>
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
