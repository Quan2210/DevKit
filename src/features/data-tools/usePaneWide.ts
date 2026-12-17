import { useEffect, useRef, useState } from "react";

/** Width, in px, from which a pane toolbar shows the words beside its icons (40rem, as ToolbarButton). */
export const PANE_WIDE_PX = 640;

/**
 * True when the element that holds `ref`'s parent (the pane toolbar) is at least `PANE_WIDE_PX` wide.
 * Wide until measured, so the prerendered page and tests show the labelled toolbar.
 */
export function usePaneWide() {
  const ref = useRef<HTMLSpanElement>(null);
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWide(entry.contentRect.width >= PANE_WIDE_PX);
    });
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);
  return { ref, wide };
}
