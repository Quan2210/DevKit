import { Eraser } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "../../components/common/Button";
import { Checkbox } from "../../components/common/Checkbox";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { Input } from "../../components/common/Input";
import { MenuButton } from "../../components/common/MenuButton";
import { Notice } from "../../components/common/Notice";
import { Panel } from "../../components/common/Panel";
import { ShareSettingsButton } from "../../components/common/ShareSettings";
import { StatusBadge } from "../../components/common/StatusBadge";
import { ValueRow } from "../../components/common/ValueRow";
import { CodeEditor } from "../../components/editors/CodeEditor";
import type { CodeEditorHandle } from "../../components/editors/types";
import { ToolShell } from "../../components/layout/ToolShell";
import { useDebounced } from "../../hooks/useDebounced";
import { useDraft } from "../../hooks/useDraft";
import { useSharedOptions } from "../../hooks/useSharedOptions";
import { getGuide } from "../../i18n";
import type { MessageKey } from "../../i18n";
import { formatNumber } from "../../i18n/format";
import { useT } from "../../i18n/useT";
import { readParam, type Parser } from "../../lib/share";
import { getTool } from "../../registry/tools.meta";
import { FLAG_LIST, MAX_MATCHES, validateFlags, type Flag, type RegexRequest } from "./core/regex";
import { explainPattern } from "./core/explain";
import { createRegexRunner, type RunOutcome } from "./core/runner";
import { REFERENCE, SAMPLES } from "./samples";

const FLAG_LABEL: Record<Flag, MessageKey> = {
  d: "regex.flag.d",
  g: "regex.flag.g",
  i: "regex.flag.i",
  m: "regex.flag.m",
  s: "regex.flag.s",
  u: "regex.flag.u",
  y: "regex.flag.y",
};

/** Short meaning shown next to the chips, so the flags can be read without hovering. */
const FLAG_CAPTION: Record<Flag, MessageKey> = {
  d: "regex.cap.d",
  g: "regex.cap.g",
  i: "regex.cap.i",
  m: "regex.cap.m",
  s: "regex.cap.s",
  u: "regex.cap.u",
  y: "regex.cap.y",
};

/** Each flag letter once, in canonical order; anything else makes the whole value invalid. */
const parseFlags: Parser<string> = (raw) =>
  raw.length <= FLAG_LIST.length &&
  [...raw].every(
    (letter, index) =>
      (FLAG_LIST as readonly string[]).includes(letter) && raw.indexOf(letter) === index,
  )
    ? FLAG_LIST.filter((letter) => raw.includes(letter)).join("")
    : undefined;

export function RegexTester() {
  const t = useT();
  const tool = getTool("regex");
  const [pattern, setPattern] = useState("");
  const [flags, setFlags] = useState("g");
  const [text, setText] = useState("");
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [replacement, setReplacement] = useState("");
  const [done, setDone] = useState<{ request: RegexRequest; outcome: RunOutcome } | null>(null);
  const editor = useRef<CodeEditorHandle>(null);
  const [runner] = useState(createRegexRunner);
  const [explainOpen, setExplainOpen] = useState(false);

  useDraft("regex", text, setText);
  // Share link: the flags only; never the pattern, the replacement or the text.
  useSharedOptions((params) => {
    const sharedFlags = readParam(params, "flags", parseFlags);
    if (sharedFlags !== undefined) setFlags(sharedFlags);
  });
  // ^ or $ in a pattern run over several lines without flag m only ever sees the whole text.
  const needsMultilineHint =
    !flags.includes("m") && /(^|[^\\])[\^$]/.test(pattern) && text.includes("\n");
  // Only while the panel is open; a pattern this long is not something to read token by token.
  const explanation = useMemo(
    () => (explainOpen && pattern.length <= 2000 ? explainPattern(pattern) : []),
    [explainOpen, pattern],
  );

  const inputs = useMemo(
    () => ({ pattern, flags, text, replacement, replaceOpen }),
    [pattern, flags, text, replacement, replaceOpen],
  );
  const debounced = useDebounced(inputs, 150);
  const request = useMemo<RegexRequest | null>(
    () =>
      debounced.pattern === ""
        ? null
        : {
            pattern: debounced.pattern,
            flags: debounced.flags,
            text: debounced.text,
            replacement: debounced.replaceOpen ? debounced.replacement : null,
          },
    [debounced],
  );

  useEffect(() => () => runner.dispose(), [runner]);
  useEffect(() => {
    if (!request) {
      runner.dispose(); // cancels a run that is still going
      return;
    }
    let live = true;
    void runner.run(request).then((outcome) => {
      if (live && outcome.kind !== "cancelled") setDone({ request, outcome });
    });
    return () => {
      live = false;
    };
  }, [request, runner]);

  const current = request && done?.request === request ? done.outcome : null;
  const running = request !== null && current === null;
  const output = current?.kind === "done" && current.result.ok ? current.result.value : null;
  const error = current?.kind === "done" && !current.result.ok ? current.result.error : null;
  const timedOut = current?.kind === "timeout";
  const flagError = useMemo(() => {
    const checked = validateFlags(flags);
    return checked.ok ? null : checked.error.message;
  }, [flags]);

  const ranges = useMemo(
    () =>
      output
        ? output.matches.map((m) => ({
            from: m.index,
            to: m.index + m.length,
            ordinal: m.ordinal,
          }))
        : [],
    [output],
  );
  // Ranges refer to the text the run used; show them only while the editor still holds that text.
  const matches = request && request.text === text ? ranges : [];

  const toggleFlag = (flag: Flag, on: boolean) =>
    setFlags(FLAG_LIST.filter((f) => (f === flag ? on : flags.includes(f))).join(""));

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      toolbar={
        <>
          <MenuButton
            label={t("action.sample")}
            items={SAMPLES.map((sample) => ({
              label: t(sample.label),
              onSelect: () => {
                setPattern(sample.pattern);
                setFlags(sample.flags);
                setText(t(sample.text));
              },
            }))}
          />
          <Button
            variant="secondary"
            icon={<Eraser aria-hidden className="size-4" />}
            disabled={pattern === "" && text === ""}
            onClick={() => {
              setPattern("");
              setText("");
            }}
          >
            {t("action.clear")}
          </Button>
        </>
      }
      notice={
        error || timedOut || flagError || output?.truncated || needsMultilineHint ? (
          <div className="space-y-2">
            {flagError ? <ErrorBanner title={flagError} /> : null}
            {error && !flagError ? (
              <ErrorBanner id="regex-error" title={error.message} detail={error.detail} />
            ) : null}
            {timedOut ? (
              <ErrorBanner title={t("regex.timeoutTitle")} detail={t("regex.timeoutDetail")} />
            ) : null}
            {needsMultilineHint ? <Notice tone="info">{t("regex.multilineHint")}</Notice> : null}
            {output?.truncated ? (
              <Notice tone="warning">
                {t("regex.truncated", { max: formatNumber(MAX_MATCHES) })}
              </Notice>
            ) : null}
          </div>
        ) : null
      }
      status={
        <>
          {pattern !== "" && !error && !flagError && !timedOut ? (
            <StatusBadge tone="success">{t("regex.valid")}</StatusBadge>
          ) : null}
          <span role="status" className="tabular-nums">
            {running
              ? t("regex.running")
              : timedOut
                ? t("regex.stopped")
                : output
                  ? t("regex.count", { count: formatNumber(output.matches.length) })
                  : error || flagError
                    ? t("regex.invalidStatus")
                    : t("regex.empty")}
          </span>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-64 flex-1">
            <Input
              label={t("regex.pattern")}
              className="font-mono"
              spellCheck={false}
              autoCapitalize="off"
              autoComplete="off"
              placeholder={t("regex.patternPlaceholder")}
              error={error && !flagError ? error.message : undefined}
              value={pattern}
              onChange={(event) => setPattern(event.target.value)}
            />
          </div>
          <div role="group" aria-label={t("regex.flags")} className="flex flex-wrap items-center">
            {FLAG_LIST.map((flag) => (
              <Checkbox
                key={flag}
                label={t(FLAG_LABEL[flag])}
                shortLabel={<span className="font-mono">{flag}</span>}
                checked={flags.includes(flag)}
                onChange={(event) => toggleFlag(flag, event.target.checked)}
              />
            ))}
          </div>
          <ShareSettingsButton params={{ flags: flags === "" ? undefined : flags }} />
        </div>
        <ul
          aria-hidden
          data-testid="regex-flag-captions"
          className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-text-muted"
        >
          {FLAG_LIST.map((flag) => (
            <li key={flag} className={flags.includes(flag) ? "font-medium text-text" : undefined}>
              <code className="mr-1 font-mono">{flag}</code>
              {t(FLAG_CAPTION[flag])}
            </li>
          ))}
        </ul>

        <div className="grid gap-3 lg:grid-cols-2">
          <Panel title={t("regex.testText")} expandable>
            <div className="h-64 lg:h-80">
              <CodeEditor
                ref={editor}
                language="text"
                value={text}
                onChange={setText}
                matches={matches}
                ariaLabel={t("regex.testText")}
                placeholder={t("regex.testPlaceholder")}
              />
            </div>
          </Panel>
          <Panel title={t("regex.results")}>
            <div className="max-h-80 min-h-64 overflow-auto">
              {output && output.matches.length === 0 ? (
                <p className="p-4 text-text-muted">{t("regex.noMatch")}</p>
              ) : null}
              {!output ? (
                <p className="p-4 text-text-muted">
                  {timedOut
                    ? t("regex.stopped")
                    : error || flagError
                      ? t("regex.invalidResult")
                      : t("regex.empty")}
                </p>
              ) : null}
              {output && output.matches.length > 0 ? (
                <ol aria-label={t("regex.matchList")} className="divide-y divide-border">
                  {output.matches.map((match) => (
                    <li key={match.ordinal}>
                      <button
                        type="button"
                        aria-label={t("regex.jump", { n: match.ordinal })}
                        className="block w-full px-3 py-2 text-left hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-primary"
                        onClick={() => editor.current?.select(match.index)}
                      >
                        <span className="flex flex-wrap items-baseline gap-x-3">
                          <span className="tabular-nums text-text-muted">{match.ordinal}</span>
                          <code className="break-all">
                            {match.text === "" ? t("regex.emptyMatch") : match.text}
                          </code>
                          <span className="text-[13px] text-text-muted tabular-nums">
                            {t("regex.matchAt", { index: match.index, length: match.length })}
                          </span>
                        </span>
                        {match.groups.length > 0 ? (
                          <span className="mt-1 flex flex-col gap-0.5 pl-6 text-[13.5px]">
                            {match.groups.map((group) => (
                              <span key={group.number} className="font-mono break-all">
                                <span className="text-text-muted">
                                  {group.name ? `${group.name}` : `$${group.number}`}
                                  {" = "}
                                </span>
                                {group.value === null ? (
                                  <span className="text-text-muted">{t("regex.groupNone")}</span>
                                ) : (
                                  group.value
                                )}
                              </span>
                            ))}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  ))}
                </ol>
              ) : null}
            </div>
          </Panel>
        </div>

        <details
          className="rounded-lg border border-border bg-surface"
          onToggle={(event) => setReplaceOpen(event.currentTarget.open)}
        >
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
            {t("regex.replace")}
          </summary>
          <div className="flex flex-col gap-3 border-t border-border p-3">
            <Input
              label={t("regex.replaceLabel")}
              className="font-mono"
              spellCheck={false}
              autoComplete="off"
              hint={t("regex.replaceHint")}
              value={replacement}
              onChange={(event) => setReplacement(event.target.value)}
            />
            {output && output.replaced !== null ? (
              <div className="rounded-md border border-border">
                <ValueRow label={t("regex.replaceResult")} value={output.replaced} />
              </div>
            ) : null}
          </div>
        </details>

        <details
          className="rounded-lg border border-border bg-surface"
          onToggle={(event) => setExplainOpen(event.currentTarget.open)}
        >
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
            {t("regex.explain")}
          </summary>
          <div className="border-t border-border">
            {explanation.length === 0 ? (
              <p className="p-3 text-sm text-text-muted">{t("regex.explainEmpty")}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13.5px]">
                  <caption className="sr-only">{t("regex.explainTable")}</caption>
                  <tbody className="divide-y divide-border">
                    {explanation.map((item, index) => (
                      <tr key={index}>
                        <th
                          scope="row"
                          className="px-3 py-1 text-left font-mono font-normal whitespace-pre"
                          style={{ paddingInlineStart: `${0.75 + item.depth * 1.25}rem` }}
                        >
                          {item.token}
                        </th>
                        <td className="px-3 py-1">{item.meaning}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="border-t border-border px-3 py-2 text-[13px] text-text-muted">
              {t("regex.explainNote")}
            </p>
          </div>
        </details>

        <details className="rounded-lg border border-border bg-surface">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
            {t("regex.reference")}
          </summary>
          <div className="overflow-x-auto border-t border-border">
            <table className="w-full text-left text-[13.5px]">
              <caption className="sr-only">{t("regex.referenceTable")}</caption>
              <thead className="bg-surface-muted text-[13px]">
                <tr>
                  <th scope="col" className="px-3 py-1.5 font-medium">
                    {t("regex.refToken")}
                  </th>
                  <th scope="col" className="px-3 py-1.5 font-medium">
                    {t("regex.refMeaning")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {REFERENCE.map(([token, meaning]) => (
                  <tr key={token}>
                    <td className="px-3 py-1 font-mono whitespace-pre">{token}</td>
                    <td className="px-3 py-1">{t(meaning)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </div>
    </ToolShell>
  );
}
