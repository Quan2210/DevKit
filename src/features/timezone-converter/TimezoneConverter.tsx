import { AlertTriangle, Globe, MapPin, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../components/common/Button";
import { ErrorBanner } from "../../components/common/ErrorBanner";
import { IconButton } from "../../components/common/IconButton";
import { Input } from "../../components/common/Input";
import { MenuButton } from "../../components/common/MenuButton";
import { Notice } from "../../components/common/Notice";
import { Panel } from "../../components/common/Panel";
import { ShareSettingsButton } from "../../components/common/ShareSettings";
import { StatusBadge } from "../../components/common/StatusBadge";
import { ValueRow } from "../../components/common/ValueRow";
import { ToolShell } from "../../components/layout/ToolShell";
import { useClipboard } from "../../hooks/useClipboard";
import { trackOutput } from "../../lib/analytics";
import { useDebounced } from "../../hooks/useDebounced";
import { useIsClient } from "../../hooks/useIsClient";
import { useSharedOptions } from "../../hooks/useSharedOptions";
import { useStoredValue } from "../../hooks/useStoredValue";
import { getGuide, type MessageKey } from "../../i18n";
import { useT } from "../../i18n/useT";
import { cn } from "../../lib/cn";
import { readParam, type Parser } from "../../lib/share";
import { STORAGE_KEYS } from "../../lib/storage";
import { getTool } from "../../registry/tools.meta";
import {
  deviceTimeZone,
  isValidTimeZone,
  listTimeZones,
  parseDateInput,
} from "../unix-timestamp/core/timestamp";
import {
  WORK_END_HOUR,
  WORK_START_HOUR,
  buildTimeline,
  dateText,
  fieldText,
  summaryText,
  utcLabel,
  wallClock,
  windowLine,
  zoneLine,
  zoneView,
  type Segment,
  type ZoneView,
} from "./core/convert";
import {
  DEFAULT_ZONES,
  MAX_ZONES,
  SUGGESTED_ZONES,
  canonicalZone,
  canonicalZoneList,
  parseZoneList,
  searchZones,
  serializeZones,
  zoneLabel,
} from "./core/zones";

const WEEKDAYS: ReadonlyArray<MessageKey> = [
  "tzc.wd0",
  "tzc.wd1",
  "tzc.wd2",
  "tzc.wd3",
  "tzc.wd4",
  "tzc.wd5",
  "tzc.wd6",
];

const DEFAULT_STORED = serializeZones(DEFAULT_ZONES);
const parseStored = (raw: unknown): string | undefined =>
  typeof raw === "string" ? serializeZones(parseZoneList(raw)) : undefined;

/** A share link carries a valid IANA zone name only. */
const parseZone: Parser<string> = (raw) =>
  raw.length <= 64 && /^[A-Za-z0-9_+\-/]+$/.test(raw) && isValidTimeZone(raw)
    ? canonicalZone(raw)
    : undefined;
const parseSharedZones: Parser<string[]> = (raw) => {
  const zones = parseZoneList(raw);
  return zones.length > 0 ? zones : undefined;
};

const percent = (value: number) => `${Math.max(0, Math.min(100, value * 100)).toFixed(3)}%`;

export function TimezoneConverter() {
  const t = useT();
  const tool = getTool("timezone");
  const { copy, state: copyState } = useClipboard(2000);

  const [dateInput, setDateInput] = useState("");
  const [sourceChoice, setSourceChoice] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sharedZones, setSharedZones] = useState<string[] | null>(null);
  const [copiedAll, setCopiedAll] = useState<"text" | "iso" | null>(null);
  const [stored, setStored] = useStoredValue(STORAGE_KEYS.tzZones, parseStored, DEFAULT_STORED);

  // The device zone and the zone list are client-only facts (the prerender cannot know them).
  const isClient = useIsClient();
  const device = isClient ? canonicalZone(deviceTimeZone()) : null;
  const source = sourceChoice ?? device ?? "UTC";
  const sourceValid = isValidTimeZone(source);
  const allZones = useMemo(() => (isClient ? canonicalZoneList(listTimeZones()) : []), [isClient]);

  // The list the user keeps; a share link shows its own list until the user edits one.
  const zones = useMemo(() => sharedZones ?? parseZoneList(stored), [sharedZones, stored]);
  const saveZones = (next: string[]) => {
    setSharedZones(null);
    setStored(serializeZones(next));
  };

  useSharedOptions((params) => {
    const zone = readParam(params, "tz", parseZone);
    if (zone) setSourceChoice(zone);
    const list = readParam(params, "zones", parseSharedZones);
    if (list) setSharedZones(list);
  });

  const parsed = useMemo(() => {
    if (dateInput.trim() === "" || !sourceValid) return null;
    return parseDateInput(dateInput, source);
  }, [dateInput, source, sourceValid]);
  const instant = parsed?.ok ? parsed.value : null;
  const rawError = parsed && !parsed.ok ? parsed.error : null;
  // A date typed digit by digit is invalid until complete: its error waits for a pause in typing.
  const settledError = useDebounced(rawError?.message ?? "", 600);
  const error = rawError && settledError !== rawError.message ? null : rawError;

  const shown = useMemo(
    () => (sourceValid ? [source, ...zones.filter((z) => z !== source)] : []),
    [source, sourceValid, zones],
  );

  const views = useMemo(() => {
    if (!instant) return null;
    const list = shown.map((zone) => zoneView(instant.ms, zone, source));
    return list.every((view): view is ZoneView => view !== null) ? list : null;
  }, [instant, shown, source]);
  const outOfRange = instant !== null && views === null;
  const timeline = useMemo(
    () => (instant && views ? buildTimeline(instant.ms, source, shown) : null),
    [instant, views, source, shown],
  );

  // Zones the query matches that are already listed: tells "nothing matches" from "already added".
  const matchedShown = useMemo(() => {
    const exact = canonicalZone(query.trim());
    return (
      searchZones(query, allZones, allZones.length).some((zone) => shown.includes(zone)) ||
      (exact !== "" && shown.includes(exact))
    );
  }, [query, allZones, shown]);

  const results = useMemo(() => {
    const found = searchZones(query, allZones).filter((zone) => !shown.includes(zone));
    const exact = canonicalZone(query.trim());
    if (
      exact !== "" &&
      /^[A-Za-z0-9_+\-/]+$/.test(exact) &&
      isValidTimeZone(exact) &&
      !shown.includes(exact) &&
      !found.includes(exact)
    ) {
      return [exact, ...found];
    }
    return found;
  }, [query, allZones, shown]);

  const addZone = (raw: string) => {
    const zone = canonicalZone(raw);
    if (zones.includes(zone) || zones.length >= MAX_ZONES) return;
    saveZones([...zones, zone]);
    setQuery("");
  };
  const removeZone = (zone: string) => saveZones(zones.filter((z) => z !== zone));
  const makeSource = (view: ZoneView) => {
    if (instant) setDateInput(fieldText(instant.ms, view.zone));
    setSourceChoice(view.zone);
  };
  const setNow = () => {
    const minute = Date.now() - (Date.now() % 60_000);
    setDateInput(fieldText(minute, source));
  };

  const dstMessage =
    instant?.note === "gap"
      ? t("tzc.dstGap", { time: views?.[0]?.time ?? "" })
      : instant?.note === "overlap"
        ? t("tzc.dstOverlap")
        : null;

  const copyAll = (format: "text" | "iso") => {
    if (!views || !timeline) return;
    const text =
      format === "text"
        ? summaryText(views, timeline.common, shown)
        : views.map((view) => `${zoneLabel(view.zone)} ${view.iso}`).join("\n");
    void copy(text).then((done) => {
      if (done) trackOutput("copy");
      setCopiedAll(done ? format : null);
    });
  };

  const sourceLabel = zoneLabel(source);

  return (
    <ToolShell
      tool={tool}
      guide={getGuide("vi", tool.id)}
      toolbar={
        <div className="flex w-full flex-col gap-3 rounded-lg border border-border bg-surface p-3">
          <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
            <div className="w-full min-w-56 sm:w-80">
              <Input
                label={t("tzc.dateLabel")}
                className="font-mono tabular-nums"
                spellCheck={false}
                autoComplete="off"
                placeholder={t("tzc.datePlaceholder")}
                value={dateInput}
                error={error?.message}
                hint={error ? undefined : t("tzc.dateHint")}
                onChange={(event) => setDateInput(event.target.value)}
              />
            </div>
            <div className="w-full min-w-56 sm:w-72">
              <Input
                label={t("tzc.sourceZone")}
                value={source}
                list="tzc-zones"
                spellCheck={false}
                autoComplete="off"
                onChange={(event) => setSourceChoice(canonicalZone(event.target.value.trim()))}
                error={sourceValid ? undefined : t("timestamp.errTimeZone")}
                hint={sourceValid ? t("tzc.sourceZoneHint") : undefined}
              />
              <datalist id="tzc-zones">
                {allZones.map((name) => (
                  <option key={name} value={name} label={zoneLabel(name)} />
                ))}
              </datalist>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">{t("tzc.now")}</span>
              <Button
                variant="primary"
                icon={<Globe aria-hidden className="size-4" />}
                disabled={!sourceValid}
                onClick={setNow}
              >
                {t("tzc.now")}
              </Button>
            </div>
          </div>
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <div className="flex flex-wrap items-start gap-3">
              <div className="w-full min-w-56 sm:w-96">
                <Input
                  label={t("tzc.addLabel")}
                  placeholder={t("tzc.addPlaceholder")}
                  value={query}
                  spellCheck={false}
                  autoComplete="off"
                  hint={t("tzc.addHint")}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && results[0]) {
                      event.preventDefault();
                      addZone(results[0]);
                    }
                  }}
                />
              </div>
              <div
                role="group"
                aria-label={t("tzc.suggestions")}
                className="flex flex-wrap items-center gap-1.5 pt-6"
              >
                {SUGGESTED_ZONES.map((zone) => {
                  const on = zones.includes(zone);
                  return (
                    <Button
                      key={zone}
                      variant="secondary"
                      aria-pressed={on}
                      className={cn("px-2.5", on && "border-primary bg-surface-muted")}
                      disabled={!on && zones.length >= MAX_ZONES}
                      onClick={() => (on ? removeZone(zone) : addZone(zone))}
                    >
                      {zoneLabel(zone)}
                    </Button>
                  );
                })}
                <ShareSettingsButton
                  params={{
                    tz: sourceChoice !== null && sourceValid ? source : undefined,
                    zones: zones.length > 0 ? serializeZones(zones) : undefined,
                  }}
                />
              </div>
            </div>
            {query.trim() !== "" ? (
              results.length > 0 ? (
                <ul aria-label={t("tzc.searchResults")} className="flex flex-wrap gap-1.5">
                  {results.map((zone) => (
                    <li key={zone}>
                      <Button
                        variant="secondary"
                        disabled={zones.length >= MAX_ZONES}
                        onClick={() => addZone(zone)}
                      >
                        {zoneLabel(zone) === zone ? zone : `${zoneLabel(zone)} · ${zone}`}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-text-muted">
                  {matchedShown ? t("tzc.alreadyAdded") : t("tzc.noMatch", { query: query.trim() })}
                </p>
              )
            ) : null}
            {zones.length >= MAX_ZONES ? (
              <p className="text-sm text-text-muted">{t("tzc.limitReached", { max: MAX_ZONES })}</p>
            ) : null}
          </div>
        </div>
      }
      notice={
        error || dstMessage || outOfRange ? (
          <div className="space-y-2">
            {error ? <ErrorBanner id="tzc-error" title={error.message} /> : null}
            {dstMessage ? <Notice tone="warning">{dstMessage}</Notice> : null}
            {outOfRange ? <Notice tone="info">{t("tzc.rangeNote")}</Notice> : null}
          </div>
        ) : null
      }
      status={
        <span className="tabular-nums">
          {views
            ? t("tzc.status", { count: views.length })
            : error
              ? t("timestamp.invalidStatus")
              : t("tzc.statusEmpty")}
        </span>
      }
    >
      <div className="flex flex-col gap-3">
        <Panel
          title={t("tzc.results")}
          actions={
            views ? (
              <div className="flex items-center gap-2">
                <span role="status" className="text-[13px] text-text-muted">
                  {copiedAll && copyState === "copied"
                    ? t("tzc.copiedAll", {
                        format: t(copiedAll === "text" ? "tzc.formatText" : "tzc.formatIso"),
                      })
                    : ""}
                </span>
                <MenuButton
                  label={t("tzc.copyAll")}
                  items={[
                    { label: t("tzc.copyAllText"), onSelect: () => copyAll("text") },
                    { label: t("tzc.copyAllIso"), onSelect: () => copyAll("iso") },
                  ]}
                />
              </div>
            ) : undefined
          }
        >
          {views ? (
            <ul className="divide-y divide-border">
              {views.map((view, index) => (
                <li key={view.zone}>
                  <ZoneRow
                    view={view}
                    isSource={index === 0}
                    onRemove={() => removeZone(view.zone)}
                    onMakeSource={() => makeSource(view)}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="p-4 text-text-muted">{error ? t("tzc.invalidResult") : t("tzc.empty")}</p>
          )}
          {views && views.length === 1 ? (
            <p className="border-t border-border p-3 text-sm text-text-muted">{t("tzc.noZones")}</p>
          ) : null}
        </Panel>

        {views && timeline ? (
          <Panel
            title={t("tzc.workTitle", { start: pad2(WORK_START_HOUR), end: pad2(WORK_END_HOUR) })}
          >
            <WorkingHours
              source={source}
              sourceLabel={sourceLabel}
              timeline={timeline}
              markerMs={instant!.ms}
              shown={shown}
            />
          </Panel>
        ) : null}
      </div>
    </ToolShell>
  );
}

const pad2 = (n: number) => String(n).padStart(2, "0");

function ZoneRow({
  view,
  isSource,
  onRemove,
  onMakeSource,
}: {
  view: ZoneView;
  isSource: boolean;
  onRemove: () => void;
  onMakeSource: () => void;
}) {
  const t = useT();
  const label = zoneLabel(view.zone);
  const notes: string[] = [];
  if (view.transition) {
    notes.push(
      t(view.transition.kind === "forward" ? "tzc.dstForward" : "tzc.dstBack", {
        label,
        time: view.transition.localTime,
        from: utcLabel(view.transition.fromOffsetMs),
        to: utcLabel(view.transition.toOffsetMs),
      }),
    );
  }
  if (view.repeated) {
    notes.push(
      t(view.repeated === "first" ? "tzc.repeatedFirst" : "tzc.repeatedSecond", { label }),
    );
  }
  const meta = [
    `${t(WEEKDAYS[view.weekday]!)}, ${dateText(view)}`,
    view.utc,
    view.abbreviation,
    label !== view.zone ? view.zone : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const badge = isSource ? (
    <StatusBadge tone="neutral">{t("tzc.sourceBadge")}</StatusBadge>
  ) : view.dayShift !== 0 ? (
    <StatusBadge tone="info">
      <span title={t(view.dayShift > 0 ? "tzc.dayShiftPlus" : "tzc.dayShiftMinus")}>
        {view.dayShift > 0
          ? t("tzc.dayPlus", { count: view.dayShift })
          : t("tzc.dayMinus", { count: -view.dayShift })}
      </span>
    </StatusBadge>
  ) : null;

  return (
    <div className="flex items-start pr-2">
      <div className="min-w-0 flex-1">
        <ValueRow
          label={label === view.zone ? view.zone : label}
          badge={badge}
          value={view.time}
          copyText={zoneLine(view)}
          hint={
            <span className="flex flex-col gap-0.5">
              <span>{meta}</span>
              <span className="font-mono text-[12.5px] tabular-nums">{view.iso}</span>
              {notes.map((note) => (
                <span key={note} className="flex items-start gap-1.5 text-warning-fg">
                  <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                  {note}
                </span>
              ))}
            </span>
          }
        />
      </div>
      <div className="flex shrink-0 items-center pt-1.5">
        {!isSource ? (
          <IconButton
            label={t("tzc.makeSource", { label })}
            icon={<MapPin aria-hidden className="size-4" />}
            onClick={onMakeSource}
          />
        ) : null}
        {!isSource ? (
          <IconButton
            label={t("tzc.removeZone", { label })}
            icon={<X aria-hidden className="size-4" />}
            onClick={onRemove}
          />
        ) : (
          <span aria-hidden className="size-9" />
        )}
      </div>
    </div>
  );
}

function WorkingHours({
  source,
  sourceLabel,
  timeline,
  markerMs,
  shown,
}: {
  source: string;
  sourceLabel: string;
  timeline: ReturnType<typeof buildTimeline>;
  markerMs: number;
  shown: ReadonlyArray<string>;
}) {
  const t = useT();
  const span = timeline.endMs - timeline.startMs;
  const at = (ms: number) => (ms - timeline.startMs) / span;
  const marker = at(markerMs);
  const ranges = (segments: ReadonlyArray<Segment>, zone: string) =>
    segments.length === 0
      ? t("tzc.workNone")
      : segments.map((s) => `${wallClock(s.startMs, zone)}–${wallClock(s.endMs, zone)}`).join(", ");

  const bar = (segments: ReadonlyArray<Segment>, className: string, aria: string) => (
    <div
      role="img"
      aria-label={aria}
      className="relative h-3 flex-1 overflow-hidden rounded-sm bg-surface-muted"
    >
      {segments.map((s) => (
        <span
          key={s.startMs}
          className={cn("absolute inset-y-0", className)}
          style={{ left: percent(at(s.startMs)), width: percent(at(s.endMs) - at(s.startMs)) }}
        />
      ))}
      {marker >= 0 && marker <= 1 ? (
        <span
          aria-hidden
          className="absolute inset-y-0 w-0.5 bg-text"
          style={{ left: percent(marker) }}
        />
      ) : null}
    </div>
  );

  return (
    <div className="flex flex-col gap-3 p-3">
      <p className="text-sm text-text-muted">{t("tzc.workHint", { zone: sourceLabel })}</p>
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-3" aria-hidden>
          <span className="w-28 shrink-0 sm:w-36" />
          <div className="relative h-4 flex-1 text-xs text-text-muted tabular-nums">
            {[0, 0.25, 0.5, 0.75, 1].map((fraction) => (
              <span
                key={fraction}
                className={cn(
                  "absolute -translate-x-1/2",
                  fraction === 0 && "translate-x-0",
                  fraction === 1 && "-translate-x-full",
                )}
                style={{ left: percent(fraction) }}
              >
                {wallClock(timeline.startMs + fraction * span, source)}
              </span>
            ))}
          </div>
        </div>
        {timeline.zones.map(({ zone, working }) => {
          const label = zoneLabel(zone);
          return (
            <div key={zone} className="flex items-center gap-3">
              <span className="w-28 shrink-0 truncate text-sm sm:w-36" title={zone}>
                {label}
              </span>
              {bar(
                working,
                "bg-primary",
                t("tzc.workBar", { label, ranges: ranges(working, zone) }),
              )}
            </div>
          );
        })}
        <div className="flex items-center gap-3">
          <span className="w-28 shrink-0 truncate text-sm font-medium sm:w-36">
            {t("tzc.commonRow")}
          </span>
          {bar(
            timeline.common,
            "bg-success",
            t("tzc.workBar", {
              label: t("tzc.commonRow"),
              ranges: ranges(timeline.common, source),
            }),
          )}
        </div>
      </div>
      <div className="rounded-md border border-border">
        <div className="border-b border-border px-3 py-2 text-sm font-medium">
          {t("tzc.commonTitle")}
        </div>
        {timeline.common.length > 0 ? (
          <div className="divide-y divide-border">
            {timeline.common.slice(0, 6).map((segment, index) => (
              <ValueRow
                key={segment.startMs}
                label={t("tzc.commonWindow", { index: index + 1 })}
                value={windowLine(segment, shown)}
              />
            ))}
          </div>
        ) : (
          <div className="p-3">
            <Notice tone="info">{t("tzc.commonNone")}</Notice>
          </div>
        )}
      </div>
    </div>
  );
}
