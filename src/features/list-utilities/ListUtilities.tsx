import { ArrowLeftToLine, Eraser, FileText, Shuffle } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Checkbox } from "../../components/common/Checkbox";
import { CopyButton } from "../../components/common/CopyButton";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { Input } from "../../components/common/Input";
import { Panel } from "../../components/common/Panel";
import { ShareSettingsButton } from "../../components/common/ShareSettings";
import { UndoBar } from "../../components/common/UndoBar";
import { CodeEditor } from "../../components/editors/CodeEditor";
import { SplitAction, SplitButton, SplitWorkspace } from "../../components/layout/SplitWorkspace";
import { ToolShell } from "../../components/layout/ToolShell";
import { useDebounced } from "../../hooks/useDebounced";
import { useDraft } from "../../hooks/useDraft";
import { useSharedOptions } from "../../hooks/useSharedOptions";
import { getGuide } from "../../i18n";
import type { MessageKey } from "../../i18n";
import { formatNumber } from "../../i18n/format";
import { useT } from "../../i18n/useT";
import { cn } from "../../lib/cn";
import { flag, oneOf, readParam } from "../../lib/share";
import { getTool } from "../../registry/tools.meta";
import {
  DEFAULT_OPTIONS,
  STEP_ORDER,
  countLines,
  processList,
  type DedupeMode,
  type FilterKind,
  type ListOptions,
  type ListStats,
  type SortMode,
  type StepId,
  type ListFailure,
  type ListResult,
} from "./core/list";
import { needsWorker, processListAsync } from "./core/listRunner";

type SepKind = "comma" | "commaSpace" | "semicolon" | "pipe" | "space" | "tab" | "custom";

const SEP_VALUE: Record<Exclude<SepKind, "custom">, string> = {
  comma: ",",
  commaSpace: ", ",
  semicolon: ";",
  pipe: "|",
  space: " ",
  tab: "\t",
};
const SEP_KINDS = Object.keys(SEP_VALUE).concat("custom") as SepKind[];
const SEP_LABEL: Record<SepKind, MessageKey> = {
  comma: "list.sep.comma",
  commaSpace: "list.sep.commaSpace",
  semicolon: "list.sep.semicolon",
  pipe: "list.sep.pipe",
  space: "list.sep.space",
  tab: "list.sep.tab",
  custom: "list.sep.custom",
};
const sepValue = (kind: SepKind, custom: string) => (kind === "custom" ? custom : SEP_VALUE[kind]);

const SORT_MODES: ReadonlyArray<SortMode> = [
  "asc",
  "desc",
  "natural",
  "natural-desc",
  "length-asc",
  "length-desc",
  "random",
  "reverse",
];
const SORT_LABEL: Record<SortMode, MessageKey> = {
  asc: "list.sort.asc",
  desc: "list.sort.desc",
  natural: "list.sort.natural",
  "natural-desc": "list.sort.natural-desc",
  "length-asc": "list.sort.length-asc",
  "length-desc": "list.sort.length-desc",
  random: "list.sort.random",
  reverse: "list.sort.reverse",
};
const DEDUPE_MODES: ReadonlyArray<DedupeMode> = ["first", "unique", "duplicates"];
const DEDUPE_LABEL: Record<DedupeMode, MessageKey> = {
  first: "list.dedupeFirst",
  unique: "list.dedupeUnique",
  duplicates: "list.dedupeDuplicates",
};
const FILTER_KINDS: ReadonlyArray<FilterKind> = ["contains", "excludes"];
const STEP_LABEL: Record<StepId, MessageKey> = {
  split: "list.step.split",
  trim: "list.step.trim",
  blank: "list.step.blank",
  filter: "list.step.filter",
  dedupe: "list.step.dedupe",
  sort: "list.step.sort",
  decorate: "list.step.decorate",
  join: "list.step.join",
};

const selectClass =
  "min-h-11 w-full rounded-md border border-border-strong bg-surface px-2 text-sm text-text sm:min-h-9";

interface Kept {
  text: string;
  lines: number;
  stats: ListStats;
}
const EMPTY: Kept = {
  text: "",
  lines: 0,
  stats: { before: 0, after: 0, blank: 0, filtered: 0, duplicates: 0, duplicateValues: 0 },
};

interface StepCardProps {
  index: number;
  title: string;
  /** Omit for a step that has no switch (it is always on, and does nothing while its fields are empty). */
  checked?: boolean;
  onToggle?: (on: boolean) => void;
  active: boolean;
  children?: ReactNode;
}

/** One numbered step. The number is the position in the fixed order of application. */
function StepCard({ index, title, checked, onToggle, active, children }: StepCardProps) {
  return (
    <div
      role="group"
      aria-label={title}
      className="flex min-w-0 flex-col gap-2 rounded-md border border-border bg-surface p-2"
    >
      <div className="flex items-center gap-2">
        <span
          aria-hidden
          className={cn(
            "inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
            active ? "bg-primary text-on-primary" : "bg-surface-muted text-text-muted",
          )}
        >
          {index}
        </span>
        {onToggle ? (
          <Checkbox
            label={title}
            checked={checked ?? false}
            onChange={(event) => onToggle(event.target.checked)}
          />
        ) : (
          <span className="text-sm font-medium">{title}</span>
        )}
      </div>
      {children ? <div className="flex flex-col gap-2 pl-8">{children}</div> : null}
    </div>
  );
}

export function ListUtilities() {
  const t = useT();
  const tool = getTool("list-utilities");
  const [input, setInput] = useState("");
  const [options, setOptions] = useState<ListOptions>(DEFAULT_OPTIONS);
  const [splitKind, setSplitKind] = useState<SepKind>("comma");
  const [splitCustom, setSplitCustom] = useState("");
  const [joinKind, setJoinKind] = useState<SepKind>("commaSpace");
  const [joinCustom, setJoinCustom] = useState("");
  const [startText, setStartText] = useState("1");
  const [nonce, setNonce] = useState(0);
  const [cleared, setCleared] = useState<string | null>(null);
  const [kept, setKept] = useState<Kept>(EMPTY);

  useDraft("list-utilities", input, setInput);

  const set = <K extends keyof ListOptions>(key: K, value: ListOptions[K]) =>
    setOptions((current) => ({ ...current, [key]: value }));

  // Share link: switches and modes only; never the list, the filter text, prefix, suffix or separators.
  useSharedOptions((params) => {
    const patch: Partial<ListOptions> = {};
    const bool = (param: string, key: keyof ListOptions) => {
      const value = readParam(params, param, flag);
      if (value !== undefined) (patch as Record<string, unknown>)[key] = value;
    };
    bool("case", "caseSensitive");
    bool("marks", "stripMarks");
    bool("split", "split");
    bool("trim", "trim");
    bool("blank", "removeBlank");
    bool("filter", "filter");
    bool("regex", "filterRegex");
    bool("dedupe", "dedupe");
    bool("sort", "sort");
    bool("number", "number");
    bool("pad", "numberPad");
    bool("join", "join");
    const kind = readParam(params, "filterKind", oneOf(FILTER_KINDS));
    if (kind) patch.filterKind = kind;
    const dedupe = readParam(params, "dedupeMode", oneOf(DEDUPE_MODES));
    if (dedupe) patch.dedupeMode = dedupe;
    const sort = readParam(params, "sortMode", oneOf(SORT_MODES));
    if (sort) patch.sortMode = sort;
    setOptions((current) => ({ ...current, ...patch }));
    const splitShared = readParam(params, "splitBy", oneOf(SEP_KINDS));
    if (splitShared) setSplitKind(splitShared);
    const joinShared = readParam(params, "joinWith", oneOf(SEP_KINDS));
    if (joinShared) setJoinKind(joinShared);
  });

  const numberStart =
    startText.trim() !== "" && Number.isInteger(Number(startText)) ? Number(startText) : 1;
  const effective = useMemo<ListOptions>(
    () => ({
      ...options,
      numberStart,
      splitSeparator: sepValue(splitKind, splitCustom),
      joinSeparator: sepValue(joinKind, joinCustom),
    }),
    [options, numberStart, splitKind, splitCustom, joinKind, joinCustom],
  );

  // Both values are state objects/strings that keep their identity between renders, so the debounce is stable.
  const delay = input.length > 400_000 ? 400 : 150;
  const debouncedInput = useDebounced(input, delay);
  const debouncedOptions = useDebounced(effective, 150);
  const source = input === "" ? "" : debouncedInput;

  // A regex filter or a big input runs in a worker (see core/listRunner.ts); the rest runs inline.
  const offThread = needsWorker(source, debouncedOptions);
  const inline = useMemo(() => {
    void nonce; // a new value asks for a new shuffle
    return offThread ? null : processList(source, debouncedOptions);
  }, [source, debouncedOptions, nonce, offThread]);
  // One token per job; the worker's answer is stored with its token, so "busy" needs no extra state.
  const job = useMemo(() => ({}), [source, debouncedOptions, nonce]); // eslint-disable-line react-hooks/exhaustive-deps
  const [settled, setSettled] = useState<{
    job: object;
    outcome: ListResult | ListFailure;
  } | null>(null);

  useEffect(() => {
    if (!offThread) return;
    const controller = new AbortController();
    void processListAsync(source, debouncedOptions, controller.signal).then((outcome) => {
      if (outcome !== null) setSettled({ job, outcome }); // null: replaced by a newer run
    });
    return () => controller.abort();
  }, [job, source, debouncedOptions, offThread]);

  const busy = offThread && settled?.job !== job;
  // The shown result lags the input/options while the debounce has not fired yet.
  const stale = (input !== "" && debouncedInput !== input) || debouncedOptions !== effective;
  // While a job runs the last finished outcome stays on screen ("previous result").
  const result = offThread ? (settled?.outcome ?? null) : inline;

  if (result?.ok && (result.text !== kept.text || result.stats !== kept.stats)) {
    setKept({ text: result.text, lines: result.lines, stats: result.stats });
  }
  const failure = result && !result.ok ? result.error : null;
  const shown = source === "" ? EMPTY : kept;
  const inputLines = useMemo(() => countLines(source), [source]);

  const clear = () => {
    if (input === "") return;
    setCleared(input);
    setInput("");
    setKept(EMPTY);
  };

  const active: Record<StepId, boolean> = {
    split: options.split,
    trim: options.trim,
    blank: options.removeBlank,
    filter: options.filter,
    dedupe: options.dedupe,
    sort: options.sort,
    decorate: options.number || options.prefix !== "" || options.suffix !== "",
    join: options.join,
  };
  const order = STEP_ORDER.filter((id) => active[id]);

  const stats = shown.stats;
  const removed = stats.blank + stats.filtered + stats.duplicates;

  const sepSelect = (
    label: string,
    kind: SepKind,
    setKind: (kind: SepKind) => void,
    custom: string,
    setCustom: (value: string) => void,
  ) => (
    <>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        {label}
        <select
          className={selectClass}
          value={kind}
          onChange={(event) => setKind(event.target.value as SepKind)}
        >
          {SEP_KINDS.map((value) => (
            <option key={value} value={value}>
              {t(SEP_LABEL[value])}
            </option>
          ))}
        </select>
      </label>
      {kind === "custom" ? (
        <Input
          label={t("list.sepCustom")}
          spellCheck={false}
          autoComplete="off"
          value={custom}
          onChange={(event) => setCustom(event.target.value)}
        />
      ) : null}
    </>
  );

  const steps = (
    <section aria-label={t("list.steps")} className="shrink-0 rounded-lg border border-border">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border bg-region-status px-3 py-2">
        <h2 className="text-sm font-semibold">{t("list.steps")}</h2>
        <p data-testid="list-order" className="text-sm text-text-muted">
          {t("list.order", {
            steps:
              order.length === 0
                ? t("list.orderNone")
                : order
                    .map((id) => `${STEP_ORDER.indexOf(id) + 1}. ${t(STEP_LABEL[id])}`)
                    .join(" → "),
          })}
        </p>
        <div className="flex flex-wrap items-center gap-x-3 sm:ml-auto">
          <span className="text-sm text-text-muted">{t("list.compare")}</span>
          <Checkbox
            label={t("list.caseSensitive")}
            checked={options.caseSensitive}
            onChange={(event) => set("caseSensitive", event.target.checked)}
          />
          <Checkbox
            label={t("list.stripMarks")}
            checked={options.stripMarks}
            onChange={(event) => set("stripMarks", event.target.checked)}
          />
        </div>
      </div>
      <div className="grid gap-2 p-2 sm:grid-cols-2 xl:grid-cols-4">
        <StepCard
          index={1}
          title={t("list.step.split")}
          checked={options.split}
          onToggle={(on) => set("split", on)}
          active={options.split}
        >
          {options.split
            ? sepSelect(t("list.splitBy"), splitKind, setSplitKind, splitCustom, setSplitCustom)
            : null}
        </StepCard>
        <StepCard
          index={2}
          title={t("list.step.trim")}
          checked={options.trim}
          onToggle={(on) => set("trim", on)}
          active={options.trim}
        />
        <StepCard
          index={3}
          title={t("list.step.blank")}
          checked={options.removeBlank}
          onToggle={(on) => set("removeBlank", on)}
          active={options.removeBlank}
        />
        <StepCard
          index={4}
          title={t("list.step.filter")}
          checked={options.filter}
          onToggle={(on) => set("filter", on)}
          active={options.filter}
        >
          {options.filter ? (
            <>
              <label className="flex flex-col gap-1.5 text-sm font-medium">
                {t("list.filterKind")}
                <select
                  className={selectClass}
                  value={options.filterKind}
                  onChange={(event) => set("filterKind", event.target.value as FilterKind)}
                >
                  <option value="contains">{t("list.filterContains")}</option>
                  <option value="excludes">{t("list.filterExcludes")}</option>
                </select>
              </label>
              <Input
                label={t("list.filterText")}
                spellCheck={false}
                autoComplete="off"
                value={options.filterText}
                onChange={(event) => set("filterText", event.target.value)}
              />
              <Checkbox
                label={t("list.filterRegex")}
                checked={options.filterRegex}
                onChange={(event) => set("filterRegex", event.target.checked)}
              />
            </>
          ) : null}
        </StepCard>
        <StepCard
          index={5}
          title={t("list.step.dedupe")}
          checked={options.dedupe}
          onToggle={(on) => set("dedupe", on)}
          active={options.dedupe}
        >
          {options.dedupe ? (
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {t("list.dedupeMode")}
              <select
                className={selectClass}
                value={options.dedupeMode}
                onChange={(event) => set("dedupeMode", event.target.value as DedupeMode)}
              >
                {DEDUPE_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {t(DEDUPE_LABEL[mode])}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </StepCard>
        <StepCard
          index={6}
          title={t("list.step.sort")}
          checked={options.sort}
          onToggle={(on) => set("sort", on)}
          active={options.sort}
        >
          {options.sort ? (
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              {t("list.sortMode")}
              <select
                className={selectClass}
                value={options.sortMode}
                onChange={(event) => set("sortMode", event.target.value as SortMode)}
              >
                {SORT_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {t(SORT_LABEL[mode])}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </StepCard>
        <StepCard index={7} title={t("list.step.decorate")} active={active.decorate}>
          <Input
            label={t("list.prefix")}
            spellCheck={false}
            autoComplete="off"
            value={options.prefix}
            onChange={(event) => set("prefix", event.target.value)}
          />
          <Input
            label={t("list.suffix")}
            spellCheck={false}
            autoComplete="off"
            value={options.suffix}
            onChange={(event) => set("suffix", event.target.value)}
          />
          <Checkbox
            label={t("list.number")}
            checked={options.number}
            onChange={(event) => set("number", event.target.checked)}
          />
          {options.number ? (
            <>
              <Input
                label={t("list.numberStart")}
                type="number"
                inputMode="numeric"
                value={startText}
                onChange={(event) => setStartText(event.target.value)}
              />
              <Input
                label={t("list.numberSep")}
                spellCheck={false}
                autoComplete="off"
                value={options.numberSeparator}
                onChange={(event) => set("numberSeparator", event.target.value)}
              />
              <Checkbox
                label={t("list.numberPad")}
                checked={options.numberPad}
                onChange={(event) => set("numberPad", event.target.checked)}
              />
            </>
          ) : null}
        </StepCard>
        <StepCard
          index={8}
          title={t("list.step.join")}
          checked={options.join}
          onToggle={(on) => set("join", on)}
          active={options.join}
        >
          {options.join
            ? sepSelect(t("list.joinWith"), joinKind, setJoinKind, joinCustom, setJoinCustom)
            : null}
        </StepCard>
      </div>
    </section>
  );

  const shuffleVisible = options.sort && options.sortMode === "random";

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      fill
      toolbar={
        <ShareSettingsButton
          params={{
            case: options.caseSensitive ? "1" : undefined,
            marks: options.stripMarks ? "1" : undefined,
            split: options.split ? "1" : undefined,
            splitBy: options.split ? splitKind : undefined,
            trim: options.trim ? "1" : undefined,
            blank: options.removeBlank ? "1" : undefined,
            filter: options.filter ? "1" : undefined,
            filterKind: options.filter ? options.filterKind : undefined,
            regex: options.filter && options.filterRegex ? "1" : undefined,
            dedupe: options.dedupe ? "1" : undefined,
            dedupeMode: options.dedupe ? options.dedupeMode : undefined,
            sort: options.sort ? "1" : undefined,
            sortMode: options.sort ? options.sortMode : undefined,
            number: options.number ? "1" : undefined,
            pad: options.number && options.numberPad ? "1" : undefined,
            join: options.join ? "1" : undefined,
            joinWith: options.join ? joinKind : undefined,
          }}
        />
      }
      notice={
        failure !== null || cleared !== null ? (
          <div className="space-y-2">
            {failure !== null ? <ErrorBanner title={t("list.invalid")} detail={failure} /> : null}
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
          <span role="status" className="text-text-muted">
            {busy ? t("list.busy") : ""}
          </span>
          {source === "" ? (
            <span className="text-text-muted">{t("list.statusEmpty")}</span>
          ) : (
            <>
              <span className="tabular-nums">
                {t("list.statBefore", { count: formatNumber(stats.before) })}
              </span>
              <span className="tabular-nums">
                {t("list.statAfter", { count: formatNumber(shown.lines) })}
              </span>
              <span className="tabular-nums">
                {t("list.statRemoved", { count: formatNumber(removed) })}
                {removed > 0
                  ? ` (${t("list.statDetail", {
                      blank: formatNumber(stats.blank),
                      filtered: formatNumber(stats.filtered),
                      duplicates: formatNumber(stats.duplicates),
                    })})`
                  : ""}
              </span>
              {options.dedupe ? (
                <span className="tabular-nums">
                  {t("list.statRepeated", { count: formatNumber(stats.duplicateValues) })}
                </span>
              ) : null}
            </>
          )}
        </>
      }
    >
      <div aria-busy={busy} className="flex flex-col gap-3 lg:h-full">
        {steps}
        <div className="min-h-0 flex-1">
          <SplitWorkspace
            actions={
              <>
                <SplitAction>
                  <SplitButton
                    icon={<FileText aria-hidden className="size-4" />}
                    onClick={() => setInput(t("list.sample"))}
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
                <SplitAction>
                  <SplitButton
                    icon={<ArrowLeftToLine aria-hidden className="size-4" />}
                    title={t("list.useResultHint")}
                    onClick={() => setInput(shown.text)}
                    disabled={shown.text === "" || failure !== null || busy || stale}
                  >
                    {t("list.useResult")}
                  </SplitButton>
                </SplitAction>
                {shuffleVisible ? (
                  <SplitAction>
                    <SplitButton
                      icon={<Shuffle aria-hidden className="size-4" />}
                      onClick={() => setNonce((value) => value + 1)}
                    >
                      {t("list.shuffle")}
                    </SplitButton>
                  </SplitAction>
                ) : null}
              </>
            }
            left={
              <Panel
                title={t("list.input")}
                expandable
                actions={
                  <span className="text-sm text-text-muted tabular-nums">
                    {t("list.lines", { count: formatNumber(inputLines) })}
                  </span>
                }
              >
                <CodeEditor
                  language="text"
                  value={input}
                  onChange={setInput}
                  ariaLabel={t("list.inputLabel")}
                  placeholder={t("list.placeholder")}
                />
              </Panel>
            }
            right={
              <Panel
                title={
                  failure !== null || busy
                    ? t("common.previous", { title: t("list.output") })
                    : t("list.output")
                }
                expandable
                actions={
                  <>
                    <span className="text-sm text-text-muted tabular-nums">
                      {t("list.lines", { count: formatNumber(shown.lines) })}
                    </span>
                    <CopyButton
                      iconOnly
                      text={shown.text}
                      disabled={shown.text === "" || busy || stale}
                    />
                  </>
                }
              >
                <CodeEditor
                  language="text"
                  readOnly
                  value={shown.text}
                  ariaLabel={t("list.outputLabel")}
                  placeholder={t("json.outputPlaceholder")}
                />
              </Panel>
            }
          />
        </div>
      </div>
    </ToolShell>
  );
}
