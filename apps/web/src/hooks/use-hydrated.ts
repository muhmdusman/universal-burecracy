import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** true on the client after hydration, false during prerender: no setState-in-effect needed. */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
