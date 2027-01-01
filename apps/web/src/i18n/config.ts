export const LOCALES = ["en", "ur", "ar", "es", "fr", "tr", "de", "zh", "pt", "hi"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "en";
export const RTL: ReadonlySet<Locale> = new Set<Locale>(["ur", "ar"]);

export const LOCALE_META: Record<Locale, { native: string; english: string; bcp47: string }> = {
  en: { native: "English", english: "English", bcp47: "en" },
  ur: { native: "اردو", english: "Urdu", bcp47: "ur-PK" },
  ar: { native: "العربية", english: "Arabic", bcp47: "ar" },
  es: { native: "Español", english: "Spanish", bcp47: "es" },
  fr: { native: "Français", english: "French", bcp47: "fr" },
  tr: { native: "Türkçe", english: "Turkish", bcp47: "tr" },
  de: { native: "Deutsch", english: "German", bcp47: "de" },
  zh: { native: "中文", english: "Chinese (Simplified)", bcp47: "zh-CN" },
  pt: { native: "Português", english: "Portuguese", bcp47: "pt-BR" },
  hi: { native: "हिन्दी", english: "Hindi", bcp47: "hi-IN" },
};

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);

export const LOCALE_STORAGE_KEY = "clearpath.locale";

/** Inline script run before first paint: applies saved locale + direction so RTL never flashes LTR. */
export const localeBootScript = `(function(){try{var q=new URLSearchParams(location.search).get('lang');var l=q||localStorage.getItem('${LOCALE_STORAGE_KEY}');var ok=${JSON.stringify(LOCALES)};if(l&&ok.indexOf(l)>-1){document.documentElement.lang=l;document.documentElement.dir=(l==='ur'||l==='ar')?'rtl':'ltr';}}catch(e){}})();`;
