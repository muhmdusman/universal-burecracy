"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, CheckCircle2, ExternalLink, Info, Paperclip, ShieldAlert, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import type { Corpus, Simulator } from "@clearpath/schemas";
import { todayIso } from "@clearpath/dag-engine";
import { trapTriggered, type SimValue } from "@clearpath/synthesizer";
import { EvidenceList } from "@/components/evidence/evidence";
import { Button, Card, Pill } from "@/components/ui/primitives";
import { useT } from "@/i18n/provider";
import { cn } from "@/lib/utils";

type Field = Simulator["screens"][number]["fields"][number];

export function PortalSimulator({ sim, corpus }: { sim: Simulator; corpus: Pick<Corpus, "sources" | "ledger"> }) {
  const t = useT();
  const today = useSyncExternalStore(() => () => {}, () => todayIso(), () => "2026-01-01");
  const [screen, setScreen] = useState(0);
  const [values, setValues] = useState<Record<string, SimValue>>({});
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [openInfo, setOpenInfo] = useState<string | null>(null);
  const done = screen >= sim.screens.length;
  const fullCorpus = useMemo(() => ({ ...corpus, workflows: [], opportunities: [], preflight: [], contradictions: [], letters: [], simulators: [], version: "", generated_at: "" }) as Corpus, [corpus]);

  const issuesFor = (i: number) =>
    sim.screens[i]!.fields.flatMap((f) => f.traps.filter((tr) => trapTriggered(tr, values[f.id], today)).map((tr) => ({ field: f, trap: tr })));
  const allIssues = sim.screens.flatMap((_, i) => (checked.has(i) ? issuesFor(i) : []));

  const check = () => {
    setChecked((c) => new Set(c).add(screen));
    if (issuesFor(screen).length === 0) setScreen((s) => s + 1);
  };

  return (
    <div className="space-y-4">
      <div className="border-caution/40 bg-caution-soft flex flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[13px]">
        <ShieldAlert size={15} className="text-caution shrink-0" />
        <span className="font-semibold">{t("sim.notReal")}</span>
        <span className="text-muted-foreground">Files are only inspected for name and size in this tab.</span>
        <a href={sim.portal.url} target="_blank" rel="noreferrer noopener" className="text-primary ms-auto inline-flex items-center gap-1 font-medium hover:underline">
          Real portal <ExternalLink size={13} />
        </a>
      </div>

      <ol className="flex flex-wrap gap-1.5" aria-label="Screens">
        {sim.screens.map((s, i) => {
          const n = checked.has(i) ? issuesFor(i).length : null;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => setScreen(i)}
                aria-current={screen === i ? "step" : undefined}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] font-medium transition-colors",
                  screen === i ? "border-primary bg-sky-soft text-accent-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {n === 0 ? <CheckCircle2 size={13} className="text-verified" /> : n ? <TriangleAlert size={13} className="text-caution" /> : <span className="font-mono text-[11px]">{i + 1}</span>}
                {s.title}
              </button>
            </li>
          );
        })}
      </ol>

      <AnimatePresence mode="wait">
        {!done ? (
          <motion.div key={screen} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ type: "spring", stiffness: 380, damping: 34 }}>
            <Card className="overflow-hidden">
              <div className="border-border bg-muted/50 border-b px-5 py-3">
                <div className="text-muted-foreground font-mono text-[11px]">
                  screen {screen + 1} / {sim.screens.length}
                </div>
                <h2 className="text-[17px] font-semibold">{sim.screens[screen]!.title}</h2>
                <p className="text-muted-foreground text-[13px]">{sim.screens[screen]!.intro}</p>
              </div>
              <div className="divide-border divide-y">
                {sim.screens[screen]!.fields.map((f) => {
                  const issues = checked.has(screen) ? f.traps.filter((tr) => trapTriggered(tr, values[f.id], today)) : [];
                  return (
                    <div key={f.id} className={cn("space-y-2 px-5 py-4", issues.length && "bg-critical-soft/40")}>
                      <div className="flex flex-wrap items-center gap-2">
                        <label htmlFor={`sim-${f.id}`} className="text-[14px] font-medium">
                          {f.label}
                        </label>
                        {f.portal_label && (
                          <Pill tone="caution">
                            portal says “{f.portal_label}”: it isn’t
                          </Pill>
                        )}
                        <button type="button" onClick={() => setOpenInfo(openInfo === f.id ? null : f.id)} aria-expanded={openInfo === f.id} className="text-primary ms-auto flex items-center gap-1 text-[12.5px] font-medium">
                          <Info size={13} /> What this means
                        </button>
                      </div>
                      <AnimatePresence initial={false}>
                        {openInfo === f.id && (
                          <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="text-muted-foreground overflow-hidden text-[13px] leading-relaxed">
                            {f.annotation} {f.example && <span className="pill-mono ms-1">e.g. {f.example}</span>}
                          </motion.p>
                        )}
                      </AnimatePresence>
                      <SimInput f={f} value={values[f.id]} onChange={(v) => setValues((s) => ({ ...s, [f.id]: v }))} />
                      {issues.map((tr, k) => (
                        <div key={k} className="border-critical/30 bg-card rounded-xl border p-3">
                          <p className="text-critical flex items-start gap-1.5 text-[13px] font-medium">
                            <TriangleAlert size={14} className="mt-0.5 shrink-0" /> {tr.message}
                          </p>
                          {tr.basis !== "official" && <p className="text-muted-foreground mt-1 text-[11.5px]">General formatting guidance, not an official rule.</p>}
                          {tr.evidence.length > 0 && <EvidenceList evidence={tr.evidence} corpus={fullCorpus} dense className="mt-2" />}
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
              <div className="border-border flex items-center gap-2 border-t px-5 py-3">
                <Button variant="ghost" onClick={() => setScreen((s) => Math.max(0, s - 1))} disabled={screen === 0}>
                  <ArrowLeft size={15} className="rtl:rotate-180" /> {t("sim.back")}
                </Button>
                {checked.has(screen) && issuesFor(screen).length > 0 && (
                  <Button variant="ghost" className="ms-auto" onClick={() => setScreen((s) => s + 1)}>
                    Continue anyway
                  </Button>
                )}
                <Button className={cn(!(checked.has(screen) && issuesFor(screen).length > 0) && "ms-auto")} onClick={check}>
                  {t("sim.check")} <ArrowRight size={15} className="rtl:rotate-180" />
                </Button>
              </div>
            </Card>
          </motion.div>
        ) : (
          <motion.div key="done" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}>
            <Card className="space-y-4 p-6">
              <div className="flex items-center gap-3">
                {allIssues.length === 0 ? <CheckCircle2 className="text-verified" size={28} /> : <TriangleAlert className="text-caution" size={28} />}
                <div>
                  <h2 className="text-[18px] font-semibold">Rehearsal complete</h2>
                  <p className="text-muted-foreground text-[13.5px]">
                    {allIssues.length === 0 ? t("sim.passed") : `${allIssues.length} trap${allIssues.length > 1 ? "s" : ""} would have hit you on the real portal.`}
                  </p>
                </div>
              </div>
              {allIssues.length > 0 && (
                <ul className="space-y-1.5 text-[13.5px]">
                  {allIssues.map((x, i) => (
                    <li key={i} className="flex gap-2">
                      <TriangleAlert size={14} className="text-caution mt-1 shrink-0" />
                      <span>
                        <span className="font-medium">{x.field.label}:</span> {x.trap.message}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap gap-2">
                <a href={sim.portal.url} target="_blank" rel="noreferrer noopener" className="bg-primary text-primary-foreground inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-[13.5px] font-medium">
                  Open the real portal <ExternalLink size={14} />
                </a>
                <Link href="/letters/de-visa-cover-letter/" className="border-border bg-card hover:bg-muted inline-flex h-9 items-center rounded-xl border px-3.5 text-[13.5px] font-medium">
                  Write the cover letter
                </Link>
                <Button variant="ghost" onClick={() => { setScreen(0); setChecked(new Set()); }}>
                  Rehearse again
                </Button>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SimInput({ f, value, onChange }: { f: Field; value: SimValue; onChange: (v: SimValue) => void }) {
  const id = `sim-${f.id}`;
  const cls = "border-border bg-card h-9 w-full max-w-md rounded-xl border px-3 text-[13.5px]";
  if (f.type === "checkbox")
    return (
      <label className="flex items-center gap-2 text-[13.5px]">
        <input id={id} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} className="accent-primary size-4" /> Yes
      </label>
    );
  if (f.type === "select")
    return (
      <select id={id} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value)} className={cls}>
        <option value="">Choose…</option>
        {f.options?.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  if (f.type === "file")
    return (
      <label className="border-border hover:border-primary/50 flex w-full max-w-md cursor-pointer items-center gap-2 rounded-xl border border-dashed px-3 py-2.5 text-[13px]">
        <Paperclip size={14} className="text-muted-foreground" />
        <span className="truncate">{typeof value === "object" && value ? `${value.name} · ${(value.size / 1024).toFixed(0)} KB` : "Choose a file (stays on this device)"}</span>
        <input id={id} type="file" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; onChange(file ? { name: file.name, size: file.size, type: file.type } : undefined); }} />
      </label>
    );
  return <input id={id} type={f.type === "date" ? "date" : f.type === "number" ? "number" : f.type === "email" ? "email" : "text"} value={typeof value === "string" ? value : ""} placeholder={f.example} onChange={(e) => onChange(e.target.value)} className={cls} />;
}
