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

describe("Chevening: closed cycles and official deadlines", () => {
  it("moves a default-intake plan to the next cycle when the current one is closed for the origin", () => {
    const g = parseGoal("Pakistani engineer → Chevening scholarship for a master's in the UK", TODAY);
    expect(g.destination?.code).toBe("GB");
    const bp = assembleBlueprint(g, corpus, { today: TODAY });
    expect(bp.workflows.map((w) => w.id)).toEqual(expect.arrayContaining(["chevening-scholarship", "gb-student-visa"]));
    expect(bp.cycleNotices[0]).toMatchObject({ workflowId: "chevening-scholarship", cycleYear: "2027/28", shiftedTo: "2028-10-01" });
    expect(bp.target).toBe("2028-10-01");
    expect(bp.deadlines.find((d) => d.nodeId === "chevening-scholarship:unconditional-offer")?.applies).toBe(false);
  });

  it("keeps a user-chosen 2027 intake, binds the 8 July 2027 offer deadline and reports the closure", () => {
    const g = parseGoal("Pakistani engineer → Chevening scholarship, start Sep 2027", TODAY);
    const bp = assembleBlueprint(g, corpus, { today: TODAY });
    expect(bp.target).toBe("2027-09-01");
    expect(bp.cycleNotices[0]?.shiftedTo).toBeUndefined();
    const d = bp.deadlines.find((x) => x.nodeId === "chevening-scholarship:unconditional-offer")!;
    expect(d.applies).toBe(true);
    expect(bp.schedule!.nodes.get(d.nodeId)!.latestFinish <= "2027-07-08").toBe(true);
  });

  it("infers the destination from a programme name", () => {
    expect(parseGoal("Nigerian lawyer wants Chevening", TODAY).destination?.code).toBe("GB");
    expect(parseGoal("Indian student applying for DAAD", TODAY).destination?.code).toBe("DE");
  });

  it("does not attach scholarships to plain admission goals", () => {
    const bp = assembleBlueprint(parseGoal("Pakistani CS graduate → master's in London, start Sep 2027", TODAY), corpus, { today: TODAY });
    expect(bp.workflows.map((w) => w.id)).not.toContain("chevening-scholarship");
  });
});

describe("EU flight compensation", () => {
  it("routes a delayed-flight sentence to the EU passenger-rights workflow (ASAP)", () => {
    const g = parseGoal("Student in Berlin → my flight from Frankfurt was delayed 5 hours, get compensation", TODAY);
    expect(g.intents).toContain("flight_claim");
    const bp = assembleBlueprint(g, corpus, { today: TODAY });
    expect(bp.workflows.map((w) => w.id)).toEqual(["eu-air-passenger-compensation"]);
    expect(bp.asap).toBe(true);
    expect(bp.letters).toContain("eu-flight-compensation-claim");
  });

  it("flags flights into the EU on non-EU airlines as out of scope", () => {
    const pack = corpus.preflight.find((p) => p.workflow_id === "eu-air-passenger-compensation")!;
    const r = runPreflight(pack, { ...defaultProfile(pack), route: "into_eu_non_eu_airline" });
    expect(r.triggered[0]!.id).toBe("out-of-scope-non-eu-airline");
  });
});

describe("Canada study permit", () => {
  it("plans PK→Toronto with the IRCC permit and the statement freshness window", () => {
    const g = parseGoal("Pakistani CS graduate → master's in Toronto, start Sep 2027", TODAY);
    expect(g.destination?.code).toBe("CA");
    const bp = assembleBlueprint(g, corpus, { today: TODAY });
    expect(bp.workflows.map((w) => w.id)).toEqual(expect.arrayContaining(["ca-study-permit", "pk-degree-documents-abroad"]));
    expect(bp.schedule!.freshness.some((f) => f.docId === "ca-bank-statements" && f.maxAgeDays === 31)).toBe(true);
    const cad = collectCosts(bp.workflows).totals.find((t) => t.currency === "CAD")!;
    expect(cad.lockedMax).toBe(23448);
    expect(cad.spentMax).toBe(235);
  });
});

describe("US F-1", () => {
  it("plans PK→Boston: I-20 before the SEVIS fee before the interview", () => {
    const g = parseGoal("Pakistani CS graduate → master's in Boston, start Aug 2027", TODAY);
    expect(g.destination?.code).toBe("US");
    const bp = assembleBlueprint(g, corpus, { today: TODAY });
    expect(bp.workflows.map((w) => w.id)).toEqual(expect.arrayContaining(["us-f1-student-visa", "pk-degree-documents-abroad"]));
    const order = bp.graph!.order;
    expect(order.indexOf("us-f1-student-visa:i20")).toBeLessThan(order.indexOf("us-f1-student-visa:sevis-fee"));
    expect(order.indexOf("us-f1-student-visa:sevis-fee")).toBeLessThan(order.indexOf("us-f1-student-visa:interview"));
    expect(corpus.ledger["us-state-student-visa"]?.verification_status).toBe("bot_blocked_manual_check");
  });
});

describe("Germany Opportunity Card", () => {
  it("plans a job search, pulls in degree attestation and keeps student routes out", () => {
    const g = parseGoal("Pakistani engineer → find a job in Germany with the Opportunity Card", TODAY);
    expect(g.intents).toContain("work");
    const bp = assembleBlueprint(g, corpus, { today: TODAY });
    const ids = bp.workflows.map((w) => w.id);
    expect(ids).toEqual(expect.arrayContaining(["de-opportunity-card-pk", "pk-degree-documents-abroad"]));
    expect(ids).not.toContain("de-student-visa-pk");
    expect(ids).not.toContain("erasmus-mundus-joint-masters");
    expect(bp.matches.find((m) => m.workflow.id === "pk-degree-documents-abroad")?.reasons[0]).toMatch(/^required by /);
    // the HEC edge survives because the prerequisite workflow is in the bundle
    expect(bp.graph!.nodes.get("de-opportunity-card-pk:hec-attested-degrees")!.deps).toContain("pk-degree-documents-abroad:hec-certificate");
    expect(bp.graph!.droppedEdges).toEqual([]);
    expect(bp.asap).toBe(true);
    const eur = collectCosts(bp.workflows).totals.find((t) => t.currency === "EUR")!;
    expect(eur.lockedMax).toBe(12 * 1027 + 500);
    expect(eur.spentMax).toBe(75);
  });

  it("never plans the job-seeker visa for a study goal", () => {
    const g = parseGoal("Pakistani CS undergrad → master's in Germany, start Oct 2027", TODAY);
    const ids = assembleBlueprint(g, corpus, { today: TODAY }).workflows.map((w) => w.id);
    expect(ids).toContain("de-student-visa-pk");
    expect(ids).not.toContain("de-opportunity-card-pk");
  });

  it("offers the Blue Card as the other route instead of planning both visas", () => {
    const bp = assembleBlueprint(parseGoal("Pakistani engineer → find a job in Germany with the Opportunity Card", TODAY), corpus, { today: TODAY });
    expect(bp.workflows.map((w) => w.id)).not.toContain("de-blue-card-pk");
    expect(bp.otherRoutes.map((o) => [o.workflow.id, o.insteadOf])).toEqual([["de-blue-card-pk", "de-opportunity-card-pk"]]);
  });

  it("respects a removed prerequisite", () => {
    const g = parseGoal("Pakistani engineer → Opportunity Card for Germany", TODAY);
    const ids = assembleBlueprint(g, corpus, { today: TODAY, exclude: ["pk-degree-documents-abroad"] }).workflows.map((w) => w.id);
    expect(ids).toEqual(["de-opportunity-card-pk"]);
  });
});

describe("EU Blue Card", () => {
  const goal = () => parseGoal("Pakistani software engineer with a job offer in Berlin → EU Blue Card", TODAY);

  it("plans the Blue Card with degree attestation and an employment lane", () => {
    const bp = assembleBlueprint(goal(), corpus, { today: TODAY });
    const ids = bp.workflows.map((w) => w.id);
    expect(ids).toEqual(expect.arrayContaining(["de-blue-card-pk", "pk-degree-documents-abroad"]));
    expect(ids).not.toContain("de-opportunity-card-pk");
    expect(ids).not.toContain("de-student-visa-pk");
    expect(bp.otherRoutes.map((o) => o.workflow.id)).toEqual(["de-opportunity-card-pk"]);
    expect(bp.layout!.lanes.map((l) => l.id)).toContain("employment");
    expect(bp.contradictions.map((c) => c.id)).toContain("de-blue-card-salary-mission-vs-gazette");
    const order = bp.graph!.order;
    expect(order.indexOf("de-blue-card-pk:contract")).toBeLessThan(order.indexOf("de-blue-card-pk:apply"));
    // the destination's currency leads even though PKR 6,000 is the larger raw number
    expect(bp.currency).toBe("EUR");
    const totals = collectCosts(bp.workflows, {}, { preferCurrency: bp.currency }).totals;
    expect(totals.map((t) => t.currency)).toEqual(["EUR", "PKR"]);
    expect(totals[0]!.spentMax).toBe(75);
    expect(totals[0]!.lockedMax).toBe(0);
  });

  it("switches routes when the user prefers the other one", () => {
    const bp = assembleBlueprint(goal(), corpus, { today: TODAY, prefer: ["de-opportunity-card-pk"] });
    expect(bp.workflows.map((w) => w.id)).toContain("de-opportunity-card-pk");
    expect(bp.workflows.map((w) => w.id)).not.toContain("de-blue-card-pk");
    expect(bp.otherRoutes.map((o) => o.workflow.id)).toEqual(["de-blue-card-pk"]);
  });

  it("checks the salary against the threshold for the application year", () => {
    const pack = corpus.preflight.find((p) => p.workflow_id === "de-blue-card-pk")!;
    const base = { ...defaultProfile(pack), employer_declaration: true, recognised: true, hec_both: true, insurance: true };
    const ids = (profile: Record<string, string | number | boolean>) => runPreflight(pack, profile).triggered.map((r) => r.id);
    expect(ids({ ...base, salary: 50000 })).toEqual(["salary-below-2027"]);
    expect(ids({ ...base, salary: 50000, reduced_category: true })).toEqual([]);
    expect(ids({ ...base, salary: 50000, apply_year: "2026" })).toEqual(["salary-below-2026"]);
    expect(ids({ ...base, salary: 53100 })).toEqual([]);
  });
});

describe("UK Graduate visa", () => {
  it("treats 'stay and work after my MSc' as a work goal: Graduate visa, no Student visa, no scholarships", () => {
    const g = parseGoal("Pakistani student finishing an MSc at Manchester, want the graduate route", TODAY);
    expect(g.intents).toContain("post_study");
    const bp = assembleBlueprint(g, corpus, { today: TODAY });
    const ids = bp.workflows.map((w) => w.id);
    expect(ids).toContain("gb-graduate-visa");
    expect(ids).not.toContain("gb-student-visa");
    expect(ids).not.toContain("chevening-scholarship");
    // GOV.UK lists a passport, the CAS reference and (if fully funded) a sponsor letter: no Pakistani degree attestation
    expect(ids).not.toContain("pk-degree-documents-abroad");
    expect(bp.opportunities).toEqual([]);
    expect(bp.asap).toBe(true);
    const gbp = collectCosts(bp.workflows, {}, { preferCurrency: bp.currency }).totals[0]!;
    expect(gbp.currency).toBe("GBP");
    expect([gbp.spentMin, gbp.spentMax]).toEqual([937 + 1552.5, 937 + 3105]);
  });

  it("keeps the Graduate visa out of a plan to start a UK master's", () => {
    const ids = assembleBlueprint(parseGoal("Pakistani CS graduate → master's in London, start Sep 2027", TODAY), corpus, { today: TODAY }).workflows.map((w) => w.id);
    expect(ids).toContain("gb-student-visa");
    expect(ids).not.toContain("gb-graduate-visa");
  });

  it("flags the Chevening return commitment and the shorter 2027 visa", () => {
    const pack = corpus.preflight.find((p) => p.workflow_id === "gb-graduate-visa")!;
    const ids = runPreflight(pack, { ...defaultProfile(pack), completion_reported: true, chevening: true }).triggered.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(["chevening-return", "shorter-from-2027"]));
    expect(runPreflight(pack, { ...defaultProfile(pack), completion_reported: true, phd: true }).triggered).toEqual([]);
  });
});

describe("post-study work in the US and Canada", () => {
  it("plans OPT for an F-1 graduate and nothing for a student who merely opts for a degree", () => {
    const opt = assembleBlueprint(parseGoal("Pakistani student finishing a master's in New York, apply for OPT after graduation", TODAY), corpus, { today: TODAY });
    const ids = opt.workflows.map((w) => w.id);
    expect(ids).toContain("us-opt-f1");
    expect(ids).not.toContain("us-f1-student-visa");
    expect(ids).not.toContain("gb-graduate-visa");
    // the DSO recommendation feeds the I-765 with a 30-day freshness limit
    expect(opt.graph!.nodes.get("us-opt-f1:file-i765")!.consumes).toEqual([{ docId: "opt-i20", maxAgeDays: 30 }]);
    const study = parseGoal("I opt for a master's in Boston, start Aug 2027", TODAY);
    expect(study.intents).not.toContain("post_study");
  });

  it("plans the PGWP with CAN$255 and conditional biometrics", () => {
    const bp = assembleBlueprint(parseGoal("Pakistani student graduating in Toronto → PGWP", TODAY), corpus, { today: TODAY });
    const ids = bp.workflows.map((w) => w.id);
    expect(ids).toContain("ca-pgwp");
    expect(ids).not.toContain("ca-study-permit");
    const cad = collectCosts(bp.workflows, {}, { preferCurrency: bp.currency }).totals[0]!;
    expect([cad.currency, cad.spentMax, cad.conditionalMax]).toEqual(["CAD", 255, 85]);
  });

  it("checks the OPT clocks and the PGWP language levels", () => {
    const opt = corpus.preflight.find((p) => p.workflow_id === "us-opt-f1")!;
    const o = (v: Record<string, string | number | boolean>) => runPreflight(opt, { ...defaultProfile(opt), i20_signed: true, ...v }).triggered.map((r) => r.id);
    expect(o({})).toEqual([]);
    expect(o({ days_since_rec: 35 })).toEqual(["past-30-days"]);
    expect(o({ days_to_end: 120 })).toEqual(["too-early"]);
    expect(o({ days_to_end: -61 })).toEqual(["too-late"]);
    const pg = corpus.preflight.find((p) => p.workflow_id === "ca-pgwp")!;
    const c = (v: Record<string, string | number | boolean>) => runPreflight(pg, { ...defaultProfile(pg), ...v }).triggered.map((r) => r.id);
    expect(c({ clb: 6 })).toEqual(["language-university"]);
    expect(c({ program_type: "college", clb: 6 })).toEqual([]);
    expect(c({ program_type: "college", clb: 4 })).toEqual(["language-college"]);
  });
});

describe("MEXT (Japan)", () => {
  it("moves a closed 2027 round to the 2028 intake and lands the submission in spring 2027", () => {
    const g = parseGoal("Pakistani engineer → MEXT scholarship for a master's in Japan", TODAY);
    expect(g.destination?.code).toBe("JP");
    const bp = assembleBlueprint(g, corpus, { today: TODAY });
    expect(bp.workflows.map((w) => w.id)).toContain("mext-research-pk");
    expect(bp.cycleNotices.find((n) => n.workflowId === "mext-research-pk")?.shiftedTo).toBe("2028-10-01");
    expect(bp.opportunities.map((o) => o.id)).toContain("mext-research");
    // recruitment runs April–May of the year before arrival: the backward plan must reflect that
    const submit = bp.schedule!.nodes.get("mext-research-pk:submit")!;
    expect(submit.latestStart >= "2027-03-01" && submit.latestStart <= "2027-06-30").toBe(true);
  });

  it("flags documents sent to MEXT directly and too many acceptance letters", () => {
    const pack = corpus.preflight.find((p) => p.workflow_id === "mext-research-pk")!;
    const base = { ...defaultProfile(pack), university_attested: true, recommendation: true, health_by_doctor: true };
    expect(runPreflight(pack, base).triggered).toEqual([]);
    expect(runPreflight(pack, { ...base, sending_to_mext: true, provisional_letters: 3 }).triggered.map((r) => r.id)).toEqual(["direct-to-mext", "too-many-letters"]);
  });
});

describe("example goals", () => {
  // Every workflow advertises an example sentence; that sentence must plan the workflow it belongs to.
  it.each(corpus.workflows.map((w) => [w.id, w.example_goal ?? ""] as const))("%s plans from its own example goal", (id, example) => {
    expect(example).not.toBe("");
    const bp = assembleBlueprint(parseGoal(example, TODAY), corpus, { today: TODAY });
    expect(bp.workflows.map((w) => w.id)).toContain(id);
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
