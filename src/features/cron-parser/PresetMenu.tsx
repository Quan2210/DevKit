import { ChevronDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export interface PresetItem {
  label: string;
  /** Shown under the label in the data face. */
  detail: string;
  onSelect: () => void;
}

/**
 * Menu of ready-made expressions. Like MenuButton (Esc and outside click close it, arrows move), but at
 * least 20rem wide so a label and its expression fit, and never wider than the window (375px phones).
 */
export function PresetMenu({ label, items }: { label: string; items: ReadonlyArray<PresetItem> }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onPointer = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const entries = [...(root.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const index = entries.indexOf(document.activeElement as HTMLElement);
    const next = event.key === "ArrowDown" ? index + 1 : index - 1;
    entries[(next + entries.length) % entries.length]?.focus();
  };

  return (
    <div ref={root} role="presentation" className="relative" onKeyDown={onKeyDown}>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-border-strong bg-surface px-3.5 py-2 text-sm font-medium transition-colors hover:bg-surface-muted sm:min-h-9"
      >
        {label}
        <ChevronDown aria-hidden className="size-4" />
      </button>
      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label={label}
          data-testid="cron-presets"
          className="absolute top-full left-0 z-20 mt-1 max-h-80 w-80 max-w-[calc(100vw-1.5rem)] min-w-[min(20rem,calc(100vw-1.5rem))] overflow-y-auto rounded-lg border border-border bg-surface p-1 shadow-lg"
        >
          {items.map((item) => (
            <button
              key={item.detail}
              type="button"
              role="menuitem"
              onClick={() => {
                close();
                item.onSelect();
              }}
              className="flex min-h-11 w-full flex-col items-start justify-center rounded-md px-3 py-1.5 text-left text-sm hover:bg-surface-muted focus-visible:bg-surface-muted sm:min-h-9"
            >
              <span>{item.label}</span>
              <code className="text-[13px] text-text-muted">{item.detail}</code>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
