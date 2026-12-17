import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/cn";

export interface ToolbarButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible name and tooltip; it must start with `text` so the visible word is part of the name. */
  label: string;
  icon: ReactNode;
  /** Short visible word beside the icon. Without it the button is icon-only like IconButton. */
  text?: string;
}

/**
 * A toolbar button that says what it does: icon plus a short word (B1). Same hit area and states as
 * IconButton; the word is what a first-time user reads, the longer `label` is the tooltip and the name
 * assistive tech announces.
 */
export function ToolbarButton({
  label,
  icon,
  text,
  className,
  type = "button",
  ...rest
}: ToolbarButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md text-sm text-text transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:bg-surface-muted aria-pressed:ring-1 aria-pressed:ring-border-strong",
        text ? "min-h-11 px-2.5 sm:min-h-9" : "size-11 sm:size-9",
        className,
      )}
      {...rest}
    >
      {icon}
      {text ? <span>{text}</span> : null}
    </button>
  );
}
