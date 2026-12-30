"use client";

import { AnimatePresence, motion } from "motion/react";
import { ShieldCheck, Siren } from "lucide-react";
import { useMemo } from "react";
import type { Corpus, PreflightPack, ProfileVariable } from "@clearpath/schemas";
import { defaultProfile, runPreflight, type Profile } from "@clearpath/synthesizer";
import { EvidenceList } from "@/components/evidence/evidence";
import { Card, Pill, Switch, severityTone } from "@/components/ui/primitives";
import { useT } from "@/i18n/provider";
import { useLocalState } from "@/lib/local-store";
import { cn } from "@/lib/utils";

export function PreflightPanel({ pack, corpus, storageKey }: { pack: PreflightPack; corpus: Corpus; storageKey: string }) {
  const t = useT();
  const defaults = useMemo(() => defaultProfile(pack), [pack]);
  const [saved, setSaved] = useLocalState<Profile>(`${storageKey}.preflight.${pack.id}`, defaults);
  const profile = useMemo(() => ({ ...defaults, ...saved }), [defaults, saved]);
  const result = useMemo(() => runPreflight(pack, profile), [pack, profile]);
  const set = (id: string, v: string | number | boolean) => setSaved((p) => ({ ...p, [id]: v }));

  const bandTone = result.band === "critical" ? "critical" : result.band === "high" || result.band === "elevated" ? "caution" : "verified";
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <Card className="space-y-4 p-4">
        <div>
          <h3 className="text-[14px] font-semibold">{pack.title}</h3>
          <p className="text-muted-foreground mt-1 text-[12.5px]">{t("preflight.subtitle")}</p>
        </div>
        <div className="space-y-3.5">
          {pack.variables.map((v) => (
            <VariableControl key={v.id} v={v} value={profile[v.id]!} onChange={(x) => set(v.id, x)} />
          ))}
        </div>
      </Card>
      <div className="space-y-3">
        <Card className="flex items-center gap-4 p-4">
          <ScoreRing score={result.score} tone={bandTone} />
          <div className="min-w-0">
            <div className="text-muted-foreground text-[11.5px] font-medium tracking-wide uppercase">{t("preflight.score")}</div>
            <div className="text-[18px] font-semibold capitalize">{result.band}</div>
            <div className="text-muted-foreground text-[12.5px]">
              {result.triggered.length} flag{result.triggered.length === 1 ? "" : "s"} · {pack.rules.length} rules checked deterministically
            </div>
          </div>
        </Card>
        <AnimatePresence initial={false} mode="popLayout">
          {result.triggered.length === 0 ? (
            <motion.div key="clear" layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="border-verified/30 bg-verified-soft text-verified flex items-center gap-2 rounded-xl border p-3 text-[13.5px] font-medium">
              <ShieldCheck size={16} /> {t("preflight.clear")}
            </motion.div>
          ) : (
            result.triggered.map((r) => (
              <motion.div key={r.id} layout initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ type: "spring", stiffness: 420, damping: 34 }}>
                <Card className={cn("p-4", r.severity === "critical" && "border-critical/35")}>
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill tone={severityTone(r.severity)} dot>
                      {r.severity}
                    </Pill>
                    <Pill tone={r.basis === "official" ? "verified" : "caution"}>{r.basis === "official" ? t("preflight.official") : t("preflight.community")}</Pill>
                    <span className="pill-mono">+{r.weight}</span>
                  </div>
                  <h4 className="mt-2 flex items-start gap-2 text-[14.5px] font-semibold">
                    {r.severity === "critical" && <Siren size={16} className="text-critical mt-0.5 shrink-0" />}
                    {r.title}
                  </h4>
                  <p className="text-muted-foreground mt-1 text-[13px] leading-relaxed">{r.explanation}</p>
                  <div className="mt-2.5">
                    <div className="text-[12px] font-semibold">{t("preflight.remediation")}</div>
                    <ul className="mt-1 list-disc space-y-0.5 ps-5 text-[13px]">
                      {r.remediation.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </div>
                  {r.evidence.length > 0 && <EvidenceList evidence={r.evidence} corpus={corpus} dense className="mt-3" />}
                </Card>
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function VariableControl({ v, value, onChange }: { v: ProfileVariable; value: string | number | boolean; onChange: (v: string | number | boolean) => void }) {
  if (v.type === "boolean") return <Switch checked={Boolean(value)} onChange={onChange} label={v.label} />;
  if (v.type === "enum")
    return (
      <label className="block">
        <span className="text-foreground text-[13.5px]">{v.label}</span>
        <select value={String(value)} onChange={(e) => onChange(e.target.value)} className="border-border bg-card mt-1 h-9 w-full rounded-xl border px-2.5 text-[13.5px]">
          {v.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    );
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-foreground text-[13.5px]">{v.label}</span>
        <span className="pill-mono">
          {Number(value).toLocaleString()} {v.unit}
        </span>
      </span>
      <input
        type="range"
        min={v.min}
        max={v.max}
        step={v.step}
        value={Number(value)}
        onChange={(e) => onChange(Number(e.target.value))}
        className="accent-primary mt-1.5 w-full"
        aria-label={v.label}
      />
    </label>
  );
}

function ScoreRing({ score, tone }: { score: number; tone: "critical" | "caution" | "verified" }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const color = tone === "critical" ? "var(--critical)" : tone === "caution" ? "var(--caution)" : "var(--verified)";
  return (
    <svg width="68" height="68" viewBox="0 0 68 68" aria-hidden className="shrink-0">
      <circle cx="34" cy="34" r={r} fill="none" stroke="var(--muted)" strokeWidth="7" />
      <motion.circle
        cx="34"
        cy="34"
        r={r}
        fill="none"
        stroke={color}
        strokeWidth="7"
        strokeLinecap="round"
        strokeDasharray={c}
        animate={{ strokeDashoffset: c * (1 - score / 100) }}
        transition={{ type: "spring", stiffness: 120, damping: 20 }}
        transform="rotate(-90 34 34)"
      />
      <text x="34" y="39" textAnchor="middle" fontSize="16" fontWeight="700" className="fill-foreground font-mono">
        {score}
      </text>
    </svg>
  );
}
