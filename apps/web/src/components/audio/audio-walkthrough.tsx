"use client";

/**
 * Accessible audio walkthrough. Interaction adapted from Watermelon UI "waveform-scrub"
 * (https://ui.watermelon.sh/animated-components/waveform-scrub, MIT): the waveform is the workflow
 * (one bar cluster per step, height ~ text length), the playhead is the current step, and dragging or
 * arrow keys scrub between steps. Narration uses the Web Speech API on-device.
 */
import { AnimatePresence, motion } from "motion/react";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useSpeech } from "@/hooks/use-speech";
import { useI18n } from "@/i18n/provider";
import { cn } from "@/lib/utils";

export interface AudioSegment {
  id: string;
  title: string;
  text: string;
}

export function AudioWalkthrough({ segments, lang, onStep }: { segments: AudioSegment[]; lang: string; onStep?: (index: number | null) => void }) {
  const { t } = useI18n();
  const speech = useSpeech();
  const [current, setCurrent] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const track = useRef<HTMLDivElement>(null);
  const finished = current === null && speech.progress >= 1;

  // deterministic pseudo-waveform: 7 bars per step, height from word count + a stable jitter
  const bars = useMemo(
    () =>
      segments.flatMap((s, si) => {
        const words = s.text.split(/\s+/).length;
        const base = Math.min(1, 0.35 + words / 90);
        return Array.from({ length: 7 }, (_, k) => ({ si, h: Math.max(0.18, base * (0.55 + 0.45 * Math.abs(Math.sin((si + 1) * 12.9898 + k * 78.233)))) }));
      }),
    [segments],
  );

  const play = (i: number) => {
    if (i < 0 || i >= segments.length) {
      setCurrent(null);
      onStep?.(null);
      return;
    }
    setCurrent(i);
    onStep?.(i);
    const s = segments[i]!;
    speech.speak(`${t("audio.step", { n: i + 1, total: segments.length })}. ${s.title}. ${s.text}`, lang, () => play(i + 1));
  };

  const indexAt = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    const rtl = document.documentElement.dir === "rtl";
    const frac = Math.min(0.999, Math.max(0, (rtl ? r.right - clientX : clientX - r.left) / r.width));
    return Math.floor(frac * segments.length);
  };

  if (!speech.supported) return <p className="text-muted-foreground text-[13px]">{t("audio.unsupported")}</p>;
  const pos = current === null ? 0 : (current + speech.progress) / segments.length;

  return (
    <div className="border-border bg-muted/50 rounded-2xl border px-3 pt-3 pb-2.5" role="group" aria-label={t("audio.listen")}>
      <div className="mb-2.5 flex items-center gap-2 px-1">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.button
            key={finished ? "again" : speech.speaking && !speech.paused ? "pause" : "play"}
            type="button"
            initial={{ opacity: 0, scale: 0.4, filter: "blur(4px)" }}
            animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, scale: 0.4, filter: "blur(4px)" }}
            transition={{ type: "spring", duration: 0.3, bounce: 0 }}
            onClick={() => {
              if (speech.speaking && !speech.paused) speech.pause();
              else if (speech.paused) speech.resume();
              else play(current ?? 0);
            }}
            aria-label={speech.speaking && !speech.paused ? t("audio.pause") : t("audio.listen")}
            className="bg-primary text-primary-foreground flex size-9 shrink-0 items-center justify-center rounded-xl shadow-[var(--shadow-elevated)]"
          >
            {finished ? <RotateCcw size={16} /> : speech.speaking && !speech.paused ? <Pause size={16} /> : <Play size={16} className="ms-0.5" />}
          </motion.button>
        </AnimatePresence>
        <button type="button" aria-label="Previous step" className="text-muted-foreground hover:text-foreground p-1" onClick={() => play(Math.max(0, (current ?? 0) - 1))}>
          <SkipBack size={15} className="rtl:rotate-180" />
        </button>
        <button type="button" aria-label="Next step" className="text-muted-foreground hover:text-foreground p-1" onClick={() => play(Math.min(segments.length - 1, (current ?? -1) + 1))}>
          <SkipForward size={15} className="rtl:rotate-180" />
        </button>
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{current === null ? `${segments.length} steps · ${t("audio.listen")}` : segments[current]!.title}</span>
        <span className="pill-mono">{current === null ? "–" : t("audio.step", { n: current + 1, total: segments.length })}</span>
      </div>
      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label="Scrub between steps"
        aria-valuemin={1}
        aria-valuemax={segments.length}
        aria-valuenow={(current ?? 0) + 1}
        aria-valuetext={current === null ? "not started" : segments[current]!.title}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") play(Math.min(segments.length - 1, (current ?? -1) + 1));
          if (e.key === "ArrowLeft") play(Math.max(0, (current ?? 1) - 1));
        }}
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          setDragging(true);
          speech.stop();
          const i = indexAt(e.clientX);
          setCurrent(i);
          onStep?.(i);
        }}
        onPointerMove={(e) => {
          if (!dragging) return;
          const i = indexAt(e.clientX);
          if (i !== current) {
            setCurrent(i);
            onStep?.(i);
          }
        }}
        onPointerUp={(e) => {
          setDragging(false);
          play(indexAt(e.clientX));
        }}
        className="border-border bg-background relative flex h-14 cursor-grab touch-none items-center gap-[2px] overflow-hidden rounded-xl border px-2 active:cursor-grabbing"
      >
        <motion.div className="bg-primary/10 pointer-events-none absolute inset-y-0 start-0" animate={{ width: `${pos * 100}%` }} transition={{ type: "spring", stiffness: 200, damping: 30 }} />
        {bars.map((b, i) => (
          <span
            key={i}
            className={cn("relative w-full rounded-full transition-colors", current !== null && b.si < current ? "bg-primary" : current === b.si ? "bg-primary/80" : "bg-muted-foreground/40", i % 7 === 6 && "me-1")}
            style={{ height: `${b.h * 100}%`, maxHeight: 40 }}
          />
        ))}
      </div>
    </div>
  );
}
