/// <reference lib="webworker" />
/**
 * Document X-Ray worker: deterministic clause scanning off the main thread.
 * Receives text and rule packs, never performs network requests.
 */
import type { RedFlagPack } from "@clearpath/schemas";
import { detectPacks, scanDocument, type DetectedPack, type ScanResult } from "@clearpath/redflag-engine";

export type XrayRequest =
  | { type: "init"; packs: RedFlagPack[] }
  | { type: "scan"; id: number; text: string; packId?: string; jurisdiction?: string };

export type XrayResponse =
  | { type: "ready" }
  | { type: "result"; id: number; result: ScanResult | null; detected: DetectedPack[]; ms: number }
  | { type: "error"; id: number; message: string };

let packs: RedFlagPack[] = [];

self.onmessage = (e: MessageEvent<XrayRequest>) => {
  const msg = e.data;
  if (msg.type === "init") {
    packs = msg.packs;
    (self as unknown as Worker).postMessage({ type: "ready" } satisfies XrayResponse);
    return;
  }
  try {
    const t0 = performance.now();
    const detected = detectPacks(msg.text, packs);
    const pack = packs.find((p) => p.id === (msg.packId ?? detected[0]?.id));
    const result = pack ? scanDocument(msg.text, pack, { jurisdiction: msg.jurisdiction }) : null;
    (self as unknown as Worker).postMessage({ type: "result", id: msg.id, result, detected, ms: performance.now() - t0 } satisfies XrayResponse);
  } catch (err) {
    (self as unknown as Worker).postMessage({ type: "error", id: msg.id, message: err instanceof Error ? err.message : String(err) } satisfies XrayResponse);
  }
};
