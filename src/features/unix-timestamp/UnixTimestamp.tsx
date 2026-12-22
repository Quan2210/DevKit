import { Clock, Pause } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button } from "../../components/common/Button";
import { CopyButton } from "../../components/common/CopyButton";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { Input, Textarea } from "../../components/common/Input";
import { Notice } from "../../components/common/Notice";
import { MenuButton } from "../../components/common/MenuButton";
import { Panel } from "../../components/common/Panel";
import { Segmented } from "../../components/common/Segmented";
import { ShareSettingsButton } from "../../components/common/ShareSettings";
import { ValueRow } from "../../components/common/ValueRow";
import { ToolShell } from "../../components/layout/ToolShell";
import { useIsClient } from "../../hooks/useIsClient";
import { useSharedOptions } from "../../hooks/useSharedOptions";
import { getGuide } from "../../i18n";
import { formatNumber, formatRelative } from "../../i18n/format";
import { useClipboard } from "../../hooks/useClipboard";
import { trackOutput } from "../../lib/analytics";
import { useDebounced } from "../../hooks/useDebounced";
import { useT } from "../../i18n/useT";
import { cn } from "../../lib/cn";
import { oneOf, readParam, type Parser } from "../../lib/share";
import { getTool } from "../../registry/tools.meta";
import type { MessageKey } from "../../i18n";
import {
  CODE_LANGUAGES,
  MAX_BATCH_LINES,
  QUICK_ZONES,
  codeSnippet,
  type CodeLanguage,
  deviceTimeZone,
  dateFieldText,
  durationParts,
  epochNumbers,
  isValidTimeZone,
  isoInZone,
  isoUtc,
  listTimeZones,
  parseBatch,
  parseDateInput,
  parseTimestamp,
  readableInZone,
  rfc2822,
  type DurationParts,
  type UnitChoice,
} from "./core/timestamp";

const UNIT_SHORT: Record<UnitChoice, MessageKey> = {
  auto: "timestamp.unitShortAuto",
  s: "timestamp.unitShortS",
  ms: "timestamp.unitShortMs",
  us: "timestamp.unitShortUs",
  ns: "timestamp.unitShortNs",
};
const UNIT_LABEL: Record<UnitChoice, MessageKey> = {
  auto: "timestamp.unitAuto",
  s: "timestamp.unitS",
  ms: "timestamp.unitMs",
  us: "timestamp.unitUs",
  ns: "timestamp.unitNs",
};

const BATCH_ROWS_SHOWN = 500;
const NUMBER_ONLY = /^[+-]?\d+(?:\.\d*)?$/;

const CODE_LABEL: Record<CodeLanguage, MessageKey> = {
  js: "timestamp.codeJs",
  python: "timestamp.codePython",
  postgres: "timestamp.codePostgres",
  mysql: "timestamp.codeMysql",
  go: "timestamp.codeGo",
};

type Source = "ts" | "date";

const UNIT_CHOICES: ReadonlyArray<UnitChoice> = ["auto", "s", "ms", "us", "ns"];
/** A share link carries a valid IANA zone name only (checked with the engine, length-capped). */
const parseZone: Parser<string> = (raw) =>
  raw.length <= 64 && /^[A-Za-z0-9_+\-/]+$/.test(raw) && isValidTimeZone(raw) ? raw : undefined;

/** The same instant, from either field. */
interface Instant {
  ms: number;
  note?: "gap" | "overlap";
  detectedUnit?: "s" | "ms" | "us" | "ns";
}

export function UnixTimestamp() {
  const t = useT();
  const tool = getTool("timestamp");

  const [tsText, setTsText] = useState("");
  const [dateText, setDateText] = useState("");
  const [source, setSource] = useState<Source>("ts");
  const [unit, setUnit] = useState<UnitChoice>("auto");
  const [zoneChoice, setZoneChoice] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [batchText, setBatchText] = useState("");
  const [diffFrom, setDiffFrom] = useState("");
  const [diffTo, setDiffTo] = useState("");
  const [copiedCode, setCopiedCode] = useState<CodeLanguage | null>(null);
  const { copy } = useClipboard();

  // The device time zone and the zone list are client-only facts: reading them during the prerender
  // would differ from the browser, so they exist only after hydration.
  const isClient = useIsClient();
  const device = isClient ? deviceTimeZone() : null;
  const zone = zoneChoice ?? device ?? "UTC";
  const zones = useMemo(() => (isClient ? listTimeZones() : []), [isClient]);

  useEffect(() => {
    if (!live) return undefined;
    const tick = () => {
      setTsText(String(Math.floor(Date.now() / 1000)));
      setSource("ts");
      setNow(Date.now());
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [live]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  // Share link: only the zone and the unit; never the typed value.
  useSharedOptions((params) => {
    const sharedZone = readParam(params, "tz", parseZone);
    if (sharedZone) setZoneChoice(sharedZone);
    const sharedUnit = readParam(params, "unit", oneOf(UNIT_CHOICES));
    if (sharedUnit) setUnit(sharedUnit);
  });

  const zoneValid = isValidTimeZone(zone);

  const parsed = useMemo(() => {
    if (source === "ts") {
      if (tsText.trim() === "") return null;
      return parseTimestamp(tsText, unit);
    }
    if (dateText.trim() === "") return null;
    return parseDateInput(dateText, zone);
  }, [source, tsText, dateText, unit, zone]);

  const instant: Instant | null = useMemo(() => {
    if (!parsed?.ok) return null;
    if ("unit" in parsed.value) {
      return {
        ms: parsed.value.ms,
        detectedUnit: parsed.value.detected ? parsed.value.unit : undefined,
      };
    }
    return { ms: parsed.value.ms, note: parsed.value.note };
  }, [parsed]);
  const rawError = parsed && !parsed.ok ? parsed.error : null;
  // A date typed digit by digit is invalid until it is complete: its error waits for a pause in typing.
  const settledError = useDebounced(source === "date" ? (rawError?.message ?? "") : "", 600);
  const error =
    rawError && source === "date" && settledError !== rawError.message ? null : rawError;

  const shownTs =
    source === "ts"
      ? tsText
      : instant
        ? instant.ms % 1000 === 0
          ? String(instant.ms / 1000)
          : (instant.ms / 1000).toFixed(3)
        : "";
  const shownDate =
    source === "date"
      ? dateText
      : instant && zoneValid
        ? (dateFieldText(instant.ms, zone) ?? "")
        : "";

  const rows = useMemo(() => {
    if (!instant) return null;
    const numbers = epochNumbers(instant.ms);
    const seconds = Math.round((instant.ms - now) / 1000);
    return {
      iso: isoUtc(instant.ms),
      device: device ? readableInZone(instant.ms, device) : null,
      zoneIso: zoneValid ? isoInZone(instant.ms, zone) : null,
      rfc: rfc2822(instant.ms),
      seconds: numbers.seconds,
      milliseconds: numbers.milliseconds,
      relative: seconds === 0 ? t("timestamp.relativeNow") : formatRelative(seconds),
    };
  }, [instant, now, device, zone, zoneValid, t]);

  const batch = useMemo(() => parseBatch(batchText, unit), [batchText, unit]);
  const batchUtc = useMemo(
    () => batch.rows.map((row) => (row.result.ok ? isoUtc(row.result.value.ms) : "")).join("\n"),
    [batch],
  );
  const batchErrors = batch.rows.filter((row) => !row.result.ok).length;

  const readAny = (text: string): number | null => {
    const trimmed = text.trim();
    if (trimmed === "") return null;
    if (NUMBER_ONLY.test(trimmed)) {
      const result = parseTimestamp(trimmed, unit);
      return result.ok ? result.value.ms : null;
    }
    if (!zoneValid) return null;
    const result = parseDateInput(trimmed, zone);
    return result.ok ? result.value.ms : null;
  };
  const fromMs = readAny(diffFrom);
  const toMs = readAny(diffTo);
  const duration = fromMs !== null && toMs !== null ? durationParts(toMs - fromMs) : null;

  const formatDuration = (parts: DurationParts): string => {
    const pieces: string[] = [];
    if (parts.days) pieces.push(t("timestamp.durDay", { count: formatNumber(parts.days) }));
    if (parts.hours) pieces.push(t("timestamp.durHour", { count: parts.hours }));
    if (parts.minutes) pieces.push(t("timestamp.durMinute", { count: parts.minutes }));
    if (parts.seconds) pieces.push(t("timestamp.durSecond", { count: parts.seconds }));
    if (parts.milliseconds) pieces.push(t("timestamp.durMs", { count: parts.milliseconds }));
    return pieces.length > 0 ? pieces.join(" ") : t("timestamp.durZero");
  };

  const editTs = (value: string) => {
    setLive(false);
    setTsText(value);
    setSource("ts");
  };
  const editDate = (value: string) => {
    setLive(false);
    setDateText(value);
    setSource("date");
  };

  const dstMessage =
    instant?.note === "gap"
      ? t("timestamp.dstGap", { time: isoInZone(instant.ms, zone) ?? "" })
      : instant?.note === "overlap"
        ? t("timestamp.dstOverlap")
        : null;

  const unitName = instant?.detectedUnit ? t(UNIT_LABEL[instant.detectedUnit]).toLowerCase() : null;

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      toolbar={
        <div className="flex w-full flex-col gap-3 rounded-lg border border-border bg-surface p-3">
          <div className="flex flex-wrap items-start gap-x-5 gap-y-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">{t("timestamp.liveLabel")}</span>
              <Button
                variant="primary"
                icon={
                  live ? (
                    <Pause aria-hidden className="size-4" />
                  ) : (
                    <Clock aria-hidden className="size-4" />
                  )
                }
                aria-pressed={live}
                onClick={() => {
                  if (live) {
                    setLive(false);
                  } else {
                    setUnit("auto");
                    setLive(true);
                  }
                }}
              >
                {live ? t("timestamp.pause") : t("timestamp.now")}
              </Button>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">{t("timestamp.unit")}</span>
              <Segmented<UnitChoice>
                label={t("timestamp.unit")}
                value={unit}
                onChange={setUnit}
                options={(Object.keys(UNIT_LABEL) as UnitChoice[]).map((value) => ({
                  value,
                  label: t(UNIT_SHORT[value]),
                }))}
              />
            </div>
            <div className="w-full min-w-56 sm:w-72">
              <Input
                label={t("timestamp.zone")}
                value={zone}
                list="timestamp-zones"
                spellCheck={false}
                autoComplete="off"
                onChange={(event) => setZoneChoice(event.target.value.trim())}
                error={zoneValid ? undefined : t("timestamp.errTimeZone")}
                hint={zoneValid ? t("timestamp.zoneHint") : undefined}
              />
              <datalist id="timestamp-zones">
                {zones.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
          </div>
          <div
            role="group"
            aria-label={t("timestamp.quickZones")}
            className="flex flex-wrap gap-1.5 border-t border-border pt-3"
          >
            {QUICK_ZONES.map(({ zone: name, label }) => (
              <Button
                key={name}
                variant="secondary"
                aria-pressed={zone === name}
                className={cn("px-2.5", zone === name && "border-primary bg-surface-muted")}
                onClick={() => setZoneChoice(name)}
              >
                {label || t("timestamp.zoneHanoi")}
              </Button>
            ))}
            <ShareSettingsButton
              params={{
                tz: zoneChoice !== null && zoneValid ? zone : undefined,
                unit: unit === "auto" ? undefined : unit,
              }}
            />
          </div>
        </div>
      }
      notice={
        error || dstMessage || (rows && instant && rows.zoneIso === null && zoneValid) ? (
          <div className="space-y-2">
            {error ? <ErrorBanner id="timestamp-error" title={error.message} /> : null}
            {dstMessage ? <Notice tone="warning">{dstMessage}</Notice> : null}
            {rows && rows.zoneIso === null && zoneValid ? (
              <Notice tone="info">{t("timestamp.zoneRangeNote")}</Notice>
            ) : null}
          </div>
        ) : null
      }
      status={
        <span className="tabular-nums">
          {unitName && source === "ts"
            ? t("timestamp.unitDetected", { unit: unitName })
            : error
              ? t("timestamp.invalidStatus")
              : t("timestamp.empty")}
        </span>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="grid gap-3 lg:grid-cols-2">
          <Panel title={t("timestamp.tsLabel")}>
            <div className="p-3">
              <Input
                label={t("timestamp.tsLabel")}
                className="font-mono tabular-nums"
                inputMode="decimal"
                spellCheck={false}
                autoComplete="off"
                placeholder={t("timestamp.tsPlaceholder")}
                value={shownTs}
                error={error && source === "ts" ? error.message : undefined}
                onChange={(event) => editTs(event.target.value)}
              />
            </div>
          </Panel>
          <Panel title={t("timestamp.dateLabel")}>
            <div className="p-3">
              <Input
                label={t("timestamp.dateLabel")}
                className="font-mono tabular-nums"
                spellCheck={false}
                autoComplete="off"
                placeholder={t("timestamp.datePlaceholder")}
                value={shownDate}
                error={error && source === "date" ? error.message : undefined}
                onChange={(event) => editDate(event.target.value)}
              />
            </div>
          </Panel>
        </div>

        <Panel
          title={t("timestamp.results")}
          actions={
            instant ? (
              <div className="flex items-center gap-2">
                <span role="status" className="text-[13px] text-text-muted">
                  {copiedCode
                    ? t("timestamp.codeCopied", { language: t(CODE_LABEL[copiedCode]) })
                    : ""}
                </span>
                <MenuButton
                  label={t("timestamp.copyAsCode")}
                  items={CODE_LANGUAGES.map((language) => ({
                    label: t(CODE_LABEL[language]),
                    onSelect: () => {
                      void copy(codeSnippet(language, instant.ms)).then((done) => {
                        if (done) trackOutput("copy");
                        setCopiedCode(done ? language : null);
                      });
                    },
                  }))}
                />
              </div>
            ) : undefined
          }
        >
          {rows ? (
            <div className="divide-y divide-border">
              <ValueRow label={t("timestamp.rowIso")} value={rows.iso} />
              {rows.device ? (
                <ValueRow label={t("timestamp.rowDevice")} value={rows.device} />
              ) : null}
              {rows.zoneIso ? (
                <ValueRow label={t("timestamp.rowZone", { zone })} value={rows.zoneIso} />
              ) : null}
              {rows.rfc ? <ValueRow label={t("timestamp.rowRfc")} value={rows.rfc} /> : null}
              <ValueRow label={t("timestamp.rowSeconds")} value={rows.seconds} />
              <ValueRow label={t("timestamp.rowMilliseconds")} value={rows.milliseconds} />
              <ValueRow label={t("timestamp.rowRelative")} value={rows.relative} noCopy />
            </div>
          ) : (
            <p className="p-4 text-text-muted">
              {error ? t("timestamp.invalidResult") : t("timestamp.empty")}
            </p>
          )}
        </Panel>

        <details className="rounded-lg border border-border bg-surface">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
            {t("timestamp.batch")}
          </summary>
          <div className="flex flex-col gap-3 border-t border-border p-3">
            <Textarea
              label={t("timestamp.batchLabel")}
              hint={t("timestamp.batchHint", { max: formatNumber(MAX_BATCH_LINES) })}
              placeholder={t("timestamp.batchPlaceholder")}
              rows={5}
              value={batchText}
              spellCheck={false}
              onChange={(event) => setBatchText(event.target.value)}
            />
            {batch.truncated ? (
              <Notice tone="warning">
                {t("timestamp.batchTruncated", { max: formatNumber(MAX_BATCH_LINES) })}
              </Notice>
            ) : null}
            {batchErrors > 0 ? (
              <Notice tone="info">{t("timestamp.batchErrors", { count: batchErrors })}</Notice>
            ) : null}
            {batch.rows.length > 0 ? (
              <>
                <div>
                  <CopyButton
                    variant="secondary"
                    label={t("timestamp.batchCopy")}
                    text={() => batchUtc}
                  />
                </div>
                <div className="max-h-80 overflow-auto rounded-md border border-border">
                  <table className="w-full text-left text-[13.5px]">
                    <caption className="sr-only">{t("timestamp.batchTable")}</caption>
                    <thead className="sticky top-0 bg-surface-muted text-[13px]">
                      <tr>
                        <th scope="col" className="px-3 py-1.5 font-medium">
                          {t("timestamp.batchLine")}
                        </th>
                        <th scope="col" className="px-3 py-1.5 font-medium">
                          {t("timestamp.batchValue")}
                        </th>
                        <th scope="col" className="px-3 py-1.5 font-medium">
                          {t("timestamp.batchUtc")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {batch.rows.slice(0, BATCH_ROWS_SHOWN).map((row) => (
                        <tr key={row.line}>
                          <td className="px-3 py-1 tabular-nums text-text-muted">{row.line}</td>
                          <td className="px-3 py-1 font-mono tabular-nums break-all">
                            {row.input}
                          </td>
                          <td className="px-3 py-1 font-mono tabular-nums">
                            {row.result.ok ? (
                              isoUtc(row.result.value.ms)
                            ) : (
                              <span className="text-danger">{row.result.error.message}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null}
          </div>
        </details>

        <details className="rounded-lg border border-border bg-surface">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium">
            {t("timestamp.diff")}
          </summary>
          <div className="flex flex-col gap-3 border-t border-border p-3">
            <p className="text-sm text-text-muted">{t("timestamp.diffHint")}</p>
            <div className="grid gap-3 lg:grid-cols-2">
              <Input
                label={t("timestamp.diffFrom")}
                className="font-mono tabular-nums"
                spellCheck={false}
                autoComplete="off"
                value={diffFrom}
                onChange={(event) => setDiffFrom(event.target.value)}
              />
              <Input
                label={t("timestamp.diffTo")}
                className="font-mono tabular-nums"
                spellCheck={false}
                autoComplete="off"
                value={diffTo}
                onChange={(event) => setDiffTo(event.target.value)}
              />
            </div>
            {duration ? (
              <div className="rounded-md border border-border">
                <ValueRow
                  label={t("timestamp.diffResult")}
                  value={
                    duration.negative
                      ? t("timestamp.diffBackwards", { value: formatDuration(duration) })
                      : formatDuration(duration)
                  }
                />
              </div>
            ) : null}
          </div>
        </details>
      </div>
    </ToolShell>
  );
}
