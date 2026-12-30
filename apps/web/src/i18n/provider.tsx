"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { DEFAULT_LOCALE, LOCALE_STORAGE_KEY, RTL, isLocale, type Locale } from "./config";
import { en, type MessageKey, type Messages } from "./messages/en";

type Loader = () => Promise<{ default: Partial<Messages> }>;

const loaders: Record<Exclude<Locale, "en">, Loader> = {
  ur: () => import("./messages/ur"),
  ar: () => import("./messages/ar"),
  es: () => import("./messages/es"),
  fr: () => import("./messages/fr"),
  tr: () => import("./messages/tr"),
  de: () => import("./messages/de"),
  zh: () => import("./messages/zh"),
  pt: () => import("./messages/pt"),
  hi: () => import("./messages/hi"),
};

/* Tiny external store: the boot script in <head> already applied the saved locale to <html lang>. */
const listeners = new Set<() => void>();
let current: Locale | null = null;
function getSnapshot(): Locale {
  if (current === null) {
    const l = document.documentElement.lang;
    current = isLocale(l) ? l : DEFAULT_LOCALE;
  }
  return current;
}
const getServerSnapshot = (): Locale => DEFAULT_LOCALE;
function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
function writeLocale(l: Locale) {
  current = l;
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, l);
  } catch {
    /* private mode */
  }
  listeners.forEach((cb) => cb());
}

interface I18nValue {
  locale: Locale;
  dir: "ltr" | "rtl";
  setLocale: (l: Locale) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

function format(template: string, vars?: Record<string, string | number>) {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [loaded, setLoaded] = useState<{ locale: Locale; messages: Partial<Messages> } | null>(null);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = RTL.has(locale) ? "rtl" : "ltr";
    if (locale === "en") return;
    let cancelled = false;
    loaders[locale]()
      .then((m) => {
        if (!cancelled) setLoaded({ locale, messages: m.default });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ locale, messages: {} });
      });
    return () => {
      cancelled = true;
    };
  }, [locale]);

  const messages = useMemo<Partial<Messages>>(
    () => (locale !== "en" && loaded?.locale === locale ? loaded.messages : {}),
    [locale, loaded],
  );

  const setLocale = useCallback((l: Locale) => writeLocale(l), []);

  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => format(messages[key] ?? en[key] ?? key, vars),
    [messages],
  );

  const value = useMemo<I18nValue>(
    () => ({ locale, dir: RTL.has(locale) ? "rtl" : "ltr", setLocale, t }),
    [locale, setLocale, t],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const v = useContext(I18nContext);
  if (!v) throw new Error("useI18n must be used inside <I18nProvider>");
  return v;
}

export const useT = () => useI18n().t;
