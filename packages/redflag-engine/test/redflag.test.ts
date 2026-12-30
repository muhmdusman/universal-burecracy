import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RedFlagPack, type RedFlagPack as Pack } from "@clearpath/schemas";
import { detectPacks, pushbackDraft, scanDocument } from "../src/index.ts";

const dir = new URL("../../../data/redflags/", import.meta.url);
const packs: Pack[] = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => RedFlagPack.parse(JSON.parse(readFileSync(new URL(f, dir), "utf8"))));
const pack = (id: string) => packs.find((p) => p.id === id)!;
const ids = (r: ReturnType<typeof scanDocument>) => r.findings.map((f) => f.ruleId);

describe("red-flag packs", () => {
  it("parse and compile every pattern", () => {
    expect(packs.length).toBe(6);
    for (const p of packs) for (const r of p.rules) for (const x of [...r.patterns, ...r.unless, ...r.requires]) expect(() => new RegExp(x.re, "giu")).not.toThrow();
  });

  it("auto-detects the right pack for every sample", () => {
    for (const p of packs) expect(detectPacks(p.sample!, packs)[0]?.id, p.id).toBe(p.id);
  });

  it("flags the freelance sample's traps (UK rules)", () => {
    const r = scanDocument(pack("freelance").sample!, pack("freelance"), { jurisdiction: "GB" });
    expect(ids(r)).toEqual(expect.arrayContaining(["uncapped-liability", "ip-pre-existing", "ip-before-payment", "long-payment-terms", "interest-waived", "termination-without-pay", "non-compete", "unlimited-revisions", "perpetual-confidentiality", "auto-renewal"]));
    expect(ids(r)).not.toContain("very-long-payment-terms"); // US/EU variant is skipped for GB
    expect(r.findings.find((f) => f.ruleId === "long-payment-terms")!.evidence[0]!.source_id).toBe("gb-govuk-late-commercial-payments");
    expect(pushbackDraft(r)).toContain("30 days");
  });

  it("dedupes the same issue across jurisdictions when none is selected", () => {
    const r = scanDocument("Contractor invoices are payable net 90.", pack("freelance"));
    expect(r.findings.filter((f) => f.title === "Payment terms longer than 60 days")).toHaveLength(1);
  });

  it("respects 'unless' windows (capped liability is not flagged)", () => {
    const r = scanDocument("Contractor shall indemnify Client against all claims, provided that aggregate liability shall not exceed the fees paid.", pack("freelance"));
    expect(ids(r)).not.toContain("uncapped-liability");
  });

  it("runs absence rules only when their precondition is present", () => {
    const lease = pack("lease");
    expect(ids(scanDocument("The tenant pays rent monthly. A deposit of £1,000 is due.", lease, { jurisdiction: "GB-ENG" }))).toContain("deposit-protection-missing");
    expect(ids(scanDocument("The tenant pays rent monthly.", lease, { jurisdiction: "GB-ENG" }))).not.toContain("deposit-protection-missing");
    expect(ids(scanDocument("Deposit of £1,000 held in the Deposit Protection Service.", lease, { jurisdiction: "GB-ENG" }))).not.toContain("deposit-protection-missing");
  });

  it("finds duplicate medical line items", () => {
    const r = scanDocument(pack("medical_bill").sample!, pack("medical_bill"), { jurisdiction: "US" });
    const dup = r.findings.find((f) => f.ruleId === "duplicate-line-items")!;
    expect(dup.spans).toHaveLength(2);
    expect(dup.spans[0]!.text).toContain("71046");
    expect(ids(r)).toEqual(expect.arrayContaining(["emergency-out-of-network", "estimate-gap", "collections-threat", "balance-billing"]));
  });

  it("flags bond traps including document retention as critical", () => {
    const r = scanDocument(pack("scholarship_bond").sample!, pack("scholarship_bond"));
    expect(r.findings[0]!.severity).toBe("critical");
    expect(ids(r)).toEqual(expect.arrayContaining(["document-retention", "penalty-multiple", "not-pro-rated", "surety-guarantor", "posting-anywhere", "penalty-interest", "unilateral-amendment"]));
  });

  it("stays quiet on a fair, clean freelance contract", () => {
    const clean = "Contractor will deliver the website. Fees: invoices are payable within 30 days of receipt. Late payments accrue statutory interest. Each party's aggregate liability shall not exceed the fees paid in the previous 12 months. Contractor assigns deliverables to Client upon full payment, excluding pre-existing materials, which are licensed non-exclusively. Two rounds of revisions are included. Either party may terminate on 30 days' notice; Client pays for work performed up to termination.";
    const r = scanDocument(clean, pack("freelance"), { jurisdiction: "GB" });
    expect(r.findings.filter((f) => f.severity !== "info" && f.severity !== "low")).toEqual([]);
  });

  it("scans a 300 KB adversarial document quickly (no catastrophic backtracking)", () => {
    const filler = "indemnify assign terminate deposit interest ".repeat(1500) + "a".repeat(60_000) + " net 90 ".repeat(2000);
    for (const p of packs) {
      const t0 = performance.now();
      scanDocument(filler, p);
      expect(performance.now() - t0, p.id).toBeLessThan(1500);
    }
  });
});
