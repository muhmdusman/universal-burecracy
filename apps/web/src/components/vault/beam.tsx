"use client";

import { Check, Copy, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Drawer } from "@/components/ui/primitives";
import { useT } from "@/i18n/provider";
import { planUrl, type PlanState } from "@/lib/plan-codec";

/** QR Beam: the whole plan (goal, target, mode, progress, pre-flight answers) compressed into a URL hash. */
export function BeamButton({ state, size = "sm" }: { state: PlanState; size?: "sm" | "md" }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [svg, setSvg] = useState("");
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const u = planUrl(window.location.origin, state);
    let cancelled = false;
    void import("qrcode").then((QR) =>
      QR.toString(u, { type: "svg", margin: 1, width: 260, errorCorrectionLevel: u.length > 1200 ? "L" : "M" }).then((s) => {
        if (!cancelled) {
          setSvg(s);
          setUrl(u);
        }
      }),
    );
    return () => {
      cancelled = true;
    };
  }, [open, state]);

  return (
    <>
      <Button variant="secondary" size={size} onClick={() => setOpen(true)}>
        <Smartphone size={14} /> {t("blueprint.share")}
      </Button>
      <Drawer open={open} onClose={() => setOpen(false)} title={<h2 className="text-[16px] font-semibold">{t("blueprint.share")}</h2>}>
        <div className="space-y-4">
          <p className="text-muted-foreground text-[13.5px]">
            Scan with your phone camera. The plan travels inside the link itself (compressed); nothing is uploaded and no account is needed.
          </p>
          <div className="mx-auto w-fit rounded-2xl bg-white p-3 shadow-[var(--shadow-elevated)] [&_svg]:size-[260px]" dangerouslySetInnerHTML={{ __html: svg }} aria-label="QR code with your plan" />
          <div className="flex items-center gap-2">
            <input readOnly value={url} className="border-border bg-muted/50 h-9 min-w-0 flex-1 rounded-xl border px-3 font-mono text-[11.5px]" aria-label="Plan link" />
            <Button
              variant="secondary"
              onClick={() =>
                void navigator.clipboard?.writeText(url).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1400);
                })
              }
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </Button>
          </div>
          <p className="text-muted-foreground font-mono text-[11px]">{url.length.toLocaleString()} characters · lz-string compressed</p>
        </div>
      </Drawer>
    </>
  );
}
