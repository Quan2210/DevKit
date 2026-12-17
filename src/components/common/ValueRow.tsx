import type { ReactNode } from "react";
import { useT } from "../../i18n/useT";
import { cn } from "../../lib/cn";
import { CopyButton } from "./CopyButton";

export interface ValueRowProps {
  label: string;
  value: string;
  /** Text to copy when it differs from what is shown. */
  copyText?: string;
  /** Small note under the value (a warning, the unit that was detected). */
  hint?: ReactNode;
  /** Status next to the label (a StatusBadge). */
  badge?: ReactNode;
  /** Rows of data in a fixed-width face; labels never are. */
  muted?: boolean;
  /** Hide the copy button (rows that are only informative, such as a relative time). */
  noCopy?: boolean;
}

/**
 * One labelled result: label, value in the data face, Copy. Rows go in a `divide-y` list so every
 * tool shows its results in the same place and shape (docs/design/new-tools-spec.md §3, C1).
 */
export function ValueRow({
  label,
  value,
  copyText,
  hint,
  badge,
  muted = false,
  noCopy = false,
}: ValueRowProps) {
  const t = useT();
  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-3 py-2 sm:grid-cols-[9rem_minmax(0,1fr)_auto]"
    >
      <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1">
        <span className="text-[13px] text-text-muted">{label}</span>
        {badge}
      </div>
      <div className="min-w-0">
        <code
          className={cn(
            "block text-[13.5px] break-all whitespace-pre-wrap tabular-nums",
            muted && "text-text-muted",
          )}
        >
          {value === "" ? "—" : value}
        </code>
        {hint ? <div className="mt-0.5 text-[13px] text-text-muted">{hint}</div> : null}
      </div>
      {noCopy ? (
        <span aria-hidden className="size-9" />
      ) : (
        <CopyButton
          iconOnly
          label={t("value.copy", { label })}
          text={copyText ?? value}
          disabled={value === ""}
        />
      )}
    </div>
  );
}
