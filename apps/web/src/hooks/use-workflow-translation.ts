"use client";

import type { WorkflowTranslation } from "@clearpath/schemas";
import { useI18n } from "@/i18n/provider";
import { translationLoader } from "@/lib/corpus-client";

/** Build-time translation of a workflow's plain-language registers for the active locale (if any). */
export function useWorkflowTranslation(workflowId: string | undefined): WorkflowTranslation | undefined {
  const { locale } = useI18n();
  const state = translationLoader.use();
  if (!workflowId || locale === "en") return undefined;
  return state.data?.translations.find((t) => t.workflow_id === workflowId && t.locale === locale);
}

/** All translations for the active locale, keyed "workflow:step" -> title. */
export function useStepTitleMap(): Map<string, string> | undefined {
  const { locale } = useI18n();
  const state = translationLoader.use();
  if (locale === "en" || !state.data) return undefined;
  const m = new Map<string, string>();
  for (const t of state.data.translations) if (t.locale === locale) for (const [sid, s] of Object.entries(t.steps)) m.set(`${t.workflow_id}:${sid}`, s.title);
  return m;
}
