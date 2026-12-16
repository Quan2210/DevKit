import type { ReactNode } from "react";
import { useT } from "../../i18n/useT";
import { buildSrcDoc } from "./core/frame";

export type Device = "mobile" | "tablet" | "desktop";

/** Frame width per device; desktop fills the pane. */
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
  return (
    <div
      role="region"
      aria-label={t("html.previewLabel")}
      aria-busy={busy || undefined}
      className="flex h-full justify-center overflow-auto bg-surface-muted"
    >
      {html.trim() === "" ? (
        <div className="self-start p-4">{empty}</div>
      ) : (
        <iframe
          title={t("html.frameTitle")}
          sandbox=""
          srcDoc={buildSrcDoc(html, allowExternal)}
          data-device={device}
          style={{ width: width ?? "100%", colorScheme: "light" }}
          className="h-full max-w-full min-h-72 shrink-0 border-x border-border"
        />
      )}
    </div>
  );
}
