import { useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "../../i18n/useT";
import { DESKTOP_VIRTUAL_WIDTH, buildSrcDoc, desktopScale } from "./core/frame";

export type Device = "mobile" | "tablet" | "desktop";

/** Frame width per device; desktop is laid out at a virtual width and scaled to fit the pane. */
export const DEVICE_WIDTH: Record<Device, number | null> = {
  mobile: 375,
  tablet: 768,
  desktop: null,
};

export interface HtmlFrameProps {
  html: string;
  device: Device;
  allowExternal: boolean;
  busy?: boolean;
  /** Shown instead of the frame when there is nothing to preview. */
  empty: ReactNode;
}

/**
 * The rendered page in an empty-`sandbox` iframe (no scripts, forms, popups or same-origin access),
 * with a CSP that blocks every request leaving the browser unless the user opted in.
 */
export function HtmlFrame({ html, device, allowExternal, busy = false, empty }: HtmlFrameProps) {
  const t = useT();
  const width = DEVICE_WIDTH[device];
  const region = useRef<HTMLDivElement>(null);
  const [pane, setPane] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const node = region.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width: w, height: h } = entry.contentRect;
      setPane((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const scale = width === null ? desktopScale(pane.width) : 1;
  const scaled = scale < 1 && pane.height > 0;
  const frameStyle = scaled
    ? {
        width: DESKTOP_VIRTUAL_WIDTH,
        height: pane.height / scale,
        transform: `scale(${scale})`,
        transformOrigin: "top left",
        colorScheme: "light",
      }
    : { width: width ?? "100%", colorScheme: "light" };

  return (
    <div
      ref={region}
      role="region"
      aria-label={t("html.previewLabel")}
      aria-busy={busy || undefined}
      className="flex h-full justify-center overflow-auto bg-surface-muted"
    >
      {html.trim() === "" ? (
        <div className="self-start p-4">{empty}</div>
      ) : (
        <div
          className="shrink-0 overflow-hidden"
          style={
            scaled
              ? { width: pane.width, height: pane.height }
              : { height: "100%", maxWidth: "100%", width: width ?? "100%" }
          }
        >
          <iframe
            title={t("html.frameTitle")}
            sandbox=""
            srcDoc={buildSrcDoc(html, allowExternal)}
            data-device={device}
            data-scale={scaled ? scale.toFixed(3) : undefined}
            style={frameStyle}
            className={
              scaled
                ? "block max-w-none shrink-0 border-0"
                : "block h-full min-h-72 w-full max-w-full shrink-0 border-x border-border"
            }
          />
        </div>
      )}
    </div>
  );
}
