/**
 * @clearpath/schemas
 *
 * Single source of truth for every artifact in the ClearPath civic graph.
 * Rule: nothing reaches the UI unless it parses here, and every official
 * claim carries at least one Evidence item (source + verbatim quote).
 */
import { z } from "zod";

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */

export const Slug = z
  .string()
  .min(2)
  .max(96)
  .regex(/^[a-z0-9]+(?:[-_.][a-z0-9]+)*$/, "lowercase slug (a-z, 0-9, -, _, .)");

export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD");
export const IsoDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/);

/** ISO 3166-1 alpha-2, plus "EU", "SCHENGEN" and "*" (any). */
export const Jurisdiction = z.string().regex(/^(\*|EU|SCHENGEN|[A-Z]{2})(-[A-Z0-9]{1,3})?$/, "ISO alpha-2, EU, SCHENGEN, *, or subdivision like GB-ENG");

export const Locale = z.enum(["en", "ur", "ar", "es", "fr", "tr", "de", "zh", "pt", "hi"]);
export type Locale = z.infer<typeof Locale>;
export const RTL_LOCALES: readonly Locale[] = ["ur", "ar"] as const;

export const Currency = z.string().regex(/^[A-Z]{3}$/, "ISO 4217");

export const Money = z.object({
  amount: z.number().nonnegative(),
  currency: Currency,
});
export type Money = z.infer<typeof Money>;

export const MoneyRange = z
  .object({
    min: z.number().nonnegative(),
    max: z.number().nonnegative(),
    currency: Currency,
  })
  .refine((m) => m.max >= m.min, { message: "max must be >= min" });
export type MoneyRange = z.infer<typeof MoneyRange>;

/** Whether a statement comes from an official publisher or applicant experience. */
export const Basis = z.enum(["official", "community_tip", "estimate"]);
export type Basis = z.infer<typeof Basis>;

export const Severity = z.enum(["critical", "high", "medium", "low", "info"]);
export type Severity = z.infer<typeof Severity>;

/* ------------------------------------------------------------------ */
/* Sources & evidence                                                  */
/* ------------------------------------------------------------------ */

export const SourceKind = z.enum(["official", "community_tip"]);

export const Source = z.object({
  id: Slug,
  url: z.url(),
  title: z.string().min(3),
  publisher: z.string().min(2),
  kind: SourceKind,
  format: z.enum(["html", "pdf"]),
  jurisdiction: Jurisdiction.optional(),
  language: z.string().min(2).max(8),
  /** Optional mirror tried when the canonical URL blocks automated fetches. */
  mirrors: z.array(z.url()).optional(),
  notes: z.string().optional(),
});
export type Source = z.infer<typeof Source>;

/** Evidence quotes stay short (<= 30 words): enough to verify, never a wholesale copy of the source. */
export const MAX_QUOTE_WORDS = 30;

export const Evidence = z.object({
  source_id: Slug,
  /** Verbatim text that must be found (after whitespace/quote normalisation) in the fetched source. */
  quote: z
    .string()
    .min(12)
    .max(400)
    .refine((q) => q.trim().split(/\s+/).length <= MAX_QUOTE_WORDS, { message: `quotes must be <= ${MAX_QUOTE_WORDS} words` }),
  locator: z.string().max(200).optional(),
});
export type Evidence = z.infer<typeof Evidence>;

export const VerificationStatus = z.enum([
  "verified",
  "quote_mismatch",
  "bot_blocked_manual_check",
  "unreachable",
  "pending",
]);
export type VerificationStatus = z.infer<typeof VerificationStatus>;

export const LedgerEntry = z.object({
  source_id: Slug,
  url: z.url(),
  final_url: z.string().nullable().optional(),
  http_status: z.number().int(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/).nullable(),
  text_sha256: z.string().regex(/^[a-f0-9]{64}$/).nullable().optional(),
  retrieved_at: IsoDateTime,
  bytes: z.number().int().nonnegative(),
  content_type: z.string().nullable().optional(),
  fetch_method: z.string(),
  verification_status: VerificationStatus,
  confidence: z.number().min(0).max(1),
  quotes_checked: z.number().int().nonnegative(),
  quotes_verified: z.number().int().nonnegative(),
  verified_quotes: z.array(z.string()).default([]),
  failures: z.array(z.object({ quote: z.string(), where: z.string() })).default([]),
});
export type LedgerEntry = z.infer<typeof LedgerEntry>;

export const SourcesLedger = z.object({
  generated_at: IsoDateTime,
  entries: z.array(LedgerEntry),
});
export type SourcesLedger = z.infer<typeof SourcesLedger>;

/* ------------------------------------------------------------------ */
/* Plain-language registers                                            */
/* ------------------------------------------------------------------ */

/** ELI15 + Standard are compiled prose. "Official" is always the verbatim evidence quote. */
export const Registers = z.object({
  eli15: z.string().min(8),
  standard: z.string().min(8),
});
export type Registers = z.infer<typeof Registers>;

export const Register = z.enum(["eli15", "standard", "official"]);
export type Register = z.infer<typeof Register>;

/* ------------------------------------------------------------------ */
/* Workflows (the DAG building blocks)                                 */
/* ------------------------------------------------------------------ */

export const StepKind = z.enum([
  "document",
  "application",
  "appointment",
  "payment",
  "wait",
  "travel",
  "registration",
  "decision",
  "dispute",
]);
export type StepKind = z.infer<typeof StepKind>;

export const Duration = z
  .object({
    min: z.number().nonnegative(),
    typical: z.number().nonnegative(),
    max: z.number().nonnegative(),
  })
  .refine((d) => d.min <= d.typical && d.typical <= d.max, { message: "min <= typical <= max" });
export type Duration = z.infer<typeof Duration>;

export const CommunityTip = z.object({
  text: z.string().min(10),
  /** community tips are labelled, never mixed with official rules */
  kind: z.literal("community_tip"),
  source_id: Slug.optional(),
});
export type CommunityTip = z.infer<typeof CommunityTip>;

/** A document a step produces and how long it stays acceptable. */
export const DocumentSpec = z.object({
  id: Slug,
  name: z.string().min(2),
  /** Maximum age accepted by the consuming authority, in days (e.g. 90 for "not older than 3 months"). */
  max_age_days: z.number().int().positive().optional(),
  /** Hard expiry independent of consumer (e.g. passport validity). */
  validity_days: z.number().int().positive().optional(),
  evidence: z.array(Evidence).optional(),
});
export type DocumentSpec = z.infer<typeof DocumentSpec>;

export const DocConsumption = z.object({
  doc_id: Slug,
  /** Overrides DocumentSpec.max_age_days for this consumer. */
  max_age_days: z.number().int().positive().optional(),
});

export const Step = z.object({
  id: Slug,
  title: z.string().min(3),
  kind: StepKind,
  text: Registers,
  /** Step ids in the same workflow, or "workflow-id:step-id" for cross-workflow edges. */
  depends_on: z.array(z.string().min(2)).default([]),
  duration_days: Duration,
  duration_basis: Basis,
  duration_evidence: z.array(Evidence).optional(),
  produces: z.array(Slug).default([]),
  consumes: z.array(DocConsumption).default([]),
  evidence: z.array(Evidence).min(1, "every published step needs >= 1 evidence item"),
  tips: z.array(CommunityTip).default([]),
  cost_ids: z.array(Slug).default([]),
  portal: z.object({ name: z.string(), url: z.url(), simulator_id: Slug.optional() }).optional(),
  optional: z.boolean().default(false),
  /** Free-form lane label for the constellation (e.g. "documents", "funding", "visa"). */
  lane: z.string().min(2).max(24),
  /** Official hard deadline for finishing this step. Binds only plans whose target falls in `intake`. */
  deadline: z
    .object({
      date: IsoDate,
      label: z.string().min(4),
      cycle_year: z.string().min(4),
      intake: z.object({ from: IsoDate, to: IsoDate }),
      evidence: z.array(Evidence).min(1),
    })
    .optional(),
  /** Cannot start earlier than this many days before the plan's target (e.g. "apply at most 6 months before the course"). */
  opens_days_before_target: z.number().int().positive().optional(),
  /** Conditional DAG: keep this step only for these destinations (pruned otherwise, edges bridged). */
  only_for_destinations: z.array(Jurisdiction).optional(),
  /** Conditional DAG: drop this step for these destinations. */
  not_for_destinations: z.array(Jurisdiction).optional(),
});
export type Step = z.infer<typeof Step>;

export const Fact = z.object({
  id: Slug,
  label: z.string().min(3),
  kind: z.enum(["fee", "amount", "duration", "validity", "deadline", "count", "threshold", "rule"]),
  value: z.union([z.number(), z.string()]),
  unit: z.string().min(1).max(24),
  varies_by_cycle: z.boolean().default(false),
  cycle_year: z.string().optional(),
  evidence: z.array(Evidence).min(1),
});
export type Fact = z.infer<typeof Fact>;

export const CostCategory = z.enum([
  "official_fee",
  "proof_of_funds",
  "translation",
  "apostille_legalisation",
  "notarisation",
  "courier",
  "biometrics",
  "insurance",
  "travel",
  "deposit",
  "living",
  "testing",
  "service_fee",
]);
export type CostCategory = z.infer<typeof CostCategory>;

export const CostItem = z
  .object({
    id: Slug,
    label: z.string().min(3),
    category: CostCategory,
    /** Omitted when an official source confirms the cost exists but not its amount (shown as "varies"). */
    amount: MoneyRange.optional(),
    basis: Basis,
    /** Money that is parked (e.g. blocked account) rather than spent. */
    locked_funds: z.boolean().default(false),
    refundable: z.boolean().default(false),
    per: z.enum(["once", "per_document", "per_month", "per_year", "per_application"]).default("once"),
    /** Only charged in some branches (e.g. a release letter if you abandon the visa). */
    conditional: z.boolean().default(false),
    note: z.string().optional(),
    evidence: z.array(Evidence).default([]),
  })
  .refine((c) => c.basis !== "official" || c.evidence.length > 0, {
    message: "official cost items need evidence",
  })
  .refine((c) => c.amount !== undefined || c.evidence.length > 0, {
    message: "unquantified costs must cite a source confirming the cost exists",
  });
export type CostItem = z.infer<typeof CostItem>;

export const WorkflowCategory = z.enum([
  "scholarship",
  "admission",
  "visa",
  "documents",
  "housing",
  "work",
  "finance",
  "legal",
  "health",
  "travel",
  "consumer",
]);
export type WorkflowCategory = z.infer<typeof WorkflowCategory>;

export const Workflow = z.object({
  id: Slug,
  title: z.string().min(3),
  category: WorkflowCategory,
  summary: Registers,
  /** Where the process happens (authority jurisdictions). */
  jurisdictions: z.array(Jurisdiction).min(1),
  /** Origin countries this corridor applies to ("*" = any). */
  origins: z.array(Jurisdiction).min(1),
  /** Destination country for the user's goal. */
  destinations: z.array(Jurisdiction).min(1),
  /** Keywords the deterministic synthesizer uses to match goals. */
  intents: z.array(z.string().min(2)).min(1),
  /** A sentence the synthesizer turns into this workflow's plan ("Plan this" buttons). */
  example_goal: z.string().min(8).optional(),
  tags: z.array(z.string()).default([]),
  cycle: z
    .object({
      varies_by_cycle: z.boolean(),
      cycle_year: z.string().optional(),
      note: z.string().optional(),
      /** Application status for `cycle_year`, backed by a verbatim quote when closed/open. */
      status: z.enum(["open", "closed", "rolling", "unknown"]).optional(),
      status_evidence: z.array(Evidence).optional(),
      /** Intake dates served by `cycle_year` (plans targeting these dates are affected by `status`). */
      intake: z.object({ from: IsoDate, to: IsoDate }).optional(),
      /** Origins the status was verified for (e.g. a country page); omitted = all origins. */
      status_origins: z.array(Jurisdiction).optional(),
    })
    .refine((c) => c.status !== "closed" || (c.status_evidence?.length && c.intake), { message: "a closed cycle needs status_evidence and intake" })
    .optional(),
  last_verified: IsoDate,
  official_portal: z.object({ name: z.string(), url: z.url() }).optional(),
  documents: z.array(DocumentSpec).default([]),
  steps: z.array(Step).min(1),
  facts: z.array(Fact).default([]),
  costs: z.array(CostItem).default([]),
  /** Other workflows this one builds on (e.g. visa depends on admission). */
  requires_workflows: z.array(Slug).default([]),
  /**
   * Mutually exclusive routes to the same outcome (e.g. job-seeker visa vs Blue Card). The planner keeps the
   * best match and offers the others, so one plan never schedules two competing visas.
   */
  alternatives: z.array(Slug).default([]),
  disclaimer: z.string().optional(),
});
export type Workflow = z.infer<typeof Workflow>;

/* ------------------------------------------------------------------ */
/* Opportunities (scholarships, exchanges, grants)                     */
/* ------------------------------------------------------------------ */

export const StudyLevel = z.enum(["bachelor", "master", "phd", "postdoc", "short_course", "any"]);

export const Opportunity = z.object({
  id: Slug,
  name: z.string().min(3),
  provider: z.string().min(2),
  kind: z.enum(["scholarship", "exchange", "grant", "fellowship", "loan"]),
  destinations: z.array(Jurisdiction).min(1),
  eligible_origins: z.array(Jurisdiction).min(1),
  levels: z.array(StudyLevel).min(1),
  funding: z.enum(["full", "partial", "tuition_only", "stipend_only", "varies"]),
  summary: Registers,
  coverage: z.array(z.object({ label: z.string(), value: z.string(), evidence: z.array(Evidence).min(1) })).default([]),
  deadline: z.object({
    date: IsoDate.optional(),
    varies_by_cycle: z.boolean(),
    cycle_year: z.string().optional(),
    note: z.string(),
    evidence: z.array(Evidence).default([]),
  }),
  url: z.url(),
  workflow_id: Slug.optional(),
  evidence: z.array(Evidence).min(1),
  last_verified: IsoDate,
});
export type Opportunity = z.infer<typeof Opportunity>;

/* ------------------------------------------------------------------ */
/* Pre-flight (rejection risk) rules                                   */
/* ------------------------------------------------------------------ */

export type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition }
  | { var: string; op: "eq" | "neq" | "lt" | "lte" | "gt" | "gte" | "in" | "truthy" | "falsy"; value?: unknown };

export const Condition: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.object({ all: z.array(Condition).min(1) }),
    z.object({ any: z.array(Condition).min(1) }),
    z.object({ not: Condition }),
    z.object({
      var: z.string().min(1),
      op: z.enum(["eq", "neq", "lt", "lte", "gt", "gte", "in", "truthy", "falsy"]),
      value: z.unknown().optional(),
    }),
  ]),
);

export const ProfileVariable = z.object({
  id: Slug,
  label: z.string().min(2),
  help: z.string().optional(),
  type: z.enum(["boolean", "enum", "number"]),
  options: z.array(z.object({ value: z.string(), label: z.string() })).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().optional(),
  unit: z.string().optional(),
  default: z.union([z.boolean(), z.string(), z.number()]),
});
export type ProfileVariable = z.infer<typeof ProfileVariable>;

export const RiskRule = z
  .object({
    id: Slug,
    title: z.string().min(4),
    severity: Severity,
    when: Condition,
    explanation: z.string().min(10),
    remediation: z.array(z.string().min(5)).min(1),
    basis: Basis,
    evidence: z.array(Evidence).default([]),
    /** weight added to the 0-100 risk score when triggered */
    weight: z.number().min(0).max(100),
  })
  .refine((r) => r.basis !== "official" || r.evidence.length > 0, { message: "official rules need evidence" });
export type RiskRule = z.infer<typeof RiskRule>;

export const PreflightPack = z.object({
  id: Slug,
  workflow_id: Slug,
  title: z.string(),
  variables: z.array(ProfileVariable).min(1),
  rules: z.array(RiskRule).min(1),
  last_verified: IsoDate,
});
export type PreflightPack = z.infer<typeof PreflightPack>;

/* ------------------------------------------------------------------ */
/* Contradictions                                                      */
/* ------------------------------------------------------------------ */

export const Contradiction = z.object({
  id: Slug,
  topic: z.string().min(4),
  attribute: z.string().min(2),
  workflow_ids: z.array(Slug).min(1),
  severity: Severity,
  sides: z
    .array(
      z.object({
        source_id: Slug,
        quote: z.string().min(8),
        normalized_value: z.string(),
        locator: z.string().optional(),
      }),
    )
    .min(2),
  analysis: z.string().min(10),
  stricter_path: z.string().min(10),
  status: z.enum(["open", "explained", "resolved"]),
  detected_at: IsoDate,
  last_checked: IsoDate,
  clarification_email: z.object({ to: z.string().optional(), subject: z.string(), body: z.string() }),
});
export type Contradiction = z.infer<typeof Contradiction>;

/* ------------------------------------------------------------------ */
/* Red-flag clause scanner rules                                       */
/* ------------------------------------------------------------------ */

export const RedFlagPackId = z.enum([
  "lease",
  "freelance",
  "job_offer",
  "scholarship_bond",
  "insurance_denial",
  "medical_bill",
]);
export type RedFlagPackId = z.infer<typeof RedFlagPackId>;

export const PatternSpec = z.object({
  /** JavaScript RegExp source; compiled with flags "giu" unless overridden. */
  re: z.string().min(2),
  flags: z.string().regex(/^[gimsuy]*$/).optional(),
});

export const RedFlagRule = z
  .object({
    id: Slug,
    pack: RedFlagPackId,
    title: z.string().min(4),
    severity: Severity,
    /** presence: flag when a pattern matches. absence: flag when no pattern matches anywhere. */
    mode: z.enum(["presence", "absence"]),
    patterns: z.array(PatternSpec).min(1),
    /** If any of these match within window_chars of a hit, suppress the hit. */
    unless: z.array(PatternSpec).default([]),
    /** Absence rules only fire when one of these is present (e.g. "deposit" before "deposit protection missing"). */
    requires: z.array(PatternSpec).default([]),
    /** Built-in structural checks that regexes cannot express. */
    special: z.enum(["duplicate_line_items"]).optional(),
    window_chars: z.number().int().positive().max(2000).default(240),
    explanation: z.string().min(10),
    pushback: z.string().min(10),
    jurisdictions: z.array(Jurisdiction).default(["*"]),
    basis: z.enum(["law", "official_guidance", "practice_guideline"]),
    evidence: z.array(Evidence).default([]),
  })
  .refine((r) => r.basis === "practice_guideline" || r.evidence.length > 0, {
    message: "law/official_guidance rules need evidence",
  });
export type RedFlagRule = z.infer<typeof RedFlagRule>;

export const RedFlagPack = z.object({
  id: RedFlagPackId,
  title: z.string(),
  description: z.string(),
  detect: z.array(PatternSpec).min(1),
  rules: z.array(RedFlagRule).min(1),
  /** Fictional sample document for the "load a sample" button (clearly labelled in the UI). */
  sample: z.string().min(80).optional(),
  last_reviewed: IsoDate,
});
export type RedFlagPack = z.infer<typeof RedFlagPack>;

/* ------------------------------------------------------------------ */
/* Letter studio templates                                             */
/* ------------------------------------------------------------------ */

export const LetterField = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_]*$/),
  label: z.string(),
  type: z.enum(["text", "textarea", "date", "money", "email", "select", "number"]),
  required: z.boolean().default(true),
  placeholder: z.string().optional(),
  help: z.string().optional(),
  options: z.array(z.string()).optional(),
  max_length: z.number().int().positive().optional(),
});
export type LetterField = z.infer<typeof LetterField>;

export const LetterTemplate = z.object({
  id: Slug,
  title: z.string(),
  category: WorkflowCategory,
  jurisdictions: z.array(Jurisdiction).min(1),
  description: z.string(),
  when_to_use: z.string(),
  fields: z.array(LetterField).min(1),
  /** Mustache-like: {{field}} and {{#field}}...{{/field}} conditional blocks. */
  body: z.string().min(40),
  citations: z.array(z.object({ source_id: Slug, label: z.string() })).default([]),
  workflow_ids: z.array(Slug).default([]),
  disclaimer: z.string(),
});
export type LetterTemplate = z.infer<typeof LetterTemplate>;

/* ------------------------------------------------------------------ */
/* Portal flight simulators                                            */
/* ------------------------------------------------------------------ */

export const SimTrap = z.object({
  check: z.enum(["required", "pattern", "max_length", "min_length", "min_value", "file_max_bytes", "file_types", "date_not_past", "date_min_months_ahead", "uppercase_latin", "confirm"]),
  value: z.union([z.string(), z.number(), z.array(z.string())]).optional(),
  message: z.string().min(5),
  basis: Basis,
  evidence: z.array(Evidence).default([]),
});

export const SimField = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_]*$/),
  label: z.string(),
  type: z.enum(["text", "date", "select", "file", "checkbox", "textarea", "email", "number"]),
  options: z.array(z.string()).optional(),
  annotation: z.string().min(8),
  example: z.string().optional(),
  /** How the real portal labels the field (e.g. "optional") when that label itself is a trap. */
  portal_label: z.string().optional(),
  traps: z.array(SimTrap).default([]),
});

export const Simulator = z.object({
  id: Slug,
  title: z.string(),
  workflow_id: Slug,
  step_id: Slug.optional(),
  portal: z.object({ name: z.string(), url: z.url() }),
  intro: z.string(),
  screens: z
    .array(z.object({ id: Slug, title: z.string(), intro: z.string(), fields: z.array(SimField).min(1) }))
    .min(1),
  last_verified: IsoDate,
});
export type Simulator = z.infer<typeof Simulator>;

/* ------------------------------------------------------------------ */
/* Localised content bundles                                           */
/* ------------------------------------------------------------------ */

export const WorkflowTranslation = z.object({
  workflow_id: Slug,
  locale: Locale,
  machine_translated: z.boolean(),
  reviewed: z.boolean().default(false),
  title: z.string(),
  summary: Registers,
  steps: z.record(z.string(), z.object({ title: z.string(), eli15: z.string(), standard: z.string() })),
});
export type WorkflowTranslation = z.infer<typeof WorkflowTranslation>;

/* ------------------------------------------------------------------ */
/* Compiled corpus (what the browser downloads)                        */
/* ------------------------------------------------------------------ */

export const Corpus = z.object({
  version: z.string(),
  generated_at: IsoDateTime,
  sources: z.array(Source),
  ledger: z.record(z.string(), LedgerEntry.pick({ http_status: true, sha256: true, retrieved_at: true, verification_status: true, confidence: true })),
  workflows: z.array(Workflow),
  opportunities: z.array(Opportunity),
  preflight: z.array(PreflightPack),
  contradictions: z.array(Contradiction),
  letters: z.array(LetterTemplate),
  simulators: z.array(Simulator),
});
export type Corpus = z.infer<typeof Corpus>;

export const QueueTask = z.object({
  id: z.string(),
  title: z.string(),
  tier: z.number().int().min(0).max(4),
  kind: z.string(),
  status: z.enum(["pending", "in_progress", "verified", "needs_review", "failed"]),
  priority: z.number().int().min(0).max(100),
  retries: z.number().int().nonnegative().default(0),
  cursor: z.string().optional(),
  notes: z.string().optional(),
});
export type QueueTask = z.infer<typeof QueueTask>;

export const schemaRegistry = {
  Source,
  Evidence,
  LedgerEntry,
  SourcesLedger,
  Workflow,
  Step,
  Fact,
  CostItem,
  Opportunity,
  PreflightPack,
  RiskRule,
  Contradiction,
  RedFlagPack,
  RedFlagRule,
  LetterTemplate,
  Simulator,
  WorkflowTranslation,
  Corpus,
  QueueTask,
} as const;

export { z };
export { normalizeQuote } from "./normalize.ts";
