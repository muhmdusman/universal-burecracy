import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { LetterTemplate } from "@clearpath/schemas";
import { letterLocale, letterSchema, renderLetter } from "../src/index.ts";

const templates = JSON.parse(readFileSync(new URL("../../../data/letters/templates.json", import.meta.url), "utf8")) as LetterTemplate[];
const deposit = templates.find((t) => t.id === "gb-deposit-return-request")!;

describe("letters", () => {
  it("renders placeholders, dates, money and conditional blocks", () => {
    const base = { tenant_name: "A. Student", deposit_amount: 1200, tenancy_end: "2026-11-30", deadline_days: 14 };
    const unprotected = renderLetter(deposit, { ...base, protection: "not protected" }, { today: "2026-12-30", locale: letterLocale(deposit) });
    expect(unprotected).toContain("£1,200");
    expect(unprotected).toContain("30 November 2026");
    expect(unprotected).toContain("up to three times the deposit");
    expect(unprotected).not.toContain("free dispute resolution");
    expect(unprotected).toContain("[Landlord or agent name]");
    const prot = renderLetter(deposit, { ...base, protection: "protected", scheme_name: "the Deposit Protection Service" }, { today: "2026-12-30", locale: letterLocale(deposit) });
    expect(prot).toContain("free dispute resolution");
    expect(prot).not.toContain("three times");
    expect(prot).not.toMatch(/\{\{|\}\}/);
  });

  it("validates fields with zod", () => {
    const s = letterSchema(deposit.fields);
    expect(s.safeParse({}).success).toBe(false);
    const ok = s.safeParse({ tenant_name: "A", tenant_address: "X", landlord_name: "L", landlord_address: "Y", property_address: "Z", tenancy_end: "2026-11-30", deposit_amount: "1200", protection: "unknown", deadline_days: "14" });
    expect(ok.success).toBe(true);
    expect(s.safeParse({ ...ok.data, protection: "maybe" }).success).toBe(false);
  });

  it("every template renders without unresolved tags", () => {
    for (const t of templates) expect(renderLetter(t, {}, { today: "2026-12-30" }), t.id).not.toMatch(/\{\{|\}\}/);
  });
});
