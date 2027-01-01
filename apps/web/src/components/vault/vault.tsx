"use client";

import { CheckCircle2, CloudDownload, Download, HardDrive, Loader2, Smartphone, Trash2, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Button, Card, Pill } from "@/components/ui/primitives";
import { useT } from "@/i18n/provider";
import { useCorpus } from "@/lib/corpus-client";
import { clearAllLocal, readLocal, useLocalState } from "@/lib/local-store";
import { encodePlan } from "@/lib/plan-codec";
import { BeamButton } from "./beam";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const installListeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    installListeners.forEach((l) => l());
  });
}
const useInstallable = () =>
  useSyncExternalStore(
    (cb) => {
      installListeners.add(cb);
      return () => installListeners.delete(cb);
    },
    () => deferredPrompt !== null,
    () => false,
  );

const subscribeSw = (cb: () => void) => {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return () => {};
  navigator.serviceWorker.addEventListener("controllerchange", cb);
  return () => navigator.serviceWorker.removeEventListener("controllerchange", cb);
};
const useSwActive = () => useSyncExternalStore(subscribeSw, () => typeof navigator !== "undefined" && !!navigator.serviceWorker?.controller, () => false);

function corridorPacks(corpus: NonNullable<ReturnType<typeof useCorpus>["data"]>) {
  const packs = new Map<string, { label: string; urls: string[]; workflows: string[] }>();
  for (const w of corpus.workflows) {
    const key = `${w.origins.join("/")}→${w.destinations.join("/")}`;
    const label = `${w.origins.includes("*") ? "Any origin" : w.origins.join(", ")} → ${w.destinations.includes("*") ? "anywhere" : w.destinations.join(", ")}`;
    if (!packs.has(key)) packs.set(key, { label, urls: ["/", "/plan/", "/workflows/", "/data/corpus.json", "/data/redflags.json"], workflows: [] });
    const p = packs.get(key)!;
    p.workflows.push(w.title);
    p.urls.push(`/workflows/${w.id}/`, `/data/workflows/${w.id}.json`);
    for (const l of corpus.letters.filter((x) => x.workflow_ids.includes(w.id))) p.urls.push(`/letters/${l.id}/`);
    for (const s of corpus.simulators.filter((x) => x.workflow_id === w.id)) p.urls.push(`/simulators/${s.id}/`);
  }
  return [...packs.entries()].map(([id, p]) => ({ id, ...p, urls: [...new Set(p.urls)] }));
}

function cacheUrls(urls: string[], onProgress: (done: number, total: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const ctrl = navigator.serviceWorker?.controller;
    if (!ctrl) return reject(new Error("Offline mode activates after the first full page load. Reload once, then try again."));
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => {
      if (e.data.type === "progress") onProgress(e.data.done, e.data.total);
      if (e.data.type === "done") resolve();
    };
    ctrl.postMessage({ type: "cache-urls", urls }, [ch.port2]);
  });
}

export function OfflineVault() {
  const t = useT();
  const corpus = useCorpus();
  const installable = useInstallable();
  const swActive = useSwActive();
  const [plans, setPlans] = useLocalState<{ key: string; goal: string; updated: string }[]>("plans.index", []);
  const [downloaded, setDownloaded] = useLocalState<Record<string, string>>("vault.packs", {});
  const [progress, setProgress] = useState<Record<string, string>>({});
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const packs = useMemo(() => (corpus.data ? corridorPacks(corpus.data) : []), [corpus.data]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const est = await navigator.storage?.estimate?.();
      const persisted = (await navigator.storage?.persisted?.()) ?? false;
      if (!cancelled && est) setStorage({ usage: est.usage ?? 0, quota: est.quota ?? 0, persisted });
    })();
    return () => {
      cancelled = true;
    };
  }, [downloaded]);

  const download = async (id: string, urls: string[]) => {
    setMessage(null);
    try {
      await navigator.storage?.persist?.();
      await cacheUrls(urls, (d, n) => setProgress((p) => ({ ...p, [id]: `${d}/${n}` })));
      setDownloaded((x) => ({ ...x, [id]: new Date().toISOString() }));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
    } finally {
      setProgress((p) => {
        const n = { ...p };
        delete n[id];
        return n;
      });
    }
  };

  const eraseAll = async () => {
    if (!window.confirm("Erase every plan, draft and offline pack stored by ClearPath on this device?")) return;
    clearAllLocal();
    for (const k of await caches.keys()) if (k.startsWith("clearpath-")) await caches.delete(k);
    setMessage("All local ClearPath data was erased from this device.");
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="flex items-start gap-3 p-4">
          {swActive ? <CheckCircle2 className="text-verified mt-0.5" size={18} /> : <WifiOff className="text-caution mt-0.5" size={18} />}
          <div>
            <div className="text-[14px] font-semibold">{swActive ? t("vault.offlineReady") : "Offline mode pending"}</div>
            <div className="text-muted-foreground text-[12.5px]">{swActive ? "Pages you visit and packs you download open without a connection." : "Activates after the first full page load of a production build."}</div>
          </div>
        </Card>
        <Card className="flex items-start gap-3 p-4">
          <HardDrive className="text-primary mt-0.5" size={18} />
          <div>
            <div className="text-[14px] font-semibold">{storage ? `${(storage.usage / 1048576).toFixed(1)} MB on this device` : "Local storage"}</div>
            <div className="text-muted-foreground text-[12.5px]">{storage ? `${storage.persisted ? "Persistent" : "Best-effort"} storage · quota ${(storage.quota / 1073741824).toFixed(1)} GB` : "Measuring…"}</div>
          </div>
        </Card>
        <Card className="flex items-start gap-3 p-4">
          <Smartphone className="text-primary mt-0.5" size={18} />
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold">{t("vault.install")}</div>
            {installable ? (
              <Button size="sm" className="mt-1.5" onClick={() => void deferredPrompt?.prompt()}>
                <Download size={14} /> {t("vault.install")}
              </Button>
            ) : (
              <div className="text-muted-foreground text-[12.5px]">On iPhone: Share → Add to Home Screen. On Android/desktop Chrome: the install icon in the address bar.</div>
            )}
          </div>
        </Card>
      </div>

      {message && <p className="border-caution/30 bg-caution-soft rounded-xl border p-3 text-[13px]">{message}</p>}

      <section aria-labelledby="packs-h" className="space-y-3">
        <h2 id="packs-h" className="text-[18px] font-semibold">Corridor packs</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {packs.map((p) => (
            <Card key={p.id} className="flex flex-col p-4">
              <div className="flex items-center gap-2">
                <span className="text-[15px] font-semibold">{p.label}</span>
                {downloaded[p.id] && <Pill tone="verified"><CheckCircle2 size={11} /> saved {downloaded[p.id]!.slice(0, 10)}</Pill>}
              </div>
              <p className="text-muted-foreground mt-1 flex-1 text-[13px]">{p.workflows.join(" · ")} · {p.urls.length} files</p>
              <Button variant={downloaded[p.id] ? "secondary" : "primary"} size="sm" className="mt-3 self-start" onClick={() => void download(p.id, p.urls)} disabled={!!progress[p.id]}>
                {progress[p.id] ? <Loader2 size={14} className="animate-spin" /> : <CloudDownload size={14} />}
                {progress[p.id] ? `Saving ${progress[p.id]}` : downloaded[p.id] ? "Update pack" : "Save for offline"}
              </Button>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="plans-h" className="space-y-3">
        <h2 id="plans-h" className="text-[18px] font-semibold">Plans on this device</h2>
        {plans.length === 0 ? (
          <p className="text-muted-foreground text-[13.5px]">
            No plans yet. <Link href="/" className="text-primary hover:underline">Build one from a sentence</Link>; it is saved here automatically.
          </p>
        ) : (
          <Card className="divide-border divide-y">
            {plans.map((p) => (
              <div key={p.key} className="flex flex-wrap items-center gap-2 p-3.5">
                <div className="min-w-0 flex-1">
                  <Link href={`/plan/#p=${encodePlan({ v: 1, goal: p.goal })}`} className="hover:text-primary text-[14px] font-medium">
                    {p.goal}
                  </Link>
                  <div className="text-muted-foreground font-mono text-[11.5px]">updated {p.updated.slice(0, 16).replace("T", " ")}</div>
                </div>
                <BeamButton
                  state={{
                    v: 1,
                    goal: p.goal,
                    target: readLocal<string | null>(`${p.key}.target`, null) ?? undefined,
                    mode: readLocal<"safe" | "typical" | "optimistic">(`${p.key}.mode`, "safe"),
                    done: readLocal<string[]>(`${p.key}.done`, []),
                  }}
                />
                <Button variant="ghost" size="sm" aria-label={`Remove ${p.goal}`} onClick={() => setPlans((list) => list.filter((x) => x.key !== p.key))}>
                  <Trash2 size={14} />
                </Button>
              </div>
            ))}
          </Card>
        )}
      </section>

      <section className="border-border flex flex-wrap items-center gap-3 border-t pt-5">
        <p className="text-muted-foreground flex-1 text-[13px]">Nothing here is synced to a server: there is no server. Clearing your browser data, or this button, removes it.</p>
        <Button variant="secondary" onClick={() => void eraseAll()}>
          <Trash2 size={14} /> {t("vault.clear")}
        </Button>
      </section>
    </div>
  );
}
