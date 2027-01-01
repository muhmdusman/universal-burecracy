"use client";

/**
 * Local-first persistence (no accounts): a tiny localStorage store with cross-tab sync.
 * Everything a user enters stays on this device unless they beam it themselves.
 */
import { useCallback, useSyncExternalStore } from "react";

const PREFIX = "clearpath.v1.";
const listeners = new Map<string, Set<() => void>>();
const cache = new Map<string, { raw: string | null; value: unknown }>();

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(PREFIX + key);
  } catch {
    return fallback;
  }
  const hit = cache.get(key);
  if (hit && hit.raw === raw) return (hit.value as T) ?? fallback;
  let value: unknown = fallback;
  if (raw !== null) {
    try {
      value = JSON.parse(raw);
    } catch {
      value = fallback;
    }
  }
  cache.set(key, { raw, value });
  return value as T;
}

function notify(key: string) {
  listeners.get(key)?.forEach((l) => l());
  anyListenersRef.forEach((l) => l());
}
const anyListenersRef = new Set<() => void>();

export function readLocal<T>(key: string, fallback: T): T {
  return read(key, fallback);
}

export function writeLocal<T>(key: string, value: T) {
  try {
    if (value === undefined) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* quota / private mode: state stays in memory for this tab */
  }
  cache.delete(key);
  notify(key);
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key?.startsWith(PREFIX)) {
      const k = e.key.slice(PREFIX.length);
      cache.delete(k);
      notify(k);
    }
  });
}

export function useLocalState<T>(key: string, fallback: T): [T, (v: T | ((prev: T) => T)) => void] {
  const subscribe = useCallback(
    (cb: () => void) => {
      if (!listeners.has(key)) listeners.set(key, new Set());
      listeners.get(key)!.add(cb);
      return () => listeners.get(key)!.delete(cb);
    },
    [key],
  );
  const value = useSyncExternalStore(subscribe, () => read(key, fallback), () => fallback);
  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      const next = typeof v === "function" ? (v as (p: T) => T)(read(key, fallback)) : v;
      writeLocal(key, next);
    },
    [key, fallback],
  );
  return [value, set];
}

export function listLocalKeys(): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) out.push(k.slice(PREFIX.length));
    }
  } catch {
    /* ignore */
  }
  return out;
}

export function clearAllLocal() {
  for (const k of listLocalKeys()) {
    try {
      localStorage.removeItem(PREFIX + k);
    } catch {
      /* ignore */
    }
    cache.delete(k);
    notify(k);
  }
}

/** Stable key for a plan: derived from the goal text so the same sentence restores the same progress. */
export function planKey(goal: string): string {
  let h = 2166136261;
  for (let i = 0; i < goal.length; i++) {
    h ^= goal.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `plan.${(h >>> 0).toString(36)}`;
}

function subscribeAll(cb: () => void) {
  anyListenersRef.add(cb);
  return () => anyListenersRef.delete(cb);
}

/** Re-renders when any of `keys` changes; returns a stable string snapshot of their raw values. */
export function useLocalSnapshot(keys: string[]): string {
  const joined = keys.join("\u0002");
  return useSyncExternalStore(
    subscribeAll,
    () => {
      try {
        return joined
          .split("\u0002")
          .map((k) => localStorage.getItem(PREFIX + k) ?? "")
          .join("\u0001");
      } catch {
        return "";
      }
    },
    () => "",
  );
}
