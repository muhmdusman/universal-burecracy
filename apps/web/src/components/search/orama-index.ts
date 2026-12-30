import type { PaletteItem } from "./engine";

/** Placeholder until the compiled search corpus exists; replaced by the Orama implementation in the search chunk. */
export async function createOramaSearcher() {
  return async (q: string): Promise<PaletteItem[]> => (q ? [] : []);
}
