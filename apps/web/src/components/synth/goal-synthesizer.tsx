"use client";

/**
 * Life-Goal Synthesizer: a deterministic natural-language bar.
 * Parsing and planning are pure functions (packages/synthesizer + dag-engine) over a static corpus:
 * no network call, no model, typically a few milliseconds.
 */
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, CalendarDays, CornerDownLeft, Flag, GraduationCap, MapPin, ScanSearch, Sparkles, Wallet, Wand2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { assembleBlueprint, parseGoal, type ParsedToken } from "@clearpath/synthesizer";
import { todayIso, formatHuman } from "@clearpath/dag-engine";
import { BlueprintView } from "@/components/blueprint/blueprint";
import { Button, Card, Pill } from "@/components/ui/primitives";
import { useI18n } from "@/i18n/provider";
import { useCorpus } from "@/lib/corpus-client";
import { useHydrated } from "@/hooks/use-hydrated";
import { cn } from "@/lib/utils";

export const EXAMPLES = [
  "Pakistani CS undergrad → fully funded master's in Germany, start Oct 2027",
  "Student in London → landlord kept my £1,200 deposit",
  "Remote developer → audit my freelance contract before signing",
  "Pakistani CS graduate → master's in London, start Sep 2027",
];

const ROLE_STYLE: Record<ParsedToken["role"], string> = {
  origin: "bg-[color-mix(in_oklch,var(--primary)_16%,transparent)] decoration-primary",
  destination: "bg-[color-mix(in_oklch,var(--verified)_18%,transparent)] decoration-verified",
  location: "bg-[color-mix(in_oklch,var(--primary)_12%,transparent)] decoration-primary",
  intent: "bg-[color-mix(in_oklch,var(--caution)_16%,transparent)] decoration-caution",
  funding: "bg-[color-mix(in_oklch,var(--verified)_14%,transparent)] decoration-verified",
  field: "bg-[color-mix(in_oklch,var(--muted-foreground)_14%,transparent)] decoration-muted-foreground",
  date: "bg-[color-mix(in_oklch,var(--critical)_10%,transparent)] decoration-critical",
  money: "bg-[color-mix(in_oklch,var(--caution)_18%,transparent)] decoration-caution",
  level: "bg-muted",
};

/** Country code badge (flag emoji do not render on Windows and many Linux setups). */
function CodeBadge({ code }: { code?: string }) {
  if (!code) return null;
  return <span className="bg-card/80 border-border rounded border px-1 font-mono text-[9.5px] leading-[14px] font-semibold tracking-wide">{code}</span>;
}

export function GoalSynthesizer() {
  const { t, locale } = useI18n();
  const hydrated = useHydrated();
  const reduce = useReducedMotion();
  const corpusState = useCorpus();
  const corpus = corpusState.data;
  const [text, setText] = useState("");
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const today = useMemo(() => (hydrated ? todayIso() : "2026-01-01"), [hydrated]);

  const parsed = useMemo(() => (text.trim() ? parseGoal(text, today) : null), [text, today]);

  const submit = useCallback(
    (value?: string) => {
      const v = (value ?? text).trim();
      if (!v || !corpus) return;
      const t0 = performance.now();
      // warm path: parse + assemble once to measure the real end-to-end planning cost
      assembleBlueprint(parseGoal(v, today), corpus, { today });
      setElapsed(performance.now() - t0);
      setSubmitted(v);
    },
    [text, corpus, today],
  );

  // Typewriter demo on first visit (skipped for reduced motion or as soon as the user interacts).
  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);
  const demoRef = useRef<{ started: boolean; cancelled: boolean; finished: boolean }>({ started: false, cancelled: false, finished: false });
  useEffect(() => {
    const d = demoRef.current;
    if (!hydrated || !corpus || d.started || d.cancelled || d.finished) return;
    d.started = true;
    const ex = EXAMPLES[0]!;
    if (reduce) {
      const id = setTimeout(() => {
        d.finished = true;
        setText(ex);
        submitRef.current(ex);
      }, 0);
      return () => {
        clearTimeout(id);
        if (!d.finished) d.started = false;
      };
    }
    let i = 0;
    let fire: ReturnType<typeof setTimeout> | undefined;
    const id = setInterval(() => {
      if (d.cancelled) {
        clearInterval(id);
        return;
      }
      i += 2;
      setText(ex.slice(0, i));
      if (i >= ex.length) {
        clearInterval(id);
        d.finished = true;
        fire = setTimeout(() => submitRef.current(ex), 180);
      }
    }, 24);
    return () => {
      clearInterval(id);
      if (fire) clearTimeout(fire);
      if (!d.finished) d.started = false;
    };
  }, [hydrated, corpus, reduce]);

  const cancelDemo = () => {
    if (!demoRef.current.finished) {
      demoRef.current.cancelled = true;
    }
  };

  // auto-grow textarea
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${el.scrollHeight}px`;
  }, [text]);

  const highlighted = useMemo(() => {
    if (!parsed) return text;
    const out: React.ReactNode[] = [];
    let at = 0;
    parsed.tokens.forEach((tk, i) => {
      if (tk.start > at) out.push(text.slice(at, tk.start));
      out.push(
        <mark key={i} className={cn("rounded-[5px] text-transparent underline decoration-2 underline-offset-[6px]", ROLE_STYLE[tk.role])}>
          {text.slice(tk.start, tk.end)}
        </mark>,
      );
      at = tk.end;
    });
    out.push(text.slice(at));
    return out;
  }, [parsed, text]);

  const result = useMemo(() => (submitted && corpus ? assembleBlueprint(parseGoal(submitted, today), corpus, { today }) : null), [submitted, corpus, today]);

  return (
    <div className="space-y-6">
      <div className="mx-auto max-w-[920px]">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="group border-border bg-card focus-within:border-primary/50 relative rounded-[22px] border p-2 shadow-[var(--shadow-lift)] transition-colors focus-within:shadow-[0_0_0_4px_color-mix(in_oklch,var(--primary)_14%,transparent),var(--shadow-lift)]"
        >
          <div className="flex items-start gap-2">
            <Wand2 size={20} className="text-primary ms-3 mt-[17px] shrink-0" aria-hidden />
            <div className="relative min-w-0 flex-1">
              <div aria-hidden className="pointer-events-none absolute inset-0 px-2 py-3.5 text-[17px] leading-[1.55] break-words whitespace-pre-wrap sm:text-[19px]">
                {highlighted}
              </div>
              <textarea
                ref={inputRef}
                rows={1}
                value={text}
                onChange={(e) => {
                  cancelDemo();
                  setText(e.target.value.replace(/\n/g, " "));
                }}
                onFocus={cancelDemo}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    submit();
                  }
                }}
                placeholder={t("hero.placeholder")}
                aria-label="Describe your situation and goal"
                spellCheck={false}
                className="caret-primary text-foreground placeholder:text-muted-foreground/70 relative block w-full resize-none overflow-hidden bg-transparent px-2 py-3.5 text-[17px] leading-[1.55] outline-none sm:text-[19px]"
              />
            </div>
            <Button type="submit" size="lg" className="mt-1 me-1 shrink-0 rounded-2xl" disabled={!text.trim() || !corpus} aria-label={t("hero.parse")}>
              <span className="hidden sm:inline">{t("hero.parse")}</span>
              <ArrowRight size={17} className="rtl:rotate-180" />
            </Button>
          </div>
          <ParsedChips parsed={parsed} locale={locale} elapsed={elapsed} />
        </form>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <span className="text-muted-foreground text-[12.5px]">{t("hero.try")}:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                cancelDemo();
                setText(ex);
                submit(ex);
              }}
              className="border-border bg-card/70 text-muted-foreground hover:text-foreground hover:border-primary/40 rounded-full border px-3 py-1 text-[12.5px] transition-colors"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {corpusState.status === "error" && (
          <motion.p key="err" className="text-critical text-center text-[13px]">
            Could not load the corpus ({corpusState.error}).
          </motion.p>
        )}
        {result && corpus && submitted && (
          <motion.div key={submitted} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {result.workflows.length > 0 ? (
              <BlueprintView goalText={submitted} corpus={corpus} today={today} />
            ) : result.xray ? (
              <XrayRoute pack={result.xray} />
            ) : (
              <NoMatch />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ParsedChips({ parsed, locale, elapsed }: { parsed: ReturnType<typeof parseGoal> | null; locale: string; elapsed: number | null }) {
  const { t } = useI18n();
  const chips: { key: string; icon: React.ReactNode; label: string; value: React.ReactNode; tone: "primary" | "verified" | "caution" | "neutral" | "critical" }[] = [];
  if (parsed?.origin) chips.push({ key: "o", icon: <MapPin size={12} />, label: t("hero.origin"), value: <><CodeBadge code={parsed.origin.code} /> {parsed.origin.name}</>, tone: "primary" });
  if (parsed?.location && parsed.location.city) chips.push({ key: "l", icon: <MapPin size={12} />, label: "In", value: parsed.location.city.replace(/\b\w/g, (c) => c.toUpperCase()), tone: "primary" });
  if (parsed?.destination && parsed.destination.code !== parsed.origin?.code) chips.push({ key: "d", icon: <Flag size={12} />, label: t("hero.destination"), value: <><CodeBadge code={parsed.destination.code} /> {parsed.destination.name}</>, tone: "verified" });
  if (parsed?.level) chips.push({ key: "lv", icon: <GraduationCap size={12} />, label: t("hero.goal"), value: parsed.level === "master" ? "Master's" : parsed.level === "phd" ? "PhD" : "Bachelor's", tone: "caution" });
  const otherIntents = parsed?.intents.filter((i) => !["masters", "phd", "study_abroad", "scholarship"].includes(i)) ?? [];
  for (const i of otherIntents) chips.push({ key: `i-${i}`, icon: <Sparkles size={12} />, label: t("hero.goal"), value: i.replace(/_/g, " "), tone: "caution" });
  if (parsed?.funding) chips.push({ key: "f", icon: <Wallet size={12} />, label: t("hero.funding"), value: parsed.funding === "full" ? "fully funded" : "partial", tone: "verified" });
  if (parsed?.field) chips.push({ key: "fi", icon: <GraduationCap size={12} />, label: t("hero.field"), value: parsed.field, tone: "neutral" });
  if (parsed?.money) chips.push({ key: "m", icon: <Wallet size={12} />, label: "Amount", value: new Intl.NumberFormat(locale, { style: "currency", currency: parsed.money.currency, maximumFractionDigits: 0 }).format(parsed.money.amount), tone: "caution" });
  if (parsed?.targetDate) chips.push({ key: "t", icon: <CalendarDays size={12} />, label: t("hero.deadline"), value: formatHuman(parsed.targetDate, locale), tone: "critical" });

  return (
    <div className="flex min-h-9 flex-wrap items-center gap-1.5 px-3 pt-1 pb-1.5">
      <AnimatePresence initial={false} mode="popLayout">
        {chips.map((c) => (
          <motion.span key={c.key} layout initial={{ opacity: 0, scale: 0.8, y: 4 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.85 }} transition={{ type: "spring", stiffness: 600, damping: 32 }}>
            <Pill tone={c.tone} className="gap-1">
              {c.icon}
              <span className="text-muted-foreground font-normal">{c.label}</span> {c.value}
            </Pill>
          </motion.span>
        ))}
      </AnimatePresence>
      <span className="text-muted-foreground ms-auto hidden items-center gap-2 text-[11.5px] sm:flex">
        {elapsed !== null && <span className="pill-mono">{t("hero.parsedIn", { ms: elapsed < 1 ? elapsed.toFixed(2) : elapsed.toFixed(1) })}</span>}
        <span className="flex items-center gap-1"><CornerDownLeft size={12} /> Enter</span>
      </span>
    </div>
  );
}

function XrayRoute({ pack }: { pack: string }) {
  return (
    <Card className="mx-auto max-w-[920px] p-6 text-center">
      <ScanSearch className="text-primary mx-auto" size={28} />
      <h2 className="mt-3 text-[20px] font-semibold">This one needs your document, not a timeline.</h2>
      <p className="text-muted-foreground mx-auto mt-2 max-w-xl text-[14px]">
        Drop the contract into the Document X-Ray. It is scanned in a Web Worker on this device against deterministic red-flag rules; nothing is uploaded.
      </p>
      <Link href={`/xray/?pack=${pack}`} className="bg-primary text-primary-foreground mt-4 inline-flex h-10 items-center gap-2 rounded-xl px-4 text-[14px] font-medium shadow-[var(--shadow-elevated)]">
        Open the X-Ray ({pack.replace(/_/g, " ")} rules) <ArrowRight size={15} className="rtl:rotate-180" />
      </Link>
    </Card>
  );
}

function NoMatch() {
  const { t } = useI18n();
  return (
    <Card className="mx-auto max-w-[920px] p-6 text-center">
      <p className="text-muted-foreground text-[14px]">{t("hero.noMatch")}</p>
      <Link href="/workflows/" className="text-primary mt-3 inline-flex items-center gap-1 text-[13.5px] font-medium hover:underline">
        {t("nav.workflows")} <ArrowRight size={14} className="rtl:rotate-180" />
      </Link>
    </Card>
  );
}
