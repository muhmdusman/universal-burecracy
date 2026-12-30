import type { LetterField, LetterTemplate } from "@clearpath/schemas";
import { z } from "@clearpath/schemas";

export type LetterValues = Record<string, string | number | undefined>;

/**
 * Logic-less template rendering:
 *   {{field}}                      value (or a [Label] placeholder while empty)
 *   {{#field}}…{{/field}}          block if the field is non-empty
 *   {{^field}}…{{/field}}          block if the field is empty
 *   {{#field=value}}…{{/field}}    block if the field equals value
 */
export function renderLetter(t: Pick<LetterTemplate, "body" | "fields">, values: LetterValues, ctx: { today: string; locale?: string; placeholders?: boolean }): string {
  const labels = new Map(t.fields.map((f) => [f.id, f]));
  const fmt = (id: string): string => {
    if (id === "today") return formatDate(ctx.today, ctx.locale);
    const f = labels.get(id);
    const v = values[id];
    if (v === undefined || v === "") return ctx.placeholders === false ? "" : `[${f?.label ?? id}]`;
    if (f?.type === "date" && typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) return formatDate(v, ctx.locale);
    if (f?.type === "money") return Number(v).toLocaleString(ctx.locale ?? "en", { minimumFractionDigits: Number(v) % 1 ? 2 : 0, maximumFractionDigits: 2 });
    return String(v);
  };
  let out = t.body;
  for (let pass = 0; pass < 3; pass++) {
    out = out
      .replace(/\{\{#([a-z][a-z0-9_]*)=([^}]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, id: string, val: string, inner: string) => (String(values[id] ?? "") === val ? inner : ""))
      .replace(/\{\{#([a-z][a-z0-9_]*)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, id: string, inner: string) => (values[id] !== undefined && values[id] !== "" ? inner : ""))
      .replace(/\{\{\^([a-z][a-z0-9_]*)\}\}([\s\S]*?)\{\{\/\1\}\}/g, (_, id: string, inner: string) => (values[id] === undefined || values[id] === "" ? inner : ""));
  }
  return out.replace(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g, (_, id: string) => fmt(id)).replace(/\n{3,}/g, "\n\n").trim();
}

function formatDate(iso: string, locale = "en"): string {
  try {
    return new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
  } catch {
    return iso;
  }
}

/** Letter date style follows the template's jurisdiction (UK/EU day-month, US month-day). */
export function letterLocale(t: Pick<LetterTemplate, "jurisdictions">): string {
  return t.jurisdictions.some((j) => j.startsWith("US")) ? "en-US" : "en-GB";
}

/** Zod schema for a template's fields (used by react-hook-form via zodResolver). */
export function letterSchema(fields: LetterField[]) {
  const shape: Record<string, z.ZodType> = {};
  for (const f of fields) {
    let s: z.ZodType;
    if (f.type === "email") s = z.email("Enter a valid email address");
    else if (f.type === "date") s = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
    else if (f.type === "number" || f.type === "money") s = z.coerce.number({ message: "Enter a number" }).nonnegative("Must be zero or more").max(1e9);
    else if (f.type === "select") s = z.enum((f.options ?? [""]) as [string, ...string[]], { message: "Choose an option" });
    else s = z.string().trim().min(f.required ? 1 : 0, "Required").max(f.max_length ?? (f.type === "textarea" ? 4000 : 300), "Too long");
    shape[f.id] = f.required ? s : z.union([s, z.literal("")]).optional();
  }
  return z.object(shape);
}
