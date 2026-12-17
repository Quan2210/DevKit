import type { KeyboardEvent, ReactNode } from "react";
import { useId, useRef, useState } from "react";
import { cn } from "../../lib/cn";

export interface TabItem {
  id: string;
  label: string;
  icon?: ReactNode;
  content: ReactNode;
}

export interface TabsProps {
  /** Accessible name of the tab list. */
  label: string;
  items: ReadonlyArray<TabItem>;
  /** Tab shown first; defaults to the first item. */
  initial?: string;
  className?: string;
}

/** Tabs with roving focus: arrows, Home and End move and select. Only the open panel is rendered. */
export function Tabs({ label, items, initial, className }: TabsProps) {
  const base = useId();
  const [active, setActive] = useState(initial ?? items[0]?.id);
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const select = (index: number) => {
    const target = items[(index + items.length) % items.length];
    if (!target) return;
    setActive(target.id);
    refs.current[items.indexOf(target)]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const next: Record<string, number | undefined> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      Home: 0,
      End: items.length - 1,
    };
    const to = next[event.key];
    if (to === undefined) return;
    event.preventDefault();
    select(to);
  };

  const current = items.find((item) => item.id === active) ?? items[0];

  return (
    <div className={className}>
      <div
        role="tablist"
        aria-label={label}
        className="mb-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-border"
      >
        {items.map((item, index) => {
          const selected = item.id === current?.id;
          return (
            <button
              key={item.id}
              ref={(node) => {
                refs.current[index] = node;
              }}
              id={`${base}-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${base}-panel-${item.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(item.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={cn(
                "-mb-px inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors sm:min-h-10",
                selected
                  ? "border-primary text-text"
                  : "border-transparent text-text-muted hover:text-text",
              )}
            >
              {item.icon ? <span aria-hidden>{item.icon}</span> : null}
              {item.label}
            </button>
          );
        })}
      </div>
      {current ? (
        <div
          role="tabpanel"
          id={`${base}-panel-${current.id}`}
          aria-labelledby={`${base}-tab-${current.id}`}
          tabIndex={0}
          className="outline-offset-4"
        >
          {current.content}
        </div>
      ) : null}
    </div>
  );
}
