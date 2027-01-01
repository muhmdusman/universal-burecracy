"use client";

import { AnimatePresence, motion } from "motion/react";
import type { Corpus, Evidence, Registers } from "@clearpath/schemas";
import type { Register } from "@clearpath/schemas";
import { SegmentedTabs } from "@/components/ui/primitives";
import { useT } from "@/i18n/provider";
import { useLocalState } from "@/lib/local-store";

export function useRegister() {
  return useLocalState<Register>("register", "eli15");
}

export function RegisterSwitch({ className }: { className?: string }) {
  const t = useT();
  const [reg, setReg] = useRegister();
  return (
    <SegmentedTabs
      className={className}
      ariaLabel={t("register.label")}
      idPrefix="register"
      size="sm"
      value={reg}
      onChange={setReg}
      items={[
        { id: "eli15", label: t("register.eli15") },
        { id: "standard", label: t("register.standard") },
        { id: "official", label: t("register.official") },
      ]}
    />
  );
}

/** Renders one of three registers with a soft cross-fade. Official = verbatim evidence quotes. */
export function RegisterText({ text, evidence, corpus, translated }: { text: Registers; evidence: Evidence[]; corpus: Corpus; translated?: Partial<Registers> & { machine?: boolean } }) {
  const t = useT();
  const [reg] = useRegister();
  const src = new Map(corpus.sources.map((s) => [s.id, s]));
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={reg} initial={{ opacity: 0, y: 4, filter: "blur(2px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -4, filter: "blur(2px)" }} transition={{ duration: 0.18 }}>
        {reg === "official" ? (
          <div className="space-y-2">
            {evidence.map((e, i) => (
              <blockquote key={i} lang={src.get(e.source_id)?.language} className="border-primary/50 border-s-2 ps-3 text-[14px] leading-relaxed">
                “{e.quote}”<span className="text-muted-foreground block text-[11.5px]">{src.get(e.source_id)?.publisher}</span>
              </blockquote>
            ))}
          </div>
        ) : (
          <div>
            <p className="text-[14.5px] leading-relaxed">{(reg === "eli15" ? translated?.eli15 : translated?.standard) ?? text[reg]}</p>
            {translated?.machine && <p className="text-muted-foreground mt-1.5 text-[11.5px]">{t("register.machineTranslated")}</p>}
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
