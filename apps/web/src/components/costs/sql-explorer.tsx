"use client";

/**
 * Hidden-cost & reality engine: DuckDB-Wasm running SQL over the compiled Parquet tables, in this tab.
 * The engine is self-hosted under /duckdb/ when available and falls back to jsDelivr (CLEARPATH_DUCKDB=cdn builds).
 */
import { Database, Loader2, Play, TableProperties } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { Button, Card, Pill } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

const TABLES = ["workflows", "steps", "costs", "facts", "sources", "opportunities"] as const;

export const PRESETS: { label: string; sql: string }[] = [
  {
    label: "Cash needed before day one",
    sql: `-- spent vs parked (blocked/refundable) money per currency, conditional costs excluded
SELECT currency,
       SUM(CASE WHEN NOT locked_funds THEN max_amount ELSE 0 END) AS spent,
       SUM(CASE WHEN locked_funds THEN max_amount ELSE 0 END)     AS parked,
       COUNT(*) AS items
FROM costs
WHERE NOT conditional AND max_amount IS NOT NULL
GROUP BY currency
ORDER BY spent + parked DESC;`,
  },
  {
    label: "Every official fee",
    sql: `SELECT w.title AS workflow, c.label, c.max_amount AS amount, c.currency, c.per, c.source_id
FROM costs c JOIN workflows w USING (workflow_id)
WHERE c.basis = 'official' AND c.category IN ('official_fee', 'apostille_legalisation')
ORDER BY c.currency, amount DESC;`,
  },
  {
    label: "Costs nobody quotes (amount varies)",
    sql: `SELECT workflow_id, label, category, source_id
FROM costs WHERE max_amount IS NULL;`,
  },
  {
    label: "Slowest steps (worst case)",
    sql: `SELECT workflow_id, title, min_days, typical_days, max_days, duration_basis
FROM steps
ORDER BY max_days DESC
LIMIT 10;`,
  },
  {
    label: "Evidence density per workflow",
    sql: `SELECT workflow_id, COUNT(*) AS steps, SUM(evidence_count) AS quotes,
       ROUND(SUM(evidence_count) * 1.0 / COUNT(*), 2) AS quotes_per_step
FROM steps GROUP BY workflow_id ORDER BY quotes DESC;`,
  },
  {
    label: "Source verification status",
    sql: `SELECT publisher, verification_status, http_status, substr(sha256, 1, 12) AS sha256, retrieved_at
FROM sources ORDER BY publisher;`,
  },
];

type Engine = { query: (sql: string) => Promise<{ columns: string[]; rows: unknown[][] }>; source: "self-hosted" | "jsDelivr" };

let enginePromise: Promise<Engine> | null = null;

async function loadEngine(onStatus: (s: string) => void): Promise<Engine> {
  const duckdb = await import("@duckdb/duckdb-wasm");
  const selfHosted = await fetch("/duckdb/duckdb-browser-base.worker.js", { method: "HEAD" })
    .then((r) => r.ok)
    .catch(() => false);
  const bundles = selfHosted
    ? { base: { mainModule: "/duckdb/duckdb-base.wasm", mainWorker: "/duckdb/duckdb-browser-base.worker.js" } }
    : duckdb.getJsDelivrBundles();
  const bundle = await duckdb.selectBundle(bundles);
  onStatus(`Starting DuckDB (${selfHosted ? "self-hosted" : "jsDelivr"})…`);
  // cross-origin workers must be wrapped in a same-origin blob
  const workerUrl = selfHosted ? bundle.mainWorker! : URL.createObjectURL(new Blob([`importScripts("${bundle.mainWorker}");`], { type: "text/javascript" }));
  const worker = new Worker(workerUrl);
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker, (p) => {
    if (p.bytesTotal) onStatus(`Downloading engine ${Math.round((p.bytesLoaded / p.bytesTotal) * 100)}%`);
  });
  onStatus("Loading Parquet tables…");
  const conn = await db.connect();
  for (const t of TABLES) {
    const buf = new Uint8Array(await (await fetch(`/data/parquet/${t}.parquet`)).arrayBuffer());
    await db.registerFileBuffer(`${t}.parquet`, buf);
    await conn.query(`CREATE OR REPLACE VIEW ${t} AS SELECT * FROM read_parquet('${t}.parquet')`);
  }
  return {
    source: selfHosted ? "self-hosted" : "jsDelivr",
    query: async (sql: string) => {
      const res = await conn.query(sql);
      const columns = res.schema.fields.map((f) => f.name);
      const rows = res.toArray().map((r) => columns.map((c) => (r as Record<string, unknown>)[c]));
      return { columns, rows };
    },
  };
}

function cell(v: unknown): string {
  if (v === null || v === undefined) return "∅";
  if (typeof v === "bigint") return v.toString();
  if (typeof v === "number") return Number.isInteger(v) ? v.toLocaleString() : v.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

export function SqlExplorer() {
  const [sql, setSql] = useState(PRESETS[0]!.sql);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<{ columns: string[]; rows: unknown[][]; ms: number; source: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  const run = useCallback(async (q: string) => {
    setBusy(true);
    setError(null);
    try {
      enginePromise ??= loadEngine(setStatus);
      const engine = await enginePromise.catch((e) => {
        enginePromise = null;
        throw e;
      });
      setStatus(null);
      const t0 = performance.now();
      const r = await engine.query(q);
      setOut({ ...r, ms: performance.now() - t0, source: engine.source });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setStatus(null);
    } finally {
      setBusy(false);
    }
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setSql(p.sql);
              void run(p.sql);
            }}
            className={cn("border-border bg-card hover:border-primary/40 rounded-full border px-3 py-1 text-[12.5px] transition-colors", sql === p.sql && "border-primary bg-sky-soft text-accent-foreground")}
          >
            {p.label}
          </button>
        ))}
      </div>
      <Card className="overflow-hidden">
        <div className="border-border flex items-center gap-2 border-b px-4 py-2">
          <Database size={15} className="text-primary" />
          <span className="text-[13px] font-medium">SQL</span>
          <span className="text-muted-foreground hidden text-[12px] sm:inline">tables: {TABLES.join(", ")}</span>
          <Button size="sm" className="ms-auto" onClick={() => void run(sql)} disabled={busy}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />} Run <span className="pill-mono !border-white/30 !bg-white/10 !text-white">Ctrl ↵</span>
          </Button>
        </div>
        <textarea
          ref={area}
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              void run(sql);
            }
          }}
          spellCheck={false}
          aria-label="SQL query"
          rows={8}
          className="w-full resize-y bg-transparent p-4 font-mono text-[12.5px] leading-relaxed outline-none"
          dir="ltr"
        />
      </Card>
      {status && (
        <p className="text-muted-foreground flex items-center gap-2 text-[13px]">
          <Loader2 size={14} className="animate-spin" /> {status} <span className="pill-mono">first run only; cached for offline use</span>
        </p>
      )}
      {error && <p className="border-critical/30 bg-critical-soft rounded-xl border p-3 font-mono text-[12.5px]">{error}</p>}
      {out && (
        <Card className="overflow-hidden">
          <div className="border-border flex flex-wrap items-center gap-2 border-b px-4 py-2 text-[12.5px]">
            <TableProperties size={14} className="text-muted-foreground" />
            <span>{out.rows.length} rows</span>
            <span className="pill-mono">{out.ms.toFixed(1)} ms</span>
            <Pill tone="verified">DuckDB-Wasm · {out.source} · in this tab</Pill>
          </div>
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full text-[12.5px]">
              <thead className="bg-muted/80 sticky top-0 backdrop-blur">
                <tr>
                  {out.columns.map((c) => (
                    <th key={c} className="border-border border-b px-3 py-2 text-start font-mono text-[11.5px] font-semibold whitespace-nowrap">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {out.rows.map((r, i) => (
                  <tr key={i} className="hover:bg-muted/40">
                    {r.map((v, j) => (
                      <td key={j} className={cn("border-border border-b px-3 py-1.5 align-top", typeof v === "number" || typeof v === "bigint" ? "text-end font-mono tabular-nums" : "")}>
                        {cell(v)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
