import { ArrowLeftRight, Eraser, FileText } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Checkbox } from "../../components/common/Checkbox";
import { CopyButton } from "../../components/common/CopyButton";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { Panel } from "../../components/common/Panel";
import { Segmented } from "../../components/common/Segmented";
import { ShareSettingsButton } from "../../components/common/ShareSettings";
import { StatusBadge } from "../../components/common/StatusBadge";
import { UndoBar } from "../../components/common/UndoBar";
import { CodeEditor, type CodeEditorHandle } from "../../components/editors/CodeEditor";
import { SplitAction, SplitButton, SplitWorkspace } from "../../components/layout/SplitWorkspace";
import { ToolShell } from "../../components/layout/ToolShell";
import { useDebounced } from "../../hooks/useDebounced";
import { useDraft } from "../../hooks/useDraft";
import { useHotkeys } from "../../hooks/useHotkeys";
import { useSharedOptions } from "../../hooks/useSharedOptions";
import { getGuide } from "../../i18n";
import type { MessageKey } from "../../i18n";
import { formatNumber } from "../../i18n/format";
import { useT } from "../../i18n/useT";
import { flag, oneOf, readParam } from "../../lib/share";
import { MOD_ENTER_ARIA, MOD_ENTER_LABEL } from "../../lib/shortcuts";
import { getTool } from "../../registry/tools.meta";
import {
  convertEscape,
  DEFAULT_OPTIONS,
  ESCAPE_FORMATS,
  type EscapeFormat,
  type EscapeMode,
  type EscapeOptions,
  type HtmlScope,
  type JsQuote,
  type UnicodeStyle,
  type UrlScope,
} from "./core/escape";

const FORMAT_LABEL: Record<EscapeFormat, MessageKey> = {
  json: "escape.fmtJson",
  js: "escape.fmtJs",
  html: "escape.fmtHtml",
  url: "escape.fmtUrl",
  unicode: "escape.fmtUnicode",
  sql: "escape.fmtSql",
  csv: "escape.fmtCsv",
  regex: "escape.fmtRegex",
};

const HAS_WRAP: ReadonlyArray<EscapeFormat> = ["json", "js", "sql", "csv"];
const MODES: ReadonlyArray<EscapeMode> = ["escape", "unescape"];
const QUOTES: ReadonlyArray<JsQuote> = ["double", "single", "template"];
const HTML_SCOPES: ReadonlyArray<HtmlScope> = ["special", "nonAscii"];
const URL_SCOPES: ReadonlyArray<UrlScope> = ["component", "url"];
const STYLES: ReadonlyArray<UnicodeStyle> = ["u4", "brace"];

export function StringEscape() {
  const t = useT();
  const tool = getTool("string-escape");
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<EscapeMode>("escape");
  const [format, setFormat] = useState<EscapeFormat>("json");
  const [options, setOptions] = useState<EscapeOptions>(DEFAULT_OPTIONS);
  const [cleared, setCleared] = useState<string | null>(null);
  const editor = useRef<CodeEditorHandle>(null);

  useDraft("string-escape", input, setInput);
  // Share link: format, direction and options only; never the text.
  useSharedOptions((params) => {
    const sharedFormat = readParam(params, "format", oneOf(ESCAPE_FORMATS));
    if (sharedFormat) setFormat(sharedFormat);
    const sharedMode = readParam(params, "mode", oneOf(MODES));
    if (sharedMode) setMode(sharedMode);
    setOptions((current) => ({
      wrap: readParam(params, "wrap", flag) ?? current.wrap,
      jsQuote: readParam(params, "quote", oneOf(QUOTES)) ?? current.jsQuote,
      htmlScope: readParam(params, "html", oneOf(HTML_SCOPES)) ?? current.htmlScope,
      urlScope: readParam(params, "url", oneOf(URL_SCOPES)) ?? current.urlScope,
      unicodeStyle: readParam(params, "ustyle", oneOf(STYLES)) ?? current.unicodeStyle,
      onlyNonAscii: readParam(params, "ascii", flag) ?? current.onlyNonAscii,
    }));
  });

  const patch = (change: Partial<EscapeOptions>) => setOptions((cur) => ({ ...cur, ...change }));

  const debounced = useDebounced(input, 150);
  const source = input === "" ? "" : debounced;
  const result = useMemo(
    () => convertEscape(source, mode, format, options),
    [source, mode, format, options],
  );

  // The last good output is shown beside an error, but only for the same settings.
  const signature = `${mode}|${format}|${JSON.stringify(options)}`;
  const [kept, setKept] = useState({ value: "", signature });
  if (result.ok && (result.value !== kept.value || kept.signature !== signature)) {
    setKept({ value: result.value, signature });
  }
  const lastGood = kept.signature === signature ? kept.value : "";
  const error = !result.ok && source !== "" ? result.error : null;
  const position = error?.position;
  const escaping = mode === "escape";

  const swap = () => {
    if (input === "") return;
    const current = convertEscape(input, mode, format, options);
    if (!current.ok) return;
    setInput(current.value);
    setMode(escaping ? "unescape" : "escape");
  };
  const clear = () => {
    if (input === "") return;
    setCleared(input);
    setInput("");
    setKept({ value: "", signature });
  };
  const sample = () => {
    const raw = t("escape.sample");
    if (escaping) return setInput(raw);
    const encoded = convertEscape(raw, "escape", format, options);
    setInput(encoded.ok ? encoded.value : raw);
  };

  useHotkeys([{ key: "Enter", mod: true, allowInInput: true, handler: swap }]);

  const notice =
    error || cleared !== null ? (
      <div className="space-y-2">
        {error ? (
          <ErrorBanner
            title={t("escape.invalid")}
            detail={error.message}
            locationLabel={
              position
                ? t("escape.location", { line: position.line, column: position.column })
                : undefined
            }
            onJump={
              position ? () => editor.current?.goTo(position.line, position.column) : undefined
            }
          />
        ) : null}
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
    ) : null;

  const rawTitle = t("escape.raw");
  const escapedTitle = t("escape.escaped");

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      fill
      status={
        <>
          {!escaping && source !== "" ? (
            <StatusBadge tone={result.ok ? "success" : "danger"}>
              {result.ok ? t("status.valid") : t("status.invalid")}
            </StatusBadge>
          ) : null}
          <span className="tabular-nums">
            {t("escape.status", {
              input: formatNumber(input.length),
              output: formatNumber(lastGood.length),
            })}
          </span>
        </>
      }
      toolbar={
        <>
          <Segmented<EscapeFormat>
            label={t("escape.format")}
            value={format}
            onChange={setFormat}
            options={ESCAPE_FORMATS.map((value) => ({ value, label: t(FORMAT_LABEL[value]) }))}
          />
          {format === "js" ? (
            <Segmented<JsQuote>
              label={t("escape.quote")}
              value={options.jsQuote}
              onChange={(jsQuote) => patch({ jsQuote })}
              options={[
                { value: "double", label: t("escape.quoteDouble") },
                { value: "single", label: t("escape.quoteSingle") },
                { value: "template", label: t("escape.quoteTemplate") },
              ]}
            />
          ) : null}
          {format === "html" ? (
            <Segmented<HtmlScope>
              label={t("escape.htmlScope")}
              value={options.htmlScope}
              onChange={(htmlScope) => patch({ htmlScope })}
              options={[
                { value: "special", label: t("escape.htmlSpecial") },
                { value: "nonAscii", label: t("escape.htmlNonAscii") },
              ]}
            />
          ) : null}
          {format === "url" ? (
            <Segmented<UrlScope>
              label={t("escape.urlScope")}
              value={options.urlScope}
              onChange={(urlScope) => patch({ urlScope })}
              options={[
                { value: "component", label: t("escape.urlComponent") },
                { value: "url", label: t("escape.urlWhole") },
              ]}
            />
          ) : null}
          {format === "unicode" ? (
            <>
              <Segmented<UnicodeStyle>
                label={t("escape.unicodeStyle")}
                value={options.unicodeStyle}
                onChange={(unicodeStyle) => patch({ unicodeStyle })}
                options={[
                  { value: "u4", label: t("escape.styleU4") },
                  { value: "brace", label: t("escape.styleBrace") },
                ]}
              />
              <Checkbox
                label={t("escape.onlyNonAscii")}
                checked={options.onlyNonAscii}
                onChange={(event) => patch({ onlyNonAscii: event.target.checked })}
              />
            </>
          ) : null}
          {HAS_WRAP.includes(format) ? (
            <Checkbox
              label={t("escape.wrap")}
              checked={options.wrap}
              onChange={(event) => patch({ wrap: event.target.checked })}
            />
          ) : null}
          <ShareSettingsButton
            params={{
              format,
              mode,
              wrap: options.wrap ? "1" : undefined,
              quote: format === "js" ? options.jsQuote : undefined,
              html: format === "html" ? options.htmlScope : undefined,
              url: format === "url" ? options.urlScope : undefined,
              ustyle: format === "unicode" ? options.unicodeStyle : undefined,
              ascii: format === "unicode" ? (options.onlyNonAscii ? "1" : "0") : undefined,
            }}
          />
        </>
      }
      notice={notice}
    >
      <SplitWorkspace
        actions={
          <>
            <SplitAction>
              <Segmented<EscapeMode>
                label={t("escape.mode")}
                stacked
                value={mode}
                onChange={setMode}
                options={[
                  { value: "escape", label: t("escape.escape") },
                  { value: "unescape", label: t("escape.unescape") },
                ]}
              />
            </SplitAction>
            <SplitAction>
              <SplitButton
                icon={<ArrowLeftRight aria-hidden className="size-4" />}
                onClick={swap}
                title={t("shortcut.hint", { label: t("action.swap"), keys: MOD_ENTER_LABEL })}
                aria-keyshortcuts={MOD_ENTER_ARIA}
                disabled={!result.ok || lastGood === ""}
              >
                {t("action.swap")}
              </SplitButton>
            </SplitAction>
            <SplitAction>
              <SplitButton icon={<FileText aria-hidden className="size-4" />} onClick={sample}>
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
          <Panel title={escaping ? rawTitle : escapedTitle} expandable>
            <CodeEditor
              ref={editor}
              language="text"
              value={input}
              onChange={setInput}
              ariaLabel={t("escape.inputLabel")}
              placeholder={t(escaping ? "escape.placeholderEscape" : "escape.placeholderUnescape")}
            />
          </Panel>
        }
        right={
          <Panel
            title={
              error && lastGood !== ""
                ? t("common.previous", { title: escaping ? escapedTitle : rawTitle })
                : escaping
                  ? escapedTitle
                  : rawTitle
            }
            expandable
            actions={<CopyButton iconOnly text={lastGood} disabled={lastGood === ""} />}
          >
            <CodeEditor
              language="text"
              readOnly
              value={lastGood}
              ariaLabel={t("escape.outputLabel")}
              placeholder={t("json.outputPlaceholder")}
            />
          </Panel>
        }
      />
    </ToolShell>
  );
}
