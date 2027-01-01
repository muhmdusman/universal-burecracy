import { describe, expect, it } from "vitest";
import type { Workflow } from "@clearpath/schemas";
import {
  CycleError,
  DanglingDependencyError,
  addDays,
  buildGraph,
  diffDays,
  foldLine,
  layoutGraph,
  progressState,
  schedule,
  toDay,
  toIcs,
} from "../src/index.ts";

type StepInput = {
  id: string;
  deps?: string[];
  d?: [number, number, number];
  produces?: string[];
  consumes?: { doc_id: string; max_age_days?: number }[];
  lane?: string;
};

const ev = [{ source_id: "test-source", quote: "This is a verbatim test quote." }];

function wf(id: string, steps: StepInput[], documents: Workflow["documents"] = []): Workflow {
  return {
    id,
    title: `Workflow ${id}`,
    category: "visa",
    summary: { eli15: "simple words here", standard: "standard words here" },
    jurisdictions: ["DE"],
    origins: ["*"],
    destinations: ["DE"],
    intents: ["test"],
    tags: [],
    last_verified: "2026-12-30",
    documents,
    facts: [],
    costs: [],
    requires_workflows: [],
    alternatives: [],
    steps: steps.map((s) => ({
      id: s.id,
      title: `Step ${s.id}`,
      kind: "document",
      text: { eli15: "do the thing now", standard: "complete the step" },
      depends_on: s.deps ?? [],
      duration_days: { min: s.d?.[0] ?? 1, typical: s.d?.[1] ?? 2, max: s.d?.[2] ?? 3 },
      duration_basis: "estimate",
      produces: s.produces ?? [],
      consumes: s.consumes ?? [],
      evidence: ev,
      tips: [],
      cost_ids: [],
      optional: false,
      lane: s.lane ?? "main",
    })),
  };
}

describe("dates", () => {
  it("round-trips and handles leap years", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
    expect(diffDays("2027-10-01", "2027-09-01")).toBe(30);
    expect(() => toDay("2027-02-30")).toThrow();
  });
});

describe("buildGraph", () => {
  it("namespaces ids and orders topologically", () => {
    const g = buildGraph([wf("a", [{ id: "s3", deps: ["s2"] }, { id: "s1" }, { id: "s2", deps: ["s1"] }])]);
    expect(g.order).toEqual(["a:s1", "a:s2", "a:s3"]);
  });

  it("resolves cross-workflow edges and drops edges to workflows outside the bundle", () => {
    const a = wf("a", [{ id: "x" }]);
    const b = wf("b", [{ id: "y", deps: ["a:x", "zzz:missing"] }]);
    const g = buildGraph([a, b]);
    expect(g.nodes.get("b:y")!.deps).toEqual(["a:x"]);
    expect(g.droppedEdges).toEqual([{ from: "b:y", to: "zzz:missing", reason: "workflow not in bundle" }]);
  });

  it("throws on dangling in-workflow deps", () => {
    expect(() => buildGraph([wf("a", [{ id: "x", deps: ["nope"] }])])).toThrow(DanglingDependencyError);
  });

  it("detects cycles and reports the cycle path", () => {
    try {
      buildGraph([wf("a", [{ id: "x", deps: ["z"] }, { id: "y", deps: ["x"] }, { id: "z", deps: ["y"] }])]);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(CycleError);
      const cycle = (e as CycleError).cycle;
      expect(cycle[0]).toBe(cycle[cycle.length - 1]);
      expect(new Set(cycle)).toEqual(new Set(["a:x", "a:y", "a:z"]));
    }
  });

  it("computes ready/locked/done progress", () => {
    const g = buildGraph([wf("a", [{ id: "x" }, { id: "y", deps: ["x"] }, { id: "z", deps: ["y"] }])]);
    const p = progressState(g, new Set(["a:x"]));
    expect(p.get("a:x")).toBe("done");
    expect(p.get("a:y")).toBe("ready");
    expect(p.get("a:z")).toBe("locked");
  });
});

describe("schedule (backward critical path)", () => {
  const g = buildGraph([
    wf("a", [
      { id: "passport", d: [5, 10, 20] },
      { id: "transcript", d: [3, 7, 14] },
      { id: "apply", deps: ["passport", "transcript"], d: [30, 45, 60] },
      { id: "visa", deps: ["apply"], d: [20, 40, 90] },
    ]),
  ]);

  it("computes latest-safe starts backwards from the target (safe = typical x1.5, capped at max)", () => {
    const r = schedule(g, { target: "2027-10-01", today: "2027-01-01" });
    // visa typical 40 -> 60; apply typical 45 -> 67.5 capped at 60; passport typical 10 -> 15
    expect(r.nodes.get("a:visa")!.durationDays).toBe(60);
    expect(r.nodes.get("a:apply")!.durationDays).toBe(60);
    expect(r.nodes.get("a:passport")!.durationDays).toBe(15);
    expect(r.nodes.get("a:visa")!.latestFinish).toBe("2027-10-01");
    expect(r.nodes.get("a:visa")!.latestStart).toBe(addDays("2027-10-01", -60));
    expect(r.nodes.get("a:apply")!.latestFinish).toBe(addDays("2027-10-01", -60));
    expect(r.nodes.get("a:passport")!.latestStart).toBe(addDays("2027-10-01", -60 - 60 - 15));
    expect(r.startBy).toBe(addDays("2027-10-01", -135));
    expect(r.feasible).toBe(true);
  });

  it("uses max durations nowhere by default and min durations in optimistic mode", () => {
    const r = schedule(g, { target: "2027-10-01", today: "2027-01-01", mode: "optimistic" });
    expect(r.nodes.get("a:visa")!.durationDays).toBe(20);
  });

  it("identifies the critical path (longest chain)", () => {
    const r = schedule(g, { target: "2027-10-01", today: "2027-01-01" });
    expect(r.criticalPath).toEqual(["a:passport", "a:apply", "a:visa"]);
    expect(r.nodes.get("a:transcript")!.critical).toBe(false);
    // transcript safe = ceil(7 x 1.5) = 11 vs passport 15
    expect(r.nodes.get("a:transcript")!.slackDays - r.minSlackDays).toBe(4);
  });

  it("flags late steps and infeasible plans", () => {
    const r = schedule(g, { target: "2027-03-01", today: "2027-01-01" });
    expect(r.feasible).toBe(false);
    expect(r.nodes.get("a:passport")!.late).toBe(true);
  });

  it("respects fixed deadlines", () => {
    const r = schedule(g, { target: "2027-10-01", today: "2027-01-01", fixedDeadlines: { "a:apply": "2027-05-01" } });
    expect(r.nodes.get("a:apply")!.latestFinish).toBe("2027-05-01");
  });

  it("treats completed steps as zero-duration and non-critical", () => {
    const r = schedule(g, { target: "2027-10-01", today: "2027-01-01", completed: new Set(["a:passport"]) });
    expect(r.nodes.get("a:passport")!.done).toBe(true);
    expect(r.nodes.get("a:passport")!.critical).toBe(false);
  });
});

describe("optional branches", () => {
  it("never let an optional dead end set the finish date, the slack or the critical path", () => {
    const w = wf("o", [{ id: "a", d: [10, 10, 10] }, { id: "b", deps: ["a"], d: [5, 5, 5] }, { id: "licence", deps: ["a"], d: [200, 200, 200] }]);
    w.steps[2]!.optional = true;
    const g = buildGraph([w]);
    const s = schedule(g, { target: "2027-03-01", today: "2027-01-01", mode: "typical" });
    expect(s.projectedFinish).toBe("2027-01-16");
    expect(s.feasible).toBe(true);
    expect(s.criticalPath).toEqual(["o:a", "o:b"]);
    expect(s.nodes.get("o:licence")!.late).toBe(true);
    expect(s.nodes.get("o:licence")!.critical).toBe(false);
  });
});

describe("document expiry collisions", () => {
  it("detects the ASAP trap: police certificate obtained too early for the visa appointment", () => {
    const g = buildGraph([
      wf(
        "v",
        [
          { id: "police", d: [5, 10, 15], produces: ["police-cert"] },
          { id: "admission", d: [60, 90, 120] },
          { id: "appointment", deps: ["police", "admission"], d: [1, 1, 1], consumes: [{ doc_id: "police-cert" }] },
        ],
        [{ id: "police-cert", name: "Police clearance certificate", max_age_days: 90 }],
      ),
    ]);
    const r = schedule(g, { target: "2027-09-01", today: "2027-01-01" });
    const trap = r.collisions.find((c) => c.kind === "asap_trap");
    expect(trap).toBeDefined();
    const w = r.freshness[0]!;
    expect(w.obtainBy).toBe(r.nodes.get("v:appointment")!.latestStart);
    expect(diffDays(w.obtainBy, w.obtainNotBefore)).toBe(90);
    expect(r.nodes.get("v:police")!.dontStartBefore).toBe(addDays(w.obtainNotBefore, -5));
  });

  it("detects structural conflicts when another consumer forces the document too early", () => {
    const g = buildGraph([
      wf(
        "v",
        [
          { id: "bank", d: [1, 1, 2], produces: ["bank-statement"] },
          { id: "early-use", deps: ["bank"], d: [100, 100, 100] },
          { id: "late-use", deps: ["bank", "early-use"], d: [1, 1, 1], consumes: [{ doc_id: "bank-statement", max_age_days: 30 }] },
        ],
        [{ id: "bank-statement", name: "Bank statement" }],
      ),
    ]);
    const r = schedule(g, { target: "2027-09-01", today: "2027-01-01" });
    expect(r.collisions.some((c) => c.kind === "structural_conflict" && c.severity === "critical")).toBe(true);
  });
});

describe("opening windows", () => {
  it("delays the earliest start until the step opens and exposes the stale-evidence trap", () => {
    const w = wf(
      "uk",
      [
        { id: "funds", d: [28, 28, 28], produces: ["statement"] },
        { id: "apply", deps: ["funds"], d: [1, 1, 1], consumes: [{ doc_id: "statement", max_age_days: 31 }] },
      ],
      [{ id: "statement", name: "Bank statement" }],
    );
    w.steps[1]!.opens_days_before_target = 183;
    const g = buildGraph([w]);
    const r = schedule(g, { target: "2027-09-01", today: "2026-12-30" });
    expect(r.nodes.get("uk:apply")!.earliestStart).toBe(addDays("2027-09-01", -183));
    expect(r.collisions.some((c) => c.kind === "asap_trap" && c.docName === "Bank statement")).toBe(true);
  });
});

describe("layout", () => {
  it("places every prerequisite strictly left of its dependents", () => {
    const g = buildGraph([wf("a", [{ id: "x", lane: "docs" }, { id: "y", deps: ["x"], lane: "visa" }, { id: "z", deps: ["x", "y"] }])]);
    const L = layoutGraph(g);
    for (const n of g.nodes.values()) for (const d of n.deps) expect(L.nodes.get(d)!.x).toBeLessThan(L.nodes.get(n.id)!.x);
    expect(L.edges).toHaveLength(3);
    expect(L.lanes.map((l) => l.id)).toEqual(["docs", "visa", "main"]);
  });
});

describe("ics export", () => {
  it("emits RFC 5545 all-day events with CRLF, escaping and alarms", () => {
    const ics = toIcs(
      [{ uid: "a:visa@clearpath", date: "2027-06-01", summary: "Visa; apply, now", description: "Line1\nLine2", alarmsDaysBefore: [7, 1] }],
      { calendarName: "Plan", now: new Date("2027-01-01T00:00:00Z") },
    );
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics).toContain("DTSTART;VALUE=DATE:20270601\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20270602\r\n");
    expect(ics).toContain("SUMMARY:Visa\\; apply\\, now");
    expect(ics).toContain("DESCRIPTION:Line1\\nLine2");
    expect(ics).toContain("TRIGGER:-P7D");
    expect(ics).toContain("DTSTAMP:20270101T000000Z");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("folds long lines at 75 octets without breaking multi-byte characters", () => {
    const long = "SUMMARY:" + "ویزا درخواست ".repeat(20);
    const folded = foldLine(long);
    for (const line of folded.split("\r\n")) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(folded.split("\r\n ").join("")).toBe(long);
  });
});

/* --------------------------- property tests --------------------------- */

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("schedule invariants on random DAGs", () => {
  it("holds LF(dep) <= LS(succ), ES >= today, EF(dep) <= ES(succ) for 200 random graphs", () => {
    const rnd = mulberry32(42);
    for (let t = 0; t < 200; t++) {
      const n = 2 + Math.floor(rnd() * 25);
      const steps: StepInput[] = [];
      for (let i = 0; i < n; i++) {
        const deps: string[] = [];
        for (let j = 0; j < i; j++) if (rnd() < 0.2) deps.push(`s${j}`);
        const min = Math.floor(rnd() * 20);
        const typ = min + Math.floor(rnd() * 20);
        const max = typ + Math.floor(rnd() * 40);
        steps.push({ id: `s${i}`, deps, d: [min, typ, max] });
      }
      // shuffle declaration order: the engine must not rely on it
      steps.sort(() => rnd() - 0.5);
      const g = buildGraph([wf("r", steps)]);
      const r = schedule(g, { target: "2028-01-01", today: "2027-01-01", mode: (["safe", "typical", "optimistic"] as const)[t % 3] });
      const idx = new Map(g.order.map((id, i) => [id, i]));
      for (const node of g.nodes.values()) {
        const s = r.nodes.get(node.id)!;
        expect(s.latestStart <= s.latestFinish).toBe(true);
        expect(s.earliestStart >= "2027-01-01").toBe(true);
        for (const d of node.deps) {
          expect(idx.get(d)!).toBeLessThan(idx.get(node.id)!);
          expect(r.nodes.get(d)!.latestFinish <= s.latestStart).toBe(true);
          expect(r.nodes.get(d)!.earliestFinish <= s.earliestStart).toBe(true);
        }
      }
      expect(r.criticalPath.length).toBeGreaterThan(0);
      for (let i = 1; i < r.criticalPath.length; i++) {
        expect(g.nodes.get(r.criticalPath[i]!)!.deps).toContain(r.criticalPath[i - 1]);
      }
    }
  });
});
