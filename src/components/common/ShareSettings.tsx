import { Check, Link2 } from "lucide-react";
import { useClipboard } from "../../hooks/useClipboard";
import { useT } from "../../i18n/useT";
import { buildShareUrl } from "../../lib/share";
import { Button } from "./Button";

export interface ShareSettingsButtonProps {
  /** Whitelisted option parameters only; never user content. */
  params: Readonly<Record<string, string | undefined>>;
  disabled?: boolean;
}

/**
 * Copies a link to this tool carrying the chosen options but none of the entered data. The result is
 * announced through a polite live region that is not a `status` role, so it never competes with a
 * tool's own status text.
 */
export function ShareSettingsButton({ params, disabled }: ShareSettingsButtonProps) {
  const t = useT();
  const { copy, state } = useClipboard();
  const label = t("share.settings");

  return (
    <>
      <Button
        variant="secondary"
        disabled={disabled}
        title={t("share.settingsHint")}
        icon={
          state === "copied" ? (
            <Check aria-hidden className="size-4" />
          ) : (
            <Link2 aria-hidden className="size-4" />
          )
        }
        onClick={() =>
          void copy(buildShareUrl(window.location.origin, window.location.pathname, params))
        }
      >
        {label}
      </Button>
      <span aria-live="polite" className="sr-only">
        {state === "copied" ? t("action.copied") : state === "failed" ? t("action.copyFailed") : ""}
      </span>
      {state === "failed" ? (
        <span className="text-sm text-danger">{t("action.copyFailed")}</span>
      ) : null}
    </>
  );
}
