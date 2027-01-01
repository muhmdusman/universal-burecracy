"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

const BCP: Record<string, string> = { en: "en-US", ur: "ur-PK", ar: "ar-SA", es: "es-ES", fr: "fr-FR", tr: "tr-TR", de: "de-DE", zh: "zh-CN", pt: "pt-BR", hi: "hi-IN" };

const noop = () => () => {};

/** Web Speech API narration with chunking (long utterances get cut off in some browsers). */
export function useSpeech() {
  const supported = useSyncExternalStore(noop, () => typeof window !== "undefined" && "speechSynthesis" in window, () => false);
  const [speaking, setSpeaking] = useState(false);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const queue = useRef<SpeechSynthesisUtterance[]>([]);

  const stop = useCallback(() => {
    if (!supported) return;
    queue.current = [];
    window.speechSynthesis.cancel();
    setSpeaking(false);
    setPaused(false);
  }, [supported]);

  useEffect(() => stop, [stop]);

  const speak = useCallback(
    (text: string, locale = "en", onDone?: () => void) => {
      if (!supported || !text.trim()) return;
      window.speechSynthesis.cancel();
      const lang = BCP[locale] ?? locale;
      const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang.slice(0, 2).toLowerCase()));
      const chunks = text.match(/[^.!?।۔。]+[.!?।۔。]?/g)?.map((s) => s.trim()).filter(Boolean) ?? [text];
      const total = chunks.length;
      queue.current = chunks.map((c, i) => {
        const u = new SpeechSynthesisUtterance(c);
        u.lang = lang;
        if (voice) u.voice = voice;
        u.rate = 0.98;
        u.onstart = () => setProgress(i / total);
        u.onend = () => {
          setProgress((i + 1) / total);
          if (i === total - 1) {
            setSpeaking(false);
            onDone?.();
          }
        };
        return u;
      });
      setSpeaking(true);
      setPaused(false);
      setProgress(0);
      queue.current.forEach((u) => window.speechSynthesis.speak(u));
    },
    [supported],
  );

  const pause = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.pause();
    setPaused(true);
  }, [supported]);
  const resume = useCallback(() => {
    if (!supported) return;
    window.speechSynthesis.resume();
    setPaused(false);
  }, [supported]);

  return { supported, speaking, paused, progress, speak, stop, pause, resume };
}
