import { ArrowLeftRight, Eraser, FileText, Play } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Button } from "../../components/common/Button";
import { Checkbox } from "../../components/common/Checkbox";
import { CopyButton } from "../../components/common/CopyButton";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { Notice } from "../../components/common/Notice";
import { Panel } from "../../components/common/Panel";
import { Segmented } from "../../components/common/Segmented";
import { ShareSettingsButton } from "../../components/common/ShareSettings";
import { StatusBadge } from "../../components/common/StatusBadge";
import { UndoBar } from "../../components/common/UndoBar";
import { CodeEditor } from "../../components/editors/CodeEditor";
import type { CodeEditorHandle } from "../../components/editors/types";
import { SplitAction, SplitButton, SplitWorkspace } from "../../components/layout/SplitWorkspace";
import { ToolShell } from "../../components/layout/ToolShell";
import { useDebounced } from "../../hooks/useDebounced";
import { useDraft } from "../../hooks/useDraft";
import { useSharedOptions } from "../../hooks/useSharedOptions";
import { getGuide } from "../../i18n";
import { formatNumber } from "../../i18n/format";
import { useT } from "../../i18n/useT";
import { oneOf, readParam } from "../../lib/share";
import { getTool } from "../../registry/tools.meta";
import type { Delimiter } from "./core/csv";
import {
  DEFAULT_OPTIONS,
  FORMATS,
  convertData,
  type ConvertOptions,
  type DataFormat,
} from "./core/convert";

const LARGE_INPUT = 200_000;
const LABEL: Record<DataFormat, string> = { json: "JSON", yaml: "YAML", toml: "TOML", csv: "CSV" };
const SAMPLE = {
  json: "convert.sample.json",
  yaml: "convert.sample.yaml",
  toml: "convert.sample.toml",
  csv: "convert.sample.csv",
} as const;

export function DataConverter() {
  const t = useT();
  const tool = getTool("data-converter");
  const [from, setFrom] = useState<DataFormat>("json");
  const [to, setTo] = useState<DataFormat>("yaml");
  const [input, setInput] = useState("");
  const [options, setOptions] = useState<ConvertOptions>(DEFAULT_OPTIONS);
  const [cleared, setCleared] = useState<string | null>(null);
  const [ranLarge, setRanLarge] = useState<string | null>(null);
  const editor = useRef<CodeEditorHandle>(null);

  useDraft("data-converter", input, setInput);
  // Share link: the two formats only; never the text. The two are never equal.
  useSharedOptions((params) => {
    const sharedFrom = readParam(params, "from", oneOf(FORMATS));
    const sharedTo = readParam(params, "to", oneOf(FORMATS));
    if (sharedFrom && sharedTo && sharedFrom !== sharedTo) {
      setFrom(sharedFrom);
      setTo(sharedTo);
    }
  });

  const large = input.length > LARGE_INPUT;
  const debounced = useDebounced(input, 200);
  // Large input was edited after its last run: the output belongs to the older text.
  const stale = large && ranLarge !== null && ranLarge !== input;
  // Large input is converted only on request, so typing in it stays responsive.
  const source = large ? (ranLarge ?? "") : input === "" ? "" : debounced;
  const result = useMemo(
    () => (source === "" ? null : convertData(source, from, to, options)),
    [source, from, to, options],
  );

  const [kept, setKept] = useState({ text: "", key: "" });
  const key = `${from}>${to}>${JSON.stringify(options)}`;
  if (result?.ok && (result.value.text !== kept.text || kept.key !== key)) {
    setKept({ text: result.value.text, key });
  }
  const shown = result?.ok ? result.value.text : kept.key === key ? kept.text : "";
  const error = result && !result.ok ? result.error : null;
  const losses = result?.ok ? result.value.losses : [];
  const position = error?.position;

  const setOption = <K extends keyof ConvertOptions>(name: K, value: ConvertOptions[K]) =>
    setOptions((current) => ({ ...current, [name]: value }));

  const swap = () => {
    if (!result?.ok) return;
    setInput(result.value.text);
    setRanLarge(null);
    setFrom(to);
    setTo(from);
  };
  const clear = () => {
    if (input === "") return;
    setCleared(input);
    setInput("");
    setRanLarge(null);
  };

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      toolbar={
        <>
          <span aria-hidden className="text-sm text-text-muted">
            {t("convert.from")}
          </span>
          <Segmented<DataFormat>
            label={t("convert.from")}
            value={from}
            // Picking the format the other side already has swaps them, so the two never match.
            onChange={(next) => {
              if (next === to) setTo(from);
              setFrom(next);
            }}
            options={FORMATS.map((value) => ({ value, label: LABEL[value] }))}
          />
          <span aria-hidden className="text-sm text-text-muted">
            {t("convert.to")}
          </span>
          <Segmented<DataFormat>
            label={t("convert.to")}
            value={to}
            onChange={(next) => {
              if (next === from) setFrom(to);
              setTo(next);
            }}
            options={FORMATS.map((value) => ({ value, label: LABEL[value] }))}
          />
          {large ? (
            <Button
              variant="primary"
              icon={<Play aria-hidden className="size-4" />}
              onClick={() => setRanLarge(input)}
            >
              {t("convert.run")}
            </Button>
          ) : null}
          <ShareSettingsButton params={{ from, to }} />
        </>
      }
      notice={
        error || losses.length > 0 || large || cleared !== null ? (
          <div className="space-y-2">
            {error ? (
              <ErrorBanner
                title={error.message}
                detail={error.detail}
                locationLabel={
                  position
                    ? t("convert.location", { line: position.line, column: position.column })
                    : undefined
                }
                onJump={
                  position ? () => editor.current?.goTo(position.line, position.column) : undefined
                }
              />
            ) : null}
            {losses.length > 0 ? (
              <Notice tone="warning">
                <p className="font-medium">{t("convert.lossTitle")}</p>
                <ul className="list-disc pl-5">
                  {losses.map((loss) => (
                    <li key={loss}>{loss}</li>
                  ))}
                </ul>
              </Notice>
            ) : null}
            {large ? <Notice tone="info">{t("convert.large")}</Notice> : null}
            {cleared !== null ? (
              <UndoBar
                message={t("undo.cleared")}
                onUndo={() => {
                  setInput(cleared);
                  setCleared(null);
                }}
                onExpire={() => setCleared(null)}
              />
            ) : null}
          </div>
        ) : null
      }
      status={
        <>
          {result ? (
            <StatusBadge tone={result.ok ? "success" : "danger"}>
              {result.ok ? t("status.valid") : t("status.invalid")}
            </StatusBadge>
          ) : null}
          <span className="tabular-nums">
            {t("common.chars", { count: formatNumber(input.length) })}
          </span>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <details className="rounded-lg border border-border bg-surface">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
            {t("convert.options")}
          </summary>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border p-3">
            {to === "json" || to === "yaml" ? (
              <div className="flex items-center gap-2">
                <span className="text-sm text-text-muted">{t("convert.indent")}</span>
                <Segmented<"2" | "4" | "tab">
                  label={t("convert.indent")}
                  value={String(options.indent) as "2" | "4" | "tab"}
                  onChange={(value) =>
                    setOption("indent", value === "tab" ? "tab" : value === "4" ? 4 : 2)
                  }
                  options={[
                    { value: "2", label: "2" },
                    { value: "4", label: "4" },
                    ...(to === "json"
                      ? [{ value: "tab" as const, label: t("convert.indentTab") }]
                      : []),
                  ]}
                />
              </div>
            ) : null}
            {from === "csv" || to === "csv" ? (
              <>
                <Segmented<Delimiter>
                  label={t("convert.delimiter")}
                  value={options.delimiter}
                  onChange={(value) => setOption("delimiter", value)}
                  options={[
                    { value: ",", label: t("convert.delimComma") },
                    { value: ";", label: t("convert.delimSemicolon") },
                    { value: "\t", label: t("convert.delimTab") },
                    { value: "|", label: t("convert.delimPipe") },
                  ]}
                />
              </>
            ) : null}
            {from === "csv" ? (
              <>
                <Checkbox
                  label={t("convert.header")}
                  checked={options.header}
                  onChange={(event) => setOption("header", event.target.checked)}
                />
                <Checkbox
                  label={t("convert.infer")}
                  checked={options.infer}
                  onChange={(event) => setOption("infer", event.target.checked)}
                />
              </>
            ) : null}
            {to === "csv" ? (
              <Checkbox
                label={t("convert.flatten")}
                checked={options.flatten}
                onChange={(event) => setOption("flatten", event.target.checked)}
              />
            ) : null}
          </div>
        </details>

        <SplitWorkspace
          actions={
            <>
              <SplitAction>
                <SplitButton
                  variant="primary"
                  icon={<ArrowLeftRight aria-hidden className="size-4" />}
                  onClick={swap}
                  disabled={!result?.ok || stale}
                >
                  {t("action.swap")}
                </SplitButton>
              </SplitAction>
              <SplitAction>
                <SplitButton
                  icon={<FileText aria-hidden className="size-4" />}
                  onClick={() => {
                    setInput(t(SAMPLE[from]));
                    setRanLarge(null);
                  }}
                >
                  {t("action.sample")}
                </SplitButton>
              </SplitAction>
              <SplitAction>
                <SplitButton
                  icon={<Eraser aria-hidden className="size-4" />}
                  onClick={clear}
                  disabled={input === ""}
                >
                  {t("action.clear")}
                </SplitButton>
              </SplitAction>
            </>
          }
          left={
            <Panel title={LABEL[from]} expandable>
              <CodeEditor
                ref={editor}
                language={from === "json" ? "json" : "text"}
                value={input}
                onChange={setInput}
                ariaLabel={t("convert.inputLabel")}
                placeholder={t("convert.placeholder")}
              />
            </Panel>
          }
          right={
            <Panel
              title={
                (error || stale) && shown !== ""
                  ? `${LABEL[to]} · ${t("convert.previous")}`
                  : LABEL[to]
              }
              expandable
              actions={<CopyButton iconOnly text={shown} disabled={shown === ""} />}
            >
              <CodeEditor
                language={to === "json" ? "json" : "text"}
                readOnly
                value={shown}
                ariaLabel={t("convert.outputLabel")}
                placeholder={t("json.outputPlaceholder")}
              />
            </Panel>
          }
        />
      </div>
    </ToolShell>
  );
}
