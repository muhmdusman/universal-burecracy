import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Corpus } from "@clearpath/schemas";
import { assembleBlueprint, collectCosts, defaultProfile, parseGoal, pruneForDestination, runPreflight } from "../src/index.ts";

const corpus = JSON.parse(readFileSync(new URL("../../../apps/web/public/data/corpus.json", import.meta.url), "utf8")) as Corpus;
const TODAY = "2026-12-30";

describe("parseGoal", () => {
  it("parses the flagship study-abroad sentence", () => {
    const g = parseGoal("Pakistani CS undergrad → fully funded master’s in Germany, start Oct 2027", TODAY);
    expect(g.origin?.code).toBe("PK");
    expect(g.destination?.code).toBe("DE");
    expect(g.field).toBe("Computer Science");
    expect(g.funding).toBe("full");
    expect(g.level).toBe("master");
    expect(g.currentLevel).toBe("undergrad");
    expect(g.targetDate).toBe("2027-10-01");
    expect(g.intents).toEqual(expect.arrayContaining(["masters", "scholarship", "visa", "documents"]));
    expect(g.tokens.map((t) => t.role)).toEqual(expect.arrayContaining(["origin", "destination", "date", "field"]));
  });

  it("parses a local deposit dispute with money and city", () => {
    const g = parseGoal("Student in London -> landlord kept my £1,200 deposit", TODAY);
    expect(g.location?.code).toBe("GB");
    expect(g.destination?.code).toBe("GB");
    expect(g.money).toEqual({ amount: 1200, currency: "GBP" });
    expect(g.intents).toContain("deposit_dispute");
  });

  it("routes a contract audit to the X-Ray", () => {
    const g = parseGoal("Remote developer -> audit my freelance contract before signing", TODAY);
    expect(g.intents).toContain("contract_audit");
    expect(g.currentLevel).toBe("professional");
  });

  it("handles 'from X to Y' phrasing and seasons", () => {
    const g = parseGoal("from India to Germany for a masters in data science, fall 2027", TODAY);
    expect(g.origin?.code).toBe("IN");
    expect(g.destination?.code).toBe("DE");
    expect(g.targetDate).toBe("2027-10-01");
  });

  it("does not treat lower-case 'us' as the United States", () => {
    expect(parseGoal("help us get a visa", TODAY).destination).toBeUndefined();
  });
});

describe("assembleBlueprint", () => {
  it("builds a PK→DE fully-funded master's blueprint across three workflows", () => {
    const g = parseGoal("Pakistani CS undergrad → fully funded master's in Germany, start Oct 2027", TODAY);
    const bp = assembleBlueprint(g, corpus, { today: TODAY });
    const ids = bp.workflows.map((w) => w.id);
    expect(ids).toEqual(expect.arrayContaining(["erasmus-mundus-joint-masters", "de-student-visa-pk", "pk-degree-documents-abroad"]));
    expect(ids).not.toContain("gb-eng-deposit-dispute");
    // Germany objects to Pakistani apostilles: the MOFA step is pruned, the German certified-copies step kept
    expect(bp.prunedSteps).toContain("pk-degree-documents-abroad:mofa-attestation");
    expect(bp.graph!.nodes.has("pk-degree-documents-abroad:de-certified-copies")).toBe(true);
    // cross-workflow edges survive bundling
    expect(bp.graph!.nodes.get("de-student-visa-pk:admission")!.deps).toEqual(
      expect.arrayContaining(["pk-degree-documents-abroad:de-certified-copies", "erasmus-mundus-joint-masters:student-agreement"]),
    );
    expect(bp.schedule!.criticalPath.length).toBeGreaterThan(3);
    expect(bp.preflight.length).toBe(3);
    expect(bp.contradictions.length).toBeGreaterThanOrEqual(2);
    expect(bp.opportunities.map((o) => o.id)).toContain("erasmus-mundus-joint-masters");
    // if the safe plan misses the intake, a faster mode that still makes it is offered
    if (!bp.schedule!.feasible) expect(bp.alternative?.mode).toBeDefined();
  });

  it("keeps the MOFA step for a non-objecting destination", () => {
    const w = corpus.workflows.find((x) => x.id === "pk-degree-documents-abroad")!;
    const { workflow, pruned } = pruneForDestination(w, "AE");
    expect(workflow.steps.map((s) => s.id)).toContain("mofa-attestation");
    expect(pruned).toContain("pk-degree-documents-abroad:de-certified-copies");
  });

  it("builds the London deposit blueprint only", () => {
    const g = parseGoal("Student in London -> landlord kept my £1,200 deposit", TODAY);
    const bp = assembleBlueprint(g, corpus, { today: TODAY });
    expect(bp.workflows.map((w) => w.id)).toEqual(["gb-eng-deposit-dispute"]);
    expect(bp.targetIsDefault).toBe(true);
    expect(bp.asap).toBe(true);
    expect(bp.schedule!.feasible).toBe(true);
  });

  it("returns an X-Ray route and no workflows for a contract audit", () => {
    const g = parseGoal("Remote developer -> audit my freelance contract before signing", TODAY);
    const bp = assembleBlueprint(g, corpus, { today: TODAY });
    expect(bp.xray).toBe("freelance");
    expect(bp.workflows).toHaveLength(0);
  });
});

describe("UK Student visa corridor", () => {
  it("plans PK→London and warns that early bank evidence goes stale", () => {
    const g = parseGoal("Pakistani CS graduate → master's in London, start Sep 2027", TODAY);
    expect(g.destination?.code).toBe("GB");
    const bp = assembleBlueprint(g, corpus, { today: TODAY });
    expect(bp.workflows.map((w) => w.id)).toEqual(expect.arrayContaining(["gb-student-visa", "pk-degree-documents-abroad"]));
    expect(bp.workflows.map((w) => w.id)).not.toContain("erasmus-mundus-joint-masters");
    const trap = bp.schedule!.collisions.find((c) => c.kind === "asap_trap" && c.docId === "funds-evidence");
    expect(trap?.maxAgeDays).toBe(31);
    // the UK did not object to Pakistan's apostille accession, so the MOFA route stays
    expect(bp.graph!.nodes.has("pk-degree-documents-abroad:mofa-attestation")).toBe(true);
  });
});

describe("pre-flight and costs", () => {
  it("flags the unsigned passport and short blocked account", () => {
    const pack = corpus.preflight.find((p) => p.workflow_id === "de-student-visa-pk")!;
    const profile = { ...defaultProfile(pack), passport_signed: false, blocked_amount_eur: 11208 };
    const r = runPreflight(pack, profile);
    expect(r.band).toBe("critical");
    expect(r.triggered.map((x) => x.id)).toEqual(expect.arrayContaining(["unsigned-passport", "blocked-amount-short"]));
  });

  it("separates locked funds from spent money", () => {
    const w = corpus.workflows.filter((x) => x.id === "de-student-visa-pk");
    const s = collectCosts(w);
    const eur = s.totals.find((t) => t.currency === "EUR")!;
    expect(eur.lockedMax).toBe(11904);
    expect(eur.spentMax).toBe(25 + 75);
    expect(eur.conditionalMax).toBe(36);
    expect(s.unquantified.map((u) => u.id)).toEqual(expect.arrayContaining(["blocked-account-fees", "travel-health-insurance"]));
  });
});
