import type { PaletteItem } from "./engine";

interface PagefindResult {
  id: string;
  data: () => Promise<{ url: string; excerpt: string; meta: { title?: string } }>;
}
interface PagefindApi {
  init?: () => Promise<void>;
  search: (q: string) => Promise<{ results: PagefindResult[] }>;
}

/** Pagefind's WASM index is generated over the static export after `next build` (see scripts/postbuild.mjs). */
export async function createPagefindSearcher() {
  const url = "/_pagefind/pagefind.js";
  let api: PagefindApi | null = null;
  try {
    api = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url)) as PagefindApi;
    await api.init?.();
  } catch {
    api = null; // dev server or index not built yet
  }
  return async (q: string): Promise<PaletteItem[]> => {
    if (!api) return [];
    const res = await api.search(q);
    const top = await Promise.all(res.results.slice(0, 6).map((r) => r.data()));
    return top.map((d, i) => ({
      id: `pf-${i}-${d.url}`,
      title: d.meta.title ?? d.url,
      subtitle: d.excerpt.replace(/<[^>]+>/g, ""),
      section: "fulltext" as const,
      href: d.url,
    }));
  };
}
