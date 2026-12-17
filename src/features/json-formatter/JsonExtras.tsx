import { Wrench } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/common/Button";
import { CopyButton } from "../../components/common/CopyButton";
import { Textarea } from "../../components/common/Input";
import { Dialog } from "../../components/common/Dialog";
import { useT } from "../../i18n/useT";
import type { MessageKey } from "../../i18n";
import { parseJson } from "./core/json";
import { repairJson, type Repair, type RepairKind } from "./core/repair";
import { toTypeScript } from "./core/typescript";

/** Texts above this size are not scanned on every keystroke. */
const MAX_SCAN = 400_000;
const PREVIEW_LINES = 6;
const KINDS: RepairKind[] = ["singleQuotes", "trailingCommas", "comments", "unquotedKeys"];

export interface ExtrasState {
  parsed: ReturnType<typeof parseJson> | null;
  repair: Repair | null;
}

let last: { text: string; offered: boolean; state: ExtrasState } | null = null;

/** Parses and tries the repair once per text (the notice callback and the component share it). */
export function analyzeExtras(text: string, canReplace: boolean): ExtrasState {
  if (last && last.text === text && last.offered === canReplace) return last.state;
  const scan = text.trim() !== "" && text.length <= MAX_SCAN;
  const parsed = scan ? parseJson(text) : null;
  const repair = parsed && !parsed.ok && canReplace ? repairJson(text) : null;
  const state = { parsed, repair };
  last = { text, offered: canReplace, state };
  return state;
}

export interface JsonExtrasProps {
  /** The left editor's text. */
  text: string;
  /** Replaces the left editor's text; without it the repair is not offered (nothing could apply it). */
  onReplace?: (text: string) => void;
}

/**
 * Broken JSON that a few mechanical fixes would repair gets a preview and an Apply button (the user
 * decides); valid JSON gets "Sang TypeScript". Both run on the page, on the text in the editor.
 */
export function JsonExtras({ text, onReplace }: JsonExtrasProps) {
  const t = useT();
  const [showChanges, setShowChanges] = useState(false);
  const [tsOpen, setTsOpen] = useState(false);
  const { parsed, repair } = analyzeExtras(text, onReplace !== undefined);
  const types = tsOpen && parsed?.ok ? toTypeScript(parsed.value) : "";

  if (repair && onReplace) {
    const parts = KINDS.filter((kind) => repair.changes[kind] > 0).map((kind) =>
      t(`json.repair.${kind}` as MessageKey, { count: repair.changes[kind] }),
    );
    return (
      <section
        aria-label={t("json.repair.title", { count: repair.total })}
        className="space-y-2 rounded-md border border-info bg-[color-mix(in_srgb,var(--color-info)_8%,var(--color-surface))] p-3 text-sm"
      >
        <div className="flex flex-wrap items-center gap-2">
          <Wrench aria-hidden className="size-4 shrink-0 text-info-fg" />
          <p className="min-w-0 flex-1 font-medium">
            {t("json.repair.title", { count: repair.total })}
            <span className="font-normal text-text-muted">{` (${parts.join(", ")})`}</span>
          </p>
          <Button variant="ghost" onClick={() => setShowChanges((value) => !value)}>
            {showChanges ? t("json.repair.hide") : t("json.repair.preview")}
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              onReplace(repair.text);
              setShowChanges(false);
            }}
          >
            {t("json.repair.apply")}
          </Button>
        </div>
        {showChanges ? (
          <div className="space-y-1 font-mono text-[13px]">
            {repair.lines.slice(0, PREVIEW_LINES).map((line) => (
              <div
                key={line.line}
                className="overflow-x-auto rounded border border-border bg-surface p-2"
              >
                <p className="text-text-muted">{t("json.repair.line", { line: line.line })}</p>
                <p className="whitespace-pre text-danger">{`- ${line.before}`}</p>
                <p className="whitespace-pre text-success-fg">{`+ ${line.after}`}</p>
              </div>
            ))}
            {repair.lines.length > PREVIEW_LINES ? (
              <p className="text-text-muted">
                {t("json.repair.more", { count: repair.lines.length - PREVIEW_LINES })}
              </p>
            ) : null}
            <p className="font-sans text-text-muted">{t("json.repair.note")}</p>
          </div>
        ) : null}
      </section>
    );
  }

  if (parsed?.ok) {
    return (
      <div className="flex justify-end">
        <Button variant="ghost" onClick={() => setTsOpen(true)}>
          {t("json.ts.open")}
        </Button>
        <Dialog open={tsOpen} onClose={() => setTsOpen(false)} title={t("json.ts.title")}>
          <div className="space-y-3">
            <p className="text-sm text-text-muted">{t("json.ts.hint")}</p>
            <Textarea
              label={t("json.ts.code")}
              readOnly
              rows={14}
              spellCheck={false}
              value={types}
              className="max-h-[50dvh] text-[13px]"
            />
            <CopyButton text={types} variant="secondary" />
          </div>
        </Dialog>
      </div>
    );
  }
  return null;
}
