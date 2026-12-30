"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Check, ClipboardCopy, Download, Printer, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import type { Corpus, LetterField, LetterTemplate } from "@clearpath/schemas";
import { todayIso } from "@clearpath/dag-engine";
import { letterLocale, letterSchema, renderLetter, type LetterValues } from "@clearpath/synthesizer";
import { Button, Card, Pill } from "@/components/ui/primitives";
import { useT } from "@/i18n/provider";
import { useHydrated } from "@/hooks/use-hydrated";
import { useLocalState } from "@/lib/local-store";
import { SignaturePad } from "./signature-pad";

function useQr(urls: string[]) {
  const [svgs, setSvgs] = useState<Record<string, string>>({});
  const key = urls.join("|");
  useEffect(() => {
    let cancelled = false;
    void import("qrcode").then(async (QR) => {
      const out: Record<string, string> = {};
      for (const u of key.split("|").filter(Boolean)) out[u] = await QR.toString(u, { type: "svg", margin: 0, width: 64 });
      if (!cancelled) setSvgs(out);
    });
    return () => {
      cancelled = true;
    };
  }, [key]);
  return svgs;
}

export function LetterStudio({ template, sources, ledger }: { template: LetterTemplate; sources: Corpus["sources"]; ledger: Corpus["ledger"] }) {
  const t = useT();
  const today = useSyncExternalStore(() => () => {}, () => todayIso(), () => "2026-01-01");
  const [draft, setDraft] = useLocalState<LetterValues>(`letter.${template.id}`, {});
  const schema = useMemo(() => letterSchema(template.fields), [template]);
  // the schema is generated from the template at runtime, so the resolver is typed as a generic record
  const resolver = useMemo(() => zodResolver(schema as never) as unknown as Resolver<Record<string, unknown>>, [schema]);
  const form = useForm<Record<string, unknown>>({ resolver, defaultValues: draft as Record<string, unknown>, mode: "onBlur" });
  const values = useWatch({ control: form.control }) as LetterValues;
  const [signature, setSignature] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [validated, setValidated] = useState(false);

  // Restore the saved draft once after hydration (the prerendered form starts empty), and only then
  // start autosaving, so an empty initial render can never overwrite a saved draft.
  const hydrated = useHydrated();
  const restored = useRef(false);
  useEffect(() => {
    if (!hydrated || restored.current) return;
    restored.current = true;
    form.reset(draft as Record<string, unknown>);
  }, [hydrated, draft, form]);
  useEffect(() => {
    if (!restored.current) return;
    const id = setTimeout(() => setDraft(values), 300);
    return () => clearTimeout(id);
  }, [values, setDraft]);

  const text = renderLetter(template, values, { today, locale: letterLocale(template) });
  const cited = template.citations.map((c) => ({ ...c, source: sources.find((s) => s.id === c.source_id)! })).filter((c) => c.source);
  const qrs = useQr(cited.map((c) => c.source.url));

  const finish = form.handleSubmit(
    () => setValidated(true),
    () => setValidated(false),
  );

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <Card className="no-print h-fit space-y-4 p-5">
        <div className="flex flex-wrap gap-1.5">
          {template.jurisdictions.map((j) => (
            <span key={j} className="pill-mono">{j}</span>
          ))}
          <Pill tone="neutral">{template.category}</Pill>
        </div>
        <p className="text-muted-foreground text-[13px] leading-relaxed">{template.when_to_use}</p>
        <form onSubmit={finish} className="space-y-3.5" noValidate>
          {template.fields.map((f) => (
            <FieldInput key={f.id} f={f} register={form.register} error={form.formState.errors[f.id]?.message as string | undefined} />
          ))}
          <SignaturePad label={t("letters.sign")} onChange={setSignature} />
          <Button type="submit" className="w-full">
            {validated ? <Check size={15} /> : <ShieldCheck size={15} />} {validated ? "All fields valid" : "Check my letter"}
          </Button>
        </form>
      </Card>

      <div className="space-y-3 lg:sticky lg:top-20 lg:self-start">
        <div className="no-print flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() =>
              void navigator.clipboard?.writeText(text).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1400);
              })
            }
          >
            {copied ? <Check size={14} /> : <ClipboardCopy size={14} />} {t("letters.copy")}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer size={14} /> {t("letters.print")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
              const a = document.createElement("a");
              a.href = url;
              a.download = `${template.id}.txt`;
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1500);
            }}
          >
            <Download size={14} /> .txt
          </Button>
        </div>
        <article id="letter-paper" aria-label={t("letters.preview")} className="border-border relative rounded-2xl border bg-white p-8 text-[14px] leading-[1.7] text-slate-900 shadow-[var(--shadow-lift)] sm:p-12 print:rounded-none print:border-0 print:p-0 print:shadow-none">
          <div className="font-serif whitespace-pre-wrap">{text}</div>
          {signature && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={signature} alt="Your signature" className="mt-2 h-16 w-auto" />
          )}
          {cited.length > 0 && (
            <footer className="mt-10 border-t border-slate-200 pt-4">
              <div className="mb-2 text-[10.5px] font-semibold tracking-widest text-slate-500 uppercase">Sources (scan to verify)</div>
              <ul className="flex flex-wrap gap-4">
                {cited.map((c) => (
                  <li key={c.source_id} className="flex max-w-[280px] items-start gap-2">
                    <span className="size-16 shrink-0 [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qrs[c.source.url] ?? "" }} aria-label={`QR code for ${c.source.url}`} />
                    <span className="text-[10.5px] leading-snug text-slate-600">
                      <span className="block font-semibold text-slate-800">{c.label}</span>
                      <span className="block break-all">{c.source.url}</span>
                      <span className="block font-mono">verified {ledger[c.source_id]?.retrieved_at.slice(0, 10)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </footer>
          )}
        </article>
        <p className="no-print text-muted-foreground text-[12px]">{template.disclaimer}</p>
      </div>
    </div>
  );
}

function FieldInput({ f, register, error }: { f: LetterField; register: ReturnType<typeof useForm<Record<string, unknown>>>["register"]; error?: string }) {
  const id = `f-${f.id}`;
  const cls = "border-border bg-card mt-1 w-full rounded-xl border px-3 text-[13.5px] aria-[invalid=true]:border-critical";
  return (
    <div>
      <label htmlFor={id} className="text-[13px] font-medium">
        {f.label} {!f.required && <span className="text-muted-foreground font-normal">(optional)</span>}
      </label>
      {f.type === "textarea" ? (
        <textarea id={id} rows={3} placeholder={f.placeholder} aria-invalid={!!error} {...register(f.id)} className={`${cls} py-2`} />
      ) : f.type === "select" ? (
        <select id={id} aria-invalid={!!error} {...register(f.id)} className={`${cls} h-9`} defaultValue="">
          <option value="" disabled>
            Choose…
          </option>
          {f.options?.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      ) : (
        <input id={id} type={f.type === "money" || f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "email" ? "email" : "text"} step={f.type === "money" ? "0.01" : undefined} placeholder={f.placeholder} aria-invalid={!!error} {...register(f.id)} className={`${cls} h-9`} />
      )}
      {f.help && <p className="text-muted-foreground mt-1 text-[11.5px]">{f.help}</p>}
      {error && <p className="text-critical mt-1 text-[12px]">{error}</p>}
    </div>
  );
}
