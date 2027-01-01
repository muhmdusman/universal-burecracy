import type { CostItem, Workflow } from "@clearpath/schemas";

export interface CostLine extends CostItem {
  workflowId: string;
  /** quantity (documents etc.) chosen by the user */
  quantity: number;
}

export interface CurrencyTotals {
  currency: string;
  spentMin: number;
  spentMax: number;
  lockedMin: number;
  lockedMax: number;
  conditionalMax: number;
}

export interface CostSummary {
  lines: CostLine[];
  totals: CurrencyTotals[];
  unquantified: CostLine[];
}

/**
 * Amounts in different currencies are never compared: `preferCurrency` (the destination's, see
 * `Blueprint.currency`) comes first, the others follow.
 */
export function collectCosts(workflows: Workflow[], quantities: Record<string, number> = {}, opts: { preferCurrency?: string } = {}): CostSummary {
  const lines: CostLine[] = [];
  for (const w of workflows) {
    for (const c of w.costs) {
      const q = quantities[`${w.id}:${c.id}`] ?? (c.per === "per_document" ? 2 : c.per === "per_month" ? 12 : 1);
      lines.push({ ...c, workflowId: w.id, quantity: q });
    }
  }
  const byCur = new Map<string, CurrencyTotals>();
  for (const l of lines) {
    if (!l.amount) continue;
    const cur = l.amount.currency;
    if (!byCur.has(cur)) byCur.set(cur, { currency: cur, spentMin: 0, spentMax: 0, lockedMin: 0, lockedMax: 0, conditionalMax: 0 });
    const t = byCur.get(cur)!;
    const min = l.amount.min * l.quantity;
    const max = l.amount.max * l.quantity;
    if (l.conditional) t.conditionalMax += max;
    else if (l.locked_funds) {
      t.lockedMin += min;
      t.lockedMax += max;
    } else {
      t.spentMin += min;
      t.spentMax += max;
    }
  }
  return {
    lines,
    totals: [...byCur.values()].sort((a, b) => Number(b.currency === opts.preferCurrency) - Number(a.currency === opts.preferCurrency) || b.spentMax + b.lockedMax - (a.spentMax + a.lockedMax)),
    unquantified: lines.filter((l) => !l.amount),
  };
}

export function formatMoney(amount: number, currency: string, locale = "en"): string {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: amount % 1 === 0 ? 0 : 2 }).format(amount);
  } catch {
    return `${amount.toLocaleString(locale)} ${currency}`;
  }
}
