import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 768px)";

/** True from the tablet width up. Wide until proven narrow, so the prerendered page and tests show the full toolbar. */
export function useWide(): boolean {
  return useSyncExternalStore(
    (notify) => {
      if (typeof window === "undefined" || !window.matchMedia) return () => {};
      const list = window.matchMedia(QUERY);
      list.addEventListener("change", notify);
      return () => list.removeEventListener("change", notify);
    },
    () =>
      typeof window === "undefined" || !window.matchMedia ? true : window.matchMedia(QUERY).matches,
    () => true,
  );
}
