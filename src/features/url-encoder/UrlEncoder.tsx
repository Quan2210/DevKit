import { ArrowLeftRight, Eraser, FileText } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Button } from "../../components/common/Button";
import { CopyButton } from "../../components/common/CopyButton";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { Textarea } from "../../components/common/Input";
import { KeyValueEditor, type KeyValuePair } from "../../components/common/KeyValueEditor";
import { Notice } from "../../components/common/Notice";
import { Panel } from "../../components/common/Panel";
import { Segmented } from "../../components/common/Segmented";
import { StatusBadge } from "../../components/common/StatusBadge";
import { UndoBar } from "../../components/common/UndoBar";
import { ValueRow } from "../../components/common/ValueRow";
import { CodeEditor, type CodeEditorHandle } from "../../components/editors/CodeEditor";
import { SplitAction, SplitButton, SplitWorkspace } from "../../components/layout/SplitWorkspace";
import { ToolShell } from "../../components/layout/ToolShell";
import { useDebounced } from "../../hooks/useDebounced";
import { useDraft } from "../../hooks/useDraft";
import { useHotkeys } from "../../hooks/useHotkeys";
import { getGuide } from "../../i18n";
import type { MessageKey } from "../../i18n";
import { formatNumber } from "../../i18n/format";
import { useT } from "../../i18n/useT";
import { MOD_ENTER_ARIA, MOD_ENTER_LABEL } from "../../lib/shortcuts";
import { getTool } from "../../registry/tools.meta";
import {
  convertUrlText,
  looksDoubleEncoded,
  parseUrl,
  withParams,
  type UrlEncodeKind,
  type UrlMode,
} from "./core/url";

type View = "codec" | "parse";

const KIND_HINT: Record<UrlEncodeKind, MessageKey> = {
  component: "url.kindHintComponent",
  url: "url.kindHintUrl",
  form: "url.kindHintForm",
};

export function UrlEncoder() {
  const t = useT();
  const tool = getTool("url-encoder");
  const [view, setView] = useState<View>("codec");
  const [input, setInput] = useState("");
  const [mode, setMode] = useState<UrlMode>("encode");
  const [kind, setKind] = useState<UrlEncodeKind>("component");
  const [parseText, setParseText] = useState("");
  const [override, setOverride] = useState<KeyValuePair[] | null>(null);
  const [cleared, setCleared] = useState<{ view: View; text: string } | null>(null);
  const editor = useRef<CodeEditorHandle>(null);

  useDraft("url-encoder", input, setInput);

  const debounced = useDebounced(input, 150);
  const source = input === "" ? "" : debounced;
  const result = useMemo(() => convertUrlText(source, mode, kind), [source, mode, kind]);
  const [kept, setKept] = useState({
    value: "",
    mode: "encode" as UrlMode,
    kind: "component" as UrlEncodeKind,
  });
  if (result.ok && (result.value !== kept.value || kept.mode !== mode || kept.kind !== kind)) {
    setKept({ value: result.value, mode, kind });
  }
  // Output from another mode or kind is a different kind of text, so it is never shown (as in Base64).
  const lastGood = kept.mode === mode && kept.kind === kind ? kept.value : "";
  const encoding = mode === "encode";
  const codecError = !result.ok && source !== "" ? result.error : null;
  const position = codecError?.position;
  const doubleEncoded = !encoding && source !== "" && result.ok && looksDoubleEncoded(source);

  const parsed = useMemo(() => (parseText.trim() === "" ? null : parseUrl(parseText)), [parseText]);
  const parts = parsed?.ok ? parsed.value : null;
  const parseError = parsed && !parsed.ok ? parsed.error : null;
  const params: ReadonlyArray<KeyValuePair> = override ?? parts?.params ?? [];
  const rebuilt = parts && override ? withParams(parts, override) : null;

  const swap = () => {
    if (input === "") return;
    const current = convertUrlText(input, mode, kind);
    if (!current.ok) return;
    setInput(current.value);
    setMode(encoding ? "decode" : "encode");
  };
  const clear = () => {
    if (view === "codec") {
      if (input === "") return;
      setCleared({ view, text: input });
      setInput("");
      setKept({ value: "", mode, kind });
    } else {
      if (parseText === "") return;
      setCleared({ view, text: parseText });
      setParseText("");
      setOverride(null);
    }
  };
  const sample = () => {
    if (view === "codec") setInput(t(encoding ? "url.sampleEncode" : "url.sampleDecode"));
    else {
      setParseText(t("url.parseSample"));
      setOverride(null);
    }
  };

  useHotkeys([
    { key: "Enter", mod: true, allowInInput: true, handler: view === "codec" ? swap : () => {} },
  ]);

  const notice =
    codecError || parseError || cleared || doubleEncoded ? (
      <div className="space-y-2">
        {view === "codec" && codecError ? (
          <ErrorBanner
            title={t("url.invalid")}
            detail={codecError.message}
            locationLabel={
              position
                ? t("url.location", { line: position.line, column: position.column })
                : undefined
            }
            onJump={
              position ? () => editor.current?.goTo(position.line, position.column) : undefined
            }
          />
        ) : null}
        {view === "parse" && parseError ? <ErrorBanner title={parseError.message} /> : null}
        {view === "codec" && doubleEncoded ? (
          <Notice tone="info">
            <div className="flex flex-wrap items-center gap-3">
              <span>{t("url.doubleEncoded")}</span>
              <Button
                variant="secondary"
                onClick={() => {
                  if (result.ok) setInput(result.value);
                }}
              >
                {t("url.decodeAgain")}
              </Button>
            </div>
          </Notice>
        ) : null}
        {cleared ? (
          <UndoBar
            message={t("undo.cleared")}
            onUndo={() => {
              if (cleared.view === "codec") setInput(cleared.text);
              else setParseText(cleared.text);
              setCleared(null);
            }}
            onExpire={() => setCleared(null)}
          />
        ) : null}
      </div>
    ) : null;

  const viewSwitch = (
    <Segmented<View>
      label={t("url.view")}
      value={view}
      onChange={setView}
      options={[
        { value: "codec", label: t("url.viewCodec") },
        { value: "parse", label: t("url.viewParse") },
      ]}
    />
  );

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      fill={view === "codec"}
      toolbar={
        view === "parse" ? (
          <>
            {viewSwitch}
            <Button
              icon={<FileText aria-hidden className="size-4" />}
              variant="secondary"
              onClick={sample}
            >
              {t("action.sample")}
            </Button>
            <Button
              icon={<Eraser aria-hidden className="size-4" />}
              variant="secondary"
              onClick={clear}
              disabled={parseText === ""}
            >
              {t("action.clear")}
            </Button>
          </>
        ) : (
          viewSwitch
        )
      }
      notice={notice}
      status={
        view === "codec" ? (
          <>
            {!encoding && source !== "" ? (
              <StatusBadge tone={result.ok ? "success" : "danger"}>
                {result.ok ? t("status.valid") : t("status.invalid")}
              </StatusBadge>
            ) : null}
            <span className="tabular-nums">
              {t("common.chars", { count: formatNumber(input.length) })}
            </span>
            <span className="text-text-muted">{t(KIND_HINT[kind])}</span>
          </>
        ) : parts ? (
          <span className="tabular-nums">{t("url.paramCount", { count: params.length })}</span>
        ) : (
          <span>{t("url.parseEmpty")}</span>
        )
      }
    >
      {view === "codec" ? (
        <SplitWorkspace
          actions={
            <>
              <SplitAction>
                <Segmented<UrlMode>
                  label={t("common.mode")}
                  stacked
                  value={mode}
                  onChange={setMode}
                  options={[
                    {
                      value: "encode",
                      label: t("url.encode"),
                      icon: <span aria-hidden>{"%"}</span>,
                    },
                    {
                      value: "decode",
                      label: t("url.decode"),
                      icon: <span aria-hidden>{"Aa"}</span>,
                    },
                  ]}
                />
              </SplitAction>
              <SplitAction>
                <Segmented<UrlEncodeKind>
                  label={t("url.kind")}
                  stacked
                  value={kind}
                  onChange={setKind}
                  options={[
                    { value: "component", label: t("url.kindComponent") },
                    { value: "url", label: t("url.kindUrl") },
                    { value: "form", label: t("url.kindForm") },
                  ]}
                />
              </SplitAction>
              <SplitAction>
                <SplitButton
                  icon={<ArrowLeftRight aria-hidden className="size-4" />}
                  onClick={swap}
                  title={
                    view === "codec"
                      ? t("shortcut.hint", { label: t("action.swap"), keys: MOD_ENTER_LABEL })
                      : undefined
                  }
                  aria-keyshortcuts={view === "codec" ? MOD_ENTER_ARIA : undefined}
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
            <Panel title={encoding ? t("url.text") : t("url.encoded")} expandable>
              <CodeEditor
                ref={editor}
                language="text"
                value={input}
                onChange={setInput}
                ariaLabel={t("url.inputLabel")}
                placeholder={t(encoding ? "url.placeholderEncode" : "url.placeholderDecode")}
              />
            </Panel>
          }
          right={
            <Panel
              title={
                codecError && lastGood !== ""
                  ? t("common.previous", { title: encoding ? t("url.encoded") : t("url.text") })
                  : encoding
                    ? t("url.encoded")
                    : t("url.text")
              }
              expandable
              actions={<CopyButton iconOnly text={lastGood} disabled={lastGood === ""} />}
            >
              <CodeEditor
                language="text"
                readOnly
                value={lastGood}
                ariaLabel={t("url.outputLabel")}
                placeholder={t("json.outputPlaceholder")}
              />
            </Panel>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <Panel title={t("url.parseInput")}>
            <div className="p-3">
              <Textarea
                label={t("url.parseInput")}
                rows={3}
                spellCheck={false}
                autoCapitalize="off"
                autoComplete="off"
                placeholder={t("url.parsePlaceholder")}
                value={parseText}
                onChange={(event) => {
                  setParseText(event.target.value);
                  setOverride(null);
                }}
                hint={t("url.notLink")}
              />
            </div>
          </Panel>

          {parts ? (
            <>
              {parts.username || parts.password ? (
                <Notice tone="warning">{t("url.credentialsWarning")}</Notice>
              ) : null}
              <Panel title={t("url.parts")}>
                <div className="divide-y divide-border">
                  <ValueRow label={t("url.href")} value={parts.href} />
                  <ValueRow label={t("url.scheme")} value={parts.scheme} />
                  {parts.username ? (
                    <ValueRow label={t("url.username")} value={parts.username} />
                  ) : null}
                  {parts.password ? (
                    <ValueRow label={t("url.password")} value={parts.password} />
                  ) : null}
                  <ValueRow label={t("url.host")} value={parts.hostname} />
                  {parts.port ? <ValueRow label={t("url.port")} value={parts.port} /> : null}
                  <ValueRow label={t("url.path")} value={parts.pathname} />
                  {parts.pathnameDecoded !== parts.pathname ? (
                    <ValueRow label={t("url.pathDecoded")} value={parts.pathnameDecoded} />
                  ) : null}
                  {parts.hash ? <ValueRow label={t("url.hash")} value={parts.hash} /> : null}
                  {parts.hash && parts.hashDecoded !== parts.hash ? (
                    <ValueRow label={t("url.hashDecoded")} value={parts.hashDecoded} />
                  ) : null}
                </div>
              </Panel>
              <Panel title={t("url.params")}>
                {rebuilt ? (
                  <div className="border-b border-border">
                    <ValueRow
                      label={t("url.rebuilt")}
                      value={rebuilt}
                      hint={t("url.rebuiltHint")}
                    />
                  </div>
                ) : null}
                <KeyValueEditor
                  rows={params}
                  onChange={setOverride}
                  keyLabel={t("url.paramKey")}
                  valueLabel={t("url.paramValue")}
                  rowLabel={(index) => t("url.paramRow", { n: index + 1 })}
                  removeLabel={(index) => t("url.paramRemove", { n: index + 1 })}
                  addLabel={t("url.paramAdd")}
                  emptyText={t("url.paramsEmpty")}
                />
              </Panel>
            </>
          ) : parsed === null ? (
            <p className="rounded-lg border border-border bg-surface p-4 text-text-muted">
              {t("url.parseEmpty")}
            </p>
          ) : null}
        </div>
      )}
    </ToolShell>
  );
}
