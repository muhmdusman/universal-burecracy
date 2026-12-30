"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, ClipboardCopy, FileText, FileUp, Lock, Pencil, ScanSearch, ShieldAlert, ShieldCheck, Trash2, Wand2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { RedFlagPackId } from "@clearpath/schemas";
import { pushbackDraft, type Finding, type ScanResult } from "@clearpath/redflag-engine";
import { EvidenceList } from "@/components/evidence/evidence";
import { Button, Card, Pill, severityTone } from "@/components/ui/primitives";
import { useT } from "@/i18n/provider";
import { useCorpus, redflagLoader } from "@/lib/corpus-client";
import { cn } from "@/lib/utils";
import type { XrayRequest, XrayResponse } from "@/workers/xray.worker";
import { extractPdfText } from "./pdf-text";

const JURISDICTIONS = [
  { id: "*", label: "Any jurisdiction" },
  { id: "GB-ENG", label: "England & Wales" },
  { id: "GB", label: "United Kingdom" },
  { id: "US", label: "United States" },
  { id: "EU", label: "EU / other" },
];

const SEV_MARK: Record<string, string> = {
  critical: "bg-[color-mix(in_oklch,var(--critical)_24%,transparent)] decoration-critical",
  high: "bg-[color-mix(in_oklch,var(--critical)_14%,transparent)] decoration-critical",
  medium: "bg-[color-mix(in_oklch,var(--caution)_22%,transparent)] decoration-caution",
  low: "bg-[color-mix(in_oklch,var(--primary)_14%,transparent)] decoration-primary",
  info: "bg-[color-mix(in_oklch,var(--muted-foreground)_12%,transparent)] decoration-muted-foreground",
};
const SEV_RANK: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1, info: 0 };

const subscribeNoop = () => () => {};
function useQueryPack(): string | null {
  return useSyncExternalStore(subscribeNoop, () => new URLSearchParams(window.location.search).get("pack"), () => null);
}

function useXrayWorker() {
  const workerRef = useRef<Worker | null>(null);
  const pending = useRef(new Map<number, (r: XrayResponse) => void>());
  const seq = useRef(0);
  const readyRef = useRef<Promise<void> | null>(null);

  const spawn = useCallback(async () => {
    const data = await new Promise<{ packs: import("@clearpath/schemas").RedFlagPack[] }>((resolve, reject) => {
      redflagLoader.preload();
      const tick = () => {
        const d = redflagLoader.get();
        if (d) resolve(d);
        else setTimeout(tick, 40);
      };
      tick();
      setTimeout(() => reject(new Error("rules did not load")), 15000);
    });
    const w = new Worker(new URL("../../workers/xray.worker.ts", import.meta.url), { type: "module", name: "clearpath-xray" });
    workerRef.current = w;
    await new Promise<void>((resolve) => {
      w.onmessage = (e: MessageEvent<XrayResponse>) => {
        if (e.data.type === "ready") {
          resolve();
          return;
        }
        if ("id" in e.data) {
          pending.current.get(e.data.id)?.(e.data);
          pending.current.delete(e.data.id);
        }
      };
      w.postMessage({ type: "init", packs: data.packs } satisfies XrayRequest);
    });
  }, []);

  useEffect(() => () => workerRef.current?.terminate(), []);

  const scan = useCallback(
    async (text: string, packId?: string, jurisdiction?: string): Promise<XrayResponse> => {
      readyRef.current ??= spawn();
      await readyRef.current;
      const id = ++seq.current;
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          // defence in depth: a runaway scan is killed and the worker respawned
          pending.current.delete(id);
          workerRef.current?.terminate();
          readyRef.current = null;
          resolve({ type: "error", id, message: "Scan timed out and was stopped. Try a shorter excerpt." });
        }, 6000);
        pending.current.set(id, (r) => {
          clearTimeout(timer);
          resolve(r);
        });
        workerRef.current!.postMessage({ type: "scan", id, text, packId, jurisdiction: jurisdiction === "*" ? undefined : jurisdiction } satisfies XrayRequest);
      });
    },
    [spawn],
  );
  return scan;
}

interface Segment {
  text: string;
  start: number;
  finding?: Finding;
  severity?: string;
}

function segments(text: string, findings: Finding[]): Segment[] {
  const cuts = new Set<number>([0, text.length]);
  for (const f of findings) for (const s of f.spans) {
    cuts.add(s.start);
    cuts.add(s.end);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const out: Segment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    let best: Finding | undefined;
    for (const f of findings) for (const s of f.spans) if (s.start <= a && s.end >= b && (!best || SEV_RANK[f.severity]! > SEV_RANK[best.severity]!)) best = f;
    out.push({ text: text.slice(a, b), start: a, finding: best, severity: best?.severity });
  }
  return out;
}

export function DocumentXray() {
  const t = useT();
  const corpus = useCorpus();
  const rules = redflagLoader.use();
  const queryPack = useQueryPack();
  const scan = useXrayWorker();
  const [text, setText] = useState("");
  const [packChoice, setPackChoice] = useState<string | null>(null);
  const packId = packChoice ?? queryPack ?? "auto";
  const [jurisdiction, setJurisdiction] = useState("*");
  const [res, setRes] = useState<{ result: ScanResult | null; detected: { id: RedFlagPackId; score: number }[]; ms: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const docRef = useRef<HTMLDivElement>(null);

  // debounced scan in the worker on every change
  useEffect(() => {
    if (!text.trim()) return;
    let cancelled = false;
    const id = setTimeout(async () => {
      const r = await scan(text, packId === "auto" ? undefined : packId, jurisdiction);
      if (cancelled) return;
      if (r.type === "result") {
        setRes({ result: r.result, detected: r.detected, ms: r.ms });
        setError(null);
      } else if (r.type === "error") setError(r.message);
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [text, packId, jurisdiction, scan]);

  const onFile = async (file: File) => {
    setError(null);
    if (file.size > 25 * 1024 * 1024) {
      setError("That file is over 25 MB. Paste the relevant pages instead.");
      return;
    }
    if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
      setBusy("Reading PDF on this device…");
      try {
        const pdf = await extractPdfText(file, (p, n) => setBusy(`Reading page ${p} of ${n} on this device…`));
        if (pdf.scanned) setError("This PDF looks scanned (no text layer). OCR isn't bundled to keep the app small: paste the text, or use your phone's built-in text scanner.");
        setText(pdf.text);
        setEditing(false);
      } catch (e) {
        setError(`Could not read the PDF: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        setBusy(null);
      }
    } else {
      setText((await file.text()).slice(0, 400_000));
      setEditing(false);
    }
  };

  const result = text.trim() ? res?.result ?? null : null;
  const findings = useMemo(() => result?.findings ?? [], [result]);
  const present = findings.filter((f) => f.mode === "presence");
  const missing = findings.filter((f) => f.mode === "absence");
  const segs = useMemo(() => (text && !editing ? segments(text, present) : []), [text, editing, present]);
  const packs = rules.data?.packs ?? [];
  const activePack = packs.find((p) => p.id === result?.pack);

  const copy = (key: string, value: string) =>
    void navigator.clipboard?.writeText(value).then(() => {
      setCopied(key);
      setTimeout(() => setCopied(null), 1400);
    });

  const locate = (f: Finding) => {
    setEditing(false);
    setFocus(f.ruleId);
    setTimeout(() => {
      const el = docRef.current?.querySelector(`[data-rule="${f.ruleId}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="verified" className="gap-1.5">
          <Lock size={12} /> {t("xray.privacy")}
        </Pill>
        <label className="ms-auto flex items-center gap-2 text-[13px]">
          <span className="text-muted-foreground">Rules</span>
          <select value={packId} onChange={(e) => setPackChoice(e.target.value)} className="border-border bg-card h-9 rounded-xl border px-2.5 text-[13px]">
            <option value="auto">Auto-detect{res?.detected[0] && packId === "auto" ? ` (${packs.find((p) => p.id === res.detected[0]!.id)?.title ?? ""})` : ""}</option>
            {packs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-[13px]">
          <span className="text-muted-foreground">Law</span>
          <select value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} className="border-border bg-card h-9 rounded-xl border px-2.5 text-[13px]">
            {JURISDICTIONS.map((j) => (
              <option key={j.id} value={j.id}>
                {j.label}
              </option>
            ))}
          </select>
        </label>
        <SampleMenu packs={packs.map((p) => ({ id: p.id, title: p.title, sample: p.sample ?? "" }))} onPick={(id, s) => { setPackChoice(id); setText(s); setEditing(false); }} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Card className="relative flex min-h-[480px] flex-col overflow-hidden">
          <div className="border-border flex items-center gap-2 border-b px-4 py-2.5">
            <FileText size={15} className="text-muted-foreground" />
            <span className="text-[13px] font-medium">{text ? `${text.length.toLocaleString()} characters` : "Your document"}</span>
            {text && (
              <span className="ms-auto flex gap-1">
                <Button variant="ghost" size="sm" onClick={() => setEditing((e) => !e)}>
                  {editing ? <ScanSearch size={14} /> : <Pencil size={14} />} {editing ? "Highlights" : "Edit"}
                </Button>
                <Button variant="ghost" size="sm" onClick={() => { setText(""); setRes(null); setEditing(true); setError(null); }}>
                  <Trash2 size={14} /> Clear
                </Button>
              </span>
            )}
          </div>
          {!text ? (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                const f = e.dataTransfer.files[0];
                if (f) void onFile(f);
              }}
              className={cn("m-4 flex flex-1 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition-colors", drag ? "border-primary bg-sky-soft" : "border-border")}
            >
              <FileUp size={28} className="text-primary" />
              <span className="text-[15px] font-semibold">{t("xray.drop")}</span>
              <span className="text-muted-foreground max-w-sm text-[13px]">{t("xray.subtitle")}</span>
              <input type="file" accept=".pdf,.txt,.md,text/plain,application/pdf" className="sr-only" onChange={(e) => e.target.files?.[0] && void onFile(e.target.files[0])} />
              <span className="text-muted-foreground text-[12px]">or</span>
              <textarea
                onClick={(e) => e.preventDefault()}
                onChange={(e) => setText(e.target.value)}
                placeholder={t("xray.paste")}
                rows={4}
                className="border-border bg-card w-full max-w-lg resize-y rounded-xl border p-3 text-[13.5px]"
              />
            </label>
          ) : editing ? (
            <textarea value={text} onChange={(e) => setText(e.target.value)} className="min-h-[420px] w-full flex-1 resize-none bg-transparent p-4 font-mono text-[13px] leading-relaxed outline-none" aria-label="Document text" />
          ) : (
            <div ref={docRef} className="max-h-[680px] flex-1 overflow-y-auto p-4 text-[14px] leading-[1.75] whitespace-pre-wrap" dir="auto">
              {segs.map((s) =>
                s.finding ? (
                  <mark
                    key={s.start}
                    data-rule={s.finding.ruleId}
                    onClick={() => setFocus(s.finding!.ruleId)}
                    className={cn("cursor-pointer rounded-[4px] px-0.5 text-inherit underline decoration-2 underline-offset-4", SEV_MARK[s.severity!], focus === s.finding.ruleId && "ring-ring ring-2")}
                    title={s.finding.title}
                  >
                    {s.text}
                  </mark>
                ) : (
                  <span key={s.start}>{s.text}</span>
                ),
              )}
            </div>
          )}
          <AnimatePresence>
            {busy && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="bg-card/85 absolute inset-0 flex items-center justify-center text-[13.5px] font-medium backdrop-blur-sm">
                <span className="skeleton-shimmer me-2 h-2 w-12 rounded-full" /> {busy}
              </motion.div>
            )}
          </AnimatePresence>
        </Card>

        <div className="space-y-3">
          {error && <div className="border-caution/30 bg-caution-soft rounded-xl border p-3 text-[13px]">{error}</div>}
          {result ? (
            <>
              <Card className="flex items-center gap-4 p-4">
                <div className={cn("flex size-14 shrink-0 items-center justify-center rounded-2xl text-[20px] font-bold tabular-nums", result.riskScore >= 50 ? "bg-critical-soft text-critical" : result.riskScore >= 20 ? "bg-caution-soft text-caution" : "bg-verified-soft text-verified")}>
                  {result.riskScore}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold">{activePack?.title}</div>
                  <div className="text-muted-foreground text-[12.5px]">
                    {t("xray.findings", { n: findings.length })} · {result.stats.rulesChecked} rules · {result.stats.words.toLocaleString()} words · <span className="font-mono">{res!.ms.toFixed(1)} ms</span> in a Web Worker
                  </div>
                </div>
                {findings.some((f) => f.severity !== "info") && (
                  <Button variant="secondary" size="sm" onClick={() => copy("all", pushbackDraft(result))}>
                    {copied === "all" ? <Check size={14} /> : <ClipboardCopy size={14} />} Pushback email
                  </Button>
                )}
              </Card>
              {findings.length === 0 && (
                <div className="border-verified/30 bg-verified-soft text-verified flex items-start gap-2 rounded-xl border p-3 text-[13.5px]">
                  <ShieldCheck size={16} className="mt-0.5 shrink-0" /> {t("xray.none")}
                </div>
              )}
              <div className="max-h-[620px] space-y-2.5 overflow-y-auto pe-1">
                {present.map((f) => (
                  <FindingCard key={f.ruleId} f={f} active={focus === f.ruleId} onLocate={() => locate(f)} onCopy={() => copy(f.ruleId, f.pushback)} copied={copied === f.ruleId} corpus={corpus.data} />
                ))}
                {missing.length > 0 && (
                  <div className="pt-1">
                    <h3 className="text-muted-foreground mb-2 flex items-center gap-1.5 text-[12px] font-semibold tracking-wider uppercase">
                      <ShieldAlert size={13} /> {t("xray.missing")}
                    </h3>
                    <div className="space-y-2.5">
                      {missing.map((f) => (
                        <FindingCard key={f.ruleId} f={f} active={false} onCopy={() => copy(f.ruleId, f.pushback)} copied={copied === f.ruleId} corpus={corpus.data} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <Card className="text-muted-foreground space-y-3 p-5 text-[13.5px] leading-relaxed">
              <div className="text-foreground flex items-center gap-2 text-[15px] font-semibold">
                <Wand2 size={16} className="text-primary" /> How the X-Ray works
              </div>
              <p>Your text never leaves this tab. PDFs are read by pdf.js locally; the scan runs {packs.reduce((n, p) => n + p.rules.length, 0) || 59} deterministic rules in a Web Worker.</p>
              <p>Rules marked <Pill tone="verified">law</Pill> cite an official source verbatim; the rest are labelled practice guidelines.</p>
              <p>{t("common.notLegalAdvice")}</p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

function FindingCard({ f, active, onLocate, onCopy, copied, corpus }: { f: Finding; active: boolean; onLocate?: () => void; onCopy: () => void; copied: boolean; corpus?: import("@clearpath/schemas").Corpus }) {
  const t = useT();
  return (
    <motion.div layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
      <Card className={cn("p-3.5 transition-shadow", active && "ring-ring ring-2")}>
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill tone={severityTone(f.severity)} dot>
            {f.severity}
          </Pill>
          <Pill tone={f.basis === "law" || f.basis === "official_guidance" ? "verified" : "neutral"}>{f.basis === "law" ? "law" : f.basis === "official_guidance" ? "official guidance" : "practice guideline"}</Pill>
          {f.jurisdictions[0] !== "*" && <span className="pill-mono">{f.jurisdictions.join(" · ")}</span>}
        </div>
        <h4 className="mt-1.5 text-[14px] leading-snug font-semibold">{f.title}</h4>
        {f.spans[0] && (
          <button type="button" onClick={onLocate} className="text-muted-foreground hover:text-foreground mt-1 line-clamp-2 text-start font-mono text-[11.5px]">
            “{f.spans[0].text.slice(0, 140)}”{f.spans.length > 1 ? ` +${f.spans.length - 1} more` : ""}
          </button>
        )}
        <p className="text-muted-foreground mt-1.5 text-[13px] leading-relaxed">{f.explanation}</p>
        <div className="bg-muted/60 border-border mt-2 rounded-xl border p-2.5">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-semibold tracking-wide uppercase">{t("xray.pushback")}</span>
            <button type="button" onClick={onCopy} className="text-primary flex items-center gap-1 text-[12px] font-medium">
              {copied ? <Check size={12} /> : <ClipboardCopy size={12} />} {copied ? t("xray.copied") : t("xray.copy")}
            </button>
          </div>
          <p className="text-[13px] leading-relaxed">{f.pushback}</p>
        </div>
        {f.evidence.length > 0 && corpus && <EvidenceList evidence={f.evidence} corpus={corpus} dense className="mt-2" />}
      </Card>
    </motion.div>
  );
}

function SampleMenu({ packs, onPick }: { packs: { id: RedFlagPackId; title: string; sample: string }[]; onPick: (id: RedFlagPackId, sample: string) => void }) {
  const t = useT();
  return (
    <label className="flex items-center gap-2 text-[13px]">
      <select
        value=""
        onChange={(e) => {
          const p = packs.find((x) => x.id === e.target.value);
          if (p) onPick(p.id, p.sample);
        }}
        className="border-border bg-card h-9 rounded-xl border px-2.5 text-[13px]"
        aria-label={t("xray.sample")}
      >
        <option value="">{t("xray.sample")}…</option>
        {packs.filter((p) => p.sample).map((p) => (
          <option key={p.id} value={p.id}>
            {p.title} (fictional)
          </option>
        ))}
      </select>
    </label>
  );
}
