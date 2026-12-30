"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { todayIso } from "@clearpath/dag-engine";
import { BlueprintView } from "@/components/blueprint/blueprint";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { GoalSynthesizer } from "@/components/synth/goal-synthesizer";
import { useCorpus } from "@/lib/corpus-client";
import { writeLocal, planKey } from "@/lib/local-store";
import { decodePlan, type PlanState } from "@/lib/plan-codec";

function subscribeHash(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

let lastHash = "";
let lastPlan: PlanState | null = null;
function readPlan(): PlanState | null {
  const h = window.location.hash;
  if (h === lastHash) return lastPlan;
  lastHash = h;
  const m = /[#&]p=([^&]+)/.exec(h);
  lastPlan = m ? decodePlan(m[1]!) : null;
  if (lastPlan) {
    // a beamed plan restores its progress into this device's local store
    const key = planKey(lastPlan.goal.trim().toLowerCase());
    if (lastPlan.target) writeLocal(`${key}.target`, lastPlan.target);
    if (lastPlan.mode) writeLocal(`${key}.mode`, lastPlan.mode);
    if (lastPlan.done) writeLocal(`${key}.done`, lastPlan.done);
  }
  return lastPlan;
}

export function PlanWorkspace() {
  const plan = useSyncExternalStore(subscribeHash, readPlan, () => null);
  const corpus = useCorpus();
  const today = useSyncExternalStore(() => () => {}, () => todayIso(), () => "2026-01-01");
  return (
    <>
      <PageHeader eyebrow="Plan workspace" title={plan ? plan.goal : "Start a plan"}>
        {plan ? "Everything below is computed in your browser from the verified corpus. Progress stays on this device." : <>Describe your situation, or open a plan someone beamed to you. <Link href="/" className="text-primary hover:underline">Back to the synthesizer</Link>.</>}
      </PageHeader>
      <PageBody>
        {plan && corpus.data ? <BlueprintView goalText={plan.goal} corpus={corpus.data} today={today} variant="workspace" /> : !plan ? <GoalSynthesizer /> : <div className="skeleton-shimmer h-96 rounded-2xl" />}
      </PageBody>
    </>
  );
}
