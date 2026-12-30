"use client";

import { useSyncExternalStore } from "react";
import type { Corpus, RedFlagPack } from "@clearpath/schemas";

/** One fetch per session; the service worker serves it offline afterwards. */
type State<T> = { status: "idle" | "loading" | "ready" | "error"; data?: T; error?: string };

function createLoader<T>(url: string) {
  let state: State<T> = { status: "idle" };
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  const load = () => {
    if (state.status !== "idle") return;
    state = { status: "loading" };
    fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
        return r.json() as Promise<T>;
      })
      .then((data) => {
        state = { status: "ready", data };
        emit();
      })
      .catch((e: unknown) => {
        state = { status: "error", error: e instanceof Error ? e.message : String(e) };
        emit();
      });
  };
  const subscribe = (cb: () => void) => {
    listeners.add(cb);
    load();
    return () => listeners.delete(cb);
  };
  const serverState: State<T> = { status: "idle" };
  return {
    preload: load,
    use: () => useSyncExternalStore(subscribe, () => state, () => serverState),
    get: () => state.data,
  };
}

export const corpusLoader = createLoader<Corpus>("/data/corpus.json");
export const redflagLoader = createLoader<{ version: string; packs: RedFlagPack[] }>("/data/redflags.json");

export function useCorpus() {
  return corpusLoader.use();
}

import type { WorkflowTranslation } from "@clearpath/schemas";
export const translationLoader = createLoader<{ version: string; translations: WorkflowTranslation[] }>("/data/translations.json");
