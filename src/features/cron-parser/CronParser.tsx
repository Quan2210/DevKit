import { useEffect, useId, useMemo, useState } from "react";
import { Eraser } from "lucide-react";
import { Button } from "../../components/common/Button";
import { CopyButton } from "../../components/common/CopyButton";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { Checkbox } from "../../components/common/Checkbox";
import { Input } from "../../components/common/Input";
import { Notice } from "../../components/common/Notice";
import { Panel } from "../../components/common/Panel";
import { ShareSettingsButton } from "../../components/common/ShareSettings";
import { StatusBadge } from "../../components/common/StatusBadge";
import { ToolShell } from "../../components/layout/ToolShell";
import { useIsClient } from "../../hooks/useIsClient";
import { useSharedOptions } from "../../hooks/useSharedOptions";
import { getGuide } from "../../i18n";
import type { MessageKey } from "../../i18n";
import { formatRelative } from "../../i18n/format";
import { useT } from "../../i18n/useT";
import { cn } from "../../lib/cn";
import { oneOf, readParam } from "../../lib/share";
import { getTool } from "../../registry/tools.meta";
import { PresetMenu } from "./PresetMenu";
import { deviceTimeZone, isValidTimeZone, listTimeZones } from "../unix-timestamp/core/timestamp";
import {
  classifyField,
  type FieldShape,
  composeField,
  explainCron,
  fieldKeys,
  nextRuns,
  parseCron,
  splitExpression,
  validateCron,
  type FieldKey,
  type FieldMode,
} from "./core/cron";

const FIELD_LABEL: Record<FieldKey, MessageKey> = {
  second: "cron.field.second",
  minute: "cron.field.minute",
  hour: "cron.field.hour",
  dom: "cron.field.dom",
  month: "cron.field.month",
  dow: "cron.field.dow",
};
const MODE_LABEL: Record<FieldMode, MessageKey> = {
  every: "cron.modeEvery",
  list: "cron.modeList",
  range: "cron.modeRange",
  step: "cron.modeStep",
  custom: "cron.modeCustom",
};
const SAMPLES: ReadonlyArray<readonly [MessageKey, string]> = [
  ["cron.sample.everyFifteen", "*/15 * * * *"],
  ["cron.sample.weekdays", "0 9 * * 1-5"],
  ["cron.sample.midnight", "0 0 * * *"],
  ["cron.sample.monthly", "0 6 1 * *"],
  ["cron.sample.twice", "30 8,17 * * 1-5"],
];
/** A share link names a ready-made preset ("weekdays"), never an expression the user typed. */
const presetId = (label: MessageKey) => label.replace("cron.sample.", "");
const PRESET_IDS = SAMPLES.map(([label]) => presetId(label));
const RUN_COUNT = 10;
const selectClass =
  "min-h-11 rounded-md border border-border-strong bg-surface px-2 text-sm text-text sm:min-h-9";

const formatWhen = (ms: number, zone: string) =>
  new Intl.DateTimeFormat("vi-VN", {
    timeZone: zone,
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(ms);

export function CronParser() {
  const t = useT();
  const tool = getTool("cron");
  const inputId = useId();
  const [expression, setExpression] = useState("");
  const [hasSeconds, setHasSeconds] = useState(false);
  const [zoneChoice, setZoneChoice] = useState<string | null>(null);
  const [cursorField, setCursorField] = useState<number | null>(null);
  const [now, setNow] = useState<number | null>(null);

  useSharedOptions((params) => {
    const sharedPreset = readParam(params, "preset", oneOf(PRESET_IDS));
    const sample = SAMPLES.find(([label]) => presetId(label) === sharedPreset);
    if (sample) {
      setExpression(sample[1]);
      setHasSeconds(false);
    }
  });
  // Only an expression that is exactly one of the presets can be shared; typed expressions never are.
  const sharedPreset = SAMPLES.find(([, value]) => value === expression.trim());

  // Time and device zone only exist in the browser; reading them while prerendering would not match.
  const isClient = useIsClient();
  const device = isClient ? deviceTimeZone() : null;
  const zone = zoneChoice ?? device ?? "UTC";
  const zones = useMemo(() => (isClient ? listTimeZones() : []), [isClient]);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  const zoneValid = isValidTimeZone(zone);
  const parsed = useMemo(() => parseCron(expression, hasSeconds), [expression, hasSeconds]);
  const schedule = parsed.ok ? parsed.value : null;
  // Every invalid field, not just the first, so each one can be marked and all are listed together.
  const issues = useMemo(() => validateCron(expression, hasSeconds), [expression, hasSeconds]);
  const issueAt = (index: number) => issues.find((issue) => issue.index === index)?.message;
  const explanation = useMemo(() => (schedule ? explainCron(schedule) : null), [schedule]);
  const runs = useMemo(
    () => (schedule && zoneValid && now !== null ? nextRuns(schedule, zone, now, RUN_COUNT) : null),
    [schedule, zone, zoneValid, now],
  );

  const keys = fieldKeys(hasSeconds);
  const parts = splitExpression(expression, hasSeconds);

  // Which field the caret is in, so its label can be emphasised.
  const reportCursor = (input: HTMLInputElement) => {
    const caret = input.selectionStart ?? 0;
    const before = input.value.slice(0, caret);
    const trimmed = before.replace(/^\s+/, "");
    setCursorField(Math.max(0, trimmed.split(/\s+/).length - (/\s$/.test(before) ? 0 : 1)));
  };

  // An empty expression starts the builder from "every minute" instead of leaving it unusable.
  const builderParts = parts ?? (expression.trim() === "" ? keys.map(() => "*") : null);

  const setField = (index: number, text: string) => {
    if (!builderParts) return;
    const next = [...builderParts];
    next[index] = text;
    setExpression(next.join(" "));
  };

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      toolbar={
        <>
          <PresetMenu
            label={t("action.sample")}
            items={SAMPLES.map(([label, value]) => ({
              label: t(label),
              detail: value,
              onSelect: () => {
                setExpression(value);
                setHasSeconds(false);
              },
            }))}
          />
          <Button
            variant="secondary"
            icon={<Eraser aria-hidden className="size-4" />}
            disabled={expression === ""}
            onClick={() => setExpression("")}
          >
            {t("action.clear")}
          </Button>
          <ShareSettingsButton
            disabled={!sharedPreset}
            params={{ preset: sharedPreset ? presetId(sharedPreset[0]) : undefined }}
          />
        </>
      }
      status={
        expression.trim() === "" ? (
          <span className="text-text-muted">{t("cron.statusEmpty")}</span>
        ) : issues.length > 0 ? (
          <>
            <StatusBadge tone="danger">{t("status.invalid")}</StatusBadge>
            <span className="tabular-nums">{t("cron.errCount", { count: issues.length })}</span>
          </>
        ) : (
          <>
            <StatusBadge tone="success">{t("status.valid")}</StatusBadge>
            <code className="font-mono tabular-nums">{expression.trim()}</code>
          </>
        )
      }
      notice={
        issues.length > 0 ? (
          <ErrorBanner
            id={`${inputId}-error`}
            title={
              issues.length === 1
                ? issues[0]!.message
                : t("cron.errCount", { count: issues.length })
            }
            detail={
              issues.length > 1
                ? issues.map((issue) => (
                    <span key={issue.index} className="block">
                      {issue.message}
                    </span>
                  ))
                : undefined
            }
          />
        ) : runs?.none ? (
          <Notice tone="warning">{t("cron.none")}</Notice>
        ) : null
      }
    >
      <div className="flex flex-col gap-3">
        <Panel title={t("cron.expression")}>
          <div className="flex flex-col gap-3 p-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-64 flex-1">
                <Input
                  id={inputId}
                  label={t("cron.expression")}
                  className="font-mono text-base"
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  placeholder={t("cron.placeholder")}
                  value={expression}
                  aria-invalid={issues.length > 0 ? true : undefined}
                  aria-describedby={
                    issues.length > 0 ? `${inputId}-error ${inputId}-fields` : `${inputId}-fields`
                  }
                  onChange={(event) => {
                    setExpression(event.target.value);
                    reportCursor(event.target);
                  }}
                  onSelect={(event) => reportCursor(event.currentTarget)}
                  onBlur={() => setCursorField(null)}
                />
              </div>
              <Checkbox
                label={t("cron.hasSeconds")}
                checked={hasSeconds}
                onChange={(event) => setHasSeconds(event.target.checked)}
              />
              <div className="w-64 max-w-full">
                <Input
                  label={t("cron.zone")}
                  value={zone}
                  list="cron-zones"
                  spellCheck={false}
                  autoComplete="off"
                  error={zoneValid ? undefined : t("cron.zoneInvalid")}
                  onChange={(event) => setZoneChoice(event.target.value.trim())}
                />
                <datalist id="cron-zones">
                  {zones.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>
            </div>
            <ul
              id={`${inputId}-fields`}
              aria-label={t("cron.fieldsLabel")}
              className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-text-muted"
            >
              {keys.map((key, index) => (
                <li
                  key={key}
                  className={cn(
                    "tabular-nums",
                    cursorField === index && "font-semibold text-text underline",
                  )}
                >
                  {parts ? <code className="mr-1">{parts[index]}</code> : null}
                  {t(FIELD_LABEL[key])}
                </li>
              ))}
            </ul>
          </div>
        </Panel>

        {explanation ? (
          <section
            aria-label={t("cron.explanation")}
            aria-live="polite"
            className="rounded-lg border border-border bg-surface p-4"
          >
            <p className="text-[15px] leading-relaxed">
              {explanation.text}
              {t("cron.period")}
            </p>
            {explanation.note ? (
              <p className="mt-1 text-sm text-text-muted">{explanation.note}</p>
            ) : null}
          </section>
        ) : !parsed.ok && expression.trim() === "" ? (
          <p className="rounded-lg border border-border bg-surface p-4 text-text-muted">
            {t("cron.empty")}
          </p>
        ) : null}

        <details open className="rounded-lg border border-border bg-surface">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
            {t("cron.builder")}
          </summary>
          <div className="border-t border-border p-3">
            {!builderParts ? (
              <p className="text-sm text-text-muted">{t("cron.builderDisabled")}</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {keys.map((key, index) => (
                  <BuilderField
                    key={key}
                    label={t(FIELD_LABEL[key])}
                    min={FIELD_MIN[key] ?? 0}
                    text={builderParts[index]!}
                    hint={HINT[key] ? t(HINT[key]) : undefined}
                    error={issueAt(index)}
                    onChange={(text) => setField(index, text)}
                  />
                ))}
              </div>
            )}
          </div>
        </details>

        {runs && runs.runs.length > 0 && now !== null ? (
          <Panel
            title={t("cron.nextRuns", { count: runs.runs.length })}
            actions={
              <CopyButton
                iconOnly
                label={t("cron.nextRunsTitle")}
                text={runs.runs.map((ms) => formatWhen(ms, zone)).join("\n")}
              />
            }
          >
            <ol aria-label={t("cron.runsTable")} className="divide-y divide-border">
              {runs.runs.map((ms, index) => (
                <li
                  key={ms}
                  className="grid grid-cols-[2rem_1fr] items-baseline gap-x-2 px-3 py-2 sm:grid-cols-[2rem_1fr_auto]"
                >
                  <span className="tabular-nums text-text-muted">{index + 1}</span>
                  <code className="tabular-nums">{formatWhen(ms, zone)}</code>
                  <span className="col-start-2 text-[13.5px] text-text-muted sm:col-start-3">
                    {formatRelative(Math.round((ms - now) / 1000))}
                  </span>
                </li>
              ))}
            </ol>
          </Panel>
        ) : null}
      </div>
    </ToolShell>
  );
}

/** Lowest value of each field, so a new list starts on a value the field accepts. */
const FIELD_MIN: Record<string, number> = { dom: 1, month: 1 };

/** A line of help under the fields whose numbers are not obvious. */
const HINT: Partial<Record<FieldKey, MessageKey>> = {
  dow: "cron.hintDow",
  month: "cron.hintMonth",
};

interface Draft {
  /** The expression text this draft was typed against; a different text means an outside edit. */
  forText: string;
  list?: string;
  from?: string;
  to?: string;
  step?: string;
}

function BuilderField({
  label,
  min,
  hint,
  error,
  text,
  onChange,
}: {
  label: string;
  min: number;
  hint?: string;
  /** Why this field's current text is not accepted; the field stays editable and is marked invalid. */
  error?: string;
  text: string;
  onChange: (text: string) => void;
}) {
  const t = useT();
  const errorId = useId();
  const invalid = error
    ? ({ "aria-invalid": true, "aria-describedby": errorId } as const)
    : undefined;
  const shape = classifyField(text);
  const [stored, setDraft] = useState<Draft>({ forText: text });
  // Half-typed values ("1,", an emptied box) stay here and are written back only once they are valid.
  const draft: Draft = stored.forText === text ? stored : { forText: text };
  const modes: FieldMode[] = ["every", "list", "range", "step"];
  const options = shape.mode === "custom" ? [...modes, "custom" as const] : modes;
  const digits = (value: string) => /^\d+$/.test(value.trim());

  const emit = (next: FieldShape, patch: Omit<Draft, "forText">) => {
    const composed = composeField(next);
    setDraft({ ...draft, ...patch, forText: composed });
    onChange(composed);
  };
  const keep = (patch: Omit<Draft, "forText">) => setDraft({ ...draft, ...patch });

  const listText = draft.list ?? shape.numbers.join(",");
  const fromText = draft.from ?? String(shape.numbers[0] ?? min);
  const toText = draft.to ?? String(shape.numbers[1] ?? min);
  const stepText = draft.step ?? String(shape.numbers[0] ?? 1);

  const setRange = (from: string, to: string) => {
    if (digits(from) && digits(to) && Number(from) <= Number(to)) {
      emit({ mode: "range", numbers: [Number(from), Number(to)] }, { from, to });
    } else keep({ from, to });
  };

  return (
    <fieldset
      className={cn(
        "flex flex-col gap-2 rounded-md border p-2",
        error ? "border-danger" : "border-border",
      )}
    >
      <legend className="px-1 text-sm font-medium">{label}</legend>
      <label className="flex flex-col gap-1 text-[13px] text-text-muted">
        <span className="sr-only">{label}</span>
        <select
          aria-label={label}
          {...invalid}
          className={selectClass}
          value={shape.mode}
          onChange={(event) => {
            const mode = event.target.value as FieldMode;
            if (mode === "custom") return;
            const seed =
              mode === "range"
                ? shape.mode === "range"
                  ? shape.numbers
                  : [min, min + 4]
                : mode === "step"
                  ? [shape.mode === "step" ? (shape.numbers[0] ?? 5) : 5]
                  : mode === "list"
                    ? shape.numbers.length > 0 && shape.mode === "list"
                      ? shape.numbers
                      : [min]
                    : [];
            setDraft({ forText: text });
            onChange(composeField({ mode, numbers: seed }));
          }}
        >
          {options.map((mode) => (
            <option key={mode} value={mode} disabled={mode === "custom"}>
              {t(MODE_LABEL[mode])}
            </option>
          ))}
        </select>
      </label>
      {shape.mode === "list" ? (
        <Input
          label={t("cron.listValues")}
          className="font-mono"
          {...invalid}
          value={listText}
          onChange={(event) => {
            const value = event.target.value;
            const parts = value.split(",").map((part) => part.trim());
            if (parts.every(digits)) {
              emit({ mode: "list", numbers: parts.map(Number) }, { list: value });
            } else keep({ list: value });
          }}
        />
      ) : null}
      {shape.mode === "range" ? (
        <div className="grid grid-cols-2 gap-2">
          <Input
            label={t("cron.rangeFrom")}
            inputMode="numeric"
            {...invalid}
            value={fromText}
            onChange={(event) => setRange(event.target.value, toText)}
          />
          <Input
            label={t("cron.rangeTo")}
            inputMode="numeric"
            {...invalid}
            value={toText}
            onChange={(event) => setRange(fromText, event.target.value)}
          />
        </div>
      ) : null}
      {hint && (shape.mode === "list" || shape.mode === "range") ? (
        <p className="text-[13px] text-text-muted">{hint}</p>
      ) : null}
      {shape.mode === "step" ? (
        <Input
          label={t("cron.stepEvery")}
          inputMode="numeric"
          {...invalid}
          value={stepText}
          onChange={(event) => {
            const value = event.target.value;
            if (digits(value) && Number(value) >= 1) {
              emit({ mode: "step", numbers: [Number(value)] }, { step: value });
            } else keep({ step: value });
          }}
        />
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
