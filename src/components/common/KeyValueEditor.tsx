import { Plus, X } from "lucide-react";
import { Button } from "./Button";
import { IconButton } from "./IconButton";

export type KeyValuePair = readonly [key: string, value: string];

export interface KeyValueEditorProps {
  /** Rows in order; the same key may appear more than once. */
  rows: ReadonlyArray<KeyValuePair>;
  onChange: (rows: KeyValuePair[]) => void;
  keyLabel: string;
  valueLabel: string;
  /** Accessible name for a row's controls, e.g. "tham số 2". */
  rowLabel: (index: number) => string;
  removeLabel: (index: number) => string;
  addLabel: string;
  emptyText: string;
}

const cell =
  "min-h-11 w-full min-w-0 rounded-md border border-border-strong bg-surface px-2 py-1.5 font-mono text-[13.5px] text-text sm:min-h-9";

/**
 * Editable key=value table that keeps order and repeated keys (URL query parameters). It is controlled:
 * the parent owns the rows (docs/design/new-tools-spec.md §3, C2).
 */
export function KeyValueEditor({
  rows,
  onChange,
  keyLabel,
  valueLabel,
  rowLabel,
  removeLabel,
  addLabel,
  emptyText,
}: KeyValueEditorProps) {
  const update = (index: number, pair: KeyValuePair) =>
    onChange(rows.map((row, i) => (i === index ? pair : row)));

  return (
    <div className="flex flex-col gap-2 p-3">
      {rows.length === 0 ? <p className="text-sm text-text-muted">{emptyText}</p> : null}
      <ul className="flex flex-col gap-2">
        {rows.map(([key, value], index) => (
          <li key={index}>
            <div role="group" aria-label={rowLabel(index)} className="flex items-center gap-2">
              <input
                aria-label={`${keyLabel} (${rowLabel(index)})`}
                className={cell}
                value={key}
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                onChange={(event) => update(index, [event.target.value, value])}
              />
              <span aria-hidden className="text-text-muted">
                {"="}
              </span>
              <input
                aria-label={`${valueLabel} (${rowLabel(index)})`}
                className={cell}
                value={value}
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                onChange={(event) => update(index, [key, event.target.value])}
              />
              <IconButton
                label={removeLabel(index)}
                icon={<X aria-hidden className="size-4" />}
                onClick={() => onChange(rows.filter((_, i) => i !== index))}
              />
            </div>
          </li>
        ))}
      </ul>
      <div>
        <Button
          variant="secondary"
          icon={<Plus aria-hidden className="size-4" />}
          onClick={() => onChange([...rows, ["", ""]])}
        >
          {addLabel}
        </Button>
      </div>
    </div>
  );
}
