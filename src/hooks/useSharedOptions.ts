import { useState } from "react";
import { useIsClient } from "./useIsClient";

/**
 * Applies the options of a share link once, on the first client render (hydration-safe: the prerender
 * has no query). `apply` must set state through the tool's own setters and read only whitelisted keys
 * (see lib/share.ts).
 */
export function useSharedOptions(apply: (params: URLSearchParams) => void): void {
  const client = useIsClient();
  const [applied, setApplied] = useState(false);
  if (client && !applied) {
    setApplied(true);
    apply(new URLSearchParams(window.location.search));
  }
}
